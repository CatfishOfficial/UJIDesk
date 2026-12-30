/**
 * Little celebrations for links: a burst of stars where a cord connects, and
 * a pop on the chain buttons. The burst is drawn by the page-wide spark layer
 * (appearance/apply.tsx), which registers itself here.
 */

let burst: ((x: number, y: number) => void) | null = null;

export function setLinkBurst(fn: ((x: number, y: number) => void) | null) {
  burst = fn;
}

/** Stars at a desk point (desk coordinates, scaled like the windows). */
export function linkBurstAt(p: { x: number; y: number }) {
  if (!burst) return;
  const desk = document.querySelector<HTMLElement>('.desk');
  if (!desk) return;
  const r = desk.getBoundingClientRect();
  const scale = desk.offsetWidth ? r.width / desk.offsetWidth : 1;
  burst(r.left + p.x * scale, r.top + p.y * scale);
}

let spark: ((x: number, y: number) => void) | null = null;
export function setDropSpark(fn: ((x: number, y: number) => void) | null) {
  spark = fn;
}
/** A few small sparks where a dragged value lands, in screen pixels (grab.ts). */
export const dropSparkAt = (x: number, y: number) => spark?.(x, y);

/** A springy pop on the chain buttons of windows that just linked. */
export function popChains(...ids: string[]) {
  for (const id of ids) {
    const btn = document.querySelector<HTMLElement>(`.window-layer > [data-window-id="${CSS.escape(id)}"] .win-link`);
    if (!btn) continue;
    btn.classList.remove('is-pop');
    void btn.offsetWidth; // restart the animation
    btn.classList.add('is-pop');
    window.setTimeout(() => btn.classList.remove('is-pop'), 700);
  }
}

type FlowListener = (from: string, to: string) => void;
const flowListeners = new Set<FlowListener>();

/** Listens for values moving between linked windows (the cord layer draws a dot for each). */
export function onLinkFlow(fn: FlowListener): () => void {
  flowListeners.add(fn);
  return () => flowListeners.delete(fn);
}

/**
 * Values just moved from one linked window to another: a pull (a value picked
 * from the tray, a chip, a suggestion; a graph or Formula window taking a
 * solver's work; a live name updating) or a push (Formula changing a solver).
 * A dot runs along their cord, from → to.
 */
export function linkFlow(from: string, to: string) {
  if (from === to) return;
  for (const fn of flowListeners) fn(from, to);
}

/** The same, for a pull into whichever window holds this element. */
export function linkFlowInto(el: Element | null | undefined, from: string) {
  const to = el?.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
  if (to) linkFlow(from, to);
}
