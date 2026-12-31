'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatApiErrorMessage } from '@/lib/api-client';
import { ROLE_LABELS, useChangePassword, useCurrentUser } from '@/lib/auth';

export default function SecuritySettingsPage() {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const changePassword = useChangePassword();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      setError('New password must differ from your current password.');
      return;
    }

    try {
      await changePassword.mutateAsync({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      toast.success('Password updated — sign in with your new password');
      router.replace('/login');
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Unable to update password.'));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Security</h1>
          <p className="text-sm text-muted-foreground">
            Update your password. Changing it revokes active sessions across devices.
          </p>
        </div>
        {user && <Badge variant="outline">{ROLE_LABELS[user.role]}</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="size-4 text-sky-400" />
              Change Password
            </CardTitle>
            <CardDescription>
              You will be signed out after saving and asked to log back in.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="max-w-md space-y-4">
              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current password</Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  disabled={changePassword.isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Must meet server password policy"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  disabled={changePassword.isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  disabled={changePassword.isPending}
                  required
                />
              </div>

              <Button type="submit" disabled={changePassword.isPending}>
                {changePassword.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                {changePassword.isPending ? 'Updating...' : 'Update password'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-emerald-400" />
              Session Protection
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
            <p>
              Saving a new password increments your account&apos;s{' '}
              <code className="font-mono">tokenVersion</code>, invalidating old cookies on the next
              request.
            </p>
            <p>
              Any pending admin-issued password reset links tied to your account are revoked
              automatically.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
