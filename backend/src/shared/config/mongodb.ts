import mongoose, { type Connection } from 'mongoose';
import config from './index.js';
import logger from './logger.js';

export type MongoConnectionStatus =
  | 'disconnected'
  | 'connected'
  | 'connecting'
  | 'disconnecting'
  | 'unknown';

class MongoConnection {
  private connection: Connection | null = null;
  private listenersAttached = false;

  private _attachListeners(): void {
    if (this.listenersAttached) {
      return;
    }

    mongoose.connection.on('connected', () => {
      logger.info(`MongoDB connected (db: ${config.mongo.dbName})`);
    });

    mongoose.connection.on('error', err => {
      logger.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });

    this.listenersAttached = true;
  }

  /**
   * Connect to MongoDB
   * @returns {Promise<mongoose.Connection>}
   */
  async connect(): Promise<Connection> {
    try {
      if (this.connection && mongoose.connection.readyState === 1) {
        logger.debug('MongoDB already connected');
        return this.connection;
      }

      this._attachListeners();

      await mongoose.connect(config.mongo.uri, {
        dbName: config.mongo.dbName,
      });

      this.connection = mongoose.connection;
      return this.connection;
    } catch (error) {
      logger.error('Failed to connect to MongoDB:', error);
      throw error;
    }
  }

  /**
   * Disconnect from MongoDB
   */
  async disconnect(): Promise<void> {
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      this.connection = null;
      logger.info('MongoDB disconnected');
    } catch (error) {
      logger.error('Failed to disconnect from MongoDB:', error);
      throw error;
    }
  }

  /**
   * Get the active Mongoose connection
   * @returns {mongoose.Connection | null}
   */
  getConnection(): Connection | null {
    return this.connection;
  }

  getStatus(): MongoConnectionStatus {
    const states: Record<number, MongoConnectionStatus> = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting',
    };
    return states[mongoose.connection.readyState] ?? 'unknown';
  }
}

export default new MongoConnection();
