package config

import (
	"fmt"
	"log"

	"github.com/spf13/viper"
)

type Config struct {
	Server      ServerConfig
	Database    DatabaseConfig
	Redis       RedisConfig
	Log         LogConfig
	Inventory   InventoryConfig
	Replenishment ReplenishmentConfig
	Alert       AlertConfig
}

type ServerConfig struct {
	Port int
	Mode string
}

type DatabaseConfig struct {
	Host         string
	Port         int
	Username     string
	Password     string
	DBName       string
	SSLMode      string
	MaxOpenConns int
	MaxIdleConns int
}

type RedisConfig struct {
	Host     string
	Port     int
	Password string
	DB       int
	PoolSize int
}

type LogConfig struct {
	Level  string
	Format string
}

type InventoryConfig struct {
	LockTimeout           int
	WarningThresholdDefault int
	OverstockThreshold    int
}

type ReplenishmentConfig struct {
	SafetyStockDays  int
	LeadTimeDays     int
	SalesHistoryDays int
}

type AlertConfig struct {
	CheckInterval       int
	LowStockPercentage  float64
	OverStockPercentage float64
}

var AppConfig *Config

func InitConfig() *Config {
	viper.SetConfigName("config")
	viper.SetConfigType("yaml")
	viper.AddConfigPath("./config")
	viper.AddConfigPath(".")

	viper.AutomaticEnv()

	if err := viper.ReadInConfig(); err != nil {
		log.Printf("警告: 无法读取配置文件: %v", err)
	}

	config := &Config{
		Server: ServerConfig{
			Port: viper.GetInt("server.port"),
			Mode: viper.GetString("server.mode"),
		},
		Database: DatabaseConfig{
			Host:         viper.GetString("database.host"),
			Port:         viper.GetInt("database.port"),
			Username:     viper.GetString("database.username"),
			Password:     viper.GetString("database.password"),
			DBName:       viper.GetString("database.dbname"),
			SSLMode:      viper.GetString("database.sslmode"),
			MaxOpenConns: viper.GetInt("database.max_open_conns"),
			MaxIdleConns: viper.GetInt("database.max_idle_conns"),
		},
		Redis: RedisConfig{
			Host:     viper.GetString("redis.host"),
			Port:     viper.GetInt("redis.port"),
			Password: viper.GetString("redis.password"),
			DB:       viper.GetInt("redis.db"),
			PoolSize: viper.GetInt("redis.pool_size"),
		},
		Log: LogConfig{
			Level:  viper.GetString("log.level"),
			Format: viper.GetString("log.format"),
		},
		Inventory: InventoryConfig{
			LockTimeout:           viper.GetInt("inventory.lock_timeout"),
			WarningThresholdDefault: viper.GetInt("inventory.warning_threshold_default"),
			OverstockThreshold:    viper.GetInt("inventory.overstock_threshold"),
		},
		Replenishment: ReplenishmentConfig{
			SafetyStockDays:  viper.GetInt("replenishment.safety_stock_days"),
			LeadTimeDays:     viper.GetInt("replenishment.lead_time_days"),
			SalesHistoryDays: viper.GetInt("replenishment.sales_history_days"),
		},
		Alert: AlertConfig{
			CheckInterval:       viper.GetInt("alert.check_interval"),
			LowStockPercentage:  viper.GetFloat64("alert.low_stock_percentage"),
			OverStockPercentage: viper.GetFloat64("alert.over_stock_percentage"),
		},
	}

	if config.Server.Port == 0 {
		config.Server.Port = 8080
	}
	if config.Server.Mode == "" {
		config.Server.Mode = "development"
	}
	if config.Database.Host == "" {
		config.Database.Host = "localhost"
	}
	if config.Database.Port == 0 {
		config.Database.Port = 5432
	}
	if config.Redis.Host == "" {
		config.Redis.Host = "localhost"
	}
	if config.Redis.Port == 0 {
		config.Redis.Port = 6379
	}
	if config.Redis.PoolSize == 0 {
		config.Redis.PoolSize = 100
	}

	AppConfig = config
	return config
}

func (c *DatabaseConfig) DSN() string {
	return fmt.Sprintf(
		"host=%s port=%d user=%s password=%s dbname=%s sslmode=%s",
		c.Host, c.Port, c.Username, c.Password, c.DBName, c.SSLMode,
	)
}

func (c *RedisConfig) Addr() string {
	return fmt.Sprintf("%s:%d", c.Host, c.Port)
}
