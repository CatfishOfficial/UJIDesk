import { useWorkspace } from '../../state/store';
import { useUI } from '../../state/ui';
import { undoEntry } from '../../state/history';
import { reducedMotion } from '../../state/motion';
import { currentScale } from '../../state/scale';

/** How long a window takes to fall in, and how long the bowl waits before falling into itself. */
const FALL_MS = 1000;
const BOWL_DELAY_MS = 1000;
const BOWL_FALL_MS = 600;

let eating = false;

/**
 * The spiral into the bowl, as keyframes for a window whose middle is (dx, dy)
 * logical pixels away from the bowl's: it circles in as it shrinks and spins,
 * and ends exactly on the bowl. Exported for tests.
 */
export function spiralFrames(dx: number, dy: number, steps = 8): Keyframe[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    // Where it is, measured from the bowl: the start's offset, turned and shrunk.
    const a = t * Math.PI * 1.25;
    const ox = -dx * (1 - t);
    const oy = -dy * (1 - t);
    const x = dx + ox * Math.cos(a) - oy * Math.sin(a);
    const y = dy + ox * Math.sin(a) + oy * Math.cos(a);
    return {
      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${Math.round(t * 540)}deg) scale(${(1 - t * 0.98).toFixed(3)})`,
      opacity: t > 0.85 ? +((1 - t) / 0.15).toFixed(2) : 1,
    };
  });
}

/**
 * The Black Hole Fish eats the desk. Every window spirals into the bowl, the
 * bowl falls into itself last, and then the desk really is cleared, the same
 * as the bag's Close every window, with Undo in the toast. With reduced motion
 * it just clears.
 */
export function devourDesk(bowl: HTMLElement): void {
  if (eating) return;
  eating = true;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    eating = false;
    const step = useWorkspace.getState().reset('windows');
    useUI.getState().toast('The Black Hole Fish ate your desk.', step == null ? undefined : { label: 'Undo', run: () => undoEntry(step) });
  };
  const home = bowl.closest<HTMLElement>('[data-window-id]');
  const windows = [...document.querySelectorAll<HTMLElement>('[data-window-id]')].filter((el) => !el.hidden && el.getClientRects().length > 0);
  if (reducedMotion() || !windows.length || typeof Element.prototype.animate !== 'function') return finish();
  const r = bowl.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  // Windows are placed in logical pixels inside the zoomed desk, so the distances are too.
  const scale = currentScale();
  const falls = windows.map((el) => {
    const b = el.getBoundingClientRect();
    const dx = (cx - (b.left + b.width / 2)) / scale;
    const dy = (cy - (b.top + b.height / 2)) / scale;
    const self = el === home;
    return el.animate(spiralFrames(dx, dy), {
      duration: self ? BOWL_FALL_MS : FALL_MS,
      // Nearer windows go first; the bowl goes last.
      delay: self ? BOWL_DELAY_MS : Math.min(300, Math.hypot(dx, dy) / 4),
      easing: 'cubic-bezier(.5, 0, .85, .4)',
      fill: 'forwards',
    });
  });
  Promise.all(falls.map((a) => a.finished)).then(finish, finish);
  // In case a window goes away mid-fall and its animation never finishes.
  setTimeout(finish, BOWL_DELAY_MS + BOWL_FALL_MS + 800);
}
