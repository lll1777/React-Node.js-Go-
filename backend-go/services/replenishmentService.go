package services

import (
	"errors"
	"fmt"
	"time"

	"github.com/go-redis/redis/v8"
	"github.com/google/uuid"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"ecommerce-backend-go/config"
	"ecommerce-backend-go/models"
)

type ReplenishmentService struct {
	db          *gorm.DB
	redisClient *redis.Client
	logger      *zap.Logger
	config      *config.Config
}

func NewReplenishmentService(db *gorm.DB, redisClient *redis.Client, logger *zap.Logger, cfg *config.Config) *ReplenishmentService {
	return &ReplenishmentService{
		db:          db,
		redisClient: redisClient,
		logger:      logger,
		config:      cfg,
	}
}

func (s *ReplenishmentService) GetPlans(page, pageSize int, status string) (*models.PageData, error) {
	var plans []models.ReplenishmentPlan
	var total int64

	query := s.db.Model(&models.ReplenishmentPlan{})

	if status != "" {
		query = query.Where("status = ?", status)
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, err
	}

	offset := (page - 1) * pageSize
	if err := query.Offset(offset).Limit(pageSize).
		Order("created_at DESC").
		Find(&plans).Error; err != nil {
		return nil, err
	}

	totalPages := int(total) / pageSize
	if int(total)%pageSize != 0 {
		totalPages++
	}

	return &models.PageData{
		Items:      plans,
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}, nil
}

func (s *ReplenishmentService) GetPlanByID(id string) (*models.ReplenishmentPlan, error) {
	var plan models.ReplenishmentPlan
	if err := s.db.First(&plan, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("replenishment plan not found")
		}
		return nil, err
	}
	return &plan, nil
}

func (s *ReplenishmentService) CreatePlan(req models.CreateReplenishmentPlanRequest) (*models.ReplenishmentPlan, error) {
	planNo := s.generatePlanNo()

	var existingPlan models.ReplenishmentPlan
	err := s.db.First(&existingPlan,
		"product_id = ? AND warehouse_id = ? AND status IN ?",
		req.ProductID, req.WarehouseID,
		[]models.ReplenishmentStatus{
			models.ReplenishmentStatusPending,
			models.ReplenishmentStatusApproved,
			models.ReplenishmentStatusProcessing,
		},
	).Error

	if err == nil {
		return nil, errors.New("active replenishment plan already exists for this product and warehouse")
	}

	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	plan := models.ReplenishmentPlan{
		PlanNo:            planNo,
		ProductID:         req.ProductID,
		ProductName:       req.ProductName,
		SKU:               req.SKU,
		WarehouseID:       req.WarehouseID,
		WarehouseName:     req.WarehouseName,
		CurrentStock:      req.CurrentStock,
		RecommendedQuantity: req.RecommendedQuantity,
		SafetyStock:       req.SafetyStock,
		LeadTimeDays:      req.LeadTimeDays,
		DailySalesAverage: 0,
		Status:            models.ReplenishmentStatusPending,
	}

	if err := s.db.Create(&plan).Error; err != nil {
		return nil, err
	}

	s.logger.Info("Replenishment plan created",
		zap.String("planId", plan.ID),
		zap.String("planNo", plan.PlanNo),
		zap.String("productId", plan.ProductID),
		zap.Int("recommendedQuantity", plan.RecommendedQuantity),
	)

	return &plan, nil
}

func (s *ReplenishmentService) ApprovePlan(planID string) error {
	var plan models.ReplenishmentPlan
	if err := s.db.First(&plan, "id = ? AND status = ?", planID, models.ReplenishmentStatusPending).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("pending replenishment plan not found")
		}
		return err
	}

	now := time.Now()
	if err := s.db.Model(&plan).Updates(map[string]interface{}{
		"status":     models.ReplenishmentStatusApproved,
		"approved_at": &now,
	}).Error; err != nil {
		return err
	}

	s.logger.Info("Replenishment plan approved",
		zap.String("planId", planID),
		zap.String("planNo", plan.PlanNo),
	)

	return nil
}

func (s *ReplenishmentService) StartProcessing(planID string) error {
	var plan models.ReplenishmentPlan
	if err := s.db.First(&plan, "id = ? AND status = ?", planID, models.ReplenishmentStatusApproved).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("approved replenishment plan not found")
		}
		return err
	}

	if err := s.db.Model(&plan).Update("status", models.ReplenishmentStatusProcessing).Error; err != nil {
		return err
	}

	s.logger.Info("Replenishment plan processing started",
		zap.String("planId", planID),
	)

	return nil
}

func (s *ReplenishmentService) CompletePlan(planID string, receivedQuantity int) error {
	var plan models.ReplenishmentPlan
	if err := s.db.First(&plan, "id = ? AND status = ?", planID, models.ReplenishmentStatusProcessing).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("processing replenishment plan not found")
		}
		return err
	}

	var inventory models.Inventory
	if err := s.db.First(&inventory, "product_id = ? AND warehouse_id = ?", plan.ProductID, plan.WarehouseID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			inventory = models.Inventory{
				ProductID:         plan.ProductID,
				ProductName:       plan.ProductName,
				SKU:               plan.SKU,
				WarehouseID:       plan.WarehouseID,
				WarehouseName:     plan.WarehouseName,
				TotalQuantity:     receivedQuantity,
				AvailableQuantity: receivedQuantity,
				LockedQuantity:    0,
				WarningThreshold:  50,
			}
			if err := s.db.Create(&inventory).Error; err != nil {
				return err
			}
		} else {
			return err
		}
	} else {
		result := s.db.Model(&inventory).Updates(map[string]interface{}{
			"total_quantity":     gorm.Expr("total_quantity + ?", receivedQuantity),
			"available_quantity": gorm.Expr("available_quantity + ?", receivedQuantity),
			"last_updated":       time.Now(),
		})
		if result.Error != nil {
			return result.Error
		}
	}

	now := time.Now()
	if err := s.db.Model(&plan).Updates(map[string]interface{}{
		"status":            models.ReplenishmentStatusCompleted,
		"completed_at":       &now,
		"received_quantity":  receivedQuantity,
	}).Error; err != nil {
		return err
	}

	s.logger.Info("Replenishment plan completed",
		zap.String("planId", planID),
		zap.Int("receivedQuantity", receivedQuantity),
	)

	return nil
}

func (s *ReplenishmentService) CancelPlan(planID string) error {
	var plan models.ReplenishmentPlan
	if err := s.db.First(&plan, "id = ? AND status IN ?", planID,
		[]models.ReplenishmentStatus{
			models.ReplenishmentStatusPending,
			models.ReplenishmentStatusApproved,
		},
	).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("cancellable replenishment plan not found")
		}
		return err
	}

	if err := s.db.Model(&plan).Update("status", models.ReplenishmentStatusCancelled).Error; err != nil {
		return err
	}

	s.logger.Info("Replenishment plan cancelled",
		zap.String("planId", planID),
	)

	return nil
}

func (s *ReplenishmentService) GenerateIntelligentPlans() error {
	s.logger.Info("Starting intelligent replenishment plan generation...")

	var inventories []models.Inventory
	if err := s.db.Find(&inventories).Error; err != nil {
		return err
	}

	for _, inv := range inventories {
		if err := s.evaluateAndGeneratePlan(&inv); err != nil {
			s.logger.Error("Failed to evaluate inventory for replenishment",
				zap.String("productId", inv.ProductID),
				zap.Error(err),
			)
			continue
		}
	}

	s.logger.Info("Intelligent replenishment plan generation completed")
	return nil
}

func (s *ReplenishmentService) evaluateAndGeneratePlan(inv *models.Inventory) error {
	dailySalesAvg, err := s.calculateDailySalesAverage(inv.ProductID, inv.WarehouseID)
	if err != nil {
		dailySalesAvg = 10.0
	}

	safetyStock := int(dailySalesAvg * float64(s.config.Replenishment.SafetyStockDays))
	leadTimeDemand := int(dailySalesAvg * float64(s.config.Replenishment.LeadTimeDays))
	reorderPoint := safetyStock + leadTimeDemand

	if inv.AvailableQuantity > reorderPoint {
		return nil
	}

	var existingPlan models.ReplenishmentPlan
	err = s.db.First(&existingPlan,
		"product_id = ? AND warehouse_id = ? AND status IN ?",
		inv.ProductID, inv.WarehouseID,
		[]models.ReplenishmentStatus{
			models.ReplenishmentStatusPending,
			models.ReplenishmentStatusApproved,
			models.ReplenishmentStatusProcessing,
		},
	).Error

	if err == nil {
		return nil
	}

	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	recommendedQty := safetyStock + leadTimeDemand*2 - inv.AvailableQuantity
	if recommendedQty < 50 {
		recommendedQty = 50
	}

	plan := models.ReplenishmentPlan{
		PlanNo:            s.generatePlanNo(),
		ProductID:         inv.ProductID,
		ProductName:       inv.ProductName,
		SKU:               inv.SKU,
		WarehouseID:       inv.WarehouseID,
		WarehouseName:     inv.WarehouseName,
		CurrentStock:      inv.AvailableQuantity,
		RecommendedQuantity: recommendedQty,
		SafetyStock:       safetyStock,
		LeadTimeDays:      s.config.Replenishment.LeadTimeDays,
		DailySalesAverage: dailySalesAvg,
		Status:            models.ReplenishmentStatusPending,
	}

	if err := s.db.Create(&plan).Error; err != nil {
		return err
	}

	s.logger.Info("Intelligent replenishment plan generated",
		zap.String("planNo", plan.PlanNo),
		zap.String("productId", plan.ProductID),
		zap.Int("recommendedQuantity", plan.RecommendedQuantity),
		zap.Float64("dailySalesAvg", plan.DailySalesAverage),
	)

	return nil
}

func (s *ReplenishmentService) calculateDailySalesAverage(productID, warehouseID string) (float64, error) {
	days := s.config.Replenishment.SalesHistoryDays
	startDate := time.Now().AddDate(0, 0, -days)

	var totalSales int64
	if err := s.db.Model(&models.SalesHistory{}).
		Where("product_id = ? AND warehouse_id = ? AND sale_date >= ?", productID, warehouseID, startDate).
		Select("COALESCE(SUM(quantity), 0)").
		Scan(&totalSales).Error; err != nil {
		return 0, err
	}

	if totalSales == 0 {
		return 10.0, nil
	}

	return float64(totalSales) / float64(days), nil
}

func (s *ReplenishmentService) generatePlanNo() string {
	now := time.Now()
	timestamp := now.Format("20060102150405")
	random := uuid.New().String()[:8]
	return fmt.Sprintf("RPL%s%s", timestamp, random)
}
