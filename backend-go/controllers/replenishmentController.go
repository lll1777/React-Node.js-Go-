package controllers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"

	"ecommerce-backend-go/models"
	"ecommerce-backend-go/services"
)

type ReplenishmentController struct {
	replenishmentService *services.ReplenishmentService
	logger               *zap.Logger
}

func NewReplenishmentController(replenishmentService *services.ReplenishmentService, logger *zap.Logger) *ReplenishmentController {
	return &ReplenishmentController{
		replenishmentService: replenishmentService,
		logger:               logger,
	}
}

func (c *ReplenishmentController) GetPlans(ctx *gin.Context) {
	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		page = 1
	}

	pageSize, err := strconv.Atoi(ctx.DefaultQuery("pageSize", "10"))
	if err != nil || pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	status := ctx.Query("status")

	result, err := c.replenishmentService.GetPlans(page, pageSize, status)
	if err != nil {
		c.logger.Error("Failed to get replenishment plans", zap.Error(err))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get replenishment plans",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    result,
	})
}

func (c *ReplenishmentController) GetPlanByID(ctx *gin.Context) {
	id := ctx.Param("planId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Plan ID is required",
		})
		return
	}

	plan, err := c.replenishmentService.GetPlanByID(id)
	if err != nil {
		if err.Error() == "replenishment plan not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Replenishment plan not found",
			})
			return
		}
		c.logger.Error("Failed to get replenishment plan", zap.Error(err), zap.String("id", id))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get replenishment plan",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    plan,
	})
}

func (c *ReplenishmentController) CreatePlan(ctx *gin.Context) {
	var req models.CreateReplenishmentPlanRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Invalid request body: " + err.Error(),
		})
		return
	}

	if req.ProductID == "" || req.ProductName == "" || req.SKU == "" || req.WarehouseID == "" || req.WarehouseName == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Product ID, Product Name, SKU, Warehouse ID and Warehouse Name are required",
		})
		return
	}

	if req.RecommendedQuantity < 1 {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Recommended quantity must be at least 1",
		})
		return
	}

	plan, err := c.replenishmentService.CreatePlan(req)
	if err != nil {
		c.logger.Error("Failed to create replenishment plan",
			zap.Error(err),
			zap.String("productId", req.ProductID),
			zap.String("warehouseId", req.WarehouseID),
		)

		if err.Error() == "active replenishment plan already exists for this product and warehouse" {
			ctx.JSON(http.StatusConflict, models.ApiResponse{
				Success: false,
				Error:   "Active replenishment plan already exists for this product and warehouse",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to create replenishment plan: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusCreated, models.ApiResponse{
		Success: true,
		Data:    plan,
		Message: "Replenishment plan created successfully",
	})
}

func (c *ReplenishmentController) ApprovePlan(ctx *gin.Context) {
	id := ctx.Param("planId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Plan ID is required",
		})
		return
	}

	if err := c.replenishmentService.ApprovePlan(id); err != nil {
		c.logger.Error("Failed to approve replenishment plan", zap.Error(err), zap.String("id", id))

		if err.Error() == "pending replenishment plan not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Pending replenishment plan not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to approve replenishment plan: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Replenishment plan approved successfully",
	})
}

func (c *ReplenishmentController) StartProcessing(ctx *gin.Context) {
	id := ctx.Param("planId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Plan ID is required",
		})
		return
	}

	if err := c.replenishmentService.StartProcessing(id); err != nil {
		c.logger.Error("Failed to start processing replenishment plan", zap.Error(err), zap.String("id", id))

		if err.Error() == "approved replenishment plan not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Approved replenishment plan not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to start processing replenishment plan: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Replenishment plan processing started successfully",
	})
}

func (c *ReplenishmentController) CompletePlan(ctx *gin.Context) {
	id := ctx.Param("planId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Plan ID is required",
		})
		return
	}

	var req models.CompleteReplenishmentRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Invalid request body: " + err.Error(),
		})
		return
	}

	if req.ReceivedQuantity < 1 {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Received quantity must be at least 1",
		})
		return
	}

	if err := c.replenishmentService.CompletePlan(id, req.ReceivedQuantity); err != nil {
		c.logger.Error("Failed to complete replenishment plan",
			zap.Error(err),
			zap.String("id", id),
			zap.Int("receivedQuantity", req.ReceivedQuantity),
		)

		if err.Error() == "processing replenishment plan not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Processing replenishment plan not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to complete replenishment plan: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Replenishment plan completed successfully",
	})
}

func (c *ReplenishmentController) CancelPlan(ctx *gin.Context) {
	id := ctx.Param("planId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Plan ID is required",
		})
		return
	}

	if err := c.replenishmentService.CancelPlan(id); err != nil {
		c.logger.Error("Failed to cancel replenishment plan", zap.Error(err), zap.String("id", id))

		if err.Error() == "cancellable replenishment plan not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Cancellable replenishment plan not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to cancel replenishment plan: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Replenishment plan cancelled successfully",
	})
}
