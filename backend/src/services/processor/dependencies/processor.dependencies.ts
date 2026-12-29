import ApiHit from '../../../shared/models/ApiHits.js';
import postgres from '../../../shared/config/postgres.js';
import logger from '../../../shared/config/logger.js';
import { ApiHitRepository } from '../repository/api-hit.repository.js';
import { MetricsRepository } from '../repository/metrics.repository.js';
import { RetryStrategy } from '../../../shared/resilience/retry-strategy.js';
import config from '../../../shared/config/index.js';
import { ProcessorService } from '../service/processor.service.js';

export class ProcessorContainer {
  static init() {
    const apiHitRepository = new ApiHitRepository({ model: ApiHit, logger });
    const metricsRepository = new MetricsRepository({ postgres, logger });

    const dbRetryStrategy = new RetryStrategy({
      maxRetries: config.consumer.dbRetryAttempts,
      baseDelayMs: config.consumer.dbRetryDelayMs,
      maxDelayMs: 3_000,
      jitterFactor: 0.3,
    });

    const processorService = new ProcessorService({
      apiHitRepository,
      metricsRepository,
      dbRetryStrategy,
      logger,
    });

    return {
      repositories: {
        apiHitRepository,
        metricsRepository,
      },
      services: {
        processorService,
      },
    };
  }
}

const processorContainer = ProcessorContainer.init();
export default processorContainer;
