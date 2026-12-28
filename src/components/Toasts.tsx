import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m, useMotionValue, useTransform, animate } from 'motion/react';
import { X } from 'lucide-react';
import { useUI, type Toast } from '../state/ui';
import { useSprings } from './ui/motion';
import { LaunchTip } from './LaunchTip';
import { WhatsNewCard } from './WhatsNewCard';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastCard key={t.id} t={t} />
        ))}
      </AnimatePresence>
      {/* Last in the column, so any toast stacks above the tip rather than on it.
          Only one of these two shows on a given visit (see launchNotice). */}
      <WhatsNewCard />
      <LaunchTip />
    </div>
  );
}

/**
 * One message (SwipeToast). It springs up, a thin fuse along the bottom burns for the
 * time it has left, pointing at it pauses the fuse, and it can be flicked down to go away.
 */
function ToastCard({ t }: { t: Toast }) {
  const dismiss = useUI((s) => s.dismissToast);
  const sp = useSprings();
  const [paused, setPaused] = useState(false);
  const left = useRef(t.duration);
  const y = useMotionValue(0);
  const fade = useTransform(y, [0, 70], [1, 0]);

  // The timer pauses while pointed at, and picks up where it left off.
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = window.setTimeout(() => dismiss(t.id), left.current);
    return () => {
      window.clearTimeout(timer);
      left.current = Math.max(0, left.current - (performance.now() - start));
    };
  }, [paused, dismiss, t.id]);

  // Flick down to dismiss: plain pointer events, so motion's drag code isn't needed.
  const swipe = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const y0 = e.clientY;
    let last = y0;
    let lastT = performance.now();
    let v = 0;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const now = performance.now();
      v = (ev.clientY - last) / Math.max(1, now - lastT);
      last = ev.clientY;
      lastT = now;
      const d = ev.clientY - y0;
      // Down moves freely; up resists.
      y.set(d > 0 ? d : d / 4);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (y.get() > 40 || v > 0.6) dismiss(t.id);
      else animate(y, 0, sp.bouncy);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <m.div
      className="toast-slot"
      initial={{ opacity: 0, y: 18, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: sp.pop }}
      exit={{ opacity: 0, y: 14, scale: 0.94, transition: { duration: 0.16 } }}
    >
      <m.div
        className="toast"
        style={{ y, opacity: fade }}
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onPointerDown={swipe}
      >
        <span>{t.text}</span>
        {t.action && (
          <button
            type="button"
            className="toast-action"
            onClick={() => {
              t.action!.run();
              dismiss(t.id);
            }}
          >
            {t.action.label}
          </button>
        )}
        <button type="button" className="toast-x" onClick={() => dismiss(t.id)} aria-label="Dismiss">
          <X size={13} />
        </button>
        <span className={`toast-fuse ${paused ? 'is-paused' : ''}`} style={{ animationDuration: `${t.duration}ms` }} aria-hidden="true" />
      </m.div>
    </m.div>
  );
}
