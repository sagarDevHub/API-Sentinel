import { z } from 'zod';
import { ROLES } from '../../../shared/constants/roles.js';
import SecurityUtils from '../../../shared/utils/SecurityUtils.js';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const strongPasswordSchema = z.string('Password is required').superRefine((val, ctx) => {
  const result = SecurityUtils.validatePassword(val);
  if (!result.success) {
    for (const message of result.errors) {
      ctx.addIssue({
        code: 'custom',
        message,
      });
    }
  }
});

export const onboardSuperAdminSchema = z.object({
  username: z
    .string('Username is required')
    .trim()
    .min(3, 'Username must be at least 3 characters'),
  email: z.string('Email is required').trim().toLowerCase().email('Invalid email address'),
  password: z.string('Password is required').min(6, 'Password must be at least 6 characters'),
});

export const registrationSchema = z
  .object({
    username: z
      .string('Username is required')
      .trim()
      .min(3, 'Username must be at least 3 characters'),
    email: z.string('Email is required').trim().toLowerCase().email('Invalid email address'),
    password: z.string('Password is required').min(6, 'Password must be at least 6 characters'),
    role: z.enum(ROLES).optional(),
    clientId: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    const effectiveRole = data.role ?? 'client_viewer';
    if (effectiveRole !== 'super_admin' && !data.clientId) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientId'],
        message: 'clientId is required for client roles',
      });
    }
  });

export const loginSchema = z.object({
  username: z.string('Username is required').trim().min(1, 'Username is required'),
  password: z.string('Password is required').min(1, 'Password is required'),
});

export const createInviteSchema = z
  .object({
    email: z.string('Email is required').trim().toLowerCase().email('Invalid email address'),
    role: z.enum(ROLES),
    clientId: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'super_admin' && data.clientId) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientId'],
        message: 'super_admin cannot be scoped to a clientId',
      });
    }
  });

export const acceptInviteSchema = z.object({
  token: z.string('Invite token is required').trim().min(10, 'Invalid invite token'),
  username: z
    .string('Username is required')
    .trim()
    .min(3, 'Username must be at least 3 characters'),
  password: z.string('Password is required').min(6, 'Password must be at least 6 characters'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string('Current password is required')
      .min(1, 'Current password is required'),
    newPassword: strongPasswordSchema,
    confirmPassword: z
      .string('Please confirm your new password')
      .min(1, 'Please confirm your new password'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
    if (data.currentPassword === data.newPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'New password must be different from your current password',
      });
    }
  });

export const resetPasswordSchema = z
  .object({
    token: z.string('Reset token is required').trim().min(32, 'Invalid reset token'),
    newPassword: strongPasswordSchema,
    confirmPassword: z
      .string('Please confirm your new password')
      .min(1, 'Please confirm your new password'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  });

export const userIdParamSchema = z.object({
  userId: z.string().regex(OBJECT_ID_REGEX, 'Invalid user ID format'),
});

export const resetTokenIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_REGEX, 'Invalid reset token ID format'),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type OnboardSuperAdminInput = z.infer<typeof onboardSuperAdminSchema>;
export type RegistrationInput = z.infer<typeof registrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
