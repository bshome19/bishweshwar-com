import { globSync } from 'node:fs';
import { expect, test } from 'vitest';
import { INTERVIEW_GLOSSARY, INTERVIEW_MIND_MAP_PILLARS, TOTAL_MIND_MAP_CONCEPTS } from '../src/data/interviewMindMap';

const nodes = INTERVIEW_MIND_MAP_PILLARS.flatMap((pillar) => pillar.nodes);
const lessons = new Set(
  globSync('src/content/learn/*/*.md').map((file) => {
    const [track, name] = file.split('/').slice(-2);
    return `/learn/${track}/${name.replace(/^\d+-/, '').replace(/\.md$/, '')}/`;
  })
);

test('the map has 5 pillars of 8 concepts and 30 glossary terms', () => {
  expect(INTERVIEW_MIND_MAP_PILLARS.map((p) => p.id)).toEqual(['go', 'db', 'aws', 'k8s', 'sys']);
  expect(INTERVIEW_MIND_MAP_PILLARS.map((p) => p.nodes.length)).toEqual([8, 8, 8, 8, 8]);
  expect(TOTAL_MIND_MAP_CONCEPTS).toBe(40);
  expect(INTERVIEW_GLOSSARY).toHaveLength(30);
});

test('ids and glossary terms are unique, because saved progress refers to them', () => {
  expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
  expect(new Set(INTERVIEW_GLOSSARY.map((g) => g.term)).size).toBe(INTERVIEW_GLOSSARY.length);
});

test.each(nodes.map((n) => [n.id, n] as const))('%s is complete and links to a real lesson', (_id, node) => {
  expect(node.points.length).toBeGreaterThanOrEqual(3);
  for (const text of [node.title, node.trap, node.question]) expect(text.trim()).not.toBe('');
  if (node.lessonUrl) expect(lessons).toContain(node.lessonUrl);
});
