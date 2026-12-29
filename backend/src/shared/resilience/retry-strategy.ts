import { CirquitBreakerOpenError } from './circuit-breaker.js';

/**
 * Standard transient OS / TCP, PostgreSQL SQLSTATE, and MongoDB error codes eligible for retry.
 */
const RETRYABLE_ERROR_CODES = new Set<string>([
  // OS / TCP
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'EHOSTUNREACH',
  'ENETUNREACH',
  // PostgreSQL transient SQLSTATE codes
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '40001', // serialization_failure
  '40P01', // deadlock_detected
  '53300', // too_many_connections
  '53400', // configuration_limit_exceeded
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  // MongoDB transient codes
  '6', // HostUnreachable
  '7', // HostNotFound
  '89', // NetworkTimeout
  '91', // ShutdownInProgress
  '189', // PrimarySteppedDown
  '10107', // NotWritablePrimary
  '11600', // InterruptedAtShutdown
  '11602', // InterruptedDueToReplStateChange
  '13435', // NotPrimaryNoSecondaryOk
  '13436', // NotPrimaryOrSecondary
]);

const RETRYABLE_ERROR_NAMES = new Set<string>([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongoPoolClearedError',
]);

/**
 * Pre-lowercased message substrings covering transient RabbitMQ, MongoDB, and PostgreSQL failures.
 */
const RETRYABLE_MESSAGE_PATTERNS = [
  'channel closed',
  'connection closed',
  'channel ended',
  'connection ended',
  'server connection closed',
  'socket closed abruptly',
  'heartbeat timeout',
  'buffer full',
  'write after end',
  'not available',
  'econnreset',
  'econnrefused',
  'etimedout',
  'connection terminated unexpectedly',
  'timeout exceeded when trying to connect',
  'topology is closed',
  'server selection timed out',
  'client must be connected',
  'deadlock detected',
  'too many clients already',
] as const;

export function formatErrorMessage(err: unknown): string {
  if (err instanceof AggregateError) {
    const subMessages = err.errors
      .map(e => (e instanceof Error ? e.message || (e as NodeJS.ErrnoException).code : String(e)))
      .filter(Boolean);

    const code = (err as NodeJS.ErrnoException).code;
    if (subMessages.length > 0) {
      return code ? `${code}: ${subMessages.join('; ')}` : subMessages.join('; ');
    }
    return err.message || code || `AggregateError`;
  }

  if (err instanceof Error) {
    const code = (err as NodeJS.ErrnoException).code;
    return err.message || (code ? String(code) : err.name);
  }

  return String(err);
}

export function isRetryable(err: unknown, visited = new Set<object>()): boolean {
  if (!err) return false;

  if (err instanceof CirquitBreakerOpenError) {
    return false;
  }

  if (typeof err === 'string') {
    const normalizedMsg = err.toLowerCase();
    return (
      RETRYABLE_ERROR_CODES.has(err.toUpperCase()) ||
      RETRYABLE_MESSAGE_PATTERNS.some(pattern => normalizedMsg.includes(pattern))
    );
  }

  if (typeof err !== 'object') return false;

  if (visited.has(err)) return false;
  visited.add(err);

  const record = err as Record<string, unknown>;

  if (typeof record.name === 'string' && RETRYABLE_ERROR_NAMES.has(record.name)) {
    return true;
  }

  if (typeof record.hasErrorLabel === 'function') {
    const hasLabel = record.hasErrorLabel as (label: string) => boolean;
    if (hasLabel('TransientTransactionError') || hasLabel('RetryableWriteError')) {
      return true;
    }
  }

  if (Array.isArray(record.errorLabels)) {
    if (
      record.errorLabels.includes('TransientTransactionError') ||
      record.errorLabels.includes('RetryableWriteError')
    ) {
      return true;
    }
  }

  if (typeof record.code === 'string' || typeof record.code === 'number') {
    const code = String(record.code).toUpperCase();
    if (RETRYABLE_ERROR_CODES.has(code)) {
      return true;
    }
  }

  if (typeof record.message === 'string') {
    const msg = record.message.toLowerCase();
    if (RETRYABLE_MESSAGE_PATTERNS.some(pattern => msg.includes(pattern))) {
      return true;
    }
  }

  if (Array.isArray(record.errors)) {
    if (record.errors.some(inner => isRetryable(inner, visited))) {
      return true;
    }
  }

  if (record.cause && isRetryable(record.cause, visited)) return true;

  return false;
}

export interface RetryStrategyOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterFactor?: number;
}

export interface RetryAttemptContext {
  retryNumber: number;
  maxRetries: number;
  delayMs: number;
  error: unknown;
}

export interface RetryExecuteOptions {
  shouldRetryError?: (err: unknown) => boolean;
  onRetry?: (context: RetryAttemptContext) => void;
  signal?: AbortSignal;
}

export class RetryStrategy {
  public readonly maxRetries: number;
  public readonly baseDelayMs: number;
  public readonly maxDelayMs: number;
  public readonly jitterFactor: number;

  constructor(opts: RetryStrategyOptions = {}) {
    this.maxRetries = opts.maxRetries ?? 3;
    this.baseDelayMs = opts.baseDelayMs ?? 200;
    this.maxDelayMs = opts.maxDelayMs ?? 5000;
    this.jitterFactor = opts.jitterFactor ?? 0.3;

    if (!Number.isInteger(this.maxRetries) || this.maxRetries < 0) {
      throw new Error('RetryStrategy maxRetries must be a non-negative integer');
    }
    if (!Number.isFinite(this.baseDelayMs) || this.baseDelayMs < 0) {
      throw new Error('RetryStrategy baseDelayMs must be a non-negative finite number');
    }
    if (!Number.isFinite(this.maxDelayMs) || this.maxDelayMs < this.baseDelayMs) {
      throw new Error('RetryStrategy maxDelayMs must be a finite number >= baseDelayMs');
    }
    if (!Number.isFinite(this.jitterFactor) || this.jitterFactor < 0 || this.jitterFactor > 1) {
      throw new Error('RetryStrategy jitterFactor must be between 0 and 1');
    }
  }

  public shouldRetry(attempt: number): boolean {
    return attempt >= 0 && attempt < this.maxRetries;
  }

  /**
   * Computes delay using exponential backoff with centered jitter,
   * strictly bounded within [0, maxDelayMs].
   */
  public delay(attempt: number): number {
    if (this.baseDelayMs === 0) {
      return 0;
    }

    const safeAttempt = Math.max(0, Math.floor(attempt));
    const exponential = this.baseDelayMs * 2 ** safeAttempt;
    const capped = Math.min(exponential, this.maxDelayMs);

    if (this.jitterFactor === 0) return Math.round(capped);

    const jitterRange = capped * this.jitterFactor;
    const jitter = (Math.random() * 2 - 1) * jitterRange;

    return Math.min(this.maxDelayMs, Math.max(0, Math.round(capped + jitter)));
  }

  private sleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      return Promise.reject(
        signal.reason instanceof Error ? signal.reason : new Error('Retry wait aborted')
      );
    }

    return new Promise<void>((res, rej) => {
      const onAbort = () => {
        clearTimeout(timer);
        rej(signal?.reason instanceof Error ? signal.reason : new Error('Retry wait aborted'));
      };

      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        res();
      }, ms);

      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  public wait(attempt: number, signal?: AbortSignal): Promise<void> {
    return this.sleep(this.delay(attempt), signal);
  }

  public async execute<T>(
    operation: (attempt: number) => Promise<T>,
    options: RetryExecuteOptions = {}
  ): Promise<T> {
    const { shouldRetryError = isRetryable, onRetry, signal } = options;

    for (let attempt = 0; ; attempt++) {
      try {
        return await operation(attempt);
      } catch (error) {
        if (!this.shouldRetry(attempt) || !shouldRetryError(error) || signal?.aborted) {
          throw error;
        }

        const delayMs = this.delay(attempt);
        onRetry?.({
          retryNumber: attempt + 1,
          maxRetries: this.maxRetries,
          delayMs,
          error,
        });
        await this.sleep(delayMs, signal);
      }
    }
  }
}
