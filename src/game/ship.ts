import { FISH, type FishDef, type Rarity } from '../data/fish';
import { DECOR, type DecorDef } from '../data/decor';
import { inSeason } from '../data/seasons';

/**
 * Trip on da Ship rules, kept separate from drawing so they can be tested
 * and tuned. Tokens come from Challenge practice; tickets cost tokens so
 * fishing stays a reward rather than a way to avoid work.
 */

export type TimeOfDay = 'day' | 'night';

/** Day runs 6:00–18:59 on the player's own clock, like Animal Crossing. */
export function timeOfDay(now: Date = new Date()): TimeOfDay {
  const h = now.getHours();
  return h >= 6 && h < 19 ? 'day' : 'night';
}

/** A first-try Challenge answer is worth 10 tokens. */
export const TOKENS_PER_QUESTION = 10;
/** The ticket for the current time of day: about five questions. */
export const TICKET_PRICE = 50;
/** The other time of day costs extra: about ten questions. */
export const OFF_HOURS_TICKET_PRICE = 100;
/** Casts per ticket. Keeps a trip short. */
export const CASTS_PER_TRIP = 3;

export function ticketPrice(kind: TimeOfDay, now: Date = new Date()): number {
  return kind === timeOfDay(now) ? TICKET_PRICE : OFF_HOURS_TICKET_PRICE;
}

/**
 * weight: how often each tier bites, out of 100. luckyWeight: the same on a
 * lucky trip (a ticket bought at the other-time-of-day price), a little kinder
 * to the rare end: rare, legendary or wacky goes from 14 in 100 to 22.
 * Wacky is 1 cast in 100, shared by about four fish in each time of day.
 */
export const RARITY: Record<Rarity, { label: string; weight: number; luckyWeight: number; biteWindowMs: number; decorChance: number; color: string }> = {
  common: { label: 'Common', weight: 59, luckyWeight: 48, biteWindowMs: 1500, decorChance: 0.03, color: '#8d949e' },
  uncommon: { label: 'Uncommon', weight: 27, luckyWeight: 30, biteWindowMs: 1300, decorChance: 0.07, color: '#4f8f6c' },
  rare: { label: 'Rare', weight: 10, luckyWeight: 14, biteWindowMs: 1100, decorChance: 0.2, color: '#4f55b8' },
  legendary: { label: 'Legendary', weight: 3, luckyWeight: 6, biteWindowMs: 900, decorChance: 0.45, color: '#c9961a' },
  wacky: { label: 'Mythical', weight: 1, luckyWeight: 2, biteWindowMs: 850, decorChance: 0.6, color: '#d6409f' },
};

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'legendary', 'wacky'];

/** Every fish da Ship can catch: all but the secret ones, which are found another way. */
export const CATCHABLE = FISH.filter((f) => !f.secret);

/** What can bite on a trip at this time of day; seasonal fish only in their season. */
export function fishPool(time: TimeOfDay, now: Date = new Date()): FishDef[] {
  return CATCHABLE.filter((f) => (f.time === time || f.time === 'any') && (!f.season || inSeason(f.season, now)));
}

/** Starting a trip between 2 and 4 AM (the student's own clock) finds the Insomniac Fish. */
export const isInsomniacHour = (now: Date = new Date()) => now.getHours() >= 2 && now.getHours() < 4;

/** The seasonal fish biting today. */
export const seasonalNow = (now: Date = new Date()) => CATCHABLE.filter((f) => f.season && inSeason(f.season, now));

/** Picks a rarity by weight (among rarities present; the lucky weights on a lucky trip), then a fish of that rarity. */
export function rollFish(time: TimeOfDay, rand: () => number = Math.random, lucky = false, now: Date = new Date()): FishDef {
  const pool = fishPool(time, now);
  const weight = (r: Rarity) => (lucky ? RARITY[r].luckyWeight : RARITY[r].weight);
  const rarities = RARITY_ORDER.filter((r) => pool.some((f) => f.rarity === r));
  const total = rarities.reduce((a, r) => a + weight(r), 0);
  let roll = rand() * total;
  let rarity = rarities[0];
  for (const r of rarities) {
    roll -= weight(r);
    if (roll < 0) {
      rarity = r;
      break;
    }
  }
  const options = pool.filter((f) => f.rarity === rarity);
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))];
}

/** Seconds of calm before something bites. */
export function waitMs(rand: () => number = Math.random): number {
  return 1800 + rand() * 4200;
}

/** Sometimes a catch brings up a piece of decor you don't have yet. Rarer fish, better odds. */
export function rollDecorDrop(fish: FishDef, time: TimeOfDay, owned: string[], rand: () => number = Math.random): DecorDef | null {
  if (rand() >= RARITY[fish.rarity].decorChance) return null;
  const options = DECOR.filter((d) => d.from === 'drop' && !owned.includes(d.id) && (d.time === 'any' || d.time === time));
  if (!options.length) return null;
  // Rarer decor is less likely, even when a drop happens.
  const weighted = options.flatMap((d) => Array(5 - RARITY_ORDER.indexOf(d.rarity ?? 'common')).fill(d) as DecorDef[]);
  return weighted[Math.floor(rand() * weighted.length)];
}
