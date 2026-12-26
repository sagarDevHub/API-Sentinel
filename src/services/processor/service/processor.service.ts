import { formatErrorMessage, RetryStrategy } from '../../../shared/resilience/retry-strategy.js';
import {
  EndpointMetricsInput,
  IApiHitRepository,
  IMetricsRepository,
  RepositoryLogger,
} from '../repository/base.repository.js';
import defaultLogger from '../../../shared/config/logger.js';
import type { ValidatedApiHitEvent } from '../validation/event.schema.js';

export type TimeBucketInterval = 'minute' | 'hour' | 'day';

export interface ProcessorServiceDependencies {
  apiHitRepository: IApiHitRepository;
  metricsRepository: IMetricsRepository;
  dbRetryStrategy?: RetryStrategy;
  logger?: RepositoryLogger;
}

export interface ProcessEventResult {
  eventId: string;
  rawInserted: boolean;
  metricsRecorded: boolean;
}

export class ProcessorService {
  private readonly apiHitRepository: IApiHitRepository;
  private readonly metricsRepository: IMetricsRepository;
  private readonly dbRetry: RetryStrategy;
  private readonly logger: RepositoryLogger;

  constructor({
    apiHitRepository,
    metricsRepository,
    dbRetryStrategy,
    logger,
  }: ProcessorServiceDependencies) {
    if (!apiHitRepository || !metricsRepository) {
      throw new Error('ProcessorService requires apiHitRepository and metricsRepository');
    }

    this.apiHitRepository = apiHitRepository;
    this.metricsRepository = metricsRepository;
    this.dbRetry =
      dbRetryStrategy ??
      new RetryStrategy({
        maxRetries: 3,
        baseDelayMs: 300,
        maxDelayMs: 3_000,
        jitterFactor: 0.3,
      });

    this.logger = logger ?? defaultLogger;
  }

  /**
   * Truncates a timestamp to a UTC bucket boundary so Windows local dev
   * and UTC Docker containers always write identical time_bucket rows.
   */
  getTimeBucket(timestamp: string | number | Date, interval: TimeBucketInterval = 'hour'): Date {
    const date = new Date(timestamp);
    switch (interval) {
      case 'minute':
        date.setUTCSeconds(0, 0);
        break;
      case 'day':
        date.setUTCHours(0, 0, 0, 0);
        break;
      case 'hour':
        date.setUTCMinutes(0, 0, 0);
        break;
    }
    return date;
  }

  async processEvent(eventData: ValidatedApiHitEvent): Promise<ProcessEventResult> {
    this.logger.debug('[ProcessorService] Processing API hit', {
      eventId: eventData.eventId,
      clientId: eventData.clientId,
      serviceName: eventData.serviceName,
      endpoint: eventData.endpoint,
      method: eventData.method,
    });

    // Step 1: Save raw event to MongoDB (idempotent via unique eventId index)
    const savedDoc = await this.dbRetry.execute(() => this.apiHitRepository.save(eventData), {
      onRetry: ({ retryNumber, maxRetries, delayMs, error }) => {
        this.logger.warn('[ProcessorService] Retrying MongoDB save', {
          eventId: eventData.eventId,
          retryNumber,
          maxRetries,
          delayMs,
          error: formatErrorMessage(error),
        });
      },
    });
    const rawInserted = savedDoc !== null;

    // Step 2: Upsert hourly aggregate into PostgreSQL (idempotent via processed_events table)
    const metricsData: EndpointMetricsInput = {
      clientId: eventData.clientId,
      serviceName: eventData.serviceName,
      endpoint: eventData.endpoint,
      method: eventData.method,
      totalHits: 1,
      errorHits: eventData.statusCode >= 400 ? 1 : 0,
      avgLatency: eventData.latencyMs,
      minLatency: eventData.latencyMs,
      maxLatency: eventData.latencyMs,
      timeBucket: this.getTimeBucket(eventData.timestamp, 'hour'),
    };

    const metricsRecorded = await this.dbRetry.execute(
      () => this.metricsRepository.recordHitMetricsIdempotent(eventData.eventId, metricsData),
      {
        onRetry: ({ retryNumber, maxRetries, delayMs, error }) => {
          this.logger.warn('[ProcessorService] Retrying PostgreSQL metrics upsert', {
            eventId: eventData.eventId,
            retryNumber,
            maxRetries,
            delayMs,
            error: formatErrorMessage(error),
          });
        },
      }
    );

    this.logger.info('[ProcessorService] Event processed', {
      eventId: eventData.eventId,
      clientId: eventData.clientId,
      serviceName: eventData.serviceName,
      endpoint: eventData.endpoint,
      rawInserted,
      metricsRecorded,
    });

    return {
      eventId: eventData.eventId,
      rawInserted,
      metricsRecorded,
    };
  }

  async cleanOldEvents(daysToKeep = 30): Promise<{ rawDeleted: number; dedupDeleted: number }> {
    const cutoffDate = new Date();
    cutoffDate.setUTCDate(cutoffDate.getUTCDate() - daysToKeep);

    const [rawDeleted, dedupDeleted] = await Promise.all([
      this.apiHitRepository.deleteOldHits(cutoffDate),
      this.metricsRepository.cleanupProcessedEvents(cutoffDate),
    ]);

    return { rawDeleted, dedupDeleted };
  }
}
