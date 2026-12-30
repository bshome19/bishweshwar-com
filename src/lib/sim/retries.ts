import { createRng } from './rng';

export interface RetryConfig {
  clients: number;
  /** Chance that one attempt fails. */
  failureRate: number;
  maxRetries: number;
  baseDelayMs: number;
  strategy: 'immediate' | 'exponential' | 'full-jitter';
  seed: number;
}

export interface RetryResult {
  attempts: number;
  succeeded: number;
  /** Attempts reaching the server in each 100 ms slot. */
  slots: number[];
  slotMs: number;
}

const SLOTS = 40;
const SLOT_MS = 100;

export function delayBefore(retry: number, config: RetryConfig, rng: () => number): number {
  if (config.strategy === 'immediate') return 0;
  const ceiling = config.baseDelayMs * 2 ** (retry - 1);
  return config.strategy === 'full-jitter' ? rng() * ceiling : ceiling;
}

/** Clients that all call at t = 0 and retry on failure, each attempt taking 100 ms to fail. */
export function runRetries(config: RetryConfig): RetryResult {
  const rng = createRng(config.seed);
  const result: RetryResult = { attempts: 0, succeeded: 0, slots: Array(SLOTS).fill(0), slotMs: SLOT_MS };
  for (let c = 0; c < config.clients; c += 1) {
    let at = 0;
    for (let attempt = 0; attempt <= config.maxRetries; attempt += 1) {
      if (attempt > 0) at += SLOT_MS + delayBefore(attempt, config, rng);
      result.attempts += 1;
      const slot = Math.min(SLOTS - 1, Math.floor(at / SLOT_MS));
      result.slots[slot] = result.slots[slot]! + 1;
      if (rng() >= config.failureRate) {
        result.succeeded += 1;
        break;
      }
    }
  }
  return result;
}
