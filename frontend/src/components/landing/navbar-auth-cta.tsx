'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useCurrentUser } from '@/lib/auth';

export function NavbarAuthCta() {
  const { data: user } = useCurrentUser();

  if (user) {
    return (
      <Link
        href="/dashboard"
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Open Dashboard
        <ArrowRight className="size-3.5" />
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/accept-invite"
        className="hidden h-8 items-center rounded-md border border-border bg-card/80 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted sm:inline-flex"
      >
        Accept Invite
      </Link>
      <Link
        href="/login"
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Sign in
        <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
