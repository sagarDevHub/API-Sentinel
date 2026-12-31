'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { methodBadgeClass } from '@/lib/format';
import { cn } from '@/lib/utils';

interface SimPoint {
  tick: number;
  label: string;
  totalHits: number;
  errorHits: number;
  avgLatency: number;
}

interface SimLog {
  id: number;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  timeLabel: string;
}

const ROUTES: { method: SimLog['method']; endpoint: string; baseLatency: number }[] = [
  { method: 'GET', endpoint: '/api/v1/users/:id', baseLatency: 38 },
  { method: 'POST', endpoint: '/api/v1/orders', baseLatency: 92 },
  { method: 'GET', endpoint: '/api/v1/products', baseLatency: 46 },
  { method: 'PATCH', endpoint: '/api/v1/orders/:id', baseLatency: 118 },
  { method: 'DELETE', endpoint: '/api/v1/sessions/:id', baseLatency: 54 },
];

const INITIAL_BUCKETS: SimPoint[] = [
  { tick: 1, label: '00:01', totalHits: 24, errorHits: 0, avgLatency: 52 },
  { tick: 2, label: '00:02', totalHits: 29, errorHits: 1, avgLatency: 61 },
  { tick: 3, label: '00:03', totalHits: 27, errorHits: 0, avgLatency: 49 },
  { tick: 4, label: '00:04', totalHits: 36, errorHits: 1, avgLatency: 68 },
  { tick: 5, label: '00:05', totalHits: 31, errorHits: 0, avgLatency: 56 },
  { tick: 6, label: '00:06', totalHits: 42, errorHits: 2, avgLatency: 84 },
  { tick: 7, label: '00:07', totalHits: 38, errorHits: 1, avgLatency: 64 },
  { tick: 8, label: '00:08', totalHits: 44, errorHits: 1, avgLatency: 71 },
  { tick: 9, label: '00:09', totalHits: 49, errorHits: 2, avgLatency: 88 },
  { tick: 10, label: '00:10', totalHits: 41, errorHits: 0, avgLatency: 58 },
];

const INITIAL_LOGS: SimLog[] = [
  {
    id: 105,
    method: 'GET',
    endpoint: '/api/v1/users/:id',
    statusCode: 200,
    latencyMs: 41,
    timeLabel: '00:10',
  },
  {
    id: 104,
    method: 'POST',
    endpoint: '/api/v1/orders',
    statusCode: 201,
    latencyMs: 96,
    timeLabel: '00:10',
  },
  {
    id: 103,
    method: 'PATCH',
    endpoint: '/api/v1/orders/:id',
    statusCode: 500,
    latencyMs: 612,
    timeLabel: '00:09',
  },
  {
    id: 102,
    method: 'GET',
    endpoint: '/api/v1/products',
    statusCode: 200,
    latencyMs: 44,
    timeLabel: '00:09',
  },
  {
    id: 101,
    method: 'DELETE',
    endpoint: '/api/v1/sessions/:id',
    statusCode: 200,
    latencyMs: 53,
    timeLabel: '00:08',
  },
];

const simChartConfig = {
  totalHits: {
    label: 'Requests / tick',
    color: '#38bdf8',
  },
  errorHits: {
    label: '5xx / 4xx Errors',
    color: '#f43f5e',
  },
} satisfies ChartConfig;

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function formatTick(tick: number): string {
  const mins = Math.floor(tick / 60);
  const secs = tick % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveSimulator() {
  const isClient = useIsClient();
  const [points, setPoints] = useState<SimPoint[]>(INITIAL_BUCKETS);
  const [logs, setLogs] = useState<SimLog[]>(INITIAL_LOGS);
  const [isRunning, setIsRunning] = useState(true);
  const [spikeLeft, setSpikeLeft] = useState(0);

  const tickRef = useRef(10);
  const logIdRef = useRef(105);
  const spikeRef = useRef(0);

  function pushSample(mode: 'normal' | 'spike' | 'burst') {
    tickRef.current += 1;
    const tick = tickRef.current;
    const label = formatTick(tick);

    const route = ROUTES[Math.floor(Math.random() * ROUTES.length)];
    let totalHits: number;
    let errorHits: number;
    let avgLatency: number;
    let statusCode: number;
    let logLatency: number;

    if (mode === 'spike') {
      totalHits = 52 + Math.floor(Math.random() * 22);
      errorHits = 12 + Math.floor(Math.random() * 14);
      avgLatency = 410 + Math.floor(Math.random() * 340);
      statusCode = Math.random() < 0.8 ? 500 : 503;
      logLatency = 520 + Math.floor(Math.random() * 430);
    } else if (mode === 'burst') {
      totalHits = 78 + Math.floor(Math.random() * 28);
      errorHits = 2 + Math.floor(Math.random() * 4);
      avgLatency = 115 + Math.floor(Math.random() * 75);
      statusCode = route.method === 'POST' ? 201 : 200;
      logLatency = route.baseLatency + 45 + Math.floor(Math.random() * 65);
    } else {
      totalHits = 24 + Math.floor(Math.random() * 28);
      errorHits = Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 2) : 0;
      avgLatency = 46 + Math.floor(Math.random() * 42) + errorHits * 28;
      statusCode = errorHits > 0 && Math.random() < 0.5 ? 404 : route.method === 'POST' ? 201 : 200;
      logLatency =
        statusCode >= 400
          ? 180 + Math.floor(Math.random() * 190)
          : route.baseLatency + Math.floor(Math.random() * 36);
    }

    const nextPoint: SimPoint = { tick, label, totalHits, errorHits, avgLatency };
    logIdRef.current += 1;
    const nextLog: SimLog = {
      id: logIdRef.current,
      method: route.method,
      endpoint: route.endpoint,
      statusCode,
      latencyMs: logLatency,
      timeLabel: label,
    };

    setPoints(prev => [...prev.slice(-15), nextPoint]);
    setLogs(prev => [nextLog, ...prev.slice(0, 4)]);
  }

  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      if (spikeRef.current > 0) {
        spikeRef.current -= 1;
        setSpikeLeft(spikeRef.current);
        pushSample('spike');
      } else {
        pushSample('normal');
      }
    }, 1600);
    return () => clearInterval(timer);
  }, [isRunning]);

  function handleInjectSpike() {
    spikeRef.current = 3;
    setSpikeLeft(3);
    pushSample('spike');
  }

  function handleTrafficBurst() {
    pushSample('burst');
  }

  function handleReset() {
    spikeRef.current = 0;
    tickRef.current = 10;
    logIdRef.current = 105;
    setSpikeLeft(0);
    setPoints(INITIAL_BUCKETS);
    setLogs(INITIAL_LOGS);
  }

  const summary = useMemo(() => {
    const total = points.reduce((sum, p) => sum + p.totalHits, 0);
    const errors = points.reduce((sum, p) => sum + p.errorHits, 0);
    const weightedLat = points.reduce((sum, p) => sum + p.avgLatency * p.totalHits, 0);
    const errorRate = total > 0 ? (errors / total) * 100 : 0;
    const avgLatency = total > 0 ? Math.round(weightedLat / total) : 0;
    const latestErrorRate =
      points.length > 0 && points[points.length - 1].totalHits > 0
        ? (points[points.length - 1].errorHits / points[points.length - 1].totalHits) * 100
        : 0;
    const status =
      latestErrorRate >= 15 || errorRate >= 10
        ? 'Incident'
        : latestErrorRate >= 5 || errorRate >= 4
          ? 'Degraded'
          : 'Healthy';

    return { total, errors, errorRate, avgLatency, status };
  }, [points]);

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-zinc-950/90 shadow-2xl shadow-sky-950/20">
      {/* Window Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-zinc-900/80 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-rose-500/80" />
            <span className="size-2.5 rounded-full bg-amber-400/80" />
            <span className="size-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <span className="rounded bg-background/80 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            routewatch / live-sandbox
          </span>
          <Badge
            variant="outline"
            className={cn(
              'text-[10px] font-medium',
              summary.status === 'Incident'
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                : summary.status === 'Degraded'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            )}
          >
            <span
              className={cn(
                'mr-1.5 inline-block size-1.5 rounded-full',
                summary.status === 'Incident'
                  ? 'animate-ping bg-rose-400'
                  : summary.status === 'Degraded'
                    ? 'bg-amber-400'
                    : isRunning
                      ? 'animate-pulse bg-emerald-400'
                      : 'bg-emerald-400'
              )}
            />
            {summary.status}
          </Badge>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => setIsRunning(prev => !prev)}
          >
            {isRunning ? (
              <>
                <Pause className="mr-1.5 size-3" />
                Pause
              </>
            ) : (
              <>
                <Play className="mr-1.5 size-3" />
                Resume
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 border-sky-500/35 px-2.5 text-xs text-sky-300 hover:bg-sky-500/10"
            onClick={handleTrafficBurst}
          >
            <Zap className="mr-1.5 size-3" />
            Traffic burst
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 border-rose-500/35 px-2.5 text-xs text-rose-300 hover:bg-rose-500/10"
            onClick={handleInjectSpike}
          >
            <AlertTriangle className="mr-1.5 size-3" />
            {spikeLeft > 0 ? `Spike active (${spikeLeft})` : 'Inject 500 spike'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={handleReset}
            aria-label="Reset simulation"
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Mini KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-border/60 border-b border-border/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Total Hits</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-foreground">{summary.total}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Error Rate</p>
          <p
            className={cn(
              'mt-0.5 font-mono text-lg font-semibold',
              summary.errorRate >= 10
                ? 'text-rose-400'
                : summary.errorRate >= 4
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            )}
          >
            {summary.errorRate.toFixed(1)}%
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Avg Latency</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-amber-300">
            {summary.avgLatency} ms
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Queue State</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-sky-300">
            {isRunning ? 'Streaming' : 'Paused'}
          </p>
        </div>
      </div>

      {/* Chart + Live Feed */}
      <div className="grid gap-0 lg:grid-cols-5">
        <div className="p-4 lg:col-span-3 lg:border-r lg:border-border/80">
          {isClient ? (
            <ChartContainer config={simChartConfig} className="h-[220px] w-full">
              <AreaChart data={points} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="simFillTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-totalHits)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--color-totalHits)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="simFillErrors" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-errorHits)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--color-errorHits)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.2} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={6}
                  minTickGap={22}
                  padding={{ left: 8, right: 8 }}
                />
                <YAxis tickLine={false} axisLine={false} width={38} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent indicator="dot" />} />
                <Area
                  type="monotone"
                  dataKey="totalHits"
                  stroke="var(--color-totalHits)"
                  fill="url(#simFillTotal)"
                  strokeWidth={2}
                  animationDuration={280}
                />
                <Area
                  type="monotone"
                  dataKey="errorHits"
                  stroke="var(--color-errorHits)"
                  fill="url(#simFillErrors)"
                  strokeWidth={2}
                  animationDuration={280}
                />
              </AreaChart>
            </ChartContainer>
          ) : (
            <div className="h-[220px] w-full animate-pulse rounded-md bg-muted/30" />
          )}
        </div>

        {/* Live Request Feed */}
        <div className="border-t border-border/80 p-4 lg:col-span-2 lg:border-t-0">
          <div className="mb-2.5 flex items-center justify-between text-[11px] uppercase tracking-wider text-muted-foreground">
            <span>Recent Ingest Events</span>
            <span className="font-mono">POST /api/hit</span>
          </div>
          <div className="space-y-1.5 font-mono text-xs">
            {logs.map(entry => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-2.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      'shrink-0 px-1.5 py-0 text-[10px] font-semibold',
                      methodBadgeClass(entry.method)
                    )}
                  >
                    {entry.method}
                  </Badge>
                  <span className="truncate text-zinc-200">{entry.endpoint}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                      entry.statusCode >= 500
                        ? 'bg-rose-500/15 text-rose-400'
                        : entry.statusCode >= 400
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-emerald-500/15 text-emerald-400'
                    )}
                  >
                    {entry.statusCode}
                  </span>
                  <span className="w-12 text-right text-muted-foreground">{entry.latencyMs}ms</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-border/60 bg-zinc-900/50 px-4 py-2 text-center text-[11px] text-muted-foreground">
        Interactive browser simulation — sign in to connect real API keys and live Postgres metrics.
      </div>
    </div>
  );
}
