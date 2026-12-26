export type Level = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export const LEVEL_LABELS: Record<Level, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
};

export interface Track {
  title: string;
  level: Level;
  description: string;
}

/** Tracks in reading order. */
const TRACKS = {
  'foundations': {
    title: 'How computers work',
    level: 'beginner',
    description: 'The memory hierarchy, latency, throughput and trade-offs. Everything later depends on these.',
  },
  'networking': {
    title: 'How data travels',
    level: 'beginner',
    description: 'TCP, UDP, QUIC, DNS and TLS, and what each one costs in round trips.',
  },
  'apis': {
    title: 'How services talk',
    level: 'beginner',
    description: 'REST, GraphQL, gRPC and WebSockets, and how to change an API without breaking its clients.',
  },
  'databases': {
    title: 'How databases work',
    level: 'intermediate',
    description: 'Indexes, B-trees and LSM-trees, then what replication and sharding cost.',
  },
  'caching': {
    title: 'Caching',
    level: 'intermediate',
    description: 'Where to cache, what to evict, and how to stop a cache from taking the database down.',
  },
  'distributed-systems': {
    title: 'Distributed systems',
    level: 'intermediate',
    description: 'Partial failure, CAP and PACELC, and how a group of machines agrees with Raft.',
  },
  'messaging': {
    title: 'Messaging and streams',
    level: 'intermediate',
    description: 'Queues, logs, change data capture, delivery guarantees and what to do when consumers fall behind.',
  },
  'reliability': {
    title: 'Reliability',
    level: 'advanced',
    description: 'Timeouts, retries, circuit breakers, bulkheads and load shedding.',
  },
  'scalability': {
    title: 'Scalability',
    level: 'advanced',
    description: 'Estimating load with simple arithmetic, and finding the next bottleneck before users do.',
  },
  'hld': {
    title: 'High-level design',
    level: 'intermediate',
    description: 'A repeatable way to design a system, and how to choose between architecture styles.',
  },
  'lld': {
    title: 'Low-level design',
    level: 'intermediate',
    description: 'Turning requirements into classes, and what the SOLID principles are for.',
  },
  'patterns': {
    title: 'Design patterns',
    level: 'intermediate',
    description: 'Patterns in code and between services, each introduced by the problem it solves.',
  },
  'machine-coding': {
    title: 'Machine coding',
    level: 'advanced',
    description: 'Four complete designs in code: a parking lot, an elevator, a cache and a rate limiter.',
  },
  'security': {
    title: 'Security',
    level: 'advanced',
    description: 'Zero trust, mutual TLS, sessions, JWTs and OAuth 2.0.',
  },
  'observability': {
    title: 'Observability',
    level: 'advanced',
    description: 'Metrics, logs and traces, and using error budgets to decide what to work on.',
  },
  'cloud': {
    title: 'Cloud',
    level: 'advanced',
    description: 'What the basic cloud services cost, and how to plan for losing a region.',
  },
  'ai-architecture': {
    title: 'AI systems',
    level: 'advanced',
    description: 'Building on language models: agents, retrieval and failure modes that ordinary services do not have.',
  },
  'case-studies': {
    title: 'Case studies',
    level: 'intermediate',
    description: 'A URL shortener, a rate limiter and a chat system, grown step by step.',
  },
  'expert': {
    title: 'Technical leadership',
    level: 'expert',
    description: 'Architecture reviews, decision records, and what to read next.',
  },
  'golang-internals': {
    title: 'Go in depth',
    level: 'intermediate',
    description: 'Memory, receivers, defer, channels, worker pools and profiling.',
  },
  'containers-kubernetes': {
    title: 'Containers and Kubernetes',
    level: 'intermediate',
    description: 'How containers work, small Go images, and debugging a cluster.',
  },
} as const satisfies Record<string, Track>;

export type TrackId = keyof typeof TRACKS;

export const LEARN_TRACKS: Record<TrackId, Track> = TRACKS;
export const LEARN_TRACK_IDS = Object.keys(TRACKS) as [TrackId, ...TrackId[]];

export interface LearningPath {
  title: string;
  description: string;
  tracks: TrackId[];
}

export const LEARNING_PATHS: LearningPath[] = [
  {
    title: 'From one machine to many',
    description: 'Start here if system design is new to you. It goes from memory and networks to distributed systems.',
    tracks: ['foundations', 'networking', 'apis', 'databases', 'caching', 'distributed-systems'],
  },
  {
    title: 'Running systems under load',
    description: 'For services that already have users: capacity, failure, queues and knowing what is going on.',
    tracks: ['scalability', 'reliability', 'messaging', 'observability', 'case-studies'],
  },
  {
    title: 'Go backend engineer',
    description: 'The Go runtime, the containers it ships in, and the code design rounds of an interview.',
    tracks: ['golang-internals', 'containers-kubernetes', 'lld', 'patterns', 'machine-coding'],
  },
  {
    title: 'Building with language models',
    description: 'Treats a model as one more unreliable dependency, with some failure modes of its own.',
    tracks: ['ai-architecture', 'distributed-systems', 'reliability', 'observability'],
  },
  {
    title: 'Making decisions that last',
    description: 'For senior engineers moving toward staff and architect roles.',
    tracks: ['expert', 'hld', 'reliability', 'security', 'cloud'],
  },
];
