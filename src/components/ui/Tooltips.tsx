import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { currentScale } from '../../state/scale';

/** After a tip has shown, neighbours show at once for this long (sweeping across a toolbar). */
export const WARM_MS = 450;
export const FIRST_DELAY = 520;

/** How long to wait before showing a tip, given when the last one closed. */
export const tipDelay = (now: number, lastHidden: number) => (now - lastHidden < WARM_MS ? 0 : FIRST_DELAY);

interface Tip {
  text: string;
  x: number;
  y: number;
  below: boolean;
  warm: boolean;
}

/**
 * One tooltip for the whole app (WarmTooltip). Anything with a `title` gets a styled tip
 * instead of the browser's: the first waits half a second, then its neighbours show
 * instantly while you sweep across them. The `title` moves to `data-tip` on first hover
 * (so the browser's own tip never doubles up), and an element with no other name gets it
 * as its aria-label. Mouse only: touch and pens skip tips, Escape or a click hides one.
 */
export function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef(0);
  const lastHidden = useRef(0);
  const target = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hide = () => {
      window.clearTimeout(timer.current);
      if (target.current) lastHidden.current = performance.now();
      target.current = null;
      setTip(null);
    };
    const adopt = (el: HTMLElement) => {
      const t = el.getAttribute('title');
      if (t == null) return;
      el.removeAttribute('title');
      if (!t.trim()) return;
      el.dataset.tip = t;
      const named = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.textContent ?? '').trim();
      if (!named) el.setAttribute('aria-label', t);
      else if (!el.getAttribute('aria-description') && (el.textContent ?? '').trim() !== t) el.setAttribute('aria-description', t);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const start = e.target as HTMLElement;
      // Adopt any titles on the way up, then use the nearest tip.
      for (let n: HTMLElement | null = start; n && n !== document.body; n = n.parentElement) if (n.hasAttribute('title')) adopt(n);
      const el = start.closest<HTMLElement>('[data-tip]');
      if (el === target.current) return;
      if (!el || el.closest('[data-no-tip], .win-ghost')) return hide();
      window.clearTimeout(timer.current);
      const wasShowing = target.current != null;
      target.current = el;
      const show = () => {
        if (target.current !== el || !el.isConnected) return;
        const s = currentScale();
        const r = el.getBoundingClientRect();
        const below = r.top < 44;
        setTip({ text: el.dataset.tip!, x: (r.left + r.width / 2) / s, y: (below ? r.bottom + 8 : r.top - 8) / s, below, warm: wasShowing });
      };
      const wait = wasShowing ? 0 : tipDelay(performance.now(), lastHidden.current);
      if (wait) {
        setTip(null);
        timer.current = window.setTimeout(show, wait);
      } else show();
    };
    const out = (e: PointerEvent) => {
      const to = e.relatedTarget as HTMLElement | null;
      if (target.current && (!to || !target.current.contains(to))) {
        // Moving onto another tipped thing is handled by `over`; leaving to nothing hides.
        if (!to?.closest('[data-tip], [title]')) hide();
      }
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', key);
    window.addEventListener('blur', hide);
    document.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('keydown', key);
      window.removeEventListener('blur', hide);
      document.removeEventListener('scroll', hide, true);
      window.clearTimeout(timer.current);
    };
  }, []);

  // Keep the tip on screen: nudge it sideways if it would run off an edge.
  const ref = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !tip) return setShift(0);
    const s = currentScale();
    const vw = window.innerWidth / s;
    const w = el.offsetWidth;
    const left = tip.x - w / 2;
    setShift(left < 8 ? 8 - left : left + w > vw - 8 ? vw - 8 - (left + w) : 0);
  }, [tip]);

  if (!tip) return null;
  return createPortal(
    <div
      ref={ref}
      className={`tip ${tip.below ? 'is-below' : ''} ${tip.warm ? 'is-warm' : ''}`}
      role="tooltip"
      style={{ left: tip.x + shift, top: tip.y, '--arrow': `${-shift}px` } as React.CSSProperties}
    >
      {tip.text}
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}
