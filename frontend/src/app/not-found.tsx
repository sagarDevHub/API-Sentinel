import Link from 'next/link';
import { RouteWatchMark } from '@/components/brand/logo';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
      <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-primary">
        <RouteWatchMark size={44} />
      </span>
      <div className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">404</p>
        <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          The route you requested doesn&apos;t exist in RouteWatch.
        </p>
      </div>
      <div className="flex items-center gap-2 pt-2">
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-md border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
        >
          Home
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Dashboard
        </Link>
      </div>
    </main>
  );
}
