import { Channel, ConfirmChannel, ConsumeMessage, Options } from 'amqplib';
import { RabbitMQQueueNames } from '../../../shared/config/rabbitmq.js';
import { ProcessorService } from '../service/processor.service.js';
import { AppConfig } from '../../../shared/config/index.js';
import {
  CircuitBreaker,
  CircuitBreakerLogger,
  CircuitBreakerSnapshot,
} from '../../../shared/resilience/circuit-breaker.js';
import { eventEnvelopeSchema, ValidatedEventEnvelope } from '../validation/event.schema.js';
import { formatErrorMessage, isRetryable } from '../../../shared/resilience/retry-strategy.js';
import { EVENT_TYPES } from '../../../shared/events/event-contracts.js';

const MAX_PROCESSED_CACHE_SIZE = 100_000;
const CONFIRM_TIMEOUT_MS = 5_000;
const SHUTDOWN_DRAIN_TIMEOUT_MS = 15_000;
const POISON_THRESHOLD = 10;

class NonRetryableEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableEventError';
  }
}

export interface ConsumerRabbitMQProvider {
  connect(): Promise<Channel>;
  getConfirmChannel(): Promise<ConfirmChannel>;
  getQueueNames(): RabbitMQQueueNames;
  close(): Promise<void>;
}

export interface ConsumerMongoProvider {
  connect(): Promise<unknown>;
  disconnect(): Promise<void>;
}

export interface ConsumerPostgresProvider {
  testConnection(): Promise<Date>;
  close(): Promise<void>;
}

export interface EventConsumerDependencies {
  processorService: ProcessorService;
  rabbitmq: ConsumerRabbitMQProvider;
  mongodb: ConsumerMongoProvider;
  postgres: ConsumerPostgresProvider;
  config: AppConfig;
  logger: CircuitBreakerLogger;
  circuitBreaker: CircuitBreaker;
}

export interface ConsumerStats {
  processed: number;
  deduplicated: number;
  failed: number;
  retried: number;
  dlqRouted: number;
  inFlight: number;
  lastProcessedAt: Date | null;
}

interface ParsedConsumerMessage {
  envelope: ValidatedEventEnvelope;
  messageId: string;
  retryCount: number;
}

export class EventConsumer {
  private readonly processorService: ProcessorService;
  private readonly rabbitmq: ConsumerRabbitMQProvider;
  private readonly mongodb: ConsumerMongoProvider;
  private readonly postgres: ConsumerPostgresProvider;
  private readonly config: AppConfig;
  private readonly logger: CircuitBreakerLogger;
  private readonly circuitBreaker: CircuitBreaker;

  private isRunning = false;
  private isStopping = false;
  private isReconnecting = false;
  private channel: Channel | null = null;
  private consumerTag: string | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;

  private readonly inFlightMessages = new Set<Promise<void>>();
  private readonly processedIds = new Set<string>();
  private readonly consecutiveFailures = new Map<string, number>();

  private readonly stats = {
    processed: 0,
    deduplicated: 0,
    failed: 0,
    retried: 0,
    dlqRouted: 0,
    lastProcessedAt: null as Date | null,
  };

  constructor(deps: EventConsumerDependencies) {
    this.processorService = deps.processorService;
    this.rabbitmq = deps.rabbitmq;
    this.mongodb = deps.mongodb;
    this.postgres = deps.postgres;
    this.config = deps.config;
    this.logger = deps.logger;
    this.circuitBreaker = deps.circuitBreaker;
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('[EventConsumer] Already running');
      return;
    }

    this.isStopping = false;

    try {
      await this.connectDatabases();
      await this.setupConsumerChannel();
      this.isRunning = true;
      this.logger.info('[EventConsumer] Consumer is running', {
        queue: this.rabbitmq.getQueueNames().main,
        prefetch: this.config.consumer.prefetch,
        maxBrokerRetries: this.config.consumer.maxBrokerRetries,
        retryQueueTtlMs: this.config.consumer.retryQueueTtlMs,
      });
    } catch (error) {
      this.logger.error('[EventConsumer] Failed to start consumer', {
        error: formatErrorMessage(error),
      });
      await this.cleanupChannel();
      throw error;
    }
  }

  private async connectDatabases(): Promise<void> {
    const maxAttempts = 5;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        this.logger.info('[EventConsumer] Connecting to databases...', { attempt });
        await Promise.all([this.mongodb.connect(), this.postgres.testConnection()]);
        this.logger.info('[EventConsumer] Database connections established');
        return;
      } catch (error) {
        this.logger.error('[EventConsumer] Database connection attempt failed', {
          attempt,
          maxAttempts,
          error: formatErrorMessage(error),
        });

        if (attempt >= maxAttempts) {
          throw new Error(`Failed to connect to databases after ${maxAttempts} attempts`);
        }
        await this.sleep(3_000 * attempt);
      }
    }
  }

  private async setupConsumerChannel(): Promise<void> {
    const ch = await this.rabbitmq.connect();
    await ch.prefetch(this.config.consumer.prefetch);

    ch.on('error', (err: Error) => {
      this.logger.error('[EventConsumer] Consumer channel error', {
        error: formatErrorMessage(err),
      });
      this.circuitBreaker.onFailure();
    });

    ch.on('close', () => {
      this.logger.warn('[EventConsumer] Consumer channel closed');
      if (this.channel === ch) {
        this.channel = null;
        this.consumerTag = null;
      }
      if (this.isRunning && !this.isStopping) {
        this.scheduleReconnect();
      }
    });

    const { main } = this.rabbitmq.getQueueNames();
    const tag = `processor-${process.pid}-${Date.now()}`;

    const consumeReply = await ch.consume(
      main,
      msg => {
        if (msg === null) {
          this.logger.warn('[EventConsumer] Consumer cancelled by broker');
          if (this.isRunning && !this.isStopping) {
            this.scheduleReconnect();
          }
          return;
        }
        const task = this.handleMessage(ch, msg).finally(() => {
          this.inFlightMessages.delete(task);
        });
        this.inFlightMessages.add(task);
      },
      {
        noAck: false,
        consumerTag: tag,
      }
    );

    this.channel = ch;
    this.consumerTag = consumeReply.consumerTag;
  }

  private scheduleReconnect(delayMs = 50_000): void {
    if (this.isStopping || this.isReconnecting || this.reconnectTimer) {
      return;
    }

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      if (this.isStopping) return;

      this.isReconnecting = true;
      try {
        this.logger.info('[EventConsumer] Attempting to re-attach consumer channel...');
        await this.setupConsumerChannel();
        this.logger.info('[EventConsumer] Consumer channel re-attached');
      } catch (error) {
        this.logger.error('[EventConsumer] Reconnect attempt failed', {
          error: formatErrorMessage(error),
        });

        this.isReconnecting = false;
        this.scheduleReconnect(10_000);
        return;
      }
      this.isReconnecting = false;
    }, delayMs);
  }

  private async handleMessage(msgChannel: Channel, msg: ConsumeMessage): Promise<void> {
    if (this.isStopping) {
      this.safeNack(msgChannel, msg, true);
      return;
    }

    // Prevent hot-loop redelivery when circuit breaker is OPEN
    if (!this.circuitBreaker.allowRequest()) {
      const cooldownMs = this.circuitBreaker.snapshot().remainingCooldownMs;
      const pauseMs = Math.min(Math.max(cooldownMs, 1_000), 5_000);
      this.logger.warn('[EventConsumer] Circuit breaker OPEN, pausing before requeue', {
        messageId: msg.properties.messageId ?? 'unknown',
        pauseMs,
      });
      await this.sleep(pauseMs);
      this.safeNack(msgChannel, msg, true);
      return;
    }

    let parsed: ParsedConsumerMessage | null = null;

    try {
      parsed = this.parseMessage(msg);
      if (this.processedIds.has(parsed.messageId)) {
        // Fast in-memory duplicate short-circuit (backed by durable Mongo + PG idempotency)
        this.logger.debug('[EventConsumer] Duplicate message skipped via cache', {
          messageId: parsed.messageId,
        });
        this.stats.deduplicated++;
        this.safeAck(msgChannel, msg);
        return;
      }

      await this.dispatchEnvelope(parsed.envelope);
      this.safeAck(msgChannel, msg);
      this.circuitBreaker.onSuccess();
      this.stats.processed++;
      this.stats.lastProcessedAt = new Date();
      this.rememberProcessedId(parsed.messageId);
      this.consecutiveFailures.delete(parsed.envelope.type);
    } catch (error) {
      await this.handleProcessingError(msgChannel, msg, error, parsed);
    }
  }

  private parseMessage(msg: ConsumeMessage): ParsedConsumerMessage {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(msg.content.toString('utf-8'));
    } catch (error) {
      throw new NonRetryableEventError(`Invalid JSON payload: ${formatErrorMessage(error)}`);
    }

    const result = eventEnvelopeSchema.safeParse(rawJson);
    if (!result.success) {
      const details = result.error.issues
        .map(issue => `${issue.path.join('.') || 'root'}: ${issue.message}`)
        .join('; ');

      throw new NonRetryableEventError(`Event schema validation failed: ${details}`);
    }

    const rawRetryHeader = msg.properties.headers?.['x-retry-count'];
    const parsedRetryCount = Number(rawRetryHeader ?? 0);
    const retryCount =
      Number.isFinite(parsedRetryCount) && parsedRetryCount > 0 ? Math.floor(parsedRetryCount) : 0;

    return {
      envelope: result.data,
      messageId: msg.properties.messageId || result.data.data.eventId,
      retryCount,
    };
  }

  private async dispatchEnvelope(envelope: ValidatedEventEnvelope): Promise<void> {
    switch (envelope.type) {
      case EVENT_TYPES.API_HIT:
        await this.processorService.processEvent(envelope.data);
        return;
      default:
        throw new NonRetryableEventError(`Unsupported event type: ${String(envelope.type)}`);
    }
  }

  private async handleProcessingError(
    msgChannel: Channel,
    msg: ConsumeMessage,
    error: unknown,
    parsed: ParsedConsumerMessage | null
  ): Promise<void> {
    const messageId = parsed?.messageId || msg.properties.messageId || 'unknown';
    const eventType = parsed?.envelope.type || 'unknown';
    const retryCount = parsed?.retryCount ?? Number(msg.properties.headers?.['x-retry-count'] ?? 0);
    const errorMessage = formatErrorMessage(error);

    this.stats.failed++;

    const poisonCount = (this.consecutiveFailures.get(eventType) ?? 0) + 1;
    this.consecutiveFailures.set(eventType, poisonCount);
    if (poisonCount >= POISON_THRESHOLD) {
      this.logger.error('[EventConsumer] Poison message pattern detected', {
        eventType,
        consecutiveFailures: poisonCount,
      });
    }
    // Malformed payloads / non-retryable errors go straight to DLQ without tripping the breaker
    const retryable = !(error instanceof NonRetryableEventError) && isRetryable(error);
    if (!retryable) {
      this.logger.warn('[EventConsumer] Non-retryable error, routing directly to DLQ', {
        messageId,
        error: errorMessage,
      });
      await this.routeToDlq(msgChannel, msg, errorMessage, 'NON_RETRYABLE');
      return;
    }

    // Transient infrastructure failure -> count toward circuit breaker
    this.circuitBreaker.onFailure();

    if (retryCount >= this.config.consumer.maxBrokerRetries) {
      this.logger.error('[EventConsumer] Max broker retries exceeded, routing to DLQ', {
        messageId,
        retryCount,
        maxBrokerRetries: this.config.consumer.maxBrokerRetries,
        error: errorMessage,
      });
      await this.routeToDlq(msgChannel, msg, errorMessage, 'MAX_RETRIES_EXCEEDED');
      return;
    }
    await this.routeToRetryQueue(msgChannel, msg, retryCount, errorMessage);
  }

  private async routeToRetryQueue(
    msgChannel: Channel,
    msg: ConsumeMessage,
    retryCount: number,
    errorMessage: string
  ): Promise<void> {
    const { main, retry } = this.rabbitmq.getQueueNames();
    const nextRetry = retryCount + 1;

    try {
      await this.publishWithConfirm(retry, msg.content, {
        persistent: true,
        contentType: msg.properties.contentType ?? 'application/json',
        messageId: msg.properties.messageId,
        correlationId: msg.properties.correlationId,
        timestamp: Math.floor(Date.now() / 1000),
        headers: {
          ...msg.properties.headers,
          'x-retry-count': nextRetry,
          'x-last-error': errorMessage,
          'x-retry-scheduled-at': new Date().toISOString(),
          'x-original-queue': main,
        },
      });

      this.safeAck(msgChannel, msg);
      this.stats.retried++;

      this.logger.warn('[EventConsumer] Routed message to durable retry queue', {
        messageId: msg.properties.messageId ?? 'unknown',
        retryQueue: retry,
        retryCount: nextRetry,
        maxBrokerRetries: this.config.consumer.maxBrokerRetries,
        ttlMs: this.config.consumer.retryQueueTtlMs,
      });
    } catch (publishError) {
      this.logger.error('[EventConsumer] Failed to publish to retry queue; requeuing message', {
        messageId: msg.properties.messageId ?? 'unknown',
        error: formatErrorMessage(publishError),
      });
      this.safeNack(msgChannel, msg, true);
    }
  }

  private async routeToDlq(
    msgChannel: Channel,
    msg: ConsumeMessage,
    errorMessage: string,
    reason: 'NON_RETRYABLE' | 'MAX_RETRIES_EXCEEDED'
  ): Promise<void> {
    const { main, dlq } = this.rabbitmq.getQueueNames();

    try {
      await this.publishWithConfirm(dlq, msg.content, {
        persistent: true,
        contentType: msg.properties.contentType ?? 'application/json',
        messageId: msg.properties.messageId,
        correlationId: msg.properties.correlationId,
        timestamp: Math.floor(Date.now() / 1000),
        headers: {
          ...msg.properties.headers,
          'x-dlq-reason': reason,
          'x-dlq-error': errorMessage,
          'x-dlq-timestamp': new Date().toISOString(),
          'x-original-queue': main,
        },
      });

      this.safeAck(msgChannel, msg);
      this.stats.dlqRouted++;
    } catch (publishError) {
      this.logger.error('[EventConsumer] Failed to publish to DLQ; dead-lettering via nack', {
        messageId: msg.properties.messageId ?? 'unknown',
        error: formatErrorMessage(publishError),
      });
      // Fallback: nack without requeue triggers RabbitMQ's built-in DLX -> api_hits.dlq
      this.safeNack(msgChannel, msg, false);
    }
  }

  private async publishWithConfirm(
    queueName: string,
    content: Buffer,
    options: Options.Publish
  ): Promise<void> {
    const confirmChannel = await this.rabbitmq.getConfirmChannel();

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(
          new Error(`Confirm publish to ${queueName} timed out after ${CONFIRM_TIMEOUT_MS}ms`)
        );
      }, CONFIRM_TIMEOUT_MS);

      confirmChannel.publish('', queueName, content, options, err => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        if (err) {
          reject(new Error(`Broker nacked publish to ${queueName}: ${formatErrorMessage(err)}`));
          return;
        }
        resolve();
      });
    });
  }

  private rememberProcessedId(messageId: string): void {
    this.processedIds.add(messageId);
    if (this.processedIds.size > MAX_PROCESSED_CACHE_SIZE) {
      const oldest = this.processedIds.values().next().value;
      if (oldest !== undefined) {
        this.processedIds.delete(oldest);
      }
    }
  }

  private safeAck(msgChannel: Channel, msg: ConsumeMessage): void {
    if (this.channel !== msgChannel) return;
    try {
      msgChannel.ack(msg);
    } catch (error) {
      this.logger.warn('[EventConsumer] Failed to ack message', {
        error: formatErrorMessage(error),
      });
    }
  }

  private safeNack(msgChannel: Channel, msg: ConsumeMessage, requeue: boolean): void {
    if (this.channel !== msgChannel) return;
    try {
      msgChannel.nack(msg, false, requeue);
    } catch (error) {
      this.logger.warn('[EventConsumer] Failed to nack message', {
        requeue,
        error: formatErrorMessage(error),
      });
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async cleanupChannel(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.channel && this.consumerTag) {
      try {
        await this.channel.cancel(this.consumerTag);
      } catch (error) {
        this.logger.warn('[EventConsumer] Failed to cancel consumer tag', {
          error: formatErrorMessage(error),
        });
      }
      this.consumerTag = null;
    }

    if (this.inFlightMessages.size > 0) {
      this.logger.info('[EventConsumer] Draining in-flight messages before closing...', {
        inFlight: this.inFlightMessages.size,
      });
      await Promise.race([
        Promise.allSettled(Array.from(this.inFlightMessages)),
        this.sleep(SHUTDOWN_DRAIN_TIMEOUT_MS),
      ]);
    }

    if (this.channel) {
      const ch = this.channel;
      this.channel = null;
      try {
        await ch.close();
      } catch (error) {
        this.logger.warn('[EventConsumer] Error closing consumer channel', {
          error: formatErrorMessage(error),
        });
      }
    }
  }

  async stop(): Promise<void> {
    if (this.isStopping) return;
    this.isStopping = true;
    this.isRunning = false;

    try {
      await this.cleanupChannel();

      await Promise.allSettled([
        this.rabbitmq.close(),
        this.mongodb.disconnect(),
        this.postgres.close(),
      ]);

      this.logger.info('[EventConsumer] Shutdown complete', { stats: this.getStatus() });
    } catch (error) {
      this.logger.error('[EventConsumer] Error during shutdown', {
        error: formatErrorMessage(error),
      });
    }
  }

  getStatus(): {
    stats: ConsumerStats;
    circuitBreaker: CircuitBreakerSnapshot;
  } {
    return {
      stats: {
        ...this.stats,
        inFlight: this.inFlightMessages.size,
      },
      circuitBreaker: this.circuitBreaker.snapshot(),
    };
  }
}
