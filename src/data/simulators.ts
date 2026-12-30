/** Simulators a lesson can embed. The content schema only accepts these keys, so a lesson can never advertise one that does not exist. */
export const SIMULATORS = {
  'http-retries': { title: 'HTTP retries', anchor: 'http-sim', blurb: 'Lose packets, retry, and watch latency grow.' },
  cache: {
    title: 'Cache eviction',
    anchor: 'cache-sim',
    blurb: 'Change the hit rate and see what reaches the database.',
  },
  'consistent-hashing': {
    title: 'Consistent hashing',
    anchor: 'hashing-sim',
    blurb: 'Remove a node and count the keys that move.',
  },
  'rate-limiter': {
    title: 'Rate limiting',
    anchor: 'ratelimit-sim',
    blurb: 'Send the same traffic through four algorithms.',
  },
  failover: {
    title: 'Redis failover',
    anchor: 'failover-sim',
    blurb: 'Stop Redis and watch the circuit breaker react.',
  },
  'queue-backpressure': {
    title: 'Queue backpressure',
    anchor: 'queue-sim',
    blurb: 'Outrun the consumers and watch lag build.',
  },
  'lru-cache': { title: 'LRU pointers', anchor: 'lru-sim', blurb: 'Step through the linked list behind an LRU cache.' },
  capacity: {
    title: 'Capacity calculator',
    anchor: 'capacity-sim',
    blurb: 'Turn users into requests, storage and servers.',
  },
  tradeoffs: {
    title: 'Trade-off scenarios',
    anchor: 'tradeoff-sim',
    blurb: 'Pick consistency or latency and see what it costs.',
  },
} as const;

export type SimulatorId = keyof typeof SIMULATORS;
export const SIMULATOR_IDS = Object.keys(SIMULATORS) as [SimulatorId, ...SimulatorId[]];
