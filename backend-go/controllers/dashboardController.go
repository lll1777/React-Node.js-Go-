package controllers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"

	"ecommerce-backend-go/models"
	"ecommerce-backend-go/services"
)

type DashboardController struct {
	inventoryService *services.InventoryService
	alertService     *services.AlertService
	logger           *zap.Logger
}

func NewDashboardController(
	inventoryService *services.InventoryService,
	alertService *services.AlertService,
	logger *zap.Logger,
) *DashboardController {
	return &DashboardController{
		inventoryService: inventoryService,
		alertService:     alertService,
		logger:           logger,
	}
}

func (c *DashboardController) GetRealTimeStats(ctx *gin.Context) {
	totalInventory, err := c.inventoryService.GetTotalInventory()
	if err != nil {
		c.logger.Error("Failed to get total inventory", zap.Error(err))
		totalInventory = 0
	}

	lowStockItems, err := c.inventoryService.GetLowStockItems()
	if err != nil {
		c.logger.Error("Failed to get low stock items", zap.Error(err))
		lowStockItems = 0
	}

	activeAlerts, err := c.alertService.GetActiveAlertsCount()
	if err != nil {
		c.logger.Error("Failed to get active alerts count", zap.Error(err))
		activeAlerts = 0
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data: gin.H{
			"totalInventory": totalInventory,
			"lowStockItems":  lowStockItems,
			"activeAlerts":   activeAlerts,
		},
	})
}

func (c *DashboardController) GetWarehouseStats(ctx *gin.Context) {
	stats, err := c.inventoryService.GetWarehouseStats()
	if err != nil {
		c.logger.Error("Failed to get warehouse stats", zap.Error(err))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get warehouse stats",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    stats,
	})
}
