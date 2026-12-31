import { Document, isValidObjectId, Types } from 'mongoose';
import User, { type IUser, type UserDocument } from '../../../shared/models/User.js';
import BaseRepository from './base.repository.js';
import logger from '../../../shared/config/logger.js';

export class UserRepository extends BaseRepository<IUser> {
  constructor() {
    super(User);
  }

  async create(userData: Partial<IUser>): Promise<UserDocument> {
    try {
      const data: Partial<IUser> = { ...userData };
      if (data.role === 'super_admin' && !data.permissions) {
        data.permissions = {
          canCreateApiKeys: true,
          canManageUsers: true,
          canExportData: true,
          canViewAnalytics: true,
        };
      }

      const user = new this.model(data);
      await user.save();
      logger.info('User created: ', { username: user.username });
      return user;
    } catch (error) {
      logger.error('Error creating user: ', error);
      throw error;
    }
  }

  async findById(id: string): Promise<UserDocument | null> {
    try {
      if (!isValidObjectId(id)) return null;

      return await this.model.findById(id);
    } catch (error) {
      logger.error('Error finding user by id:', error);
      throw error;
    }
  }

  async findByUsername(username: string, includePassword = false): Promise<UserDocument | null> {
    try {
      const query = this.model.findOne({ username: username.trim() });
      if (includePassword) {
        query.select('+password');
      }
      return await query;
    } catch (error) {
      logger.error('Error finding user by username:', error);
      throw error;
    }
  }

  async findByEmail(email: string, includePassword = false): Promise<UserDocument | null> {
    try {
      const query = this.model.findOne({ email: email.toLowerCase().trim() });
      if (includePassword) {
        query.select('+password');
      }
      return await query;
    } catch (error) {
      logger.error('Error finding user by email:', error);
      throw error;
    }
  }

  async findAll(): Promise<UserDocument[]> {
    try {
      return await this.model.find().sort({ createdAt: -1 });
    } catch (error) {
      logger.error('Error fetching all users:', error);
      throw error;
    }
  }
}
