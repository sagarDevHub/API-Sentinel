import jwt, { type JwtPayload } from 'jsonwebtoken';
import { AuthenticatedUser } from '../../types/express.js';
import { NextFunction, Request, Response } from 'express';
import ResponseFormatter from '../utils/ResponseFormatter.js';
import config from '../config/index.js';
import logger from '../config/logger.js';

type AuthTokenPayload = JwtPayload & AuthenticatedUser;

const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const token: string | undefined = req.cookies?.authToken;

    if (!token) {
      res.status(401).json(ResponseFormatter.error('Authentication token is required', 401));
      return;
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
