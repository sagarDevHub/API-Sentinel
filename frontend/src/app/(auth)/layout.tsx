import Link from 'next/link';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { RouteWatchLogo } from '@/components/brand/logo';

const HIGHLIGHTS = [
  'Async RabbitMQ ingestion keeps hot API routes light',
  'Scoped API keys with one-time secret reveal & instant revoke',
  'Multi-tenant RBAC isolating analytics per organization',
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* Left Showcase Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-zinc-950 p-10 lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:36px_36px]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.12),transparent_55%)]" />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/">
            <RouteWatchLogo size={36} textClassName="text-lg" />
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-3xl font-semibold tracking-tight text-foreground">
            Observability built for fast-moving backend teams.
          </h2>

          {/* Mini Pulse Card */}
          <div className="rounded-xl border border-border/80 bg-card/80 p-4 backdrop-blur">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-mono text-muted-foreground">api_hits · live queue</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                Operational
              </span>
            </div>
            <div className="flex h-16 items-end gap-1.5" aria-hidden="true">
              {[36, 48, 42, 62, 54, 72, 66, 84, 74, 90, 78, 88].map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}%` }}
                  className="flex-1 rounded-t bg-gradient-to-t from-sky-500/20 to-sky-400/80"
                />
              ))}
            </div>
          </div>

          <ul className="space-y-2.5 text-sm text-muted-foreground">
            {HIGHLIGHTS.map(text => (
              <li key={text} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-sky-400" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-muted-foreground">
          Multi-tenant API telemetry &amp; analytics
        </p>
      </div>

      {/* Right Auth Form Panel */}
      <div className="relative flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Back to overview
            </Link>
            <Link href="/" className="lg:hidden">
              <RouteWatchLogo size={28} textClassName="text-sm" />
            </Link>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
