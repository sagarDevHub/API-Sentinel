import { UserRepository } from '../../auth/repository/user.repository.js';
import { ClientController } from '../controller/client.controller.js';
import { MongoApiKeyRepository } from '../repository/api-key.repository.js';
import type { BaseApiKeyRepository } from '../repository/base-api-key.repository.js';
import type { BaseClientRepository } from '../repository/base-client.repository.js';
import { MongoClientRepository } from '../repository/client.repository.js';
import { ClientService, type ClientUserRepository } from '../service/client.service.js';

export interface ClientRepositories {
  clientRepository: BaseClientRepository;
  apiKeyRepository: BaseApiKeyRepository;
  userRepository: ClientUserRepository;
}

export interface ClientServices {
  clientService: ClientService;
}

export interface ClientControllers {
  clientController: ClientController;
}

export interface ClientContainerInstance {
  repositories: ClientRepositories;
  services: ClientServices;
  controllers: ClientControllers;
}

export class ClientContainer {
  static init(): ClientContainerInstance {
    // 1. Initialize data-access repositories
    const repositories: ClientRepositories = {
      clientRepository: new MongoClientRepository(),
      apiKeyRepository: new MongoApiKeyRepository(),
      userRepository: new UserRepository(),
    };

    // 2. Inject repositories into the business-logic service
    const services: ClientServices = {
      clientService: new ClientService({
        clientRepository: repositories.clientRepository,
        apiKeyRepository: repositories.apiKeyRepository,
        userRepository: repositories.userRepository,
      }),
    };

    // 3. Inject service into the HTTP controller
    const controllers: ClientControllers = {
      clientController: new ClientController(services.clientService),
    };

    return { repositories, services, controllers };
  }
}

const clientContainer = ClientContainer.init();

export default clientContainer;
