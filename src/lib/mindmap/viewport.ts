import { zoomAbout, type ViewportTransform } from './layout';

interface Options {
  viewport: HTMLElement;
  world: HTMLElement;
  zoomLabel: HTMLElement;
  /** Runs when the hidden canvas first gets a size, for example when a tablet is turned. */
  onShow: () => void;
}

export interface MapViewport {
  get(): ViewportTransform;
  set(view: ViewportTransform | null): void;
  /** Zooms by a factor around the middle of the canvas. */
  zoomBy(factor: number): void;
}

/** Panning and zooming of the map canvas: mouse, wheel, touch and window size. */
export function createMapViewport({ viewport, world, zoomLabel, onShow }: Options): MapViewport {
  let view: ViewportTransform = { panX: 0, panY: 0, zoom: 0.85 };

  const set = (next: ViewportTransform | null): void => {
    if (!next) return;
    view = next;
    world.style.transform = `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`;
    zoomLabel.textContent = `${Math.round(view.zoom * 100)}%`;
  };

  // One pointer drags the background. Two pointers pinch.
  const pointers = new Map<number, { x: number; y: number }>();
  let dragId: number | null = null;

  const pinchOf = () => {
    // Only called while two fingers are down
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const rect = viewport.getBoundingClientRect();
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      x: (a.x + b.x) / 2 - rect.left,
      y: (a.y + b.y) / 2 - rect.top,
    };
  };

  viewport.addEventListener('pointerdown', (e) => {
    const target = e.target as Element;
    if (target.closest('.mm-zoom-controls')) return;
    // A primary pointer starts a new gesture, so forget any that ended without telling us.
    if (e.isPrimary) pointers.clear();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1 && !target.closest('.mm-node')) {
      dragId = e.pointerId;
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('dragging');
    } else {
      dragId = null;
    }
  });

  viewport.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? pinchOf() : null;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (before) {
      const after = pinchOf();
      const zoomed = zoomAbout(view, before.x, before.y, view.zoom * (after.distance / (before.distance || 1)));
      set({ ...zoomed, panX: zoomed.panX + after.x - before.x, panY: zoomed.panY + after.y - before.y });
    } else if (dragId === e.pointerId) {
      set({ ...view, panX: view.panX + e.clientX - last.x, panY: view.panY + e.clientY - last.y });
    }
  });

  const release = (e: PointerEvent): void => {
    pointers.delete(e.pointerId);
    if (dragId === e.pointerId) dragId = null;
    if (pointers.size === 0) viewport.classList.remove('dragging');
  };
  viewport.addEventListener('pointerup', release);
  viewport.addEventListener('pointercancel', release);

  viewport.addEventListener(
    'wheel',
    (e) => {
      // A plain scroll moves the page. A pinch on a trackpad arrives as ctrl + wheel.
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      set(zoomAbout(view, e.clientX - rect.left, e.clientY - rect.top, view.zoom * factor));
    },
    { passive: false }
  );

  // When the canvas changes size, keep the same point in the middle instead of refitting.
  let size = viewport.getBoundingClientRect();
  new ResizeObserver(() => {
    const next = viewport.getBoundingClientRect();
    if (next.width === 0 || next.height === 0) return;
    if (size.width === 0 || size.height === 0) onShow();
    else
      set({
        ...view,
        panX: view.panX + (next.width - size.width) / 2,
        panY: view.panY + (next.height - size.height) / 2,
      });
    size = next;
  }).observe(viewport);

  return {
    get: () => view,
    set,
    zoomBy: (factor) => {
      const rect = viewport.getBoundingClientRect();
      set(zoomAbout(view, rect.width / 2, rect.height / 2, view.zoom * factor));
    },
  };
}
