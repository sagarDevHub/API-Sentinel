import type { Model } from 'mongoose';
import logger from '../../../shared/config/logger.js';
import ApiKey, { type ApiKeyDocument, type IApiKey } from '../../../shared/models/ApiKey.js';
import {
  type ApiKeyFilter,
  BaseApiKeyRepository,
  type CreateApiKeyData,
} from './base-api-key.repository.js';

export class MongoApiKeyRepository extends BaseApiKeyRepository {
  private readonly model: Model<IApiKey>;

  constructor(model: Model<IApiKey> = ApiKey) {
    super();
    this.model = model;
  }

  async create(apiKeyData: CreateApiKeyData): Promise<ApiKeyDocument> {
    try {
      const apiKey = new this.model(apiKeyData);
      await apiKey.save();

      logger.info('API key created in database', {
        keyId: apiKey.keyId,
        clientId: apiKey.clientId.toString(),
      });

      return apiKey;
    } catch (error) {
      logger.error('Error creating API key in database:', error);
      throw error;
    }
  }

  async findByKeyValue(keyValue: string, includeInactive = false): Promise<ApiKeyDocument | null> {
    try {
      const filter: ApiKeyFilter = { keyValue };

      if (!includeInactive) {
        filter.isActive = true;
        filter.expiresAt = { $gt: new Date() };
      }

      return await this.model.findOne(filter).populate('clientId');
    } catch (error) {
      logger.error('Error finding API key by value:', error);
      throw error;
    }
  }

  async findByKeyId(keyId: string, clientId?: string): Promise<ApiKeyDocument | null> {
    try {
      const filter: ApiKeyFilter = { keyId };
      if (clientId) {
        filter.clientId = clientId;
      }

      return await this.model.findOne(filter).populate('createdBy', 'username email');
    } catch (error) {
      logger.error('Error finding API key by keyId:', error);
      throw error;
    }
  }

  async findByClientId(clientId: string, filters: ApiKeyFilter = {}): Promise<ApiKeyDocument[]> {
    try {
      const query: ApiKeyFilter = { clientId, ...filters };

      return await this.model
        .find(query)
        .populate('createdBy', 'username email')
        .sort({ createdAt: -1 });
    } catch (error) {
      logger.error('Error finding API keys by client ID:', error);
      throw error;
    }
  }

  async countByClientId(clientId: string, filters: ApiKeyFilter = {}): Promise<number> {
    try {
      const query: ApiKeyFilter = { clientId, ...filters };
      return await this.model.countDocuments(query);
    } catch (error) {
      logger.error('Error counting API keys:', error);
      throw error;
    }
  }

  async revokeByKeyId(keyId: string, clientId?: string): Promise<ApiKeyDocument | null> {
    try {
      const filter: ApiKeyFilter = { keyId, isActive: true };
      if (clientId) {
        filter.clientId = clientId;
      }

      return await this.model.findOneAndUpdate(
        filter,
        { $set: { isActive: false } },
        { new: true }
      );
    } catch (error) {
      logger.error('Error revoking API key:', error);
      throw error;
    }
  }
}
