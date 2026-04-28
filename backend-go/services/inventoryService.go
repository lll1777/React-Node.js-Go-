package services

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/go-redis/redis/v8"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"ecommerce-backend-go/config"
	"ecommerce-backend-go/models"
)

type InventoryService struct {
	db          *gorm.DB
	redisClient *redis.Client
	logger      *zap.Logger
	config      *config.Config
	mu          sync.RWMutex
}

func NewInventoryService(db *gorm.DB, redisClient *redis.Client, logger *zap.Logger, cfg *config.Config) *InventoryService {
	return &InventoryService{
		db:          db,
		redisClient: redisClient,
		logger:      logger,
		config:      cfg,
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
			return nil, errors.New("inventory not found")
		}
		return nil, err
	}
	return &inventory, nil
}

func (s *InventoryService) LockInventory(req models.LockInventoryRequest) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	ctx := context.Background()

	lockKey := fmt.Sprintf("inventory:lock:%s:%s", req.ProductID, req.WarehouseID)
	lockValue := fmt.Sprintf("%s:%d", req.OrderID, time.Now().UnixNano())

	ok, err := s.redisClient.SetNX(ctx, lockKey, lockValue, time.Second*time.Duration(s.config.Inventory.LockTimeout)).Result()
	if err != nil {
		s.logger.Error("Failed to acquire Redis lock", zap.Error(err))
		return "", err
	}
	if !ok {
		return "", errors.New("inventory is currently locked by another request")
	}

	defer func() {
		if err != nil {
			s.redisClient.Del(ctx, lockKey)
		}
	}()

	var inventory models.Inventory
	if err := s.db.First(&inventory, "product_id = ? AND warehouse_id = ?", req.ProductID, req.WarehouseID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", errors.New("inventory not found")
		}
		return "", err
	}

	if inventory.AvailableQuantity < req.Quantity {
		return "", errors.New("insufficient available inventory")
	}

	lock := models.InventoryLock{
		OrderID:     req.OrderID,
		ProductID:   req.ProductID,
		WarehouseID: req.WarehouseID,
		SKU:         inventory.SKU,
		Quantity:    req.Quantity,
		Status:      models.LockStatusLocked,
		ExpireTime:  time.Now().Add(time.Second * time.Duration(s.config.Inventory.LockTimeout)),
	}

	tx := s.db.Begin()
	if tx.Error != nil {
		return "", tx.Error
	}

	if err := tx.Create(&lock).Error; err != nil {
		tx.Rollback()
		return "", err
	}

	result := tx.Model(&inventory).Updates(map[string]interface{}{
		"available_quantity": gorm.Expr("available_quantity - ?", req.Quantity),
		"locked_quantity":    gorm.Expr("locked_quantity + ?", req.Quantity),
		"last_updated":       time.Now(),
	})
	if result.Error != nil {
		tx.Rollback()
		return "", result.Error
	}

	if err := tx.Commit().Error; err != nil {
		return "", err
	}

	s.logger.Info("Inventory locked successfully",
		zap.String("lockId", lock.ID),
		zap.String("orderId", req.OrderID),
		zap.String("productId", req.ProductID),
		zap.Int("quantity", req.Quantity),
	)

	return lock.ID, nil
}

func (s *InventoryService) UnlockInventory(lockID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	var lock models.InventoryLock
	if err := s.db.First(&lock, "id = ? AND status = ?", lockID, models.LockStatusLocked).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("active lock not found")
		}
		return err
	}

	var inventory models.Inventory
	if err := s.db.First(&inventory, "product_id = ? AND warehouse_id = ?", lock.ProductID, lock.WarehouseID).Error; err != nil {
		return err
	}

	tx := s.db.Begin()
	if tx.Error != nil {
		return tx.Error
	}

	now := time.Now()
	if err := tx.Model(&lock).Updates(map[string]interface{}{
		"status":      models.LockStatusReleased,
		"released_at": &now,
	}).Error; err != nil {
		tx.Rollback()
		return err
	}

	result := tx.Model(&inventory).Updates(map[string]interface{}{
		"available_quantity": gorm.Expr("available_quantity + ?", lock.Quantity),
		"locked_quantity":    gorm.Expr("locked_quantity - ?", lock.Quantity),
		"last_updated":       time.Now(),
	})
	if result.Error != nil {
		tx.Rollback()
		return result.Error
	}

	if err := tx.Commit().Error; err != nil {
		return err
	}

	s.logger.Info("Inventory unlocked successfully",
		zap.String("lockId", lockID),
		zap.String("productId", lock.ProductID),
		zap.Int("quantity", lock.Quantity),
	)

	return nil
}

func (s *InventoryService) DeductInventory(lockID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	var lock models.InventoryLock
	if err := s.db.First(&lock, "id = ? AND status = ?", lockID, models.LockStatusLocked).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("active lock not found")
		}
		return err
	}

	var inventory models.Inventory
	if err := s.db.First(&inventory, "product_id = ? AND warehouse_id = ?", lock.ProductID, lock.WarehouseID).Error; err != nil {
		return err
	}

	tx := s.db.Begin()
	if tx.Error != nil {
		return tx.Error
	}

	now := time.Now()
	if err := tx.Model(&lock).Updates(map[string]interface{}{
		"status":      models.LockStatusDeducted,
		"deducted_at": &now,
	}).Error; err != nil {
		tx.Rollback()
		return err
	}

	result := tx.Model(&inventory).Updates(map[string]interface{}{
		"total_quantity": gorm.Expr("total_quantity - ?", lock.Quantity),
		"locked_quantity": gorm.Expr("locked_quantity - ?", lock.Quantity),
		"last_updated":    time.Now(),
	})
	if result.Error != nil {
		tx.Rollback()
		return result.Error
	}

	if err := tx.Commit().Error; err != nil {
		return err
	}

	s.logger.Info("Inventory deducted successfully",
		zap.String("lockId", lockID),
		zap.String("productId", lock.ProductID),
		zap.Int("quantity", lock.Quantity),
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
			COALESCE(SUM(i.total_quantity)::float / w.capacity, 0) as utilization_rate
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
		if err := s.UnlockInventory(lock.ID); err != nil {
			s.logger.Error("Failed to unlock expired lock",
				zap.String("lockId", lock.ID),
				zap.Error(err),
			)
			continue
		}
		s.logger.Info("Expired lock cleaned up",
			zap.String("lockId", lock.ID),
			zap.String("orderId", lock.OrderID),
		)
	}

	return nil
}
