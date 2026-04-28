import { Request, Response, NextFunction } from 'express';
import { DashboardService } from '../services/dashboardService';
import type { ApiResponse } from '../types';

export class DashboardController {
  constructor(private dashboardService: DashboardService) {}

  getDashboardData = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const data = await this.dashboardService.getDashboardData();

      res.json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  };

  getRealTimeStats = async (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    try {
      const stats = await this.dashboardService.getRealTimeStats();

      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  };
}
