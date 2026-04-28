import axios from 'axios';
import type { 
  Order, OrderStatus, Inventory, Warehouse, LogisticsTracking, 
  InventoryAlert, ReplenishmentPlan, DashboardData, ApiResponse, PageData 
} from '../types';

const nodeApi = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const goApi = axios.create({
  baseURL: '/go-api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const orderService = {
  createOrder: (orderData: Partial<Order>) => 
    nodeApi.post<ApiResponse<Order>>('/orders', orderData),
  
  getOrders: (params?: { page?: number; pageSize?: number; status?: OrderStatus }) => 
    nodeApi.get<ApiResponse<PageData<Order>>>('/orders', { params }),
  
  getOrderById: (orderId: string) => 
    nodeApi.get<ApiResponse<Order>>(`/orders/${orderId}`),
  
  updateOrderStatus: (orderId: string, status: OrderStatus, reason?: string) => 
    nodeApi.put<ApiResponse<Order>>(`/orders/${orderId}/status`, { status, reason }),
  
  cancelOrder: (orderId: string, reason: string) => 
    nodeApi.post<ApiResponse<Order>>(`/orders/${orderId}/cancel`, { reason }),
  
  applyRefund: (orderId: string, data: { reason: string; amount: number }) => 
    nodeApi.post<ApiResponse<Order>>(`/orders/${orderId}/refund`, data),
};

export const inventoryService = {
  getInventories: (params?: { 
    page?: number; 
    pageSize?: number; 
    warehouseId?: string;
    sku?: string;
  }) => 
    goApi.get<ApiResponse<PageData<Inventory>>>('/inventories', { params }),
  
  getInventoryById: (inventoryId: string) => 
    goApi.get<ApiResponse<Inventory>>(`/inventories/${inventoryId}`),
  
  lockInventory: (data: { 
    orderId: string; 
    productId: string; 
    warehouseId: string; 
    quantity: number 
  }) => 
    goApi.post<ApiResponse<{ lockId: string }>>('/inventories/lock', data),
  
  unlockInventory: (lockId: string) => 
    goApi.post<ApiResponse>('/inventories/unlock', { lockId }),
  
  deductInventory: (lockId: string) => 
    goApi.post<ApiResponse>('/inventories/deduct', { lockId }),
};

export const warehouseService = {
  getWarehouses: () => 
    nodeApi.get<ApiResponse<Warehouse[]>>('/warehouses'),
  
  getWarehouseById: (warehouseId: string) => 
    nodeApi.get<ApiResponse<Warehouse>>(`/warehouses/${warehouseId}`),
};

export const logisticsService = {
  createShipment: (data: { 
    orderId: string; 
    logisticsCompany: string; 
    trackingNo: string 
  }) => 
    nodeApi.post<ApiResponse<LogisticsTracking>>('/logistics/ship', data),
  
  getTracking: (trackingNo: string) => 
    nodeApi.get<ApiResponse<LogisticsTracking>>(`/logistics/tracking/${trackingNo}`),
  
  getTrackingByOrderId: (orderId: string) => 
    nodeApi.get<ApiResponse<LogisticsTracking>>(`/logistics/orders/${orderId}/tracking`),
  
  updateTracking: (data: { 
    trackingNo: string; 
    eventType: string; 
    description: string;
    location: string;
  }) => 
    nodeApi.post<ApiResponse>('/logistics/callback', data),
};

export const alertService = {
  getAlerts: (params?: { 
    page?: number; 
    pageSize?: number; 
    status?: 'active' | 'resolved';
    alertType?: 'low_stock' | 'out_of_stock' | 'over_stock';
  }) => 
    goApi.get<ApiResponse<PageData<InventoryAlert>>>('/alerts', { params }),
  
  resolveAlert: (alertId: string) => 
    goApi.put<ApiResponse>(`/alerts/${alertId}/resolve`),
};

export const replenishmentService = {
  getPlans: (params?: { 
    page?: number; 
    pageSize?: number; 
    status?: 'pending' | 'approved' | 'processing' | 'completed' | 'cancelled';
  }) => 
    goApi.get<ApiResponse<PageData<ReplenishmentPlan>>>('/replenishment/plans', { params }),
  
  getPlanById: (planId: string) => 
    goApi.get<ApiResponse<ReplenishmentPlan>>(`/replenishment/plans/${planId}`),
  
  createPlan: (data: Partial<ReplenishmentPlan>) => 
    goApi.post<ApiResponse<ReplenishmentPlan>>('/replenishment/plans', data),
  
  approvePlan: (planId: string) => 
    goApi.post<ApiResponse>(`/replenishment/plans/${planId}/approve`),
  
  completePlan: (planId: string, receivedQuantity: number) => 
    goApi.post<ApiResponse>(`/replenishment/plans/${planId}/complete`, { receivedQuantity }),
};

export const dashboardService = {
  getDashboardData: () => 
    nodeApi.get<ApiResponse<DashboardData>>('/dashboard'),
  
  getRealTimeStats: () => 
    goApi.get<ApiResponse<{ 
      pendingOrders: number;
      lowStockItems: number;
      activeAlerts: number;
      todayShipments: number;
    }>>('/dashboard/realtime'),
};

export default {
  nodeApi,
  goApi,
  orderService,
  inventoryService,
  warehouseService,
  logisticsService,
  alertService,
  replenishmentService,
  dashboardService,
};
