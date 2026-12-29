import type { Server } from 'http';
import app from './app.js';
import config from './shared/config/index.js';
import logger from './shared/config/logger.js';
import mongodb from './shared/config/mongodb.js';
import postgres from './shared/config/postgres.js';
import rabbitmq from './shared/config/rabbitmq.js';
import { connectRedis, disconnectRedis } from './shared/config/redis.js';
import eventProducer from './shared/events/producer/event-producer.js';
import { EventConsumer } from './services/processor/consumer/event-consumer.js';
import { createProcessorConsumer } from './services/processor/create-consumer.js';

async function initializeConnections(): Promise<void> {
  try {
    logger.info('Initializing all connections...');

    await mongodb.connect();
    await postgres.testConnection();
    await rabbitmq.getConfirmChannel();
    await connectRedis();

    logger.info('All connections established successfully');
  } catch (error) {
    logger.error('Failed to initialize connections', error);
    throw error;
  }
}

async function closeStep(name: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (error) {
    logger.error(`Error closing ${name}:`, error);
  }
}

const startServer = async (): Promise<void> => {
  try {
    await initializeConnections();

    let embeddedConsumer: EventConsumer | null = null;
    if (config.consumer.embedInApi) {
      logger.info('EMBED_CONSUMER=true — starting embedded processor consumer...');
      embeddedConsumer = createProcessorConsumer();
      await embeddedConsumer.start();
    }

    const server: Server = app.listen(config.port, () => {
      logger.info(`Server started on port: (${config.port})`);
      logger.info(`Environment: ${config.node_env}`);
      logger.info(`API available at: http://localhost:${config.port}`);
    });

    let isShuttingDown = false;

    const gracefulShutdown = async (signal: string): Promise<void> => {
      if (isShuttingDown) {
        return;
      }
      isShuttingDown = true;

      const exitCode = signal === 'SIGTERM' || signal === 'SIGINT' ? 0 : 1;
      logger.info(`${signal} received, shutting down gracefully...`);

      const forceExitTimer = setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10_000);
      forceExitTimer.unref();

      server.close(async closeErr => {
        if (closeErr) {
          logger.error('Error closing HTTP server:', closeErr);
        } else {
          logger.info('HTTP server closed');
        }

        // Stop accepting new publishes before tearing down RabbitMQ
        await closeStep('eventProducer', () => eventProducer.shutdown());
        if (embeddedConsumer) {
          await closeStep('embeddedConsumer', () => embeddedConsumer.stop());
        }
        await closeStep('rabbitmq', () => rabbitmq.close());
        await closeStep('redis', () => disconnectRedis());
        await closeStep('postgres', () => postgres.close());
        await closeStep('mongodb', () => mongodb.disconnect());

        clearTimeout(forceExitTimer);
        logger.info('All connections closed, exiting process');
        process.exit(exitCode);
      });

      // Immediately close idle keep-alive sockets so shutdown doesn't stall
      server.closeIdleConnections();
    };

    process.on('SIGTERM', () => {
      void gracefulShutdown('SIGTERM');
    });
    process.on('SIGINT', () => {
      void gracefulShutdown('SIGINT');
    });

    process.on('uncaughtException', (error: Error) => {
      logger.error('Uncaught Exception:', error);
      void gracefulShutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason: unknown, promise: Promise<unknown>) => {
      logger.error('Unhandled Rejection:', { promise, reason });
      void gracefulShutdown('unhandledRejection');
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

void startServer();
