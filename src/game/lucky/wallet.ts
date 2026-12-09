import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Your tokens, as the casino sees them. */
export interface Wallet {
  tokens: number;
  placeBet: (n: number) => boolean;
  payOut: (n: number) => void;
  /** Somewhere to earn more tokens, if there is one. */
  earnMore?: () => void;
  /** Gambler's grace: tops 1–4 tokens up to 5 if it isn't spent (game/casino.ts). Returns how many it added. */
  grace?: () => number;
}

/** The biggest scale (quarter steps) at which a w0×h0 drawing fits the element's content box. */
export function useFitScale(ref: RefObject<HTMLElement>, w0: number, h0: number, opts: { max?: number; min?: number; step?: number } = {}) {
  const { max = 5, min = 1.5, step = 0.25 } = opts;
  const [scale, setScale] = useState(3);
  // Measured before the first paint, so the art never shows at the wrong size and then jumps.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const s = Math.min(w / w0, h / h0, max);
      setScale(Math.max(min, Math.floor(s / step) * step));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, w0, h0, max, min, step]);
  return scale;
}

export const clampBet = (n: number, tokens: number) => Math.max(1, Math.min(Math.max(1, tokens), Math.floor(n) || 1));

/** A number that rolls towards its target, for token counters. */
export function useRolling(target: number, ms = 600) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = shown;
    from.current = start;
    if (start === target) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - t) ** 3;
      setShown(Math.round(start + (target - start) * e));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return shown;
}
