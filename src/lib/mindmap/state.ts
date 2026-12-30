/** The map's data and saved progress. No DOM here, so it can be unit tested. */
import {
  INTERVIEW_MAP_STORAGE_KEY,
  INTERVIEW_MIND_MAP_PILLARS,
} from '../../data/interviewMindMap';
import type { EnrichedConcept, PillarState } from './layout';

export function createPillars(): PillarState[] {
  return INTERVIEW_MIND_MAP_PILLARS.map((p) => ({ ...p, expanded: true }));
}

export function indexConcepts(pillars: PillarState[]): Map<string, EnrichedConcept> {
  const concepts = new Map<string, EnrichedConcept>();
  for (const pillar of pillars) {
    for (const node of pillar.nodes) {
      concepts.set(node.id, {
        ...node,
        pillarId: pillar.id,
        pillarTitle: pillar.title,
        pillarShort: pillar.short,
        color: pillar.color,
      });
    }
  }
  return concepts;
}

/** Reads saved progress, dropping anything that is not a current concept id. */
export function parseMastered(saved: string | null, validIds: ReadonlySet<string>): Set<string> {
  try {
    const items: unknown = JSON.parse(saved || '[]');
    if (!Array.isArray(items)) return new Set();
    return new Set(items.filter((i): i is string => typeof i === 'string' && validIds.has(i)));
  } catch {
    return new Set();
  }
}

export function loadMastered(validIds: ReadonlySet<string>): Set<string> {
  try {
    return parseMastered(localStorage.getItem(INTERVIEW_MAP_STORAGE_KEY), validIds);
  } catch {
    return new Set(); // storage is blocked
  }
}

export function saveMastered(mastered: ReadonlySet<string>): void {
  try {
    localStorage.setItem(INTERVIEW_MAP_STORAGE_KEY, JSON.stringify([...mastered]));
  } catch {
    // storage is blocked or full
  }
}

export function matchConcepts(
  concepts: Iterable<EnrichedConcept>,
  query: string
): EnrichedConcept[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  return [...concepts].filter((c) =>
    [c.title, c.pillarTitle, ...c.points, c.trap, c.question].join(' ').toLowerCase().includes(term)
  );
}
