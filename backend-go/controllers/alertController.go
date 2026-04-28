package controllers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"

	"ecommerce-backend-go/models"
	"ecommerce-backend-go/services"
)

type AlertController struct {
	alertService *services.AlertService
	logger       *zap.Logger
}

func NewAlertController(alertService *services.AlertService, logger *zap.Logger) *AlertController {
	return &AlertController{
		alertService: alertService,
		logger:       logger,
	}
}

func (c *AlertController) GetAlerts(ctx *gin.Context) {
	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		page = 1
	}

	pageSize, err := strconv.Atoi(ctx.DefaultQuery("pageSize", "10"))
	if err != nil || pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	status := ctx.Query("status")
	alertType := ctx.Query("alertType")

	result, err := c.alertService.GetAlerts(page, pageSize, status, alertType)
	if err != nil {
		c.logger.Error("Failed to get alerts", zap.Error(err))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get alerts",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    result,
	})
}

func (c *AlertController) GetAlertByID(ctx *gin.Context) {
	id := ctx.Param("alertId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Alert ID is required",
		})
		return
	}

	alert, err := c.alertService.GetAlertByID(id)
	if err != nil {
		if err.Error() == "alert not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Alert not found",
			})
			return
		}
		c.logger.Error("Failed to get alert", zap.Error(err), zap.String("id", id))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get alert",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    alert,
	})
}

func (c *AlertController) ResolveAlert(ctx *gin.Context) {
	id := ctx.Param("alertId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Alert ID is required",
		})
		return
	}

	if err := c.alertService.ResolveAlert(id); err != nil {
		c.logger.Error("Failed to resolve alert", zap.Error(err), zap.String("id", id))

		if err.Error() == "active alert not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Active alert not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to resolve alert: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Alert resolved successfully",
	})
}

func (c *AlertController) GetActiveAlertsCount(ctx *gin.Context) {
	count, err := c.alertService.GetActiveAlertsCount()
	if err != nil {
		c.logger.Error("Failed to get active alerts count", zap.Error(err))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get active alerts count",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    gin.H{"count": count},
	})
}
