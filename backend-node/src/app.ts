import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { DataSource } from 'typeorm';
import { createRouter } from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import config from './config';

export const createApp = (dataSource: DataSource): express.Application => {
  const app = express();

  app.use(helmet());

  app.use(cors({
    origin: config.server.nodeEnv === 'development' ? '*' : ['http://localhost:3000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  app.use(compression());

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  if (config.server.nodeEnv !== 'test') {
    app.use(morgan('combined'));
  }

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    message: {
      success: false,
      error: '请求过于频繁，请稍后再试',
    },
  });
  app.use('/api', limiter);

  app.get('/', (req, res) => {
    res.json({
      success: true,
      data: {
        service: '电商智能库存与订单履约平台 - Node.js 后端服务',
        version: '1.0.0',
        environment: config.server.nodeEnv,
        timestamp: new Date().toISOString(),
      },
    });
  });

  const router = createRouter(dataSource);
  app.use('/api', router);

  app.use(notFoundHandler);

  app.use(errorHandler);

  return app;
};

export default createApp;
