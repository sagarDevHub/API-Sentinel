import { NextFunction, Request, Response } from 'express';
import { ZodType } from 'zod';
import ResponseFormatter from '../utils/ResponseFormatter.js';

const validate =
  (schema?: ZodType) =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (!schema) {
      next();
      return;
    }

    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const errors = result.error.issues.map(issue =>
        issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message
      );

      res.status(400).json(ResponseFormatter.error('Validation failed', 400, errors));
      return;
    }

    req.body = result.data;
    next();
  };

export default validate;
