import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { AuthenticatedUser } from '../../types/express.js';
import config from '../config/index.js';
import logger from '../config/logger.js';
import redis from '../config/redis.js';
import ResponseFormatter from '../utils/ResponseFormatter.js';
import { isValidObjectId } from 'mongoose';
import User from '../models/User.js';

type AuthTokenPayload = JwtPayload & AuthenticatedUser & { tokenVersion?: number };

interface CachedAuthState {
  tokenVersion: number;
  isActive: boolean;
}

const AUTH_STATE_TTL_SECONDS = 60;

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

    if (!decoded.userId || !isValidObjectId(decoded.userId)) {
      res.status(401).json(ResponseFormatter.error('Invalid token', 401));
      return;
    }

    const cacheKey = `auth:state:${decoded.userId}`;
    let authState: CachedAuthState | null = null;

    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        authState = JSON.parse(cached) as CachedAuthState;
      }
    } catch (redisError) {
      logger.warn('Redis auth state lookup skipped:', redisError);
    }

    if (!authState) {
      const user = await User.findById(decoded.userId).select('tokenVersion isActive').lean();
      if (!user) {
        res.status(401).json(ResponseFormatter.error('Account not found', 401));
        return;
      }

      authState = {
        tokenVersion: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
        isActive: user.isActive !== false,
      };

      try {
        await redis.set(cacheKey, JSON.stringify(authState), 'EX', AUTH_STATE_TTL_SECONDS);
      } catch (redisError) {
        logger.warn('Redis auth state cache write skipped:', redisError);
      }
    }

    if (!authState.isActive) {
      res.status(403).json(ResponseFormatter.error('Account is deactivated', 403));
      return;
    }

    const tokenVersion = typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : 0;
    if (tokenVersion !== authState.tokenVersion) {
      res.status(401).json(ResponseFormatter.error('Session expired — please sign in again', 401));
      return;
    }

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
