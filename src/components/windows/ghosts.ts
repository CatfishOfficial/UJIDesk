import { useWorkspace } from '../../state/store';
import { currentQuality } from '../../appearance/quality';
import { reducedMotion } from '../../state/motion';
import { TOOLS } from '../../data/tools';
import { useUI } from '../../state/ui';

/**
 * Window exits. React removes a closed window straight away, so there's nothing left to
 * animate. Instead this watches the store: the moment a window is closed, its element is
 * still on screen, so a copy of it (a "ghost") is laid exactly on top and shrinks away.
 * A minimized window stays in the page (just hidden), so that one flies into the backpack
 * itself: `data-tucking` (React rewrites className, not this) keeps it showing until the flight lands. Nothing about the window's
 * drag code changes.
 *
 * Copies are costly to style (a big window is hundreds of elements, all restyled at once,
 * enough to hitch a Chromebook), so `lightCopy` skips styling whatever sits out of view.
 *
 * Maximize and restore get the classic FLIP: measure before, measure after, and play the
 * difference back as a transform.
 *
 * The games keep their own feel (no ghosts), and so do phones (one window at a time).
 */
const SKIP_CHROME = new Set(['casino', 'ship']);

export function installWindowGhosts(): () => void {
  return useWorkspace.subscribe((s, prev) => {
    if (s.windows === prev.windows || reducedMotion()) return;
    const ids = Object.keys(prev.windows);
    // Switching desks or clearing the board: many at once. Just let them go.
    const leaving = ids.filter((id) => !s.windows[id] || (s.windows[id].minimized && !prev.windows[id].minimized));
    if (leaving.length > 3) return;
    for (const id of leaving) {
      const el = windowEl(id);
      if (!el || el.classList.contains('is-compact') || el.hidden) continue;
      const chrome = TOOLS[prev.windows[id].type]?.chrome;
      if (chrome && SKIP_CHROME.has(chrome)) continue;
      if (s.windows[id]) tuck(el);
      else ghost(el);
    }
    for (const id of ids) {
      const a = prev.windows[id];
      const b = s.windows[id];
      if (!b) continue;
      // Brought back mid-flight: land it now.
      if (a.minimized && !b.minimized) windowEl(id)?.getAnimations().forEach((x) => x.id === 'tuck' && x.cancel());
      if (a.maximized !== b.maximized && !a.minimized) flip(id);
    }
  });
}

const windowEl = (id: string) => document.querySelector<HTMLElement>(`[data-window-id="${CSS.escape(id)}"]`);

/**
 * A copy of `el` that's cheap to put on screen. Anything wholly outside `el`'s box
 * (scrolled away, or past the edge) keeps its size but skips styling, via
 * content-visibility; the copy also keeps the scroll positions cloneNode drops.
 * Read everything before the copy goes in, while layout is still settled.
 */
export function lightCopy(el: HTMLElement): { copy: HTMLElement; place: () => void } {
  const copy = el.cloneNode(true) as HTMLElement;
  const box = el.getBoundingClientRect();
  const from = el.querySelectorAll('*');
  const to = copy.querySelectorAll('*');
  const scrolled: [Element, number, number][] = [];
  let skipped: Element | null = null;
  for (let i = 0; i < from.length; i++) {
    const s = from[i];
    if (skipped?.contains(s)) continue;
    if (s.scrollTop || s.scrollLeft) scrolled.push([to[i], s.scrollTop, s.scrollLeft]);
    if (!(s instanceof HTMLElement)) continue;
    const r = s.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.bottom < box.top || r.top > box.bottom || r.right < box.left || r.left > box.right) {
      const d = to[i] as HTMLElement;
      d.style.contentVisibility = 'hidden';
      d.style.containIntrinsicSize = `${s.offsetWidth}px ${s.offsetHeight}px`;
      d.style.padding = '0';
      d.style.borderStyle = 'none';
      skipped = s;
    }
  }
  // cloneNode leaves canvases blank; copy what they show (2D and readable WebGL).
  const canvases = el.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((c, i) => {
    try {
      c.getContext('2d')?.drawImage(canvases[i], 0, 0);
    } catch {
      /* a tainted or lost canvas just stays blank for these few frames */
    }
  });
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.classList.add('win-ghost');
  copy.style.animation = 'none';
  copy.style.pointerEvents = 'none';
  return {
    copy,
    place: () => {
      el.after(copy);
      for (const [d, top, left] of scrolled) {
        d.scrollTop = top;
        d.scrollLeft = left;
      }
    },
  };
}

/** Close: a copy shrinks and fades with a little drop. */
function ghost(el: HTMLElement) {
  const q = currentQuality();
  const { copy, place } = lightCopy(el);
  copy.removeAttribute('data-window-id');
  copy.removeAttribute('aria-label');
  place();
  const frames: Keyframe[] =
    q === 'lite'
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { transform: 'none', opacity: 1, filter: 'none' },
          { transform: 'translateY(10px) scale(0.93)', opacity: 0, filter: q === 'max' ? 'blur(6px)' : 'none' },
        ];
  const duration = q === 'lite' ? 120 : 190;
  const anim = copy.animate(frames, { duration, easing: q === 'lite' ? 'ease-out' : 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
  const done = () => copy.remove();
  anim.onfinish = done;
  anim.oncancel = done;
  window.setTimeout(done, duration + 200);
}

/** Minimize: the window itself flies into the backpack button, shrinking as it goes. */
function tuck(el: HTMLElement) {
  const q = currentQuality();
  let frames: Keyframe[];
  let opts: KeyframeAnimationOptions;
  if (q === 'lite') {
    frames = [{ opacity: 1 }, { opacity: 0 }];
    opts = { duration: 120, easing: 'ease-out' };
  } else {
    const r = el.getBoundingClientRect();
    const bag = document.querySelector('.bp-button, [data-window-id]:not([hidden]) .win-bag')?.getBoundingClientRect();
    const scale = r.width / (el.offsetWidth || r.width) || 1;
    const dx = bag ? (bag.left + bag.width / 2 - (r.left + r.width / 2)) / scale : 0;
    const dy = bag ? (bag.top + bag.height / 2 - (r.top + r.height / 2)) / scale : 60;
    frames = [
      { transform: 'none', opacity: 1, filter: 'none' },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.2}px) scale(0.62)`, opacity: 0.9, offset: 0.4 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0, filter: q === 'max' ? 'blur(4px)' : 'none' },
    ];
    opts = { duration: 380, easing: 'cubic-bezier(0.45, 0, 0.7, 0.2)' };
  }
  el.dataset.tucking = '';
  const anim = el.animate(frames, { ...opts, id: 'tuck' });
  const done = () => delete el.dataset.tucking;
  anim.onfinish = done;
  anim.oncancel = done;
}

function flip(id: string) {
  const el = document.querySelector<HTMLElement>(`[data-window-id="${CSS.escape(id)}"]`);
  if (!el || el.classList.contains('is-compact') || currentQuality() === 'lite') return;
  const first = el.getBoundingClientRect();
  requestAnimationFrame(() => {
    const last = el.getBoundingClientRect();
    if (!last.width || !last.height) return;
    const sx = first.width / last.width;
    const sy = first.height / last.height;
    const scale = last.width / (el.offsetWidth || last.width) || 1;
    const dx = (first.left - last.left) / scale;
    const dy = (first.top - last.top) / scale;
    el.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: 280, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
    );
  });
}

/** The backpack closes back into its button instead of blinking out. */
export function installBagGhost(): () => void {
  return useUI.subscribe((s, prev) => {
    if (!prev.backpackOpen || s.backpackOpen || reducedMotion()) return;
    const el = document.querySelector<HTMLElement>('.backpack-panel');
    if (!el) return;
    const q = currentQuality();
    const r = el.getBoundingClientRect();
    const bag = document.querySelector('.bp-button, [data-window-id]:not([hidden]) .win-bag')?.getBoundingClientRect();
    const { copy, place } = lightCopy(el);
    place();
    const scale = r.width / (el.offsetWidth || r.width) || 1;
    // Shrink toward the side of the panel nearest the button.
    const ox = bag ? Math.min(Math.max(bag.left + bag.width / 2 - r.left, 0), r.width) / scale : 0;
    const oy = bag ? Math.min(Math.max(bag.top + bag.height / 2 - r.top, 0), r.height) / scale : r.height / scale;
    copy.style.transformOrigin = `${ox}px ${oy}px`;
    const frames: Keyframe[] = q === 'lite' ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.86)' }];
    const anim = copy.animate(frames, { duration: q === 'lite' ? 110 : 170, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
    const done = () => copy.remove();
    anim.onfinish = done;
    anim.oncancel = done;
    window.setTimeout(done, 500);
  });
}
