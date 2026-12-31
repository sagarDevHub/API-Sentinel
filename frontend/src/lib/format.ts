const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('en-US');

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return compactFormatter.format(value);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return integerFormatter.format(Math.round(value));
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 ms';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 100) return `${Math.round(ms)} ms`;
  return `${ms.toFixed(1)} ms`;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  return `${value.toFixed(2).replace(/\.00$/, '')}%`;
}

export function formatBucketTick(iso: string, includeDate: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  if (includeDate) {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function methodBadgeClass(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-400';
    case 'POST':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    case 'PUT':
    case 'PATCH':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-400';
    case 'DELETE':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-400';
    default:
      return 'border-border bg-muted text-muted-foreground';
  }
}
