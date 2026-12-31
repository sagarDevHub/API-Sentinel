'use client';

import { Area, AreaChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { AlertTriangle, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AggregatedBucketPoint } from '@/lib/analytics';
import { formatCompactNumber, formatFullTimestamp } from '@/lib/format';

const trafficChartConfig = {
  totalHits: {
    label: 'Total Hits',
    color: '#38bdf8',
  },
  errorHits: {
    label: 'Error Hits',
    color: '#f43f5e',
  },
} satisfies ChartConfig;

const latencyChartConfig = {
  avgLatency: {
    label: 'Avg Latency (ms)',
    color: '#f59e0b',
  },
  maxLatency: {
    label: 'Peak Latency (ms)',
    color: '#a78bfa',
  },
} satisfies ChartConfig;

interface TrafficChartsProps {
  data: AggregatedBucketPoint[];
  isLoading: boolean;
  isTruncated: boolean;
  unavailable?: boolean;
}

export function TrafficCharts({
  data,
  isLoading,
  isTruncated,
  unavailable = false,
}: TrafficChartsProps) {
  return (
    <Card>
      <Tabs defaultValue="traffic">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Traffic &amp; Latency Trends</CardTitle>
            <CardDescription>
              Hourly buckets aggregated across active endpoints (local time)
              {isTruncated ? ' · showing latest 168 endpoint buckets' : ''}
            </CardDescription>
          </div>
          <TabsList>
            <TabsTrigger value="traffic">Requests</TabsTrigger>
            <TabsTrigger value="latency">Latency</TabsTrigger>
          </TabsList>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <Skeleton className="h-[300px] w-full rounded-md" />
          ) : unavailable ? (
            <div className="flex h-[300px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-amber-500/40 bg-amber-500/5 text-center">
              <AlertTriangle className="size-7 text-amber-400" />
              <p className="text-sm font-medium text-amber-300">
                Time-series metrics temporarily unavailable
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                The trend query failed during this request. Use Retry above to reload it.
              </p>
            </div>
          ) : data.length === 0 ? (
            <div className="flex h-[300px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border text-center">
              <BarChart3 className="size-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">No traffic in this window</p>
              <p className="max-w-sm text-xs text-muted-foreground">
                Send a request to <code className="font-mono">POST /api/hit</code> with an active
                API key or widen the time range.
              </p>
            </div>
          ) : (
            <>
              <TabsContent value="traffic" className="mt-0">
                <ChartContainer config={trafficChartConfig} className="h-[300px] w-full">
                  <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="fillTotalHits" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-totalHits)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--color-totalHits)" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="fillErrorHits" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-errorHits)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--color-errorHits)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.25} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={24}
                      padding={{ left: 12, right: 12 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={44}
                      allowDecimals={false}
                      tickFormatter={v => formatCompactNumber(Number(v))}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          indicator="dot"
                          labelFormatter={(label, payload) => {
                            const raw = payload?.[0]?.payload?.timeBucket;
                            return typeof raw === 'string'
                              ? formatFullTimestamp(raw)
                              : String(label ?? '');
                          }}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Area
                      type="monotone"
                      dataKey="totalHits"
                      stroke="var(--color-totalHits)"
                      fill="url(#fillTotalHits)"
                      strokeWidth={2}
                      dot={data.length <= 12}
                      animationDuration={350}
                    />
                    <Area
                      type="monotone"
                      dataKey="errorHits"
                      stroke="var(--color-errorHits)"
                      fill="url(#fillErrorHits)"
                      strokeWidth={2}
                      dot={data.length <= 12}
                      animationDuration={350}
                    />
                  </AreaChart>
                </ChartContainer>
              </TabsContent>

              <TabsContent value="latency" className="mt-0">
                <ChartContainer config={latencyChartConfig} className="h-[300px] w-full">
                  <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.25} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={24}
                      padding={{ left: 12, right: 12 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={52}
                      tickFormatter={v => `${Math.round(Number(v))}ms`}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          indicator="line"
                          labelFormatter={(label, payload) => {
                            const raw = payload?.[0]?.payload?.timeBucket;
                            return typeof raw === 'string'
                              ? formatFullTimestamp(raw)
                              : String(label ?? '');
                          }}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Line
                      type="monotone"
                      dataKey="avgLatency"
                      stroke="var(--color-avgLatency)"
                      strokeWidth={2}
                      dot={data.length <= 12}
                      animationDuration={350}
                    />
                    <Line
                      type="monotone"
                      dataKey="maxLatency"
                      stroke="var(--color-maxLatency)"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                      animationDuration={350}
                    />
                  </LineChart>
                </ChartContainer>
              </TabsContent>
            </>
          )}
        </CardContent>
      </Tabs>
    </Card>
  );
}
