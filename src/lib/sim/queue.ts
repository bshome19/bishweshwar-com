export type OverflowPolicy = 'reject' | 'drop' | 'unbounded';

export interface QueueConfig {
  producerRate: number;
  consumerRate: number;
  consumers: number;
  partitions: number;
  capacity: number;
  policy: OverflowPolicy;
  seconds: number;
}

export interface QueueResult {
  /** Messages waiting at the end of each second. */
  depth: number[];
  processed: number;
  rejected: number;
  dropped: number;
  drainRate: number;
  /** Seconds a message arriving at the end would wait. */
  finalDelay: number;
}

/** Steps a queue one second at a time. Consumers beyond the partition count sit idle, as in Kafka. */
export function runQueue(config: QueueConfig): QueueResult {
  const drainRate = config.consumerRate * Math.min(config.consumers, config.partitions);
  const result: QueueResult = { depth: [], processed: 0, rejected: 0, dropped: 0, drainRate, finalDelay: 0 };
  let depth = 0;
  for (let s = 0; s < config.seconds; s += 1) {
    const arriving = config.producerRate;
    const processed = Math.min(depth + arriving, drainRate);
    depth += arriving - processed;
    result.processed += processed;
    if (config.policy !== 'unbounded' && depth > config.capacity) {
      const excess = depth - config.capacity;
      if (config.policy === 'reject') result.rejected += excess;
      else result.dropped += excess;
      depth = config.capacity;
    }
    result.depth.push(depth);
  }
  result.finalDelay = depth / drainRate;
  return result;
}
