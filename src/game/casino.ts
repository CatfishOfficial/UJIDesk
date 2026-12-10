/**
 * Lucky River Casino: the odds and payouts, kept apart from the drawing so
 * they can be tested. Everything is bet in tokens (pretend: no cash value,
 * nothing to buy). Payouts are what comes back in all, bet included, rounded
 * down to whole tokens. Every game takes its random numbers as `rng`.
 */

type Rng = () => number;

const pickOf = <T,>(rng: Rng, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))];

/** What a bet returns in all: a multiple of the bet, in whole tokens. */
const times = (bet: number, k: number) => Math.floor(bet * k);

// ─── Gambler's grace ───────────────────────────────────────────────

/** Down to a few tokens but not out: the house tops you up to this, for one more play. */
export const GRACE_TO = 5;
/** Once given, grace waits until you're back up to this many tokens. */
export const GRACE_REARM = 10;

/** How many tokens gambler's grace adds right now: 0 unless you have 1 to 4 and it isn't spent. */
export const graceTopUp = (tokens: number, spent: boolean) => (!spent && tokens >= 1 && tokens < GRACE_TO ? GRACE_TO - tokens : 0);

/** Is grace still spent once you have this many tokens? Getting back up to GRACE_REARM earns it again. */
export const graceStillSpent = (tokens: number, spent: boolean) => spent && tokens < GRACE_REARM;

// ─── Roulette ──────────────────────────────────────────────────────

export type WheelColor = 'red' | 'black' | 'green';

/** 25 pockets: green at the top, then red and black taking turns all the way round. */
export const WHEEL: WheelColor[] = ['green', ...Array.from({ length: 24 }, (_, i): WheelColor => (i % 2 === 0 ? 'red' : 'black'))];

/** What each colour returns in all: a right red or black is 2× the bet, green 10×. */
export const ROULETTE_PAYS: Record<WheelColor, number> = { red: 2, black: 2, green: 10 };

/** A fair spin: any pocket, equally likely. */
export const spinWheel = (rng: Rng = Math.random) => Math.min(WHEEL.length - 1, Math.floor(rng() * WHEEL.length));

export const roulettePayout = (bet: number, pick: WheelColor, landed: WheelColor) => (pick === landed ? times(bet, ROULETTE_PAYS[pick]) : 0);

// ─── Slots ─────────────────────────────────────────────────────────

export const SLOT_SYMBOLS = ['fish', 'shell', 'star', 'token', 'bubble', 'lily', 'duck', 'clover'] as const;
export type SlotSymbol = (typeof SLOT_SYMBOLS)[number];
export type SlotOutcome = 'miss' | 'half' | 'jackpot';

/**
 * What each outcome returns in all, and how often it happens on the first
 * pull after a win. The jackpot's chance never changes; a pair's warms up
 * with every miss (see SLOT_LUCK).
 */
export const SLOT_ODDS: Record<SlotOutcome, { chance: number; pays: number }> = {
  miss: { chance: 0.867, pays: 0 },
  half: { chance: 0.108, pays: 4 },
  jackpot: { chance: 0.025, pays: 10 },
};

/**
 * No long droughts, quietly. Each miss in a row adds 2% to the chance of a
 * pair, and after nine misses the next pull is a sure win. Nothing on the
 * machine shows it, so there's no "it's due" moment to pile tokens in on.
 * The pair chance after a win starts low enough (SLOT_ODDS) that the machine
 * still pays back about 97% of what goes in, like the roulette wheel.
 */
export const SLOT_LUCK = { step: 0.02, sureAfter: 9 };

/** The chance of a pair after this many misses in a row. */
export const pairChance = (misses: number) =>
  misses >= SLOT_LUCK.sureAfter ? 1 - SLOT_ODDS.jackpot.chance : SLOT_ODDS.half.chance + SLOT_LUCK.step * Math.max(0, misses);

/** Misses in a row, and the bet they were earned at (the smallest since they began). */
export interface SlotLuck {
  misses: number;
  bet: number;
}
export const NO_LUCK: SlotLuck = { misses: 0, bet: Infinity };

/**
 * The luck a pull at `bet` plays with. Raising your bet shrinks the streak in
 * proportion: 10 → 12 keeps 9 misses as 7, 10 → 20 halves them, 1 → 50 wipes
 * them. Misses × bet never grows, so someone counting misses can't warm the
 * machine up with small bets for one big one. Lowering your bet is free.
 */
export const luckAt = (luck: SlotLuck, bet: number): SlotLuck =>
  bet > luck.bet ? { misses: Math.floor((luck.misses * luck.bet) / bet), bet } : luck;

/** The luck after a pull: one warmer for a miss, back to cold for a win. */
export const luckAfter = (luck: SlotLuck, bet: number, outcome: SlotOutcome): SlotLuck => {
  if (outcome !== 'miss') return NO_LUCK;
  const now = luckAt(luck, bet);
  return { misses: Math.min(SLOT_LUCK.sureAfter, now.misses + 1), bet: Math.min(now.bet, bet) };
};

/**
 * One pull, after `misses` misses in a row. The outcome is rolled first,
 * then the reels are picked to show it: three of a kind for the jackpot, a
 * pair for a half win, three different for a miss.
 */
export function spinSlots(rng: Rng = Math.random, misses = 0): { outcome: SlotOutcome; reels: [SlotSymbol, SlotSymbol, SlotSymbol] } {
  const roll = rng();
  const outcome: SlotOutcome = roll < SLOT_ODDS.jackpot.chance ? 'jackpot' : roll < SLOT_ODDS.jackpot.chance + pairChance(misses) ? 'half' : 'miss';
  const a = pickOf(rng, SLOT_SYMBOLS);
  if (outcome === 'jackpot') return { outcome, reels: [a, a, a] };
  const b = pickOf(rng, SLOT_SYMBOLS.filter((s) => s !== a));
  if (outcome === 'half') {
    // The odd one out can sit on any reel.
    const odd = Math.min(2, Math.floor(rng() * 3));
    const reels: [SlotSymbol, SlotSymbol, SlotSymbol] = [a, a, a];
    reels[odd] = b;
    return { outcome, reels };
  }
  const c = pickOf(rng, SLOT_SYMBOLS.filter((s) => s !== a && s !== b));
  return { outcome, reels: [a, b, c] };
}

export const slotPayout = (bet: number, outcome: SlotOutcome) => times(bet, SLOT_ODDS[outcome].pays);

// ─── Duck derby ────────────────────────────────────────────────────

/** Five rubber ducks, one to a lane, top to bottom. */
export const DUCK_COLORS = ['yellow', 'pink', 'blue', 'green', 'white'] as const;
export type DuckColor = (typeof DUCK_COLORS)[number];

/**
 * The five places in the betting, favourite to long shot: how often that duck
 * wins, and what it returns in all. The favourite is the safe bet: it wins
 * most races and pays back 96%. The rest are long shots for fun, capped at 10x
 * like the slots jackpot and roulette's green, so they pay back far less.
 */
export const DUCK_ODDS = [
  { chance: 0.8, pays: 1.2 },
  { chance: 0.08, pays: 4 },
  { chance: 0.06, pays: 6 },
  { chance: 0.04, pays: 8 },
  { chance: 0.02, pays: 10 },
] as const;

/** A duck that has won this many races in a row is tired for the next one. */
export const DUCK_TIRED_AFTER = 3;

/** A duck in its lane, with the odds it's racing at. */
export interface DuckEntry {
  color: DuckColor;
  chance: number;
  pays: number;
}

/** A fresh race: the odds shuffled across the five ducks, lanes in colour order. */
export function duckLineup(rng: Rng = Math.random): DuckEntry[] {
  const odds = [...DUCK_ODDS];
  for (let i = odds.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [odds[i], odds[j]] = [odds[j], odds[i]];
  }
  return DUCK_COLORS.map((color, i) => ({ color, chance: odds[i].chance, pays: odds[i].pays }));
}

/**
 * The next race's lineup from the last one's finish (lanes, first home to
 * last): the winner is the new favourite, the last duck home the long shot.
 * Each duck's chance always matches the payout it's shown with.
 *
 * `streak` is how many races in a row the winner has now won: from the third,
 * it's tired and goes off second or third in the betting instead, at that
 * place's odds, so it can still win, just less often.
 */
export function lineupFromFinish(order: number[], streak = 1, rng: Rng = Math.random): DuckEntry[] {
  const next = [...order];
  if (streak >= DUCK_TIRED_AFTER) next.splice(1 + Math.min(1, Math.floor(rng() * 2)), 0, next.shift()!);
  const place = DUCK_COLORS.map((_, lane) => next.indexOf(lane));
  return DUCK_COLORS.map((color, lane) => ({ color, ...DUCK_ODDS[place[lane]] }));
}

/** Which lane wins, by each duck's chance. The race is then drawn to show it. */
export function runDuckRace(lineup: DuckEntry[], rng: Rng = Math.random): number {
  let roll = rng();
  for (let i = 0; i < lineup.length; i++) {
    roll -= lineup[i].chance;
    if (roll < 0) return i;
  }
  return lineup.length - 1;
}

export const duckPayout = (bet: number, pays: number) => times(bet, pays);

// ─── High card, low card ───────────────────────────────────────────

export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export interface Card {
  /** 1 (ace, low) to 13 (king). */
  rank: number;
  suit: Suit;
}
/** A guess about the dealer's hidden card, compared with yours. */
export type HiLoCall = 'higher' | 'same' | 'lower';

const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const RANK_NAME = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** How many calls in a row win the game. */
export const HILO_ROUNDS = 3;

export function shuffledDeck(rng: Rng = Math.random): Card[] {
  const deck = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ rank: i + 1, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export interface HiLoState {
  bet: number;
  /** Correct calls so far (out of HILO_ROUNDS). */
  wins: number;
  /** Correct "same" calls among them: each adds 2× the bet to a finished game. */
  sames: number;
  /** Your card, face up, and the dealer's, face down until you call. */
  player: Card;
  dealer: Card;
  deck: Card[];
  status: 'playing' | 'won' | 'lost';
  /** What the game pays in all: set once it's won (0 when lost). */
  payout: number;
}

/** Two more cards off the deck, with a fresh shuffle when it runs low. */
function deal(deck: Card[], rng: Rng): { player: Card; dealer: Card; deck: Card[] } {
  const d = deck.length < 2 ? shuffledDeck(rng) : deck;
  return { player: d[0], dealer: d[1], deck: d.slice(2) };
}

export function startHiLo(bet: number, rng: Rng = Math.random): HiLoState {
  return { bet, wins: 0, sames: 0, ...deal(shuffledDeck(rng), rng), status: 'playing', payout: 0 };
}

/** What a game that's won pays in all: 2× the bet, plus 2× for each "same" called right. */
export const hiLoPayout = (bet: number, sames: number) => times(bet, 2 + 2 * sames);

/** The truth about the dealer's hidden card against yours: higher, lower or the same? */
export const compareCards = (player: Card, dealer: Card): HiLoCall => (dealer.rank > player.rank ? 'higher' : dealer.rank < player.rank ? 'lower' : 'same');

/**
 * Makes a call. `shown` is the round just played (both cards face up), `next`
 * is the state after it: the next round dealt, or the game over. A tie you
 * didn't call is a push: new cards, same round, nothing lost.
 */
export function callHiLo(s: HiLoState, call: HiLoCall, rng: Rng = Math.random): { result: 'right' | 'push' | 'wrong'; truth: HiLoCall; shown: { player: Card; dealer: Card }; next: HiLoState } {
  const truth = compareCards(s.player, s.dealer);
  const shown = { player: s.player, dealer: s.dealer };
  if (s.status !== 'playing') return { result: 'wrong', truth, shown, next: s };
  if (truth === 'same' && call !== 'same') return { result: 'push', truth, shown, next: { ...s, ...deal(s.deck, rng) } };
  if (call !== truth) return { result: 'wrong', truth, shown, next: { ...s, status: 'lost', payout: 0 } };
  const wins = s.wins + 1;
  const sames = s.sames + (call === 'same' ? 1 : 0);
  if (wins >= HILO_ROUNDS) return { result: 'right', truth, shown, next: { ...s, wins, sames, status: 'won', payout: hiLoPayout(s.bet, sames) } };
  return { result: 'right', truth, shown, next: { ...s, wins, sames, ...deal(s.deck, rng) } };
}
