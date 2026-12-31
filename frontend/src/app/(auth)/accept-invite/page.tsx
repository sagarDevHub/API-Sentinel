'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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

function AcceptInviteForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [token, setToken] = useState(() => searchParams.get('token') ?? '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedToken = token.trim();
    const trimmedUsername = username.trim();

    if (trimmedToken.length < 10) {
      setError('Enter a valid invite token (at least 10 characters).');
      return;
    }
    if (trimmedUsername.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.acceptInvite({
        token: trimmedToken,
        username: trimmedUsername,
        password,
      });
      const user = normalizeAuthUser(response);
      if (user) {
        queryClient.setQueryData(AUTH_QUERY_KEY, user);
        toast.success('Invite accepted');
        router.replace('/dashboard');
      } else {
        toast.success('Account activated — sign in to continue.');
        router.replace('/login');
      }
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Unable to accept invite.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-border/80 bg-card/95 backdrop-blur">
      <CardHeader>
        <CardTitle>Accept invite</CardTitle>
        <CardDescription>
          Paste your invite token and choose your username and password.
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
            <Label htmlFor="token">Invite token</Label>
            <Input
              id="token"
              placeholder="Paste invite token"
              value={token}
              onChange={e => setToken(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              autoComplete="username"
              placeholder="Choose a username (min 3 chars)"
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
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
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
            {submitting ? 'Activating account...' : 'Activate account'}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Already have an account?{' '}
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

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <Card className="border-border/80 bg-card/95 p-8">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading invite form...
          </div>
        </Card>
      }
    >
      <AcceptInviteForm />
    </Suspense>
  );
}
