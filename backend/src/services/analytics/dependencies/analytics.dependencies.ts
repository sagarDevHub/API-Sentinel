import clientContainer from '../../client/dependencies/client.dependencies.js';
import processorContainer from '../../processor/dependencies/processor.dependencies.js';
import authContainer from '../../auth/dependencies/auth.dependecies.js';
import logger from '../../../shared/config/logger.js';

import { AnalyticsService } from '../service/analytics.service.js';
import { AnalyticsController } from '../controller/analytics.controller.js';

class AnalyticsContainer {
  static init() {
    const repositories = {
      clientRepository: clientContainer.repositories.clientRepository,
      metricsRepository: processorContainer.repositories.metricsRepository,
    };

    const analyticsService = new AnalyticsService(repositories.metricsRepository, logger);

    const services = {
      analyticsService,
      authService: authContainer.services.authService,
    };

    const analyticsController = new AnalyticsController({
      analyticsService: services.analyticsService,
      authService: services.authService,
      clientRepository: repositories.clientRepository,
      logger,
    });

    return {
      repositories,
      services,
      controllers: {
        analyticsController,
      },
    };
  }
}

const analyticsContainer = AnalyticsContainer.init();
export { AnalyticsContainer };
export default analyticsContainer;
