import { z } from 'zod';
import AppError from '../../../shared/utils/AppError.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

const dateInputSchema = z.preprocess(
  val => {
    if (val === undefined || val === null || val === '') return undefined;
    const raw = String(val).trim();
    if (/^\d+$/.test(raw)) {
      return new Date(Number(raw));
    }
    return new Date(raw);
  },
  z.date({ message: 'Invalid date format. Use ISO-8601 string or epoch milliseconds.' }).optional()
);

const baseQuerySchema = z.object({
  clientId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid clientId format').optional(),
  startTime: dateInputSchema,
  endTime: dateInputSchema,
});

export const statsQuerySchema = baseQuerySchema;

export const topEndpointsQuerySchema = baseQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const timeSeriesQuerySchema = baseQuerySchema.extend({
  serviceName: z.string().trim().min(1).max(255).optional(),
  endpoint: z.string().trim().min(1).max(500).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const dashboardQuerySchema = baseQuerySchema.extend({
  topLimit: z.coerce.number().int().min(1).max(20).default(5),
  seriesLimit: z.coerce.number().int().min(1).max(168).default(24),
});

export type StatsQuery = z.infer<typeof statsQuerySchema>;
export type TopEndpointsQuery = z.infer<typeof topEndpointsQuerySchema>;
export type TimeSeriesQuery = z.infer<typeof timeSeriesQuerySchema>;
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export interface ResolvedTimeRange {
  startTime: Date;
  endTime: Date;
  bucketStartTime: Date;
}

export function parseQuery<T extends z.ZodTypeAny>(schema: T, rawQuery: unknown): z.infer<T> {
  const result = schema.safeParse(rawQuery);
  if (!result.success) {
    const details = result.error.issues
      .map(issue => `${issue.path.join('.') || 'query'}: ${issue.message}`)
      .join('; ');
    throw new AppError(`Invalid query parameters: ${details}`, 400);
  }
  return result.data;
}

export function resolveTimeRange(
  startInput?: Date,
  endInput?: Date,
  defaultWindowHours = 24
): ResolvedTimeRange {
  const endTime = endInput ? new Date(endInput.getTime()) : new Date();
  const startTime = startInput
    ? new Date(startInput.getTime())
    : new Date(endTime.getTime() - defaultWindowHours * 60 * 60 * 1000);

  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    throw new AppError('Invalid time format', 400);
  }

  if (startTime.getTime() > endTime.getTime()) {
    throw new AppError('Invalid time range: startTime must be before endTime', 400);
  }

  if (endTime.getTime() - startTime.getTime() > MAX_RANGE_MS) {
    throw new AppError('Time range cannot exceed 90 days', 400);
  }

  // Align start boundary to UTC hour start so the active hourly bucket is included
  const bucketStartTime = new Date(startTime.getTime());
  bucketStartTime.setUTCMinutes(0, 0, 0);

  return { startTime, endTime, bucketStartTime };
}
