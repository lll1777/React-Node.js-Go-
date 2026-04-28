package models

import (
	"time"

	"gorm.io/gorm"
)

type Inventory struct {
	ID                 string         `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	ProductID          string         `json:"productId" gorm:"type:uuid;not null;index:idx_product_warehouse,unique,priority:1"`
	ProductName        string         `json:"productName" gorm:"type:varchar(200);not null"`
	SKU                string         `json:"sku" gorm:"type:varchar(50);not null;index"`
	WarehouseID        string         `json:"warehouseId" gorm:"type:uuid;not null;index:idx_product_warehouse,unique,priority:2"`
	WarehouseName      string         `json:"warehouseName" gorm:"type:varchar(100);not null"`
	TotalQuantity      int            `json:"totalQuantity" gorm:"type:integer;not null;default:0;check:total_quantity >= 0"`
	AvailableQuantity  int            `json:"availableQuantity" gorm:"type:integer;not null;default:0;check:available_quantity >= 0"`
	LockedQuantity     int            `json:"lockedQuantity" gorm:"type:integer;not null;default:0;check:locked_quantity >= 0"`
	WarningThreshold   int            `json:"warningThreshold" gorm:"type:integer;not null;default:50"`
	Version            int64          `json:"-" gorm:"type:bigint;not null;default:0"`
	LastUpdated        time.Time      `json:"lastUpdated" gorm:"autoUpdateTime"`
	CreatedAt          time.Time      `json:"createdAt" gorm:"autoCreateTime"`
	UpdatedAt          time.Time      `json:"updatedAt" gorm:"autoUpdateTime"`
	DeletedAt          gorm.DeletedAt `json:"-" gorm:"index"`
}

func (Inventory) TableName() string {
	return "inventories"
}

type InventoryLock struct {
	ID              string         `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	OrderID         string         `json:"orderId" gorm:"type:uuid;not null;index"`
	ProductID       string         `json:"productId" gorm:"type:uuid;not null;index"`
	WarehouseID     string         `json:"warehouseId" gorm:"type:uuid;not null;index"`
	SKU             string         `json:"sku" gorm:"type:varchar(50);not null"`
	Quantity        int            `json:"quantity" gorm:"type:integer;not null"`
	Status          LockStatus     `json:"status" gorm:"type:varchar(20);not null;default:'locked'"`
	LockTime        time.Time      `json:"lockTime" gorm:"autoCreateTime"`
	ExpireTime      time.Time      `json:"expireTime" gorm:"not null"`
	ReleasedAt      *time.Time     `json:"releasedAt,omitempty"`
	DeductedAt      *time.Time     `json:"deductedAt,omitempty"`
	CreatedAt       time.Time      `json:"createdAt" gorm:"autoCreateTime"`
	UpdatedAt       time.Time      `json:"updatedAt" gorm:"autoUpdateTime"`
	DeletedAt       gorm.DeletedAt `json:"-" gorm:"index"`
}

func (InventoryLock) TableName() string {
	return "inventory_locks"
}

type LockStatus string

const (
	LockStatusLocked   LockStatus = "locked"
	LockStatusReleased LockStatus = "released"
	LockStatusDeducted LockStatus = "deducted"
	LockStatusExpired  LockStatus = "expired"
)

type InventoryAlert struct {
	ID              string         `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	ProductID       string         `json:"productId" gorm:"type:uuid;not null;index"`
	ProductName     string         `json:"productName" gorm:"type:varchar(200);not null"`
	SKU             string         `json:"sku" gorm:"type:varchar(50);not null;index"`
	WarehouseID     string         `json:"warehouseId" gorm:"type:uuid;not null;index"`
	WarehouseName   string         `json:"warehouseName" gorm:"type:varchar(100);not null"`
	AlertType       AlertType      `json:"alertType" gorm:"type:varchar(20);not null"`
	CurrentQuantity int            `json:"currentQuantity" gorm:"type:integer;not null"`
	Threshold       int            `json:"threshold" gorm:"type:integer;not null"`
	Status          AlertStatus    `json:"status" gorm:"type:varchar(20);not null;default:'active'"`
	ResolvedAt      *time.Time     `json:"resolvedAt,omitempty"`
	CreatedAt       time.Time      `json:"createdAt" gorm:"autoCreateTime"`
	UpdatedAt       time.Time      `json:"updatedAt" gorm:"autoUpdateTime"`
	DeletedAt       gorm.DeletedAt `json:"-" gorm:"index"`
}

func (InventoryAlert) TableName() string {
	return "inventory_alerts"
}

type AlertType string

const (
	AlertTypeLowStock  AlertType = "low_stock"
	AlertTypeOutOfStock AlertType = "out_of_stock"
	AlertTypeOverStock AlertType = "over_stock"
)

type AlertStatus string

const (
	AlertStatusActive   AlertStatus = "active"
	AlertStatusResolved AlertStatus = "resolved"
)

type ReplenishmentPlan struct {
	ID                string              `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	PlanNo            string              `json:"planNo" gorm:"type:varchar(50);uniqueIndex;not null"`
	ProductID         string              `json:"productId" gorm:"type:uuid;not null;index"`
	ProductName       string              `json:"productName" gorm:"type:varchar(200);not null"`
	SKU               string              `json:"sku" gorm:"type:varchar(50);not null;index"`
	WarehouseID       string              `json:"warehouseId" gorm:"type:uuid;not null;index"`
	WarehouseName     string              `json:"warehouseName" gorm:"type:varchar(100);not null"`
	CurrentStock      int                 `json:"currentStock" gorm:"type:integer;not null"`
	RecommendedQuantity int              `json:"recommendedQuantity" gorm:"type:integer;not null"`
	SafetyStock       int                 `json:"safetyStock" gorm:"type:integer;not null"`
	LeadTimeDays      int                 `json:"leadTimeDays" gorm:"type:integer;not null;default:3"`
	DailySalesAverage float64             `json:"dailySalesAverage" gorm:"type:decimal(10,2);not null"`
	Status            ReplenishmentStatus `json:"status" gorm:"type:varchar(20);not null;default:'pending'"`
	ApprovedAt        *time.Time          `json:"approvedAt,omitempty"`
	CompletedAt       *time.Time          `json:"completedAt,omitempty"`
	ReceivedQuantity  *int                `json:"receivedQuantity,omitempty"`
	CreatedAt         time.Time           `json:"createdAt" gorm:"autoCreateTime"`
	UpdatedAt         time.Time           `json:"updatedAt" gorm:"autoUpdateTime"`
	DeletedAt         gorm.DeletedAt      `json:"-" gorm:"index"`
}

func (ReplenishmentPlan) TableName() string {
	return "replenishment_plans"
}

type ReplenishmentStatus string

const (
	ReplenishmentStatusPending    ReplenishmentStatus = "pending"
	ReplenishmentStatusApproved   ReplenishmentStatus = "approved"
	ReplenishmentStatusProcessing ReplenishmentStatus = "processing"
	ReplenishmentStatusCompleted  ReplenishmentStatus = "completed"
	ReplenishmentStatusCancelled  ReplenishmentStatus = "cancelled"
)

type SalesHistory struct {
	ID          string         `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	ProductID   string         `json:"productId" gorm:"type:uuid;not null;index"`
	SKU         string         `json:"sku" gorm:"type:varchar(50);not null;index"`
	WarehouseID string         `json:"warehouseId" gorm:"type:uuid;not null;index"`
	Quantity    int            `json:"quantity" gorm:"type:integer;not null"`
	SaleDate    time.Time      `json:"saleDate" gorm:"not null;index"`
	CreatedAt   time.Time      `json:"createdAt" gorm:"autoCreateTime"`
	DeletedAt   gorm.DeletedAt `json:"-" gorm:"index"`
}

func (SalesHistory) TableName() string {
	return "sales_histories"
}

type Warehouse struct {
	ID        string         `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	Name      string         `json:"name" gorm:"type:varchar(100);not null"`
	Code      string         `json:"code" gorm:"type:varchar(20);uniqueIndex;not null"`
	Province  string         `json:"province" gorm:"type:varchar(50);not null"`
	City      string         `json:"city" gorm:"type:varchar(50);not null"`
	Address   string         `json:"address" gorm:"type:text;not null"`
	Capacity  int            `json:"capacity" gorm:"type:integer;not null"`
	Status    string         `json:"status" gorm:"type:varchar(20);not null;default:'active'"`
	CreatedAt time.Time      `json:"createdAt" gorm:"autoCreateTime"`
	UpdatedAt time.Time      `json:"updatedAt" gorm:"autoUpdateTime"`
	DeletedAt gorm.DeletedAt `json:"-" gorm:"index"`
}

func (Warehouse) TableName() string {
	return "warehouses"
}

type ApiResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	Message string      `json:"message,omitempty"`
}

type PageData struct {
	Items      interface{} `json:"items"`
	Total      int64       `json:"total"`
	Page       int         `json:"page"`
	PageSize   int         `json:"pageSize"`
	TotalPages int         `json:"totalPages"`
}

type LockInventoryRequest struct {
	OrderID     string `json:"orderId" binding:"required"`
	ProductID   string `json:"productId" binding:"required"`
	WarehouseID string `json:"warehouseId" binding:"required"`
	Quantity    int    `json:"quantity" binding:"required,min=1"`
}

type UnlockInventoryRequest struct {
	LockID string `json:"lockId" binding:"required"`
}

type DeductInventoryRequest struct {
	LockID string `json:"lockId" binding:"required"`
}

type RestoreInventoryRequest struct {
	LockID string `json:"lockId" binding:"required"`
}

type LockStatusResponse struct {
	LockID   string     `json:"lockId"`
	Status   LockStatus `json:"status"`
	OrderID  string     `json:"orderId"`
	Quantity int        `json:"quantity"`
}

type CreateReplenishmentPlanRequest struct {
	ProductID           string `json:"productId" binding:"required"`
	ProductName         string `json:"productName" binding:"required"`
	SKU                 string `json:"sku" binding:"required"`
	WarehouseID         string `json:"warehouseId" binding:"required"`
	WarehouseName       string `json:"warehouseName" binding:"required"`
	CurrentStock        int    `json:"currentStock" binding:"min=0"`
	RecommendedQuantity int    `json:"recommendedQuantity" binding:"required,min=1"`
	SafetyStock         int    `json:"safetyStock" binding:"min=0"`
	LeadTimeDays        int    `json:"leadTimeDays" binding:"min=1"`
}

type CompleteReplenishmentRequest struct {
	ReceivedQuantity int `json:"receivedQuantity" binding:"required,min=1"`
}
