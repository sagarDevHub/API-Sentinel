'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { BarChart3, CheckCircle2, Loader2, Play, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { IntegrationSnippets } from '@/components/integrate/code-snippet';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SimulateResult {
  sent: number;
  succeeded: number;
  failed: number;
  sampleError: string | null;
}

export default function IntegratePage() {
  const queryClient = useQueryClient();

  const [serviceName, setServiceName] = useState('demo-service');
  const [apiKey, setApiKey] = useState('');
  const [count, setCount] = useState('12');
  const [errorPercent, setErrorPercent] = useState('20');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulateResult | null>(null);

  async function handleSimulate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);

    if (!apiKey.trim()) {
      toast.error('Paste an active API key first.');
      return;
    }

    setRunning(true);
    try {
      const response = await fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKey.trim(),
          serviceName: serviceName.trim() || 'demo-service',
          count: Number.parseInt(count, 10) || 12,
          errorPercent: Number.parseInt(errorPercent, 10) || 20,
        }),
      });
      const data = (await response.json()) as SimulateResult & { message?: string };

      if (!response.ok) {
        toast.error(data.message || 'Simulation failed');
        return;
      }

      setResult(data);
      if (data.succeeded > 0) {
        toast.success(`Sent ${data.succeeded}/${data.sent} hits — consumer is processing`);
        setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: ['analytics', 'dashboard'] });
        }, 2500);
      } else {
        toast.error(data.sampleError || 'All simulated hits failed');
      }
    } catch {
      toast.error('Failed to call /api/simulate');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Integrate</h1>
        <p className="text-sm text-muted-foreground">
          Connect any backend service to RouteWatch or fire a live burst of test traffic right here.
        </p>
      </div>

      {/* Live Quickstart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quickstart Snippets</CardTitle>
          <CardDescription>
            Customize your service name, copy a snippet, and inject your server-side API key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="snippet-service">Service name</Label>
            <Input
              id="snippet-service"
              value={serviceName}
              onChange={e => setServiceName(e.target.value)}
              placeholder="orders-api"
            />
          </div>
          <IntegrationSnippets serviceName={serviceName} />
        </CardContent>
      </Card>

      {/* Traffic Simulator */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="size-4 text-amber-400" />
            Simulate Traffic
          </CardTitle>
          <CardDescription>
            Paste an active key (kept in memory only, never stored) to send mixed requests to{' '}
            <code className="font-mono">POST /api/hit</code> through the server-side route handler.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSimulate} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sim-key">API key (raw secret)</Label>
                <Input
                  id="sim-key"
                  type="password"
                  placeholder="Paste key generated from Clients & Keys"
                  value={apiKey}
                  onChange={e => setApiKey(e.target.value)}
                  disabled={running}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sim-count">Requests (1–25)</Label>
                  <Input
                    id="sim-count"
                    type="number"
                    min={1}
                    max={25}
                    value={count}
                    onChange={e => setCount(e.target.value)}
                    disabled={running}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sim-err">Error % (0–80)</Label>
                  <Input
                    id="sim-err"
                    type="number"
                    min={0}
                    max={80}
                    value={errorPercent}
                    onChange={e => setErrorPercent(e.target.value)}
                    disabled={running}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={running}>
                {running ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Sending hits...
                  </>
                ) : (
                  <>
                    <Play className="mr-2 size-4" />
                    Send test burst
                  </>
                )}
              </Button>

              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
              >
                <BarChart3 className="size-4 text-primary" />
                View Analytics
              </Link>
            </div>

            {result && (
              <div
                className={
                  result.failed === 0
                    ? 'rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300'
                    : 'rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200'
                }
              >
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="size-4" />
                  Sent {result.sent}: {result.succeeded} succeeded, {result.failed} failed
                </div>
                {result.sampleError && (
                  <p className="mt-1 font-mono text-xs text-rose-300">{result.sampleError}</p>
                )}
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
