import { Router } from 'express';
import { DataSource } from 'typeorm';
import { OrderService } from '../services/orderService';
import { LogisticsService } from '../services/logisticsService';
import { DashboardService } from '../services/dashboardService';
import { OrderController } from '../controllers/orderController';
import { LogisticsController } from '../controllers/logisticsController';
import { DashboardController } from '../controllers/dashboardController';

export const createRouter = (dataSource: DataSource): Router => {
  const router = Router();

  const orderService = new OrderService(dataSource);
  const logisticsService = new LogisticsService(dataSource);
  const dashboardService = new DashboardService(dataSource);

  const orderController = new OrderController(orderService);
  const logisticsController = new LogisticsController(logisticsService);
  const dashboardController = new DashboardController(dashboardService);

  router.get('/health', (req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'ecommerce-backend-node',
      },
    });
  });

  router.get('/orders', orderController.getOrders);
  router.post('/orders', orderController.createOrder);
  router.get('/orders/:orderId', orderController.getOrderById);
  router.put('/orders/:orderId/status', orderController.updateOrderStatus);
  router.post('/orders/:orderId/cancel', orderController.cancelOrder);
  router.post('/orders/:orderId/refund', orderController.applyRefund);
  router.post('/orders/:orderId/process-refund', orderController.processRefund);

  router.get('/logistics', logisticsController.getTrackings);
  router.post('/logistics/ship', logisticsController.createShipment);
  router.get('/logistics/tracking/:trackingNo', logisticsController.getTracking);
  router.get('/logistics/orders/:orderId/tracking', logisticsController.getTrackingByOrderId);
  router.post('/logistics/callback', logisticsController.updateTracking);

  router.get('/dashboard', dashboardController.getDashboardData);
  router.get('/dashboard/realtime', dashboardController.getRealTimeStats);

  return router;
};

export default createRouter;
