export interface Order {
  id: string;
  orderNo: string;
  customerId: string;
  customerName: string;
  status: OrderStatus;
  items: OrderItem[];
  totalAmount: number;
  shippingAddress: ShippingAddress;
  createdAt: Date;
  updatedAt: Date;
  estimatedDelivery?: Date;
  trackingNo?: string;
  logisticsCompany?: string;
  refundAmount?: number;
  refundReason?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  warehouseId: string;
  lockId?: string;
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

export interface OrderStatusTransition {
  from: OrderStatus;
  to: OrderStatus;
  reason?: string;
  operator?: string;
  timestamp: Date;
}

export interface LogisticsTracking {
  id: string;
  orderId: string;
  orderNo: string;
  trackingNo: string;
  logisticsCompany: string;
  status: LogisticsStatus;
  events: LogisticsEvent[];
  createdAt: Date;
  estimatedDelivery?: Date;
}

export interface LogisticsEvent {
  id: string;
  trackingId: string;
  eventType: string;
  description: string;
  location: string;
  eventTime: Date;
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

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  province: string;
  city: string;
  address: string;
  capacity: number;
  status: 'active' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiResponse<T = void> {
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

export interface CreateOrderRequest {
  customerId: string;
  customerName: string;
  shippingAddress: ShippingAddress;
  items: CreateOrderItemRequest[];
}

export interface CreateOrderItemRequest {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  warehouseId: string;
}

export interface UpdateOrderStatusRequest {
  status: OrderStatus;
  reason?: string;
  operator?: string;
}

export interface ApplyRefundRequest {
  reason: string;
  amount: number;
}

export interface CreateShipmentRequest {
  orderId: string;
  logisticsCompany: string;
  trackingNo: string;
}

export interface UpdateLogisticsRequest {
  trackingNo: string;
  eventType: string;
  description: string;
  location: string;
  operator?: string;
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

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface OrderQueryParams extends PaginationParams {
  orderNo?: string;
  customerName?: string;
  status?: OrderStatus;
  startDate?: Date;
  endDate?: Date;
}

export interface InventoryQueryParams extends PaginationParams {
  sku?: string;
  productName?: string;
  warehouseId?: string;
}
