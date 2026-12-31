'use client';

import {
  AcceptInvitePayload,
  AppRole,
  AuthUser,
  ChangePasswordPayload,
  CreateInvitePayload,
  InviteItem,
  IssuedResetLink,
  LoginPayload,
  ManagedUserItem,
  OnboardSuperAdminPayload,
  PasswordResetTokenItem,
  RegisterUserPayload,
  ResetPasswordPayload,
} from '@/types/api';
import { ApiClientError, apiFetch } from './api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const AUTH_QUERY_KEY = ['auth', 'profile'] as const;

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: 'Super Admin',
  client_admin: 'Client Admin',
  client_viewer: 'Viewer',
};

export function canManageTenant(role?: AppRole): boolean {
  return role === 'super_admin' || role === 'client_admin';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeAuthUser(raw: unknown): AuthUser | null {
  if (!isRecord(raw)) return null;

  const candidate = isRecord(raw.user) ? raw.user : raw;
  const id = candidate.id ?? candidate._id;
  const username = candidate.username;
  const email = candidate.email;
  const role = candidate.role;

  if (
    typeof username !== 'string' ||
    typeof email !== 'string' ||
    (role !== 'super_admin' && role !== 'client_admin' && role !== 'client_viewer')
  ) {
    return null;
  }

  return {
    id: id !== undefined && id !== null ? String(id) : '',
    username,
    email,
    role,
    clientId:
      candidate.clientId !== undefined && candidate.clientId !== null
        ? String(candidate.clientId)
        : null,
  };
}

export const authApi = {
  onboardSuperAdmin: (payload: OnboardSuperAdminPayload) =>
    apiFetch<unknown>('/api/auth/onboard-super-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: LoginPayload) =>
    apiFetch<unknown>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: RegisterUserPayload) =>
    apiFetch<unknown>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getProfile: async (): Promise<AuthUser | null> => {
    try {
      const data = await apiFetch<unknown>('/api/auth/profile');
      return normalizeAuthUser(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        return null;
      }
      throw err;
    }
  },

  logout: () =>
    apiFetch<unknown>('/api/auth/logout', {
      method: 'POST',
    }),

  listInvites: () => apiFetch<InviteItem[]>('/api/auth/invites'),

  createInvite: (payload: CreateInvitePayload) =>
    apiFetch<InviteItem>('/api/auth/invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeInvite: (id: string) =>
    apiFetch<unknown>(`/api/auth/invite/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  acceptInvite: (payload: AcceptInvitePayload) =>
    apiFetch<unknown>('/api/auth/accept-invite', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Add inside authApi object:
  changePassword: (payload: ChangePasswordPayload) =>
    apiFetch<{ signedOut: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetPassword: (payload: ResetPasswordPayload) =>
    apiFetch<{ reset: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listManagedUsers: () => apiFetch<ManagedUserItem[]>('/api/auth/users'),

  listResetLinks: () => apiFetch<PasswordResetTokenItem[]>('/api/auth/password-resets'),

  createResetLink: (userId: string) =>
    apiFetch<IssuedResetLink>(`/api/auth/users/${encodeURIComponent(userId)}/reset-link`, {
      method: 'POST',
    }),

  revokeResetLink: (id: string) =>
    apiFetch<unknown>(`/api/auth/password-resets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export function useCurrentUser() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: authApi.getProfile,
    staleTime: 60_000,
    retry: 1,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({
        predicate: query => query.queryKey[0] !== AUTH_QUERY_KEY[0],
      });
    },
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({
        predicate: query => query.queryKey[0] !== AUTH_QUERY_KEY[0],
      });
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: authApi.resetPassword,
  });
}

export function useManagedUsers(enabled = true) {
  return useQuery({
    queryKey: ['auth', 'users'],
    queryFn: authApi.listManagedUsers,
    enabled,
    staleTime: 30_000,
  });
}

export function useResetLinks(enabled = true) {
  return useQuery({
    queryKey: ['auth', 'password-resets'],
    queryFn: authApi.listResetLinks,
    enabled,
    staleTime: 15_000,
  });
}

export function useCreateResetLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => authApi.createResetLink(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auth', 'password-resets'] });
    },
  });
}

export function useRevokeResetLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => authApi.revokeResetLink(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auth', 'password-resets'] });
    },
  });
}
