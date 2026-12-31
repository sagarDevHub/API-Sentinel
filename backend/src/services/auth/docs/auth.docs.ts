import { z } from 'zod';
import {
  ErrorResponseSchema,
  registry,
  SuccessResponseSchema,
} from '../../../shared/docs/openapi.js';
import {
  acceptInviteSchema,
  changePasswordSchema,
  createInviteSchema,
  loginSchema,
  onboardSuperAdminSchema,
  registrationSchema,
  resetPasswordSchema,
} from '../validation/auth.schema.js';

const OnboardSuperAdminBody = registry.register(
  'OnboardSuperAdminRequest',
  onboardSuperAdminSchema
);
const RegisterBody = registry.register('RegisterRequest', registrationSchema);
const LoginBody = registry.register('LoginRequest', loginSchema);
const CreateInviteBody = registry.register('CreateInviteRequest', createInviteSchema);
const AcceptInviteBody = registry.register('AcceptInviteRequest', acceptInviteSchema);
const ChangePasswordBody = registry.register('ChangePasswordRequest', changePasswordSchema);
const ResetPasswordBody = registry.register('ResetPasswordRequest', resetPasswordSchema);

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

// 10. Change Password
registry.registerPath({
  method: 'post',
  path: '/api/auth/change-password',
  tags: ['Auth'],
  summary: 'Change current user password and invalidate existing sessions',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: ChangePasswordBody } } },
  },
  responses: {
    200: jsonSuccess('Password changed, auth cookie cleared, and active JWT revoked'),
    400: jsonError('Validation error or incorrect current password'),
    401: jsonError('Authentication required'),
    429: jsonError('Too many requests'),
  },
});

// 11. Reset Password (Public token consumption)
registry.registerPath({
  method: 'post',
  path: '/api/auth/reset-password',
  tags: ['Password Resets'],
  summary: 'Reset password using a single-use admin-issued token',
  request: {
    body: { content: { 'application/json': { schema: ResetPasswordBody } } },
  },
  responses: {
    200: jsonSuccess('Password reset and previous sessions invalidated'),
    400: jsonError('Invalid, expired, or already used reset token'),
    403: jsonError('Account unavailable for password reset'),
    429: jsonError('Too many requests'),
  },
});

// 12. List Managed Users
registry.registerPath({
  method: 'get',
  path: '/api/auth/users',
  tags: ['Password Resets'],
  summary: 'List users within caller tenant scope',
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonSuccess('Users fetched successfully'),
    401: jsonError('Authentication required'),
    403: jsonError('Requires super_admin or client_admin role'),
  },
});

// 13. Issue Password Reset Link
registry.registerPath({
  method: 'post',
  path: '/api/auth/users/{userId}/reset-link',
  tags: ['Password Resets'],
  summary: 'Generate a single-use 30m password reset link',
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ userId: z.string().min(24).max(24) }),
  },
  responses: {
    201: jsonSuccess('Reset link generated (raw token returned once)'),
    400: jsonError('Invalid user ID format'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions or cross-tenant target'),
    404: jsonError('User not found'),
  },
});

// 14. List Password Reset Links
registry.registerPath({
  method: 'get',
  path: '/api/auth/password-resets',
  tags: ['Password Resets'],
  summary: 'List latest 50 password reset tokens within tenant scope',
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonSuccess('Reset links fetched successfully'),
    401: jsonError('Authentication required'),
    403: jsonError('Requires super_admin or client_admin role'),
  },
});

// 15. Revoke Password Reset Link
registry.registerPath({
  method: 'delete',
  path: '/api/auth/password-resets/{id}',
  tags: ['Password Resets'],
  summary: 'Revoke a pending password reset link',
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ id: z.string().min(24).max(24) }),
  },
  responses: {
    200: jsonSuccess('Reset link revoked successfully'),
    400: jsonError('Invalid reset token ID format'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions'),
    404: jsonError('Reset link not found'),
    409: jsonError('Reset link has already been used'),
  },
});
