import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

export interface AppConfig {
  node_env: string;
  port: number;
  cors: {
    allowedOrigins: string[];
  };
  mongo: {
    uri: string;
    dbName: string;
  };
  postgres: {
    connectionString: string;
    ssl: boolean;
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
  };
  rabbitmq: {
    url: string;
    queue: string;
    publisherConfirms: boolean;
    retryAttempts: number;
    retryDelay: number;
  };
  consumer: {
    embedInApi: boolean;
    prefetch: number;
    maxBrokerRetries: number;
    retryQueueTtlMs: number;
    dbRetryAttempts: number;
    dbRetryDelayMs: number;
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };
  redis: {
    url: string;
    prefix: string;
    defaultTtlSeconds: number;
  };
  cookie: {
    httpOnly: boolean;
    secure: boolean;
    sameSite: 'lax' | 'strict' | 'none';
    expiresIn: number;
  };
}

const config: AppConfig = {
  // Server
  node_env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),

  // CORS (comma-separated origins in prod, e.g. "https://app.vercel.app,http://localhost:5173")
  cors: {
    allowedOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map(origin => origin.trim())
      .filter(Boolean),
  },

  // MongoDB
  mongo: {
    uri: process.env.MONGO_URI || 'mongodb://localhost:27017/api_monitoring',
    dbName: process.env.MONGO_DB_NAME || 'api_monitoring',
  },

  // PostgreSQL
  postgres: {
    connectionString: process.env.DATABASE_URL || '',
    ssl: process.env.PG_SSL === 'true' || (isProduction && Boolean(process.env.DATABASE_URL)),
    host: process.env.PG_HOST || 'localhost',
    port: parseInt(process.env.PG_PORT || '5432', 10),
    database: process.env.PG_DATABASE || 'api_monitoring',
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || 'postgres',
  },

  // RabbitMQ
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
    queue: process.env.RABBITMQ_QUEUE || 'api_hits',
    publisherConfirms: process.env.RABBITMQ_PUBLISHER_CONFIRMS === 'true',
    retryAttempts: parseInt(process.env.RABBITMQ_RETRY_ATTEMPTS || '3', 10),
    retryDelay: parseInt(process.env.RABBITMQ_RETRY_DELAY || '1000', 10),
  },

  // Processor Consumer
  consumer: {
    embedInApi: process.env.EMBED_CONSUMER === 'true',
    prefetch: parseInt(process.env.CONSUMER_PREFETCH || '10', 10),
    maxBrokerRetries: parseInt(process.env.CONSUMER_MAX_BROKER_RETRIES || '3', 10),
    retryQueueTtlMs: parseInt(process.env.CONSUMER_RETRY_QUEUE_TTL_MS || '15000', 10),
    dbRetryAttempts: parseInt(process.env.CONSUMER_DB_RETRY_ATTEMPTS || '3', 10),
    dbRetryDelayMs: parseInt(process.env.CONSUMER_DB_RETRY_DELAY_MS || '300', 10),
  },

  // JWT
  jwt: {
    secret: process.env.JWT_SECRET || (!isProduction ? 'dev-only-change-me' : ''),
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },

  // Rate Limit
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOWS_MS || '900000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1000', 10),
  },

  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    prefix: process.env.REDIS_PREFIX || 'api_sentinel:',
    defaultTtlSeconds: parseInt(process.env.REDIS_TTL_SECONDS || '3600', 10),
  },

  // Cookie
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: isProduction ? 'none' : 'lax',
    expiresIn: 24 * 60 * 60 * 1000,
  },
};

if (isProduction && !config.jwt.secret) {
  throw new Error('JWT_SECRET environment variable is required in production');
}

export default config;
