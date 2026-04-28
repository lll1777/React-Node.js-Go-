export interface Order {
  id: string;
  orderNo: string;
  customerId: string;
  customerName: string;
  status: OrderStatus;
  items: OrderItem[];
  totalAmount: number;
  shippingAddress: ShippingAddress;
  createdAt: string;
  updatedAt: string;
  estimatedDelivery?: string;
  trackingNo?: string;
  logisticsCompany?: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  warehouseId: string;
}

export interface ShippingAddress {
  province: string;
  city: string;
  district: string;
  address: string;
  receiverName: string;
  receiverPhone: string;
}

export type OrderStatus = 
  | 'pending_payment'
  | 'paid'
  | 'pending_fulfillment'
  | 'fulfilling'
  | 'shipped'
  | 'delivered'
  | 'completed'
  | 'pending_refund'
  | 'refunding'
  | 'refunded'
  | 'cancelled';

export interface Inventory {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  totalQuantity: number;
  availableQuantity: number;
  lockedQuantity: number;
  warningThreshold: number;
  lastUpdated: string;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  province: string;
  city: string;
  address: string;
  capacity: number;
  status: 'active' | 'inactive';
}

export interface LogisticsTracking {
  id: string;
  orderId: string;
  orderNo: string;
  trackingNo: string;
  logisticsCompany: string;
  status: LogisticsStatus;
  events: LogisticsEvent[];
  createdAt: string;
  estimatedDelivery?: string;
}

export interface LogisticsEvent {
  id: string;
  trackingId: string;
  eventType: string;
  description: string;
  location: string;
  eventTime: string;
  operator?: string;
}

export type LogisticsStatus = 
  | 'pending'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'failed_delivery'
  | 'returned';

export interface InventoryAlert {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  alertType: 'low_stock' | 'out_of_stock' | 'over_stock';
  currentQuantity: number;
  threshold: number;
  status: 'active' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
}

export interface ReplenishmentPlan {
  id: string;
  planNo: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  currentStock: number;
  recommendedQuantity: number;
  safetyStock: number;
  leadTimeDays: number;
  dailySalesAverage: number;
  status: 'pending' | 'approved' | 'processing' | 'completed' | 'cancelled';
  createdAt: string;
}

export interface DashboardData {
  totalOrders: number;
  pendingOrders: number;
  shippedOrders: number;
  completedOrders: number;
  totalRevenue: number;
  totalInventory: number;
  lowStockItems: number;
  activeAlerts: number;
  orderTrend: TrendData[];
  inventoryTrend: TrendData[];
  warehouseStats: WarehouseStat[];
  topProducts: ProductStat[];
}

export interface TrendData {
  date: string;
  value: number;
}

export interface WarehouseStat {
  warehouseId: string;
  warehouseName: string;
  totalInventory: number;
  availableInventory: number;
  lockedInventory: number;
  utilizationRate: number;
}

export interface ProductStat {
  productId: string;
  productName: string;
  sku: string;
  totalSales: number;
  totalRevenue: number;
  inventoryQuantity: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PageData<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
