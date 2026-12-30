import { createRng } from './rng';

export type EvictionPolicy = 'lru' | 'lfu' | 'fifo';
export type AccessPattern = 'skewed' | 'uniform' | 'skewed-with-scans';

export interface CacheRun {
  policy: EvictionPolicy;
  pattern: AccessPattern;
  capacity: number;
  keys: number;
  requests: number;
  seed: number;
}

/** Draws keys with Zipf-like popularity: key i is picked in proportion to 1 / (i + 1). */
function zipf(keys: number, rng: () => number): () => number {
  const cumulative: number[] = [];
  let total = 0;
  for (let i = 0; i < keys; i += 1) {
    total += 1 / (i + 1);
    cumulative.push(total);
  }
  return () => {
    const target = rng() * total;
    let low = 0;
    let high = keys - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (cumulative[mid]! < target) low = mid + 1;
      else high = mid;
    }
    return low;
  };
}

export function accessSequence({ pattern, keys, requests, seed }: CacheRun): number[] {
  const rng = createRng(seed);
  const popular = zipf(keys, rng);
  const sequence: number[] = [];
  let scan = keys;
  for (let i = 0; i < requests; i += 1) {
    if (pattern === 'uniform') sequence.push(Math.floor(rng() * keys));
    // A background job that reads a run of keys nobody else asks for.
    else if (pattern === 'skewed-with-scans' && i % 5000 < 1500) sequence.push((scan += 1));
    else sequence.push(popular());
  }
  return sequence;
}

/** Replays the traffic through a real cache and returns how many reads hit. */
export function runCache(run: CacheRun): { hits: number; misses: number } {
  const { policy, capacity } = run;
  // A Map keeps insertion order, so its first key is the oldest (FIFO) or the least recently used (LRU).
  const entries = new Map<number, number>();
  const byCount = new Map<number, Set<number>>();
  let hits = 0;
  let lowest = 1;

  const place = (key: number, count: number) => {
    entries.set(key, count);
    if (!byCount.has(count)) byCount.set(count, new Set());
    byCount.get(count)!.add(key);
  };

  const sequence = accessSequence(run);
  for (const key of sequence) {
    const count = entries.get(key);
    if (count !== undefined) {
      hits += 1;
      if (policy === 'lru') {
        entries.delete(key);
        entries.set(key, 1);
      } else if (policy === 'lfu') {
        byCount.get(count)!.delete(key);
        if (byCount.get(count)!.size === 0) {
          byCount.delete(count);
          if (lowest === count) lowest = count + 1;
        }
        place(key, count + 1);
      }
      continue;
    }
    if (entries.size >= capacity) {
      if (policy === 'lfu') {
        const group = byCount.get(lowest)!;
        const victim = group.values().next().value!;
        group.delete(victim);
        if (group.size === 0) byCount.delete(lowest);
        entries.delete(victim);
      } else {
        entries.delete(entries.keys().next().value!);
      }
    }
    if (policy === 'lfu') {
      place(key, 1);
      lowest = 1;
    } else {
      entries.set(key, 1);
    }
  }
  return { hits, misses: sequence.length - hits };
}
