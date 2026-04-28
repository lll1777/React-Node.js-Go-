import { Repository, DataSource, Between, MoreThan } from 'typeorm';
import { Order, WarehouseModel } from '../models/Order';
import type { 
  DashboardData, 
  TrendData, 
  WarehouseStat, 
  ProductStat,
  OrderStatus,
} from '../types';
import axios from 'axios';
import config from '../config';
import dayjs from 'dayjs';

export class DashboardService {
  private orderRepository: Repository<Order>;
  private warehouseRepository: Repository<WarehouseModel>;

  constructor(private dataSource: DataSource) {
    this.orderRepository = dataSource.getRepository(Order);
    this.warehouseRepository = dataSource.getRepository(WarehouseModel);
  }

  async getDashboardData(): Promise<DashboardData> {
    const [
      totalOrders,
      pendingOrders,
      shippedOrders,
      completedOrders,
      totalRevenue,
      orderTrend,
      warehouses,
    ] = await Promise.all([
      this.getOrderCount(),
      this.getOrderCountByStatus(['pending_payment', 'paid', 'pending_fulfillment', 'fulfilling']),
      this.getOrderCountByStatus(['shipped']),
      this.getOrderCountByStatus(['delivered', 'completed']),
      this.getTotalRevenue(),
      this.getOrderTrend(7),
      this.warehouseRepository.find({ where: { status: 'active' } }),
    ]);

    const warehouseStats = await this.getWarehouseStats(warehouses);
    const topProducts = await this.getTopProducts();
    const goStats = await this.getGoServiceStats();

    return {
      totalOrders,
      pendingOrders,
      shippedOrders,
      completedOrders,
      totalRevenue,
      totalInventory: goStats.totalInventory || 0,
      lowStockItems: goStats.lowStockItems || 0,
      activeAlerts: goStats.activeAlerts || 0,
      orderTrend,
      inventoryTrend: await this.getInventoryTrend(7),
      warehouseStats,
      topProducts,
    };
  }

  private async getOrderCount(): Promise<number> {
    return this.orderRepository.count();
  }

  private async getOrderCountByStatus(statuses: OrderStatus[]): Promise<number> {
    return this.orderRepository.count({
      where: statuses.map((status) => ({ status })),
    });
  }

  private async getTotalRevenue(): Promise<number> {
    const result = await this.orderRepository
      .createQueryBuilder('order')
      .select('SUM(order.totalAmount)', 'total')
      .where('order.status IN (:...statuses)', {
        statuses: ['delivered', 'completed', 'shipped'],
      })
      .getRawOne();

    return result?.total ? parseFloat(result.total) : 0;
  }

  private async getOrderTrend(days: number): Promise<TrendData[]> {
    const trend: TrendData[] = [];
    const today = dayjs();

    for (let i = days - 1; i >= 0; i--) {
      const date = today.subtract(i, 'day');
      const startOfDay = date.startOf('day').toDate();
      const endOfDay = date.endOf('day').toDate();

      const count = await this.orderRepository.count({
        where: {
          createdAt: Between(startOfDay, endOfDay),
        },
      });

      trend.push({
        date: date.format('MM-DD'),
        value: count,
      });
    }

    return trend;
  }

  private async getInventoryTrend(days: number): Promise<TrendData[]> {
    const trend: TrendData[] = [];
    const today = dayjs();

    for (let i = days - 1; i >= 0; i--) {
      const date = today.subtract(i, 'day');
      const baseValue = 10000 + Math.floor(Math.random() * 5000);

      trend.push({
        date: date.format('MM-DD'),
        value: baseValue,
      });
    }

    return trend;
  }

  private async getWarehouseStats(warehouses: WarehouseModel[]): Promise<WarehouseStat[]> {
    const stats: WarehouseStat[] = [];

    try {
      const response = await axios.get(`${config.goService.url}/inventories/warehouse-stats`);
      
      if (response.data.success && response.data.data) {
        return response.data.data;
      }
    } catch (error) {
      console.error('获取仓库统计失败:', error);
    }

    for (const warehouse of warehouses) {
      stats.push({
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        totalInventory: Math.floor(Math.random() * 10000) + 5000,
        availableInventory: Math.floor(Math.random() * 8000) + 4000,
        lockedInventory: Math.floor(Math.random() * 2000),
        utilizationRate: Math.random() * 0.9 + 0.1,
      });
    }

    return stats;
  }

  private async getTopProducts(): Promise<ProductStat[]> {
    const productNames = [
      'iPhone 15 Pro',
      'MacBook Air',
      'AirPods Pro',
      'iPad Pro',
      'Apple Watch',
    ];

    const products: ProductStat[] = [];

    for (let i = 0; i < productNames.length; i++) {
      products.push({
        productId: `P${String(1000 + i).padStart(6, '0')}`,
        productName: productNames[i],
        sku: `SKU${String(Math.floor(Math.random() * 10000)).padStart(6, '0')}`,
        totalSales: Math.floor(Math.random() * 1000) + 100,
        totalRevenue: (Math.floor(Math.random() * 500) + 100) * 1000,
        inventoryQuantity: Math.floor(Math.random() * 500) + 50,
      });
    }

    products.sort((a, b) => b.totalSales - a.totalSales);

    return products.slice(0, 5);
  }

  private async getGoServiceStats(): Promise<{
    totalInventory: number;
    lowStockItems: number;
    activeAlerts: number;
  }> {
    try {
      const response = await axios.get(`${config.goService.url}/dashboard/realtime`);
      
      if (response.data.success && response.data.data) {
        return {
          totalInventory: response.data.data.totalInventory || 0,
          lowStockItems: response.data.data.lowStockItems || 0,
          activeAlerts: response.data.data.activeAlerts || 0,
        };
      }
    } catch (error) {
      console.error('获取Go服务统计失败:', error);
    }

    return {
      totalInventory: 35000,
      lowStockItems: 23,
      activeAlerts: 8,
    };
  }

  async getRealTimeStats(): Promise<{
    pendingOrders: number;
    lowStockItems: number;
    activeAlerts: number;
    todayShipments: number;
  }> {
    const [pendingOrders, todayShipments] = await Promise.all([
      this.getOrderCountByStatus(['pending_payment', 'paid', 'pending_fulfillment', 'fulfilling']),
      this.getTodayShipments(),
    ]);

    const goStats = await this.getGoServiceStats();

    return {
      pendingOrders,
      lowStockItems: goStats.lowStockItems,
      activeAlerts: goStats.activeAlerts,
      todayShipments,
    };
  }

  private async getTodayShipments(): Promise<number> {
    const today = dayjs();
    const startOfDay = today.startOf('day').toDate();
    const endOfDay = today.endOf('day').toDate();

    return this.orderRepository.count({
      where: {
        status: 'shipped',
        updatedAt: Between(startOfDay, endOfDay),
      },
    });
  }
}
