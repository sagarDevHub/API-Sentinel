import { z } from 'zod';
import { EVENT_TYPES } from '../../../shared/events/event-contracts.js';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const httpMethodSchema = z
  .string()
  .trim()
  .transform(val => val.toUpperCase())
  .pipe(z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']));

const validTimestampSchema = z.union([
  z.string().refine(val => !Number.isNaN(Date.parse(val)), 'Invalid timestamp string'),
  z.number().finite(),
]);

export const apiHitEventDataSchema = z.object({
  eventId: z.string().trim().min(1, 'eventId is required').max(64),
  clientId: z.string().regex(OBJECT_ID_REGEX, 'clientId must be a valid ObjectId'),
  apiKeyId: z.string().regex(OBJECT_ID_REGEX, 'apiKeyId must be a valid ObjectId'),
  serviceName: z.string().trim().min(1, 'serviceName is required').max(100),
  endpoint: z.string().trim().min(1, 'endpoint is required').max(500),
  method: httpMethodSchema,
  statusCode: z.number().int().min(100).max(599),
  latencyMs: z.number().finite().min(0),
  timestamp: validTimestampSchema,
  ip: z
    .string()
    .optional()
    .transform(val => (val && val.trim() ? val.trim() : 'unknown')),
  userAgent: z
    .string()
    .optional()
    .transform(val => (val ? val.trim().slice(0, 500) : '')),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const eventEnvelopeSchema = z.object({
  type: z.literal(EVENT_TYPES.API_HIT),
  data: apiHitEventDataSchema,
  publishedAt: z.string().optional(),
  attempt: z.number().int().min(1).optional(),
});

export type ValidatedApiHitEvent = z.infer<typeof apiHitEventDataSchema>;
export type ValidatedEventEnvelope = z.infer<typeof eventEnvelopeSchema>;
