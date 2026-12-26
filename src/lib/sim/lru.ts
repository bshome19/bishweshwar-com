export type LruOutcome =
  | { kind: 'hit'; key: string; value: string }
  | { kind: 'miss'; key: string }
  | { kind: 'inserted'; key: string; evicted?: string }
  | { kind: 'updated'; key: string };

/** LRU cache whose order, most recent first, can be read back and drawn. */
export class Lru {
  private readonly entries = new Map<string, string>();

  constructor(readonly capacity: number) {}

  get(key: string): LruOutcome {
    const value = this.entries.get(key);
    if (value === undefined) return { kind: 'miss', key };
    this.entries.delete(key);
    this.entries.set(key, value);
    return { kind: 'hit', key, value };
  }

  put(key: string, value: string): LruOutcome {
    if (this.entries.delete(key)) {
      this.entries.set(key, value);
      return { kind: 'updated', key };
    }
    let evicted: string | undefined;
    if (this.entries.size >= this.capacity) {
      evicted = this.entries.keys().next().value;
      this.entries.delete(evicted!);
    }
    this.entries.set(key, value);
    return { kind: 'inserted', key, evicted };
  }

  get order(): [string, string][] {
    return [...this.entries].reverse();
  }
}
