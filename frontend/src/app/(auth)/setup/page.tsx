'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, ShieldCheck } from 'lucide-react';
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

export default function SetupPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedUsername.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.onboardSuperAdmin({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
      });
      const user = normalizeAuthUser(response);
      if (user) {
        queryClient.setQueryData(AUTH_QUERY_KEY, user);
        toast.success('Super Admin created');
        router.replace('/dashboard');
      } else {
        toast.success('Super Admin created — sign in to continue.');
        router.replace('/login');
      }
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Unable to complete setup.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-border/80 bg-card/95 backdrop-blur">
      <CardHeader>
        <div className="mb-1 flex items-center gap-2 text-primary">
          <ShieldCheck className="size-4" />
          <span className="text-xs font-medium uppercase tracking-wider">Initial Onboarding</span>
        </div>
        <CardTitle>Create Super Admin</CardTitle>
        <CardDescription>
          One-time setup for a fresh RouteWatch instance. If an admin already exists, sign in
          instead.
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
              autoComplete="username"
              placeholder="admin"
              value={username}
              onChange={e => setUsername(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="admin@company.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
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
            {submitting ? 'Creating account...' : 'Complete setup'}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Already configured?{' '}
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
