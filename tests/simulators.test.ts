import { describe, expect, it } from 'vitest';
import { CircuitBreaker } from '../src/lib/sim/breaker';
import { runCache, type CacheRun } from '../src/lib/sim/cache';
import { estimateCapacity } from '../src/lib/sim/capacity';
import { FailoverSim } from '../src/lib/sim/failover';
import { assign, assignModulo, countMoved } from '../src/lib/sim/hashRing';
import { classicalGenetic, createKnapsack, quantumInspired, solveExactly } from '../src/lib/sim/knapsack';
import { Lru } from '../src/lib/sim/lru';
import { runQueue } from '../src/lib/sim/queue';
import { ALGORITHMS, createLimiter, traffic, worstWindow, type Algorithm } from '../src/lib/sim/rateLimit';
import { runRetries } from '../src/lib/sim/retries';

describe('circuit breaker', () => {
  it('opens after five failures in a row, probes after the cooldown and closes after two successes', () => {
    const breaker = new CircuitBreaker();
    for (let i = 0; i < 4; i += 1) breaker.failure(0);
    expect(breaker.state).toBe('closed');
    breaker.failure(0);
    expect(breaker.state).toBe('open');
    expect(breaker.allow(4999)).toBe(false);
    expect(breaker.allow(5000)).toBe(true);
    expect(breaker.state).toBe('half-open');
    breaker.success();
    expect(breaker.state).toBe('half-open');
    breaker.success();
    expect(breaker.state).toBe('closed');
  });

  it('forgets failures after a success and reopens when a probe fails', () => {
    const breaker = new CircuitBreaker();
    for (let i = 0; i < 4; i += 1) breaker.failure(0);
    breaker.success();
    breaker.failure(0);
    expect(breaker.state).toBe('closed');
    for (let i = 0; i < 4; i += 1) breaker.failure(0);
    breaker.allow(5000);
    breaker.failure(5000);
    expect(breaker.state).toBe('open');
    expect(breaker.allow(9999)).toBe(false);
  });
});

describe('failover', () => {
  const allowed = (decisions: { allowed: boolean }[]) => decisions.filter((d) => d.allowed).length;

  it('holds the same total limit through Redis and through memory', () => {
    const sim = new FailoverSim();
    expect(allowed(sim.advance(4000))).toBe(32);
    sim.redisUp = false;
    const during = sim.advance(4000);
    expect(during.every((d) => d.source === 'memory')).toBe(true);
    expect(allowed(during)).toBe(32);
    expect(sim.states).toEqual(['open', 'open', 'open', 'open']);
  });

  it('stops calling Redis while the breakers are open, and returns to it afterwards', () => {
    const sim = new FailoverSim();
    sim.redisUp = false;
    expect(sim.advance(3000).filter((d) => d.redisError)).toHaveLength(20);
    sim.redisUp = true;
    sim.advance(6000);
    expect(sim.states.every((s) => s === 'closed')).toBe(true);
    expect(sim.advance(1000).every((d) => d.source === 'redis')).toBe(true);
  });
});

describe('rate limiting', () => {
  const allowedAt = (algorithm: Algorithm, arrivals: number[]) => {
    const limiter = createLimiter(algorithm, 10, 1000);
    return arrivals.filter((at) => limiter.allow(at));
  };

  it('lets twice the limit through a fixed window at the boundary, and not through a log', () => {
    const burst = traffic('boundary-burst', 10);
    expect(worstWindow(allowedAt('fixed-window', burst), 1000)).toBe(20);
    expect(worstWindow(allowedAt('sliding-window-log', burst), 1000)).toBe(10);
    expect(worstWindow(allowedAt('sliding-window-counter', burst), 1000)).toBeLessThan(13);
  });

  it.each(ALGORITHMS)('%s keeps steady overload near the limit', (algorithm) => {
    const count = allowedAt(algorithm, traffic('steady', 10)).length;
    expect(count).toBeGreaterThanOrEqual(36);
    expect(count).toBeLessThanOrEqual(50);
  });
});

describe('consistent hashing', () => {
  const keys = Array.from({ length: 5000 }, (_, i) => `key-${i}`);
  const four = ['a', 'b', 'c', 'd'];

  it('moves only the keys of a removed node', () => {
    const before = assign(keys, four, 100);
    const after = assign(keys, ['a', 'b', 'c'], 100);
    expect(countMoved(before, after)).toBe(before.filter((n) => n === 'd').length);
  });

  it('moves far fewer keys than modulo when a node joins', () => {
    const five = [...four, 'e'];
    const ring = countMoved(assign(keys, four, 100), assign(keys, five, 100)) / keys.length;
    const modulo = countMoved(assignModulo(keys, four), assignModulo(keys, five)) / keys.length;
    expect(ring).toBeLessThan(0.3);
    expect(modulo).toBeGreaterThan(0.75);
  });
});

describe('cache', () => {
  const run = (over: Partial<CacheRun>) => {
    const { hits, misses } = runCache({
      policy: 'lru',
      pattern: 'skewed',
      capacity: 500,
      keys: 10_000,
      requests: 50_000,
      seed: 1,
      ...over,
    });
    return hits / (hits + misses);
  };

  it('gets a hit rate near capacity / keys for uniform traffic, whatever the policy', () => {
    expect(run({ pattern: 'uniform' })).toBeCloseTo(0.05, 1);
    expect(run({ pattern: 'uniform', policy: 'lfu' })).toBeCloseTo(0.05, 1);
  });

  it('does much better on skewed traffic, and LFU resists scans better than LRU', () => {
    expect(run({})).toBeGreaterThan(0.5);
    expect(run({ pattern: 'skewed-with-scans', policy: 'lfu' })).toBeGreaterThan(run({ pattern: 'skewed-with-scans' }));
  });
});

describe('queue', () => {
  const base = { producerRate: 1000, consumerRate: 200, consumers: 3, partitions: 8, capacity: 2000, seconds: 10 };

  it('grows without limit, or caps and rejects', () => {
    expect(runQueue({ ...base, policy: 'unbounded' }).depth.at(-1)).toBe(4000);
    const bounded = runQueue({ ...base, policy: 'reject' });
    expect(bounded.depth.at(-1)).toBe(2000);
    expect(bounded.rejected).toBe(2000);
  });

  it('gains nothing from more consumers than partitions', () => {
    expect(runQueue({ ...base, consumers: 12, partitions: 4, policy: 'reject' }).drainRate).toBe(800);
  });
});

describe('retries', () => {
  const base = { clients: 1000, maxRetries: 3, baseDelayMs: 400, seed: 1 } as const;

  it('multiplies load during a full outage', () => {
    expect(runRetries({ ...base, failureRate: 1, strategy: 'immediate' }).attempts).toBe(4000);
  });

  it('spreads retries out with jitter', () => {
    const peak = (strategy: 'exponential' | 'full-jitter') =>
      Math.max(...runRetries({ ...base, failureRate: 1, strategy }).slots.slice(1));
    expect(peak('exponential')).toBe(1000);
    expect(peak('full-jitter')).toBeLessThan(500);
  });
});

it('sizes a service with Little’s law', () => {
  const result = estimateCapacity({
    dailyUsers: 8_640_000,
    readsPerUser: 9,
    writesPerUser: 1,
    payloadKb: 1,
    peakFactor: 1,
    latencyMs: 100,
    concurrencyPerServer: 50,
  });
  expect(result.peakReads).toBeCloseTo(900);
  expect(result.inFlight).toBeCloseTo(100);
  expect(result.servers).toBe(4);
});

it('evicts the least recently used key', () => {
  const lru = new Lru(2);
  lru.put('a', '1');
  lru.put('b', '2');
  lru.get('a');
  expect(lru.put('c', '3')).toEqual({ kind: 'inserted', key: 'c', evicted: 'b' });
  expect(lru.order.map(([k]) => k)).toEqual(['c', 'a']);
});

describe('knapsack', () => {
  it('solves a known instance exactly', () => {
    expect(solveExactly({ weights: [1, 3, 4, 5], values: [1, 4, 5, 7], capacity: 7 })).toBe(9);
  });

  it('never beats the optimum, comes close to it, and repeats for the same seed', () => {
    const problem = createKnapsack(60, 3);
    const optimum = solveExactly(problem);
    const quantum = quantumInspired(problem, { population: 10, evaluations: 5000, seed: 1 });
    const classical = classicalGenetic(problem, { population: 50, evaluations: 5000, seed: 1 });
    for (const { best } of [quantum, classical]) {
      expect(best).toBeLessThanOrEqual(optimum);
      expect(best).toBeGreaterThan(optimum * 0.95);
    }
    expect(quantumInspired(problem, { population: 10, evaluations: 5000, seed: 1 })).toEqual(quantum);
  });
});
