import { NextResponse } from 'next/server';

const SAMPLE_ROUTES = [
  { method: 'GET', endpoint: '/api/v1/users' },
  { method: 'GET', endpoint: '/api/v1/users/:id' },
  { method: 'POST', endpoint: '/api/v1/orders' },
  { method: 'GET', endpoint: '/api/v1/products' },
  { method: 'PATCH', endpoint: '/api/v1/orders/:id' },
  { method: 'DELETE', endpoint: '/api/v1/sessions/:id' },
];

interface SimulateBody {
  apiKey?: string;
  serviceName?: string;
  count?: number;
  errorPercent?: number;
}

export async function POST(request: Request) {
  let body: SimulateBody;
  try {
    body = (await request.json()) as SimulateBody;
  } catch {
    return NextResponse.json({ message: 'Invalid JSON request body' }, { status: 400 });
  }

  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const serviceName =
    typeof body.serviceName === 'string' && body.serviceName.trim()
      ? body.serviceName.trim()
      : 'demo-service';
  const count = Math.min(Math.max(Number(body.count) || 10, 1), 25);
  const errorPercent = Math.min(Math.max(Number(body.errorPercent) || 15, 0), 80);

  if (!apiKey) {
    return NextResponse.json({ message: 'API key is required' }, { status: 400 });
  }

  const apiOrigin = (process.env.API_ORIGIN || 'http://localhost:5000').replace(/\/+$/, '');
  const targetUrl = `${apiOrigin}/api/hit`;

  let succeeded = 0;
  let failed = 0;
  let sampleError: string | null = null;

  const jobs = Array.from({ length: count }, async () => {
    const route = SAMPLE_ROUTES[Math.floor(Math.random() * SAMPLE_ROUTES.length)];
    const isError = Math.random() * 100 < errorPercent;
    const statusCode = isError
      ? Math.random() < 0.65
        ? 500
        : 404
      : route.method === 'POST'
        ? 201
        : 200;
    const latencyMs = isError
      ? Math.round((180 + Math.random() * 750) * 100) / 100
      : Math.round((18 + Math.random() * 190) * 100) / 100;

    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          serviceName,
          endpoint: route.endpoint,
          method: route.method,
          statusCode,
          latencyMs,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (res.ok) {
        succeeded += 1;
      } else {
        failed += 1;
        if (!sampleError) {
          const text = await res.text().catch(() => '');
          sampleError = `HTTP ${res.status}${text ? `: ${text.slice(0, 180)}` : ''}`;
        }
      }
    } catch (err) {
      failed += 1;
      if (!sampleError) {
        sampleError = err instanceof Error ? err.message : 'Network error';
      }
    }
  });

  await Promise.all(jobs);

  return NextResponse.json({
    sent: count,
    succeeded,
    failed,
    sampleError,
  });
}
