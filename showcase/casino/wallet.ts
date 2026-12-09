import { useCallback, useEffect, useRef, useState } from 'react';
import type { Wallet } from '../../src/game/lucky/wallet';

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

export function useWallet(): Wallet & { set: (n: number) => void } {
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

