import config from '../../shared/config/index.js';
import rabbitmq from '../../shared/config/rabbitmq.js';
import mongodb from '../../shared/config/mongodb.js';
import postgres from '../../shared/config/postgres.js';
import logger from '../../shared/config/logger.js';
import { CircuitBreaker } from '../../shared/resilience/circuit-breaker.js';
import { EventConsumer } from './consumer/event-consumer.js';
import processorContainer from './dependencies/processor.dependencies.js';

export function createProcessorConsumer(): EventConsumer {
  const circuitBreaker = new CircuitBreaker({
    name: 'processor-consumer',
    failureThreshold: 5,
    cooldownMs: 30_000,
    halfOpenMaxAttempts: 3,
    logger,
  });

  return new EventConsumer({
    processorService: processorContainer.services.processorService,
    rabbitmq,
    mongodb,
    postgres,
    config,
    logger,
    circuitBreaker,
  });
}
