import AuthController from '../controller/auth.controller.js';
import InviteRepository from '../repository/invite.repository.js';
import { UserRepository } from '../repository/user.repository.js';
import AuthService from '../service/auth.service.js';

export interface AuthDependencies {
  repositories: {
    userRepository: UserRepository;
    inviteRepository: InviteRepository;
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
    const inviteRepository = new InviteRepository();
    const authService = new AuthService(userRepository, inviteRepository);
    const authController = new AuthController(authService);

    return {
      repositories: { userRepository, inviteRepository },
      services: { authService },
      controller: { authController },
    };
  }
}

const initialized = Container.init();
export { Container };
export default initialized;
