'use client';

import { Activity, AlertTriangle, Clock, Layers } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCompactNumber, formatLatency, formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OverallStats } from '@/types/api';

interface KpiCardsProps {
  stats: OverallStats | null;
  isLoading: boolean;
  unavailable?: boolean;
}

export function KpiCards({ stats, isLoading, unavailable = false }: KpiCardsProps) {
  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-4 rounded" />
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3.5 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const totalHits = stats?.totalHits ?? 0;
  const successHits = stats?.successHits ?? 0;
  const errorHits = stats?.errorHits ?? 0;
  const errorRate = stats?.errorRate ?? 0;
  const avgLatency = stats?.avgLatency ?? 0;
  const uniqueServices = stats?.uniqueServices ?? 0;
  const uniqueEndpoints = stats?.uniqueEndpoints ?? 0;

  const errorTone = unavailable
    ? 'text-muted-foreground'
    : errorRate >= 5
      ? 'text-rose-400'
      : errorRate >= 1
        ? 'text-amber-400'
        : 'text-emerald-400';

  const latencyTone = unavailable
    ? 'text-muted-foreground'
    : avgLatency >= 1000
      ? 'text-rose-400'
      : avgLatency >= 300
        ? 'text-amber-400'
        : 'text-foreground';

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Total Requests
          </CardTitle>
          <Activity className="size-4 text-sky-400" />
        </CardHeader>
        <CardContent>
          <div
            className="text-2xl font-bold tracking-tight"
            title={unavailable ? 'Unavailable' : formatNumber(totalHits)}
          >
            {unavailable ? '—' : formatCompactNumber(totalHits)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {unavailable ? 'Summary query unavailable' : `${formatNumber(successHits)} succeeded`}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Error Rate</CardTitle>
          <AlertTriangle className={cn('size-4', errorTone)} />
        </CardHeader>
        <CardContent>
          <div className={cn('text-2xl font-bold tracking-tight', errorTone)}>
            {unavailable ? '—' : formatPercent(errorRate)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {unavailable
              ? 'Summary query unavailable'
              : `${formatNumber(errorHits)} failed requests`}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Avg Latency</CardTitle>
          <Clock className="size-4 text-amber-400" />
        </CardHeader>
        <CardContent>
          <div className={cn('text-2xl font-bold tracking-tight', latencyTone)}>
            {unavailable ? '—' : formatLatency(avgLatency)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {unavailable ? 'Summary query unavailable' : 'Weighted across active buckets'}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Active Coverage
          </CardTitle>
          <Layers className="size-4 text-emerald-400" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold tracking-tight">
            {unavailable ? '—' : formatNumber(uniqueEndpoints)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {unavailable
              ? 'Summary query unavailable'
              : `Endpoints across ${formatNumber(uniqueServices)} ${uniqueServices === 1 ? 'service' : 'services'}`}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
