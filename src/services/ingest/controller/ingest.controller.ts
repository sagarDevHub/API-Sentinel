import { NextFunction, Request, Response } from 'express';
import { IngestService } from '../service/ingest.service.js';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';
import logger from '../../../shared/config/logger.js';
import { IngestHitBody } from '../validation/ingest.validation.js';

export interface IngestControllerDependencies {
  ingestService: IngestService;
}

export class IngestController {
  private readonly ingestService: IngestService;

  constructor({ ingestService }: IngestControllerDependencies) {
    if (!ingestService) {
      throw new Error('IngestController requires ingestService');
    }
    this.ingestService = ingestService;
  }

  async ingestHit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.client || !req.apiKey) {
        res.status(401).json(ResponseFormatter.error('API key authentication required', 401));
        return;
      }

      const body = req.body as IngestHitBody;
      const userAgentHeader = req.headers['user-agent'];

      const hitData = {
        serviceName: body.serviceName,
        endpoint: body.endpoint,
        method: body.method,
        statusCode: body.statusCode,
        latencyMs: body.latencyMs,
        metadata: body.metadata,
        clientId: req.client._id,
        apiKeyId: req.apiKey._id,
        allowedServices: req.apiKey.permissions.allowedServices,
        ip: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: typeof userAgentHeader === 'string' ? userAgentHeader : '',
      };

      logger.debug('[IngestController] Hit data prepared', {
        clientId: hitData.clientId,
        serviceName: hitData.serviceName,
        endpoint: hitData.endpoint,
        method: hitData.method,
      });

      const result = await this.ingestService.ingestApiHit(hitData);

      if (result.status === 'rejected') {
        res.setHeader('Retry-After', '30');
        res.status(503).json(
          ResponseFormatter.error('Service temporarily unavailable', 503, {
            eventId: result.eventId,
            reason: result.reason,
            retryAfter: '30 seconds',
          })
        );
        return;
      }

      res.status(202).json(ResponseFormatter.success(result, 'API hit queued for processing', 202));
    } catch (error) {
      next(error);
    }
  }
}
