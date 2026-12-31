'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(label ? `${label} copied` : 'Copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard copy failed — select and copy manually.');
    }
  }

  return (
    <div className="relative overflow-hidden rounded-md border border-border bg-zinc-950">
      <div className="flex items-center justify-between border-b border-border/80 bg-zinc-900/70 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          {label ?? 'snippet'}
        </span>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleCopy}>
          {copied ? (
            <>
              <Check className="mr-1.5 size-3.5 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="mr-1.5 size-3.5" />
              Copy
            </>
          )}
        </Button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface IntegrationSnippetsProps {
  apiKeyPlaceholder?: string;
  serviceName?: string;
}

export function IntegrationSnippets({
  apiKeyPlaceholder,
  serviceName = 'my-api-service',
}: IntegrationSnippetsProps) {
  const baseUrl = (
    process.env.NEXT_PUBLIC_INGEST_URL || 'https://api-sentinel-3xba.onrender.com'
  ).replace(/\/+$/, '');
  const ingestUrl = `${baseUrl}/api/hit`;
  const keyVal = apiKeyPlaceholder || '<YOUR_ROUTEWATCH_API_KEY>';
  const svc = serviceName.trim() || 'my-api-service';

  const curlCode = `curl -X POST "${ingestUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${keyVal}" \\
  -d '{
    "serviceName": "${svc}",
    "endpoint": "/users/:id",
    "method": "GET",
    "statusCode": 200,
    "latencyMs": 42,
  }'`;

  const expressCode = `// routeWatch.ts — drop-in non-blocking Express middleware
import type { Request, Response, NextFunction } from 'express';

const ROUTEWATCH_URL = process.env.ROUTEWATCH_URL ?? '${ingestUrl}';
const ROUTEWATCH_API_KEY = process.env.ROUTEWATCH_API_KEY!;
const SERVICE_NAME = '${svc}';
const IGNORE_PATHS = new Set(['/health', '/ready', '/favicon.ico']);

export function routeWatch(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'OPTIONS' || IGNORE_PATHS.has(req.path)) return next();

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const endpoint = req.route?.path
      ? \`\${req.baseUrl || ''}\${req.route.path}\`
      : req.path;

    // Fire-and-forget with timeout so monitoring never slows your API
    fetch(ROUTEWATCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ROUTEWATCH_API_KEY,
      },
      body: JSON.stringify({
        serviceName: SERVICE_NAME,
        endpoint,
        method: req.method,
        statusCode: res.statusCode,
        latencyMs: Math.round(latencyMs * 100) / 100,
      }),
      signal: AbortSignal.timeout(1500),
    }).catch(() => {});
  });

  next();
}`;

  const fetchCode = `// Generic server-side fetch (Node, Bun, Deno, or adapt for Go/Python)
await fetch('${ingestUrl}', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': process.env.ROUTEWATCH_API_KEY!, // keep keys server-side only
  },
  body: JSON.stringify({
    serviceName: '${svc}',
    endpoint: '/orders',
    method: 'POST',
    statusCode: 201,
    latencyMs: 68.4,
  }),
  signal: AbortSignal.timeout(1500),
});`;

  return (
    <div className="space-y-3">
      <Tabs defaultValue="curl">
        <TabsList>
          <TabsTrigger value="curl">cURL</TabsTrigger>
          <TabsTrigger value="express">Express Middleware</TabsTrigger>
          <TabsTrigger value="fetch">Server fetch</TabsTrigger>
        </TabsList>
        <TabsContent value="curl" className="mt-3">
          <CodeBlock code={curlCode} label="bash / curl" />
        </TabsContent>
        <TabsContent value="express" className="mt-3">
          <CodeBlock code={expressCode} label="typescript / express" />
        </TabsContent>
        <TabsContent value="fetch" className="mt-3">
          <CodeBlock code={fetchCode} label="typescript / fetch" />
        </TabsContent>
      </Tabs>
      <p className="text-xs text-muted-foreground">
        Keep <code className="font-mono">x-api-key</code> strictly in server-side environment
        variables (never in browser bundles). Double-check the payload keys against{' '}
        <code className="font-mono">POST /api/hit</code> in Swagger{' '}
        <code className="font-mono">/api/docs</code> if your ingest schema uses different field
        names.
      </p>
    </div>
  );
}
