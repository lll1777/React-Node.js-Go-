import { Repository, DataSource } from 'typeorm';
import { LogisticsTrackingModel, LogisticsEventModel, Order, OrderItemModel } from '../models/Order';
import { orderStateMachine } from '../utils/orderStateMachine';
import type { 
  LogisticsTracking, 
  LogisticsEvent, 
  LogisticsStatus,
  OrderStatus,
  CreateShipmentRequest,
  UpdateLogisticsRequest,
  PageData,
} from '../types';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import config from '../config';

export class LogisticsService {
  private trackingRepository: Repository<LogisticsTrackingModel>;
  private eventRepository: Repository<LogisticsEventModel>;
  private orderRepository: Repository<Order>;

  constructor(private dataSource: DataSource) {
    this.trackingRepository = dataSource.getRepository(LogisticsTrackingModel);
    this.eventRepository = dataSource.getRepository(LogisticsEventModel);
    this.orderRepository = dataSource.getRepository(Order);
  }

  private async deductInventory(lockId: string): Promise<boolean> {
    try {
      const response = await axios.post(
        `${config.goService.url}/go-api/inventories/deduct`,
        { lockId },
        { timeout: 10000 }
      );

      return response.data.success;
    } catch (error: any) {
      console.error('库存扣减请求失败:', error?.message);
      return false;
    }
  }

  async createShipment(request: CreateShipmentRequest): Promise<LogisticsTracking> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const order = await this.orderRepository.findOne({
        where: { id: request.orderId },
        relations: ['items'],
      });

      if (!order) {
        throw new Error('订单不存在');
      }

      const existingTracking = await this.trackingRepository.findOne({
        where: { orderId: request.orderId },
      });

      if (existingTracking) {
        throw new Error('该订单已创建物流信息');
      }

      const currentStatus = order.status as OrderStatus;
      const targetStatus: OrderStatus = 'shipped';

      const transitionResult = orderStateMachine.validateAndTransition(
        order.id,
        currentStatus,
        targetStatus,
        '订单发货',
        'system'
      );

      if (!transitionResult.success) {
        throw new Error(transitionResult.error);
      }

      for (const item of order.items) {
        if (!item.lockId) {
          throw new Error(`商品 ${item.productName} 未锁定库存，无法发货`);
        }

        const success = await this.deductInventory(item.lockId);
        
        if (!success) {
          throw new Error(`库存扣减失败: 商品 ${item.productName}`);
        }
      }

      const tracking = new LogisticsTrackingModel();
      tracking.id = uuidv4();
      tracking.orderId = request.orderId;
      tracking.orderNo = order.orderNo;
      tracking.trackingNo = request.trackingNo;
      tracking.logisticsCompany = request.logisticsCompany;
      tracking.status = 'pending';
      tracking.estimatedDelivery = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      await queryRunner.manager.save(tracking);

      const initialEvent = new LogisticsEventModel();
      initialEvent.id = uuidv4();
      initialEvent.trackingId = tracking.id;
      initialEvent.eventType = 'pending';
      initialEvent.description = '待发货';
      initialEvent.location = '仓库';
      initialEvent.eventTime = new Date();

      await queryRunner.manager.save(initialEvent);

      order.trackingNo = request.trackingNo;
      order.logisticsCompany = request.logisticsCompany;
      order.status = 'shipped';
      order.updatedAt = new Date();
      order.transitionHistory = orderStateMachine.getTransitionHistory(order.id);

      await queryRunner.manager.save(order);

      await queryRunner.commitTransaction();

      return this.toTrackingType(tracking, [initialEvent]);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getTrackingByNo(trackingNo: string): Promise<LogisticsTracking | null> {
    const tracking = await this.trackingRepository.findOne({
      where: { trackingNo },
    });

    if (!tracking) {
      return null;
    }

    const events = await this.eventRepository.find({
      where: { trackingId: tracking.id },
      order: { eventTime: 'DESC' },
    });

    return this.toTrackingType(tracking, events);
  }

  async getTrackingByOrderId(orderId: string): Promise<LogisticsTracking | null> {
    const tracking = await this.trackingRepository.findOne({
      where: { orderId },
    });

    if (!tracking) {
      return null;
    }

    const events = await this.eventRepository.find({
      where: { trackingId: tracking.id },
      order: { eventTime: 'DESC' },
    });

    return this.toTrackingType(tracking, events);
  }

  async updateTrackingStatus(request: UpdateLogisticsRequest): Promise<LogisticsTracking> {
    const tracking = await this.trackingRepository.findOne({
      where: { trackingNo: request.trackingNo },
    });

    if (!tracking) {
      throw new Error('物流单号不存在');
    }

    const event = new LogisticsEventModel();
    event.id = uuidv4();
    event.trackingId = tracking.id;
    event.eventType = request.eventType;
    event.description = request.description;
    event.location = request.location;
    event.eventTime = new Date();
    event.operator = request.operator;

    await this.eventRepository.save(event);

    const newStatus = this.determineStatus(request.eventType);
    if (newStatus) {
      tracking.status = newStatus;
      tracking.updatedAt = new Date();
      await this.trackingRepository.save(tracking);

      if (newStatus === 'delivered') {
        await this.updateOrderStatus(tracking.orderId, 'delivered');
      }
    }

    const events = await this.eventRepository.find({
      where: { trackingId: tracking.id },
      order: { eventTime: 'DESC' },
    });

    return this.toTrackingType(tracking, events);
  }

  async getTrackings(
    page: number = 1,
    pageSize: number = 10,
    status?: string
  ): Promise<PageData<LogisticsTracking>> {
    const skip = (page - 1) * pageSize;
    const take = Math.min(pageSize, 100);

    const where: any = {};
    if (status) {
      where.status = status;
    }

    const [trackings, total] = await this.trackingRepository.findAndCount({
      where,
      skip,
      take,
      order: { createdAt: 'DESC' },
    });

    const trackingTypes: LogisticsTracking[] = [];
    for (const tracking of trackings) {
      const events = await this.eventRepository.find({
        where: { trackingId: tracking.id },
        order: { eventTime: 'DESC' },
      });
      trackingTypes.push(this.toTrackingType(tracking, events));
    }

    const totalPages = Math.ceil(total / take);

    return {
      items: trackingTypes,
      total,
      page,
      pageSize: take,
      totalPages,
    };
  }

  private determineStatus(eventType: string): LogisticsStatus | null {
    const statusMap: Record<string, LogisticsStatus> = {
      'pickup': 'picked_up',
      'in_transit': 'in_transit',
      'arrive_at_station': 'in_transit',
      'out_for_delivery': 'out_for_delivery',
      'delivered': 'delivered',
      'failed_delivery': 'failed_delivery',
      'returned': 'returned',
    };

    return statusMap[eventType] || null;
  }

  private async updateOrderStatus(orderId: string, newStatus: string): Promise<void> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
    });

    if (!order) {
      return;
    }

    const currentStatus = order.status as OrderStatus;
    const targetStatus = newStatus as OrderStatus;

    const transitionResult = orderStateMachine.validateAndTransition(
      orderId,
      currentStatus,
      targetStatus,
      '物流状态更新',
      'system'
    );

    if (transitionResult.success) {
      order.status = targetStatus;
      order.updatedAt = new Date();
      order.transitionHistory = orderStateMachine.getTransitionHistory(orderId);
      await this.orderRepository.save(order);
    } else {
      console.error(`订单状态转换失败: ${transitionResult.error}`);
    }
  }

  private toTrackingType(
    tracking: LogisticsTrackingModel,
    events: LogisticsEventModel[]
  ): LogisticsTracking {
    return {
      id: tracking.id,
      orderId: tracking.orderId,
      orderNo: tracking.orderNo,
      trackingNo: tracking.trackingNo,
      logisticsCompany: tracking.logisticsCompany,
      status: tracking.status as LogisticsStatus,
      events: events.map((event) => ({
        id: event.id,
        trackingId: event.trackingId,
        eventType: event.eventType,
        description: event.description,
        location: event.location,
        eventTime: event.eventTime,
        operator: event.operator,
      })),
      createdAt: tracking.createdAt,
      estimatedDelivery: tracking.estimatedDelivery,
    };
  }
}
