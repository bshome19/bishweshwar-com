export function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Appends text, turning `backticked` parts into code elements. */
export function appendFormattedCodeText(container: HTMLElement, text: string): void {
  text.split(/`([^`]+)`/).forEach((part, i) => {
    // split() puts the captured (backticked) parts at odd positions
    if (i % 2 === 1) container.appendChild(createEl('code', 'mm-code-inline', part));
    else if (part) container.appendChild(document.createTextNode(part));
  });
}

/** Replaces a group of buttons and gives focus back to the one that had it. */
export function redraw(container: HTMLElement, content: DocumentFragment): void {
  const focused = container.contains(document.activeElement)
    ? (document.activeElement as HTMLElement).dataset.key
    : undefined;
  container.replaceChildren(content);
  if (!focused) return;
  [...container.querySelectorAll<HTMLElement>('[data-key]')]
    .find((el) => el.dataset.key === focused)
    ?.focus({ preventScroll: true });
}

/** While a panel is open, keeps keyboard and screen reader focus out of the page behind it. */
export function setPageInert(inert: boolean): void {
  document
    .querySelectorAll<HTMLElement>(
      '.site-header, .site-footer, .mm-top-bar, .mm-filter-bar, .mm-workspace'
    )
    .forEach((el) => {
      el.inert = inert;
    });
}
