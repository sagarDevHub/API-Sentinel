'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
      <span className="flex size-10 items-center justify-center rounded-lg border border-destructive/40 bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          An unexpected client error occurred. You can retry rendering or return home.
        </p>
      </div>
      <div className="flex items-center gap-2 pt-2">
        <Button onClick={reset}>Try again</Button>
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-md border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
