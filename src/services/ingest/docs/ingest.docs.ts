import { z } from 'zod';
import { ErrorResponseSchema, registry } from '../../../shared/docs/openapi.js';
import { ingestHitSchema } from '../validation/ingest.validation.js';

const IngestHitBody = registry.register('IngestHitRequest', ingestHitSchema);

const IngestHitQueuedDataSchema = registry.register(
  'IngestHitQueuedData',
  z.object({
    eventId: z.string(),
    status: z.literal('queued'),
    timestamp: z.string(),
  })
);

const IngestHitSuccessResponseSchema = registry.register(
  'IngestHitSuccessResponse',
  z.object({
    success: z.literal(true),
    statusCode: z.literal(202),
    message: z.string(),
    data: IngestHitQueuedDataSchema,
    timestamp: z.string(),
  })
);

const IngestHitUnavailableResponseSchema = registry.register(
  'IngestHitUnavailableResponse',
  z.object({
    success: z.literal(false),
    statusCode: z.literal(503),
    message: z.string(),
    errors: z.object({
      eventId: z.string(),
      reason: z.string(),
      retryAfter: z.string(),
    }),
    timestamp: z.string(),
  })
);

const jsonError = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});

registry.registerPath({
  method: 'post',
  path: '/api/hit',
  tags: ['Ingest'],
  summary: 'Ingest a single API telemetry hit',
  description:
    'Authenticates via `x-api-key`, enforces per-tenant Redis rate limits, normalizes `method` to uppercase before validation, and publishes the event to RabbitMQ (`api_hits`). If the API key defines `security.allowedOrigins`, callers must also include a matching `Origin` header.',
  security: [{ apiKeyAuth: [] }],
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: IngestHitBody,
          example: {
            serviceName: 'checkout-service',
            endpoint: '/v1/charges',
            method: 'POST',
            statusCode: 200,
            latencyMs: 42,
            metadata: {
              region: 'ap-south-1',
            },
          },
        },
      },
    },
  },
  responses: {
    202: {
      description: 'API hit queued for processing',
      content: {
        'application/json': {
          schema: IngestHitSuccessResponseSchema,
        },
      },
    },
    400: jsonError('Validation failed (returns field and message error list)'),
    401: jsonError('API key authentication required, invalid, revoked, or expired'),
    403: jsonError(
      'Forbidden: inactive client, disallowed Origin/IP, missing canIngest permission, or unauthorized serviceName'
    ),
    429: {
      description: 'Too many requests for this tenant rate-limit window',
      headers: {
        'Retry-After': {
          description: 'Seconds until the rate-limit window resets',
          schema: { type: 'string' },
        },
      },
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    503: {
      description: 'Service temporarily unavailable (queue down or circuit breaker open)',
      headers: {
        'Retry-After': {
          description: 'Seconds to wait before retrying',
          schema: { type: 'string', example: '30' },
        },
      },
      content: {
        'application/json': {
          schema: IngestHitUnavailableResponseSchema,
        },
      },
    },
  },
});
