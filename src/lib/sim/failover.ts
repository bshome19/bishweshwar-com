import { CircuitBreaker, type BreakerState } from './breaker';

export interface FailoverConfig {
  servers: number;
  /** Requests a second that all servers together may allow. */
  limit: number;
  /** Requests a second that arrive, spread evenly over the servers. */
  rate: number;
  /** Share of the limit each server enforces on its own while Redis is away. */
  scale: number;
}

export const DEFAULT_FAILOVER: FailoverConfig = { servers: 4, limit: 8, rate: 12, scale: 0.25 };

export interface Decision {
  at: number;
  server: number;
  /** Where the answer came from. */
  source: 'redis' | 'memory';
  allowed: boolean;
  /** True when this request tried Redis first and got an error. */
  redisError: boolean;
}

const WINDOW_MS = 1000;

class FixedWindow {
  private window = -1;
  private count = 0;

  constructor(private readonly limit: number) {}

  allow(now: number): boolean {
    const window = Math.floor(now / WINDOW_MS);
    if (window !== this.window) {
      this.window = window;
      this.count = 0;
    }
    if (this.count >= this.limit) return false;
    this.count += 1;
    return true;
  }
}

/** Servers sharing one limit through Redis. Each has a breaker and an in-memory limiter to fall back on. */
export class FailoverSim {
  now = 0;
  redisUp = true;
  readonly config: FailoverConfig;
  private readonly breakers: CircuitBreaker[];
  private readonly memory: FixedWindow[];
  private shared: FixedWindow;
  private sent = 0;

  constructor(config: Partial<FailoverConfig> = {}) {
    this.config = { ...DEFAULT_FAILOVER, ...config };
    const perServer = Math.max(1, Math.floor(this.config.limit * this.config.scale));
    this.breakers = Array.from({ length: this.config.servers }, () => new CircuitBreaker());
    this.memory = Array.from({ length: this.config.servers }, () => new FixedWindow(perServer));
    this.shared = new FixedWindow(this.config.limit);
  }

  get states(): BreakerState[] {
    return this.breakers.map((b) => b.state);
  }

  /** Moves the clock forward and returns the decisions made on the way. */
  advance(ms: number): Decision[] {
    const end = this.now + ms;
    const gap = 1000 / this.config.rate;
    const decisions: Decision[] = [];
    for (let at = this.sent * gap; at < end; at = this.sent * gap) {
      decisions.push(this.decide(this.sent % this.config.servers, at));
      this.sent += 1;
    }
    this.now = end;
    return decisions;
  }

  private decide(server: number, at: number): Decision {
    const breaker = this.breakers[server]!;
    let redisError = false;
    if (breaker.allow(at)) {
      if (this.redisUp) {
        breaker.success();
        return { at, server, source: 'redis', allowed: this.shared.allow(at), redisError };
      }
      breaker.failure(at);
      redisError = true;
    }
    return { at, server, source: 'memory', allowed: this.memory[server]!.allow(at), redisError };
  }
}
