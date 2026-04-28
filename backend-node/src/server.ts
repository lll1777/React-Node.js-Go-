import 'reflect-metadata';
import { createServer } from 'http';
import { createApp } from './app';
import { initializeDatabase } from './config/database';
import config from './config';

const startServer = async (): Promise<void> => {
  try {
    console.log('正在启动服务器...');
    console.log(`环境: ${config.server.nodeEnv}`);

    const dataSource = await initializeDatabase();
    console.log('数据库初始化完成');

    const app = createApp(dataSource);

    const server = createServer(app);

    server.on('error', (error: NodeJS.ErrnoException) => {
      if (error.syscall !== 'listen') {
        throw error;
      }

      const bind = typeof config.server.port === 'string'
        ? 'Pipe ' + config.server.port
        : 'Port ' + config.server.port;

      switch (error.code) {
        case 'EACCES':
          console.error(`${bind} requires elevated privileges`);
          process.exit(1);
          break;
        case 'EADDRINUSE':
          console.error(`${bind} is already in use`);
          process.exit(1);
          break;
        default:
          throw error;
      }
    });

    server.listen(config.server.port, () => {
      const addr = server.address();
      const bind = typeof addr === 'string'
        ? `pipe ${addr}`
        : `port ${addr?.port}`;
      
      console.log('');
      console.log('========================================');
      console.log('  电商智能库存与订单履约平台 - Node.js 后端');
      console.log('========================================');
      console.log(`  服务运行在: http://localhost:${config.server.port}`);
      console.log(`  API 地址: http://localhost:${config.server.port}/api`);
      console.log(`  环境: ${config.server.nodeEnv}`);
      console.log('========================================');
      console.log('');
    });

    const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT', 'SIGUSR2'];
    signals.forEach((signal) => {
      process.once(signal, async () => {
        console.log(`\n收到 ${signal} 信号，正在关闭服务器...`);
        
        server.close(async () => {
          console.log('HTTP 服务器已关闭');
          
          if (dataSource.isInitialized) {
            await dataSource.destroy();
            console.log('数据库连接已关闭');
          }
          
          console.log('服务器已正常关闭');
          process.exit(0);
        });
      });
    });

    process.on('uncaughtException', (error) => {
      console.error('未捕获的异常:', error);
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('未处理的 Promise 拒绝:', reason);
    });

  } catch (error) {
    console.error('服务器启动失败:', error);
    process.exit(1);
  }
};

startServer();
