package routes

import (
	"github.com/gin-gonic/gin"
	"github.com/go-redis/redis/v8"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"ecommerce-backend-go/config"
	"ecommerce-backend-go/controllers"
	"ecommerce-backend-go/services"
)

func SetupRouter(
	db *gorm.DB,
	redisClient *redis.Client,
	logger *zap.Logger,
	cfg *config.Config,
) *gin.Engine {
	if cfg.Server.Mode == "production" {
		gin.SetMode(gin.ReleaseMode)
	} else {
		gin.SetMode(gin.DebugMode)
	}

	r := gin.New()

	r.Use(gin.Logger())
	r.Use(gin.Recovery())

	r.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, accept, origin, Cache-Control, X-Requested-With")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS, GET, PUT, DELETE")

		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}

		c.Next()
	})

	inventoryService := services.NewInventoryService(db, redisClient, logger, cfg)
	alertService := services.NewAlertService(db, redisClient, logger, cfg)
	replenishmentService := services.NewReplenishmentService(db, redisClient, logger, cfg)

	inventoryController := controllers.NewInventoryController(inventoryService, logger)
	alertController := controllers.NewAlertController(alertService, logger)
	replenishmentController := controllers.NewReplenishmentController(replenishmentService, logger)
	dashboardController := controllers.NewDashboardController(inventoryService, alertService, logger)

	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"success": true,
			"data": gin.H{
				"status":    "ok",
				"service":   "ecommerce-backend-go",
				"timestamp": gin.H{},
			},
		})
	})

	api := r.Group("/go-api")
	{
		api.GET("/inventories", inventoryController.GetInventories)
		api.GET("/inventories/:inventoryId", inventoryController.GetInventoryByID)
		api.POST("/inventories/lock", inventoryController.LockInventory)
		api.POST("/inventories/unlock", inventoryController.UnlockInventory)
		api.POST("/inventories/deduct", inventoryController.DeductInventory)
		api.POST("/inventories/restore", inventoryController.RestoreInventory)
		api.GET("/inventories/locks/:lockId", inventoryController.GetLockStatus)
		api.GET("/inventories/warehouse-stats", inventoryController.GetWarehouseStats)

		api.GET("/alerts", alertController.GetAlerts)
		api.GET("/alerts/:alertId", alertController.GetAlertByID)
		api.PUT("/alerts/:alertId/resolve", alertController.ResolveAlert)
		api.GET("/alerts/active/count", alertController.GetActiveAlertsCount)

		api.GET("/replenishment/plans", replenishmentController.GetPlans)
		api.GET("/replenishment/plans/:planId", replenishmentController.GetPlanByID)
		api.POST("/replenishment/plans", replenishmentController.CreatePlan)
		api.POST("/replenishment/plans/:planId/approve", replenishmentController.ApprovePlan)
		api.POST("/replenishment/plans/:planId/process", replenishmentController.StartProcessing)
		api.POST("/replenishment/plans/:planId/complete", replenishmentController.CompletePlan)
		api.POST("/replenishment/plans/:planId/cancel", replenishmentController.CancelPlan)

		api.GET("/dashboard/realtime", dashboardController.GetRealTimeStats)
		api.GET("/dashboard/warehouse-stats", dashboardController.GetWarehouseStats)
	}

	return r
}
