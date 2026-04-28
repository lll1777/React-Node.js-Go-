import { Request, Response, NextFunction } from 'express';
import type { ApiResponse } from '../types';

export class ErrorHandler {
  static handle(
    error: Error,
    req: Request,
    res: Response<ApiResponse>,
    next: NextFunction
  ): void {
    console.error(`[${new Date().toISOString()}] Error:`, error);

    let statusCode = 500;
    let errorMessage = '服务器内部错误';

    if (error instanceof Error) {
      if (error.message.includes('不存在') || error.message.includes('not found')) {
        statusCode = 404;
        errorMessage = error.message;
      } else if (
        error.message.includes('缺少') ||
        error.message.includes('参数') ||
        error.message.includes('无效')
      ) {
        statusCode = 400;
        errorMessage = error.message;
      } else if (
        error.message.includes('无法') ||
        error.message.includes('状态') ||
        error.message.includes('转换')
      ) {
        statusCode = 400;
        errorMessage = error.message;
      } else if (
        error.message.includes('库存') ||
        error.message.includes('锁定') ||
        error.message.includes('扣减')
      ) {
        statusCode = 400;
        errorMessage = error.message;
      } else {
        errorMessage = error.message;
      }
    }

    res.status(statusCode).json({
      success: false,
      error: errorMessage,
    });
  }

  static notFound(req: Request, res: Response<ApiResponse>): void {
    res.status(404).json({
      success: false,
      error: '请求的资源不存在',
    });
  }
}

export const errorHandler = ErrorHandler.handle;
export const notFoundHandler = ErrorHandler.notFound;
