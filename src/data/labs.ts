export const LAB_CATEGORY_IDS = ['go', 'distributed-systems', 'quantum', 'rust', 'ai', 'cryptography'] as const;
export type LabCategoryId = (typeof LAB_CATEGORY_IDS)[number];

export const LAB_CATEGORIES: Record<LabCategoryId, { title: string; description: string }> = {
  go: { title: 'Go', description: 'Lock sharding, allocation-free hot paths and how to benchmark them honestly.' },
  'distributed-systems': {
    title: 'Distributed systems',
    description: 'What happens to a service when the thing it depends on stops answering.',
  },
  quantum: {
    title: 'Quantum computing',
    description: 'Qubits, rotation gates and search algorithms inspired by them.',
  },
  rust: { title: 'Rust', description: 'Ownership and concurrency, learned by writing a small terminal game.' },
  ai: {
    title: 'AI for engineering',
    description: 'Using language models where their output can be checked by a compiler.',
  },
  cryptography: { title: 'Cryptography', description: 'Using authenticated encryption without the usual mistakes.' },
};
