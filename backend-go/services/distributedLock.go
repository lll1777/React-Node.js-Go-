package services

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/go-redis/redis/v8"
	"github.com/google/uuid"
	"go.uber.org/zap"
)

var (
	ErrLockAcquireFailed = errors.New("failed to acquire lock")
	ErrLockNotAcquired   = errors.New("lock not acquired")
)

type DistributedLock struct {
	redisClient *redis.Client
	logger      *zap.Logger
}

type Lock struct {
	key       string
	value     string
	expireTime time.Duration
	acquired  bool
}

func NewDistributedLock(redisClient *redis.Client, logger *zap.Logger) *DistributedLock {
	return &DistributedLock{
		redisClient: redisClient,
		logger:      logger,
	}
}

func (dl *DistributedLock) Acquire(ctx context.Context, key string, expireTime time.Duration) (*Lock, error) {
	value := uuid.New().String()
	
	ok, err := dl.redisClient.SetNX(ctx, key, value, expireTime).Result()
	if err != nil {
		dl.logger.Error("Failed to acquire lock",
			zap.String("key", key),
			zap.Error(err),
		)
		return nil, err
	}
	
	if !ok {
		return nil, ErrLockAcquireFailed
	}
	
	lock := &Lock{
		key:       key,
		value:     value,
		expireTime: expireTime,
		acquired:  true,
	}
	
	dl.logger.Debug("Lock acquired",
		zap.String("key", key),
		zap.String("value", value),
	)
	
	return lock, nil
}

func (dl *DistributedLock) TryAcquire(ctx context.Context, key string, expireTime time.Duration, maxAttempts int, retryDelay time.Duration) (*Lock, error) {
	for i := 0; i < maxAttempts; i++ {
		lock, err := dl.Acquire(ctx, key, expireTime)
		if err == nil {
			return lock, nil
		}
		
		if err != ErrLockAcquireFailed {
			return nil, err
		}
		
		if i < maxAttempts-1 {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(retryDelay):
			}
		}
	}
	
	return nil, ErrLockAcquireFailed
}

func (dl *DistributedLock) Release(ctx context.Context, lock *Lock) error {
	if !lock.acquired {
		return ErrLockNotAcquired
	}
	
	const releaseScript = `
		if redis.call("get", KEYS[1]) == ARGV[1] then
			return redis.call("del", KEYS[1])
		else
			return 0
		end
	`
	
	result, err := dl.redisClient.Eval(ctx, releaseScript, []string{lock.key}, lock.value).Result()
	if err != nil {
		dl.logger.Error("Failed to release lock",
			zap.String("key", lock.key),
			zap.Error(err),
		)
		return err
	}
	
	if result.(int64) == 0 {
		dl.logger.Warn("Lock was not held by current holder or already released",
			zap.String("key", lock.key),
		)
	}
	
	lock.acquired = false
	
	dl.logger.Debug("Lock released",
		zap.String("key", lock.key),
	)
	
	return nil
}

func (dl *DistributedLock) Refresh(ctx context.Context, lock *Lock, newExpireTime time.Duration) error {
	if !lock.acquired {
		return ErrLockNotAcquired
	}
	
	const refreshScript = `
		if redis.call("get", KEYS[1]) == ARGV[1] then
			return redis.call("pexpire", KEYS[1], ARGV[2])
		else
			return 0
		end
	`
	
	expireMs := newExpireTime.Milliseconds()
	
	result, err := dl.redisClient.Eval(ctx, refreshScript, []string{lock.key}, lock.value, expireMs).Result()
	if err != nil {
		dl.logger.Error("Failed to refresh lock",
			zap.String("key", lock.key),
			zap.Error(err),
		)
		return err
	}
	
	if result.(int64) == 0 {
		lock.acquired = false
		return ErrLockNotAcquired
	}
	
	lock.expireTime = newExpireTime
	
	dl.logger.Debug("Lock refreshed",
		zap.String("key", lock.key),
		zap.Duration("newExpireTime", newExpireTime),
	)
	
	return nil
}

func (dl *DistributedLock) AcquireWithAutoRefresh(
	ctx context.Context,
	key string,
	expireTime time.Duration,
) (*Lock, context.CancelFunc, error) {
	lock, err := dl.Acquire(ctx, key, expireTime)
	if err != nil {
		return nil, nil, err
	}
	
	refreshCtx, cancel := context.WithCancel(ctx)
	refreshInterval := expireTime / 3
	
	go func() {
		ticker := time.NewTicker(refreshInterval)
		defer ticker.Stop()
		
		for {
			select {
			case <-refreshCtx.Done():
				return
			case <-ticker.C:
				if !lock.acquired {
					return
				}
				
				err := dl.Refresh(refreshCtx, lock, expireTime)
				if err != nil {
					dl.logger.Error("Failed to auto-refresh lock",
						zap.String("key", key),
						zap.Error(err),
					)
					return
				}
			}
		}
	}()
	
	cancelWithRelease := func() {
		cancel()
		dl.Release(context.Background(), lock)
	}
	
	return lock, cancelWithRelease, nil
}

func GenerateInventoryLockKey(productID, warehouseID string) string {
	return fmt.Sprintf("inventory:lock:%s:%s", productID, warehouseID)
}

func GenerateOrderLockKey(orderID string) string {
	return fmt.Sprintf("order:lock:%s", orderID)
}

func GenerateBatchLockKey(batchID string) string {
	return fmt.Sprintf("batch:lock:%s", batchID)
}
