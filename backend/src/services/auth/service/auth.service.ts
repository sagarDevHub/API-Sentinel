import jwt, { type SignOptions } from 'jsonwebtoken';
import { IUser, UserDocument, UserRole } from '../../../shared/models/User.js';
import type { UserRepository } from '../repository/user.repository.js';
import config from '../../../shared/config/index.js';
import bcrypt from 'bcryptjs';
import AppError from '../../../shared/utils/AppError.js';
import logger from '../../../shared/config/logger.js';
import { Types } from 'mongoose';
import InviteRepository from '../repository/invite.repository.js';
import crypto from 'crypto';
import { AuthenticatedUser } from '../../../types/express.js';
import { AcceptInviteInput, CreateInviteInput } from '../validation/auth.schema.js';
import { InviteDocument } from '../../../shared/models/Invite.js';
import redis from '../../../shared/config/redis.js';

export type SafeUser = Omit<IUser, 'password'> & { _id?: unknown };

export interface AuthResult {
  user: SafeUser;
  token: string;
}

export interface RegisterUserInput {
  username: string;
  email: string;
  password: string;
  role: UserRole;
  clientId?: string | null;
}

export class AuthService {
  private readonly userRepository: UserRepository;
  private readonly inviteRepository: InviteRepository;

  constructor(userRepository: UserRepository, inviteRepository: InviteRepository) {
    if (!userRepository || !inviteRepository) {
      throw new Error('UserRepository and InviteRepository are required');
    }
    this.userRepository = userRepository;
    this.inviteRepository = inviteRepository;
  }

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private toCreateUserData(input: RegisterUserInput): Partial<IUser> {
    const { clientId, ...rest } = input;
    if (!clientId) {
      return rest;
    }

    if (!Types.ObjectId.isValid(clientId)) {
      throw new AppError('Invalid clientId', 400);
    }

    return {
      ...rest,
      clientId: new Types.ObjectId(clientId),
    };
  }

  private resolveClientScope(requester: AuthenticatedUser): Types.ObjectId | undefined {
    if (requester.role === 'super_admin') return undefined;

    if (!requester.clientId || !Types.ObjectId.isValid(requester.clientId)) {
      throw new AppError('Requester is not associated with a valid client', 400);
    }
    return new Types.ObjectId(requester.clientId);
  }

  generateToken(user: UserDocument): string {
    const payload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
      clientId: user.clientId ? user.clientId.toString() : null,
      tokenVersion: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
    };

    const signOptions: SignOptions = {
      expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'],
    };
    return jwt.sign(payload, config.jwt.secret, signOptions);
  }

  formatUserForResponse(user: UserDocument): SafeUser {
    const userObj = user.toObject() as Record<string, unknown>;
    delete userObj.password;
    return userObj as SafeUser;
  }

  async comparePassword(enteredPassword: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(enteredPassword, hashedPassword);
  }

  async onboardSuperAdmin(superAdminData: RegisterUserInput): Promise<AuthResult> {
    try {
      const existingUsers = await this.userRepository.findAll();

      if (existingUsers.length > 0) {
        throw new AppError('Super admin onboarding is disabled', 403);
      }

      const user = await this.userRepository.create(this.toCreateUserData(superAdminData));
      const token = this.generateToken(user);

      logger.info('Admin onboarded sucessfully', { username: user.username });

      return {
        user: this.formatUserForResponse(user),
        token,
      };
    } catch (error) {
      logger.error('Error in onboarding super admin:', error);
      throw error;
    }
  }

  async register(userData: RegisterUserInput): Promise<AuthResult> {
    try {
      const existingUser = await this.userRepository.findByUsername(userData.username);
      if (existingUser) {
        throw new AppError('Username already exists', 409);
      }

      const existingEmail = await this.userRepository.findByEmail(userData.email);
      if (existingEmail) {
        throw new AppError('Email already exists', 409);
      }

      const user = await this.userRepository.create(this.toCreateUserData(userData));
      const token = this.generateToken(user);

      logger.info('User registered successfully', { username: user.username });

      return {
        user: this.formatUserForResponse(user),
        token,
      };
    } catch (error) {
      logger.error('Error in register service:', error);
      throw error;
    }
  }

  async login(username: string, password: string): Promise<AuthResult> {
    try {
      const user = await this.userRepository.findByUsername(username, true);

      if (!user || !user.password) {
        throw new AppError('Invalid credentials', 401);
      }

      if (!user.isActive) {
        throw new AppError('Account is deactivated', 403);
      }

      const isPasswordValid = await this.comparePassword(password, user.password);
      if (!isPasswordValid) {
        throw new AppError('Invalid credentials', 401);
      }

      const token = this.generateToken(user);
      logger.info('User logged in successfully', { username: user.username });

      return {
        user: this.formatUserForResponse(user),
        token,
      };
    } catch (error) {
      logger.error('Error in login service:', error);
      throw error;
    }
  }

  async getProfile(userId: string): Promise<SafeUser> {
    try {
      const user = await this.userRepository.findById(userId);
      if (!user) {
        throw new AppError('User not found', 404);
      }
      return this.formatUserForResponse(user);
    } catch (error) {
      logger.error('Error getting user profile:', error);
      throw error;
    }
  }

  async createInvite(
    inviter: AuthenticatedUser,
    input: CreateInviteInput
  ): Promise<{ invite: InviteDocument; inviteToken: string }> {
    try {
      let targetClientId: Types.ObjectId | undefined;
      if (inviter.role === 'client_admin') {
        if (input.role === 'super_admin') {
          throw new AppError('Client admins cannot invite super admins', 403);
        }
        targetClientId = this.resolveClientScope(inviter);
      } else if (input.role !== 'super_admin') {
        if (!input.clientId || !Types.ObjectId.isValid(input.clientId)) {
          throw new AppError('Valid clientId is required for client roles', 400);
        }
        targetClientId = new Types.ObjectId(input.clientId);
      }

      const existingUser = await this.userRepository.findByEmail(input.email);
      if (existingUser) {
        throw new AppError('A user with this email already exists', 409);
      }

      const pendingInvite = await this.inviteRepository.findActivePendingByEmail(input.email);
      if (pendingInvite) {
        throw new AppError('An active invite already exists for this email', 409);
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const invite = await this.inviteRepository.create({
        email: input.email,
        role: input.role,
        ...(targetClientId ? { clientId: targetClientId } : {}),
        tokenHash,
        invitedBy: new Types.ObjectId(inviter.userId),
        expiresAt,
      });
      logger.info('Invite created', { email: invite.email, role: invite.role, by: inviter.userId });

      return { invite, inviteToken: rawToken };
    } catch (error) {
      logger.error('Error in creating an invite:', error);
      throw error;
    }
  }

  async acceptInvite(input: AcceptInviteInput): Promise<AuthResult> {
    const tokenHash = this.hashToken(input.token);
    const invite = await this.inviteRepository.claimByTokenHash(tokenHash);
    if (!invite) {
      throw new AppError('Invite token is invalid, expired, or already used', 400);
    }
    try {
      const existingUsername = await this.userRepository.findByUsername(input.username);
      if (existingUsername) {
        throw new AppError('Username already exists', 409);
      }

      const existingEmail = await this.userRepository.findByEmail(invite.email);
      if (existingEmail) {
        throw new AppError('Email already exists', 409);
      }

      const user = await this.userRepository.create({
        username: input.username,
        email: invite.email,
        password: input.password,
        role: invite.role,
        ...(invite.clientId ? { clientId: invite.clientId } : {}),
      });

      const token = this.generateToken(user);
      logger.info('Invite accepted and user created', { username: user.username, role: user.role });

      return {
        user: this.formatUserForResponse(user),
        token,
      };
    } catch (error) {
      await this.inviteRepository.revertClaim(invite._id);
      throw error;
    }
  }

  async listInvites(requester: AuthenticatedUser): Promise<InviteDocument[]> {
    const clientScope = this.resolveClientScope(requester);
    return this.inviteRepository.findAll(clientScope);
  }

  async revokeInvite(requester: AuthenticatedUser, inviteId: string): Promise<InviteDocument> {
    const clientScope = this.resolveClientScope(requester);
    const revoked = await this.inviteRepository.revokeById(inviteId, clientScope);

    if (!revoked) {
      throw new AppError('Pending invite not found', 404);
    }

    return revoked;
  }

  async logout(token?: string): Promise<void> {
    if (!token) return;

    const decoded = jwt.decode(token) as { exp?: number } | null;
    if (!decoded?.exp) return;

    const remainingSeconds = decoded.exp - Math.floor(Date.now() / 1000);
    if (remainingSeconds > 0) {
      const tokenHash = this.hashToken(token);
      try {
        await redis.set(`bl:jwt:${tokenHash}`, '1', 'EX', remainingSeconds);
      } catch (redisError) {
        logger.warn('Failed to blacklist token in Redis:', redisError);
      }
    }
  }
}

export default AuthService;
