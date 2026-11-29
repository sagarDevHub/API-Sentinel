import { EventEmitter } from 'events';
import amqp, { type Channel, type ChannelModel } from 'amqplib';
import config from './index.js';
import logger from './logger.js';

export type RabbitMQStatus = 'closing' | 'connecting' | 'disconnected' | 'connected';

class RabbitMQConnection extends EventEmitter {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private isConnecting = false;
  private isClosing = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectDelayMs = 1000;

  constructor() {
    super();
  }

  async connect(): Promise<Channel> {
    if (this.channel && !this.isClosing) {
      return this.channel;
    }

    if (this.isConnecting) {
      return new Promise<Channel>((resolve, reject) => {
        const onReady = (ch: Channel): void => {
          cleanup();
          resolve(ch);
        };
        const onFail = (err: unknown): void => {
          cleanup();
          reject(err);
        };
        const cleanup = (): void => {
          this.off('ready', onReady);
          this.off('error', onFail);
        };
        this.once('ready', onReady);
        this.once('error', onFail);
      });
    }

    this.isConnecting = true;
    this.isClosing = false;

    try {
      logger.info(`Connecting to RabbitMQ (queue: ${config.rabbitmq.queue})`);
      const conn: ChannelModel = await amqp.connect(config.rabbitmq.url);
      const ch: Channel = await conn.createChannel();

      const dlqName = `${config.rabbitmq.queue}.dlq`;
      await ch.assertQueue(dlqName, { durable: true });
      await ch.assertQueue(config.rabbitmq.queue, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': '',
          'x-dead-letter-routing-key': dlqName,
        },
      });

      conn.on('error', (err: Error) => {
        logger.error('RabbitMQ connection error:', err);
        this._resetState();
        this._scheduleReconnect();
      });

      conn.on('close', () => {
        logger.warn('RabbitMQ connection closed');
        this._resetState();
        if (!this.isClosing) {
          this._scheduleReconnect();
        }
      });

      ch.on('error', (err: Error) => {
        logger.error('RabbitMQ channel error:', err);
        this.channel = null;
      });

      ch.on('close', () => {
        logger.warn('RabbitMQ channel closed');
        this.channel = null;
      });

      this.connection = conn;
      this.channel = ch;
      this.reconnectDelayMs = 1000;
      this.isConnecting = false;

      logger.info(`RabbitMQ connected, Queue: ${config.rabbitmq.queue}`);
      this.emit('ready', this.channel);
      return this.channel;
    } catch (error) {
      this.isConnecting = false;
      logger.error('Failed to connect to RabbitMQ:', error);
      this.emit('error', error);
      if (!this.isClosing) {
        this._scheduleReconnect();
      }
      throw error;
    }
  }

  private _resetState(): void {
    this.connection = null;
    this.channel = null;
    this.isConnecting = false;
  }

  private _scheduleReconnect(): void {
    if (this.isClosing || this.reconnectTimer) {
      return;
    }

    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(this.reconnectDelayMs * 2, 30000);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        await this.connect();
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
    if (this.isConnecting) return 'connecting';
    if (!this.connection || !this.channel) return 'disconnected';
    return 'connected';
  }

  async close(): Promise<void> {
    this.isClosing = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      if (this.channel) {
        await this.channel.close();
      }
      if (this.connection) {
        await this.connection.close();
      }
      logger.info('RabbitMQ connection closed');
    } catch (error) {
      logger.error('Error closing RabbitMQ connection:', error);
    } finally {
      this._resetState();
    }
  }
}

export default new RabbitMQConnection();
