import { Repository, DataSource, Between, FindOptionsWhere } from 'typeorm';
import { Order, OrderItemModel, LogisticsTrackingModel } from '../models/Order';
import { orderStateMachine } from '../utils/orderStateMachine';
import type { 
  Order as OrderType, 
  OrderStatus, 
  CreateOrderRequest, 
  PageData,
  OrderQueryParams,
  UpdateOrderStatusRequest,
  ApplyRefundRequest,
  LogisticsStatus,
} from '../types';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import config from '../config';

interface LockInventoryResponse {
  success: boolean;
  data?: { lockId: string };
  error?: string;
}

interface InventoryOperationResult {
  success: boolean;
  error?: string;
}

interface InventoryOperation {
  lockId: string;
  productName: string;
  operation: 'lock' | 'unlock' | 'deduct' | 'restore';
  status: 'pending' | 'success' | 'failed';
}

const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class OrderService {
  private orderRepository: Repository<Order>;
  private orderItemRepository: Repository<OrderItemModel>;
  private trackingRepository: Repository<LogisticsTrackingModel>;

  constructor(private dataSource: DataSource) {
    this.orderRepository = dataSource.getRepository(Order);
    this.orderItemRepository = dataSource.getRepository(OrderItemModel);
    this.trackingRepository = dataSource.getRepository(LogisticsTrackingModel);
  }

  private generateOrderNo(): string {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `ORD${timestamp}-${random}`;
  }

  private async retryOperation<T>(
    operation: () => Promise<T>,
    operationName: string,
    maxAttempts: number = MAX_RETRY_ATTEMPTS
  ): Promise<T> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        console.log(`[${operationName}] 尝试 ${attempt}/${maxAttempts}`);
        const result = await operation();
        console.log(`[${operationName}] 第 ${attempt} 次尝试成功`);
        return result;
      } catch (error: any) {
        lastError = error;
        console.error(`[${operationName}] 第 ${attempt} 次尝试失败: ${error?.message}`);
        
        if (attempt < maxAttempts) {
          const delayMs = RETRY_DELAY_MS * attempt;
          console.log(`[${operationName}] ${delayMs}ms 后重试...`);
          await delay(delayMs);
        }
      }
    }
    
    throw lastError || new Error(`${operationName} 重试 ${maxAttempts} 次后仍然失败`);
  }

  private async lockInventory(
    productId: string,
    warehouseId: string,
    quantity: number,
    orderId: string
  ): Promise<string | null> {
    return this.retryOperation(async () => {
      try {
        const response = await axios.post<LockInventoryResponse>(
          `${config.goService.url}/go-api/inventories/lock`,
          {
            orderId,
            productId,
            warehouseId,
            quantity,
          },
          { timeout: 10000 }
        );

        if (response.data.success && response.data.data?.lockId) {
          return response.data.data.lockId;
        }

        throw new Error(response.data.error || '库存锁定失败');
      } catch (error: any) {
        throw new Error(`库存锁定请求失败: ${error?.message}`);
      }
    }, `lockInventory-${orderId}-${productId}`);
  }

  private async unlockInventory(lockId: string): Promise<boolean> {
    return this.retryOperation(async () => {
      try {
        const response = await axios.post<InventoryOperationResult>(
          `${config.goService.url}/go-api/inventories/unlock`,
          { lockId },
          { timeout: 10000 }
        );

        if (!response.data.success) {
          throw new Error(response.data.error || '库存解锁失败');
        }

        return true;
      } catch (error: any) {
        throw new Error(`库存解锁请求失败: ${error?.message}`);
      }
    }, `unlockInventory-${lockId}`);
  }

  private async deductInventory(lockId: string): Promise<boolean> {
    return this.retryOperation(async () => {
      try {
        const response = await axios.post<InventoryOperationResult>(
          `${config.goService.url}/go-api/inventories/deduct`,
          { lockId },
          { timeout: 10000 }
        );

        if (!response.data.success) {
          throw new Error(response.data.error || '库存扣减失败');
        }

        return true;
      } catch (error: any) {
        throw new Error(`库存扣减请求失败: ${error?.message}`);
      }
    }, `deductInventory-${lockId}`);
  }

  private async restoreInventory(lockId: string): Promise<boolean> {
    return this.retryOperation(async () => {
      try {
        const response = await axios.post<InventoryOperationResult>(
          `${config.goService.url}/go-api/inventories/restore`,
          { lockId },
          { timeout: 10000 }
        );

        if (!response.data.success) {
          throw new Error(response.data.error || '库存恢复失败');
        }

        return true;
      } catch (error: any) {
        throw new Error(`库存恢复请求失败: ${error?.message}`);
      }
    }, `restoreInventory-${lockId}`);
  }

  private async getLockStatus(lockId: string): Promise<'locked' | 'deducted' | 'released' | 'unknown'> {
    try {
      const response = await axios.get(
        `${config.goService.url}/go-api/inventories/locks/${lockId}`,
        { timeout: 5000 }
      );
      
      if (response.data.success && response.data.data) {
        return response.data.data.status;
      }
    } catch (error: any) {
      console.error('获取锁状态失败:', error?.message);
    }
    
    return 'unknown';
  }

  async createOrder(request: CreateOrderRequest): Promise<OrderType> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const orderId = uuidv4();
    const lockedItems: { lockId: string; productId: string; productName: string }[] = [];

    try {
      const orderNo = this.generateOrderNo();
      
      for (const item of request.items) {
        const lockId = await this.lockInventory(
          item.productId,
          item.warehouseId,
          item.quantity,
          orderId
        );

        if (!lockId) {
          throw new Error(`库存锁定失败: 商品 ${item.productName} 库存不足或系统繁忙`);
        }

        lockedItems.push({ 
          lockId, 
          productId: item.productId,
          productName: item.productName 
        });
      }

      const order = new Order();
      order.id = orderId;
      order.orderNo = orderNo;
      order.customerId = request.customerId;
      order.customerName = request.customerName;
      order.status = 'pending_payment';
      order.shippingAddress = request.shippingAddress;
      order.transitionHistory = [];

      const items = request.items.map((item, index) => {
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
        orderItem.lockId = lockedItems[index]?.lockId;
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

      for (const lockedItem of lockedItems) {
        try {
          await this.unlockInventory(lockedItem.lockId);
          console.log(`回滚成功: 已解锁商品 ${lockedItem.productName} 的库存, lockId: ${lockedItem.lockId}`);
        } catch (rollbackError: any) {
          console.error(`回滚失败: 无法解锁商品 ${lockedItem.productName} 的库存, lockId: ${lockedItem.lockId}, 错误: ${rollbackError?.message}`);
        }
      }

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

    if (targetStatus === 'pending_fulfillment' || targetStatus === 'fulfilling') {
      await this.ensureInventoryLocked(order);
    }

    if (targetStatus === 'shipped') {
      await this.handleShipping(order);
    }

    if (targetStatus === 'cancelled') {
      await this.executeCancellation(order);
    }

    order.status = targetStatus;
    order.updatedAt = new Date();
    order.transitionHistory = orderStateMachine.getTransitionHistory(orderId);

    await this.orderRepository.save(order);

    return this.toOrderType(order, order.items);
  }

  private async handlePaymentSuccess(order: Order): Promise<void> {
    console.log('订单支付成功，库存已在订单创建时锁定:', order.id);
  }

  private async ensureInventoryLocked(order: Order): Promise<void> {
    for (const item of order.items) {
      if (!item.lockId) {
        const lockId = await this.lockInventory(
          item.productId,
          item.warehouseId,
          item.quantity,
          order.id
        );

        if (!lockId) {
          throw new Error(`库存锁定失败: 商品 ${item.productName} 库存不足`);
        }

        item.lockId = lockId;
        await this.orderItemRepository.save(item);
      }
    }
  }

  private async handleShipping(order: Order): Promise<void> {
    const successfulDeductions: { lockId: string; productName: string }[] = [];
    
    try {
      for (const item of order.items) {
        if (!item.lockId) {
          throw new Error(`商品 ${item.productName} 未锁定库存，无法发货`);
        }

        const success = await this.deductInventory(item.lockId);
        
        if (!success) {
          throw new Error(`库存扣减失败: 商品 ${item.productName}`);
        }

        successfulDeductions.push({ lockId: item.lockId, productName: item.productName });
      }
    } catch (error) {
      for (const deduction of successfulDeductions) {
        try {
          await this.restoreInventory(deduction.lockId);
          console.log(`回滚成功: 已恢复商品 ${deduction.productName} 的库存, lockId: ${deduction.lockId}`);
        } catch (rollbackError: any) {
          console.error(`回滚失败: 无法恢复商品 ${deduction.productName} 的库存, lockId: ${deduction.lockId}, 错误: ${rollbackError?.message}`);
        }
      }
      
      throw error;
    }
  }

  private async executeCancellation(order: Order): Promise<void> {
    console.log('执行订单取消:', order.id, '当前状态:', order.status);

    const successfulOperations: { lockId: string; productName: string; operation: 'unlock' | 'restore' }[] = [];
    const failedItems: { productName: string; error: string }[] = [];

    for (const item of order.items) {
      if (!item.lockId) {
        console.log('商品未锁定库存，跳过:', item.productName);
        continue;
      }

      try {
        const lockStatus = await this.getLockStatus(item.lockId);
        console.log(`商品 ${item.productName} 的锁状态: ${lockStatus}, lockId: ${item.lockId}`);
        
        if (lockStatus === 'locked') {
          console.log(`尝试解锁库存: ${item.productName}, lockId: ${item.lockId}`);
          const success = await this.unlockInventory(item.lockId);
          
          if (success) {
            successfulOperations.push({ 
              lockId: item.lockId, 
              productName: item.productName,
              operation: 'unlock'
            });
            console.log(`库存解锁成功: ${item.productName}, lockId: ${item.lockId}`);
          }
        } else if (lockStatus === 'deducted') {
          console.log(`尝试恢复库存: ${item.productName}, lockId: ${item.lockId}`);
          const success = await this.restoreInventory(item.lockId);
          
          if (success) {
            successfulOperations.push({ 
              lockId: item.lockId, 
              productName: item.productName,
              operation: 'restore'
            });
            console.log(`库存恢复成功: ${item.productName}, lockId: ${item.lockId}`);
          }
        } else if (lockStatus === 'released') {
          console.log(`库存已释放，跳过: ${item.productName}, lockId: ${item.lockId}`);
        } else {
          console.warn(`未知的锁状态 ${lockStatus}，跳过: ${item.productName}, lockId: ${item.lockId}`);
        }
      } catch (error: any) {
        const errorMsg = error?.message || '未知错误';
        console.error(`库存操作失败: ${item.productName}, lockId: ${item.lockId}, 错误: ${errorMsg}`);
        failedItems.push({ productName: item.productName, error: errorMsg });
      }
    }

    if (failedItems.length > 0) {
      const errorDetails = failedItems.map(f => `${f.productName}: ${f.error}`).join(', ');
      console.error(`部分商品库存操作失败，需要人工处理: ${errorDetails}`);
      console.log(`已成功处理的商品: ${successfulOperations.map(o => o.productName).join(', ')}`);
    }

    console.log(`订单 ${order.id} 取消处理完成`);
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
      try {
        const result2 = orderStateMachine.validateAndTransition(
          orderId,
          'refunding',
          'refunded',
          '退款完成',
          'system'
        );

        if (result2.success) {
          const refundOrder = await this.orderRepository.findOne({
            where: { id: orderId },
            relations: ['items'],
          });

          if (refundOrder) {
            for (const item of refundOrder.items) {
              if (item.lockId) {
                try {
                  const lockStatus = await this.getLockStatus(item.lockId);
                  
                  if (lockStatus === 'locked') {
                    await this.unlockInventory(item.lockId);
                    console.log(`退款时解锁库存: ${item.productName}, lockId: ${item.lockId}`);
                  } else if (lockStatus === 'deducted') {
                    await this.restoreInventory(item.lockId);
                    console.log(`退款时恢复库存: ${item.productName}, lockId: ${item.lockId}`);
                  }
                } catch (error: any) {
                  console.error(`退款时库存操作失败: ${item.productName}, lockId: ${item.lockId}, 错误: ${error?.message}`);
                }
              }
            }

            refundOrder.status = 'refunded';
            refundOrder.updatedAt = new Date();
            refundOrder.transitionHistory = orderStateMachine.getTransitionHistory(orderId);
            await this.orderRepository.save(refundOrder);
          }
        }
      } catch (error: any) {
        console.error(`退款后库存处理失败: ${error?.message}`);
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

    const canCancel = orderStateMachine.canTransition(order.status, 'cancelled');
    if (!canCancel) {
      throw new Error(`当前订单状态 ${order.status} 无法取消`);
    }

    const tracking = await this.trackingRepository.findOne({
      where: { orderId },
    });

    if (tracking) {
      const trackingStatus = tracking.status as LogisticsStatus;
      console.log(`订单 ${orderId} 的物流状态: ${trackingStatus}`);
      
      if (trackingStatus === 'delivered') {
        throw new Error('订单已送达，无法直接取消，请申请退款');
      }
      
      if (trackingStatus === 'returned') {
        throw new Error('订单已退回，无法直接取消，请申请退款');
      }
      
      console.log(`物流状态 ${trackingStatus} 允许取消订单`);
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

    await this.executeCancellation(order);

    if (tracking) {
      tracking.status = 'returned';
      tracking.updatedAt = new Date();
      await this.trackingRepository.save(tracking);
      console.log(`物流状态已更新为 returned: ${orderId}`);
    }

    order.status = 'cancelled';
    order.updatedAt = new Date();
    order.transitionHistory = orderStateMachine.getTransitionHistory(orderId);

    await this.orderRepository.save(order);

    return this.toOrderType(order, order.items);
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
