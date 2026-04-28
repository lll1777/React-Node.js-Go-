import 'dotenv/config';

interface Config {
  server: {
    port: number;
    nodeEnv: string;
  };
  database: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  };
  redis: {
    host: string;
    port: number;
    password: string;
    db: number;
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  goService: {
    url: string;
  };
  pagination: {
    defaultPage: number;
    defaultPageSize: number;
    maxPageSize: number;
  };
  logLevel: string;
}

const getEnv = (key: string, defaultValue?: string): string => {
  const value = process.env[key];
  if (value === undefined && defaultValue === undefined) {
    throw new Error(`环境变量 ${key} 未设置`);
  }
  return value || defaultValue || '';
};

const getEnvNumber = (key: string, defaultValue: number): number => {
  const value = process.env[key];
  if (value === undefined) {
    return defaultValue;
  }
  const num = parseInt(value, 10);
  if (isNaN(num)) {
    return defaultValue;
  }
  return num;
};

export const config: Config = {
  server: {
    port: getEnvNumber('PORT', 3001),
    nodeEnv: getEnv('NODE_ENV', 'development'),
  },
  database: {
    host: getEnv('DB_HOST', 'localhost'),
    port: getEnvNumber('DB_PORT', 5432),
    username: getEnv('DB_USERNAME', 'postgres'),
    password: getEnv('DB_PASSWORD', ''),
    database: getEnv('DB_NAME', 'ecommerce_db'),
  },
  redis: {
    host: getEnv('REDIS_HOST', 'localhost'),
    port: getEnvNumber('REDIS_PORT', 6379),
    password: getEnv('REDIS_PASSWORD', ''),
    db: getEnvNumber('REDIS_DB', 0),
  },
  jwt: {
    secret: getEnv('JWT_SECRET', 'default_jwt_secret'),
    expiresIn: getEnv('JWT_EXPIRES_IN', '24h'),
  },
  goService: {
    url: getEnv('GO_SERVICE_URL', 'http://localhost:8080'),
  },
  pagination: {
    defaultPage: getEnvNumber('DEFAULT_PAGE', 1),
    defaultPageSize: getEnvNumber('DEFAULT_PAGE_SIZE', 10),
    maxPageSize: getEnvNumber('MAX_PAGE_SIZE', 100),
  },
  logLevel: getEnv('LOG_LEVEL', 'info'),
};

export default config;
