import { useCallback, useEffect, useRef, useState } from 'react';
import type { Wallet } from '../../src/game/lucky/wallet';
import { graceStillSpent, graceTopUp } from '../../src/game/casino';

/** Pretend tokens for the showcase, kept in this browser so every concept shares one balance. */
const KEY = 'lucky-river-showcase.tokens';
const GRACE_KEY = 'lucky-river-showcase.grace-spent';
const read = () => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isFinite(n) && localStorage.getItem(KEY) !== null ? n : 500;
  } catch {
    return 500;
  }
};
const readSpent = () => {
  try {
    return localStorage.getItem(GRACE_KEY) === '1';
  } catch {
    return false;
  }
};

export function useWallet(): Wallet & { set: (n: number) => void } {
  const [tokens, setTokens] = useState(read);
  const ref = useRef(tokens);
  ref.current = tokens;
  const spent = useRef(readSpent());
  useEffect(() => {
    try {
      localStorage.setItem(KEY, String(tokens));
      localStorage.setItem(GRACE_KEY, spent.current ? '1' : '0');
    } catch {
      /* private window: fine */
    }
  }, [tokens]);
  const to = useCallback((n: number) => {
    ref.current = n;
    spent.current = graceStillSpent(n, spent.current);
    setTokens(n);
  }, []);
  const placeBet = useCallback((n: number) => {
    if (!Number.isInteger(n) || n < 1 || n > ref.current) return false;
    ref.current -= n;
    setTokens(ref.current);
    return true;
  }, []);
  const payOut = useCallback((n: number) => to(ref.current + n), [to]);
  const grace = useCallback(() => {
    const add = graceTopUp(ref.current, spent.current);
    if (!add) return 0;
    ref.current += add;
    spent.current = true;
    setTokens(ref.current);
    return add;
  }, []);
  return { tokens, placeBet, payOut, grace, set: to };
}
