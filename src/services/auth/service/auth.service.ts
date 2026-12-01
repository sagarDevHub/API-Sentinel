import jwt, { type SignOptions } from 'jsonwebtoken';
import { IUser, UserDocument, UserRole } from '../../../shared/models/User.js';
import type { UserRepository } from '../repository/user.repository.js';
import config from '../../../shared/config/index.js';
import bcrypt from 'bcryptjs';
import AppError from '../../../shared/utils/AppError.js';
import logger from '../../../shared/config/logger.js';
import { Types } from 'mongoose';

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

  constructor(userRepository: UserRepository) {
    if (!userRepository) {
      throw new Error('UserRepository is required');
    }
    this.userRepository = userRepository;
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

  generateToken(user: UserDocument): string {
    const payload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
      clientId: user.clientId ? user.clientId.toString() : null,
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
}

export default AuthService;
