import { randomUUID } from 'node:crypto';
import { ApiHitEventData } from '../../../shared/events/event-contracts.js';
import { EventProducer } from '../../../shared/events/producer/event-producer.js';
import AppError from '../../../shared/utils/AppError.js';
import type { IngestHitBody } from '../validation/ingest.validation.js';
import logger from '../../../shared/config/logger.js';

export interface IngestHitInput extends IngestHitBody {
  clientId: string;
  apiKeyId: string;
  allowedServices: string[];
  ip: string;
  userAgent: string;
}

export type IngestHitResult =
  | { eventId: string; status: 'queued'; timestamp: string }
  | { eventId: string; status: 'rejected'; reason: 'service_unavailable'; timestamp: string };

export interface IngestServiceDependencies {
  eventProducer: Pick<EventProducer, 'publishApiHit'>;
}

export class IngestService {
  private readonly eventProducer: Pick<EventProducer, 'publishApiHit'>;

  constructor({ eventProducer }: IngestServiceDependencies) {
    if (!eventProducer) {
      throw new Error('IngestService requires eventProducer');
    }
    this.eventProducer = eventProducer;
  }

  async ingestApiHit(hitData: IngestHitInput): Promise<IngestHitResult> {
    if (
      hitData.allowedServices.length > 0 &&
      !hitData.allowedServices.includes('*') &&
      !hitData.allowedServices.includes(hitData.serviceName)
    ) {
      throw new AppError(
        `API key is not authorized to ingest events for service '${hitData.serviceName}'`,
        403
      );
    }

    const event: ApiHitEventData = {
      eventId: randomUUID(),
      timestamp: new Date().toISOString(),
      serviceName: hitData.serviceName,
      endpoint: hitData.endpoint,
      method: hitData.method,
      statusCode: hitData.statusCode,
      latencyMs: hitData.latencyMs,
      clientId: hitData.clientId,
      apiKeyId: hitData.apiKeyId,
      ip: hitData.ip || 'unknown',
      userAgent: hitData.userAgent || '',
      ...(hitData.metadata !== undefined ? { metadata: hitData.metadata } : {}),
    };

    const published = await this.eventProducer.publishApiHit(event);

    if (!published) {
      logger.warn('[IngestService] API hit rejected by circuit breaker', {
        eventId: event.eventId,
        endpoint: event.endpoint,
        method: event.method,
        clientId: event.clientId,
      });

      return {
        eventId: event.eventId,
        status: 'rejected',
        reason: 'service_unavailable',
        timestamp: event.timestamp,
      };
    }

    logger.debug('[IngestService] API hit queued', {
      eventId: event.eventId,
      endpoint: event.endpoint,
      method: event.method,
      clientId: event.clientId,
    });

    return {
      eventId: event.eventId,
      status: 'queued',
      timestamp: event.timestamp,
    };
  }
}
