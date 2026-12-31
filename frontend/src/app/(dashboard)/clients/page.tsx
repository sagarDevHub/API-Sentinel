'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, Plus, Search, ServerCrash } from 'lucide-react';
import { CreateClientDialog } from '@/components/clients/create-client-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatApiErrorMessage } from '@/lib/api-client';
import { useCurrentUser } from '@/lib/auth';
import { useClients } from '@/lib/clients';
import { formatFullTimestamp } from '@/lib/format';

export default function ClientsPage() {
  const { data: user } = useCurrentUser();
  const isSuperAdmin = user?.role === 'super_admin';

  const clientsQuery = useClients(true);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    const list = clientsQuery.data ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      c =>
        c.name.toLowerCase().includes(term) ||
        (c.email ?? '').toLowerCase().includes(term) ||
        (c.slug ?? '').toLowerCase().includes(term) ||
        c._id.toLowerCase().includes(term)
    );
  }, [clientsQuery.data, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clients &amp; API Keys</h1>
          <p className="text-sm text-muted-foreground">
            Manage tenant organizations, settings, direct users, and ingest keys.
          </p>
        </div>
        {isSuperAdmin && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 size-4" />
            New client
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Tenants</CardTitle>
            <CardDescription>
              {isSuperAdmin
                ? 'All registered RouteWatch tenant organizations'
                : 'Your assigned tenant workspace'}
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Search name, email, or ID..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </CardHeader>

        <CardContent>
          {clientsQuery.isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : clientsQuery.isError ? (
            <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4">
              <div className="flex items-center gap-3 text-sm text-destructive">
                <ServerCrash className="size-4 shrink-0" />
                <span>{formatApiErrorMessage(clientsQuery.error)}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => clientsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-12 text-center">
              <Building2 className="size-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">
                {search.trim() ? 'No matching clients' : 'No clients yet'}
              </p>
              <p className="text-xs text-muted-foreground">
                {isSuperAdmin
                  ? 'Create your first tenant organization to start generating API keys.'
                  : 'Ask a Super Admin to assign your account to a client.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Organization</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Retention</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Manage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(client => (
                    <TableRow key={client._id}>
                      <TableCell>
                        <div className="font-medium text-foreground">{client.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {client.email || client.slug || client._id}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            client.isActive
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                              : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                          }
                        >
                          {client.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {client.settings?.dataRetentionDays
                          ? `${client.settings.dataRetentionDays}d`
                          : '—'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {client.createdAt ? formatFullTimestamp(client.createdAt) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href={`/clients/${client._id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                        >
                          Open
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {isSuperAdmin && <CreateClientDialog open={createOpen} onOpenChange={setCreateOpen} />}
    </div>
  );
}
