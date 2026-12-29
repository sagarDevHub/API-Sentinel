import { Redis } from 'ioredis';
import config from './index.js';
import logger from './logger.js';

const redisUrl = config.redis?.url || process.env.REDIS_URL || 'redis://localhost:6379';
const useTls = redisUrl.startsWith('rediss//');
const redis = new Redis(redisUrl, {
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 3,
  connectTimeout: 10000,
  ...(useTls ? { tls: {} } : {}),
  retryStrategy: (times: number) => Math.min(times * 200, 3000),
});

redis.on('connect', () => logger.info('Redis connected'));
redis.on('error', err => logger.error('Redis connection error:', err.message));
redis.on('close', () => logger.warn('Redis connection closed'));

export const connectRedis = async (): Promise<void> => {
  if (redis.status === 'wait') {
    await redis.connect();
  }
};

export const disconnectRedis = async (): Promise<void> => {
  if (redis.status === 'ready' || redis.status === 'connect') {
    await redis.quit();
  }
};

export default redis;
