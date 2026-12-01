import AuthController from '../controller/auth.controller.js';
import { UserRepository } from '../repository/user.repository.js';
import AuthService from '../service/auth.service.js';

export interface AuthDependencies {
  repositories: {
    userRepository: UserRepository;
  };
  services: {
    authService: AuthService;
  };
  controller: {
    authController: AuthController;
  };
}

class Container {
  static init(): AuthDependencies {
    const userRepository = new UserRepository();
    const authService = new AuthService(userRepository);
    const authController = new AuthController(authService);

    return {
      repositories: { userRepository },
      services: { authService },
      controller: { authController },
    };
  }
}

const initialized = Container.init();
export { Container };
export default initialized;
