import {
  ErrorResponseSchema,
  registry,
  SuccessResponseSchema,
} from '../../../shared/docs/openapi.js';
import {
  clientIdParamSchema,
  clientKeyParamSchema,
  createApiKeySchema,
  createClientSchema,
  createClientUserSchema,
  listClientsQuerySchema,
  updateClientSchema,
} from '../validation/client.schema.js';

const CreateClientBody = registry.register('CreateClientRequest', createClientSchema);
const UpdateClientBody = registry.register('UpdateClientRequest', updateClientSchema);
const CreateClientUserBody = registry.register('CreateClientUserRequest', createClientUserSchema);
const CreateApiKeyBody = registry.register('CreateApiKeyRequest', createApiKeySchema);

const jsonSuccess = (description: string) => ({
  description,
  content: { 'application/json': { schema: SuccessResponseSchema } },
});

const jsonError = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});

// 1. Create Client
registry.registerPath({
  method: 'post',
  path: '/api/clients',
  tags: ['Clients'],
  summary: 'Create a new tenant client organization (super_admin only)',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: CreateClientBody } } },
  },
  responses: {
    201: jsonSuccess('Client created successfully'),
    400: jsonError('Validation error'),
    401: jsonError('Authentication required'),
    403: jsonError('Requires super_admin role'),
    409: jsonError('Client slug already exists'),
  },
});

// 2. List Clients
registry.registerPath({
  method: 'get',
  path: '/api/clients',
  tags: ['Clients'],
  summary: 'List tenant organizations (all for super_admin, own tenant for client users)',
  security: [{ bearerAuth: [] }],
  request: {
    query: listClientsQuerySchema,
  },
  responses: {
    200: jsonSuccess('Clients fetched successfully'),
    401: jsonError('Authentication required'),
  },
});

// 3. Get Client by ID
registry.registerPath({
  method: 'get',
  path: '/api/clients/{clientId}',
  tags: ['Clients'],
  summary: 'Fetch details of a specific tenant organization',
  security: [{ bearerAuth: [] }],
  request: {
    params: clientIdParamSchema,
  },
  responses: {
    200: jsonSuccess('Client fetched successfully'),
    400: jsonError('Invalid clientId format'),
    401: jsonError('Authentication required'),
    403: jsonError('Access denied to this client'),
    404: jsonError('Client not found'),
  },
});

// 4. Update Client
registry.registerPath({
  method: 'patch',
  path: '/api/clients/{clientId}',
  tags: ['Clients'],
  summary: 'Update tenant details, settings, or active status',
  description: 'Setting isActive to false automatically evicts all active keys from Redis cache.',
  security: [{ bearerAuth: [] }],
  request: {
    params: clientIdParamSchema,
    body: { content: { 'application/json': { schema: UpdateClientBody } } },
  },
  responses: {
    200: jsonSuccess('Client updated successfully'),
    400: jsonError('Validation error or invalid clientId'),
    401: jsonError('Authentication required'),
    403: jsonError('Access denied to this client'),
    404: jsonError('Client not found'),
  },
});

// 5. Create Client User
registry.registerPath({
  method: 'post',
  path: '/api/clients/{clientId}/users',
  tags: ['Clients'],
  summary: 'Directly create a user inside a tenant organization',
  security: [{ bearerAuth: [] }],
  request: {
    params: clientIdParamSchema,
    body: { content: { 'application/json': { schema: CreateClientUserBody } } },
  },
  responses: {
    201: jsonSuccess('Client user created successfully'),
    400: jsonError('Validation error or inactive client'),
    401: jsonError('Authentication required'),
    403: jsonError('Access denied'),
    404: jsonError('Client not found'),
    409: jsonError('Email or username already exists'),
  },
});

// 6. Create API Key
registry.registerPath({
  method: 'post',
  path: '/api/clients/{clientId}/keys',
  tags: ['API Keys'],
  summary: 'Generate a new SHA-256 hashed API key (returns rawKey once)',
  description:
    'Maximum 10 active keys per client. Save rawKey immediately—it cannot be retrieved again.',
  security: [{ bearerAuth: [] }],
  request: {
    params: clientIdParamSchema,
    body: { content: { 'application/json': { schema: CreateApiKeyBody } } },
  },
  responses: {
    201: jsonSuccess('API key created (includes one-time rawKey)'),
    400: jsonError('Validation error, inactive client, or active key quota reached'),
    401: jsonError('Authentication required'),
    403: jsonError('Access denied'),
    404: jsonError('Client not found'),
  },
});

// 7. List Client API Keys
registry.registerPath({
  method: 'get',
  path: '/api/clients/{clientId}/keys',
  tags: ['API Keys'],
  summary: 'List all API keys for a tenant (secret hashes are stripped)',
  security: [{ bearerAuth: [] }],
  request: {
    params: clientIdParamSchema,
  },
  responses: {
    200: jsonSuccess('API keys fetched successfully'),
    401: jsonError('Authentication required'),
    403: jsonError('Access denied to this client'),
  },
});

// 8. Revoke API Key
registry.registerPath({
  method: 'delete',
  path: '/api/clients/{clientId}/keys/{keyId}',
  tags: ['API Keys'],
  summary: 'Revoke an active API key and invalidate its Redis cache entry',
  security: [{ bearerAuth: [] }],
  request: {
    params: clientKeyParamSchema,
  },
  responses: {
    200: jsonSuccess('API key revoked successfully'),
    401: jsonError('Authentication required'),
    403: jsonError('Access denied'),
    404: jsonError('Active API key not found for this client'),
  },
});
