import amqp, { type Channel, type ChannelModel, type ConfirmChannel } from 'amqplib';
import config from './index.js';
import logger from './logger.js';

export type RabbitMQStatus = 'closing' | 'connecting' | 'disconnected' | 'connected';

export interface RabbitMQQueueNames {
  main: string;
  retry: string;
  dlq: string;
}

class RabbitMQConnection {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private confirmChannel: ConfirmChannel | null = null;

  private connectPromise: Promise<ChannelModel> | null = null;
  private channelPromise: Promise<Channel> | null = null;
  private confirmChannelPromise: Promise<ConfirmChannel> | null = null;

  private isClosing = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectDelayMs = 1000;

  getQueueNames(): RabbitMQQueueNames {
    const main = config.rabbitmq.queue;
    return {
      main,
      retry: `${main}.retry`,
      dlq: `${main}.dlq`,
    };
  }

  /**
   * Asserts the main durable queue, durable retry queue (TTL -> back to main),
   * and dead-letter queue (DLQ). Compatible with RabbitMQ and LavinMQ.
   */
  private async assertTopology(ch: Channel): Promise<void> {
    const { main, retry, dlq } = this.getQueueNames();

    await ch.assertQueue(dlq, { durable: true });

    await ch.assertQueue(retry, {
      durable: true,
      arguments: {
        'x-message-ttl': config.consumer.retryQueueTtlMs,
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': main,
      },
    });

    await ch.assertQueue(main, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': dlq,
      },
    });
  }

  /**
   * Opens (or reuses) the single shared TCP connection.
   * Concurrent callers share the same in-flight connectPromise.
   */
  async getConnection(): Promise<ChannelModel> {
    if (this.isClosing) {
      throw new Error('RabbitMQ connection is closing');
    }

    if (this.connection) {
      return this.connection;
    }

    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = (async () => {
      try {
        logger.info(`[RabbitMQ] Connecting (queue: ${config.rabbitmq.queue})`);
        const conn = await amqp.connect(config.rabbitmq.url);

        if (this.isClosing) {
          await conn.close().catch(() => {});
          throw new Error('RabbitMQ connection closed during startup');
        }

        conn.on('error', (err: Error) => {
          logger.error('[RabbitMQ] Connection error', { message: err.message });
          if (this.connection === conn) {
            this.resetState();
            this.scheduleReconnect();
          }
        });

        conn.on('close', () => {
          logger.warn('[RabbitMQ] Connection closed');
          if (this.connection === conn) {
            this.resetState();
            if (!this.isClosing) {
              this.scheduleReconnect();
            }
          }
        });

        this.connection = conn;
        this.reconnectDelayMs = 1000;
        logger.info('[RabbitMQ] Connection established');
        return conn;
      } catch (error) {
        logger.error('[RabbitMQ] Failed to connect', { error });
        if (!this.isClosing) {
          this.scheduleReconnect();
        }
        throw error;
      }
    })().finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  /**
   * Standard channel for consumers (keeps compatibility with existing callers).
   */
  async connect(): Promise<Channel> {
    if (this.channel && !this.isClosing) {
      return this.channel;
    }

    if (this.channelPromise) {
      return this.channelPromise;
    }

    this.channelPromise = (async () => {
      const conn = await this.getConnection();
      const ch = await conn.createChannel();

      if (this.isClosing) {
        await ch.close().catch(() => {});
        throw new Error('RabbitMQ closing while creating channel');
      }
      await this.assertTopology(ch);

      ch.on('error', (err: Error) => {
        logger.error('[RabbitMQ] Channel error', { message: err.message });
        if (this.channel === ch) {
          this.channel = null;
        }
      });

      ch.on('close', () => {
        logger.warn('[RabbitMQ] Channel closed');
        if (this.channel === ch) {
          this.channel = null;
        }
      });

      this.channel = ch;
      logger.info(`[RabbitMQ] Consumer channel ready (queue: ${config.rabbitmq.queue})`);
      return ch;
    })().finally(() => {
      this.channelPromise = null;
    });
    return this.channelPromise;
  }

  /**
   * Dedicated ConfirmChannel for reliable publishing (waits for broker ACK/NACK).
   */
  async getConfirmChannel(): Promise<ConfirmChannel> {
    if (this.confirmChannel && !this.isClosing) {
      return this.confirmChannel;
    }

    if (this.confirmChannelPromise) {
      return this.confirmChannelPromise;
    }

    this.confirmChannelPromise = (async () => {
      const conn = await this.getConnection();
      const ch = await conn.createConfirmChannel();

      if (this.isClosing) {
        await ch.close().catch(() => {});
        throw new Error('RabbitMQ closing while creating confirm channel');
      }

      await this.assertTopology(ch);

      ch.on('error', (err: Error) => {
        logger.error('[RabbitMQ] Confirm channel error', {
          message: err.message,
          code: (err as { code?: unknown }).code,
        });
        if (this.confirmChannel === ch) {
          this.confirmChannel = null;
        }
      });

      ch.on('close', () => {
        logger.warn('[RabbitMQ] Confirm channel closed');
        if (this.confirmChannel === ch) {
          this.confirmChannel = null;
        }
      });

      this.confirmChannel = ch;
      logger.info(`[RabbitMQ] Confirm channel ready (queue: ${config.rabbitmq.queue})`);
      return ch;
    })().finally(() => {
      this.confirmChannelPromise = null;
    });
    return this.confirmChannelPromise;
  }

  async closeConfirmChannel(): Promise<void> {
    const ch = this.confirmChannel;
    this.confirmChannel = null;
    if (!ch) return;

    try {
      await ch.close();
    } catch (error) {
      logger.error('[RabbitMQ] Error closing confirm channel', { error });
    }
  }

  private resetState(): void {
    this.connection = null;
    this.channel = null;
    this.confirmChannel = null;
  }

  private scheduleReconnect(): void {
    if (this.isClosing || this.reconnectTimer) {
      return;
    }

    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(this.reconnectDelayMs * 2, 30_000);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        await this.getConnection();
      } catch {
        // Error already logged and next backoff scheduled in connect()
      }
    }, delay);
  }

  getChannel(): Channel | null {
    return this.channel;
  }

  getStatus(): RabbitMQStatus {
    if (this.isClosing) return 'closing';
    if (this.connectPromise) return 'connecting';
    if (!this.connection || (!this.channel && !this.confirmChannel)) return 'disconnected';
    return 'connected';
  }

  async close(): Promise<void> {
    this.isClosing = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    await this.closeConfirmChannel();

    if (this.channel) {
      try {
        await this.channel.close();
      } catch (error) {
        logger.error('[RabbitMQ] Error closing channel', { error });
      }
      this.channel = null;
    }

    if (this.connection) {
      try {
        await this.connection.close();
      } catch (error) {
        logger.error('[RabbitMQ] Error closing connection', { error });
      }
      this.connection = null;
    }
    logger.info('[RabbitMQ] Connection closed');
  }
}

export default new RabbitMQConnection();
