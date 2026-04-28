package controllers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"

	"ecommerce-backend-go/models"
	"ecommerce-backend-go/services"
)

type InventoryController struct {
	inventoryService *services.InventoryService
	logger           *zap.Logger
}

func NewInventoryController(inventoryService *services.InventoryService, logger *zap.Logger) *InventoryController {
	return &InventoryController{
		inventoryService: inventoryService,
		logger:           logger,
	}
}

func (c *InventoryController) GetInventories(ctx *gin.Context) {
	page, err := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	if err != nil || page < 1 {
		page = 1
	}

	pageSize, err := strconv.Atoi(ctx.DefaultQuery("pageSize", "10"))
	if err != nil || pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	sku := ctx.Query("sku")
	productName := ctx.Query("productName")
	warehouseID := ctx.Query("warehouseId")

	result, err := c.inventoryService.GetInventories(page, pageSize, sku, productName, warehouseID)
	if err != nil {
		c.logger.Error("Failed to get inventories", zap.Error(err))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get inventories",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    result,
	})
}

func (c *InventoryController) GetInventoryByID(ctx *gin.Context) {
	id := ctx.Param("inventoryId")
	if id == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Inventory ID is required",
		})
		return
	}

	inventory, err := c.inventoryService.GetInventoryByID(id)
	if err != nil {
		if err.Error() == "inventory not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Inventory not found",
			})
			return
		}
		c.logger.Error("Failed to get inventory", zap.Error(err), zap.String("id", id))
		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get inventory",
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    inventory,
	})
}

func (c *InventoryController) LockInventory(ctx *gin.Context) {
	var req models.LockInventoryRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Invalid request body: " + err.Error(),
		})
		return
	}

	lockID, err := c.inventoryService.LockInventory(req)
	if err != nil {
		c.logger.Error("Failed to lock inventory",
			zap.Error(err),
			zap.String("productId", req.ProductID),
			zap.String("warehouseId", req.WarehouseID),
			zap.Int("quantity", req.Quantity),
		)

		if err.Error() == "insufficient available inventory" {
			ctx.JSON(http.StatusBadRequest, models.ApiResponse{
				Success: false,
				Error:   "Insufficient available inventory",
			})
			return
		}

		if err.Error() == "inventory is currently locked by another request" {
			ctx.JSON(http.StatusConflict, models.ApiResponse{
				Success: false,
				Error:   "Inventory is currently locked by another request",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to lock inventory: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    gin.H{"lockId": lockID},
		Message: "Inventory locked successfully",
	})
}

func (c *InventoryController) UnlockInventory(ctx *gin.Context) {
	var req models.UnlockInventoryRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Invalid request body: " + err.Error(),
		})
		return
	}

	if err := c.inventoryService.UnlockInventory(req.LockID); err != nil {
		c.logger.Error("Failed to unlock inventory",
			zap.Error(err),
			zap.String("lockId", req.LockID),
		)

		if err.Error() == "active lock not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Active lock not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to unlock inventory: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Inventory unlocked successfully",
	})
}

func (c *InventoryController) DeductInventory(ctx *gin.Context) {
	var req models.DeductInventoryRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Invalid request body: " + err.Error(),
		})
		return
	}

	if err := c.inventoryService.DeductInventory(req.LockID); err != nil {
		c.logger.Error("Failed to deduct inventory",
			zap.Error(err),
			zap.String("lockId", req.LockID),
		)

		if err.Error() == "active lock not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Active lock not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to deduct inventory: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Inventory deducted successfully",
	})
}

func (c *InventoryController) GetWarehouseStats(ctx *gin.Context) {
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

func (c *InventoryController) RestoreInventory(ctx *gin.Context) {
	var req models.RestoreInventoryRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Invalid request body: " + err.Error(),
		})
		return
	}

	if err := c.inventoryService.RestoreInventory(req.LockID); err != nil {
		c.logger.Error("Failed to restore inventory",
			zap.Error(err),
			zap.String("lockId", req.LockID),
		)

		if err.Error() == "active lock not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Active lock not found",
			})
			return
		}

		if err.Error() == "only deducted locks can be restored" {
			ctx.JSON(http.StatusBadRequest, models.ApiResponse{
				Success: false,
				Error:   "Only deducted locks can be restored",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to restore inventory: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Message: "Inventory restored successfully",
	})
}

func (c *InventoryController) GetLockStatus(ctx *gin.Context) {
	lockID := ctx.Param("lockId")
	if lockID == "" {
		ctx.JSON(http.StatusBadRequest, models.ApiResponse{
			Success: false,
			Error:   "Lock ID is required",
		})
		return
	}

	response, err := c.inventoryService.GetLockStatus(lockID)
	if err != nil {
		c.logger.Error("Failed to get lock status",
			zap.Error(err),
			zap.String("lockId", lockID),
		)

		if err.Error() == "lock not found" {
			ctx.JSON(http.StatusNotFound, models.ApiResponse{
				Success: false,
				Error:   "Lock not found",
			})
			return
		}

		ctx.JSON(http.StatusInternalServerError, models.ApiResponse{
			Success: false,
			Error:   "Failed to get lock status: " + err.Error(),
		})
		return
	}

	ctx.JSON(http.StatusOK, models.ApiResponse{
		Success: true,
		Data:    response,
	})
}
