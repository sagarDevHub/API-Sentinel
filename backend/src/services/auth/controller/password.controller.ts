import type { NextFunction, Request, Response } from 'express';
import config from '../../../shared/config/index.js';
import AppError from '../../../shared/utils/AppError.js';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';
import type { AuthenticatedUser } from '../../../types/express.js';
import type AuthService from '../service/auth.service.js';
import {
  resetTokenIdParamSchema,
  userIdParamSchema,
  type ChangePasswordInput,
  type ResetPasswordInput,
} from '../validation/auth.schema.js';
import { PasswordService } from '../service/password.service.js';

export class PasswordController {
  private readonly passwordService: PasswordService;
  private readonly authService: AuthService;

  constructor(passwordService: PasswordService, authService: AuthService) {
    if (!passwordService || !authService) {
      throw new Error('passwordService and authService are required');
    }

    this.passwordService = passwordService;
    this.authService = authService;
  }

  private getAuthenticatedUser(req: Request): AuthenticatedUser {
    if (!req.user?.userId) {
      throw new AppError('Authentication required', 401);
    }
    return req.user;
  }

  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const { currentPassword, newPassword } = req.body as ChangePasswordInput;

      await this.passwordService.changePassword(user.userId, currentPassword, newPassword);

      // Blacklist the active JWT in Redis (mirrors AuthController.logout)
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

      res
        .status(200)
        .json(
          ResponseFormatter.success(
            { signedOut: true },
            'Password changed successfully. Please sign in again.',
            200
          )
        );
    } catch (error) {
      next(error);
    }
  }

  async listManagedUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const users = await this.passwordService.listManagedUsers(user);

      res.status(200).json(ResponseFormatter.success(users, 'Users fetched successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async createResetLink(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = this.getAuthenticatedUser(req);
      const parsed = userIdParamSchema.safeParse(req.params);
      if (!parsed.success) {
        throw new AppError('Invalid user ID format', 400);
      }

      const result = await this.passwordService.createResetLink(actor, parsed.data.userId);

      res.status(201).json(ResponseFormatter.success(result, 'Password reset link generated', 201));
    } catch (error) {
      next(error);
    }
  }

  async listResetLinks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = this.getAuthenticatedUser(req);
      const items = await this.passwordService.listResetLinks(actor);

      res
        .status(200)
        .json(ResponseFormatter.success(items, 'Reset links fetched successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async revokeResetLink(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = this.getAuthenticatedUser(req);
      const parsed = resetTokenIdParamSchema.safeParse(req.params);
      if (!parsed.success) {
        throw new AppError('Invalid reset token ID format', 400);
      }

      const result = await this.passwordService.revokeResetLink(actor, parsed.data.id);

      res
        .status(200)
        .json(ResponseFormatter.success(result, 'Reset link revoked successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token, newPassword } = req.body as ResetPasswordInput;
      await this.passwordService.resetPasswordWithToken(token, newPassword);

      res
        .status(200)
        .json(
          ResponseFormatter.success(
            { reset: true },
            'Password reset successfully. Please sign in with your new password.',
            200
          )
        );
    } catch (error) {
      next(error);
    }
  }
}

export default PasswordController;
