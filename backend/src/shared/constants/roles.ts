import { UserRole } from '../models/User.js';

export const ROLES: readonly UserRole[] = ['super_admin', 'client_admin', 'client_viewer'] as const;

export const CLIENT_ROLES: readonly UserRole[] = ['client_admin', 'client_viewer'];

export const APPLICATION_ROLES = {
  SUPER_ADMIN: 'super_admin',
  CLIENT_ADMIN: 'client_admin',
  CLIENT_VIEWER: 'client_viewer',
} as const satisfies Record<string, UserRole>;

export const isValidClientRole = (role: unknown): role is UserRole =>
  typeof role === 'string' && CLIENT_ROLES.includes(role as UserRole);

export const isValidRole = (role: unknown): role is UserRole =>
  typeof role === 'string' && ROLES.includes(role as UserRole);
