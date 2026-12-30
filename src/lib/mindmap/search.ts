/** The search box above the map and its list of matching concepts. */
import { createEl } from './dom';
import type { EnrichedConcept } from './layout';
import { matchConcepts } from './state';

interface SearchOptions {
  input: HTMLInputElement;
  shortcutHint: HTMLElement;
  clearButton: HTMLElement;
  dropdown: HTMLElement;
  concepts: ReadonlyMap<string, EnrichedConcept>;
  onChange: () => void;
  onPick: (concept: EnrichedConcept) => void;
}

export function createSearch(options: SearchOptions) {
  const { input, shortcutHint, clearButton, dropdown, concepts } = options;
  const matchIds = new Set<string>();
  let active = false;

  const close = (): void => dropdown.classList.remove('open');

  const resultButton = (concept: EnrichedConcept): HTMLButtonElement => {
    const button = createEl('button', 'mm-search-item');
    button.type = 'button';
    const pillar = createEl('span', 'mm-search-item-pillar', concept.pillarShort);
    pillar.style.setProperty('--pillar-color', concept.color);
    button.append(createEl('span', 'mm-search-item-title', concept.title), pillar);
    button.addEventListener('click', () => {
      close();
      options.onPick(concept);
    });
    return button;
  };

  const update = (): void => {
    active = input.value.trim().length > 0;
    clearButton.classList.toggle('visible', active);
    shortcutHint.style.display = active ? 'none' : 'inline-flex';

    const matches = matchConcepts(concepts.values(), input.value);
    matchIds.clear();
    for (const match of matches) matchIds.add(match.id);

    if (!active) {
      close();
      dropdown.replaceChildren();
    } else {
      dropdown.replaceChildren(
        ...(matches.length > 0
          ? matches.slice(0, 12).map(resultButton)
          : [createEl('div', 'mm-search-empty', 'Nothing matches. Try a shorter word.')])
      );
      dropdown.classList.add('open');
    }
    options.onChange();
  };

  input.addEventListener('input', update);
  clearButton.addEventListener('click', () => {
    input.value = '';
    update();
    input.focus();
  });
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest('#mm-search-wrap')) close();
  });

  return {
    close,
    matchIds: matchIds as ReadonlySet<string>,
    isActive: () => active,
  };
}
