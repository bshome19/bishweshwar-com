import {
  INTERVIEW_GLOSSARY,
  INTERVIEW_MAP_STORAGE_KEY,
  INTERVIEW_MIND_MAP_PILLARS,
  type MindMapPillarId,
} from '../../data/interviewMindMap';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  buildBezierEdgePath,
  computeCenterTransform,
  computeFitTransform,
  computeMindMapLayout,
  type EnrichedConcept,
  type LayoutNode,
  type PillarState,
} from './layout';

function appendFormattedCodeText(container: HTMLElement, text: string): void {
  const pattern = /`([^`]+)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const codeEl = document.createElement('code');
    codeEl.className = 'mm-code-inline';
    codeEl.textContent = match[1];
    container.appendChild(codeEl);
    lastIndex = pattern.lastIndex;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function isSafeInternalUrl(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//');
}

function loadMasteredIds(validIds: Set<string>): Set<string> {
  const mastered = new Set<string>();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(INTERVIEW_MAP_STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) {
      for (const item of saved) {
        if (typeof item === 'string' && validIds.has(item)) {
          mastered.add(item);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return mastered;
}

function persistMasteredIds(mastered: Set<string>): void {
  try {
    localStorage.setItem(INTERVIEW_MAP_STORAGE_KEY, JSON.stringify([...mastered]));
  } catch {
    // ignore storage errors
  }
}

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

  const pillars: PillarState[] = INTERVIEW_MIND_MAP_PILLARS.map((p) => ({
    ...p,
    expanded: true,
  }));

  const conceptMap = new Map<string, EnrichedConcept>();
  const pillarMap = new Map<MindMapPillarId, PillarState>();
  for (const pillar of pillars) {
    pillarMap.set(pillar.id, pillar);
    for (const node of pillar.nodes) {
      conceptMap.set(node.id, {
        ...node,
        pillarId: pillar.id,
        pillarTitle: pillar.title,
        pillarShort: pillar.short,
        color: pillar.color,
      });
    }
  }

  const totalConcepts = conceptMap.size;
  const masteredSet = loadMasteredIds(new Set(conceptMap.keys()));

  let activeFilter: 'all' | MindMapPillarId = 'all';
  let selectedNodeId: string | null = null;
  let selfTestMode = false;
  let answerRevealed = false;
  let searchQuery = '';
  const searchMatchIds = new Set<string>();
  let resetConfirmTimer: ReturnType<typeof setTimeout> | null = null;

  let panX = 0;
  let panY = 0;
  let zoom = 0.85;
  let lastLayoutNodes: LayoutNode[] = [];

  /** While a panel is open, keeps keyboard and screen reader focus out of the page behind it. */
  const setPageInert = (inert: boolean): void => {
    document
      .querySelectorAll<HTMLElement>('.site-header, .site-footer, .mm-top-bar, .mm-filter-bar, .mm-workspace')
      .forEach((el) => {
        el.inert = inert;
      });
  };

  /** Replaces a group of buttons and gives focus back to the one that had it. */
  const redraw = (container: HTMLElement, content: DocumentFragment): void => {
    const focused = container.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.key
      : undefined;
    container.replaceChildren(content);
    if (!focused) return;
    [...container.querySelectorAll<HTMLElement>('[data-key]')]
      .find((el) => el.dataset.key === focused)
      ?.focus({ preventScroll: true });
  };

  const updateMasteryUI = (): void => {
    const done = masteredSet.size;
    const pct = totalConcepts > 0 ? Math.round((done / totalConcepts) * 100) : 0;
    masteredCountEl.textContent = String(done);
    root.querySelectorAll<HTMLElement>('.mm-outline [data-concept]').forEach((link) => {
      link.classList.toggle('is-known', masteredSet.has(link.dataset.concept!));
    });
    progressFillEl.style.width = `${pct}%`;
  };

  const applyTransform = (): void => {
    worldEl.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    zoomPctEl.textContent = `${Math.round(zoom * 100)}%`;
  };

  const fitToScreen = (): void => {
    const rect = viewportEl.getBoundingClientRect();
    const transform = computeFitTransform(lastLayoutNodes, rect.width, rect.height);
    if (!transform) return;
    zoom = transform.zoom;
    panX = transform.panX;
    panY = transform.panY;
    applyTransform();
  };

  const centerOnNodeId = (id: string): void => {
    const rect = viewportEl.getBoundingClientRect();
    const transform = computeCenterTransform(lastLayoutNodes, id, rect.width, rect.height, zoom);
    if (!transform) return;
    zoom = transform.zoom;
    panX = transform.panX;
    panY = transform.panY;
    applyTransform();
  };

  const renderDrawerContent = (): void => {
    if (!selectedNodeId) return;
    const concept = conceptMap.get(selectedNodeId);
    if (!concept) return;

    const isMastered = masteredSet.has(concept.id);
    const isHidden = selfTestMode && !answerRevealed;
    const fragment = document.createDocumentFragment();

    const badge = document.createElement('span');
    badge.className = 'mm-concept-badge';
    badge.style.setProperty('--pillar-color', concept.color);
    const badgeDot = document.createElement('span');
    badgeDot.className = 'mm-pillar-dot';
    badgeDot.style.background = concept.color;
    badge.append(badgeDot, document.createTextNode(concept.pillarTitle));
    fragment.appendChild(badge);

    const title = document.createElement('h2');
    title.id = 'mm-concept-title';
    title.className = 'mm-concept-title';
    title.textContent = concept.title;
    fragment.appendChild(title);

    const questionCard = document.createElement('div');
    questionCard.className = 'mm-section-card mm-question-card';
    const questionLabel = document.createElement('div');
    questionLabel.className = 'mm-section-label mm-label-amber';
    questionLabel.textContent = 'Question';
    const questionText = document.createElement('p');
    questionText.className = 'mm-section-text';
    appendFormattedCodeText(questionText, concept.question);
    questionCard.append(questionLabel, questionText);

    if (isHidden) {
      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'mm-reveal-btn';
      revealBtn.textContent = 'Show answer';
      revealBtn.addEventListener('click', () => {
        answerRevealed = true;
        renderDrawerContent();
        drawerBodyEl.querySelector<HTMLElement>('.mm-label-primary')?.focus();
      });
      questionCard.appendChild(revealBtn);
    }
    fragment.appendChild(questionCard);

    // Leave the answer out of the page entirely, so that screen readers don't give it away
    if (isHidden) {
      drawerBodyEl.replaceChildren(fragment);
      return;
    }

    const coreCard = document.createElement('div');
    coreCard.className = 'mm-section-card';
    const coreLabel = document.createElement('div');
    coreLabel.className = 'mm-section-label mm-label-primary';
    coreLabel.textContent = 'Answer';
    coreLabel.tabIndex = -1;
    const pointsList = document.createElement('ul');
    pointsList.className = 'mm-points-list';
    for (const pt of concept.points) {
      const li = document.createElement('li');
      appendFormattedCodeText(li, pt);
      pointsList.appendChild(li);
    }
    coreCard.append(coreLabel, pointsList);
    fragment.appendChild(coreCard);

    const trapCard = document.createElement('div');
    trapCard.className = 'mm-section-card mm-trap-card';
    const trapLabel = document.createElement('div');
    trapLabel.className = 'mm-section-label mm-label-rose';
    trapLabel.textContent = 'Common mistake';
    const trapText = document.createElement('p');
    trapText.className = 'mm-section-text';
    appendFormattedCodeText(trapText, concept.trap);
    trapCard.append(trapLabel, trapText);
    fragment.appendChild(trapCard);

    if (concept.lessonUrl && isSafeInternalUrl(concept.lessonUrl)) {
      const lessonLink = document.createElement('a');
      lessonLink.href = concept.lessonUrl;
      lessonLink.className = 'mm-lesson-link-btn';
      lessonLink.textContent = 'Read the lesson';
      fragment.appendChild(lessonLink);
    }

    const masterBtn = document.createElement('button');
    masterBtn.type = 'button';
    masterBtn.dataset.key = 'known';
    masterBtn.className = isMastered ? 'mm-master-btn is-mastered' : 'mm-master-btn';
    masterBtn.textContent = isMastered ? 'Known. Click to undo' : 'I know this';
    masterBtn.addEventListener('click', () => {
      if (masteredSet.has(concept.id)) masteredSet.delete(concept.id);
      else masteredSet.add(concept.id);
      persistMasteredIds(masteredSet);
      renderMindMap();
      renderDrawerContent();
    });
    fragment.appendChild(masterBtn);

    redraw(drawerBodyEl, fragment);
  };

  const openConceptDrawer = (conceptId: string): void => {
    if (!conceptMap.has(conceptId)) return;
    selectedNodeId = conceptId;
    answerRevealed = false;
    renderMindMap();
    renderDrawerContent();
    detailDrawerEl.classList.add('open');
    drawerBackdropEl.classList.add('open');
    detailDrawerEl.inert = false;
    setPageInert(true);
    closeDrawerBtn.focus({ preventScroll: true });
  };

  const closeConceptDrawer = (): void => {
    if (detailDrawerEl.inert) return;
    detailDrawerEl.classList.remove('open');
    drawerBackdropEl.classList.remove('open');
    detailDrawerEl.inert = true;
    setPageInert(false);
    // Opening a concept redraws the map, so look its button up again
    const opener = [...document.querySelectorAll<HTMLElement>('[data-concept]')].find(
      (el) => el.dataset.concept === selectedNodeId && el.offsetParent !== null
    );
    opener?.focus({ preventScroll: true });
  };

  const renderMindMap = (): void => {
    const { layoutNodes, layoutEdges } = computeMindMapLayout(
      pillars,
      conceptMap,
      activeFilter,
      selectedNodeId
    );
    lastLayoutNodes = layoutNodes;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svgFragment = document.createDocumentFragment();
    for (const edge of layoutEdges) {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', buildBezierEdgePath(edge));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke-width', edge.highlight ? '2.5' : edge.thick ? '2.2' : '1.5');
      path.setAttribute('stroke-opacity', edge.highlight ? '0.95' : edge.thick ? '0.58' : '0.38');
      path.style.stroke = edge.color;
      svgFragment.appendChild(path);
    }
    edgesSvgEl.replaceChildren(svgFragment);

    const hasSearch = searchQuery.trim().length > 0;
    const nodesFragment = document.createDocumentFragment();

    for (const item of layoutNodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.left = `${item.x}px`;
      btn.style.top = `${item.y}px`;
      btn.style.width = `${item.w}px`;
      btn.dataset.key = item.type === 'hub' ? 'hub' : item.type === 'pillar' ? item.pillar.id : item.leaf.id;

      if (item.type === 'hub') {
        btn.className = 'mm-node mm-node-hub';
        btn.setAttribute('aria-label', 'Fit the whole map on screen');

        const titleEl = document.createElement('span');
        titleEl.className = 'mm-node-hub-title';
        titleEl.textContent = 'Backend and cloud';

        const subEl = document.createElement('span');
        subEl.className = 'mm-node-hub-sub';
        subEl.textContent = `${totalConcepts} concepts`;

        btn.append(titleEl, subEl);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          fitToScreen();
        });
      } else if (item.type === 'pillar') {
        const p = item.pillar;
        const doneCount = p.nodes.filter((n) => masteredSet.has(n.id)).length;
        btn.className = 'mm-node mm-node-pillar';
        btn.style.setProperty('--pillar-color', p.color);
        btn.setAttribute('aria-expanded', p.expanded ? 'true' : 'false');

        const info = document.createElement('span');
        info.className = 'mm-node-pillar-info';

        const titleEl = document.createElement('span');
        titleEl.className = 'mm-node-pillar-title';
        titleEl.textContent = p.title;

        const metaEl = document.createElement('span');
        metaEl.className = 'mm-node-pillar-meta';
        metaEl.textContent = `${doneCount} of ${p.nodes.length} known`;

        info.append(titleEl, metaEl);

        const chip = document.createElement('span');
        chip.className = 'mm-node-toggle-chip';
        chip.textContent = p.expanded ? '−' : `+${p.nodes.length}`;

        btn.append(info, chip);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          p.expanded = !p.expanded;
          renderMindMap();
        });
      } else {
        const leaf = item.leaf;
        btn.className = 'mm-node mm-node-leaf';
        btn.dataset.concept = leaf.id;
        btn.style.setProperty('--pillar-color', leaf.color);
        if (selectedNodeId === leaf.id) btn.classList.add('selected');
        if (masteredSet.has(leaf.id)) btn.classList.add('mastered');
        if (searchMatchIds.has(leaf.id)) btn.classList.add('search-match');
        if (hasSearch && !searchMatchIds.has(leaf.id)) btn.classList.add('dimmed');

        const titleSpan = document.createElement('span');
        titleSpan.className = 'mm-node-leaf-title';
        titleSpan.title = leaf.title;
        titleSpan.textContent = leaf.title;
        btn.appendChild(titleSpan);

        if (masteredSet.has(leaf.id)) {
          const check = document.createElement('span');
          check.className = 'mm-check-badge';
          check.setAttribute('role', 'img');
          check.setAttribute('aria-label', 'Known');
          check.textContent = '✓';
          btn.appendChild(check);
        } else {
          const dot = document.createElement('span');
          dot.className = 'mm-leaf-dot';
          btn.appendChild(dot);
        }

        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openConceptDrawer(leaf.id);
        });
      }

      nodesFragment.appendChild(btn);
    }

    redraw(nodesLayerEl, nodesFragment);
    applyTransform();
    updateMasteryUI();
  };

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
        fitToScreen();
      });
      fragment.appendChild(btn);
    }
    redraw(pillarPillsEl, fragment);
  };

  const handleSearch = (query: string): void => {
    searchQuery = query;
    const term = query.trim().toLowerCase();
    searchClearBtn.classList.toggle('visible', term.length > 0);
    searchKbdEl.style.display = term.length > 0 ? 'none' : 'inline-flex';
    searchMatchIds.clear();

    if (!term) {
      searchDropdownEl.classList.remove('open');
      searchDropdownEl.replaceChildren();
      renderMindMap();
      return;
    }

    const matches: EnrichedConcept[] = [];
    for (const concept of conceptMap.values()) {
      const haystack = [
        concept.title,
        concept.pillarTitle,
        ...concept.points,
        concept.trap,
        concept.question,
      ]
        .join(' ')
        .toLowerCase();

      if (haystack.includes(term)) {
        searchMatchIds.add(concept.id);
        matches.push(concept);
      }
    }

    const fragment = document.createDocumentFragment();
    if (matches.length > 0) {
      for (const m of matches.slice(0, 12)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mm-search-item';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'mm-search-item-title';
        titleSpan.textContent = m.title;

        const pillarSpan = document.createElement('span');
        pillarSpan.className = 'mm-search-item-pillar';
        pillarSpan.style.setProperty('--pillar-color', m.color);
        pillarSpan.textContent = m.pillarShort;

        btn.append(titleSpan, pillarSpan);
        btn.addEventListener('click', () => {
          activeFilter = 'all';
          const pillar = pillarMap.get(m.pillarId);
          if (pillar) pillar.expanded = true;
          renderPillarPills();
          searchDropdownEl.classList.remove('open');
          openConceptDrawer(m.id);
          centerOnNodeId(m.id);
        });

        fragment.appendChild(btn);
      }
    } else {
      const empty = document.createElement('div');
      empty.className = 'mm-search-empty';
      empty.textContent = 'Nothing matches. Try a shorter word.';
      fragment.appendChild(empty);
    }

    searchDropdownEl.replaceChildren(fragment);
    searchDropdownEl.classList.add('open');
    renderMindMap();
  };

  const renderGlossary = (filter = ''): void => {
    const term = filter.trim().toLowerCase();
    const filtered = INTERVIEW_GLOSSARY.filter(
      (g) => !term || `${g.term} ${g.full} ${g.desc}`.toLowerCase().includes(term)
    );

    const fragment = document.createDocumentFragment();
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mm-glossary-empty';
      empty.textContent = 'Nothing matches. Try a shorter word.';
      fragment.appendChild(empty);
    } else {
      for (const g of filtered) {
        const card = document.createElement('div');
        card.className = 'mm-glossary-card';

        const termEl = document.createElement('div');
        termEl.className = 'mm-glossary-term';
        termEl.textContent = g.term;

        const fullEl = document.createElement('div');
        fullEl.className = 'mm-glossary-full';
        fullEl.textContent = g.full;

        const descEl = document.createElement('div');
        descEl.className = 'mm-glossary-desc';
        descEl.textContent = g.desc;

        card.append(termEl, fullEl, descEl);
        fragment.appendChild(card);
      }
    }
    glossaryGridEl.replaceChildren(fragment);
  };

  const openGlossary = (): void => {
    renderGlossary(glossarySearchEl.value);
    glossaryModalEl.classList.add('open');
    setPageInert(true);
    glossarySearchEl.focus();
  };

  const closeGlossary = (): void => {
    if (!glossaryModalEl.classList.contains('open')) return;
    glossaryModalEl.classList.remove('open');
    setPageInert(false);
    glossaryBtn.focus();
  };

  // Inline 2-click Reset Progress (no browser confirm())
  resetProgressBtn.addEventListener('click', () => {
    if (resetProgressBtn.classList.contains('confirming')) {
      masteredSet.clear();
      persistMasteredIds(masteredSet);
      resetProgressBtn.classList.remove('confirming');
      resetProgressBtn.textContent = 'Reset';
      if (resetConfirmTimer) {
        clearTimeout(resetConfirmTimer);
        resetConfirmTimer = null;
      }
      renderMindMap();
      if (selectedNodeId) renderDrawerContent();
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

  // Pan, Zoom & Touch Events
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  viewportEl.addEventListener('pointerdown', (e) => {
    const target = e.target as HTMLElement | null;
    if (!e.isPrimary || target?.closest('.mm-node, .mm-zoom-controls')) return;
    isDragging = true;
    viewportEl.setPointerCapture(e.pointerId);
    viewportEl.classList.add('dragging');
    dragStartX = e.clientX - panX;
    dragStartY = e.clientY - panY;
  });

  viewportEl.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    panX = e.clientX - dragStartX;
    panY = e.clientY - dragStartY;
    applyTransform();
  });

  const stopDragging = (): void => {
    isDragging = false;
    viewportEl.classList.remove('dragging');
  };
  viewportEl.addEventListener('pointerup', stopDragging);
  viewportEl.addEventListener('pointercancel', stopDragging);

  viewportEl.addEventListener(
    'wheel',
    (e) => {
      // A plain scroll moves the page. A pinch on a trackpad arrives as ctrl + wheel.
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = viewportEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor));
      const ratio = nextZoom / zoom;
      panX = mx - (mx - panX) * ratio;
      panY = my - (my - panY) * ratio;
      zoom = nextZoom;
      applyTransform();
    },
    { passive: false }
  );

  zoomInBtn.addEventListener('click', () => {
    zoom = Math.min(MAX_ZOOM, zoom * 1.15);
    applyTransform();
  });
  zoomOutBtn.addEventListener('click', () => {
    zoom = Math.max(MIN_ZOOM, zoom * 0.85);
    applyTransform();
  });
  fitBtn.addEventListener('click', fitToScreen);
  resetViewBtn.addEventListener('click', () => {
    activeFilter = 'all';
    for (const p of pillars) p.expanded = true;
    renderPillarPills();
    renderMindMap();
    fitToScreen();
  });

  expandAllBtn.addEventListener('click', () => {
    for (const p of pillars) p.expanded = true;
    renderMindMap();
    fitToScreen();
  });
  collapseAllBtn.addEventListener('click', () => {
    for (const p of pillars) p.expanded = false;
    renderMindMap();
    fitToScreen();
  });

  selfTestBtn.addEventListener('click', () => {
    selfTestMode = !selfTestMode;
    answerRevealed = false;
    selfTestBtn.classList.toggle('active-amber', selfTestMode);
    selfTestBtn.setAttribute('aria-pressed', selfTestMode ? 'true' : 'false');
    if (selectedNodeId) renderDrawerContent();
  });

  searchInputEl.addEventListener('input', () => handleSearch(searchInputEl.value));
  searchClearBtn.addEventListener('click', () => {
    searchInputEl.value = '';
    handleSearch('');
    searchInputEl.focus();
  });
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest('#mm-search-wrap')) searchDropdownEl.classList.remove('open');
  });

  closeDrawerBtn.addEventListener('click', closeConceptDrawer);
  drawerBackdropEl.addEventListener('click', closeConceptDrawer);

  glossaryBtn.addEventListener('click', openGlossary);
  closeGlossaryBtn.addEventListener('click', closeGlossary);
  glossaryModalEl.addEventListener('click', (e) => {
    if (e.target === glossaryModalEl) closeGlossary();
  });
  glossarySearchEl.addEventListener('input', () => renderGlossary(glossarySearchEl.value));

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
      closeConceptDrawer();
      closeGlossary();
      searchDropdownEl.classList.remove('open');
      searchInputEl.blur();
    }
  });

  window.addEventListener('resize', fitToScreen);

  // The outline replaces the map on small screens
  root.querySelectorAll<HTMLAnchorElement>('.mm-outline [data-concept]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      openConceptDrawer(link.dataset.concept!);
    });
  });

  renderPillarPills();
  renderMindMap();
  fitToScreen();

  // Deep-link support from /learn/ search (?concept=<id>)
  const params = new URLSearchParams(window.location.search);
  const initialConceptId = params.get('concept');
  if (initialConceptId && conceptMap.has(initialConceptId)) {
    const concept = conceptMap.get(initialConceptId)!;
    const pillar = pillarMap.get(concept.pillarId);
    if (pillar) pillar.expanded = true;
    renderMindMap();
    openConceptDrawer(initialConceptId);
    centerOnNodeId(initialConceptId);
  }
}
