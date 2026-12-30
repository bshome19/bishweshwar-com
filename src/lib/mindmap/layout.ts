import type {
  MindMapConcept,
  MindMapPillar,
  MindMapPillarId,
} from '../../data/interviewMindMap';

export interface EnrichedConcept extends MindMapConcept {
  pillarId: MindMapPillarId;
  pillarTitle: string;
  pillarShort: string;
  color: string;
}

export interface PillarState extends MindMapPillar {
  expanded: boolean;
}

export type LayoutNode =
  | { id: 'hub'; type: 'hub'; x: number; y: number; w: number }
  | { id: string; type: 'pillar'; pillar: PillarState; x: number; y: number; w: number }
  | { id: string; type: 'leaf'; leaf: EnrichedConcept; x: number; y: number; w: number };

export interface LayoutEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  thick: boolean;
  highlight: boolean;
}

export interface ViewportTransform {
  panX: number;
  panY: number;
  zoom: number;
}

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 1.8;

const HUB_W = 220;
const PILLAR_W = 228;
const LEAF_W = 304;
const LEAF_ROW_H = 38;
const PILLAR_GAP = 32;
const HUB_TO_PILLAR_X = 110;
const PILLAR_TO_LEAF_X = 242;
const COLLAPSED_BLOCK_H = 58;
const FIT_PADDING = 20;
const FIT_NODE_HALF_H = 34;
/** Below this scale the topic titles are too small to read. */
const READABLE_ZOOM = 0.75;

export function buildBezierEdgePath(edge: LayoutEdge): string {
  const midX = (edge.x1 + edge.x2) / 2;
  return `M ${edge.x1} ${edge.y1} C ${midX} ${edge.y1}, ${midX} ${edge.y2}, ${edge.x2} ${edge.y2}`;
}

export function computeMindMapLayout(
  pillars: PillarState[],
  conceptMap: Map<string, EnrichedConcept>,
  activeFilter: 'all' | MindMapPillarId,
  selectedNodeId: string | null
): { layoutNodes: LayoutNode[]; layoutEdges: LayoutEdge[] } {
  const visiblePillars = pillars.filter((p) => activeFilter === 'all' || p.id === activeFilter);
  const leftPillars = visiblePillars.filter((p) => p.side === 'left');
  const rightPillars = visiblePillars.filter((p) => p.side === 'right');

  const layoutNodes: LayoutNode[] = [];
  const layoutEdges: LayoutEdge[] = [];

  const hub: LayoutNode = { id: 'hub', type: 'hub', x: -HUB_W / 2, y: 0, w: HUB_W };
  layoutNodes.push(hub);

  const selectedConcept = selectedNodeId ? conceptMap.get(selectedNodeId) : undefined;

  const layoutSide = (sidePillars: PillarState[], direction: 'left' | 'right'): void => {
    if (sidePillars.length === 0) return;

    const heights = sidePillars.map((p) =>
      p.expanded ? Math.max(COLLAPSED_BLOCK_H, p.nodes.length * LEAF_ROW_H) : COLLAPSED_BLOCK_H
    );
    const totalH =
      heights.reduce((sum, h) => sum + h, 0) + PILLAR_GAP * (sidePillars.length - 1);
    let cursorY = -totalH / 2;

    sidePillars.forEach((p, idx) => {
      const blockH = heights[idx]!;
      const py = cursorY + blockH / 2;
      const px =
        direction === 'right'
          ? HUB_W / 2 + HUB_TO_PILLAR_X
          : -(HUB_W / 2 + HUB_TO_PILLAR_X + PILLAR_W);

      layoutNodes.push({
        id: `pillar-${p.id}`,
        type: 'pillar',
        pillar: p,
        x: px,
        y: py,
        w: PILLAR_W,
      });

      layoutEdges.push({
        x1: direction === 'right' ? hub.x + hub.w : hub.x,
        y1: hub.y,
        x2: direction === 'right' ? px : px + PILLAR_W,
        y2: py,
        color: p.color,
        thick: true,
        highlight: selectedConcept?.pillarId === p.id,
      });

      if (p.expanded) {
        const leavesH = p.nodes.length * LEAF_ROW_H;
        let leafY = py - leavesH / 2 + LEAF_ROW_H / 2;
        const gap = PILLAR_TO_LEAF_X - PILLAR_W + 46;

        for (const leaf of p.nodes) {
          const enriched = conceptMap.get(leaf.id);
          if (!enriched) continue;

          const lx = direction === 'right' ? px + PILLAR_W + gap : px - gap - LEAF_W;
          layoutNodes.push({
            id: leaf.id,
            type: 'leaf',
            leaf: enriched,
            x: lx,
            y: leafY,
            w: LEAF_W,
          });

          layoutEdges.push({
            x1: direction === 'right' ? px + PILLAR_W : px,
            y1: py,
            x2: direction === 'right' ? lx : lx + LEAF_W,
            y2: leafY,
            color: p.color,
            thick: false,
            highlight: selectedNodeId === leaf.id,
          });

          leafY += LEAF_ROW_H;
        }
      }

      cursorY += blockH + PILLAR_GAP;
    });
  };

  layoutSide(leftPillars, 'left');
  layoutSide(rightPillars, 'right');

  return { layoutNodes, layoutEdges };
}

function boundsOf(layoutNodes: LayoutNode[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const node of layoutNodes) {
    minX = Math.min(minX, node.x);
    maxX = Math.max(maxX, node.x + node.w);
    minY = Math.min(minY, node.y - FIT_NODE_HALF_H);
    maxY = Math.max(maxY, node.y + FIT_NODE_HALF_H);
  }

  return { minX, minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

/** Puts the middle of the map in the middle of the viewport at the given scale. */
function centred(
  { minX, minY, width, height }: ReturnType<typeof boundsOf>,
  viewportWidth: number,
  viewportHeight: number,
  zoom: number
): ViewportTransform {
  return {
    zoom,
    panX: (viewportWidth - width * zoom) / 2 - minX * zoom,
    panY: (viewportHeight - height * zoom) / 2 - minY * zoom,
  };
}

/** The whole map on screen, however small that makes it. */
export function computeFitTransform(
  layoutNodes: LayoutNode[],
  viewportWidth: number,
  viewportHeight: number
): ViewportTransform | null {
  if (layoutNodes.length === 0 || viewportWidth === 0 || viewportHeight === 0) return null;

  const bounds = boundsOf(layoutNodes);
  const scaleX = (viewportWidth - FIT_PADDING * 2) / bounds.width;
  const scaleY = (viewportHeight - FIT_PADDING * 2) / bounds.height;
  const zoom = Math.min(1.05, Math.max(MIN_ZOOM, Math.min(scaleX, scaleY)));
  return centred(bounds, viewportWidth, viewportHeight, zoom);
}

/**
 * The view to start from: the whole map if it stays readable. Otherwise it fills the width, as far as
 * that stays readable, and the rest is a drag away.
 */
export function computeReadableTransform(
  layoutNodes: LayoutNode[],
  viewportWidth: number,
  viewportHeight: number
): ViewportTransform | null {
  const fit = computeFitTransform(layoutNodes, viewportWidth, viewportHeight);
  if (!fit || fit.zoom >= READABLE_ZOOM) return fit;
  const bounds = boundsOf(layoutNodes);
  const widthZoom = Math.min(1.05, (viewportWidth - FIT_PADDING * 2) / bounds.width);
  return centred(bounds, viewportWidth, viewportHeight, Math.max(READABLE_ZOOM, widthZoom));
}

/** Changes the scale while the point (x, y) of the viewport stays where it is. */
export function zoomAbout(view: ViewportTransform, x: number, y: number, zoom: number): ViewportTransform {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const ratio = next / view.zoom;
  return { zoom: next, panX: x - (x - view.panX) * ratio, panY: y - (y - view.panY) * ratio };
}

export function computeCenterTransform(
  layoutNodes: LayoutNode[],
  nodeId: string,
  viewportWidth: number,
  viewportHeight: number,
  currentZoom: number
): ViewportTransform | null {
  const target = layoutNodes.find((n) => n.id === nodeId);
  if (!target || viewportWidth === 0 || viewportHeight === 0) return null;

  const zoom = Math.max(currentZoom, 0.95);
  return {
    zoom,
    panX: viewportWidth / 2 - (target.x + target.w / 2) * zoom,
    panY: viewportHeight / 2 - target.y * zoom,
  };
}
