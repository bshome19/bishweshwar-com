export type BreakerState = 'closed' | 'open' | 'half-open';

export interface BreakerConfig {
  /** Consecutive failures that open the breaker. */
  failureThreshold: number;
  /** How long the breaker stays open before it lets a probe through. */
  cooldownMs: number;
  /** Successful probes in a row needed to close it again. */
  successThreshold: number;
}

/** The same defaults RateShield uses. */
export const DEFAULT_BREAKER: BreakerConfig = { failureThreshold: 5, cooldownMs: 5000, successThreshold: 2 };

/** A circuit breaker driven by a clock that the caller passes in. */
export class CircuitBreaker {
  state: BreakerState = 'closed';
  private failures = 0;
  private successes = 0;
  private openedAt = 0;

  constructor(private readonly config: BreakerConfig = DEFAULT_BREAKER) {}

  /** Whether a call at `now` may go to the dependency. */
  allow(now: number): boolean {
    if (this.state === 'open' && now - this.openedAt >= this.config.cooldownMs) {
      this.state = 'half-open';
      this.successes = 0;
    }
    return this.state !== 'open';
  }

  success(): void {
    this.failures = 0;
    if (this.state !== 'half-open') return;
    this.successes += 1;
    if (this.successes >= this.config.successThreshold) this.state = 'closed';
  }

  failure(now: number): void {
    this.failures += 1;
    if (this.state === 'half-open' || this.failures >= this.config.failureThreshold) {
      this.state = 'open';
      this.openedAt = now;
      this.failures = 0;
    }
  }
}
