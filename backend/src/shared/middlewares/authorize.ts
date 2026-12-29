import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../models/User.js';
import ResponseFormatter from '../utils/ResponseFormatter.js';

const authorize =
  (allowedRoles: UserRole[] = []) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user?.role) {
        res.status(403).json(ResponseFormatter.error('Forbidden', 403));
        return;
      }

      if (allowedRoles.length === 0) {
        next();
        return;
      }

      if (!allowedRoles.includes(req.user.role)) {
        res.status(403).json(ResponseFormatter.error('Insufficient permissions', 403));
        return;
      }

      next();
    } catch (error) {
      res.status(403).json(ResponseFormatter.error('Forbidden', 403));
    }
  };

export default authorize;
