import { DataSource } from 'typeorm';
import config from './index';
import { 
  Order, 
  OrderItemModel, 
  LogisticsTrackingModel, 
  LogisticsEventModel, 
  WarehouseModel 
} from '../models/Order';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: config.database.host,
  port: config.database.port,
  username: config.database.username,
  password: config.database.password,
  database: config.database.database,
  synchronize: config.server.nodeEnv === 'development',
  logging: config.server.nodeEnv === 'development',
  entities: [
    Order,
    OrderItemModel,
    LogisticsTrackingModel,
    LogisticsEventModel,
    WarehouseModel,
  ],
  migrations: [
    'src/migrations/**/*.ts',
  ],
  subscribers: [
    'src/subscribers/**/*.ts',
  ],
  pool: {
    max: 10,
    min: 2,
    idleTimeoutMillis: 30000,
  },
});

export const initializeDatabase = async (): Promise<DataSource> => {
  try {
    await AppDataSource.initialize();
    console.log('数据库连接成功');
    
    if (config.server.nodeEnv === 'development') {
      await seedInitialData();
    }
    
    return AppDataSource;
  } catch (error) {
    console.error('数据库连接失败:', error);
    throw error;
  }
};

const seedInitialData = async (): Promise<void> => {
  const warehouseRepository = AppDataSource.getRepository(WarehouseModel);
  
  const existingWarehouses = await warehouseRepository.count();
  
  if (existingWarehouses === 0) {
    const warehouses = [
      {
        name: '华东仓库',
        code: 'WH-HD',
        province: '浙江省',
        city: '杭州市',
        address: '杭州市西湖区文三路100号',
        capacity: 50000,
        status: 'active' as const,
      },
      {
        name: '华北仓库',
        code: 'WH-HB',
        province: '北京市',
        city: '北京市',
        address: '北京市朝阳区建国路88号',
        capacity: 40000,
        status: 'active' as const,
      },
      {
        name: '华南仓库',
        code: 'WH-HN',
        province: '广东省',
        city: '广州市',
        address: '广州市天河区珠江新城',
        capacity: 35000,
        status: 'active' as const,
      },
    ];

    for (const wh of warehouses) {
      const warehouse = warehouseRepository.create({
        ...wh,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await warehouseRepository.save(warehouse);
    }

    console.log('初始数据已创建');
  }
};

export default AppDataSource;
