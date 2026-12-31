'use client';

import { useState, type FormEvent } from 'react';
import { AlertTriangle, Check, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { IntegrationSnippets } from '@/components/integrate/code-snippet';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { formatApiErrorMessage } from '@/lib/api-client';
import { splitCommaList, useCreateApiKey } from '@/lib/clients';
import type { ApiKeyEnvironment, CreatedApiKeyResponse } from '@/types/api';

const ENV_OPTIONS: { value: ApiKeyEnvironment; label: string }[] = [
  { value: 'production', label: 'Production' },
  { value: 'staging', label: 'Staging' },
  { value: 'development', label: 'Development' },
  { value: 'testing', label: 'Testing' },
];

interface CreateApiKeyDialogProps {
  clientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateApiKeyDialog({ clientId, open, onOpenChange }: CreateApiKeyDialogProps) {
  const createKey = useCreateApiKey(clientId);

  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState<ApiKeyEnvironment>('production');
  const [description, setDescription] = useState('');
  const [allowedServices, setAllowedServices] = useState('');
  const [allowedOrigins, setAllowedOrigins] = useState('');
  const [allowedIPs, setAllowedIPs] = useState('');
  const [canIngest, setCanIngest] = useState(true);
  const [canReadAnalytics, setCanReadAnalytics] = useState(false);
  const [rotationWarningDays, setRotationWarningDays] = useState('30');
  const [expiresAt, setExpiresAt] = useState('');
  const [purpose, setPurpose] = useState('');
  const [tags, setTags] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [created, setCreated] = useState<CreatedApiKeyResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  function resetAll() {
    setName('');
    setEnvironment('production');
    setDescription('');
    setAllowedServices('');
    setAllowedOrigins('');
    setAllowedIPs('');
    setCanIngest(true);
    setCanReadAnalytics(false);
    setRotationWarningDays('30');
    setExpiresAt('');
    setPurpose('');
    setTags('');
    setError(null);
    setCreated(null);
    setCopiedKey(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next) resetAll();
    onOpenChange(next);
  }

  async function handleCopyRawKey() {
    if (!created?.rawKey) return;
    try {
      await navigator.clipboard.writeText(created.rawKey);
      setCopiedKey(true);
      toast.success('API key copied — store it safely now');
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      toast.error('Copy failed — select and copy manually.');
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Key name must be at least 2 characters.');
      return;
    }

    const parsedRotation = Number.parseInt(rotationWarningDays, 10);
    if (
      rotationWarningDays.trim() &&
      (Number.isNaN(parsedRotation) || parsedRotation < 1 || parsedRotation > 365)
    ) {
      setError('Rotation warning days must be between 1 and 365.');
      return;
    }

    let expiresIso: string | undefined;
    if (expiresAt.trim()) {
      const dt = new Date(expiresAt);
      if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
        setError('Expiration date must be a valid future date and time.');
        return;
      }
      expiresIso = dt.toISOString();
    }

    const services = splitCommaList(allowedServices);
    const origins = splitCommaList(allowedOrigins);
    const ips = splitCommaList(allowedIPs);
    const tagList = splitCommaList(tags);

    try {
      const result = await createKey.mutateAsync({
        name: trimmedName,
        description: description.trim() || undefined,
        environment,
        permissions: {
          canIngest,
          canReadAnalytics,
          ...(services.length > 0 ? { allowedServices: services } : {}),
        },
        security: {
          ...(origins.length > 0 ? { allowedOrigins: origins } : {}),
          ...(ips.length > 0 ? { allowedIPs: ips } : {}),
          ...(rotationWarningDays.trim() ? { rotationWarningDays: parsedRotation } : {}),
        },
        expiresAt: expiresIso,
        metadata:
          purpose.trim() || tagList.length > 0
            ? {
                ...(purpose.trim() ? { purpose: purpose.trim() } : {}),
                ...(tagList.length > 0 ? { tags: tagList } : {}),
              }
            : undefined,
      });

      setCreated(result);
      toast.success('API key generated');
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Failed to generate API key.'));
    }
  }

  const firstService =
    created?.apiKey?.permissions.allowedServices?.[0] ||
    splitCommaList(allowedServices)[0] ||
    'my-api-service';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={
          created
            ? 'max-h-[90vh] overflow-y-auto sm:max-w-2xl'
            : 'max-h-[90vh] overflow-y-auto sm:max-w-xl'
        }
      >
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>API key ready — copy it now</DialogTitle>
              <DialogDescription>
                For security, the full raw key is shown only once and cannot be retrieved after you
                close this dialog.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>
                  Store this key in a server-side environment variable (e.g.{' '}
                  <code className="font-mono">ROUTEWATCH_API_KEY</code>). Never commit it to Git or
                  expose it in client-side bundles.
                </span>
              </div>

              {created.rawKey ? (
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={created.rawKey}
                    className="font-mono text-xs"
                    onFocus={e => e.currentTarget.select()}
                  />
                  <Button type="button" onClick={handleCopyRawKey} className="shrink-0">
                    {copiedKey ? (
                      <>
                        <Check className="mr-1.5 size-4" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="mr-1.5 size-4" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              ) : (
                <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                  The server did not return a <code className="font-mono">rawKey</code> field in the
                  response. Check <code className="font-mono">clientService.createApiKey</code>.
                </div>
              )}

              <Separator />

              <div className="space-y-2">
                <h3 className="text-sm font-medium">Quickstart with this key</h3>
                <IntegrationSnippets
                  apiKeyPlaceholder={created.rawKey ?? undefined}
                  serviceName={firstService}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Done — I saved my key
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Generate API Key</DialogTitle>
              <DialogDescription>
                Leave origin, IP, and service allowlists blank to allow requests from any source.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="key-name">Key name</Label>
                  <Input
                    id="key-name"
                    placeholder="Orders Prod Ingest"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    disabled={createKey.isPending}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Environment</Label>
                  <Select
                    value={environment}
                    onValueChange={val => {
                      if (val) setEnvironment(val as ApiKeyEnvironment);
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {ENV_OPTIONS.find(o => o.value === environment)?.label ?? environment}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {ENV_OPTIONS.map(opt => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="key-desc">Description (optional)</Label>
                <Input
                  id="key-desc"
                  placeholder="Used by checkout Express service"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  disabled={createKey.isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="key-services">Allowed services (comma-separated, optional)</Label>
                <Input
                  id="key-services"
                  placeholder="orders-api, auth-api"
                  value={allowedServices}
                  onChange={e => setAllowedServices(e.target.value)}
                  disabled={createKey.isPending}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="key-origins">Allowed origins (optional)</Label>
                  <Input
                    id="key-origins"
                    placeholder="https://app.acme.com, *"
                    value={allowedOrigins}
                    onChange={e => setAllowedOrigins(e.target.value)}
                    disabled={createKey.isPending}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="key-ips">Allowed IPv4 / CIDR (optional)</Label>
                  <Input
                    id="key-ips"
                    placeholder="0.0.0.0/0"
                    value={allowedIPs}
                    onChange={e => setAllowedIPs(e.target.value)}
                    disabled={createKey.isPending}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="key-expires">Expires at (optional)</Label>
                  <Input
                    id="key-expires"
                    type="datetime-local"
                    value={expiresAt}
                    onChange={e => setExpiresAt(e.target.value)}
                    disabled={createKey.isPending}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="key-rotation">Rotation warning (days)</Label>
                  <Input
                    id="key-rotation"
                    type="number"
                    min={1}
                    max={365}
                    value={rotationWarningDays}
                    onChange={e => setRotationWarningDays(e.target.value)}
                    disabled={createKey.isPending}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="key-purpose">Purpose (optional)</Label>
                  <Input
                    id="key-purpose"
                    placeholder="Production telemetry"
                    value={purpose}
                    onChange={e => setPurpose(e.target.value)}
                    disabled={createKey.isPending}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="key-tags">Tags (comma-separated, optional)</Label>
                  <Input
                    id="key-tags"
                    placeholder="backend, v1"
                    value={tags}
                    onChange={e => setTags(e.target.value)}
                    disabled={createKey.isPending}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1 text-sm text-muted-foreground">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={canIngest}
                    onChange={e => setCanIngest(e.target.checked)}
                    disabled={createKey.isPending}
                    className="size-4 accent-sky-500"
                  />
                  Can ingest hits
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={canReadAnalytics}
                    onChange={e => setCanReadAnalytics(e.target.checked)}
                    disabled={createKey.isPending}
                    className="size-4 accent-sky-500"
                  />
                  Can read analytics
                </label>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  disabled={createKey.isPending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={createKey.isPending}>
                  {createKey.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Generate key
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
