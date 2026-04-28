package services

import (
	"errors"
	"time"

	"github.com/go-redis/redis/v8"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"ecommerce-backend-go/config"
	"ecommerce-backend-go/models"
)

type AlertService struct {
	db          *gorm.DB
	redisClient *redis.Client
	logger      *zap.Logger
	config      *config.Config
}

func NewAlertService(db *gorm.DB, redisClient *redis.Client, logger *zap.Logger, cfg *config.Config) *AlertService {
	return &AlertService{
		db:          db,
		redisClient: redisClient,
		logger:      logger,
		config:      cfg,
	}
}

func (s *AlertService) GetAlerts(page, pageSize int, status string, alertType string) (*models.PageData, error) {
	var alerts []models.InventoryAlert
	var total int64

	query := s.db.Model(&models.InventoryAlert{})

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if alertType != "" {
		query = query.Where("alert_type = ?", alertType)
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, err
	}

	offset := (page - 1) * pageSize
	if err := query.Offset(offset).Limit(pageSize).
		Order("created_at DESC").
		Find(&alerts).Error; err != nil {
		return nil, err
	}

	totalPages := int(total) / pageSize
	if int(total)%pageSize != 0 {
		totalPages++
	}

	return &models.PageData{
		Items:      alerts,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}, nil
}

func (s *AlertService) GetAlertByID(id string) (*models.InventoryAlert, error) {
	var alert models.InventoryAlert
	if err := s.db.First(&alert, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("alert not found")
		}
		return nil, err
	}
	return &alert, nil
}

func (s *AlertService) ResolveAlert(id string) error {
	var alert models.InventoryAlert
	if err := s.db.First(&alert, "id = ? AND status = ?", id, models.AlertStatusActive).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("active alert not found")
		}
		return err
	}

	now := time.Now()
	if err := s.db.Model(&alert).Updates(map[string]interface{}{
		"status":     models.AlertStatusResolved,
		"resolved_at": &now,
	}).Error; err != nil {
		return err
	}

	s.logger.Info("Alert resolved",
		zap.String("alertId", id),
		zap.String("productId", alert.ProductID),
	)

	return nil
}

func (s *AlertService) CheckAndCreateAlerts() error {
	s.logger.Info("Starting inventory alert check...")

	var inventories []models.Inventory
	if err := s.db.Find(&inventories).Error; err != nil {
		return err
	}

	for _, inv := range inventories {
		if err := s.checkInventory(&inv); err != nil {
			s.logger.Error("Failed to check inventory for alerts",
				zap.String("productId", inv.ProductID),
				zap.String("sku", inv.SKU),
				zap.Error(err),
			)
			continue
		}
	}

	s.logger.Info("Inventory alert check completed")
	return nil
}

func (s *AlertService) checkInventory(inv *models.Inventory) error {
	var activeAlerts []models.InventoryAlert
	if err := s.db.Find(&activeAlerts,
		"product_id = ? AND warehouse_id = ? AND status = ?",
		inv.ProductID, inv.WarehouseID, models.AlertStatusActive,
	).Error; err != nil {
		return err
	}

	if inv.AvailableQuantity == 0 {
		return s.createOrUpdateAlert(inv, models.AlertTypeOutOfStock, inv.WarningThreshold)
	}

	if inv.AvailableQuantity <= inv.WarningThreshold {
		return s.createOrUpdateAlert(inv, models.AlertTypeLowStock, inv.WarningThreshold)
	}

	overstockThreshold := s.config.Inventory.OverstockThreshold
	if overstockThreshold > 0 && inv.AvailableQuantity > overstockThreshold {
		return s.createOrUpdateAlert(inv, models.AlertTypeOverStock, overstockThreshold)
	}

	for _, alert := range activeAlerts {
		if s.conditionResolved(inv, alert) {
			now := time.Now()
			if err := s.db.Model(&alert).Updates(map[string]interface{}{
				"status":      models.AlertStatusResolved,
				"resolved_at": &now,
			}).Error; err != nil {
				s.logger.Error("Failed to resolve alert",
					zap.String("alertId", alert.ID),
					zap.Error(err),
				)
			}
		}
	}

	return nil
}

func (s *AlertService) createOrUpdateAlert(inv *models.Inventory, alertType models.AlertType, threshold int) error {
	var existingAlert models.InventoryAlert
	err := s.db.First(&existingAlert,
		"product_id = ? AND warehouse_id = ? AND alert_type = ? AND status = ?",
		inv.ProductID, inv.WarehouseID, alertType, models.AlertStatusActive,
	).Error

	if err == nil {
		if existingAlert.CurrentQuantity != inv.AvailableQuantity {
			return s.db.Model(&existingAlert).Updates(map[string]interface{}{
				"current_quantity": inv.AvailableQuantity,
				"threshold":        threshold,
			}).Error
		}
		return nil
	}

	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	alert := models.InventoryAlert{
		ProductID:       inv.ProductID,
		ProductName:     inv.ProductName,
		SKU:             inv.SKU,
		WarehouseID:     inv.WarehouseID,
		WarehouseName:   inv.WarehouseName,
		AlertType:       alertType,
		CurrentQuantity: inv.AvailableQuantity,
		Threshold:       threshold,
		Status:          models.AlertStatusActive,
	}

	if err := s.db.Create(&alert).Error; err != nil {
		return err
	}

	s.logger.Info("New inventory alert created",
		zap.String("alertId", alert.ID),
		zap.String("productId", alert.ProductID),
		zap.String("alertType", string(alert.AlertType)),
		zap.Int("currentQuantity", alert.CurrentQuantity),
	)

	return nil
}

func (s *AlertService) conditionResolved(inv *models.Inventory, alert models.InventoryAlert) bool {
	switch alert.AlertType {
	case models.AlertTypeOutOfStock:
		return inv.AvailableQuantity > 0
	case models.AlertTypeLowStock:
		return inv.AvailableQuantity > inv.WarningThreshold
	case models.AlertTypeOverStock:
		overstockThreshold := s.config.Inventory.OverstockThreshold
		return inv.AvailableQuantity <= overstockThreshold
	default:
		return false
	}
}

func (s *AlertService) GetActiveAlertsCount() (int64, error) {
	var count int64
	if err := s.db.Model(&models.InventoryAlert{}).
		Where("status = ?", models.AlertStatusActive).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (s *AlertService) GetAlertsByType(alertType models.AlertType) ([]models.InventoryAlert, error) {
	var alerts []models.InventoryAlert
	if err := s.db.Where("alert_type = ? AND status = ?", alertType, models.AlertStatusActive).
		Find(&alerts).Error; err != nil {
		return nil, err
	}
	return alerts, nil
}
