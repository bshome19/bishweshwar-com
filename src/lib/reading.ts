/** Small aids on article pages: copy buttons on code, and the current section in the contents list. */
export function initReading(): void {
  addCopyButtons();
  trackContents();
}

function addCopyButtons(): void {
  for (const pre of document.querySelectorAll<HTMLPreElement>('.prose pre')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy';
    button.textContent = 'Copy';
    button.setAttribute('aria-live', 'polite');

    let timer: ReturnType<typeof setTimeout> | undefined;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre.textContent ?? '');
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Copy failed';
      }
      clearTimeout(timer);
      timer = setTimeout(() => (button.textContent = 'Copy'), 2000);
    });

    pre.replaceWith(wrapper);
    wrapper.append(pre, button);
  }
}

function trackContents(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.contents a')];
  const sections = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  if (links.length === 0) return;

  let queued = false;
  const update = (): void => {
    queued = false;
    // The current section is the last one whose heading has passed the top part of the screen.
    let current = -1;
    sections.forEach((section, i) => {
      if (section && section.getBoundingClientRect().top < window.innerHeight * 0.3) current = i;
    });
    links.forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };

  window.addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    },
    { passive: true },
  );
  update();
}
