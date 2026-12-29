import { z } from 'zod';
import {
  ErrorResponseSchema,
  registry,
  SuccessResponseSchema,
} from '../../../shared/docs/openapi.js';

const baseAnalyticsQueryDoc = z.object({
  clientId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/)
    .optional()
    .openapi({
      description:
        'Optional 24-char MongoDB ObjectId to filter by tenant (super_admin only; ignored for client roles).',
      example: '6b3165d86d334eb193985e74',
    }),
  startTime: z.string().optional().openapi({
    description:
      'Window start in ISO-8601 format or epoch milliseconds. Defaults to 24 hours before endTime (max range: 90 days).',
    example: '2026-12-27T00:00:00.000Z',
  }),
  endTime: z.string().optional().openapi({
    description: 'Window end in ISO-8601 format or epoch milliseconds. Defaults to current time.',
    example: '2026-12-28T00:00:00.000Z',
  }),
});

const topEndpointsQueryDoc = baseAnalyticsQueryDoc.extend({
  limit: z.coerce.number().int().min(1).max(50).optional().openapi({
    description: 'Maximum number of top endpoints to return (1–50, default 10).',
    example: 10,
  }),
});

const timeSeriesQueryDoc = baseAnalyticsQueryDoc.extend({
  serviceName: z.string().min(1).max(255).optional().openapi({
    description: 'Filter time-series buckets by exact service name.',
    example: 'checkout-service',
  }),
  endpoint: z.string().min(1).max(500).optional().openapi({
    description: 'Filter time-series buckets by exact endpoint path.',
    example: '/v1/charges',
  }),
  limit: z.coerce.number().int().min(1).max(500).optional().openapi({
    description: 'Maximum number of hourly buckets to return (1–500, default 100).',
    example: 24,
  }),
});

const dashboardQueryDoc = baseAnalyticsQueryDoc.extend({
  topLimit: z.coerce.number().int().min(1).max(20).optional().openapi({
    description: 'Number of top endpoints to include in dashboard response (1–20, default 5).',
    example: 5,
  }),
  seriesLimit: z.coerce.number().int().min(1).max(168).optional().openapi({
    description: 'Number of hourly time-series buckets to include (1–168, default 24).',
    example: 24,
  }),
});

const jsonSuccess = (description: string) => ({
  description,
  content: { 'application/json': { schema: SuccessResponseSchema } },
});

const jsonError = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});

// 1. Overall Stats
registry.registerPath({
  method: 'get',
  path: '/api/analytics/stats',
  tags: ['Analytics'],
  summary: 'Get aggregated API traffic statistics',
  description:
    'Returns total hits, error/success counts, error rate, weighted average latency, and unique service/endpoint counts. Automatically scoped to the authenticated user tenant; super_admin gets global metrics unless clientId is provided.',
  security: [{ bearerAuth: [] }],
  request: {
    query: baseAnalyticsQueryDoc,
  },
  responses: {
    200: jsonSuccess('Statistics retrieved successfully'),
    400: jsonError('Invalid query parameters or time range'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions or missing client association'),
    404: jsonError('Client not found'),
  },
});

// 2. Top Endpoints
registry.registerPath({
  method: 'get',
  path: '/api/analytics/top-endpoints',
  tags: ['Analytics'],
  summary: 'Get highest-traffic API endpoints',
  description:
    'Returns endpoints ranked by total hits descending, including error counts, error rate, and weighted average latency.',
  security: [{ bearerAuth: [] }],
  request: {
    query: topEndpointsQueryDoc,
  },
  responses: {
    200: jsonSuccess('Top endpoints retrieved successfully'),
    400: jsonError('Invalid query parameters or time range'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions or missing client association'),
    404: jsonError('Client not found'),
  },
});

// 3. Time Series
registry.registerPath({
  method: 'get',
  path: '/api/analytics/timeseries',
  tags: ['Analytics'],
  summary: 'Get hourly time-series endpoint metrics',
  description:
    'Returns hourly UTC metric buckets (totalHits, errorHits, errorRate, min/avg/max latency) ordered newest-first, optionally filtered by serviceName and endpoint.',
  security: [{ bearerAuth: [] }],
  request: {
    query: timeSeriesQueryDoc,
  },
  responses: {
    200: jsonSuccess('Time series retrieved successfully'),
    400: jsonError('Invalid query parameters or time range'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions or missing client association'),
    404: jsonError('Client not found'),
  },
});

// 4. Dashboard
registry.registerPath({
  method: 'get',
  path: '/api/analytics/dashboard',
  tags: ['Analytics'],
  summary: 'Get combined dashboard snapshot (stats, top endpoints, recent activity)',
  description:
    'Executes overall stats, top endpoints, and recent time-series queries concurrently. Returns partial results if one sub-query fails, or 503 if all sub-queries fail.',
  security: [{ bearerAuth: [] }],
  request: {
    query: dashboardQueryDoc,
  },
  responses: {
    200: jsonSuccess('Dashboard data retrieved successfully'),
    400: jsonError('Invalid query parameters or time range'),
    401: jsonError('Authentication required'),
    403: jsonError('Insufficient permissions or missing client association'),
    404: jsonError('Client not found'),
    503: jsonError('Analytics data temporarily unavailable'),
  },
});
