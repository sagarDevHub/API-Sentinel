import AuthController from '../controller/auth.controller.js';
import PasswordController from '../controller/password.controller.js';
import InviteRepository from '../repository/invite.repository.js';
import { UserRepository } from '../repository/user.repository.js';
import AuthService from '../service/auth.service.js';
import { PasswordService } from '../service/password.service.js';

export interface AuthDependencies {
  repositories: {
    userRepository: UserRepository;
    inviteRepository: InviteRepository;
  };
  services: {
    authService: AuthService;
    passwordService: PasswordService;
  };
  controller: {
    authController: AuthController;
    passwordController: PasswordController;
  };
}

class Container {
  static init(): AuthDependencies {
    const userRepository = new UserRepository();
    const inviteRepository = new InviteRepository();
    const authService = new AuthService(userRepository, inviteRepository);
    const authController = new AuthController(authService);
    const passwordService = new PasswordService();
    const passwordController = new PasswordController(passwordService, authService);

    return {
      repositories: { userRepository, inviteRepository },
      services: { authService, passwordService },
      controller: { authController, passwordController },
    };
  }
}

const initialized = Container.init();
export { Container };
export default initialized;
