/** FNV-1a with a final mix, so that similar keys land far apart. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface RingPoint {
  position: number;
  node: string;
}

export function buildRing(nodes: string[], virtualNodes: number): RingPoint[] {
  return nodes
    .flatMap((node) =>
      Array.from({ length: virtualNodes }, (_, i) => ({ position: hash32(`${node}#${i}`), node })),
    )
    .sort((a, b) => a.position - b.position);
}

/** The first point clockwise from the key's position. */
export function ownerOf(ring: RingPoint[], key: string): string {
  const target = hash32(key);
  let low = 0;
  let high = ring.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (ring[mid]!.position < target) low = mid + 1;
    else high = mid;
  }
  return ring[low % ring.length]!.node;
}

export function assign(keys: string[], nodes: string[], virtualNodes: number): string[] {
  const ring = buildRing(nodes, virtualNodes);
  return keys.map((key) => ownerOf(ring, key));
}

export function assignModulo(keys: string[], nodes: string[]): string[] {
  return keys.map((key) => nodes[hash32(key) % nodes.length]!);
}

export function countMoved(before: string[], after: string[]): number {
  return before.reduce((moved, node, i) => moved + (node === after[i] ? 0 : 1), 0);
}
