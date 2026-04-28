import type { OrderStatus, OrderStatusTransition } from '../types';

export class OrderStateMachine {
  private static instance: OrderStateMachine;
  
  private readonly transitions: Map<OrderStatus, OrderStatus[]> = new Map([
    ['pending_payment', ['paid', 'cancelled']],
    ['paid', ['pending_fulfillment', 'pending_refund', 'cancelled']],
    ['pending_fulfillment', ['fulfilling', 'pending_refund', 'cancelled']],
    ['fulfilling', ['shipped', 'pending_refund', 'cancelled']],
    ['shipped', ['delivered', 'pending_refund', 'cancelled']],
    ['delivered', ['completed', 'pending_refund']],
    ['completed', ['pending_refund']],
    ['pending_refund', ['refunding', 'cancelled']],
    ['refunding', ['refunded', 'cancelled']],
    ['refunded', []],
    ['cancelled', []],
  ]);

  private readonly transitionHistory: Map<string, OrderStatusTransition[]> = new Map();

  private constructor() {}

  public static getInstance(): OrderStateMachine {
    if (!OrderStateMachine.instance) {
      OrderStateMachine.instance = new OrderStateMachine();
    }
    return OrderStateMachine.instance;
  }

  public canTransition(from: OrderStatus, to: OrderStatus): boolean {
    const allowedTransitions = this.transitions.get(from);
    return allowedTransitions ? allowedTransitions.includes(to) : false;
  }

  public getAvailableTransitions(status: OrderStatus): OrderStatus[] {
    return this.transitions.get(status) || [];
  }

  public recordTransition(
    orderId: string,
    from: OrderStatus,
    to: OrderStatus,
    reason?: string,
    operator?: string
  ): void {
    const transition: OrderStatusTransition = {
      from,
      to,
      reason,
      operator,
      timestamp: new Date(),
    };

    const history = this.transitionHistory.get(orderId) || [];
    history.push(transition);
    this.transitionHistory.set(orderId, history);
  }

  public getTransitionHistory(orderId: string): OrderStatusTransition[] {
    return this.transitionHistory.get(orderId) || [];
  }

  public validateAndTransition(
    orderId: string,
    currentStatus: OrderStatus,
    targetStatus: OrderStatus,
    reason?: string,
    operator?: string
  ): { success: boolean; error?: string } {
    if (!this.canTransition(currentStatus, targetStatus)) {
      return {
        success: false,
        error: `无法从状态 ${currentStatus} 转换到 ${targetStatus}`,
      };
    }

    this.recordTransition(orderId, currentStatus, targetStatus, reason, operator);
    return { success: true };
  }

  public isTerminalStatus(status: OrderStatus): boolean {
    const allowedTransitions = this.transitions.get(status);
    return !allowedTransitions || allowedTransitions.length === 0;
  }

  public getStatusPriority(status: OrderStatus): number {
    const priorities: Record<OrderStatus, number> = {
      'pending_payment': 10,
      'paid': 20,
      'pending_fulfillment': 30,
      'fulfilling': 40,
      'shipped': 50,
      'delivered': 60,
      'completed': 70,
      'pending_refund': 15,
      'refunding': 25,
      'refunded': 80,
      'cancelled': 0,
    };
    return priorities[status] || 0;
  }

  public getStatusText(status: OrderStatus): string {
    const statusTexts: Record<OrderStatus, string> = {
      pending_payment: '待支付',
      paid: '已支付',
      pending_fulfillment: '待履约',
      fulfilling: '履约中',
      shipped: '已发货',
      delivered: '已送达',
      completed: '已完成',
      pending_refund: '待退款',
      refunding: '退款中',
      refunded: '已退款',
      cancelled: '已取消',
    };
    return statusTexts[status] || status;
  }

  public getStatusColor(status: OrderStatus): string {
    const statusColors: Record<OrderStatus, string> = {
      pending_payment: 'orange',
      paid: 'blue',
      pending_fulfillment: 'gold',
      fulfilling: 'cyan',
      shipped: 'purple',
      delivered: 'green',
      completed: 'success',
      pending_refund: 'orange',
      refunding: 'magenta',
      refunded: 'red',
      cancelled: 'default',
    };
    return statusColors[status] || 'default';
  }
}

export const orderStateMachine = OrderStateMachine.getInstance();
