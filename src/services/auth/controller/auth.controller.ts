import type { NextFunction, Request, Response } from 'express';
import config from '../../../shared/config/index.js';
import { APPLICATION_ROLES } from '../../../shared/constants/roles.js';
import AppError from '../../../shared/utils/AppError.js';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';
import type AuthService from '../service/auth.service.js';
import type {
  AcceptInviteInput,
  CreateInviteInput,
  LoginInput,
  OnboardSuperAdminInput,
  RegistrationInput,
} from '../validation/auth.schema.js';

export class AuthController {
  private readonly authService: AuthService;

  constructor(authService: AuthService) {
    if (!authService) {
      throw new Error('authService is required');
    }

    this.authService = authService;
  }

  private setAuthCookie(res: Response, token: string): void {
    res.cookie('authToken', token, {
      httpOnly: config.cookie.httpOnly,
      secure: config.cookie.secure,
      sameSite: config.cookie.sameSite,
      maxAge: config.cookie.expiresIn,
    });
  }

  async onboardSuperAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { username, email, password } = req.body as OnboardSuperAdminInput;
      const { token, user } = await this.authService.onboardSuperAdmin({
        username,
        email,
        password,
        role: APPLICATION_ROLES.SUPER_ADMIN,
      });

      this.setAuthCookie(res, token);
      res
        .status(201)
        .json(ResponseFormatter.success({ user, token }, 'Super admin created successfully'));
    } catch (error) {
      next(error);
    }
  }

  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { username, email, password, role, clientId } = req.body as RegistrationInput;
      const { user, token } = await this.authService.register({
        username,
        email,
        password,
        role: role ?? APPLICATION_ROLES.CLIENT_VIEWER,
        clientId: clientId ?? null,
      });

      this.setAuthCookie(res, token);
      res.status(201).json(ResponseFormatter.success({ user, token }, 'User created successfully'));
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { username, password } = req.body as LoginInput;
      const { user, token } = await this.authService.login(username, password);

      this.setAuthCookie(res, token);
      res
        .status(200)
        .json(ResponseFormatter.success({ user, token }, 'User logged in successfully'));
    } catch (error) {
      next(error);
    }
  }

  async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.userId) {
        throw new AppError('Unauthorized', 401);
      }
      const result = await this.authService.getProfile(req.user.userId);
      res.status(200).json(ResponseFormatter.success(result, 'Profile fetched successfully'));
    } catch (error) {
      next(error);
    }
  }

  async createInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError('Unauthorized', 401);
      }

      const input = req.body as CreateInviteInput;
      const result = await this.authService.createInvite(req.user, input);
      res.status(201).json(ResponseFormatter.success(result, 'Invite created successfully'));
    } catch (error) {
      next(error);
    }
  }

  async acceptInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as AcceptInviteInput;
      const { user, token } = await this.authService.acceptInvite(input);

      this.setAuthCookie(res, token);
      res
        .status(201)
        .json(ResponseFormatter.success({ user, token }, 'Account activated successfully'));
    } catch (error) {
      next(error);
    }
  }

  async listInvites(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError('Unauthorized', 401);
      }

      const invites = await this.authService.listInvites(req.user);
      res.status(200).json(ResponseFormatter.success(invites, 'Invites fetched successfully'));
    } catch (error) {
      next(error);
    }
  }

  async revokeInvite(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError('Unauthorized', 401);
      }

      const invite = await this.authService.revokeInvite(req.user, String(req.params.id));
      res.status(200).json(ResponseFormatter.success(invite, 'Invite revoked successfully'));
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let token: string | undefined = req.cookies?.authToken;
      if (!token && req.headers.authorization?.startsWith('Bearer ')) {
        token = req.headers.authorization.slice(7).trim();
      }

      await this.authService.logout(token);

      res.clearCookie('authToken', {
        httpOnly: config.cookie.httpOnly,
        secure: config.cookie.secure,
        sameSite: config.cookie.sameSite,
      });
      res.status(200).json(ResponseFormatter.success({}, 'Logout successful'));
    } catch (error) {
      next(error);
    }
  }
}

export default AuthController;
