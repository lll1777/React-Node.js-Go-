import { Repository, DataSource, Between, FindOptionsWhere } from 'typeorm';
import { Order, OrderItemModel } from '../models/Order';
import { orderStateMachine } from '../utils/orderStateMachine';
import type { 
  Order as OrderType, 
  OrderStatus, 
  CreateOrderRequest, 
  PageData,
  OrderQueryParams,
  UpdateOrderStatusRequest,
  ApplyRefundRequest,
} from '../types';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import config from '../config';

export class OrderService {
  private orderRepository: Repository<Order>;
  private orderItemRepository: Repository<OrderItemModel>;

  constructor(private dataSource: DataSource) {
    this.orderRepository = dataSource.getRepository(Order);
    this.orderItemRepository = dataSource.getRepository(OrderItemModel);
  }

  private generateOrderNo(): string {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `ORD${timestamp}-${random}`;
  }

  async createOrder(request: CreateOrderRequest): Promise<OrderType> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const orderNo = this.generateOrderNo();
      
      for (const item of request.items) {
        const lockResponse = await axios.post(
          `${config.goService.url}/inventories/lock`,
          {
            orderId: uuidv4(),
            productId: item.productId,
            warehouseId: item.warehouseId,
            quantity: item.quantity,
          }
        );

        if (!lockResponse.data.success) {
          throw new Error(`库存锁定失败: ${lockResponse.data.error}`);
        }
      }

      const order = new Order();
      order.id = uuidv4();
      order.orderNo = orderNo;
      order.customerId = request.customerId;
      order.customerName = request.customerName;
      order.status = 'pending_payment';
      order.shippingAddress = request.shippingAddress;
      order.transitionHistory = [];

      const items = request.items.map((item) => {
        const orderItem = new OrderItemModel();
        orderItem.id = uuidv4();
        orderItem.orderId = order.id;
        orderItem.productId = item.productId;
        orderItem.productName = item.productName;
        orderItem.sku = item.sku;
        orderItem.quantity = item.quantity;
        orderItem.unitPrice = item.unitPrice;
        orderItem.totalPrice = item.quantity * item.unitPrice;
        orderItem.warehouseId = item.warehouseId;
        orderItem.createdAt = new Date();
        orderItem.updatedAt = new Date();
        return orderItem;
      });

      order.items = items;
      order.totalAmount = items.reduce((sum, item) => sum + item.totalPrice, 0);

      await queryRunner.manager.save(order);
      await queryRunner.manager.save(items);

      orderStateMachine.recordTransition(
        order.id,
        '' as OrderStatus,
        'pending_payment',
        '订单创建',
        'system'
      );

      await queryRunner.commitTransaction();

      return this.toOrderType(order, items);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getOrderById(orderId: string): Promise<OrderType | null> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items'],
    });

    if (!order) {
      return null;
    }

    return this.toOrderType(order, order.items);
  }

  async getOrderByNo(orderNo: string): Promise<OrderType | null> {
    const order = await this.orderRepository.findOne({
      where: { orderNo },
      relations: ['items'],
    });

    if (!order) {
      return null;
    }

    return this.toOrderType(order, order.items);
  }

  async getOrders(params: OrderQueryParams): Promise<PageData<OrderType>> {
    const { 
      page = config.pagination.defaultPage, 
      pageSize = config.pagination.defaultPageSize,
      orderNo,
      customerName,
      status,
      startDate,
      endDate,
    } = params;

    const skip = (page - 1) * pageSize;
    const take = Math.min(pageSize, config.pagination.maxPageSize);

    const where: FindOptionsWhere<Order> = {};

    if (orderNo) {
      where.orderNo = orderNo;
    }

    if (customerName) {
      where.customerName = customerName;
    }

    if (status) {
      where.status = status;
    }

    if (startDate && endDate) {
      where.createdAt = Between(startDate, endDate);
    }

    const [orders, total] = await this.orderRepository.findAndCount({
      where,
      skip,
      take,
      relations: ['items'],
      order: { createdAt: 'DESC' },
    });

    const orderTypes = orders.map((order) => this.toOrderType(order, order.items));
    const totalPages = Math.ceil(total / take);

    return {
      items: orderTypes,
      total,
      page,
      pageSize: take,
      totalPages,
    };
  }

  async updateOrderStatus(
    orderId: string,
    request: UpdateOrderStatusRequest
  ): Promise<OrderType> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items'],
    });

    if (!order) {
      throw new Error('订单不存在');
    }

    const currentStatus = order.status;
    const targetStatus = request.status;

    const result = orderStateMachine.validateAndTransition(
      orderId,
      currentStatus,
      targetStatus,
      request.reason,
      request.operator
    );

    if (!result.success) {
      throw new Error(result.error);
    }

    if (targetStatus === 'paid' && currentStatus === 'pending_payment') {
      await this.handlePaymentSuccess(order);
    }

    if (targetStatus === 'shipped') {
      await this.handleShipping(order);
    }

    if (targetStatus === 'cancelled') {
      await this.handleCancellation(order);
    }

    order.status = targetStatus;
    order.updatedAt = new Date();
    order.transitionHistory = orderStateMachine.getTransitionHistory(orderId);

    await this.orderRepository.save(order);

    return this.toOrderType(order, order.items);
  }

  async applyRefund(
    orderId: string,
    request: ApplyRefundRequest
  ): Promise<OrderType> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items'],
    });

    if (!order) {
      throw new Error('订单不存在');
    }

    if (request.amount > order.totalAmount) {
      throw new Error('退款金额不能超过订单金额');
    }

    const result = orderStateMachine.validateAndTransition(
      orderId,
      order.status,
      'pending_refund',
      request.reason,
      'system'
    );

    if (!result.success) {
      throw new Error(result.error);
    }

    order.status = 'pending_refund';
    order.refundAmount = request.amount;
    order.refundReason = request.reason;
    order.updatedAt = new Date();
    order.transitionHistory = orderStateMachine.getTransitionHistory(orderId);

    await this.orderRepository.save(order);

    return this.toOrderType(order, order.items);
  }

  async processRefund(orderId: string): Promise<OrderType> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items'],
    });

    if (!order) {
      throw new Error('订单不存在');
    }

    if (order.status !== 'pending_refund') {
      throw new Error('订单状态不正确');
    }

    const result = orderStateMachine.validateAndTransition(
      orderId,
      order.status,
      'refunding',
      '开始退款处理',
      'system'
    );

    if (!result.success) {
      throw new Error(result.error);
    }

    order.status = 'refunding';
    order.updatedAt = new Date();

    await this.orderRepository.save(order);

    setTimeout(async () => {
      const result2 = orderStateMachine.validateAndTransition(
        orderId,
        'refunding',
        'refunded',
        '退款完成',
        'system'
      );

      if (result2.success) {
        await this.orderRepository.update(
          { id: orderId },
          { status: 'refunded', updatedAt: new Date() }
        );

        for (const item of order.items) {
          try {
            await axios.post(
              `${config.goService.url}/inventories/unlock`,
              { orderId: order.id }
            );
          } catch (e) {
            console.error('库存解锁失败:', e);
          }
        }
      }
    }, 1000);

    return this.toOrderType(order, order.items);
  }

  async cancelOrder(orderId: string, reason: string): Promise<OrderType> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items'],
    });

    if (!order) {
      throw new Error('订单不存在');
    }

    const result = orderStateMachine.validateAndTransition(
      orderId,
      order.status,
      'cancelled',
      reason,
      'system'
    );

    if (!result.success) {
      throw new Error(result.error);
    }

    await this.handleCancellation(order);

    order.status = 'cancelled';
    order.updatedAt = new Date();
    order.transitionHistory = orderStateMachine.getTransitionHistory(orderId);

    await this.orderRepository.save(order);

    return this.toOrderType(order, order.items);
  }

  private async handlePaymentSuccess(order: Order): Promise<void> {
    for (const item of order.items) {
      try {
        await axios.post(
          `${config.goService.url}/inventories/lock`,
          {
            orderId: order.id,
            productId: item.productId,
            warehouseId: item.warehouseId,
            quantity: item.quantity,
          }
        );
      } catch (error) {
        console.error('库存锁定失败:', error);
        throw new Error('库存锁定失败，请重试');
      }
    }
  }

  private async handleShipping(order: Order): Promise<void> {
    for (const item of order.items) {
      try {
        if (item.lockId) {
          await axios.post(
            `${config.goService.url}/inventories/deduct`,
            { lockId: item.lockId }
          );
        }
      } catch (error) {
        console.error('库存扣减失败:', error);
        throw new Error('库存扣减失败，请重试');
      }
    }
  }

  private async handleCancellation(order: Order): Promise<void> {
    for (const item of order.items) {
      try {
        if (item.lockId) {
          await axios.post(
            `${config.goService.url}/inventories/unlock`,
            { lockId: item.lockId }
          );
        }
      } catch (error) {
        console.error('库存解锁失败:', error);
      }
    }
  }

  private toOrderType(order: Order, items: OrderItemModel[]): OrderType {
    return {
      id: order.id,
      orderNo: order.orderNo,
      customerId: order.customerId,
      customerName: order.customerName,
      status: order.status,
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        warehouseId: item.warehouseId,
      })),
      totalAmount: order.totalAmount,
      shippingAddress: order.shippingAddress,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      estimatedDelivery: order.estimatedDelivery,
      trackingNo: order.trackingNo,
      logisticsCompany: order.logisticsCompany,
    };
  }
}
