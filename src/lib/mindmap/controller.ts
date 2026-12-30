import { type MindMapPillarId } from '../../data/interviewMindMap';
import { redraw } from './dom';
import { createDrawer } from './drawer';
import { createGlossary } from './glossary';
import {
  computeCenterTransform,
  computeFitTransform,
  computeMindMapLayout,
  computeReadableTransform,
  type EnrichedConcept,
  type LayoutNode,
} from './layout';
import { renderEdges, renderNodes } from './render';
import { createSearch } from './search';
import { createPillars, indexConcepts, loadMastered, saveMastered } from './state';
import { createMapViewport } from './viewport';

export function initInterviewMindMap(): void {
  const root = document.getElementById('interview-mind-map');
  if (!root) return;

  const edgesSvgEl = document.getElementById('mm-edges-svg');
  const nodesLayerEl = document.getElementById('mm-nodes-layer');
  const worldEl = document.getElementById('mm-world');
  const viewportEl = document.getElementById('mm-canvas-viewport');
  const zoomPctEl = document.getElementById('mm-zoom-pct');
  const masteredCountEl = document.getElementById('mm-mastered-count');
  const progressFillEl = document.getElementById('mm-progress-fill');
  const resetProgressBtn = document.getElementById('mm-reset-progress-btn');
  const pillarPillsEl = document.getElementById('mm-pillar-pills');
  const selfTestBtn = document.getElementById('mm-self-test-btn');
  const searchInputEl = document.getElementById('mm-search-input') as HTMLInputElement | null;
  const searchKbdEl = document.getElementById('mm-search-kbd');
  const searchClearBtn = document.getElementById('mm-search-clear');
  const searchDropdownEl = document.getElementById('mm-search-dropdown');
  const detailDrawerEl = document.getElementById('mm-detail-drawer');
  const drawerBackdropEl = document.getElementById('mm-drawer-backdrop');
  const drawerBodyEl = document.getElementById('mm-drawer-body');
  const closeDrawerBtn = document.getElementById('mm-close-drawer-btn');
  const glossaryModalEl = document.getElementById('mm-glossary-modal');
  const glossaryGridEl = document.getElementById('mm-glossary-grid');
  const glossarySearchEl = document.getElementById('mm-glossary-search') as HTMLInputElement | null;
  const glossaryBtn = document.getElementById('mm-glossary-btn');
  const closeGlossaryBtn = document.getElementById('mm-close-glossary-btn');
  const zoomInBtn = document.getElementById('mm-zoom-in-btn');
  const zoomOutBtn = document.getElementById('mm-zoom-out-btn');
  const fitBtn = document.getElementById('mm-fit-btn');
  const resetViewBtn = document.getElementById('mm-reset-view-btn');
  const expandAllBtn = document.getElementById('mm-expand-all-btn');
  const collapseAllBtn = document.getElementById('mm-collapse-all-btn');

  if (
    !(edgesSvgEl instanceof SVGSVGElement) ||
    !nodesLayerEl ||
    !worldEl ||
    !viewportEl ||
    !zoomPctEl ||
    !masteredCountEl ||
    !progressFillEl ||
    !resetProgressBtn ||
    !pillarPillsEl ||
    !selfTestBtn ||
    !searchInputEl ||
    !searchKbdEl ||
    !searchClearBtn ||
    !searchDropdownEl ||
    !detailDrawerEl ||
    !drawerBackdropEl ||
    !drawerBodyEl ||
    !closeDrawerBtn ||
    !glossaryModalEl ||
    !glossaryGridEl ||
    !glossarySearchEl ||
    !glossaryBtn ||
    !closeGlossaryBtn ||
    !zoomInBtn ||
    !zoomOutBtn ||
    !fitBtn ||
    !resetViewBtn ||
    !expandAllBtn ||
    !collapseAllBtn
  ) {
    return;
  }

  const pillars = createPillars();
  const pillarMap = new Map(pillars.map((p) => [p.id, p]));
  const conceptMap = indexConcepts(pillars);
  const totalConcepts = conceptMap.size;
  const masteredSet = loadMastered(new Set(conceptMap.keys()));

  let activeFilter: 'all' | MindMapPillarId = 'all';
  let resetConfirmTimer: ReturnType<typeof setTimeout> | null = null;
  let lastLayoutNodes: LayoutNode[] = [];

  const updateMasteryUI = (): void => {
    const done = masteredSet.size;
    const pct = totalConcepts > 0 ? Math.round((done / totalConcepts) * 100) : 0;
    masteredCountEl.textContent = String(done);
    root.querySelectorAll<HTMLElement>('.mm-outline [data-concept]').forEach((link) => {
      link.classList.toggle('is-known', masteredSet.has(link.dataset.concept!));
    });
    progressFillEl.style.width = `${pct}%`;
  };

  const view = createMapViewport({
    viewport: viewportEl,
    world: worldEl,
    zoomLabel: zoomPctEl,
    onShow: () => showReadable(),
  });

  const fitToScreen = (): void => {
    const rect = viewportEl.getBoundingClientRect();
    view.set(computeFitTransform(lastLayoutNodes, rect.width, rect.height));
  };

  const showReadable = (): void => {
    const rect = viewportEl.getBoundingClientRect();
    view.set(computeReadableTransform(lastLayoutNodes, rect.width, rect.height));
  };

  const centerOnNodeId = (id: string): void => {
    const rect = viewportEl.getBoundingClientRect();
    view.set(computeCenterTransform(lastLayoutNodes, id, rect.width, rect.height, view.get().zoom));
  };

  const renderMindMap = (): void => {
    const selectedId = drawer.selectedId();
    const { layoutNodes, layoutEdges } = computeMindMapLayout(
      pillars,
      conceptMap,
      activeFilter,
      selectedId
    );
    lastLayoutNodes = layoutNodes;
    renderEdges(edgesSvgEl, layoutEdges);
    renderNodes(nodesLayerEl, layoutNodes, {
      totalConcepts,
      selectedId,
      isKnown: (id) => masteredSet.has(id),
      searching: search.isActive(),
      matchIds: search.matchIds,
      onHub: fitToScreen,
      onPillar: (pillar) => {
        pillar.expanded = !pillar.expanded;
        renderMindMap();
      },
      onConcept: drawer.open,
    });
    updateMasteryUI();
  };

  const drawer = createDrawer({
    drawer: detailDrawerEl,
    backdrop: drawerBackdropEl,
    body: drawerBodyEl,
    closeButton: closeDrawerBtn,
    concepts: conceptMap,
    isKnown: (id) => masteredSet.has(id),
    toggleKnown: (id) => {
      if (!masteredSet.delete(id)) masteredSet.add(id);
      saveMastered(masteredSet);
      renderMindMap();
    },
    onSelect: () => renderMindMap(),
  });

  const glossary = createGlossary({
    modal: glossaryModalEl,
    grid: glossaryGridEl,
    search: glossarySearchEl,
    openButton: glossaryBtn,
    closeButton: closeGlossaryBtn,
  });

  const openAndCenter = (concept: EnrichedConcept): void => {
    const pillar = pillarMap.get(concept.pillarId);
    if (pillar) pillar.expanded = true;
    drawer.open(concept.id);
    centerOnNodeId(concept.id);
  };

  const search = createSearch({
    input: searchInputEl,
    shortcutHint: searchKbdEl,
    clearButton: searchClearBtn,
    dropdown: searchDropdownEl,
    concepts: conceptMap,
    onChange: () => renderMindMap(),
    onPick: (concept) => {
      activeFilter = 'all';
      renderPillarPills();
      openAndCenter(concept);
    },
  });

  const renderPillarPills = (): void => {
    const items: Array<{ id: 'all' | MindMapPillarId; label: string; color: string }> = [
      { id: 'all', label: 'All topics', color: 'var(--text-secondary)' },
      ...pillars.map((p) => ({ id: p.id, label: p.short, color: p.color })),
    ];

    const fragment = document.createDocumentFragment();
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = activeFilter === item.id ? 'mm-pillar-pill active' : 'mm-pillar-pill';
      btn.setAttribute('aria-pressed', activeFilter === item.id ? 'true' : 'false');
      btn.dataset.key = item.id;

      const dot = document.createElement('span');
      dot.className = 'mm-pillar-dot';
      dot.style.background = item.color;

      const label = document.createElement('span');
      label.textContent = item.label;

      btn.append(dot, label);
      btn.addEventListener('click', () => {
        activeFilter = item.id;
        if (activeFilter !== 'all') {
          const p = pillarMap.get(activeFilter);
          if (p) p.expanded = true;
        }
        renderPillarPills();
        renderMindMap();
        showReadable();
      });
      fragment.appendChild(btn);
    }
    redraw(pillarPillsEl, fragment);
  };

  // Inline 2-click Reset Progress (no browser confirm())
  resetProgressBtn.addEventListener('click', () => {
    if (resetProgressBtn.classList.contains('confirming')) {
      masteredSet.clear();
      saveMastered(masteredSet);
      resetProgressBtn.classList.remove('confirming');
      resetProgressBtn.textContent = 'Reset';
      if (resetConfirmTimer) {
        clearTimeout(resetConfirmTimer);
        resetConfirmTimer = null;
      }
      renderMindMap();
      drawer.render();
    } else {
      resetProgressBtn.classList.add('confirming');
      resetProgressBtn.textContent = 'Really reset?';
      if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
      resetConfirmTimer = setTimeout(() => {
        resetProgressBtn.classList.remove('confirming');
        resetProgressBtn.textContent = 'Reset';
      }, 3000);
    }
  });

  zoomInBtn.addEventListener('click', () => view.zoomBy(1.15));
  zoomOutBtn.addEventListener('click', () => view.zoomBy(0.85));
  fitBtn.addEventListener('click', fitToScreen);
  resetViewBtn.addEventListener('click', () => {
    activeFilter = 'all';
    for (const p of pillars) p.expanded = true;
    renderPillarPills();
    renderMindMap();
    showReadable();
  });

  expandAllBtn.addEventListener('click', () => {
    for (const p of pillars) p.expanded = true;
    renderMindMap();
    showReadable();
  });
  collapseAllBtn.addEventListener('click', () => {
    for (const p of pillars) p.expanded = false;
    renderMindMap();
    fitToScreen();
  });

  selfTestBtn.addEventListener('click', () => {
    const on = drawer.toggleSelfTest();
    selfTestBtn.classList.toggle('active-amber', on);
    selfTestBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  window.addEventListener('keydown', (e) => {
    const active = document.activeElement as HTMLElement | null;
    const isTyping =
      active?.tagName === 'INPUT' ||
      active?.tagName === 'TEXTAREA' ||
      active?.tagName === 'SELECT' ||
      Boolean(active?.isContentEditable);

    if (e.key === '/' && !isTyping) {
      e.preventDefault();
      searchInputEl.focus();
    } else if (e.key === 'Escape') {
      drawer.close();
      glossary.close();
      search.close();
      searchInputEl.blur();
    }
  });

  // The outline replaces the map on small screens
  root.querySelectorAll<HTMLAnchorElement>('.mm-outline [data-concept]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      drawer.open(link.dataset.concept!);
    });
  });

  renderPillarPills();
  renderMindMap();
  showReadable();

  // Deep-link support from /learn/ search (?concept=<id>)
  const initial = conceptMap.get(new URLSearchParams(window.location.search).get('concept') ?? '');
  if (initial) openAndCenter(initial);
}
