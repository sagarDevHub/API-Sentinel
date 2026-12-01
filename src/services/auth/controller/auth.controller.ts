import config from '../../../shared/config/index.js';
import AuthService from '../service/auth.service.js';
import type { NextFunction, Request, Response } from 'express';
import {
  LoginInput,
  OnboardSuperAdminInput,
  RegistrationInput,
} from '../validation/auth.schema.js';
import { APPLICATION_ROLES } from '../../../shared/constants/roles.js';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';
import AppError from '../../../shared/utils/AppError.js';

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
      sameSite: 'lax',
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
      res.status(201).json(ResponseFormatter.success(user, 'Super admin created successfully'));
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
      res.status(201).json(ResponseFormatter.success(user, 'User created successfully'));
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { username, password } = req.body as LoginInput;
      const { user, token } = await this.authService.login(username, password);

      this.setAuthCookie(res, token);
      res.status(200).json(ResponseFormatter.success(user, 'User logged in successfully'));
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

  async logout(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.clearCookie('authToken');
      res.status(200).json(ResponseFormatter.success({}, 'Logout successful'));
    } catch (error) {
      next(error);
    }
  }
}

export default AuthController;
