import { z } from 'zod';
import { ROLES } from '../../../shared/constants/roles.js';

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

export type OnboardSuperAdminInput = z.infer<typeof onboardSuperAdminSchema>;
export type RegistrationInput = z.infer<typeof registrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
