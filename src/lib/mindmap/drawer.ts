/** The side panel that shows one concept: question, answer, common mistake. */
import { appendFormattedCodeText, createEl, redraw, setPageInert } from './dom';
import type { EnrichedConcept } from './layout';

interface DrawerOptions {
  drawer: HTMLElement;
  backdrop: HTMLElement;
  body: HTMLElement;
  closeButton: HTMLElement;
  concepts: ReadonlyMap<string, EnrichedConcept>;
  isKnown: (id: string) => boolean;
  toggleKnown: (id: string) => void;
  /** Called when the open concept changes, so the map can highlight it */
  onSelect: () => void;
}

function isSafeInternalUrl(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//');
}

/** Keeps the address in step with the panel, so the open concept can be linked to. */
function setConceptParam(id: string | null): void {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('concept', id);
  else url.searchParams.delete('concept');
  history.replaceState(history.state, '', url);
}

export function createDrawer(options: DrawerOptions) {
  const { drawer, backdrop, body, closeButton, concepts } = options;
  let selectedId: string | null = null;
  let selfTest = false;
  let answerRevealed = false;

  const card = (extraClass: string, labelClass: string, label: string): HTMLDivElement => {
    const el = createEl('div', `mm-section-card ${extraClass}`.trim());
    el.appendChild(createEl('div', `mm-section-label ${labelClass}`, label));
    return el;
  };

  const paragraph = (text: string): HTMLParagraphElement => {
    const el = createEl('p', 'mm-section-text');
    appendFormattedCodeText(el, text);
    return el;
  };

  const render = (): void => {
    const concept = selectedId ? concepts.get(selectedId) : undefined;
    if (!concept) return;

    const isHidden = selfTest && !answerRevealed;
    const fragment = document.createDocumentFragment();

    const badge = createEl('span', 'mm-concept-badge');
    badge.style.setProperty('--pillar-color', concept.color);
    const dot = createEl('span', 'mm-pillar-dot');
    dot.style.background = concept.color;
    badge.append(dot, document.createTextNode(concept.pillarTitle));

    const title = createEl('h2', 'mm-concept-title', concept.title);
    title.id = 'mm-concept-title';

    const question = card('mm-question-card', 'mm-label-amber', 'Question');
    question.appendChild(paragraph(concept.question));
    fragment.append(badge, title, question);

    // Leave the answer out of the page entirely, so that screen readers don't give it away
    if (isHidden) {
      const reveal = createEl('button', 'mm-reveal-btn', 'Show answer');
      reveal.type = 'button';
      reveal.addEventListener('click', () => {
        answerRevealed = true;
        render();
        body.querySelector<HTMLElement>('.mm-label-primary')?.focus();
      });
      question.appendChild(reveal);
      body.replaceChildren(fragment);
      return;
    }

    const answer = card('', 'mm-label-primary', 'Answer');
    answer.querySelector<HTMLElement>('.mm-section-label')!.tabIndex = -1;
    const points = createEl('ul', 'mm-points-list');
    for (const point of concept.points) {
      const item = document.createElement('li');
      appendFormattedCodeText(item, point);
      points.appendChild(item);
    }
    answer.appendChild(points);

    const trap = card('mm-trap-card', 'mm-label-rose', 'Common mistake');
    trap.appendChild(paragraph(concept.trap));
    fragment.append(answer, trap);

    if (isSafeInternalUrl(concept.lessonUrl)) {
      const lesson = createEl('a', 'mm-lesson-link-btn', 'Read the lesson');
      lesson.href = concept.lessonUrl;
      fragment.appendChild(lesson);
    }

    const known = options.isKnown(concept.id);
    const master = createEl(
      'button',
      known ? 'mm-master-btn is-mastered' : 'mm-master-btn',
      known ? 'Known. Click to undo' : 'I know this'
    );
    master.type = 'button';
    master.dataset.key = 'known';
    master.addEventListener('click', () => {
      options.toggleKnown(concept.id);
      render();
    });
    fragment.appendChild(master);

    redraw(body, fragment);
  };

  const open = (id: string): void => {
    if (!concepts.has(id)) return;
    selectedId = id;
    answerRevealed = false;
    options.onSelect();
    render();
    drawer.classList.add('open');
    backdrop.classList.add('open');
    drawer.inert = false;
    setPageInert(true);
    setConceptParam(id);
    closeButton.focus({ preventScroll: true });
  };

  const close = (): void => {
    if (drawer.inert) return;
    drawer.classList.remove('open');
    backdrop.classList.remove('open');
    drawer.inert = true;
    setPageInert(false);
    setConceptParam(null);
    // Opening a concept redraws the map, so look its button up again
    [...document.querySelectorAll<HTMLElement>('[data-concept]')]
      .find((el) => el.dataset.concept === selectedId && el.offsetParent !== null)
      ?.focus({ preventScroll: true });
  };

  closeButton.addEventListener('click', close);
  backdrop.addEventListener('click', close);

  return {
    open,
    close,
    render,
    selectedId: () => selectedId,
    toggleSelfTest(): boolean {
      selfTest = !selfTest;
      answerRevealed = false;
      render();
      return selfTest;
    },
  };
}
