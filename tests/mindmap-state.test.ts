import { expect, test } from 'vitest';
import { createPillars, indexConcepts, matchConcepts, parseMastered } from '../src/lib/mindmap/state';

const concepts = indexConcepts(createPillars());
const ids = new Set(concepts.keys());

test('saved progress keeps only current concept ids', () => {
  expect([...parseMastered('["go-defer","gone",7,"go-defer"]', ids)]).toEqual(['go-defer']);
});

test.each([null, '', 'not json', '{"go-defer":true}', '"go-defer"'])(
  'bad saved progress %j reads as empty',
  (saved) => {
    expect(parseMastered(saved, ids).size).toBe(0);
  }
);

test('search ignores case and surrounding space, and matches nothing when empty', () => {
  expect(matchConcepts(concepts.values(), '  KEYSET ').map((c) => c.id)).toContain('db-pagination');
  expect(matchConcepts(concepts.values(), '   ')).toEqual([]);
});

test('every concept is indexed with its pillar', () => {
  expect(concepts.size).toBe(40);
  expect(concepts.get('aws-lb')?.pillarId).toBe('aws');
});
