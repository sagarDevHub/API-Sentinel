import type { Model } from 'mongoose';
import logger from '../../../shared/config/logger.js';
import Client, { type ClientDocument, type IClient } from '../../../shared/models/Client.js';
import {
  BaseClientRepository,
  type ClientFilter,
  type ClientQueryOptions,
  type CreateClientData,
  type UpdateClientData,
} from './base-client.repository.js';

export class MongoClientRepository extends BaseClientRepository {
  private readonly model: Model<IClient>;

  constructor(model: Model<IClient> = Client) {
    super();
    this.model = model;
  }

  async create(clientData: CreateClientData): Promise<ClientDocument> {
    try {
      const client = new this.model(clientData);
      await client.save();

      logger.info('Client created in MongoDB', {
        clientId: client._id.toString(),
        slug: client.slug,
      });

      return client;
    } catch (error) {
      logger.error('Error creating client in database:', error);
      throw error;
    }
  }

  async findById(clientId: string): Promise<ClientDocument | null> {
    try {
      return await this.model.findById(clientId);
    } catch (error) {
      logger.error('Error finding client by ID:', error);
      throw error;
    }
  }
  async findBySlug(slug: string): Promise<ClientDocument | null> {
    try {
      return await this.model.findOne({ slug: slug.toLowerCase().trim() });
    } catch (error) {
      logger.error('Error finding client by slug:', error);
      throw error;
    }
  }

  async find(
    filters: ClientFilter = {},
    options: ClientQueryOptions = {}
  ): Promise<ClientDocument[]> {
    try {
      const { limit = 50, skip = 0, sort = { createdAt: -1 } } = options;

      return await this.model.find(filters).sort(sort).skip(skip).limit(limit);
    } catch (error) {
      logger.error('Error finding clients:', error);
      throw error;
    }
  }

  async count(filters: ClientFilter = {}): Promise<number> {
    try {
      return await this.model.countDocuments(filters);
    } catch (error) {
      logger.error('Error counting clients:', error);
      throw error;
    }
  }

  async updateById(clientId: string, updateData: UpdateClientData): Promise<ClientDocument | null> {
    try {
      return await this.model.findByIdAndUpdate(
        clientId,
        { $set: updateData },
        { new: true, runValidators: true }
      );
    } catch (error) {
      logger.error('Error updating client by ID:', error);
      throw error;
    }
  }
}
