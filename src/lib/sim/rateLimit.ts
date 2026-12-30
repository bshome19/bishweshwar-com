export const ALGORITHMS = ['token-bucket', 'fixed-window', 'sliding-window-counter', 'sliding-window-log'] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

export interface Limiter {
  /** Times are in milliseconds and must not go backwards. */
  allow(now: number): boolean;
}

/** Creates a limiter that allows `limit` requests per `windowMs`. */
export function createLimiter(algorithm: Algorithm, limit: number, windowMs: number): Limiter {
  switch (algorithm) {
    case 'token-bucket': {
      let tokens = limit;
      let last = 0;
      return {
        allow(now) {
          tokens = Math.min(limit, tokens + ((now - last) * limit) / windowMs);
          last = now;
          // A tiny tolerance keeps floating point error from denying a token that has just refilled.
          if (tokens < 1 - 1e-9) return false;
          tokens -= 1;
          return true;
        },
      };
    }
    case 'fixed-window': {
      let window = -1;
      let count = 0;
      return {
        allow(now) {
          const current = Math.floor(now / windowMs);
          if (current !== window) {
            window = current;
            count = 0;
          }
          if (count >= limit) return false;
          count += 1;
          return true;
        },
      };
    }
    case 'sliding-window-counter': {
      let window = 0;
      let count = 0;
      let previous = 0;
      return {
        allow(now) {
          const current = Math.floor(now / windowMs);
          if (current !== window) {
            previous = current === window + 1 ? count : 0;
            window = current;
            count = 0;
          }
          const overlap = 1 - (now - current * windowMs) / windowMs;
          if (previous * overlap + count + 1 > limit + 1e-9) return false;
          count += 1;
          return true;
        },
      };
    }
    case 'sliding-window-log': {
      const log: number[] = [];
      return {
        allow(now) {
          while (log.length > 0 && log[0]! <= now - windowMs) log.shift();
          if (log.length >= limit) return false;
          log.push(now);
          return true;
        },
      };
    }
  }
}

export type TrafficPattern = 'steady' | 'boundary-burst' | 'idle-then-burst';

/** Arrival times in milliseconds for four seconds of traffic. */
export function traffic(pattern: TrafficPattern, limit: number): number[] {
  const spread = (from: number, to: number, n: number) =>
    Array.from({ length: n }, (_, i) => from + ((to - from) * i) / n);
  switch (pattern) {
    case 'steady':
      return spread(0, 4000, Math.round(limit * 1.5) * 4);
    case 'boundary-burst':
      // A full allowance just before a window ends, and another just after the next one starts.
      return [...spread(1800, 2000, limit), ...spread(2000, 2200, limit)];
    case 'idle-then-burst':
      return spread(2500, 2800, limit * 2);
  }
}

/** The most requests allowed inside any window-sized stretch of time. */
export function worstWindow(allowedAt: number[], windowMs: number): number {
  let worst = 0;
  let start = 0;
  allowedAt.forEach((at, end) => {
    while (allowedAt[start]! <= at - windowMs) start += 1;
    worst = Math.max(worst, end - start + 1);
  });
  return worst;
}
