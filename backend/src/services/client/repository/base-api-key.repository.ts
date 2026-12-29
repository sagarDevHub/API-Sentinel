import { ApiKeyDocument, IApiKey } from '../../../shared/models/ApiKey.js';

export type ApiKeyFilter = Record<string, unknown>;

export type CreateApiKeyData = Pick<
  IApiKey,
  'keyId' | 'keyValue' | 'clientId' | 'name' | 'createdBy'
> &
  Partial<
    Pick<
      IApiKey,
      | 'description'
      | 'environment'
      | 'isActive'
      | 'permissions'
      | 'security'
      | 'expiresAt'
      | 'metadata'
    >
  >;

export abstract class BaseApiKeyRepository {
  abstract create(apiKeyData: CreateApiKeyData): Promise<ApiKeyDocument>;
  abstract findByKeyValue(
    keyValue: string,
    includeInactive?: boolean
  ): Promise<ApiKeyDocument | null>;
  abstract findByKeyId(keyId: string, clientId?: string): Promise<ApiKeyDocument | null>;
  abstract findByClientId(clientId: string, filters?: ApiKeyFilter): Promise<ApiKeyDocument[]>;
  abstract countByClientId(clientId: string, filters?: ApiKeyFilter): Promise<number>;
  abstract revokeByKeyId(keyId: string, clientId?: string): Promise<ApiKeyDocument | null>;
}
