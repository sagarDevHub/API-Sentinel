import { NextFunction, Request, Response } from 'express';
import redis from '../config/redis.js';
import ResponseFormatter from '../utils/ResponseFormatter.js';
import logger from '../config/logger.js';

export interface RateLimitOptions {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
}

const rateLimiter =
  ({ keyPrefix, windowSeconds, maxRequests }: RateLimitOptions) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identifier = req.client?._id || req.user?.userId || req.ip || 'unknown';
      const key = `rl:${keyPrefix}:${identifier}`;

      const current = await redis.incr(key);
      if (current === 1) {
        await redis.expire(key, windowSeconds);
      }

      if (current > maxRequests) {
        const ttl = await redis.ttl(key);
        res.setHeader('Retry-After', String(Math.max(ttl, 1)));
        res
          .status(429)
          .json(ResponseFormatter.error('Too many requests. Please try again later.', 429));
        return;
      }
      next();
    } catch (error) {
      logger.warn('Rate limiter skipped due to Redis error:', error);
      next();
    }
  };

export default rateLimiter;
