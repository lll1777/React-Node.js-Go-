package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-redis/redis/v8"
	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"ecommerce-backend-go/config"
	"ecommerce-backend-go/models"
	"ecommerce-backend-go/routes"
	"ecommerce-backend-go/services"
)

func main() {
	cfg := config.InitConfig()

	logger := initLogger(cfg)
	defer logger.Sync()

	logger.Info("Starting ecommerce-backend-go service...")
	logger.Info("Environment", zap.String("mode", cfg.Server.Mode))

	db, err := initDatabase(cfg, logger)
	if err != nil {
		logger.Fatal("Failed to initialize database", zap.Error(err))
	}

	redisClient, err := initRedis(cfg, logger)
	if err != nil {
		logger.Fatal("Failed to initialize Redis", zap.Error(err))
	}
	defer redisClient.Close()

	r := routes.SetupRouter(db, redisClient, logger, cfg)

	go startScheduledTasks(db, redisClient, logger, cfg)

	server := &http.Server{
		Addr:    fmt.Sprintf(":%d", cfg.Server.Port),
		Handler: r,
	}

	go func() {
		logger.Info("Server starting", zap.Int("port", cfg.Server.Port))
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Fatal("Failed to start server", zap.Error(err))
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logger.Info("Shutting down server...")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		logger.Fatal("Server forced to shutdown", zap.Error(err))
	}

	logger.Info("Server exited successfully")
}

func initLogger(cfg *config.Config) *zap.Logger {
	var loggerConfig zap.Config

	if cfg.Server.Mode == "production" {
		loggerConfig = zap.NewProductionConfig()
	} else {
		loggerConfig = zap.NewDevelopmentConfig()
		loggerConfig.EncoderConfig.EncodeLevel = zapcore.CapitalColorLevelEncoder
	}

	loggerConfig.OutputPaths = []string{"stdout"}
	loggerConfig.ErrorOutputPaths = []string{"stderr"}

	level, err := zapcore.ParseLevel(cfg.Log.Level)
	if err != nil {
		level = zapcore.InfoLevel
	}
	loggerConfig.Level = zap.NewAtomicLevelAt(level)

	logger, err := loggerConfig.Build()
	if err != nil {
		panic(fmt.Sprintf("Failed to initialize logger: %v", err))
	}

	return logger
}

func initDatabase(cfg *config.Config, logger *zap.Logger) (*gorm.DB, error) {
	logger.Info("Connecting to database...",
		zap.String("host", cfg.Database.Host),
		zap.Int("port", cfg.Database.Port),
		zap.String("dbname", cfg.Database.DBName),
	)

	dsn := cfg.Database.DSN()
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get database instance: %w", err)
	}

	sqlDB.SetMaxOpenConns(cfg.Database.MaxOpenConns)
	sqlDB.SetMaxIdleConns(cfg.Database.MaxIdleConns)

	if cfg.Server.Mode == "development" {
		logger.Info("Auto-migrating database schema...")
		if err := db.AutoMigrate(
			&models.Inventory{},
			&models.InventoryLock{},
			&models.InventoryAlert{},
			&models.ReplenishmentPlan{},
			&models.SalesHistory{},
			&models.Warehouse{},
		); err != nil {
			return nil, fmt.Errorf("failed to auto-migrate: %w", err)
		}
		logger.Info("Database migration completed")
	}

	logger.Info("Database connection established successfully")
	return db, nil
}

func initRedis(cfg *config.Config, logger *zap.Logger) (*redis.Client, error) {
	logger.Info("Connecting to Redis...",
		zap.String("host", cfg.Redis.Host),
		zap.Int("port", cfg.Redis.Port),
	)

	rdb := redis.NewClient(&redis.Options{
		Addr:     cfg.Redis.Addr(),
		Password: cfg.Redis.Password,
		DB:       cfg.Redis.DB,
		PoolSize: cfg.Redis.PoolSize,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := rdb.Ping(ctx).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to connect to Redis: %w", err)
	}

	logger.Info("Redis connection established successfully")
	return rdb, nil
}

func startScheduledTasks(
	db *gorm.DB,
	redisClient *redis.Client,
	logger *zap.Logger,
	cfg *config.Config,
) {
	logger.Info("Starting scheduled tasks...")

	inventoryService := services.NewInventoryService(db, redisClient, logger, cfg)
	alertService := services.NewAlertService(db, redisClient, logger, cfg)
	replenishmentService := services.NewReplenishmentService(db, redisClient, logger, cfg)

	lockTicker := time.NewTicker(60 * time.Second)
	defer lockTicker.Stop()

	alertTicker := time.NewTicker(time.Duration(cfg.Alert.CheckInterval) * time.Second)
	defer alertTicker.Stop()

	replenishmentTicker := time.NewTicker(300 * time.Second)
	defer replenishmentTicker.Stop()

	for {
		select {
		case <-lockTicker.C:
			logger.Debug("Running expired locks cleanup task")
			if err := inventoryService.CleanExpiredLocks(); err != nil {
				logger.Error("Failed to clean expired locks", zap.Error(err))
			}

		case <-alertTicker.C:
			logger.Debug("Running inventory alert check task")
			if err := alertService.CheckAndCreateAlerts(); err != nil {
				logger.Error("Failed to check inventory alerts", zap.Error(err))
			}

		case <-replenishmentTicker.C:
			logger.Debug("Running intelligent replenishment task")
			if err := replenishmentService.GenerateIntelligentPlans(); err != nil {
				logger.Error("Failed to generate replenishment plans", zap.Error(err))
			}
		}
	}
}
