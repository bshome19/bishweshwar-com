/** Draws the map's edges and node buttons from a computed layout. */
import { createEl, redraw } from './dom';
import { buildBezierEdgePath, type LayoutEdge, type LayoutNode, type PillarState } from './layout';

export function renderEdges(svg: SVGSVGElement, edges: LayoutEdge[]): void {
  const fragment = document.createDocumentFragment();
  for (const edge of edges) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', buildBezierEdgePath(edge));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-width', edge.highlight ? '2.5' : edge.thick ? '2.2' : '1.5');
    path.setAttribute('stroke-opacity', edge.highlight ? '0.95' : edge.thick ? '0.58' : '0.38');
    path.style.stroke = edge.color;
    fragment.appendChild(path);
  }
  svg.replaceChildren(fragment);
}

interface NodeState {
  totalConcepts: number;
  selectedId: string | null;
  isKnown: (id: string) => boolean;
  searching: boolean;
  matchIds: ReadonlySet<string>;
  onHub: () => void;
  onPillar: (pillar: PillarState) => void;
  onConcept: (id: string) => void;
}

function hubButton(button: HTMLButtonElement, state: NodeState): void {
  button.className = 'mm-node mm-node-hub';
  button.dataset.key = 'hub';
  button.setAttribute('aria-label', 'Fit the whole map on screen');
  button.append(
    createEl('span', 'mm-node-hub-title', 'Backend and cloud'),
    createEl('span', 'mm-node-hub-sub', `${state.totalConcepts} concepts`)
  );
}

function pillarButton(button: HTMLButtonElement, pillar: PillarState, state: NodeState): void {
  button.className = 'mm-node mm-node-pillar';
  button.dataset.key = pillar.id;
  button.style.setProperty('--pillar-color', pillar.color);
  button.setAttribute('aria-expanded', pillar.expanded ? 'true' : 'false');

  const known = pillar.nodes.filter((n) => state.isKnown(n.id)).length;
  const info = createEl('span', 'mm-node-pillar-info');
  info.append(
    createEl('span', 'mm-node-pillar-title', pillar.title),
    createEl('span', 'mm-node-pillar-meta', `${known} of ${pillar.nodes.length} known`)
  );
  const chip = createEl(
    'span',
    'mm-node-toggle-chip',
    pillar.expanded ? '−' : `+${pillar.nodes.length}`
  );
  button.append(info, chip);
}

function conceptButton(
  button: HTMLButtonElement,
  leaf: Extract<LayoutNode, { type: 'leaf' }>['leaf'],
  state: NodeState
): void {
  const known = state.isKnown(leaf.id);
  button.className = 'mm-node mm-node-leaf';
  button.dataset.key = leaf.id;
  button.dataset.concept = leaf.id;
  button.style.setProperty('--pillar-color', leaf.color);
  button.classList.toggle('selected', state.selectedId === leaf.id);
  button.classList.toggle('mastered', known);
  button.classList.toggle('search-match', state.matchIds.has(leaf.id));
  button.classList.toggle('dimmed', state.searching && !state.matchIds.has(leaf.id));

  const title = createEl('span', 'mm-node-leaf-title', leaf.title);
  title.title = leaf.title;
  button.appendChild(title);

  if (!known) {
    button.appendChild(createEl('span', 'mm-leaf-dot'));
    return;
  }
  const check = createEl('span', 'mm-check-badge', '✓');
  check.setAttribute('role', 'img');
  check.setAttribute('aria-label', 'Known');
  button.appendChild(check);
}

export function renderNodes(layer: HTMLElement, nodes: LayoutNode[], state: NodeState): void {
  const fragment = document.createDocumentFragment();
  for (const item of nodes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.left = `${item.x}px`;
    button.style.top = `${item.y}px`;
    button.style.width = `${item.w}px`;

    let activate: () => void;
    if (item.type === 'hub') {
      hubButton(button, state);
      activate = state.onHub;
    } else if (item.type === 'pillar') {
      pillarButton(button, item.pillar, state);
      activate = () => state.onPillar(item.pillar);
    } else {
      conceptButton(button, item.leaf, state);
      activate = () => state.onConcept(item.leaf.id);
    }

    button.addEventListener('click', (e) => {
      e.stopPropagation();
      activate();
    });
    fragment.appendChild(button);
  }
  redraw(layer, fragment);
}
