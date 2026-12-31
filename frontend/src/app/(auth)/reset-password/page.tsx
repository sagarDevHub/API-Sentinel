'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatApiErrorMessage } from '@/lib/api-client';
import { useResetPassword } from '@/lib/auth';

function readUrlToken(): string {
  if (typeof window === 'undefined') return '';
  if (window.location.hash) {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const fromHash = hashParams.get('token');
    if (fromHash) return fromHash;
  }
  const searchParams = new URLSearchParams(window.location.search);
  return searchParams.get('token') ?? '';
}

function subscribeUrlToken(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  window.addEventListener('popstate', callback);
  return () => {
    window.removeEventListener('hashchange', callback);
    window.removeEventListener('popstate', callback);
  };
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const resetPassword = useResetPassword();

  const urlToken = useSyncExternalStore(subscribeUrlToken, readUrlToken, () => '');
  const [manualToken, setManualToken] = useState<string | null>(null);
  const token = manualToken ?? urlToken;

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedToken = token.trim();
    if (trimmedToken.length < 32) {
      setError('Enter a valid reset token from your admin link.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      await resetPassword.mutateAsync({
        token: trimmedToken,
        newPassword,
        confirmPassword,
      });
      setCompleted(true);
      toast.success('Password updated — please sign in');
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Unable to reset password.'));
    }
  }

  if (completed) {
    return (
      <Card className="border-border/80 bg-card/95 backdrop-blur">
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-emerald-400">
            <CheckCircle2 className="size-4" />
            <span className="text-xs font-medium uppercase tracking-wider">Reset complete</span>
          </div>
          <CardTitle>Password updated</CardTitle>
          <CardDescription>
            Previous sessions have been invalidated. Sign in with your new password to continue.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button className="w-full" onClick={() => router.replace('/login')}>
            Go to sign in
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="border-border/80 bg-card/95 backdrop-blur">
      <CardHeader>
        <div className="mb-1 flex items-center gap-2 text-sky-400">
          <KeyRound className="size-4" />
          <span className="text-xs font-medium uppercase tracking-wider">Account recovery</span>
        </div>
        <CardTitle>Reset password</CardTitle>
        <CardDescription>
          Use your single-use admin reset link (valid for 30 minutes) to set a new password.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="reset-token">Reset token</Label>
            <Input
              id="reset-token"
              placeholder="Paste token from reset link"
              value={token}
              onChange={e => setManualToken(e.target.value)}
              disabled={resetPassword.isPending}
              className="font-mono text-xs"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              placeholder="Enter a strong new password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              disabled={resetPassword.isPending}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              disabled={resetPassword.isPending}
              required
            />
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3 pt-4">
          <Button type="submit" className="w-full" disabled={resetPassword.isPending}>
            {resetPassword.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {resetPassword.isPending ? 'Updating password...' : 'Set new password'}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Remembered your password?{' '}
            <Link
              href="/login"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
