import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { AuthenticatedUser } from '../../types/express.js';
import config from '../config/index.js';
import logger from '../config/logger.js';
import redis from '../config/redis.js';
import ResponseFormatter from '../utils/ResponseFormatter.js';

type AuthTokenPayload = JwtPayload & AuthenticatedUser;

const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let token: string | undefined = req.cookies?.authToken;

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    }

    if (!token) {
      res.status(401).json(ResponseFormatter.error('Authentication token is required', 401));
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    try {
      const isRevoked = await redis.get(`bl:jwt:${tokenHash}`);
      if (isRevoked) {
        res.status(401).json(ResponseFormatter.error('Token has been revoked', 401));
        return;
      }
    } catch (redisError) {
      logger.warn('Redis blacklist check skipped:', redisError);
    }

    const decoded = jwt.verify(token, config.jwt.secret) as AuthTokenPayload;

    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      username: decoded.username,
      role: decoded.role,
      clientId: decoded.clientId ?? null,
    };

    next();
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));

    logger.error('Authentication failed', {
      error: err.message,
      path: req.path,
    });

    if (err.name === 'TokenExpiredError') {
      res.status(401).json(ResponseFormatter.error('Token expired', 401));
      return;
    }

    res.status(401).json(ResponseFormatter.error('Invalid token', 401));
  }
};

export default authenticate;
