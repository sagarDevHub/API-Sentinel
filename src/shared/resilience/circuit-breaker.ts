import defaultLogger from '../config/logger.js';
import AppError from '../utils/AppError.js';

export const CirquitState = {
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN',
} as const;

export type CirquitStateType = (typeof CirquitState)[keyof typeof CirquitState];

export interface CircuitBreakerLogger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export interface CirquitBreakerOptions {
  name?: string;
  failureThreshold?: number;
  cooldownMs?: number;
  halfOpenMaxAttempts?: number;
  logger?: CircuitBreakerLogger;
}

export interface CircuitBreakerSnapshot {
  name: string;
  state: CirquitStateType;
  failures: number;
  failureThreshold: number;
  remainingCooldownMs: number;
  halfOpenAttempts: number;
  halfOpenSuccesses: number;
  cooldownMs: number;
}

export class CirquitBreakerOpenError extends AppError {
  public readonly breakerName: string;
  public readonly retryAfterMs: number;

  constructor(breakerName: string, retryAfterMs: number) {
    const safeRetryMs = Math.max(0, retryAfterMs);
    super(
      `Service temporarily unavailable (${breakerName} circuit is OPEN). Retry in ${Math.ceil(safeRetryMs / 1000)}s.`,
      503
    );

    this.name = 'CircuitBreakerOpenError';
    this.breakerName = breakerName;
    this.retryAfterMs = safeRetryMs;
  }
}

export class CircuitBreaker {
  private readonly name: string;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly halfOpenMaxAttempts: number;
  private readonly logger: CircuitBreakerLogger;

  private _state: CirquitStateType = CirquitState.CLOSED;
  private _failures = 0;
  private _lastFailureTime = 0;
  private _halfOpenAttempts = 0;
  private _halfOpenSuccesses = 0;

  constructor(opts: CirquitBreakerOptions = {}) {
    this.name = opts.name ?? 'default';
    this.failureThreshold = opts.failureThreshold ?? 5;
    this.cooldownMs = opts.cooldownMs ?? 30_000;
    this.halfOpenMaxAttempts = opts.halfOpenMaxAttempts ?? 3;
    this.logger = opts.logger ?? defaultLogger;

    if (this.failureThreshold < 1) {
      throw new Error('CircuitBreaker failureThreshold must be at least 1');
    }
    if (this.cooldownMs < 0) {
      throw new Error('CircuitBreaker cooldownMs cannot be negative');
    }
    if (this.halfOpenMaxAttempts < 1) {
      throw new Error('CircuitBreaker halfOpenMaxAttempts must be at least 1');
    }
  }

  private isCoolDownElapsed(): boolean {
    return Date.now() - this._lastFailureTime >= this.cooldownMs;
  }

  private transitionTo(newState: CirquitStateType): void {
    const prev = this._state;
    if (prev === newState) return;

    this._state = newState;

    if (newState === CirquitState.HALF_OPEN) {
      this._halfOpenAttempts = 0;
      this._halfOpenSuccesses = 0;
    }

    this.logger.info(`[CircuitBreaker:${this.name}] ${prev} => ${newState}`);
  }

  private openCircuit(): void {
    this._lastFailureTime = Date.now();
    this.transitionTo(CirquitState.OPEN);
    this.logger.error(`[CircuitBreaker:${this.name}] Circuit opened`, {
      failures: this._failures,
      cooldownMs: this.cooldownMs,
    });
  }

  public get state(): CirquitStateType {
    if (this._state === CirquitState.OPEN && this.isCoolDownElapsed()) {
      this.transitionTo(CirquitState.HALF_OPEN);
    }
    return this._state;
  }

  private get remainingCooldownMs(): number {
    if (this._state !== CirquitState.OPEN) return 0;
    return Math.max(0, this.cooldownMs - (Date.now() - this._lastFailureTime));
  }

  public async execute<T>(action: () => Promise<T>): Promise<T> {
    if (!this.allowRequest()) {
      throw new CirquitBreakerOpenError(this.name, this.remainingCooldownMs);
    }

    try {
      const result = await action();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  public allowRequest(): boolean {
    const current = this.state;

    if (current === CirquitState.CLOSED) {
      return true;
    }

    if (current === CirquitState.HALF_OPEN) {
      if (this._halfOpenAttempts < this.halfOpenMaxAttempts) {
        this._halfOpenAttempts++;
        this.logger.info(
          `[CircuitBreaker:${this.name}] Allowing HALF_OPEN probe ${this._halfOpenAttempts}/${this.halfOpenMaxAttempts}`
        );
        return true;
      }

      this.logger.warn(
        `[CircuitBreaker:${this.name}] HALF_OPEN probe limit reached (${this._halfOpenAttempts}/${this.halfOpenMaxAttempts})`
      );
      return false;
    }

    this.logger.warn(
      `[CircuitBreaker:${this.name}] Circuit is OPEN, rejecting request (${this.remainingCooldownMs}ms remaining)`
    );
    return false;
  }

  public onSuccess(): void {
    if (this._state === CirquitState.HALF_OPEN) {
      this._halfOpenSuccesses++;
      this.logger.info(
        `[CircuitBreaker:${this.name}] HALF_OPEN probe succeeded (${this._halfOpenSuccesses}/${this.halfOpenMaxAttempts})`
      );

      if (this._halfOpenSuccesses >= this.halfOpenMaxAttempts) {
        this.reset();
      }
      return;
    }
    if (this._failures > 0) {
      this._failures = 0;
      this.logger.info(`[CircuitBreaker:${this.name}] Failure counter reset after success`);
    }
  }

  public onFailure(): void {
    if (this._state === CirquitState.OPEN) {
      return;
    }

    if (this._state === CirquitState.HALF_OPEN) {
      this.logger.warn(`[CircuitBreaker:${this.name}] HALF_OPEN probe failed; reopening circuit`);
      this.openCircuit();
      return;
    }

    this._failures++;
    this._lastFailureTime = Date.now();

    this.logger.warn(
      `[CircuitBreaker:${this.name}] Failure ${this._failures}/${this.failureThreshold}`
    );

    if (this._failures >= this.failureThreshold) {
      this.openCircuit();
    }
  }

  public reset(): void {
    const prev = this._state;
    this._state = CirquitState.CLOSED;
    this._failures = 0;
    this._lastFailureTime = 0;
    this._halfOpenAttempts = 0;
    this._halfOpenSuccesses = 0;

    if (prev !== CirquitState.CLOSED) {
      this.logger.info(`[CircuitBreaker:${this.name}] ${prev} => CLOSED`);
    }
  }

  public snapshot(): CircuitBreakerSnapshot {
    return {
      name: this.name,
      state: this.state,
      failures: this._failures,
      failureThreshold: this.failureThreshold,
      remainingCooldownMs: this.remainingCooldownMs,
      halfOpenAttempts: this._halfOpenAttempts,
      halfOpenSuccesses: this._halfOpenSuccesses,
      cooldownMs: this.cooldownMs,
    };
  }
}
