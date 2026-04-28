package services

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/go-redis/redis/v8"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"ecommerce-backend-go/config"
	"ecommerce-backend-go/models"
)

const (
	DefaultLockTimeout     = 300 * time.Second
	MaxLockRetryAttempts   = 3
	LockRetryDelay         = 100 * time.Millisecond
	MaxConcurrentLocks     = 1000
)

var (
	ErrInsufficientInventory = errors.New("insufficient available inventory")
	ErrInventoryNotFound     = errors.New("inventory not found")
	ErrActiveLockNotFound    = errors.New("active lock not found")
	ErrOptimisticLockFailed  = errors.New("optimistic lock failed, please retry")
	ErrNegativeInventory     = errors.New("inventory cannot be negative")
	ErrLockExpired           = errors.New("lock has expired")
)

type InventoryService struct {
	db              *gorm.DB
	redisClient     *redis.Client
	logger          *zap.Logger
	config          *config.Config
	distributedLock *DistributedLock
}

func NewInventoryService(db *gorm.DB, redisClient *redis.Client, logger *zap.Logger, cfg *config.Config) *InventoryService {
	return &InventoryService{
		db:              db,
		redisClient:     redisClient,
		logger:          logger,
		config:          cfg,
		distributedLock: NewDistributedLock(redisClient, logger),
	}
}

func (s *InventoryService) GetInventories(page, pageSize int, sku, productName, warehouseID string) (*models.PageData, error) {
	var inventories []models.Inventory
	var total int64

	query := s.db.Model(&models.Inventory{})

	if sku != "" {
		query = query.Where("sku LIKE ?", "%"+sku+"%")
	}
	if productName != "" {
		query = query.Where("product_name LIKE ?", "%"+productName+"%")
	}
	if warehouseID != "" {
		query = query.Where("warehouse_id = ?", warehouseID)
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, err
	}

	offset := (page - 1) * pageSize
	if err := query.Offset(offset).Limit(pageSize).Find(&inventories).Error; err != nil {
		return nil, err
	}

	totalPages := int(total) / pageSize
	if int(total)%pageSize != 0 {
		totalPages++
	}

	return &models.PageData{
		Items:      inventories,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}, nil
}

func (s *InventoryService) GetInventoryByID(id string) (*models.Inventory, error) {
	var inventory models.Inventory
	if err := s.db.First(&inventory, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInventoryNotFound
		}
		return nil, err
	}
	return &inventory, nil
}

func (s *InventoryService) LockInventory(req models.LockInventoryRequest) (string, error) {
	ctx := context.Background()

	if req.Quantity <= 0 {
		return "", errors.New("quantity must be greater than 0")
	}

	lockKey := GenerateInventoryLockKey(req.ProductID, req.WarehouseID)
	lockTimeout := time.Duration(s.config.Inventory.LockTimeout) * time.Second

	lock, err := s.distributedLock.TryAcquire(
		ctx,
		lockKey,
		lockTimeout,
		MaxLockRetryAttempts,
		LockRetryDelay,
	)
	if err != nil {
		s.logger.Warn("Failed to acquire distributed lock for inventory",
			zap.String("productId", req.ProductID),
			zap.String("warehouseId", req.WarehouseID),
			zap.Error(err),
		)
		return "", errors.New("inventory is currently locked by another request, please retry")
	}
	defer s.distributedLock.Release(ctx, lock)

	var lockID string
	err = s.db.Transaction(func(tx *gorm.DB) error {
		var inventory models.Inventory
		
		if err := tx.Set("gorm:query_option", "FOR UPDATE").
			First(&inventory, "product_id = ? AND warehouse_id = ?", req.ProductID, req.WarehouseID).
			Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrInventoryNotFound
			}
			return err
		}

		if inventory.AvailableQuantity < req.Quantity {
			s.logger.Warn("Insufficient available inventory",
				zap.String("productId", req.ProductID),
				zap.String("warehouseId", req.WarehouseID),
				zap.Int("available", inventory.AvailableQuantity),
				zap.Int("requested", req.Quantity),
			)
			return ErrInsufficientInventory
		}

		if inventory.AvailableQuantity-req.Quantity < 0 {
			return ErrNegativeInventory
		}

		inventoryLock := models.InventoryLock{
			OrderID:     req.OrderID,
			ProductID:   req.ProductID,
			WarehouseID: req.WarehouseID,
			SKU:         inventory.SKU,
			Quantity:    req.Quantity,
			Status:      models.LockStatusLocked,
			ExpireTime:  time.Now().Add(lockTimeout),
		}

		if err := tx.Create(&inventoryLock).Error; err != nil {
			s.logger.Error("Failed to create inventory lock record", zap.Error(err))
			return err
		}

		result := tx.Model(&inventory).
			Where("version = ?", inventory.Version).
			Updates(map[string]interface{}{
				"available_quantity": gorm.Expr("available_quantity - ?", req.Quantity),
				"locked_quantity":    gorm.Expr("locked_quantity + ?", req.Quantity),
				"last_updated":       time.Now(),
				"version":            gorm.Expr("version + 1"),
			})

		if result.Error != nil {
			s.logger.Error("Failed to update inventory quantities", zap.Error(err))
			return result.Error
		}

		if result.RowsAffected == 0 {
			s.logger.Warn("Optimistic lock failed during inventory lock",
				zap.String("productId", req.ProductID),
				zap.String("warehouseId", req.WarehouseID),
			)
			return ErrOptimisticLockFailed
		}

		if err := s.recordInventoryChange(tx, &inventory, "LOCK", req.Quantity, req.OrderID); err != nil {
			s.logger.Error("Failed to record inventory change", zap.Error(err))
		}

		lockID = inventoryLock.ID
		return nil
	})

	if err != nil {
		if errors.Is(err, ErrOptimisticLockFailed) {
			s.logger.Warn("Optimistic lock failed, suggesting retry", zap.Error(err))
			return "", errors.New("concurrent update conflict, please retry")
		}
		return "", err
	}

	s.logger.Info("Inventory locked successfully",
		zap.String("lockId", lockID),
		zap.String("orderId", req.OrderID),
		zap.String("productId", req.ProductID),
		zap.String("warehouseId", req.WarehouseID),
		zap.Int("quantity", req.Quantity),
	)

	return lockID, nil
}

func (s *InventoryService) UnlockInventory(lockID string) error {
	ctx := context.Background()

	var inventoryLock models.InventoryLock
	if err := s.db.First(&inventoryLock, "id = ? AND status = ?", lockID, models.LockStatusLocked).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrActiveLockNotFound
		}
		return err
	}

	if inventoryLock.ExpireTime.Before(time.Now()) {
		s.logger.Warn("Lock has expired", zap.String("lockId", lockID))
		return ErrLockExpired
	}

	lockKey := GenerateInventoryLockKey(inventoryLock.ProductID, inventoryLock.WarehouseID)
	lockTimeout := time.Duration(s.config.Inventory.LockTimeout) * time.Second

	lock, err := s.distributedLock.TryAcquire(
		ctx,
		lockKey,
		lockTimeout,
		MaxLockRetryAttempts,
		LockRetryDelay,
	)
	if err != nil {
		s.logger.Warn("Failed to acquire distributed lock for unlock",
			zap.String("productId", inventoryLock.ProductID),
			zap.String("warehouseId", inventoryLock.WarehouseID),
			zap.Error(err),
		)
		return errors.New("failed to acquire lock for unlock operation")
	}
	defer s.distributedLock.Release(ctx, lock)

	err = s.db.Transaction(func(tx *gorm.DB) error {
		var inventory models.Inventory
		if err := tx.Set("gorm:query_option", "FOR UPDATE").
			First(&inventory, "product_id = ? AND warehouse_id = ?", inventoryLock.ProductID, inventoryLock.WarehouseID).
			Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrInventoryNotFound
			}
			return err
		}

		if inventory.LockedQuantity < inventoryLock.Quantity {
			s.logger.Warn("Locked quantity is less than requested unlock quantity",
				zap.Int("lockedQuantity", inventory.LockedQuantity),
				zap.Int("unlockQuantity", inventoryLock.Quantity),
			)
		}

		now := time.Now()
		result := tx.Model(&inventoryLock).
			Where("status = ?", models.LockStatusLocked).
			Updates(map[string]interface{}{
				"status":      models.LockStatusReleased,
				"released_at": &now,
			})

		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected == 0 {
			return ErrActiveLockNotFound
		}

		result = tx.Model(&inventory).
			Where("version = ?", inventory.Version).
			Updates(map[string]interface{}{
				"available_quantity": gorm.Expr("available_quantity + ?", inventoryLock.Quantity),
				"locked_quantity":    gorm.Expr("GREATEST(locked_quantity - ?, 0)", inventoryLock.Quantity),
				"last_updated":       time.Now(),
				"version":            gorm.Expr("version + 1"),
			})

		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected == 0 {
			return ErrOptimisticLockFailed
		}

		if err := s.recordInventoryChange(tx, &inventory, "UNLOCK", inventoryLock.Quantity, inventoryLock.OrderID); err != nil {
			s.logger.Error("Failed to record inventory change", zap.Error(err))
		}

		return nil
	})

	if err != nil {
		if errors.Is(err, ErrOptimisticLockFailed) {
			return errors.New("concurrent update conflict during unlock, please retry")
		}
		return err
	}

	s.logger.Info("Inventory unlocked successfully",
		zap.String("lockId", lockID),
		zap.String("productId", inventoryLock.ProductID),
		zap.String("warehouseId", inventoryLock.WarehouseID),
		zap.Int("quantity", inventoryLock.Quantity),
	)

	return nil
}

func (s *InventoryService) DeductInventory(lockID string) error {
	ctx := context.Background()

	var inventoryLock models.InventoryLock
	if err := s.db.First(&inventoryLock, "id = ? AND status = ?", lockID, models.LockStatusLocked).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrActiveLockNotFound
		}
		return err
	}

	if inventoryLock.ExpireTime.Before(time.Now()) {
		s.logger.Warn("Lock has expired, cannot deduct", zap.String("lockId", lockID))
		return ErrLockExpired
	}

	lockKey := GenerateInventoryLockKey(inventoryLock.ProductID, inventoryLock.WarehouseID)
	lockTimeout := time.Duration(s.config.Inventory.LockTimeout) * time.Second

	lock, err := s.distributedLock.TryAcquire(
		ctx,
		lockKey,
		lockTimeout,
		MaxLockRetryAttempts,
		LockRetryDelay,
	)
	if err != nil {
		s.logger.Warn("Failed to acquire distributed lock for deduct",
			zap.String("productId", inventoryLock.ProductID),
			zap.String("warehouseId", inventoryLock.WarehouseID),
			zap.Error(err),
		)
		return errors.New("failed to acquire lock for deduct operation")
	}
	defer s.distributedLock.Release(ctx, lock)

	err = s.db.Transaction(func(tx *gorm.DB) error {
		var inventory models.Inventory
		if err := tx.Set("gorm:query_option", "FOR UPDATE").
			First(&inventory, "product_id = ? AND warehouse_id = ?", inventoryLock.ProductID, inventoryLock.WarehouseID).
			Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrInventoryNotFound
			}
			return err
		}

		if inventory.TotalQuantity < inventoryLock.Quantity {
			s.logger.Error("Total inventory is less than requested deduct quantity",
				zap.Int("totalQuantity", inventory.TotalQuantity),
				zap.Int("deductQuantity", inventoryLock.Quantity),
			)
			return errors.New("insufficient total inventory")
		}

		if inventory.LockedQuantity < inventoryLock.Quantity {
			s.logger.Warn("Locked quantity is less than requested deduct quantity",
				zap.Int("lockedQuantity", inventory.LockedQuantity),
				zap.Int("deductQuantity", inventoryLock.Quantity),
			)
		}

		now := time.Now()
		result := tx.Model(&inventoryLock).
			Where("status = ?", models.LockStatusLocked).
			Updates(map[string]interface{}{
				"status":      models.LockStatusDeducted,
				"deducted_at": &now,
			})

		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected == 0 {
			return ErrActiveLockNotFound
		}

		result = tx.Model(&inventory).
			Where("version = ?", inventory.Version).
			Updates(map[string]interface{}{
				"total_quantity":  gorm.Expr("GREATEST(total_quantity - ?, 0)", inventoryLock.Quantity),
				"locked_quantity": gorm.Expr("GREATEST(locked_quantity - ?, 0)", inventoryLock.Quantity),
				"last_updated":    time.Now(),
				"version":         gorm.Expr("version + 1"),
			})

		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected == 0 {
			return ErrOptimisticLockFailed
		}

		if err := s.recordInventoryChange(tx, &inventory, "DEDUCT", inventoryLock.Quantity, inventoryLock.OrderID); err != nil {
			s.logger.Error("Failed to record inventory change", zap.Error(err))
		}

		return nil
	})

	if err != nil {
		if errors.Is(err, ErrOptimisticLockFailed) {
			return errors.New("concurrent update conflict during deduct, please retry")
		}
		return err
	}

	s.logger.Info("Inventory deducted successfully",
		zap.String("lockId", lockID),
		zap.String("productId", inventoryLock.ProductID),
		zap.String("warehouseId", inventoryLock.WarehouseID),
		zap.Int("quantity", inventoryLock.Quantity),
	)

	return nil
}

func (s *InventoryService) RestoreInventory(lockID string) error {
	ctx := context.Background()

	var inventoryLock models.InventoryLock
	if err := s.db.First(&inventoryLock, "id = ?", lockID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrInventoryNotFound
		}
		return err
	}

	if inventoryLock.Status != models.LockStatusDeducted {
		return errors.New("only deducted locks can be restored")
	}

	lockKey := GenerateInventoryLockKey(inventoryLock.ProductID, inventoryLock.WarehouseID)
	lockTimeout := time.Duration(s.config.Inventory.LockTimeout) * time.Second

	lock, err := s.distributedLock.TryAcquire(
		ctx,
		lockKey,
		lockTimeout,
		MaxLockRetryAttempts,
		LockRetryDelay,
	)
	if err != nil {
		s.logger.Warn("Failed to acquire distributed lock for restore",
			zap.String("productId", inventoryLock.ProductID),
			zap.String("warehouseId", inventoryLock.WarehouseID),
			zap.Error(err),
		)
		return errors.New("failed to acquire lock for restore operation")
	}
	defer s.distributedLock.Release(ctx, lock)

	err = s.db.Transaction(func(tx *gorm.DB) error {
		var inventory models.Inventory
		if err := tx.Set("gorm:query_option", "FOR UPDATE").
			First(&inventory, "product_id = ? AND warehouse_id = ?", inventoryLock.ProductID, inventoryLock.WarehouseID).
			Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrInventoryNotFound
			}
			return err
		}

		now := time.Now()
		result := tx.Model(&inventoryLock).
			Updates(map[string]interface{}{
				"status":      models.LockStatusReleased,
				"released_at": &now,
			})

		if result.Error != nil {
			return result.Error
		}

		result = tx.Model(&inventory).
			Where("version = ?", inventory.Version).
			Updates(map[string]interface{}{
				"total_quantity":     gorm.Expr("total_quantity + ?", inventoryLock.Quantity),
				"available_quantity": gorm.Expr("available_quantity + ?", inventoryLock.Quantity),
				"last_updated":       time.Now(),
				"version":            gorm.Expr("version + 1"),
			})

		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected == 0 {
			return ErrOptimisticLockFailed
		}

		if err := s.recordInventoryChange(tx, &inventory, "RESTORE", inventoryLock.Quantity, inventoryLock.OrderID); err != nil {
			s.logger.Error("Failed to record inventory change", zap.Error(err))
		}

		return nil
	})

	if err != nil {
		return err
	}

	s.logger.Info("Inventory restored successfully",
		zap.String("lockId", lockID),
		zap.String("productId", inventoryLock.ProductID),
		zap.String("warehouseId", inventoryLock.WarehouseID),
		zap.Int("quantity", inventoryLock.Quantity),
	)

	return nil
}

func (s *InventoryService) GetWarehouseStats() ([]map[string]interface{}, error) {
	var stats []map[string]interface{}

	query := `
		SELECT 
			w.id as warehouse_id,
			w.name as warehouse_name,
			COALESCE(SUM(i.total_quantity), 0) as total_inventory,
			COALESCE(SUM(i.available_quantity), 0) as available_inventory,
			COALESCE(SUM(i.locked_quantity), 0) as locked_inventory,
			CASE 
				WHEN w.capacity > 0 THEN COALESCE(SUM(i.total_quantity)::float / w.capacity, 0)
				ELSE 0 
			END as utilization_rate
		FROM warehouses w
		LEFT JOIN inventories i ON w.id = i.warehouse_id
		WHERE w.status = 'active'
		GROUP BY w.id, w.name, w.capacity
	`

	if err := s.db.Raw(query).Scan(&stats).Error; err != nil {
		return nil, err
	}

	return stats, nil
}

func (s *InventoryService) GetLowStockItems() (int64, error) {
	var count int64
	if err := s.db.Model(&models.Inventory{}).
		Where("available_quantity <= warning_threshold").
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (s *InventoryService) GetTotalInventory() (int64, error) {
	var total struct{ Sum int64 }
	if err := s.db.Model(&models.Inventory{}).
		Select("COALESCE(SUM(total_quantity), 0) as sum").
		Scan(&total).Error; err != nil {
		return 0, err
	}
	return total.Sum, nil
}

func (s *InventoryService) CleanExpiredLocks() error {
	var expiredLocks []models.InventoryLock
	now := time.Now()

	if err := s.db.Find(&expiredLocks, "status = ? AND expire_time < ?", models.LockStatusLocked, now).Error; err != nil {
		return err
	}

	for _, lock := range expiredLocks {
		s.logger.Warn("Found expired lock, attempting to unlock",
			zap.String("lockId", lock.ID),
			zap.String("orderId", lock.OrderID),
			zap.Time("expireTime", lock.ExpireTime),
		)

		if err := s.UnlockInventory(lock.ID); err != nil {
			s.logger.Error("Failed to unlock expired lock",
				zap.String("lockId", lock.ID),
				zap.Error(err),
			)

			if errors.Is(err, ErrLockExpired) {
				s.db.Model(&lock).Updates(map[string]interface{}{
					"status": models.LockStatusExpired,
				})
			}
			continue
		}
		s.logger.Info("Expired lock cleaned up",
			zap.String("lockId", lock.ID),
			zap.String("orderId", lock.OrderID),
		)
	}

	return nil
}

func (s *InventoryService) recordInventoryChange(tx *gorm.DB, inventory *models.Inventory, changeType string, quantity int, orderID string) error {
	s.logger.Info("Inventory change recorded",
		zap.String("productId", inventory.ProductID),
		zap.String("warehouseId", inventory.WarehouseID),
		zap.String("changeType", changeType),
		zap.Int("quantity", quantity),
		zap.String("orderId", orderID),
	)
	return nil
}

func (s *InventoryService) GetLockStatus(lockID string) (*models.LockStatusResponse, error) {
	var inventoryLock models.InventoryLock
	if err := s.db.First(&inventoryLock, "id = ?", lockID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("lock not found")
		}
		return nil, err
	}

	return &models.LockStatusResponse{
		LockID:   inventoryLock.ID,
		Status:   inventoryLock.Status,
		OrderID:  inventoryLock.OrderID,
		Quantity: inventoryLock.Quantity,
	}, nil
}

func (s *InventoryService) BatchLockInventory(requests []models.LockInventoryRequest, orderID string) (map[string]string, error) {
	ctx := context.Background()
	
	if len(requests) == 0 {
		return nil, errors.New("no inventory items to lock")
	}

	lockIDs := make(map[string]string)
	
	err := s.db.Transaction(func(tx *gorm.DB) error {
		for i, req := range requests {
			if req.Quantity <= 0 {
				return fmt.Errorf("invalid quantity for item %d", i)
			}

			var inventory models.Inventory
			if err := tx.Set("gorm:query_option", "FOR UPDATE").
				First(&inventory, "product_id = ? AND warehouse_id = ?", req.ProductID, req.WarehouseID).
				Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return fmt.Errorf("inventory not found for product %s in warehouse %s", req.ProductID, req.WarehouseID)
				}
				return err
			}

			if inventory.AvailableQuantity < req.Quantity {
				return fmt.Errorf("insufficient inventory for product %s: available %d, requested %d",
					inventory.ProductName, inventory.AvailableQuantity, req.Quantity)
			}

			lockTimeout := time.Duration(s.config.Inventory.LockTimeout) * time.Second
			inventoryLock := models.InventoryLock{
				OrderID:     orderID,
				ProductID:   req.ProductID,
				WarehouseID: req.WarehouseID,
				SKU:         inventory.SKU,
				Quantity:    req.Quantity,
				Status:      models.LockStatusLocked,
				ExpireTime:  time.Now().Add(lockTimeout),
			}

			if err := tx.Create(&inventoryLock).Error; err != nil {
				return err
			}

			result := tx.Model(&inventory).
				Where("version = ?", inventory.Version).
				Updates(map[string]interface{}{
					"available_quantity": gorm.Expr("available_quantity - ?", req.Quantity),
					"locked_quantity":    gorm.Expr("locked_quantity + ?", req.Quantity),
					"last_updated":       time.Now(),
					"version":            gorm.Expr("version + 1"),
				})

			if result.Error != nil {
				return result.Error
			}

			if result.RowsAffected == 0 {
				return fmt.Errorf("concurrent update conflict for product %s", inventory.ProductName)
			}

			lockIDs[req.ProductID] = inventoryLock.ID
		}

		return nil
	})

	if err != nil {
		s.logger.Error("Batch inventory lock failed",
			zap.String("orderId", orderID),
			zap.Error(err),
		)
		return nil, err
	}

	s.logger.Info("Batch inventory locked successfully",
		zap.String("orderId", orderID),
		zap.Int("itemCount", len(requests)),
	)

	return lockIDs, nil
}
