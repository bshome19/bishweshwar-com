export type Values = Record<string, string>;

export interface Sim {
  root: HTMLElement;
  /** Writes text into the element marked data-out="name". */
  out(name: string, text: string): void;
  part<T extends Element = HTMLElement>(name: string): T;
}

/**
 * Connects a simulator's form to its update function. Each control's `name` becomes a key in the values,
 * and `update` runs once at the start and again after every change.
 */
export function bindSim(id: string, update: (values: Values, sim: Sim) => void): void {
  const root = document.getElementById(id);
  const form = root?.querySelector('form');
  if (!root || !form) return;

  const part = <T extends Element>(name: string): T => {
    const element = root.querySelector<T>(`[data-out="${name}"]`);
    if (!element) throw new Error(`${id} has no output called ${name}`);
    return element;
  };
  const sim: Sim = {
    root,
    part,
    out: (name, text) => {
      part(name).textContent = text;
    },
  };

  const run = () => {
    const values: Values = {};
    new FormData(form).forEach((value, key) => {
      values[key] = String(value);
    });
    form.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((input) => {
      const text = `${Number(input.value).toLocaleString('en-US')}${input.dataset.unit ?? ''}`;
      input.setAttribute('aria-valuetext', text);
      form.querySelector(`output[for="${input.id}"]`)!.textContent = text;
    });
    update(values, sim);
  };

  form.addEventListener('input', run);
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('reset', () => setTimeout(run));
  run();
}

export const integer = (value: number) => Math.round(value).toLocaleString('en-US');
export const percent = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`;

/** Rows of labelled horizontal bars. `share` is the length of the bar from 0 to 1. */
export function drawBars(
  target: HTMLElement,
  rows: { label: string; share: number; text: string; mark?: string }[]
): void {
  target.replaceChildren(
    ...rows.map(({ label, share, text, mark = 'redis' }) => {
      const row = document.createElement('div');
      row.className = 'bar-row';
      const name = document.createElement('span');
      name.textContent = label;
      const track = document.createElement('span');
      track.className = 'bar-track';
      const fill = document.createElement('span');
      fill.className = 'bar-fill';
      fill.style.width = `${Math.max(0, Math.min(1, share)) * 100}%`;
      fill.style.background = `var(--mark-${mark})`;
      track.append(fill);
      const value = document.createElement('span');
      value.className = 'bar-value';
      value.textContent = text;
      row.append(name, track, value);
      return row;
    })
  );
}
