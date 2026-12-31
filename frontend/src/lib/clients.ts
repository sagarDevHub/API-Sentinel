'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, buildQueryString } from '@/lib/api-client';
import { authApi } from '@/lib/auth';
import type {
  ApiKeyEnvironment,
  ApiKeyItem,
  AppRole,
  ClientTenant,
  CreateApiKeyPayload,
  CreateClientPayload,
  CreateClientUserPayload,
  CreateInvitePayload,
  CreatedApiKeyResponse,
  InviteItem,
  UpdateClientPayload,
} from '@/types/api';

const ENVIRONMENTS: ApiKeyEnvironment[] = ['production', 'staging', 'development', 'testing'];
const ROLES: AppRole[] = ['super_admin', 'client_admin', 'client_viewer'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export function splitCommaList(raw: string): string[] {
  return raw
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

function normalizeClient(raw: unknown): ClientTenant | null {
  if (!isRecord(raw)) return null;
  const candidate = isRecord(raw.client) ? raw.client : raw;
  const idVal = candidate._id ?? candidate.id;
  if (idVal === undefined || idVal === null || String(idVal).trim() === '') return null;

  return {
    _id: String(idVal),
    id: String(idVal),
    name: typeof candidate.name === 'string' ? candidate.name : 'Unnamed Client',
    email: typeof candidate.email === 'string' ? candidate.email : undefined,
    slug: typeof candidate.slug === 'string' ? candidate.slug : undefined,
    description: typeof candidate.description === 'string' ? candidate.description : undefined,
    website: typeof candidate.website === 'string' ? candidate.website : undefined,
    isActive: typeof candidate.isActive === 'boolean' ? candidate.isActive : true,
    settings: isRecord(candidate.settings)
      ? (candidate.settings as ClientTenant['settings'])
      : undefined,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : undefined,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : undefined,
  };
}

function normalizeClientList(raw: unknown): ClientTenant[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (isRecord(raw)) {
    if (Array.isArray(raw.clients)) list = raw.clients;
    else if (Array.isArray(raw.items)) list = raw.items;
    else if (Array.isArray(raw.data)) list = raw.data;
  }
  return list.map(normalizeClient).filter((c): c is ClientTenant => c !== null);
}

function deriveKeyStatus(
  isActive: boolean,
  revokedAt: string | null,
  expiresAt: string | null,
  rawStatus: unknown
): 'active' | 'revoked' | 'expired' {
  if (rawStatus === 'revoked' || revokedAt) return 'revoked';
  if (rawStatus === 'expired') return 'expired';
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return 'expired';
  return isActive ? 'active' : 'revoked';
}

function normalizeApiKey(raw: unknown): ApiKeyItem | null {
  if (!isRecord(raw)) return null;

  const keyIdCandidate = raw.keyId ?? raw.id ?? raw._id;
  const keyId =
    keyIdCandidate !== undefined && keyIdCandidate !== null ? String(keyIdCandidate) : '';
  if (!keyId) return null;

  const envRaw = raw.environment;
  const environment: ApiKeyEnvironment =
    typeof envRaw === 'string' && ENVIRONMENTS.includes(envRaw as ApiKeyEnvironment)
      ? (envRaw as ApiKeyEnvironment)
      : 'development';

  const isActive = typeof raw.isActive === 'boolean' ? raw.isActive : raw.status !== 'revoked';
  const revokedAt = typeof raw.revokedAt === 'string' ? raw.revokedAt : null;
  const expiresAt = typeof raw.expiresAt === 'string' ? raw.expiresAt : null;
  const status = deriveKeyStatus(isActive, revokedAt, expiresAt, raw.status);

  const permissions = isRecord(raw.permissions) ? raw.permissions : {};
  const security = isRecord(raw.security) ? raw.security : {};
  const metadata = isRecord(raw.metadata) ? raw.metadata : {};

  const prefixVal = raw.keyPrefix ?? raw.prefix;

  return {
    keyId,
    _id: raw._id !== undefined && raw._id !== null ? String(raw._id) : undefined,
    id: raw.id !== undefined && raw.id !== null ? String(raw.id) : undefined,
    name: typeof raw.name === 'string' ? raw.name : 'API Key',
    description: typeof raw.description === 'string' ? raw.description : undefined,
    environment,
    prefix: typeof prefixVal === 'string' ? prefixVal : undefined,
    isActive: status === 'active',
    status,
    permissions: {
      canIngest: typeof permissions.canIngest === 'boolean' ? permissions.canIngest : true,
      canReadAnalytics:
        typeof permissions.canReadAnalytics === 'boolean' ? permissions.canReadAnalytics : false,
      allowedServices: asStringArray(permissions.allowedServices),
    },
    security: {
      allowedIPs: asStringArray(security.allowedIPs),
      allowedOrigins: asStringArray(security.allowedOrigins),
      rotationWarningDays:
        typeof security.rotationWarningDays === 'number' ? security.rotationWarningDays : undefined,
    },
    metadata: {
      purpose: typeof metadata.purpose === 'string' ? metadata.purpose : undefined,
      tags: asStringArray(metadata.tags),
    },
    lastUsedAt: typeof raw.lastUsedAt === 'string' ? raw.lastUsedAt : null,
    expiresAt,
    revokedAt,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
  };
}

function normalizeApiKeyList(raw: unknown): ApiKeyItem[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (isRecord(raw)) {
    if (Array.isArray(raw.apiKeys)) list = raw.apiKeys;
    else if (Array.isArray(raw.keys)) list = raw.keys;
    else if (Array.isArray(raw.items)) list = raw.items;
  }
  return list.map(normalizeApiKey).filter((k): k is ApiKeyItem => k !== null);
}

function normalizeCreatedApiKey(raw: unknown): CreatedApiKeyResponse {
  if (!isRecord(raw)) return { rawKey: null, apiKey: null };

  const keyStr =
    typeof raw.rawKey === 'string'
      ? raw.rawKey
      : typeof raw.key === 'string'
        ? raw.key
        : typeof raw.apiKey === 'string'
          ? raw.apiKey
          : null;

  const keyObjSource = isRecord(raw.apiKey)
    ? raw.apiKey
    : isRecord(raw.keyData)
      ? raw.keyData
      : raw;

  return {
    rawKey: keyStr,
    apiKey: normalizeApiKey(keyObjSource),
  };
}

function normalizeInvite(raw: unknown): InviteItem | null {
  if (!isRecord(raw)) return null;
  const candidate = isRecord(raw.invite) ? raw.invite : raw;
  const email = typeof candidate.email === 'string' ? candidate.email : '';
  const roleRaw = candidate.role;
  const role: AppRole =
    typeof roleRaw === 'string' && ROLES.includes(roleRaw as AppRole)
      ? (roleRaw as AppRole)
      : 'client_viewer';

  if (!email) return null;

  const idVal = candidate._id ?? candidate.id;
  const expiresAt = typeof candidate.expiresAt === 'string' ? candidate.expiresAt : undefined;
  const acceptedAt = typeof candidate.acceptedAt === 'string' ? candidate.acceptedAt : null;
  const revokedAt = typeof candidate.revokedAt === 'string' ? candidate.revokedAt : null;
  const rawStatus = typeof candidate.status === 'string' ? candidate.status : undefined;
  const isExpired = Boolean(expiresAt) && new Date(expiresAt as string).getTime() <= Date.now();
  const status = acceptedAt
    ? 'accepted'
    : revokedAt
      ? 'revoked'
      : rawStatus === 'pending' && isExpired
        ? 'expired'
        : rawStatus || (isExpired ? 'expired' : 'pending');

  return {
    _id: idVal !== undefined && idVal !== null ? String(idVal) : undefined,
    id: idVal !== undefined && idVal !== null ? String(idVal) : undefined,
    email,
    role,
    clientId:
      candidate.clientId !== undefined && candidate.clientId !== null
        ? String(candidate.clientId)
        : null,
    token: typeof candidate.token === 'string' ? candidate.token : undefined,
    inviteUrl: typeof candidate.inviteUrl === 'string' ? candidate.inviteUrl : undefined,
    status,
    expiresAt,
    acceptedAt,
    revokedAt,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : undefined,
  };
}

function normalizeInviteList(raw: unknown): InviteItem[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (isRecord(raw)) {
    if (Array.isArray(raw.invites)) list = raw.invites;
    else if (Array.isArray(raw.items)) list = raw.items;
    else if (Array.isArray(raw.data)) list = raw.data;
  }
  return list.map(normalizeInvite).filter((inv): inv is InviteItem => inv !== null);
}

export const clientsApi = {
  list: async (limit = 100, skip = 0): Promise<ClientTenant[]> => {
    const qs = buildQueryString({ limit, skip });
    const raw = await apiFetch<unknown>(`/api/clients${qs}`);
    return normalizeClientList(raw);
  },

  getById: async (clientId: string): Promise<ClientTenant> => {
    const raw = await apiFetch<unknown>(`/api/clients/${encodeURIComponent(clientId)}`);
    const client = normalizeClient(raw);
    if (!client) throw new Error('Invalid client response from server');
    return client;
  },

  create: async (payload: CreateClientPayload): Promise<ClientTenant> => {
    const raw = await apiFetch<unknown>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const client = normalizeClient(raw);
    if (!client) throw new Error('Invalid client response from server');
    return client;
  },

  update: async (clientId: string, payload: UpdateClientPayload): Promise<ClientTenant> => {
    const raw = await apiFetch<unknown>(`/api/clients/${encodeURIComponent(clientId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const client = normalizeClient(raw);
    if (!client) throw new Error('Invalid client response from server');
    return client;
  },

  createUser: (clientId: string, payload: CreateClientUserPayload) =>
    apiFetch<unknown>(`/api/clients/${encodeURIComponent(clientId)}/users`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listKeys: async (clientId: string): Promise<ApiKeyItem[]> => {
    const raw = await apiFetch<unknown>(`/api/clients/${encodeURIComponent(clientId)}/keys`);
    return normalizeApiKeyList(raw);
  },

  createKey: async (
    clientId: string,
    payload: CreateApiKeyPayload
  ): Promise<CreatedApiKeyResponse> => {
    const raw = await apiFetch<unknown>(`/api/clients/${encodeURIComponent(clientId)}/keys`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return normalizeCreatedApiKey(raw);
  },

  revokeKey: (clientId: string, keyId: string) =>
    apiFetch<unknown>(
      `/api/clients/${encodeURIComponent(clientId)}/keys/${encodeURIComponent(keyId)}`,
      { method: 'DELETE' }
    ),

  listInvites: async (): Promise<InviteItem[]> => {
    const raw = await authApi.listInvites();
    return normalizeInviteList(raw);
  },

  createInvite: async (
    payload: CreateInvitePayload
  ): Promise<{
    invite: InviteItem | null;
    token: string | null;
    inviteUrl: string | null;
  }> => {
    const raw = (await authApi.createInvite(payload)) as unknown;
    const rec = isRecord(raw) ? raw : {};
    const invite = normalizeInvite(raw);
    const token =
      typeof rec.token === 'string'
        ? rec.token
        : typeof rec.inviteToken === 'string'
          ? rec.inviteToken
          : typeof rec.rawToken === 'string'
            ? rec.rawToken
            : (invite?.token ?? null);
    const inviteUrl =
      typeof rec.inviteUrl === 'string' ? rec.inviteUrl : (invite?.inviteUrl ?? null);
    return { invite, token, inviteUrl };
  },

  revokeInvite: (id: string) => authApi.revokeInvite(id),
};

export function useClients(enabled = true) {
  return useQuery({
    queryKey: ['clients', 'list'],
    queryFn: () => clientsApi.list(100, 0),
    enabled,
    staleTime: 30_000,
  });
}

export function useClient(clientId: string) {
  return useQuery({
    queryKey: ['clients', 'detail', clientId],
    queryFn: () => clientsApi.getById(clientId),
    enabled: Boolean(clientId),
    staleTime: 30_000,
  });
}

export function useClientKeys(clientId: string) {
  return useQuery({
    queryKey: ['clients', 'keys', clientId],
    queryFn: () => clientsApi.listKeys(clientId),
    enabled: Boolean(clientId),
    staleTime: 15_000,
  });
}

export function useCreateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateClientPayload) => clientsApi.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clients'] });
    },
  });
}

export function useUpdateClient(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateClientPayload) => clientsApi.update(clientId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clients'] });
      qc.invalidateQueries({ queryKey: ['clients', 'detail', clientId] });
    },
  });
}

export function useCreateClientUser(clientId: string) {
  return useMutation({
    mutationFn: (payload: CreateClientUserPayload) => clientsApi.createUser(clientId, payload),
  });
}

export function useCreateApiKey(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateApiKeyPayload) => clientsApi.createKey(clientId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clients', 'keys', clientId] });
    },
  });
}

export function useRevokeApiKey(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (keyId: string) => clientsApi.revokeKey(clientId, keyId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clients', 'keys', clientId] });
    },
  });
}

export function useInvites(enabled = true) {
  return useQuery({
    queryKey: ['auth', 'invites'],
    queryFn: clientsApi.listInvites,
    enabled,
    staleTime: 15_000,
  });
}

export function useCreateInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateInvitePayload) => clientsApi.createInvite(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auth', 'invites'] });
    },
  });
}

export function useRevokeInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => clientsApi.revokeInvite(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auth', 'invites'] });
    },
  });
}
