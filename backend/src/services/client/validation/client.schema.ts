import { z } from 'zod';
import SecurityUtils from '../../../shared/utils/SecurityUtils.js';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const KEY_ID_REGEX = /^key_[a-f0-9]{16}$/;
const IPV4_CIDR_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\/(?:3[0-2]|[12]?\d))?$/;

const httpUrlSchema = z
  .string()
  .trim()
  .url('Please enter a valid URL')
  .refine(
    value => value.startsWith('http://') || value.startsWith('https://'),
    'Please enter a valid HTTP or HTTPS URL'
  );

const clientSettingsSchema = z.object({
  dataRetentionDays: z
    .number()
    .int('Data retention days must be a whole number')
    .min(7, 'Minimum data retention is 7 days')
    .max(365, 'Maximum data retention is 365 days')
    .optional(),
  alertsEnabled: z.boolean().optional(),
  timeZone: z.string().trim().min(1, 'Time zone cannot be empty').optional(),
});

// Route param schemas
export const clientIdParamSchema = z.object({
  clientId: z.string().regex(OBJECT_ID_REGEX, 'Invalid client ID format'),
});

export const clientKeyParamSchema = z.object({
  clientId: z.string().regex(OBJECT_ID_REGEX, 'Invalid client ID format'),
  keyId: z.string().regex(KEY_ID_REGEX, 'Invalid API key ID format'),
});

// Query schemas
export const listClientsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});

// Body schemas
export const createClientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Client name must be at least 2 characters')
    .max(100, 'Client name cannot exceed 100 characters'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  description: z.string().trim().max(300, 'Description cannot exceed 300 characters').optional(),
  website: httpUrlSchema.or(z.literal('')).optional(),
  settings: clientSettingsSchema.optional(),
});

export const updateClientSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Client name must be at least 2 characters')
      .max(100, 'Client name cannot exceed 100 characters')
      .optional(),
    email: z.string().trim().toLowerCase().email('Please enter a valid email address').optional(),
    description: z.string().trim().max(300, 'Description cannot exceed 300 characters').optional(),
    website: httpUrlSchema.or(z.literal('')).optional(),
    isActive: z.boolean().optional(),
    settings: clientSettingsSchema.optional(),
  })
  .refine(data => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const createClientUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      'Username can only contain letters, numbers, underscores, and hyphens'
    ),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().superRefine((val, ctx) => {
    const result = SecurityUtils.validatePassword(val);
    if (!result.success) {
      for (const message of result.errors) {
        ctx.addIssue({
          code: 'custom',
          message,
        });
      }
    }
  }),
  role: z.enum(['client_admin', 'client_viewer']).optional(),
});

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'API key name must be at least 2 characters')
    .max(100, 'API key name cannot exceed 100 characters'),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters').optional(),
  environment: z.enum(['production', 'staging', 'development', 'testing']).optional(),
  permissions: z
    .object({
      canIngest: z.boolean().optional(),
      canReadAnalytics: z.boolean().optional(),
      allowedServices: z.array(z.string().trim().min(1)).optional(),
    })
    .optional(),
  security: z
    .object({
      allowedIPs: z
        .array(
          z
            .string()
            .trim()
            .refine(
              val => val === '0.0.0.0/0' || IPV4_CIDR_REGEX.test(val),
              'Invalid IPv4 address or CIDR range format'
            )
        )
        .optional(),
      allowedOrigins: z
        .array(
          z
            .string()
            .trim()
            .refine(val => {
              if (val === '*') return true;
              try {
                const parsed = new URL(val);
                return parsed.protocol === 'http:' || parsed.protocol === 'https:';
              } catch {
                return false;
              }
            }, 'Invalid origin format')
        )
        .optional(),
      rotationWarningDays: z.number().int().min(1).max(365).optional(),
    })
    .optional(),
  expiresAt: z
    .string()
    .datetime({ message: 'expiresAt must be a valid ISO 8601 datetime string' })
    .refine(val => new Date(val) > new Date(), 'Expiration date must be in the future')
    .optional(),
  metadata: z
    .object({
      purpose: z.string().trim().max(200).optional(),
      tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    })
    .optional(),
});

// Inferred DTO types
export type CreateClientDto = z.infer<typeof createClientSchema>;
export type UpdateClientDto = z.infer<typeof updateClientSchema>;
export type CreateClientUserDto = z.infer<typeof createClientUserSchema>;
export type CreateApiKeyDto = z.infer<typeof createApiKeySchema>;
