import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Pretend tokens for the showcase, kept in this browser so every concept shares one balance. */
const KEY = 'lucky-river-showcase.tokens';
const read = () => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isFinite(n) && localStorage.getItem(KEY) !== null ? n : 500;
  } catch {
    return 500;
  }
};

export interface Wallet {
  tokens: number;
  placeBet: (n: number) => boolean;
  payOut: (n: number) => void;
  set: (n: number) => void;
}

export function useWallet(): Wallet {
  const [tokens, setTokens] = useState(read);
  const ref = useRef(tokens);
  ref.current = tokens;
  useEffect(() => {
    try {
      localStorage.setItem(KEY, String(tokens));
    } catch {
      /* private window: fine */
    }
  }, [tokens]);
  const placeBet = useCallback((n: number) => {
    if (!Number.isInteger(n) || n < 1 || n > ref.current) return false;
    ref.current -= n;
    setTokens(ref.current);
    return true;
  }, []);
  const payOut = useCallback((n: number) => {
    ref.current += n;
    setTokens(ref.current);
  }, []);
  const set = useCallback((n: number) => {
    ref.current = n;
    setTokens(n);
  }, []);
  return { tokens, placeBet, payOut, set };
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
