import { ClientDocument, IClient } from '../../../shared/models/Client.js';

export type ClientFilter = Record<string, unknown>;

export interface ClientQueryOptions {
  limit?: number;
  skip?: number;
  sort?: Record<string, 1 | -1 | 'asc' | 'desc'>;
}

export type CreateClientData = Pick<IClient, 'name' | 'slug' | 'email' | 'createdBy'> &
  Partial<Pick<IClient, 'description' | 'website' | 'isActive' | 'settings'>>;

export type UpdateClientData = Partial<
  Pick<IClient, 'name' | 'email' | 'description' | 'website' | 'isActive' | 'settings'>
>;

export abstract class BaseClientRepository {
  abstract create(clientData: CreateClientData): Promise<ClientDocument>;
  abstract findById(clientId: string): Promise<ClientDocument | null>;
  abstract findBySlug(slug: string): Promise<ClientDocument | null>;
  abstract find(filters?: ClientFilter, options?: ClientQueryOptions): Promise<ClientDocument[]>;
  abstract count(filters?: ClientFilter): Promise<number>;
  abstract updateById(
    clientId: string,
    updatedDate: UpdateClientData
  ): Promise<ClientDocument | null>;
}
