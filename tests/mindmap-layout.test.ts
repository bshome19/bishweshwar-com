import { expect, test } from 'vitest';
import { computeReadableTransform, zoomAbout, type LayoutNode } from '../src/lib/mindmap/layout';

const leaf = (x: number, y: number) => ({ id: `${x}:${y}`, type: 'hub' as const, x, y, w: 200 }) as LayoutNode;
const big = [leaf(-900, -600), leaf(700, 600)];

test('the first view never shrinks a large map below a readable size, and stays centred', () => {
  const view = computeReadableTransform(big, 1200, 600)!;
  expect(view.zoom).toBe(0.75);
  expect(view.panX).toBe(600);
  expect(view.panY).toBe(300);
});

test('a tall map fills the width, so no column is cut off', () => {
  const view = computeReadableTransform([leaf(-600, -900), leaf(400, 900)], 1240, 600)!;
  expect(view.zoom).toBe(1);
});

test('a small map is shown whole', () => {
  const view = computeReadableTransform([leaf(-100, 0)], 1200, 600)!;
  expect(view.zoom).toBe(1.05);
});

test('zooming keeps the point under the fingers still, within the limits', () => {
  const view = zoomAbout({ panX: 0, panY: 0, zoom: 1 }, 100, 50, 1.5);
  expect(view).toEqual({ panX: -50, panY: -25, zoom: 1.5 });
  expect(zoomAbout(view, 0, 0, 99).zoom).toBe(1.8);
});
