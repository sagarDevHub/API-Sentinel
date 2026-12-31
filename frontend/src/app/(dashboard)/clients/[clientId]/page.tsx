'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Ban, Eye, KeyRound, Loader2, Plus, ServerCrash, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { CreateApiKeyDialog } from '@/components/clients/create-api-key-dialog';
import { IntegrationSnippets } from '@/components/integrate/code-snippet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatApiErrorMessage } from '@/lib/api-client';
import { canManageTenant, useCurrentUser } from '@/lib/auth';
import {
  useClient,
  useClientKeys,
  useCreateClientUser,
  useRevokeApiKey,
  useUpdateClient,
} from '@/lib/clients';
import { formatFullTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ApiKeyItem, ClientTenant } from '@/types/api';

type KeyTabFilter = 'active' | 'revoked' | 'all';

function keyStatusClass(status: ApiKeyItem['status']): string {
  switch (status) {
    case 'active':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    case 'expired':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-400';
    default:
      return 'border-rose-500/30 bg-rose-500/10 text-rose-400';
  }
}

function TenantSettingsForm({ client, canEdit }: { client: ClientTenant; canEdit: boolean }) {
  const updateClient = useUpdateClient(client._id);

  const [name, setName] = useState(client.name);
  const [email, setEmail] = useState(client.email ?? '');
  const [website, setWebsite] = useState(client.website ?? '');
  const [description, setDescription] = useState(client.description ?? '');
  const [isActive, setIsActive] = useState(client.isActive);
  const [retentionDays, setRetentionDays] = useState(
    String(client.settings?.dataRetentionDays ?? 30)
  );
  const [timeZone, setTimeZone] = useState(client.settings?.timeZone ?? 'UTC');
  const [alertsEnabled, setAlertsEnabled] = useState(client.settings?.alertsEnabled ?? true);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const parsedRetention = Number.parseInt(retentionDays, 10);
    if (Number.isNaN(parsedRetention) || parsedRetention < 7 || parsedRetention > 365) {
      setError('Data retention must be between 7 and 365 days.');
      return;
    }

    try {
      await updateClient.mutateAsync({
        name: name.trim(),
        email: email.trim() || undefined,
        website: website.trim(),
        description: description.trim(),
        isActive,
        settings: {
          dataRetentionDays: parsedRetention,
          timeZone: timeZone.trim() || 'UTC',
          alertsEnabled,
        },
      });
      toast.success('Client settings saved');
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Failed to update client.'));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tenant Settings</CardTitle>
        <CardDescription>
          Update contact metadata, status, and telemetry retention preferences.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="max-w-2xl space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Organization name</Label>
              <Input
                id="edit-name"
                value={name}
                onChange={e => setName(e.target.value)}
                disabled={!canEdit || updateClient.isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                disabled={!canEdit || updateClient.isPending}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-website">Website</Label>
            <Input
              id="edit-website"
              type="url"
              placeholder="https://example.com"
              value={website}
              onChange={e => setWebsite(e.target.value)}
              disabled={!canEdit || updateClient.isPending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-desc">Description</Label>
            <textarea
              id="edit-desc"
              rows={2}
              maxLength={300}
              value={description}
              onChange={e => setDescription(e.target.value)}
              disabled={!canEdit || updateClient.isPending}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-retention">Retention (days)</Label>
              <Input
                id="edit-retention"
                type="number"
                min={7}
                max={365}
                value={retentionDays}
                onChange={e => setRetentionDays(e.target.value)}
                disabled={!canEdit || updateClient.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-tz">Time zone</Label>
              <Input
                id="edit-tz"
                value={timeZone}
                onChange={e => setTimeZone(e.target.value)}
                disabled={!canEdit || updateClient.isPending}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-sm text-muted-foreground">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isActive}
                onChange={e => setIsActive(e.target.checked)}
                disabled={!canEdit || updateClient.isPending}
                className="size-4 accent-emerald-500"
              />
              Tenant active
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={alertsEnabled}
                onChange={e => setAlertsEnabled(e.target.checked)}
                disabled={!canEdit || updateClient.isPending}
                className="size-4 accent-sky-500"
              />
              Alerts enabled
            </label>
          </div>

          {canEdit && (
            <div className="pt-2">
              <Button type="submit" disabled={updateClient.isPending}>
                {updateClient.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save changes
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

export default function ClientDetailPage() {
  const params = useParams<{ clientId: string }>();
  const clientId = params?.clientId ?? '';

  const { data: user } = useCurrentUser();
  const canManage = canManageTenant(user?.role);

  const clientQuery = useClient(clientId);
  const keysQuery = useClientKeys(clientId);
  const revokeKey = useRevokeApiKey(clientId);
  const createUser = useCreateClientUser(clientId);

  const [keyTab, setKeyTab] = useState<KeyTabFilter>('active');
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [inspectedKey, setInspectedKey] = useState<ApiKeyItem | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyItem | null>(null);

  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'client_admin' | 'client_viewer'>('client_viewer');
  const [userError, setUserError] = useState<string | null>(null);

  const allKeys = useMemo(() => keysQuery.data ?? [], [keysQuery.data]);
  const counts = useMemo(() => {
    const active = allKeys.filter(k => k.status === 'active').length;
    const revoked = allKeys.filter(k => k.status !== 'active').length;
    return { active, revoked, all: allKeys.length };
  }, [allKeys]);

  const visibleKeys = useMemo(() => {
    if (keyTab === 'active') return allKeys.filter(k => k.status === 'active');
    if (keyTab === 'revoked') return allKeys.filter(k => k.status !== 'active');
    return allKeys;
  }, [allKeys, keyTab]);

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    try {
      await revokeKey.mutateAsync(revokeTarget.keyId);
      toast.success(`Revoked "${revokeTarget.name}"`);
      setRevokeTarget(null);
      if (inspectedKey?.keyId === revokeTarget.keyId) {
        setInspectedKey(null);
      }
    } catch (err) {
      toast.error(formatApiErrorMessage(err, 'Failed to revoke API key.'));
    }
  }

  async function handleAddUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUserError(null);

    try {
      await createUser.mutateAsync({
        username: newUsername.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: newRole,
      });
      toast.success(`Created user "${newUsername.trim()}"`);
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('client_viewer');
      setAddUserOpen(false);
    } catch (err) {
      setUserError(formatApiErrorMessage(err, 'Failed to create user.'));
    }
  }

  if (clientQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (clientQuery.isError || !clientQuery.data) {
    return (
      <Card className="border-destructive/40 bg-destructive/10">
        <CardContent className="flex items-center justify-between gap-3 py-6">
          <div className="flex items-center gap-3 text-sm text-destructive">
            <ServerCrash className="size-5 shrink-0" />
            <span>{formatApiErrorMessage(clientQuery.error, 'Client not found.')}</span>
          </div>
          <Link
            href="/clients"
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm hover:bg-muted"
          >
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </CardContent>
      </Card>
    );
  }

  const client = clientQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/clients"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Clients
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">{client.name}</h1>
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
          </div>
          <p className="font-mono text-xs text-muted-foreground">ID: {client._id}</p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setAddUserOpen(true)}>
              <UserPlus className="mr-2 size-4" />
              Add user
            </Button>
            <Button onClick={() => setCreateKeyOpen(true)}>
              <Plus className="mr-2 size-4" />
              Generate key
            </Button>
          </div>
        )}
      </div>

      <Tabs defaultValue="keys" className="space-y-4">
        <TabsList>
          <TabsTrigger value="keys">API Keys ({counts.active})</TabsTrigger>
          <TabsTrigger value="quickstart">Quickstart</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="keys">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">API Keys</CardTitle>
                <CardDescription>
                  Server-to-server ingest keys scoped to {client.name}
                </CardDescription>
              </div>

              <div className="flex items-center gap-1 rounded-md border border-border bg-background/60 p-1">
                {(
                  [
                    ['active', `Active (${counts.active})`],
                    ['revoked', `Revoked (${counts.revoked})`],
                    ['all', `All (${counts.all})`],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setKeyTab(tab)}
                    className={cn(
                      'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                      keyTab === tab
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent>
              {keysQuery.isLoading ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-12 w-full rounded-md" />
                  ))}
                </div>
              ) : keysQuery.isError ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                  {formatApiErrorMessage(keysQuery.error)}
                </div>
              ) : visibleKeys.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-12 text-center">
                  <KeyRound className="size-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium">No {keyTab === 'all' ? '' : keyTab} keys</p>
                  <p className="text-xs text-muted-foreground">
                    Generate an API key to start sending requests to POST /api/hit.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Key</TableHead>
                        <TableHead>Environment</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Last Used</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleKeys.map(item => (
                        <TableRow
                          key={item.keyId}
                          className={cn(item.status !== 'active' && 'opacity-65')}
                        >
                          <TableCell>
                            <div className="font-medium text-foreground">{item.name}</div>
                            <div className="font-mono text-xs text-muted-foreground">
                              {item.prefix ? `${item.prefix} • ` : ''}
                              {item.keyId}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="capitalize">
                              {item.environment}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn('capitalize', keyStatusClass(item.status))}
                            >
                              {item.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {item.lastUsedAt ? formatFullTimestamp(item.lastUsedAt) : 'Never'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setInspectedKey(item)}
                              >
                                <Eye className="mr-1 size-3.5" />
                                Inspect
                              </Button>
                              {canManage && item.status === 'active' && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => setRevokeTarget(item)}
                                >
                                  <Ban className="mr-1 size-3.5" />
                                  Revoke
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quickstart">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Integrate {client.name}</CardTitle>
              <CardDescription>
                Copy one of these snippets and plug in a raw API key generated on the API Keys tab.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <IntegrationSnippets
                serviceName={
                  allKeys.find(k => k.permissions.allowedServices?.length)?.permissions
                    .allowedServices?.[0] ||
                  client.slug ||
                  'my-api-service'
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings">
          <TenantSettingsForm
            key={`${client._id}:${client.updatedAt ?? ''}`}
            client={client}
            canEdit={canManage}
          />
        </TabsContent>
      </Tabs>

      {/* Create Key Dialog */}
      {canManage && (
        <CreateApiKeyDialog
          clientId={clientId}
          open={createKeyOpen}
          onOpenChange={setCreateKeyOpen}
        />
      )}

      {/* Key Inspector Dialog */}
      <Dialog open={Boolean(inspectedKey)} onOpenChange={open => !open && setInspectedKey(null)}>
        <DialogContent className="sm:max-w-lg">
          {inspectedKey && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {inspectedKey.name}
                  <Badge
                    variant="outline"
                    className={cn('capitalize', keyStatusClass(inspectedKey.status))}
                  >
                    {inspectedKey.status}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="font-mono text-xs">
                  {inspectedKey.keyId}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-xs text-muted-foreground">Environment</p>
                    <p className="mt-0.5 capitalize font-medium">{inspectedKey.environment}</p>
                  </div>
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-xs text-muted-foreground">Permissions</p>
                    <p className="mt-0.5 text-xs">
                      {[
                        inspectedKey.permissions.canIngest ? 'Ingest' : null,
                        inspectedKey.permissions.canReadAnalytics ? 'Read Analytics' : null,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'None'}
                    </p>
                  </div>
                </div>

                <div className="rounded-md border border-border p-2.5">
                  <p className="text-xs text-muted-foreground">Allowed Services</p>
                  <p className="mt-1 font-mono text-xs">
                    {inspectedKey.permissions.allowedServices?.length
                      ? inspectedKey.permissions.allowedServices.join(', ')
                      : 'Any service'}
                  </p>
                </div>

                <div className="rounded-md border border-border p-2.5">
                  <p className="text-xs text-muted-foreground">Allowed Origins</p>
                  <p className="mt-1 font-mono text-xs">
                    {inspectedKey.security.allowedOrigins?.length
                      ? inspectedKey.security.allowedOrigins.join(', ')
                      : 'Any origin'}
                  </p>
                </div>

                <div className="rounded-md border border-border p-2.5">
                  <p className="text-xs text-muted-foreground">Allowed IPv4 / CIDR</p>
                  <p className="mt-1 font-mono text-xs">
                    {inspectedKey.security.allowedIPs?.length
                      ? inspectedKey.security.allowedIPs.join(', ')
                      : 'Any IP'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-muted-foreground">Created</p>
                    <p className="mt-0.5">
                      {inspectedKey.createdAt ? formatFullTimestamp(inspectedKey.createdAt) : '—'}
                    </p>
                  </div>
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-muted-foreground">Expires</p>
                    <p className="mt-0.5">
                      {inspectedKey.expiresAt
                        ? formatFullTimestamp(inspectedKey.expiresAt)
                        : 'Never'}
                    </p>
                  </div>
                </div>

                {inspectedKey.revokedAt && (
                  <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                    Revoked at {formatFullTimestamp(inspectedKey.revokedAt)}
                  </div>
                )}
              </div>

              <DialogFooter>
                {canManage && inspectedKey.status === 'active' && (
                  <Button variant="destructive" onClick={() => setRevokeTarget(inspectedKey)}>
                    Revoke key
                  </Button>
                )}
                <Button variant="outline" onClick={() => setInspectedKey(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Revoke Confirmation Dialog */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={open => !open && setRevokeTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke API key?</DialogTitle>
            <DialogDescription>
              Any service using{' '}
              <span className="font-medium text-foreground">{revokeTarget?.name}</span> (
              <code className="font-mono text-xs">{revokeTarget?.keyId}</code>) will start receiving
              401/403 responses immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRevokeTarget(null)}
              disabled={revokeKey.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmRevoke}
              disabled={revokeKey.isPending}
            >
              {revokeKey.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Confirm revoke
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Direct User Dialog */}
      <Dialog open={addUserOpen} onOpenChange={setAddUserOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add user to {client.name}</DialogTitle>
            <DialogDescription>
              Create a user directly (or use Invites to send a one-time onboarding token).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddUser} className="space-y-4">
            {userError && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {userError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="user-username">Username</Label>
              <Input
                id="user-username"
                placeholder="john_doe"
                value={newUsername}
                onChange={e => setNewUsername(e.target.value)}
                disabled={createUser.isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-email">Email</Label>
              <Input
                id="user-email"
                type="email"
                placeholder="john@acme.com"
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                disabled={createUser.isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-password">Password</Label>
              <Input
                id="user-password"
                type="password"
                placeholder="Strong password matching server policy"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                disabled={createUser.isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={newRole}
                onValueChange={val => {
                  if (val === 'client_admin' || val === 'client_viewer') setNewRole(val);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {newRole === 'client_admin' ? 'Client Admin' : 'Viewer'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="client_viewer">Viewer</SelectItem>
                  <SelectItem value="client_admin">Client Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddUserOpen(false)}
                disabled={createUser.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createUser.isPending}>
                {createUser.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Create user
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
