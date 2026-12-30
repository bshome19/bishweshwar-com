import { INTERVIEW_GLOSSARY } from '../../data/interviewMindMap';
import { createEl, setPageInert } from './dom';

interface GlossaryOptions {
  modal: HTMLElement;
  grid: HTMLElement;
  search: HTMLInputElement;
  openButton: HTMLElement;
  closeButton: HTMLElement;
}

export function createGlossary({ modal, grid, search, openButton, closeButton }: GlossaryOptions) {
  const render = (): void => {
    const term = search.value.trim().toLowerCase();
    const matches = INTERVIEW_GLOSSARY.filter((g) =>
      `${g.term} ${g.full} ${g.desc}`.toLowerCase().includes(term)
    );
    if (matches.length === 0) {
      grid.replaceChildren(
        createEl('div', 'mm-glossary-empty', 'Nothing matches. Try a shorter word.')
      );
      return;
    }
    grid.replaceChildren(
      ...matches.map((g) => {
        const card = createEl('div', 'mm-glossary-card');
        card.append(
          createEl('div', 'mm-glossary-term', g.term),
          createEl('div', 'mm-glossary-full', g.full),
          createEl('div', 'mm-glossary-desc', g.desc)
        );
        return card;
      })
    );
  };

  const close = (): void => {
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open');
    setPageInert(false);
    openButton.focus();
  };

  openButton.addEventListener('click', () => {
    render();
    modal.classList.add('open');
    setPageInert(true);
    search.focus();
  });
  closeButton.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  search.addEventListener('input', render);

  return { close };
}
