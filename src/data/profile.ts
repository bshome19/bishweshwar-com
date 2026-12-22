import { SITE } from './site';

export interface ResumeProject {
  title: string;
  description: string;
}

export interface ContactChannel {
  name: string;
  handle: string;
  href: string;
}

export interface SnapshotItem {
  label: string;
  value: string;
  href?: string;
}

export interface SimulatorPreview {
  icon: string;
  label: string;
}

export const RESUME_SUMMARY =
  'Senior Software Engineer with 6+ years of experience in backend and distributed systems, specializing in Go and Python. Experienced in building scalable microservices and AI-driven engineering workflows, with a strong focus on reliability, developer productivity, and operational efficiency. Currently exploring Rust and Quantum Computing, with an interest in building practical solutions in emerging technologies.';

export const RESUME_PROJECTS: ResumeProject[] = [
  {
    title: 'RateShield - High-Performance Distributed Rate Limiter',
    description:
      'Engineered a zero-allocation Go rate limiter achieving sub-40ns execution, using a 64-shard in-memory engine, atomic Redis Lua scripting, and multi-tier failover.',
  },
  {
    title: 'Quantum Genetic Algorithm for Optimization',
    description:
      'Implemented a Quantum Genetic Algorithm to solve the Knapsack optimization problem, combining quantum computing principles with evolutionary optimization techniques.',
  },
  {
    title: 'E-commerce web-app for handicrafts',
    description:
      'Orchestrated the backend of a web application, building multiple REST APIs with Go and the Gin framework, utilizing MongoDB as the database.',
  },
];

export const CONTACT_CHANNELS: ContactChannel[] = [
  {
    name: 'LinkedIn',
    handle: '/in/bshome19 ↗',
    href: SITE.social.linkedin,
  },
  {
    name: 'GitHub',
    handle: '/bshome19 ↗',
    href: SITE.social.github,
  },
  {
    name: 'Medium',
    handle: '/@bshome19 ↗',
    href: SITE.social.medium,
  },
];

export const ABOUT_SNAPSHOT: SnapshotItem[] = [
  { label: 'Current Role:', value: 'SDE III @ F5 Networks' },
  { label: 'Experience:', value: '6+ Years' },
  { label: 'Location:', value: SITE.location },
  { label: 'Specialization:', value: 'Go, Distributed Systems, AI Workflows' },
  { label: 'Email:', value: SITE.email, href: `mailto:${SITE.email}` },
];

export const HOME_SIMULATOR_PREVIEWS: SimulatorPreview[] = [
  { icon: '⚡', label: 'Consistent Hashing Ring' },
  { icon: '🛡️', label: 'Multi-Strategy Rate Limiter' },
  { icon: '🚀', label: 'LRU Cache + Doubly Linked List' },
  { icon: '🧮', label: "Little's Law Capacity Calculator" },
  { icon: '🌐', label: 'Network RTT & Retry Storms' },
  { icon: '📬', label: 'Queue Backpressure & Lag' },
];
