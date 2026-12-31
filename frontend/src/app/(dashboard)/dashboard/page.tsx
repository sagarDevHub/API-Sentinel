'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Building2, RefreshCw, ServerCrash } from 'lucide-react';
import { KpiCards } from '@/components/analytics/kpi-cards';
import { TopEndpointsTable } from '@/components/analytics/top-endpoints-table';
import { TrafficCharts } from '@/components/analytics/traffic-charts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  TIME_RANGE_LABELS,
  TIME_RANGE_OPTIONS,
  aggregateTimeSeriesByBucket,
  useDashboard,
  useTenantList,
  type TimeRangePreset,
} from '@/lib/analytics';
import { formatApiErrorMessage } from '@/lib/api-client';
import { useCurrentUser } from '@/lib/auth';
import { formatFullTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';

const SECTION_LABELS: Record<string, string> = {
  stats: 'KPI Summary',
  topEndpoints: 'Top Endpoints',
  recentActivity: 'Traffic & Latency Trends',
  timeSeries: 'Traffic & Latency Trends',
};

export default function DashboardPage() {
  const { data: user } = useCurrentUser();
  const isSuperAdmin = user?.role === 'super_admin';

  const [range, setRange] = useState<TimeRangePreset>('24h');
  const [selectedClientId, setSelectedClientId] = useState<string>('all');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);

  const clientsQuery = useTenantList(isSuperAdmin);
  const clients = useMemo(() => clientsQuery.data ?? [], [clientsQuery.data]);

  const effectiveClientId =
    isSuperAdmin && selectedClientId !== 'all' ? selectedClientId : undefined;

  const dashboardQuery = useDashboard({
    clientId: effectiveClientId,
    range,
    refetchInterval: autoRefresh ? 30_000 : false,
  });

  const failedSections = useMemo(
    () => dashboardQuery.data?.failedSections ?? [],
    [dashboardQuery.data?.failedSections]
  );
  const failedSet = useMemo(() => new Set(failedSections), [failedSections]);
  const showPartialBanner = Boolean(dashboardQuery.data?.partial && failedSections.length > 0);
  const failedLabels = useMemo(
    () => Array.from(new Set(failedSections.map(key => SECTION_LABELS[key] ?? key))),
    [failedSections]
  );

  const chartData = useMemo(
    () => aggregateTimeSeriesByBucket(dashboardQuery.data?.timeSeries ?? null, range),
    [dashboardQuery.data?.timeSeries, range]
  );

  const selectedTenantLabel = useMemo(() => {
    if (selectedClientId === 'all') return 'All tenants';
    return clients.find(c => c._id === selectedClientId)?.name ?? 'Selected tenant';
  }, [selectedClientId, clients]);

  const isTruncated = (dashboardQuery.data?.timeSeries?.length ?? 0) >= 168;
  const timeRange = dashboardQuery.data?.stats?.timeRange;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-sm text-muted-foreground">
            {timeRange
              ? `${formatFullTimestamp(timeRange.start)} — ${formatFullTimestamp(timeRange.end)}`
              : 'Live API hit volume, error rate, and latency'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <Select
              value={selectedClientId}
              onValueChange={val => {
                if (val) setSelectedClientId(val);
              }}
            >
              <SelectTrigger className="w-[190px] bg-card">
                <Building2 className="mr-2 size-4 shrink-0 text-muted-foreground" />
                <SelectValue>{selectedTenantLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tenants</SelectItem>
                {clients.map(client => (
                  <SelectItem key={client._id} value={client._id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select
            value={range}
            onValueChange={val => {
              if (val) setRange(val as TimeRangePreset);
            }}
          >
            <SelectTrigger className="w-[155px] bg-card">
              <SelectValue>{TIME_RANGE_LABELS[range]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TIME_RANGE_OPTIONS.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant={autoRefresh ? 'default' : 'outline'}
            size="sm"
            onClick={() => setAutoRefresh(prev => !prev)}
          >
            {autoRefresh ? 'Auto: 30s' : 'Auto: Off'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => dashboardQuery.refetch()}
            disabled={dashboardQuery.isFetching}
          >
            <RefreshCw
              className={cn('mr-2 size-3.5', dashboardQuery.isFetching && 'animate-spin')}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* Full Error Banner */}
      {dashboardQuery.isError && (
        <Card className="border-destructive/40 bg-destructive/10">
          <CardContent className="flex flex-col items-start justify-between gap-3 py-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ServerCrash className="mt-0.5 size-5 shrink-0 text-destructive" />
              <div>
                <p className="text-sm font-medium text-destructive">Failed to load analytics</p>
                <p className="text-xs text-muted-foreground">
                  {formatApiErrorMessage(dashboardQuery.error)}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => dashboardQuery.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Partial Failure Warning Banner */}
      {!dashboardQuery.isError && showPartialBanner && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium text-amber-300">Partial analytics data loaded</p>
              <p className="text-xs text-amber-200/80">
                Could not load: {failedLabels.join(', ')}. Other sections are up to date.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => dashboardQuery.refetch()}
            disabled={dashboardQuery.isFetching}
            className="border-amber-500/40 hover:bg-amber-500/15"
          >
            <RefreshCw
              className={cn('mr-1.5 size-3.5', dashboardQuery.isFetching && 'animate-spin')}
            />
            Retry
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <KpiCards
        stats={dashboardQuery.data?.stats ?? null}
        isLoading={dashboardQuery.isLoading}
        unavailable={failedSet.has('stats')}
      />

      {/* Traffic & Latency Charts */}
      <TrafficCharts
        data={chartData}
        isLoading={dashboardQuery.isLoading}
        isTruncated={isTruncated}
        unavailable={failedSet.has('recentActivity') || failedSet.has('timeSeries')}
      />

      {/* Top Endpoints Table */}
      <TopEndpointsTable
        endpoints={dashboardQuery.data?.topEndpoints ?? []}
        isLoading={dashboardQuery.isLoading}
        unavailable={failedSet.has('topEndpoints')}
      />
    </div>
  );
}
