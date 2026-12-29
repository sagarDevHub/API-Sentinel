import { NextFunction, Request, Response } from 'express';
import z from 'zod';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'] as const;

export const ingestHitSchema = z.object({
  serviceName: z.string().trim().min(1, 'serviceName is required').max(100),
  endpoint: z.string().trim().min(1, 'endpoint is required').max(500),
  method: z.enum(HTTP_METHODS),
  statusCode: z.number().int().min(100).max(599),
  latencyMs: z.number().finite().min(0),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type IngestHitBody = z.infer<typeof ingestHitSchema>;

export const validateIngestHit = (req: Request, res: Response, next: NextFunction): void => {
  const normalizedBody =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? {
          ...req.body,
          method:
            typeof req.body.method === 'string'
              ? req.body.method.trim().toUpperCase()
              : req.body.method,
        }
      : req.body;

  const parsed = ingestHitSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    const errors = parsed.error.issues.map(issue => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));

    res.status(400).json(ResponseFormatter.error('Validation failed', 400, errors));
    return;
  }

  req.body = parsed.data;
  next();
};
