import { useWindowData, useWorkspace } from '../state/store';
import { PocketCabinet, type CabinetState } from './lucky/Cabinet';
import type { Game } from './lucky/chips';
import type { Wallet } from './lucky/wallet';
import './lucky/chrome.css';

/**
 * Lucky River Casino: roulette, slots and high card / low card, played with
 * tokens. Pretend tokens only, no cash value, nothing to buy or cash out. The
 * odds and payouts live in casino.ts; the cabinet (the floor, the rooms, the
 * chips) lives in lucky/.
 */

interface CasinoData extends Record<string, unknown> {
  phase: 'lobby' | Game;
  /** Your pile of chips, bottom first, kept between games. */
  pile?: number[];
  /** A spin or a hand is in play: its bet is already on the table. */
  busy?: boolean;
}

export function LuckyRiver({ winId }: { winId: string }) {
  const [d, update] = useWindowData<CasinoData>(winId);
  const tokens = useWorkspace((s) => s.progress.tokens);
  const placeBet = useWorkspace((s) => s.placeBet);
  const payOut = useWorkspace((s) => s.payOut);
  const grace = useWorkspace((s) => s.gamblersGrace);
  const openWindow = useWorkspace((s) => s.openWindow);
  const wallet: Wallet = { tokens, placeBet, payOut, grace, earnMore: () => openWindow('challenge') };
  // Read once: after that the cabinet keeps its own state and reports back.
  const saved: Partial<CabinetState> = { game: d.phase && d.phase !== 'lobby' ? d.phase : null, pile: d.pile };
  const remember = (s: CabinetState) => {
    const phase = s.game ?? 'lobby';
    if (phase === d.phase && s.busy === !!d.busy && same(s.pile, d.pile)) return;
    update({ phase, pile: s.pile, busy: s.busy });
  };
  return <PocketCabinet wallet={wallet} saved={saved} onChange={remember} />;
}

const same = (a: number[], b: number[] | undefined) => !!b && a.length === b.length && a.every((v, i) => v === b[i]);
