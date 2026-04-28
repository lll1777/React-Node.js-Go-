import { Request, Response, NextFunction } from 'express';
import { OrderService } from '../services/orderService';
import type { 
  CreateOrderRequest, 
  UpdateOrderStatusRequest, 
  ApplyRefundRequest,
  OrderQueryParams,
  ApiResponse,
} from '../types';

export class OrderController {
  constructor(private orderService: OrderService) {}

  createOrder = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const request: CreateOrderRequest = req.body;
      
      if (!request.customerId || !request.items || request.items.length === 0) {
        return res.status(400).json({
          success: false,
          error: '缺少必要参数',
        });
      }

      const order = await this.orderService.createOrder(request);

      res.status(201).json({
        success: true,
        data: order,
        message: '订单创建成功',
      });
    } catch (error) {
      next(error);
    }
  };

  getOrders = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { 
        page, 
        pageSize, 
        orderNo, 
        customerName, 
        status,
        startDate,
        endDate,
      } = req.query;

      const params: OrderQueryParams = {
        page: page ? parseInt(page as string, 10) : undefined,
        pageSize: pageSize ? parseInt(pageSize as string, 10) : undefined,
        orderNo: orderNo as string,
        customerName: customerName as string,
        status: status as any,
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
      };

      const result = await this.orderService.getOrders(params);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getOrderById = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { orderId } = req.params;

      const order = await this.orderService.getOrderById(orderId);

      if (!order) {
        return res.status(404).json({
          success: false,
          error: '订单不存在',
        });
      }

      res.json({
        success: true,
        data: order,
      });
    } catch (error) {
      next(error);
    }
  };

  updateOrderStatus = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { orderId } = req.params;
      const request: UpdateOrderStatusRequest = req.body;

      if (!request.status) {
        return res.status(400).json({
          success: false,
          error: '缺少状态参数',
        });
      }

      const order = await this.orderService.updateOrderStatus(orderId, request);

      res.json({
        success: true,
        data: order,
        message: '订单状态更新成功',
      });
    } catch (error) {
      next(error);
    }
  };

  cancelOrder = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { orderId } = req.params;
      const { reason } = req.body;

      const order = await this.orderService.cancelOrder(orderId, reason || '用户取消');

      res.json({
        success: true,
        data: order,
        message: '订单取消成功',
      });
    } catch (error) {
      next(error);
    }
  };

  applyRefund = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { orderId } = req.params;
      const request: ApplyRefundRequest = req.body;

      if (!request.reason || request.amount === undefined) {
        return res.status(400).json({
          success: false,
          error: '缺少必要参数',
        });
      }

      const order = await this.orderService.applyRefund(orderId, request);

      res.json({
        success: true,
        data: order,
        message: '退款申请提交成功',
      });
    } catch (error) {
      next(error);
    }
  };

  processRefund = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { orderId } = req.params;

      const order = await this.orderService.processRefund(orderId);

      res.json({
        success: true,
        data: order,
        message: '退款处理中',
      });
    } catch (error) {
      next(error);
    }
  };
}
