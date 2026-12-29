import { z } from 'zod';
import {
  ErrorResponseSchema,
  registry,
  SuccessResponseSchema,
} from '../../../shared/docs/openapi.js';
import {
  acceptInviteSchema,
  createInviteSchema,
  loginSchema,
  onboardSuperAdminSchema,
  registrationSchema,
} from '../validation/auth.schema.js';

const OnboardSuperAdminBody = registry.register(
  'OnboardSuperAdminRequest',
  onboardSuperAdminSchema
);
const RegisterBody = registry.register('RegisterRequest', registrationSchema);
const LoginBody = registry.register('LoginRequest', loginSchema);
const CreateInviteBody = registry.register('CreateInviteRequest', createInviteSchema);
const AcceptInviteBody = registry.register('AcceptInviteRequest', acceptInviteSchema);

const jsonSuccess = (description: string) => ({
  description,
  content: { 'application/json': { schema: SuccessResponseSchema } },
});

const jsonError = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});

// 1. Onboard Super Admin
registry.registerPath({
  method: 'post',
  path: '/api/auth/onboard-super-admin',
  tags: ['Auth'],
  summary: 'Bootstrap the initial super_admin account',
  description: 'Only succeeds when zero users exist in the database.',
  request: {
    body: { content: { 'application/json': { schema: OnboardSuperAdminBody } } },
  },
  responses: {
    201: jsonSuccess('Super admin created and auth cookie/token issued'),
    400: jsonError('Validation error'),
    403: jsonError('Super admin onboarding is already disabled'),
  },
});

// 2. Register User (Super Admin only)
registry.registerPath({
  method: 'post',
  path: '/api/auth/register',
  tags: ['Auth'],
  summary: 'Directly register a user (super_admin only)',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: RegisterBody } } },
  },
  responses: {
    201: jsonSuccess('User registered successfully'),
    400: jsonError('Validation error or invalid clientId'),
    401: jsonError('Authentication required'),
    403: jsonError('Requires super_admin role'),
    409: jsonError('Username or email already exists'),
  },
});

// 3. Login
registry.registerPath({
  method: 'post',
  path: '/api/auth/login',
  tags: ['Auth'],
  summary: 'Authenticate user and issue JWT + httpOnly cookie',
  description: 'Rate-limited to 10 requests per 15 minutes via Redis.',
  request: {
    body: { content: { 'application/json': { schema: LoginBody } } },
  },
  responses: {
    200: jsonSuccess('Logged in successfully'),
    401: jsonError('Invalid credentials'),
    403: jsonError('Account is deactivated'),
    429: jsonError('Too many login attempts (Redis rate limit exceeded)'),
  },
});

// 4. Get Profile
registry.registerPath({
  method: 'get',
  path: '/api/auth/profile',
  tags: ['Auth'],
  summary: 'Fetch current authenticated user profile',
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonSuccess('Profile fetched successfully'),
    401: jsonError('Missing, expired, or Redis-revoked token'),
    404: jsonError('User not found'),
  },
});

// 5. Logout
registry.registerPath({
  method: 'post',
  path: '/api/auth/logout',
  tags: ['Auth'],
  summary: 'Clear auth cookie and blacklist JWT in Redis until expiration',
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonSuccess('Logout successful'),
  },
});

// 6. Create Invite
registry.registerPath({
  method: 'post',
  path: '/api/auth/invites',
  tags: ['Invites'],
  summary: 'Create a single-use 24h invite token',
  description:
    'super_admin must supply clientId for client roles; client_admin is automatically scoped to their own clientId.',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: CreateInviteBody } } },
  },
  responses: {
    201: jsonSuccess('Invite created (returns invite record and raw inviteToken)'),
    400: jsonError('Validation error or missing clientId'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions or privilege escalation attempt'),
    409: jsonError('User or active pending invite already exists for this email'),
  },
});

// 7. List Invites
registry.registerPath({
  method: 'get',
  path: '/api/auth/invites',
  tags: ['Invites'],
  summary: 'List invites (global for super_admin, tenant-scoped for client_admin)',
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonSuccess('Invites fetched successfully'),
    401: jsonError('Authentication required'),
    403: jsonError('Requires super_admin or client_admin role'),
  },
});

// 8. Revoke Invite
registry.registerPath({
  method: 'delete',
  path: '/api/auth/invites/{id}',
  tags: ['Invites'],
  summary: 'Revoke a pending invite by ID',
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().min(24).max(24),
    }),
  },
  responses: {
    200: jsonSuccess('Invite revoked successfully'),
    401: jsonError('Authentication required'),
    403: jsonError('Requires super_admin or client_admin role'),
    404: jsonError('Pending invite not found within caller tenant scope'),
  },
});

// 9. Accept Invite
registry.registerPath({
  method: 'post',
  path: '/api/auth/accept-invite',
  tags: ['Invites'],
  summary: 'Activate invited account using single-use invite token',
  request: {
    body: { content: { 'application/json': { schema: AcceptInviteBody } } },
  },
  responses: {
    201: jsonSuccess('Account activated and JWT/cookie issued'),
    400: jsonError('Invite token invalid, expired, or already claimed'),
    409: jsonError('Username or email already exists'),
    429: jsonError('Too many requests'),
  },
});
