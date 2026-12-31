import { ApiErrorResponse, ApiSuccessResponse } from '@/types/api';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly errors?: unknown;

  constructor(statusCode: number, message: string, errors?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function buildQueryString(
  params: Record<string, string | number | boolean | null | undefined>
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }

  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function formatApiErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof ApiClientError) {
    if (err.statusCode === 429) {
      return 'Too many attempts. Please wait a few minutes and try again.';
    }
    if (Array.isArray(err.errors) && err.errors.length > 0) {
      const first = err.errors[0] as { message?: string };
      if (first?.message) return first.message;
    }
    return err.message;
  }

  if (err instanceof Error) return err.message;
  return fallback;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const hasJsonBody =
    options.body !== undefined &&
    options.body !== null &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type');

  if (hasJsonBody) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let payload: ApiSuccessResponse<T> | ApiErrorResponse | null = null;
  if (text) {
    try {
      payload = JSON.parse(text) as ApiSuccessResponse<T> | ApiErrorResponse;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message = payload?.message || `Request failed with status ${response.status}`;
    const errors = payload && 'errors' in payload ? payload.errors : undefined;
    throw new ApiClientError(response.status, message, errors);
  }

  if (!payload) {
    throw new ApiClientError(response.status, 'Empty response from server');
  }

  return (payload as ApiSuccessResponse<T>).data;
}
