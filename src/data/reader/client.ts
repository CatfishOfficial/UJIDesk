import type { WindowType } from '../../state/types';
import { EMPTY_READING, toReading, type Reading } from './reading';
import { routeReading, type Route } from './route';
import type { RecognitionKind } from './tools';

/**
 * The import window's side of a read, as plain functions: what a reply means,
 * when to take a second, careful look, and which reading to show. The window
 * itself (RecognitionDialog.tsx) only fetches and draws.
 */

export type ReadTier = 'quick' | 'careful';

/** What the import window hands a tool: which tool, and what goes in its fields. */
export interface ToolGuess {
  type: WindowType;
  inputs: Record<string, string>;
  /** A word problem's setup, shown when the tool opens. */
  setup?: string;
  /** Fields whose number was thrown away as worked out or made up, to fill in by hand. */
  unsure?: string[];
}

/** One finished read: what the reader saw, and where that goes. */
export interface ReadResult {
  reading: Reading;
  route: Route | null;
  tier: ReadTier;
  model?: string;
  /** The reader ran out of time or room, so this may be missing its end. */
  stopped: boolean;
}

export const guessOf = (route: Route): ToolGuess => ({
  type: route.type,
  inputs: route.inputs,
  ...(route.setup ? { setup: route.setup } : {}),
  ...(route.emptied.length ? { unsure: route.emptied } : {}),
});

/**
 * The reading in a finished reply. A reply without one (a server from before
 * readings) still has its text, which becomes the problem's words.
 */
export function readingFrom(data: Record<string, unknown>): Reading | null {
  if (data.reading && typeof data.reading === 'object') return toReading(data.reading);
  if (typeof data.text === 'string' || data.notMath === true) return { ...EMPTY_READING, problem: typeof data.text === 'string' ? data.text.trim() : '', notMath: data.notMath === true };
  return null;
}

/** A finished reply, routed for the window it came from. Null when it holds no reading. */
export function resultFrom(data: Record<string, unknown>, tier: ReadTier, kind?: RecognitionKind): ReadResult | null {
  const reading = readingFrom(data);
  if (!reading) return null;
  return { reading, route: routeReading(reading, kind), tier, ...(typeof data.model === 'string' && data.model ? { model: data.model } : {}), stopped: data.partial === true };
}

/** The words that streamed in before a read broke off, as a reading of their own. */
export function resultFromWords(words: string, tier: ReadTier, kind?: RecognitionKind): ReadResult | null {
  const problem = words.trim();
  if (!problem) return null;
  const reading = { ...EMPTY_READING, problem };
  return { reading, route: routeReading(reading, kind), tier, stopped: true };
}

/** UJI's own checks found something off, or a figure that fits no tool: worth reading again, carefully. */
export const needsSecondLook = (r: ReadResult) => r.tier === 'quick' && !r.reading.notMath && (r.route ? r.route.doubts.length > 0 : r.reading.facts.length > 0);

/** Said to the careful reader when the figure fit no tool at all. */
export const NO_FIT = 'The figure didn’t match any shape UJI knows.';

/** What the careful reader is told the quick reading got wrong. */
export const doubtsFor = (r: ReadResult): string[] => (r.route ? r.route.doubts : r.reading.facts.length ? [NO_FIT] : []);

/**
 * A worksheet: the photo shows other problems and nothing marks this one, so
 * the student says it's the right one before anything opens.
 */
export const asksWhichOne = (r: ReadResult) => r.reading.others > 0 && !r.reading.marked && !r.reading.notMath;

/** Opens the tool straight away. */
export const opensStraightAway = (r: ReadResult) => !!r.route?.sure && !r.stopped;

/** After a second look: the careful reading, unless only the quick one fits a tool. */
export const better = (quick: ReadResult, careful: ReadResult) => (careful.route || !quick.route ? careful : quick);
