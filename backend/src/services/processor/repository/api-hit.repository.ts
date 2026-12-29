import { Model, Types } from 'mongoose';
import { ApiHitDocument, IApiHit } from '../../../shared/models/ApiHits.js';
import { ApiHitFindOptions, IApiHitRepository, RepositoryLogger } from './base.repository.js';
import { ValidatedApiHitEvent } from '../validation/event.schema.js';
import { formatErrorMessage } from '../../../shared/resilience/retry-strategy.js';

export interface ApiHitRepositoryDependencies {
  model: Model<IApiHit>;
  logger: RepositoryLogger;
}

export class ApiHitRepository implements IApiHitRepository {
  private readonly model: Model<IApiHit>;
  private readonly logger: RepositoryLogger;

  constructor({ model, logger }: ApiHitRepositoryDependencies) {
    if (!model) {
      throw new Error('ApiHitRepository requires a Mongoose ApiHit model');
    }
    this.model = model;
    this.logger = logger;
  }

  async save(eventData: ValidatedApiHitEvent): Promise<ApiHitDocument | null> {
    try {
      const doc = await this.model.create({
        eventId: eventData.eventId,
        timestamp: new Date(eventData.timestamp),
        serviceName: eventData.serviceName,
        endpoint: eventData.endpoint,
        method: eventData.method,
        statusCode: eventData.statusCode,
        latencyMs: eventData.latencyMs,
        clientId: new Types.ObjectId(eventData.clientId),
        apiKeyId: new Types.ObjectId(eventData.apiKeyId),
        ip: eventData.ip,
        userAgent: eventData.userAgent,
      });

      this.logger.debug('[ApiHitRepository] Raw hit saved to MongoDB', {
        eventId: eventData.eventId,
      });

      return doc;
    } catch (error) {
      const mongoErr = error as { code?: number };
      if (mongoErr?.code === 11000) {
        this.logger.warn('[ApiHitRepository] Duplicate eventId in MongoDB, skipping insert', {
          eventId: eventData.eventId,
        });
        return null;
      }
      this.logger.error('[ApiHitRepository] Failed to save raw hit to MongoDB', {
        eventId: eventData.eventId,
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async find(
    filter: Record<string, unknown> = {},
    options: ApiHitFindOptions = {}
  ): Promise<IApiHit[]> {
    const { limit = 100, skip = 0, sort = { timestamp: -1 } } = options;
    try {
      return await this.model.find(filter).sort(sort).limit(limit).skip(skip).lean<IApiHit[]>();
    } catch (error) {
      this.logger.error('[ApiHitRepository] Error finding API hits', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async count(filter: Record<string, unknown> = {}): Promise<number> {
    try {
      return await this.model.countDocuments(filter);
    } catch (error) {
      this.logger.error('[ApiHitRepository] Error counting API hits', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async deleteOldHits(beforeDate: Date): Promise<number> {
    try {
      const result = await this.model.deleteMany({ timestamp: { $lt: beforeDate } });
      this.logger.info('[ApiHitRepository] Deleted old API hits', {
        count: result.deletedCount,
      });
      return result.deletedCount;
    } catch (error) {
      this.logger.error('[ApiHitRepository] Error deleting old API hits', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }
}
