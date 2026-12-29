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
