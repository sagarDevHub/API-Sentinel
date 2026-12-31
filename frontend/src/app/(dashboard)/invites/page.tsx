'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy, Loader2, MailPlus, ServerCrash, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PasswordResetPanel } from '@/components/invites/password-reset-panel';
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
import { ROLE_LABELS, canManageTenant, useCurrentUser } from '@/lib/auth';
import { useClients, useCreateInvite, useInvites, useRevokeInvite } from '@/lib/clients';
import { formatFullTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AppRole } from '@/types/api';

function inviteStatusClass(status: string): string {
  switch (status) {
    case 'accepted':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    case 'pending':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
    default:
      return 'border-rose-500/30 bg-rose-500/10 text-rose-400';
  }
}

export default function InvitesPage() {
  const { data: user } = useCurrentUser();
  const isSuperAdmin = user?.role === 'super_admin';
  const canManage = canManageTenant(user?.role);

  const invitesQuery = useInvites(canManage);
  const clientsQuery = useClients(isSuperAdmin);
  const createInvite = useCreateInvite();
  const revokeInvite = useRevokeInvite();

  const [createOpen, setCreateOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AppRole>('client_viewer');
  const [clientId, setClientId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [issuedLink, setIssuedLink] = useState<string | null>(null);
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!canManage) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Only Super Admins and Client Admins can manage workspace invites and password resets.
        </CardContent>
      </Card>
    );
  }

  function resetDialog() {
    setEmail('');
    setRole('client_viewer');
    setClientId('');
    setFormError(null);
    setIssuedLink(null);
    setIssuedToken(null);
    setCopied(false);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    if (isSuperAdmin && role !== 'super_admin' && !clientId) {
      setFormError('Select a client tenant for client roles.');
      return;
    }

    try {
      const result = await createInvite.mutateAsync({
        email: email.trim().toLowerCase(),
        role,
        ...(isSuperAdmin && role !== 'super_admin' && clientId ? { clientId } : {}),
      });

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const link =
        result.inviteUrl ||
        (result.token ? `${origin}/accept-invite?token=${encodeURIComponent(result.token)}` : null);

      setIssuedToken(result.token);
      setIssuedLink(link);
      toast.success('Invite created');
    } catch (err) {
      setFormError(formatApiErrorMessage(err, 'Failed to create invite.'));
    }
  }

  async function handleCopy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed — select and copy manually.');
    }
  }

  async function handleRevoke(id: string, targetEmail: string) {
    try {
      await revokeInvite.mutateAsync(id);
      toast.success(`Revoked invite for ${targetEmail}`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err, 'Failed to revoke invite.'));
    }
  }

  const clients = clientsQuery.data ?? [];
  const selectedClientName = clients.find(c => c._id === clientId)?.name ?? 'Select client';
  const invites = invitesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Invites &amp; Access</h1>
        <p className="text-sm text-muted-foreground">
          Issue one-time onboarding tokens and single-use password reset links for your workspace.
        </p>
      </div>

      <Tabs defaultValue="invites" className="space-y-4">
        <TabsList>
          <TabsTrigger value="invites">Invites</TabsTrigger>
          <TabsTrigger value="resets">Password Resets</TabsTrigger>
        </TabsList>

        <TabsContent value="invites" className="mt-0">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Issued Invites</CardTitle>
                <CardDescription>Tokens link directly to /accept-invite</CardDescription>
              </div>
              <Button onClick={() => setCreateOpen(true)}>
                <MailPlus className="mr-2 size-4" />
                New invite
              </Button>
            </CardHeader>
            <CardContent>
              {invitesQuery.isLoading ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-12 w-full rounded-md" />
                  ))}
                </div>
              ) : invitesQuery.isError ? (
                <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4">
                  <div className="flex items-center gap-3 text-sm text-destructive">
                    <ServerCrash className="size-4 shrink-0" />
                    <span>{formatApiErrorMessage(invitesQuery.error)}</span>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => invitesQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              ) : invites.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-12 text-center">
                  <MailPlus className="size-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium">No invites issued yet</p>
                  <p className="text-xs text-muted-foreground">
                    Create an invite to let teammates activate their own credentials.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invites.map((inv, idx) => {
                        const rawId = inv._id ?? inv.id;
                        const invKey = rawId ?? `${inv.email}-${idx}`;
                        const statusLabel = inv.status || 'pending';
                        const canRevoke = Boolean(rawId) && statusLabel === 'pending';

                        return (
                          <TableRow key={invKey}>
                            <TableCell>
                              <div className="font-medium text-foreground">{inv.email}</div>
                              {inv.clientId && (
                                <div className="font-mono text-xs text-muted-foreground">
                                  Client: {inv.clientId}
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">{ROLE_LABELS[inv.role]}</Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn('capitalize', inviteStatusClass(statusLabel))}
                              >
                                {statusLabel}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {inv.expiresAt ? formatFullTimestamp(inv.expiresAt) : '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              {canRevoke && rawId && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:text-destructive"
                                  disabled={revokeInvite.isPending}
                                  onClick={() => handleRevoke(rawId, inv.email)}
                                >
                                  <Trash2 className="mr-1 size-3.5" />
                                  Revoke
                                </Button>
                              )}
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
        </TabsContent>

        <TabsContent value="resets" className="mt-0">
          <PasswordResetPanel />
        </TabsContent>
      </Tabs>

      <Dialog
        open={createOpen}
        onOpenChange={open => {
          if (!open) resetDialog();
          setCreateOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {issuedLink || issuedToken ? (
            <>
              <DialogHeader>
                <DialogTitle>Invite created</DialogTitle>
                <DialogDescription>
                  Share this one-time activation link or token with {email}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Activation link</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={issuedLink ?? issuedToken ?? ''}
                      className="font-mono text-xs"
                      onFocus={e => e.currentTarget.select()}
                    />
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => handleCopy(issuedLink ?? issuedToken ?? '')}
                    >
                      {copied ? (
                        <Check className="size-4 text-emerald-400" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => {
                    resetDialog();
                    setCreateOpen(false);
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Create invite</DialogTitle>
                <DialogDescription>
                  The recipient activates their account at{' '}
                  <code className="font-mono">/accept-invite</code>.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSubmit} className="space-y-4">
                {formError && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {formError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">Email</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="teammate@company.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    disabled={createInvite.isPending}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Role</Label>
                  <Select
                    value={role}
                    onValueChange={val => {
                      if (val) setRole(val as AppRole);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>{ROLE_LABELS[role]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="client_viewer">Viewer</SelectItem>
                      <SelectItem value="client_admin">Client Admin</SelectItem>
                      {isSuperAdmin && <SelectItem value="super_admin">Super Admin</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>

                {isSuperAdmin && role !== 'super_admin' && (
                  <div className="space-y-1.5">
                    <Label>Client tenant</Label>
                    <Select
                      value={clientId}
                      onValueChange={val => {
                        if (val) setClientId(val);
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{selectedClientName}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {clients.map(c => (
                          <SelectItem key={c._id} value={c._id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      resetDialog();
                      setCreateOpen(false);
                    }}
                    disabled={createInvite.isPending}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createInvite.isPending}>
                    {createInvite.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                    Send invite
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
