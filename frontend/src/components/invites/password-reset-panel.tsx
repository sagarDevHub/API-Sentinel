'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, KeyRound, Loader2, ServerCrash, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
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
import {
  ROLE_LABELS,
  useCreateResetLink,
  useCurrentUser,
  useManagedUsers,
  useResetLinks,
  useRevokeResetLink,
} from '@/lib/auth';
import { formatFullTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { IssuedResetLink, PasswordResetTokenItem } from '@/types/api';

function resetStatusClass(status: PasswordResetTokenItem['status']): string {
  switch (status) {
    case 'pending':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
    case 'used':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    default:
      return 'border-rose-500/30 bg-rose-500/10 text-rose-400';
  }
}

export function PasswordResetPanel() {
  const { data: currentUser } = useCurrentUser();
  const usersQuery = useManagedUsers(true);
  const resetLinksQuery = useResetLinks(true);
  const createResetLink = useCreateResetLink();
  const revokeResetLink = useRevokeResetLink();

  const [issued, setIssued] = useState<IssuedResetLink | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleIssue(userId: string) {
    try {
      const result = await createResetLink.mutateAsync(userId);
      setIssued(result);
      toast.success(`Reset link generated for ${result.username}`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err, 'Failed to generate reset link.'));
    }
  }

  async function handleRevoke(id: string, username: string) {
    try {
      await revokeResetLink.mutateAsync(id);
      toast.success(`Revoked reset link for ${username}`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err, 'Failed to revoke reset link.'));
    }
  }

  async function handleCopy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success('Reset link copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed — select and copy manually.');
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const issuedLink = issued
    ? issued.resetUrl || `${origin}/reset-password#token=${encodeURIComponent(issued.token)}`
    : '';

  const users = usersQuery.data ?? [];
  const resetLinks = resetLinksQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workspace Users</CardTitle>
          <CardDescription>
            Generate a single-use reset link valid for 30 minutes. Raw links are shown only once.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : usersQuery.isError ? (
            <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4">
              <div className="flex items-center gap-3 text-sm text-destructive">
                <ServerCrash className="size-4 shrink-0" />
                <span>{formatApiErrorMessage(usersQuery.error)}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => usersQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No users found.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map(u => {
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="flex items-center gap-2 font-medium text-foreground">
                            {u.username}
                            {isSelf && <Badge variant="outline">You</Badge>}
                          </div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{ROLE_LABELS[u.role]}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              u.isActive
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                            }
                          >
                            {u.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {isSelf ? (
                            <Link
                              href="/settings/security"
                              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                            >
                              Change own password
                            </Link>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={createResetLink.isPending}
                              onClick={() => handleIssue(u.id)}
                            >
                              {createResetLink.isPending && createResetLink.variables === u.id ? (
                                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                              ) : (
                                <KeyRound className="mr-1.5 size-3.5" />
                              )}
                              Reset link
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Issued Reset Links</CardTitle>
          <CardDescription>
            Latest 50 password reset tokens (hashed at rest in MongoDB)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {resetLinksQuery.isLoading ? (
            <Skeleton className="h-24 w-full rounded-md" />
          ) : resetLinksQuery.isError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
              {formatApiErrorMessage(resetLinksQuery.error)}
            </div>
          ) : resetLinks.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No reset links issued yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {resetLinks.map(item => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-medium text-foreground">{item.username}</div>
                        <div className="text-xs text-muted-foreground">{item.email}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn('capitalize', resetStatusClass(item.status))}
                        >
                          {item.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatFullTimestamp(item.expiresAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        {item.status === 'pending' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            disabled={revokeResetLink.isPending}
                            onClick={() => handleRevoke(item.id, item.username)}
                          >
                            <Trash2 className="mr-1 size-3.5" />
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(issued)}
        onOpenChange={open => {
          if (!open) {
            setIssued(null);
            setCopied(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>One-time reset link ready</DialogTitle>
            <DialogDescription>
              Share this securely with{' '}
              <span className="font-medium text-foreground">{issued?.username}</span>. It expires at{' '}
              {issued ? formatFullTimestamp(issued.expiresAt) : ''} and will not be shown again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="issued-reset-url">Reset URL</Label>
            <div className="flex items-center gap-2">
              <Input
                id="issued-reset-url"
                readOnly
                value={issuedLink}
                className="font-mono text-xs"
                onFocus={e => e.currentTarget.select()}
              />
              <Button size="icon" variant="outline" onClick={() => handleCopy(issuedLink)}>
                {copied ? (
                  <Check className="size-4 text-emerald-400" />
                ) : (
                  <Copy className="size-4" />
                )}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                setIssued(null);
                setCopied(false);
              }}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
