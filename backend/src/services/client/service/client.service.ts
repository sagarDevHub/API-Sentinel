import crypto from 'node:crypto';
import { Types } from 'mongoose';
import logger from '../../../shared/config/logger.js';
import redis from '../../../shared/config/redis.js';
import { APPLICATION_ROLES, isValidClientRole } from '../../../shared/constants/roles.js';
import type { ApiKeyDocument, ApiKeyEnvironment } from '../../../shared/models/ApiKey.js';
import type { ClientDocument, IClientSettings } from '../../../shared/models/Client.js';
import {
  getDefaultPermissionsForRole,
  type IUserPermissions,
  type UserRole,
} from '../../../shared/models/User.js';
import AppError from '../../../shared/utils/AppError.js';
import type {
  AuthenticatedUser,
  ValidatedApiKeyContext,
  ValidatedClientContext,
} from '../../../types/express.js';
import type { BaseApiKeyRepository } from '../repository/base-api-key.repository.js';
import type {
  BaseClientRepository,
  ClientQueryOptions,
  UpdateClientData,
} from '../repository/base-client.repository.js';

const MAX_ACTIVE_KEYS_PER_CLIENT = 10;
const API_KEY_CACHE_PREFIX = 'apikey:';

export interface ClientUserRepository {
  findByEmail(email: string): Promise<unknown | null>;
  findByUsername(username: string): Promise<unknown | null>;
  create(userData: {
    username: string;
    email: string;
    password: string;
    role: UserRole;
    clientId: Types.ObjectId;
    permissions?: IUserPermissions;
  }): Promise<unknown>;
}

export interface ClientServiceDependencies {
  clientRepository: BaseClientRepository;
  apiKeyRepository: BaseApiKeyRepository;
  userRepository: ClientUserRepository;
}

export interface CreateClientInput {
  name: string;
  email: string;
  description?: string;
  website?: string;
  settings?: Partial<IClientSettings>;
}

export interface CreateClientUserInput {
  username: string;
  email: string;
  password: string;
  role?: UserRole;
}

export interface CreateApiKeyInput {
  name: string;
  description?: string;
  environment?: ApiKeyEnvironment;
  permissions?: {
    canIngest?: boolean;
    canReadAnalytics?: boolean;
    allowedServices?: string[];
  };
  security?: {
    allowedIPs?: string[];
    allowedOrigins?: string[];
    rotationWarningDays?: number;
  };
  expiresAt?: Date;
  metadata?: {
    purpose?: string;
    tags?: string[];
  };
}

export type SanitizedApiKey = Omit<Record<string, unknown>, 'keyValue'>;

export interface CreatedApiKeyResult {
  apiKey: SanitizedApiKey;
  rawKey: string;
}

export class ClientService {
  private readonly clientRepository: BaseClientRepository;
  private readonly apiKeyRepository: BaseApiKeyRepository;
  private readonly userRepository: ClientUserRepository;

  constructor(dependencies: ClientServiceDependencies) {
    if (!dependencies?.clientRepository) {
      throw new Error('ClientRepository is required');
    }
    if (!dependencies?.apiKeyRepository) {
      throw new Error('ApiKeyRepository is required');
    }
    if (!dependencies?.userRepository) {
      throw new Error('UserRepository is required');
    }

    this.clientRepository = dependencies.clientRepository;
    this.apiKeyRepository = dependencies.apiKeyRepository;
    this.userRepository = dependencies.userRepository;
  }

  private assertValidObjectId(id: string, label = 'ID'): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppError(`Invalid ${label} format`, 400);
    }
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .trim();
  }

  private generateRawApiKey(): string {
    const randomHex = crypto.randomBytes(24).toString('hex');
    return `apim_${randomHex}`;
  }

  private hashApiKey(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey).digest('hex');
  }

  private sanitizeApiKey(apiKey: ApiKeyDocument): SanitizedApiKey {
    const keyObj = apiKey.toObject() as unknown as Record<string, unknown>;
    delete keyObj.keyValue;
    return keyObj;
  }

  private sanitizeUser(user: unknown): Record<string, unknown> {
    const raw =
      typeof user === 'object' &&
      user !== null &&
      'toObject' in user &&
      typeof user.toObject === 'function'
        ? (user.toObject() as Record<string, unknown>)
        : { ...(user as Record<string, unknown>) };

    delete raw.password;
    return raw;
  }

  private async invalidateApiKeyCache(keyHash: string): Promise<void> {
    try {
      await redis.del(`${API_KEY_CACHE_PREFIX}${keyHash}`);
    } catch (error) {
      logger.warn('Failed to invalidate API key cache in Redis:', error);
    }
  }

  canUserAccessClient(user: AuthenticatedUser, clientId: string): boolean {
    if (user.role === APPLICATION_ROLES.SUPER_ADMIN) {
      return true;
    }

    return Boolean(user.clientId && user.clientId === clientId);
  }

  async createClient(
    clientData: CreateClientInput,
    adminUser: AuthenticatedUser
  ): Promise<ClientDocument> {
    try {
      const { name, email, description, website, settings } = clientData;
      const slug = this.generateSlug(name);

      if (!slug) {
        throw new AppError('Client name must contain alphanumeric characters', 400);
      }

      const existingClient = await this.clientRepository.findBySlug(slug);
      if (existingClient) {
        throw new AppError(`Client with slug "${slug}" already exists`, 409);
      }

      const client = await this.clientRepository.create({
        name,
        slug,
        email,
        description,
        website,
        createdBy: new Types.ObjectId(adminUser.userId),
        ...(settings && {
          settings: {
            dataRetentionDays: settings.dataRetentionDays ?? 30,
            alertsEnabled: settings.alertsEnabled ?? true,
            timeZone: settings.timeZone ?? 'UTC',
          },
        }),
      });

      return client;
    } catch (error) {
      logger.error('Error creating client:', error);
      throw error;
    }
  }

  async getClients(
    requester: AuthenticatedUser,
    options: ClientQueryOptions = {}
  ): Promise<{ clients: ClientDocument[]; total: number }> {
    try {
      if (requester.role === APPLICATION_ROLES.SUPER_ADMIN) {
        const [clients, total] = await Promise.all([
          this.clientRepository.find({}, options),
          this.clientRepository.count({}),
        ]);
        return { clients, total };
      }

      if (!requester.clientId) {
        return { clients: [], total: 0 };
      }

      const client = await this.clientRepository.findById(requester.clientId);
      return client ? { clients: [client], total: 1 } : { clients: [], total: 0 };
    } catch (error) {
      logger.error('Error fetching clients:', error);
      throw error;
    }
  }

  async getClientById(clientId: string, requester: AuthenticatedUser): Promise<ClientDocument> {
    try {
      this.assertValidObjectId(clientId, 'clientId');

      if (!this.canUserAccessClient(requester, clientId)) {
        throw new AppError('Access denied to this client', 403);
      }

      const client = await this.clientRepository.findById(clientId);
      if (!client) {
        throw new AppError('Client not found', 404);
      }

      return client;
    } catch (error) {
      logger.error('Error fetching client by ID:', error);
      throw error;
    }
  }

  async updateClient(
    clientId: string,
    updateData: UpdateClientData,
    requester: AuthenticatedUser
  ): Promise<ClientDocument> {
    try {
      this.assertValidObjectId(clientId, 'clientId');

      if (!this.canUserAccessClient(requester, clientId)) {
        throw new AppError('Access denied to this client', 403);
      }

      const updatedClient = await this.clientRepository.updateById(clientId, updateData);
      if (!updatedClient) {
        throw new AppError('Client not found', 404);
      }

      // If the tenant was deactivated, evict all its active keys from Redis cache
      if (updateData.isActive === false) {
        const keys = await this.apiKeyRepository.findByClientId(clientId, { isActive: true });
        await Promise.all(keys.map(key => this.invalidateApiKeyCache(key.keyValue)));
      }

      return updatedClient;
    } catch (error) {
      logger.error('Error updating client:', error);
      throw error;
    }
  }

  async createClientUser(
    clientId: string,
    userData: CreateClientUserInput,
    adminUser: AuthenticatedUser
  ): Promise<Record<string, unknown>> {
    try {
      this.assertValidObjectId(clientId, 'clientId');

      if (!this.canUserAccessClient(adminUser, clientId)) {
        throw new AppError('Access denied to this client', 403);
      }

      const { username, email, password, role = APPLICATION_ROLES.CLIENT_VIEWER } = userData;

      if (!isValidClientRole(role)) {
        throw new AppError('Invalid role for client user', 400);
      }

      const client = await this.clientRepository.findById(clientId);
      if (!client) {
        throw new AppError('Client not found', 404);
      }
      if (!client.isActive) {
        throw new AppError('Cannot add users to an inactive client', 400);
      }

      const [existingEmail, existingUsername] = await Promise.all([
        this.userRepository.findByEmail(email),
        this.userRepository.findByUsername(username),
      ]);

      if (existingEmail) {
        throw new AppError('A user with this email already exists', 409);
      }
      if (existingUsername) {
        throw new AppError('Username is already taken', 409);
      }

      const user = await this.userRepository.create({
        username,
        email,
        password,
        role,
        clientId: new Types.ObjectId(clientId),
        permissions: getDefaultPermissionsForRole(role),
      });

      logger.info('Client user created', {
        clientId,
        role,
        createdBy: adminUser.userId,
      });

      return this.sanitizeUser(user);
    } catch (error) {
      logger.error('Error creating client user:', error);
      throw error;
    }
  }

  async createApiKey(
    clientId: string,
    keyData: CreateApiKeyInput,
    requester: AuthenticatedUser
  ): Promise<CreatedApiKeyResult> {
    try {
      this.assertValidObjectId(clientId, 'clientId');

      if (!this.canUserAccessClient(requester, clientId)) {
        throw new AppError('Access denied to this client', 403);
      }

      if (
        requester.role !== APPLICATION_ROLES.SUPER_ADMIN &&
        requester.role !== APPLICATION_ROLES.CLIENT_ADMIN
      ) {
        throw new AppError(
          'Access denied - Only Super Admin and Client Admin can create API keys',
          403
        );
      }

      const client = await this.clientRepository.findById(clientId);
      if (!client) {
        throw new AppError('Client not found', 404);
      }
      if (!client.isActive) {
        throw new AppError('Cannot create API keys for an inactive client', 400);
      }

      const activeKeyCount = await this.apiKeyRepository.countByClientId(clientId, {
        isActive: true,
      });
      if (activeKeyCount >= MAX_ACTIVE_KEYS_PER_CLIENT) {
        throw new AppError(
          `Maximum limit of ${MAX_ACTIVE_KEYS_PER_CLIENT} active API keys reached for this client`,
          400
        );
      }

      const rawKey = this.generateRawApiKey();
      const hashedKey = this.hashApiKey(rawKey);
      const keyId = `key_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

      const apiKey = await this.apiKeyRepository.create({
        keyId,
        keyValue: hashedKey,
        clientId: new Types.ObjectId(clientId),
        name: keyData.name,
        description: keyData.description,
        environment: keyData.environment ?? 'production',
        ...(keyData.permissions && {
          permissions: {
            canIngest: keyData.permissions.canIngest ?? true,
            canReadAnalytics: keyData.permissions.canReadAnalytics ?? false,
            allowedServices: keyData.permissions.allowedServices ?? [],
          },
        }),
        ...(keyData.security && {
          security: {
            allowedIPs: keyData.security.allowedIPs ?? [],
            allowedOrigins: keyData.security.allowedOrigins ?? [],
            lastRotated: new Date(),
            rotationWarningDays: keyData.security.rotationWarningDays ?? 30,
          },
        }),
        ...(keyData.expiresAt && { expiresAt: keyData.expiresAt }),
        ...(keyData.metadata && {
          metadata: {
            purpose: keyData.metadata.purpose ?? '',
            tags: keyData.metadata.tags ?? [],
          },
        }),
        createdBy: new Types.ObjectId(requester.userId),
      });

      return {
        apiKey: this.sanitizeApiKey(apiKey),
        rawKey,
      };
    } catch (error) {
      logger.error('Error creating API key:', error);
      throw error;
    }
  }

  async getClientApiKeys(
    clientId: string,
    requester: AuthenticatedUser
  ): Promise<SanitizedApiKey[]> {
    try {
      this.assertValidObjectId(clientId, 'clientId');

      if (!this.canUserAccessClient(requester, clientId)) {
        throw new AppError('Access denied to this client', 403);
      }

      const apiKeys = await this.apiKeyRepository.findByClientId(clientId);
      return apiKeys.map(key => this.sanitizeApiKey(key));
    } catch (error) {
      logger.error('Error getting client API keys:', error);
      throw error;
    }
  }

  async getClientByApiKey(
    rawApiKey: string
  ): Promise<{ client: ValidatedClientContext; apiKey: ValidatedApiKeyContext } | null> {
    const keyHash = crypto.createHash('sha256').update(rawApiKey).digest('hex');
    const cacheKey = `apikey:${keyHash}`;

    // 1. Check Redis cache first (fail open to MongoDB if Redis hiccups)
    try {
      const cached = await redis.get(cacheKey);

      if (cached) {
        const parsed = JSON.parse(cached) as {
          client: ValidatedClientContext;
          apiKey: ValidatedApiKeyContext;
        };

        if (parsed.apiKey.expiresAt && new Date(parsed.apiKey.expiresAt) <= new Date()) {
          await redis.del(cacheKey).catch(() => {});
          return null;
        }

        return parsed;
      }
    } catch (error) {
      logger.warn('[ClientService] Redis cache read failed; falling back to MongoDB', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    // 2. Cache miss -> look up hashed key in MongoDB
    const keyDoc = await this.apiKeyRepository.findByKeyValue(keyHash);
    if (!keyDoc || !keyDoc.isActive) {
      return null;
    }

    if (keyDoc.expiresAt && new Date(keyDoc.expiresAt) <= new Date()) {
      return null;
    }

    const rawClient = keyDoc.clientId as unknown;
    let clientDoc: Record<string, unknown> | null = null;
    if (rawClient && typeof rawClient === 'object' && 'name' in rawClient) {
      clientDoc = rawClient as Record<string, unknown>;
    } else if (rawClient) {
      clientDoc = (await this.clientRepository.findById(String(rawClient))) as unknown as Record<
        string,
        unknown
      > | null;
    }

    if (!clientDoc || !clientDoc._id) {
      return null;
    }

    const result = {
      client: {
        _id: String(clientDoc._id),
        name: String(clientDoc.name ?? ''),
        slug: String(clientDoc.slug ?? ''),
        isActive: Boolean(clientDoc.isActive),
      },
      apiKey: {
        _id: String(keyDoc._id),
        keyId: keyDoc.keyId,
        clientId: String(clientDoc._id),
        environment: keyDoc.environment ?? 'production',
        isActive: Boolean(keyDoc.isActive),
        expiresAt: keyDoc.expiresAt ? new Date(keyDoc.expiresAt).toISOString() : null,
        permissions: {
          canIngest: Boolean(keyDoc.permissions?.canIngest),
          canReadAnalytics: Boolean(keyDoc.permissions?.canReadAnalytics),
          allowedServices: Array.isArray(keyDoc.permissions?.allowedServices)
            ? keyDoc.permissions.allowedServices
            : [],
        },
        security: {
          allowedIPs: Array.isArray(keyDoc.security?.allowedIPs) ? keyDoc.security.allowedIPs : [],
          allowedOrigins: Array.isArray(keyDoc.security?.allowedOrigins)
            ? keyDoc.security.allowedOrigins
            : [],
        },
      },
    };

    // 3. Cache active result as plain JSON (5-min TTL, capped by key expiry)
    const defaultTtlSeconds = 300;
    let ttlSeconds = defaultTtlSeconds;
    if (result.apiKey.expiresAt) {
      const secondsLeft = Math.floor(
        (new Date(result.apiKey.expiresAt).getTime() - Date.now()) / 1000
      );
      ttlSeconds = Math.min(defaultTtlSeconds, secondsLeft);
    }

    if (ttlSeconds > 0 && result.client.isActive) {
      try {
        await redis.set(cacheKey, JSON.stringify(result), 'EX', ttlSeconds);
      } catch (error) {
        logger.warn('[ClientService] Redis cache write failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }

  async revokeApiKey(
    clientId: string,
    keyId: string,
    requester: AuthenticatedUser
  ): Promise<SanitizedApiKey> {
    try {
      this.assertValidObjectId(clientId, 'clientId');

      if (!this.canUserAccessClient(requester, clientId)) {
        throw new AppError('Access denied to this client', 403);
      }

      if (
        requester.role !== APPLICATION_ROLES.SUPER_ADMIN &&
        requester.role !== APPLICATION_ROLES.CLIENT_ADMIN
      ) {
        throw new AppError(
          'Access denied - Only Super Admin and Client Admin can revoke API keys',
          403
        );
      }

      const revokedKey = await this.apiKeyRepository.revokeByKeyId(keyId, clientId);
      if (!revokedKey) {
        throw new AppError('Active API key not found for this client', 404);
      }

      await this.invalidateApiKeyCache(revokedKey.keyValue);

      logger.info('API key revoked', {
        clientId,
        keyId,
        revokedBy: requester.userId,
      });

      return this.sanitizeApiKey(revokedKey);
    } catch (error) {
      logger.error('Error revoking API key:', error);
      throw error;
    }
  }
}
