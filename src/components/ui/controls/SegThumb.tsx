import { useLayoutEffect, useRef } from 'react';

/**
 * The sliding pill behind the picked option of any `.seg` (or other row of choice buttons).
 * Drop it in as the first child; it finds the picked button itself (aria-checked, aria-pressed,
 * aria-selected or .is-on) and moves to it. Its two edges travel on different springs, so it
 * stretches toward the new pick, catches up, and lands with a small squash (controls.css).
 * `pick` is whatever changes when the choice changes.
 */
export function SegThumb({ pick }: { pick: unknown }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const place = (moved: boolean) => {
      const on = box.querySelector<HTMLElement>(':scope > :is([aria-checked="true"], [aria-pressed="true"], [aria-selected="true"], .is-on)');
      if (!on || on.offsetWidth === 0) {
        el.style.opacity = '0';
        last.current = null;
        return;
      }
      const left = on.offsetLeft;
      if (moved && last.current != null && left !== last.current) {
        el.dataset.dir = left > last.current ? 'right' : 'left';
        // Restart the landing squash.
        el.classList.remove('is-landing');
        void el.offsetWidth;
        el.classList.add('is-landing');
      }
      // First placement (or after being hidden) jumps straight there.
      if (last.current == null) el.classList.add('is-instant');
      el.style.opacity = '';
      el.style.left = `${left}px`;
      el.style.right = `${box.clientWidth - left - on.offsetWidth}px`;
      el.style.top = `${on.offsetTop}px`;
      el.style.bottom = `${box.clientHeight - on.offsetTop - on.offsetHeight}px`;
      if (last.current == null) requestAnimationFrame(() => el.classList.remove('is-instant'));
      last.current = left;
    };
    place(true);
    // Font changes, text size and window resizes move the buttons without a new pick.
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    for (const c of box.children) if (c !== el) ro.observe(c);
    return () => ro.disconnect();
  }, [pick]);
  return <span ref={ref} className="seg-thumb is-instant" aria-hidden="true" />;
}
