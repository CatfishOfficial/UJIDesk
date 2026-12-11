import { beforeEach, describe, expect, it } from 'vitest';
import { rng } from '../math/challenge';
import {
  HILO_PAYS,
  HILO_ROUNDS,
  HILO_TOUGH,
  SLOT_SYMBOLS,
  WHEEL,
  callHiLo,
  compareCards,
  graceTopUp,
  hiLoPayout,
  roulettePayout,
  NO_LUCK,
  SLOT_LUCK,
  SLOT_ODDS,
  luckAfter,
  luckAt,
  pairChance,
  shuffledDeck,
  slotPayout,
  spinSlots,
  spinWheel,
  startHiLo,
  type Card,
  type HiLoState,
  type SlotLuck,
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

  it('pays back what comes back in all: 2× a colour, 10× green', () => {
    expect(roulettePayout(50, 'red', 'red')).toBe(100);
    expect(roulettePayout(50, 'black', 'black')).toBe(100);
    expect(roulettePayout(50, 'green', 'green')).toBe(500);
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
  it('after a win: 86.7% miss, 10.8% pair, 2.5% jackpot', () => {
    const r = rng(11);
    const n = { miss: 0, half: 0, jackpot: 0 };
    for (let i = 0; i < N; i++) n[spinSlots(r).outcome]++;
    expect(Math.abs(n.miss / N - 0.867)).toBeLessThan(0.012);
    expect(Math.abs(n.half / N - 0.108)).toBeLessThan(0.012);
    expect(Math.abs(n.jackpot / N - 0.025)).toBeLessThan(0.006);
    expect(Object.values(SLOT_ODDS).reduce((a, o) => a + o.chance, 0)).toBeCloseTo(1, 9);
  });

  it('each miss in a row warms a pair up by 2%; after nine misses a win is sure', () => {
    expect(pairChance(0)).toBeCloseTo(0.108, 9);
    expect(pairChance(4)).toBeCloseTo(0.188, 9);
    expect(pairChance(8)).toBeCloseTo(0.268, 9);
    const r = rng(5);
    for (let i = 0; i < 2000; i++) expect(spinSlots(r, SLOT_LUCK.sureAfter).outcome).not.toBe('miss');
  });

  /** Plays `pulls` pulls, betting whatever `betFor` says; returns tokens back per token bet, and the longest drought. */
  const play = (pulls: number, seed: number, betFor: (luck: SlotLuck, i: number) => number) => {
    const r = rng(seed);
    let luck = NO_LUCK;
    let spent = 0;
    let back = 0;
    let run = 0;
    let worst = 0;
    for (let i = 0; i < pulls; i++) {
      const bet = betFor(luck, i);
      const playing = luckAt(luck, bet);
      const { outcome } = spinSlots(r, playing.misses);
      spent += bet;
      back += bet * SLOT_ODDS[outcome].pays;
      luck = luckAfter(playing, bet, outcome);
      run = outcome === 'miss' ? run + 1 : 0;
      worst = Math.max(worst, run);
    }
    return { payback: back / spent, worst };
  };

  it('pays back about 97% of what goes in, like the roulette wheel, and never misses ten in a row', () => {
    const { payback, worst } = play(200_000, 21, () => 10);
    expect(Math.abs(payback - 0.97)).toBeLessThan(0.015);
    expect(worst).toBeLessThanOrEqual(SLOT_LUCK.sureAfter);
  });

  it("small bets while it warms up, then bigger bets, don't beat the house", () => {
    const attacks: [string, (luck: SlotLuck) => number][] = [
      ['1 through eight misses, then 50', (luck) => (luck.misses >= 8 ? 50 : 1)],
      ['1 through six misses, then 2', (luck) => (luck.misses >= 6 ? 2 : 1)],
      ['1 through nine misses, then 2', (luck) => (luck.misses >= 9 ? 2 : 1)],
      ['up by 1 every miss', (luck) => Math.min(20, luck.misses + 1)],
      ['double every miss', (luck) => 2 ** Math.min(6, luck.misses)],
    ];
    attacks.forEach(([name, betFor], i) => expect(play(200_000, 30 + i, betFor).payback, name).toBeLessThan(0.99));
  });

  it('raising your bet shrinks the streak in proportion; lowering it keeps it', () => {
    let luck = NO_LUCK;
    for (let i = 0; i < 9; i++) luck = luckAfter(luck, 10, 'miss');
    expect(luck).toEqual({ misses: 9, bet: 10 });
    expect(luckAt(luck, 5).misses).toBe(9);
    expect(luckAt(luck, 12)).toEqual({ misses: 7, bet: 12 });
    expect(luckAt(luck, 20)).toEqual({ misses: 4, bet: 20 });
    expect(luckAt(luck, 1000).misses).toBe(0);
    // After a raise, carrying on at the new bet doesn't shrink it again.
    expect(luckAfter(luck, 20, 'miss')).toEqual({ misses: 5, bet: 20 });
    // Lowering the bet lowers the bar: back up to 10 halves it.
    luck = luckAfter({ misses: 2, bet: 10 }, 5, 'miss');
    expect(luck).toEqual({ misses: 3, bet: 5 });
    expect(luckAt(luck, 10).misses).toBe(1);
    expect(luckAfter(luck, 5, 'half')).toEqual(NO_LUCK);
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
  /** Never deals the harder card, so the cards come off the deck in order. */
  const fair = () => 0.999;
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

  it('three right calls pay triple', () => {
    let s = rigged(50, [
      [9, 4],
      [2, 10],
      [13, 1],
    ]);
    for (const call of ['lower', 'higher', 'lower'] as const) {
      const r = callHiLo(s, call, fair);
      expect(r.result).toBe('right');
      s = r.next;
    }
    expect(s.status).toBe('won');
    expect(s.wins).toBe(HILO_ROUNDS);
    expect(s.payout).toBe(150);
  });

  it('one wrong call ends it, bet lost', () => {
    const s = rigged(50, [[9, 4]]);
    const r = callHiLo(s, 'higher', fair);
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
    const r = callHiLo(s, 'higher', fair);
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
    for (const call of ['same', 'lower', 'higher'] as const) s = callHiLo(s, call, fair).next;
    expect(s.status).toBe('won');
    expect(s.sames).toBe(1);
    expect(s.payout).toBe(250);
    expect(hiLoPayout(50, 2)).toBe(350);
    // A wrong "same" loses like any other wrong call.
    expect(callHiLo(rigged(50, [[9, 4]]), 'same').next.status).toBe('lost');
  });

  it('shuffles a fresh deck when it runs out', () => {
    const s = { ...rigged(10, [[9, 4]]), deck: [] };
    const r = callHiLo(s, 'lower', rng(2));
    expect(r.next.status).toBe('playing');
    expect(r.next.deck.length).toBe(50);
  });

  it('sometimes deals you the harder of two cards, the other to the bottom', () => {
    const s = rigged(10, [
      [9, 4],
      [13, 7],
      [5, 2],
    ]);
    // Rolled under HILO_TOUGH: the 7 is harder to call than the king, so it's yours.
    const r = callHiLo(s, 'lower', () => 0);
    expect(r.next.player.rank).toBe(7);
    expect(r.next.dealer.rank).toBe(5);
    expect(r.next.deck.map((c) => c.rank)).toEqual([2, 13]);
  });

  it('pays back a bit under what goes in, with sensible calls', () => {
    const r = rng(9);
    const games = 50_000;
    let back = 0;
    for (let i = 0; i < games; i++) {
      let s = startHiLo(1, r);
      while (s.status === 'playing') {
        const rank = s.player.rank;
        s = callHiLo(s, rank < 7 ? 'higher' : rank > 7 ? 'lower' : r() < 0.5 ? 'higher' : 'lower', r).next;
      }
      back += s.status === 'won' ? HILO_PAYS : 0;
    }
    // About 97%, like roulette. Without HILO_TOUGH a 3x win would pay back about 136%.
    expect(HILO_TOUGH).toBeGreaterThan(0);
    expect(back / games).toBeGreaterThan(0.94);
    expect(back / games).toBeLessThan(1);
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

  it('comes back after any win, even one that leaves you under 5', () => {
    const ws = useWorkspace.getState();
    // Grace already used: five tokens, all on a duck that comes third and pays 3.
    at(5, true);
    ws.placeBet(5);
    ws.payOut(3);
    expect(useWorkspace.getState().progress.graceSpent).toBe(false);
    expect(ws.gamblersGrace()).toBe(2);
    expect(tokens()).toBe(5);
    // A plain loss straight after doesn't bring it back.
    ws.placeBet(2);
    expect(ws.gamblersGrace()).toBe(0);
    expect(tokens()).toBe(3);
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
