import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Database,
  KeyRound,
  Layers,
  MailPlus,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { RouteWatchLogo } from '@/components/brand/logo';
import { CodeBlock } from '@/components/integrate/code-snippet';
import { LiveSimulator } from '@/components/landing/live-simulator';
import { NavbarAuthCta } from '@/components/landing/navbar-auth-cta';

const INGEST_EXAMPLE = `curl -X POST "https://api-sentinel-3xba.onrender.com/api/hit" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <YOUR_ROUTEWATCH_API_KEY>" \\
  -d '{
    "serviceName": "orders-api",
    "endpoint": "/api/v1/orders",
    "method": "POST",
    "statusCode": 201,
    "latencyMs": 68.4
  }'`;

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Your API Service',
    desc: 'Non-blocking middleware posts hit metadata to /api/hit with a scoped x-api-key.',
    icon: Terminal,
  },
  {
    step: '02',
    title: 'RabbitMQ Buffer',
    desc: 'Confirm-channel queueing absorbs traffic spikes with prefetch, retry TTL, and DLQ handling.',
    icon: Layers,
  },
  {
    step: '03',
    title: 'Consumer & Storage',
    desc: 'Worker aggregates hourly buckets in PostgreSQL while tenant metadata and keys stay in MongoDB.',
    icon: Database,
  },
  {
    step: '04',
    title: 'Analytics Dashboard',
    desc: 'Role-scoped queries surface error rates, weighted latency, and top routes in real time.',
    icon: BarChart3,
  },
];

const CAPABILITIES = [
  {
    title: 'Multi-tenant RBAC',
    desc: 'Isolated workspaces for super_admin, client_admin, and client_viewer roles.',
    icon: Building2,
  },
  {
    title: 'Scoped API Keys',
    desc: 'One-time raw secrets with environment tags, service/origin/IP allowlists, and instant revocation.',
    icon: KeyRound,
  },
  {
    title: 'Async Buffering',
    desc: 'RabbitMQ decouples ingestion from writes so monitoring avoids slowing API responses.',
    icon: Zap,
  },
  {
    title: 'Hardened Auth & Limits',
    desc: 'HttpOnly cookie sessions proxied same-origin alongside Redis-backed rate limiting.',
    icon: ShieldCheck,
  },
  {
    title: 'Hourly Rollups',
    desc: 'Pre-aggregated traffic volume, error percentages, average latency, and peak latency spikes.',
    icon: BarChart3,
  },
  {
    title: 'Invite-Token Onboarding',
    desc: 'Issue expiring single-use invite links and revoke pending invites anytime.',
    icon: MailPlus,
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <RouteWatchLogo size={30} />
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#sandbox" className="transition-colors hover:text-foreground">
              Live Sandbox
            </a>
            <a href="#pipeline" className="transition-colors hover:text-foreground">
              Pipeline
            </a>
            <a href="#features" className="transition-colors hover:text-foreground">
              Capabilities
            </a>
            <a
              href="https://github.com/sagarDevHub/API-Sentinel"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              GitHub
            </a>
          </nav>

          <NavbarAuthCta />
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border/60">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:44px_44px]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.14),transparent_65%)]" />

          <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
            <div className="mx-auto max-w-3xl text-center">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
                <span className="size-1.5 rounded-full bg-sky-400" />
                Multi-tenant API Observability · Express · RabbitMQ · PostgreSQL
              </div>

              <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Monitor every route.
                <br />
                <span className="text-sky-400">Spot spikes before users do.</span>
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
                Async hit ingestion, scoped tenant API keys, and hourly traffic &amp; latency
                rollups — built to drop into any Node, Go, or Python backend without slowing down
                requests.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Open Workspace
                  <ArrowRight className="size-4" />
                </Link>
                <a
                  href="#sandbox"
                  className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Try Live Sandbox
                </a>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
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
                  First-time Super Admin setup
                </Link>
              </div>
            </div>

            {/* Interactive Simulation Window */}
            <div id="sandbox" className="mt-12 scroll-mt-20 sm:mt-16">
              <LiveSimulator />
            </div>
          </div>
        </section>

        {/* Architecture Pipeline */}
        <section id="pipeline" className="scroll-mt-16 border-b border-border/60 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-wider text-sky-400">
                Architecture
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                Built to decouple ingestion from analytics
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Every hit travels through a durable queue before touching PostgreSQL, keeping hot
                API paths light under bursts.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {PIPELINE_STEPS.map(item => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-xl border border-border/80 bg-card/80 p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex size-9 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
                        <Icon className="size-4" />
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">{item.step}</span>
                    </div>
                    <h3 className="mt-4 text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Capabilities + Payload Peek */}
        <section id="features" className="scroll-mt-16 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-wider text-sky-400">
                Capabilities
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                Everything needed to monitor multi-tenant APIs
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map(item => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-border/80 bg-card/60 p-5 transition-colors hover:border-border"
                  >
                    <Icon className="size-5 text-sky-400" />
                    <h3 className="mt-3 text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Payload Contract Preview */}
            <div className="mt-14 grid items-center gap-8 rounded-xl border border-border/80 bg-card/60 p-6 lg:grid-cols-2 lg:p-8">
              <div className="space-y-3">
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
                  Minimal Integration Contract
                </p>
                <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  One POST endpoint. Any language.
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Send five JSON fields validated with Zod on ingestion — or copy the pre-built
                  Express middleware from the <span className="text-foreground">/integrate</span>{' '}
                  page after signing in.
                </p>
                <div className="pt-2">
                  <Link
                    href="/login"
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-4 text-xs font-medium transition-colors hover:bg-muted"
                  >
                    Sign in to generate an API key
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>

              <CodeBlock code={INGEST_EXAMPLE} label="POST /api/hit" />
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/70 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <RouteWatchLogo size={20} textClassName="text-xs font-medium text-muted-foreground" />
            <span>— API Monitoring &amp; Telemetry</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/accept-invite" className="hover:text-foreground">
              Accept Invite
            </Link>
            <Link href="/setup" className="hover:text-foreground">
              Setup
            </Link>
            <a
              href="https://github.com/sagarDevHub/API-Sentinel"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground"
            >
              Source on GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
