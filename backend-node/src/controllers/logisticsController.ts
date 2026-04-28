import { Request, Response, NextFunction } from 'express';
import { LogisticsService } from '../services/logisticsService';
import type { 
  CreateShipmentRequest, 
  UpdateLogisticsRequest,
  ApiResponse,
} from '../types';

export class LogisticsController {
  constructor(private logisticsService: LogisticsService) {}

  createShipment = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const request: CreateShipmentRequest = req.body;

      if (!request.orderId || !request.trackingNo || !request.logisticsCompany) {
        return res.status(400).json({
          success: false,
          error: '缺少必要参数',
        });
      }

      const tracking = await this.logisticsService.createShipment(request);

      res.status(201).json({
        success: true,
        data: tracking,
        message: '发货成功',
      });
    } catch (error) {
      next(error);
    }
  };

  getTracking = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { trackingNo } = req.params;

      const tracking = await this.logisticsService.getTrackingByNo(trackingNo);

      if (!tracking) {
        return res.status(404).json({
          success: false,
          error: '物流单号不存在',
        });
      }

      res.json({
        success: true,
        data: tracking,
      });
    } catch (error) {
      next(error);
    }
  };

  getTrackingByOrderId = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { orderId } = req.params;

      const tracking = await this.logisticsService.getTrackingByOrderId(orderId);

      if (!tracking) {
        return res.status(404).json({
          success: false,
          error: '该订单暂无物流信息',
        });
      }

      res.json({
        success: true,
        data: tracking,
      });
    } catch (error) {
      next(error);
    }
  };

  updateTracking = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const request: UpdateLogisticsRequest = req.body;

      if (!request.trackingNo || !request.eventType || !request.description) {
        return res.status(400).json({
          success: false,
          error: '缺少必要参数',
        });
      }

      const tracking = await this.logisticsService.updateTrackingStatus(request);

      res.json({
        success: true,
        data: tracking,
        message: '物流状态更新成功',
      });
    } catch (error) {
      next(error);
    }
  };

  getTrackings = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const { page, pageSize, status } = req.query;

      const result = await this.logisticsService.getTrackings(
        page ? parseInt(page as string, 10) : 1,
        pageSize ? parseInt(pageSize as string, 10) : 10,
        status as string
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}
