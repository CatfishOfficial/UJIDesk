// Customize → Scrolling: wheel scrolling with inertia and friction for every scrollable thing in UJI
// (windows, the bag, lists, notes). Mouse wheels jump in hard steps on Linux; here each
// notch is a push that glides and settles, and a fast spin builds up speed and coasts.
//
// Stays out of the way of:
// - anything that already handled the wheel (the graph's zoom calls preventDefault),
// - pinch-zoom (ctrl + wheel),
// - trackpads, which already send fine-grained, momentum-smoothed deltas,
// - reduced motion (the system setting, or UJI's own Motion setting).

type Axis = 'x' | 'y';
/**
 * One scroller in motion. Position is integrated from a velocity that friction
 * bleeds off every frame: a wheel notch is an impulse, not a destination.
 * `pos` is kept as a float (scrollTop rounds), so slow coasting stays smooth.
 */
type Run = { el: HTMLElement; axis: Axis; v: number; pos: number; raf: number; last: number; lastNotch: number; streak: number };

const runs = new Map<HTMLElement, Run>();
/**
 * Friction, per second. Velocity falls by e^(-FRICTION·t), so a push of v travels
 * v / FRICTION in total. Lower coasts longer; 6.5 gives a short, noticeable glide.
 */
const FRICTION = 6.5;
/** Notches closer together than this build up speed (inertia), up to MAX_BOOST. */
const STREAK_MS = 140;
const MAX_BOOST = 2.6;
/** Below this speed (px/s) the scroller has come to rest. */
const REST = 6;

function reduced() {
  const m = document.documentElement.dataset.motion;
  if (m === 'reduced') return true;
  if (m === 'full') return false;
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A trackpad sends small pixel deltas many times a frame; a wheel notch sends big ones (or lines). */
function looksLikeWheel(e: WheelEvent) {
  if (e.deltaMode !== 0) return true;
  const d = Math.max(Math.abs(e.deltaX), Math.abs(e.deltaY));
  return d >= 50 && !(e.deltaX !== 0 && e.deltaY !== 0);
}

function canScroll(el: HTMLElement, axis: Axis, dir: number) {
  const style = getComputedStyle(el);
  const overflow = axis === 'y' ? style.overflowY : style.overflowX;
  if (!/(auto|scroll|overlay)/.test(overflow)) return false;
  const pos = axis === 'y' ? el.scrollTop : el.scrollLeft;
  const max = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  if (max < 1) return false;
  return dir > 0 ? pos < max - 0.5 : pos > 0.5;
}

function scrollerFor(start: Element | null, axis: Axis, dir: number): HTMLElement | null {
  for (let el = start as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
    if (canScroll(el, axis, dir)) return el;
  }
  return null;
}

const maxOf = (r: Run) => (r.axis === 'y' ? r.el.scrollHeight - r.el.clientHeight : r.el.scrollWidth - r.el.clientWidth);

function stop(run: Run) {
  cancelAnimationFrame(run.raf);
  runs.delete(run.el);
}

function step(run: Run, now: number) {
  // A frame's timestamp can be a little earlier than the wheel event that started the run.
  const dt = Math.max(0, Math.min(0.05, (now - run.last) / 1000));
  run.last = Math.max(run.last, now);
  const max = maxOf(run);
  // Exact integral of v·e^(-F·t) over the frame, so the distance doesn't depend on frame rate.
  const decay = Math.exp(-FRICTION * dt);
  run.pos += (run.v * (1 - decay)) / FRICTION;
  run.v *= decay;
  // An end stops the coast dead: no pushing against the wall.
  if ((run.pos <= 0 && run.v < 0) || (run.pos >= max && run.v > 0)) run.v = 0;
  run.pos = Math.max(0, Math.min(max, run.pos));
  if (run.axis === 'y') run.el.scrollTop = run.pos;
  else run.el.scrollLeft = run.pos;
  if (Math.abs(run.v) < REST) {
    stop(run);
    return;
  }
  run.raf = requestAnimationFrame((t) => step(run, t));
}

function onWheel(e: WheelEvent) {
  if (e.defaultPrevented || e.ctrlKey || reduced() || !looksLikeWheel(e)) return;
  const axis: Axis = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey ? 'x' : 'y';
  const raw = axis === 'y' ? e.deltaY : e.deltaX || e.deltaY;
  const delta = e.deltaMode === 1 ? raw * 40 : e.deltaMode === 2 ? raw * 800 : raw;
  const el = scrollerFor(e.target as Element, axis, Math.sign(delta));
  if (!el) return;
  e.preventDefault();
  const now = performance.now();
  let run = runs.get(el);
  if (!run || run.axis !== axis) {
    if (run) stop(run);
    run = { el, axis, v: 0, pos: axis === 'y' ? el.scrollTop : el.scrollLeft, raf: 0, last: now, lastNotch: 0, streak: 0 };
    runs.set(el, run);
    const r = run;
    run.raf = requestAnimationFrame((t) => step(r, t));
  }
  // Turning the wheel the other way grabs the page: the coast stops before the new push.
  if (run.v !== 0 && Math.sign(run.v) !== Math.sign(delta)) {
    run.v = 0;
    run.streak = 0;
  }
  // Quick notches in a row build up speed, so a fast spin coasts further.
  run.streak = now - run.lastNotch < STREAK_MS ? run.streak + 1 : 0;
  run.lastNotch = now;
  const boost = Math.min(MAX_BOOST, 1 + run.streak * 0.22);
  // A push of delta·F travels delta in total: one notch still lands one notch away.
  run.v += delta * FRICTION * boost;
}

/** Any other scroll (dragging the bar, keyboard, code) takes over from a glide in progress. */
function onUserTakeover(e: Event) {
  const t = e.target as HTMLElement;
  for (const [el, run] of runs) if (el === t || el.contains(t)) stop(run);
}

let installed = false;
export function installSmoothScroll() {
  if (installed) return () => {};
  installed = true;
  // Bubble phase on window: tools that use the wheel themselves have had their turn by now.
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointerdown', onUserTakeover, true);
  window.addEventListener('keydown', onUserTakeover, true);
  return () => {
    installed = false;
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('pointerdown', onUserTakeover, true);
    window.removeEventListener('keydown', onUserTakeover, true);
    runs.forEach((r) => cancelAnimationFrame(r.raf));
    runs.clear();
  };
}
