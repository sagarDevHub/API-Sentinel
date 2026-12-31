'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch, buildQueryString } from '@/lib/api-client';
import { formatBucketTick } from '@/lib/format';
import type {
  ClientTenant,
  DashboardSnapshot,
  OverallStats,
  TimeSeriesPoint,
  TopEndpoint,
} from '@/types/api';

export type TimeRangePreset = '1h' | '24h' | '7d' | '30d';

export const TIME_RANGE_OPTIONS: { value: TimeRangePreset; label: string; hours: number }[] = [
  { value: '1h', label: 'Last 1 hour', hours: 1 },
  { value: '24h', label: 'Last 24 hours', hours: 24 },
  { value: '7d', label: 'Last 7 days', hours: 24 * 7 },
  { value: '30d', label: 'Last 30 days', hours: 24 * 30 },
];

export const TIME_RANGE_LABELS: Record<TimeRangePreset, string> = {
  '1h': 'Last 1 hour',
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
};

export interface AggregatedBucketPoint {
  timeBucket: string;
  label: string;
  totalHits: number;
  errorHits: number;
  successHits: number;
  errorRate: number;
  avgLatency: number;
  minLatency: number;
  maxLatency: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function computeRangeBounds(preset: TimeRangePreset): { startTime: string; endTime: string } {
  const option = TIME_RANGE_OPTIONS.find(o => o.value === preset) ?? TIME_RANGE_OPTIONS[1];
  const end = new Date();
  const start = new Date(end.getTime() - option.hours * 60 * 60 * 1000);
  return {
    startTime: start.toISOString(),
    endTime: end.toISOString(),
  };
}

function normalizeClientList(raw: unknown): ClientTenant[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (isRecord(raw)) {
    if (Array.isArray(raw.clients)) list = raw.clients;
    else if (Array.isArray(raw.items)) list = raw.items;
    else if (Array.isArray(raw.data)) list = raw.data;
  }

  return list
    .filter(isRecord)
    .map(item => {
      const idVal = item._id ?? item.id ?? '';
      return {
        _id: String(idVal),
        id: String(idVal),
        name: typeof item.name === 'string' ? item.name : 'Unnamed Client',
        slug: typeof item.slug === 'string' ? item.slug : '',
        isActive: typeof item.isActive === 'boolean' ? item.isActive : true,
        settings: isRecord(item.settings) ? (item.settings as ClientTenant['settings']) : undefined,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : undefined,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
      };
    })
    .filter(client => client._id.length > 0);
}

function normalizeDashboardSnapshot(raw: unknown): DashboardSnapshot {
  if (!isRecord(raw)) {
    return { stats: null, topEndpoints: [], timeSeries: [] };
  }

  const stats = isRecord(raw.stats) ? (raw.stats as unknown as OverallStats) : null;
  const topEndpoints = Array.isArray(raw.topEndpoints) ? (raw.topEndpoints as TopEndpoint[]) : [];
  const rawSeries = Array.isArray(raw.recentActivity)
    ? raw.recentActivity
    : Array.isArray(raw.timeSeries)
      ? raw.timeSeries
      : [];
  const partial = raw.partial === true;
  const failedSections = Array.isArray(raw.failedSections)
    ? raw.failedSections.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    stats,
    topEndpoints,
    timeSeries: rawSeries as TimeSeriesPoint[],
    partial,
    failedSections,
  };
}

export function aggregateTimeSeriesByBucket(
  points: TimeSeriesPoint[] | null,
  range: TimeRangePreset
): AggregatedBucketPoint[] {
  if (!points || points.length === 0) return [];

  const buckets = new Map<
    string,
    {
      totalHits: number;
      errorHits: number;
      weightedLatencySum: number;
      minLatency: number;
      maxLatency: number;
    }
  >();

  for (const point of points) {
    const key = point.timeBucket;
    const hits = Number(point.totalHits) || 0;
    const errors = Number(point.errorHits) || 0;
    const avgLat = Number(point.avgLatency) || 0;
    const minLat = Number(point.minLatency) || 0;
    const maxLat = Number(point.maxLatency) || 0;

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        totalHits: hits,
        errorHits: errors,
        weightedLatencySum: avgLat * hits,
        minLatency: minLat,
        maxLatency: maxLat,
      });
    } else {
      existing.totalHits += hits;
      existing.errorHits += errors;
      existing.weightedLatencySum += avgLat * hits;
      existing.minLatency =
        existing.minLatency > 0 && minLat > 0
          ? Math.min(existing.minLatency, minLat)
          : Math.max(existing.minLatency, minLat);
      existing.maxLatency = Math.max(existing.maxLatency, maxLat);
    }
  }

  const includeDate = range === '7d' || range === '30d';

  return Array.from(buckets.entries())
    .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
    .map(([timeBucket, agg]) => {
      const errorRate = agg.totalHits > 0 ? (agg.errorHits / agg.totalHits) * 100 : 0;
      const avgLatency = agg.totalHits > 0 ? agg.weightedLatencySum / agg.totalHits : 0;
      return {
        timeBucket,
        label: formatBucketTick(timeBucket, includeDate),
        totalHits: agg.totalHits,
        errorHits: agg.errorHits,
        successHits: Math.max(0, agg.totalHits - agg.errorHits),
        errorRate: Math.round(errorRate * 100) / 100,
        avgLatency: Math.round(avgLatency * 100) / 100,
        minLatency: Math.round(agg.minLatency * 100) / 100,
        maxLatency: Math.round(agg.maxLatency * 100) / 100,
      };
    });
}

export const analyticsApi = {
  getDashboard: async (params: {
    clientId?: string | null;
    range: TimeRangePreset;
    topLimit?: number;
    seriesLimit?: number;
  }): Promise<DashboardSnapshot> => {
    const { startTime, endTime } = computeRangeBounds(params.range);
    const qs = buildQueryString({
      clientId: params.clientId || undefined,
      startTime,
      endTime,
      topLimit: params.topLimit ?? 10,
      seriesLimit: params.seriesLimit ?? 168,
    });
    const raw = await apiFetch<unknown>(`/api/analytics/dashboard${qs}`);
    return normalizeDashboardSnapshot(raw);
  },

  listClients: async (): Promise<ClientTenant[]> => {
    const raw = await apiFetch<unknown>('/api/clients');
    return normalizeClientList(raw);
  },
};

export function useDashboard(options: {
  clientId?: string | null;
  range: TimeRangePreset;
  refetchInterval?: number | false;
}) {
  return useQuery({
    queryKey: ['analytics', 'dashboard', options.clientId ?? 'all', options.range],
    queryFn: () =>
      analyticsApi.getDashboard({
        clientId: options.clientId,
        range: options.range,
        topLimit: 10,
        seriesLimit: 168,
      }),
    refetchInterval: options.refetchInterval ?? false,
    staleTime: 15_000,
  });
}

export function useTenantList(enabled: boolean) {
  return useQuery({
    queryKey: ['clients', 'list'],
    queryFn: analyticsApi.listClients,
    enabled,
    staleTime: 60_000,
  });
}
