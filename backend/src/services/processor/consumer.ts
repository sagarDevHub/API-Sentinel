import logger from '../../shared/config/logger.js';
import { formatErrorMessage, RetryStrategy } from '../../shared/resilience/retry-strategy.js';
import { createProcessorConsumer } from './create-consumer.js';

const consumer = createProcessorConsumer();

let shuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info(`[Processor] Received ${signal}, shutting down gracefully...`);
  await consumer.stop();
  process.exit(0);
}

async function startConsumerWithRetry(): Promise<void> {
  const startupRetry = new RetryStrategy({
    maxRetries: 5,
    baseDelayMs: 5_000,
    maxDelayMs: 30_000,
    jitterFactor: 0.2,
  });

  for (let attempt = 0; ; attempt++) {
    try {
      logger.info(`[Processor] Starting consumer (attempt ${attempt + 1})`);
      await consumer.start();
      logger.info('[Processor] Consumer started successfully');
      return;
    } catch (error) {
      logger.error(`[Processor] Consumer start attempt ${attempt + 1} failed`, {
        error: formatErrorMessage(error),
      });

      if (!startupRetry.shouldRetry(attempt)) {
        logger.error('[Processor] Max startup retries reached, exiting...');
        process.exit(1);
      }

      await startupRetry.wait(attempt);
    }
  }
}

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

process.on('uncaughtException', error => {
  logger.error('[Processor] Uncaught exception', {
    error: formatErrorMessage(error),
    stack: error.stack,
  });
  process.exit(1);
});

process.on('unhandledRejection', reason => {
  logger.error('[Processor] Unhandled promise rejection', {
    reason: formatErrorMessage(reason),
  });
  process.exit(1);
});

void startConsumerWithRetry();

export default consumer;
