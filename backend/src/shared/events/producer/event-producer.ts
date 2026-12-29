import { ConfirmChannel, Options } from 'amqplib';
import {
  CircuitBreaker,
  CircuitBreakerSnapshot,
  type CircuitBreakerLogger,
} from '../../resilience/circuit-breaker.js';
import logger from '../../config/logger.js';
import { ApiHitEventData, EVENT_TYPES, EventEnvelope } from '../event-contracts.js';
import { isRetryable, RetryStrategy } from '../../resilience/retry-strategy.js';
import config from '../../config/index.js';
import rabbitmq from '../../config/rabbitmq.js';

export interface ConfirmChannelProvider {
  getConfirmChannel(): Promise<ConfirmChannel>;
  closeConfirmChannel(): Promise<void>;
}

export interface ProducerMetrics {
  published: number;
  failed: number;
  retriesExhausted: number;
}

export interface EventProducerOptions {
  channelProvider: ConfirmChannelProvider;
  circuitBreaker: CircuitBreaker;
  retryStrategy: RetryStrategy;
  queueName: string;
  logger?: CircuitBreakerLogger;
  confirmTimeoutMs?: number;
}

export interface PublishOptions {
  correlationId?: string;
}

export class EventProducer {
  private readonly channelProvider: ConfirmChannelProvider;
  private readonly circuitBreaker: CircuitBreaker;
  private readonly retry: RetryStrategy;
  private readonly logger: CircuitBreakerLogger;
  private readonly queueName: string;
  private readonly confirmTimeoutMs: number;

  private readonly metrics: ProducerMetrics = {
    published: 0,
    failed: 0,
    retriesExhausted: 0,
  };

  private readonly drainingChannels = new WeakSet<ConfirmChannel>();
  private shuttingDown = false;

  constructor(options: EventProducerOptions) {
    if (!options.channelProvider) throw new Error('EventProducer requires channelProvider');
    if (!options.circuitBreaker) throw new Error('EventProducer requires circuitBreaker');
    if (!options.retryStrategy) throw new Error('EventProducer requires retryStrategy');
    if (!options.queueName) throw new Error('EventProducer requires queueName');

    this.channelProvider = options.channelProvider;
    this.circuitBreaker = options.circuitBreaker;
    this.retry = options.retryStrategy;
    this.queueName = options.queueName;
    this.logger = options.logger ?? logger;
    this.confirmTimeoutMs = options.confirmTimeoutMs ?? 5_000;
  }

  /**
   * Publishes an API_HIT event with retry + circuit breaker protection.
   * Returns false if the circuit breaker is OPEN (caller can return 503 or buffer to Redis).
   */
  async publishApiHit(eventData: ApiHitEventData, opts: PublishOptions = {}): Promise<boolean> {
    if (this.shuttingDown) {
      const error = new Error('EventProducer is shutting down') as NodeJS.ErrnoException;
      error.code = 'SHUTDOWN_IN_PROGRESS';
      this.logger.warn('[EventProducer] Publish rejected — shutting down', {
        eventId: eventData.eventId,
      });
      throw error;
    }

    const publishedAt = new Date().toISOString();
    const firstBuffer = this.serializeEnvelope(eventData, publishedAt, 1);

    if (!this.circuitBreaker.allowRequest()) {
      this.logger.warn('[EventProducer] Circuit breaker rejected publish', {
        eventId: eventData.eventId,
        state: this.circuitBreaker.state,
      });
      return false;
    }

    const correlationId = opts.correlationId ?? eventData.eventId;
    const startMs = Date.now();

    try {
      await this.retry.execute(
        async attempt => {
          const buffer =
            attempt === 0
              ? firstBuffer
              : this.serializeEnvelope(eventData, publishedAt, attempt + 1);

          await this.publishOnce(buffer, eventData.eventId, correlationId);
        },
        {
          onRetry: ({ retryNumber, maxRetries, delayMs, error }) => {
            this.logger.warn('[EventProducer] Retrying publish', {
              eventId: eventData.eventId,
              correlationId,
              retryNumber,
              maxRetries,
              delayMs,
              error: error instanceof Error ? error.message : String(error),
            });
          },
        }
      );

      this.circuitBreaker.onSuccess();
      this.metrics.published++;

      this.logger.info('[EventProducer] Published', {
        eventId: eventData.eventId,
        correlationId,
        latencyMs: Date.now() - startMs,
        endpoint: eventData.endpoint,
      });

      return true;
    } catch (error) {
      this.circuitBreaker.onFailure();
      this.metrics.failed++;

      if (this.retry.maxRetries > 0 && isRetryable(error)) {
        this.metrics.retriesExhausted++;
      }

      this.logger.error('[EventProducer] Publish failed', {
        eventId: eventData.eventId,
        correlationId,
        error: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  }

  private serializeEnvelope(data: ApiHitEventData, publishedAt: string, attempt: number): Buffer {
    const message: EventEnvelope<ApiHitEventData> = {
      type: EVENT_TYPES.API_HIT,
      data,
      publishedAt,
      attempt,
    };

    return Buffer.from(JSON.stringify(message));
  }

  private async publishOnce(buffer: Buffer, eventId: string, correlationId: string): Promise<void> {
    const channel = await this.channelProvider.getConfirmChannel();

    const publishOptions: Options.Publish = {
      persistent: true,
      contentType: 'application/json',
      messageId: eventId,
      correlationId,
      timestamp: Math.floor(Date.now() / 1000),
    };

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        const timeOutErr = new Error(
          `RabbitMQ publish confirm timed out after ${this.confirmTimeoutMs}ms`
        ) as NodeJS.ErrnoException;

        timeOutErr.code = 'ETIMEDOUT';
        reject(timeOutErr);
      }, this.confirmTimeoutMs);

      const written = channel.publish('', this.queueName, buffer, publishOptions, err => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        if (err) {
          return reject(
            new Error(`Publish nacked: ${err instanceof Error ? err.message : String(err)}`)
          );
        }
        resolve();
      });

      if (!written) {
        this.logger.warn('[EventProducer] Back-pressure detected on confirm channel', { eventId });
        if (!this.drainingChannels.has(channel)) {
          this.drainingChannels.add(channel);
          channel.once('drain', () => {
            this.drainingChannels.delete(channel);
            this.logger.debug('[EventProducer] Confirm channel drained');
          });
        }
      }
    });
  }

  async shutdown(): Promise<void> {
    this.shuttingDown = true;
    this.logger.info('[EventProducer] Shutting down...');
    await this.channelProvider.closeConfirmChannel();
    this.logger.info('[EventProducer] Shutdown complete');
  }

  getStats(): { metrics: ProducerMetrics; circuitBreaker: CircuitBreakerSnapshot } {
    return {
      metrics: { ...this.metrics },
      circuitBreaker: this.circuitBreaker.snapshot(),
    };
  }
}

export interface CreateEventProducerOverrides {
  channelProvider?: ConfirmChannelProvider;
  circuitBreaker?: CircuitBreaker;
  retryStrategy?: RetryStrategy;
  logger?: CircuitBreakerLogger;
  queueName?: string;
  confirmTimeoutMs?: number;
}

export function createEventProducer(overrides: CreateEventProducerOverrides = {}): EventProducer {
  const log = overrides.logger ?? logger;
  const channelProvider = overrides.channelProvider ?? rabbitmq;
  const queueName = overrides.queueName ?? config.rabbitmq.queue;
  const retryAttempts = config.rabbitmq.retryAttempts;

  if (!queueName) {
    throw new Error('Queue name must be specified');
  }
  if (retryAttempts == null || retryAttempts < 0) {
    throw new Error('Invalid RabbitMQ retryAttempts configuration');
  }

  const circuitBreaker =
    overrides.circuitBreaker ??
    new CircuitBreaker({
      name: 'rabbitmq-producer',
      failureThreshold: 2,
      cooldownMs: 30_000,
      halfOpenMaxAttempts: 3,
      logger: log,
    });

  const retryStrategy =
    overrides.retryStrategy ??
    new RetryStrategy({
      maxRetries: retryAttempts,
      baseDelayMs: config.rabbitmq.retryDelay,
      maxDelayMs: 5_000,
      jitterFactor: 0.3,
    });

  return new EventProducer({
    channelProvider,
    circuitBreaker,
    retryStrategy,
    logger: log,
    queueName,
    confirmTimeoutMs: overrides.confirmTimeoutMs,
  });
}

const eventProducer = createEventProducer();
export default eventProducer;
