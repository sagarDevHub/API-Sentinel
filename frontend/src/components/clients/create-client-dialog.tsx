'use client';

import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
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
import { formatApiErrorMessage } from '@/lib/api-client';
import { useCreateClient } from '@/lib/clients';
import type { ClientTenant } from '@/types/api';

interface CreateClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (client: ClientTenant) => void;
}

export function CreateClientDialog({ open, onOpenChange, onCreated }: CreateClientDialogProps) {
  const createClient = useCreateClient();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [dataRetentionDays, setDataRetentionDays] = useState('30');
  const [timeZone, setTimeZone] = useState('UTC');
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setName('');
    setEmail('');
    setDescription('');
    setWebsite('');
    setDataRetentionDays('30');
    setTimeZone('UTC');
    setAlertsEnabled(true);
    setError(null);
  }

  function handleOpenChange(next: boolean) {
    if (!next) resetForm();
    onOpenChange(next);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const retention = Number.parseInt(dataRetentionDays, 10);

    if (trimmedName.length < 2) {
      setError('Client name must be at least 2 characters.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (Number.isNaN(retention) || retention < 7 || retention > 365) {
      setError('Data retention must be between 7 and 365 days.');
      return;
    }

    try {
      const created = await createClient.mutateAsync({
        name: trimmedName,
        email: trimmedEmail,
        description: description.trim() || undefined,
        website: website.trim() || undefined,
        settings: {
          dataRetentionDays: retention,
          alertsEnabled,
          timeZone: timeZone.trim() || 'UTC',
        },
      });
      toast.success(`Created client "${created.name}"`);
      onCreated?.(created);
      handleOpenChange(false);
    } catch (err) {
      setError(formatApiErrorMessage(err, 'Failed to create client.'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Client Tenant</DialogTitle>
          <DialogDescription>
            Register an organization to isolate API keys, users, and telemetry metrics.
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
              <Label htmlFor="client-name">Name</Label>
              <Input
                id="client-name"
                placeholder="Acme Corp"
                value={name}
                onChange={e => setName(e.target.value)}
                disabled={createClient.isPending}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-email">Email</Label>
              <Input
                id="client-email"
                type="email"
                placeholder="ops@acme.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                disabled={createClient.isPending}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="client-website">Website (optional)</Label>
            <Input
              id="client-website"
              type="url"
              placeholder="https://acme.com"
              value={website}
              onChange={e => setWebsite(e.target.value)}
              disabled={createClient.isPending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="client-description">Description (optional)</Label>
            <textarea
              id="client-description"
              rows={2}
              maxLength={300}
              placeholder="Primary production API tenant"
              value={description}
              onChange={e => setDescription(e.target.value)}
              disabled={createClient.isPending}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="client-retention">Retention (days)</Label>
              <Input
                id="client-retention"
                type="number"
                min={7}
                max={365}
                value={dataRetentionDays}
                onChange={e => setDataRetentionDays(e.target.value)}
                disabled={createClient.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-tz">Time zone</Label>
              <Input
                id="client-tz"
                placeholder="UTC"
                value={timeZone}
                onChange={e => setTimeZone(e.target.value)}
                disabled={createClient.isPending}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={alertsEnabled}
              onChange={e => setAlertsEnabled(e.target.checked)}
              disabled={createClient.isPending}
              className="size-4 accent-sky-500"
            />
            Enable alerts for this tenant
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={createClient.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createClient.isPending}>
              {createClient.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Create client
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
