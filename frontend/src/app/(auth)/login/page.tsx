'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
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
import { AUTH_QUERY_KEY, authApi, normalizeAuthUser } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError('Enter both your username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.login({ username: trimmedUsername, password });
      const user = normalizeAuthUser(response);
      if (user) {
        queryClient.setQueryData(AUTH_QUERY_KEY, user);
      } else {
        await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      }
      toast.success('Signed in');
      router.replace('/dashboard');
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Unable to sign in.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-border/80 bg-card/95 backdrop-blur">
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          Enter your workspace username and password to open RouteWatch.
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
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              placeholder="sagar"
              value={username}
              onChange={e => setUsername(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3 pt-4">
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
          <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs text-muted-foreground">
            <Link
              href="/reset-password"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Have a reset link?
            </Link>
            <Link
              href="/accept-invite"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Have an invite token?
            </Link>
            <Link
              href="/setup"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              First-time setup
            </Link>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}
