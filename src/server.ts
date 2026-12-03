import type { Server } from 'http';
import app from './app.js';
import config from './shared/config/index.js';
import logger from './shared/config/logger.js';
import mongodb from './shared/config/mongodb.js';
import postgres from './shared/config/postgres.js';
import rabbitmq from './shared/config/rabbitmq.js';
import { connectRedis, disconnectRedis } from './shared/config/redis.js';

async function initializeConnections(): Promise<void> {
  try {
    logger.info('Initializing all connections...');

    await mongodb.connect();
    await postgres.testConnection();
    await rabbitmq.connect();
    await connectRedis();

    logger.info('All connections established successfully');
  } catch (error) {
    logger.error('Failed to initialize connections', error);
    throw error;
  }
}

const startServer = async (): Promise<void> => {
  try {
    await initializeConnections();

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

      logger.info(`${signal} received, shutting down gracefully...`);

      const forceExitTimer = setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
      forceExitTimer.unref();

      server.close(async () => {
        logger.info('HTTP server closed');

        try {
          await mongodb.disconnect();
          await postgres.close();
          await rabbitmq.close();
          await disconnectRedis();
          logger.info('All connections closed, exiting process');
          process.exit(0);
        } catch (error) {
          logger.error('Error during shutdown:', error);
          process.exit(1);
        }
      });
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
