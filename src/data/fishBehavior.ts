import type { FishDef, Outfit } from './fish';

/**
 * The pure parts of the fish gimmicks (FishBehavior in fish.tsx), so they can
 * be tested without a bowl on screen. FishbowlTool does the drawing.
 */

/** The usual swim: across and back in 20 s. */
export const SWIM_MS = 20_000;

/** How long one swim cycle takes for this fish right now (a charged Low Battery Fish swims normally). */
export function swimMs(fish: FishDef, charged = false): number {
  const pace = charged ? 1 : (fish.behavior?.pace ?? 1);
  return Math.round(SWIM_MS * pace);
}

/** What it says on the nth click (counting from 0). */
export function quipFor(fish: FishDef, n: number): string {
  const lines = fish.behavior?.quips;
  return lines?.length ? lines[((n % lines.length) + lines.length) % lines.length] : fish.quip;
}

/** Late at night (11 PM to 5 AM, the student's own clock), when the Insomniac Fish puts up its sign. */
export const isBedtime = (now: Date = new Date()) => now.getHours() >= 23 || now.getHours() < 5;

/** A fish that changes outfits (the Thrift Fish) changes every this long. */
export const OUTFIT_MS = 2 * 60_000;

/** Which two-minute stretch it is: the same moment on every device, whatever its time zone. */
export const outfitSlot = (now: Date = new Date()) => Math.floor(now.getTime() / OUTFIT_MS);

/**
 * The outfit it has on right now, for a fish that changes every two minutes
 * (its own look otherwise). `tries` is how many times it's been clicked into
 * the next one since the last change.
 */
export function outfitFor(fish: FishDef, now: Date = new Date(), tries = 0): Outfit | undefined {
  const outfits = fish.behavior?.outfits;
  if (!outfits?.length) return fish.accessory;
  return outfits[(outfitSlot(now) + tries) % outfits.length];
}

/** The fish as it looks right now (its outfit on). */
export function wornFish(fish: FishDef, now: Date = new Date(), tries = 0): FishDef {
  const accessory = outfitFor(fish, now, tries);
  return accessory === fish.accessory ? fish : { ...fish, accessory };
}

/**
 * The back-and-forth swim reaches the far right wall at 46% of its cycle and
 * the left at 96% (see fish-swim in tools.css). How long until the next one.
 */
export function msToWall(elapsedMs: number, cycleMs: number): number {
  const at = ((elapsedMs % cycleMs) + cycleMs) % cycleMs;
  const walls = [0.46, 0.96, 1.46].map((f) => f * cycleMs);
  return Math.round(walls.find((w) => w > at)! - at);
}

/** Where a jumping fish turns up next: somewhere in the water, facing either way. */
export function jumpSpot(rand: () => number): { x: number; y: number; flip: boolean } {
  return { x: Math.round(8 + rand() * 44), y: Math.round(14 + rand() * 18), flip: rand() < 0.5 };
}

/** Battery bars (1 to 4) for a fish that charges when fed: 1 when flat, full right after a meal, running down. */
export function batteryBars(chargedUntil: number, now: number, chargeMs: number): number {
  if (now >= chargedUntil || chargeMs <= 0) return 1;
  return Math.max(1, Math.min(4, Math.ceil((4 * (chargedUntil - now)) / chargeMs)));
}

/** How a fish takes a food: eats it, ignores it, or refuses it with a line. */
export function feedReaction(fish: FishDef, foodId: string): { eats: boolean; says?: string } {
  const f = fish.behavior?.feed;
  if (!f) return { eats: true };
  if (f.ignore) return { eats: false };
  if (f.only && f.only !== foodId) return { eats: false, says: f.refuse };
  return { eats: true, says: f.complain };
}

/** An energy drink: zooming for this long, then a crash for this long. */
export const BOOST_MS = 10_000;
export const CRASH_MS = 4000;

/** How long the instant-ramen timer takes to "count down three minutes". */
export const RAMEN_RUN_MS = 2500;

/** Whole seconds as m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The ramen timer, in seconds left: 3:00 down to 0:41 in no time at all, and then it's ready. */
export function ramenLeft(now: number, end: number): number {
  const left = Math.min(1, Math.max(0, (end - now) / RAMEN_RUN_MS));
  return Math.round(41 + (180 - 41) * left);
}

/** The Fractal Fish's ring colours, outside in ('5' is the extra one that shows while it zooms). */
export const RINGS = ['1', '2', '3', '4', '5'];

/**
 * Its palette a few steps into a zoom: each ring takes the colour of the ring
 * inside it, so the colours flow outward from the middle, like diving in.
 */
export function zoomPalette(palette: Record<string, string>, step: number): Record<string, string> {
  const colours = RINGS.filter((k) => palette[k]).map((k) => palette[k]);
  if (!colours.length) return palette;
  const out = { ...palette };
  RINGS.forEach((k, i) => {
    if (palette[k]) out[k] = colours[(((i + step) % colours.length) + colours.length) % colours.length];
  });
  return out;
}
