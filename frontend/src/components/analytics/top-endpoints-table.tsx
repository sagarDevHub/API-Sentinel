'use client';

import { AlertTriangle, Route } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatLatency, formatNumber, formatPercent, methodBadgeClass } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TopEndpoint } from '@/types/api';

interface TopEndpointsTableProps {
  endpoints: TopEndpoint[];
  isLoading: boolean;
  unavailable?: boolean;
}

export function TopEndpointsTable({
  endpoints,
  isLoading,
  unavailable = false,
}: TopEndpointsTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Top Endpoints</CardTitle>
        <CardDescription>Highest-volume routes in the selected window</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-11 w-full rounded-md" />
            ))}
          </div>
        ) : unavailable ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-amber-500/40 bg-amber-500/5 py-12 text-center">
            <AlertTriangle className="size-7 text-amber-400" />
            <p className="text-sm font-medium text-amber-300">
              Top endpoints temporarily unavailable
            </p>
            <p className="text-xs text-muted-foreground">
              The endpoint breakdown query failed during this request. Use Retry above.
            </p>
          </div>
        ) : endpoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-12 text-center">
            <Route className="size-7 text-muted-foreground/60" />
            <p className="text-sm font-medium">No endpoints recorded yet</p>
            <p className="text-xs text-muted-foreground">
              Once hits pass through the consumer into Postgres, top routes appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[90px]">Method</TableHead>
                  <TableHead>Endpoint</TableHead>
                  <TableHead className="text-right">Hits</TableHead>
                  <TableHead className="text-right">Error Rate</TableHead>
                  <TableHead className="text-right">Avg Latency</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {endpoints.map(item => {
                  const rowKey = `${item.serviceName}:${item.method}:${item.endpoint}`;
                  const errTone =
                    item.errorRate >= 5
                      ? 'text-rose-400 font-medium'
                      : item.errorRate >= 1
                        ? 'text-amber-400'
                        : 'text-muted-foreground';

                  return (
                    <TableRow key={rowKey}>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            'font-mono text-[11px] font-semibold uppercase',
                            methodBadgeClass(item.method)
                          )}
                        >
                          {item.method}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-[240px]">
                        <div className="font-mono text-sm text-foreground">{item.endpoint}</div>
                        <div className="text-xs text-muted-foreground">{item.serviceName}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatNumber(item.totalHits)}
                      </TableCell>
                      <TableCell className={cn('text-right font-mono text-sm', errTone)}>
                        {formatPercent(item.errorRate)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatLatency(item.avgLatency)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
