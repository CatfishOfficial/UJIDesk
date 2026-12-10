import { beforeEach, describe, expect, it } from 'vitest';
import { rng } from '../math/challenge';
import {
  HILO_ROUNDS,
  SLOT_SYMBOLS,
  WHEEL,
  callHiLo,
  compareCards,
  graceTopUp,
  hiLoPayout,
  roulettePayout,
  SLOT_ODDS,
  shuffledDeck,
  slotPayout,
  spinSlots,
  spinWheel,
  startHiLo,
  type Card,
  type HiLoState,
} from './casino';
import { useWorkspace } from '../state/store';
import { mergeProgress } from '../state/syncMerge';

const N = 20_000;

describe('roulette', () => {
  it('has 12 red, 12 black and 1 green pocket', () => {
    expect(WHEEL).toHaveLength(25);
    expect(WHEEL.filter((c) => c === 'red')).toHaveLength(12);
    expect(WHEEL.filter((c) => c === 'black')).toHaveLength(12);
    expect(WHEEL.filter((c) => c === 'green')).toHaveLength(1);
    // Never two of the same colour side by side, except where green breaks it up.
    for (let i = 1; i < WHEEL.length - 1; i++) expect(WHEEL[i]).not.toBe(WHEEL[i + 1]);
  });

  it('pays back what comes back in all: 2× a colour, 5× green', () => {
    expect(roulettePayout(50, 'red', 'red')).toBe(100);
    expect(roulettePayout(50, 'black', 'black')).toBe(100);
    expect(roulettePayout(50, 'green', 'green')).toBe(250);
    expect(roulettePayout(50, 'red', 'black')).toBe(0);
    expect(roulettePayout(50, 'green', 'red')).toBe(0);
    // Small bets double too.
    expect(roulettePayout(5, 'red', 'red')).toBe(10);
    expect(roulettePayout(1, 'red', 'red')).toBe(2);
  });

  it('is fair: every pocket comes up about as often', () => {
    const r = rng(7);
    const counts = new Array(WHEEL.length).fill(0);
    for (let i = 0; i < N; i++) counts[spinWheel(r)]++;
    for (const c of counts) expect(Math.abs(c - N / 25)).toBeLessThan(N / 25 / 4);
    expect(spinWheel(() => 0.999999)).toBe(24);
  });
});

describe('slots', () => {
  it('lands 79.5% miss, 18% pair, 2.5% jackpot', () => {
    const r = rng(11);
    const n = { miss: 0, half: 0, jackpot: 0 };
    for (let i = 0; i < N; i++) n[spinSlots(r).outcome]++;
    expect(Math.abs(n.miss / N - 0.795)).toBeLessThan(0.012);
    expect(Math.abs(n.half / N - 0.18)).toBeLessThan(0.012);
    expect(Math.abs(n.jackpot / N - 0.025)).toBeLessThan(0.006);
  });

  it('pays back a little under what goes in, like the roulette wheel', () => {
    const odds = Object.values(SLOT_ODDS);
    expect(odds.reduce((a, o) => a + o.chance, 0)).toBeCloseTo(1, 9);
    expect(odds.reduce((a, o) => a + o.chance * o.pays, 0)).toBeCloseTo(0.97, 9);
  });

  it('always shows what happened: three of a kind, a pair, or three different', () => {
    const r = rng(3);
    for (let i = 0; i < 2000; i++) {
      const { outcome, reels } = spinSlots(r);
      const kinds = new Set(reels).size;
      expect(kinds, `${outcome} ${reels}`).toBe(outcome === 'jackpot' ? 1 : outcome === 'half' ? 2 : 3);
      for (const s of reels) expect(SLOT_SYMBOLS).toContain(s);
    }
  });

  it('pays 50 → 0, 200 or 500', () => {
    expect(slotPayout(50, 'miss')).toBe(0);
    expect(slotPayout(50, 'half')).toBe(200);
    expect(slotPayout(50, 'jackpot')).toBe(500);
  });
});

describe('high card, low card', () => {
  const card = (rank: number): Card => ({ rank, suit: 'hearts' });
  /** A game with these cards up next, each pair as [yours, the dealer's]. */
  const rigged = (bet: number, rounds: [number, number][]): HiLoState => {
    const [[p, d], ...rest] = rounds;
    return { ...startHiLo(bet, rng(1)), player: card(p), dealer: card(d), deck: rest.flatMap(([a, b]) => [card(a), card(b)]) };
  };

  it('deals from a real 52-card deck', () => {
    const deck = shuffledDeck(rng(5));
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => `${c.rank}${c.suit}`)).size).toBe(52);
  });

  it('calls are about the dealer’s card: higher means it beats yours', () => {
    expect(compareCards(card(4), card(9))).toBe('higher');
    expect(compareCards(card(9), card(4))).toBe('lower');
    expect(compareCards(card(7), card(7))).toBe('same');
  });

  it('three right calls pay double', () => {
    let s = rigged(50, [
      [9, 4],
      [2, 10],
      [13, 1],
    ]);
    for (const call of ['lower', 'higher', 'lower'] as const) {
      const r = callHiLo(s, call);
      expect(r.result).toBe('right');
      s = r.next;
    }
    expect(s.status).toBe('won');
    expect(s.wins).toBe(HILO_ROUNDS);
    expect(s.payout).toBe(100);
  });

  it('one wrong call ends it, bet lost', () => {
    const s = rigged(50, [[9, 4]]);
    const r = callHiLo(s, 'higher');
    expect(r.result).toBe('wrong');
    expect(r.next.status).toBe('lost');
    expect(r.next.payout).toBe(0);
    // Nothing more happens after the game is over.
    expect(callHiLo(r.next, 'lower').next).toBe(r.next);
  });

  it('a tie you didn’t call is a push: new cards, same round', () => {
    const s = rigged(50, [
      [7, 7],
      [9, 4],
    ]);
    const r = callHiLo(s, 'higher');
    expect(r.result).toBe('push');
    expect(r.next.wins).toBe(0);
    expect(r.next.status).toBe('playing');
    expect(r.next.player.rank).toBe(9);
  });

  it('calling "same" right adds 2× the bet to a finished game', () => {
    let s = rigged(50, [
      [7, 7],
      [9, 4],
      [3, 8],
    ]);
    for (const call of ['same', 'lower', 'higher'] as const) s = callHiLo(s, call).next;
    expect(s.status).toBe('won');
    expect(s.sames).toBe(1);
    expect(s.payout).toBe(200);
    expect(hiLoPayout(50, 2)).toBe(300);
    // A wrong "same" loses like any other wrong call.
    expect(callHiLo(rigged(50, [[9, 4]]), 'same').next.status).toBe('lost');
  });

  it('shuffles a fresh deck when it runs out', () => {
    const s = { ...rigged(10, [[9, 4]]), deck: [] };
    const r = callHiLo(s, 'lower', rng(2));
    expect(r.next.status).toBe('playing');
    expect(r.next.deck.length).toBe(50);
  });
});

describe('the casino’s tokens', () => {
  beforeEach(() => {
    const p = useWorkspace.getState().progress;
    useWorkspace.setState({ progress: { ...p, tokens: 100, tokensEarned: 100 } });
  });

  it('takes a bet only if you have it, in whole tokens', () => {
    const ws = useWorkspace.getState();
    expect(ws.placeBet(150)).toBe(false);
    expect(ws.placeBet(0)).toBe(false);
    expect(ws.placeBet(2.5)).toBe(false);
    expect(useWorkspace.getState().progress.tokens).toBe(100);
    expect(ws.placeBet(100)).toBe(true);
    expect(useWorkspace.getState().progress.tokens).toBe(0);
  });

  it('pays winnings without counting them as earned', () => {
    const ws = useWorkspace.getState();
    ws.placeBet(50);
    ws.payOut(250);
    const p = useWorkspace.getState().progress;
    expect(p.tokens).toBe(300);
    expect(p.tokensEarned).toBe(100);
  });
});

describe('gambler’s grace', () => {
  const at = (tokens: number, graceSpent = false) => {
    const p = useWorkspace.getState().progress;
    useWorkspace.setState({ progress: { ...p, tokens, graceSpent } });
  };
  const tokens = () => useWorkspace.getState().progress.tokens;

  it('rounds 1 to 4 tokens up to 5, and nothing else', () => {
    expect(graceTopUp(0, false)).toBe(0);
    expect([1, 2, 3, 4].map((n) => graceTopUp(n, false))).toEqual([4, 3, 2, 1]);
    expect(graceTopUp(5, false)).toBe(0);
    expect(graceTopUp(3, true)).toBe(0);
  });

  it('is given once, then waits until you are back up to 10', () => {
    const ws = useWorkspace.getState();
    at(3);
    expect(ws.gamblersGrace()).toBe(2);
    expect(tokens()).toBe(5);
    // Lose a little, still under 10: no second grace.
    ws.placeBet(1);
    expect(ws.gamblersGrace()).toBe(0);
    expect(tokens()).toBe(4);
    // Win back up to 10 and it's there again.
    ws.payOut(6);
    expect(useWorkspace.getState().progress.graceSpent).toBe(false);
    ws.placeBet(8);
    expect(ws.gamblersGrace()).toBe(3);
    expect(tokens()).toBe(5);
  });

  it('comes back when practice earns you to 10, and never when you are out', () => {
    const ws = useWorkspace.getState();
    at(0, true);
    expect(ws.gamblersGrace()).toBe(0);
    ws.addTokens(10);
    expect(useWorkspace.getState().progress.graceSpent).toBe(false);
    at(0);
    expect(ws.gamblersGrace()).toBe(0);
    expect(tokens()).toBe(0);
  });

  it('stays spent through a sync while the merged tokens are under 10', () => {
    const p = useWorkspace.getState().progress;
    const base = { ...p, tokens: 20 };
    expect(mergeProgress(base, { ...p, tokens: 5, graceSpent: true }, base).graceSpent).toBe(true);
    expect(mergeProgress(base, { ...p, tokens: 5, graceSpent: true }, { ...p, tokens: 40 }).graceSpent).toBeUndefined();
  });
});
