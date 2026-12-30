/**
 * What a window shares with the windows it's linked to.
 *
 * A solver publishes this every time it solves (see feed.ts). Linked windows
 * read it: a graph draws the series, another solver offers the quantities as
 * chips beside its fields, the calculator offers them as values to insert.
 */
import type { LawGroup } from '../physics/sandbox/laws';
import type { Thing } from './things';

/** One named value, like v₀ = 12 m/s. */
export interface Quantity {
  /** Stable within the tool, like 'v0' or 'answer'. Matching keys line up across tools. */
  key: string;
  /** What a student reads, like 'Starting velocity'. */
  label: string;
  /** The math symbol, like 'v₀'. */
  symbol?: string;
  /** In the unit given (not converted). */
  value: number;
  unit?: string;
  /** The unit it's written in on its own screen, when `unit` is another one: 490 Hz is shared as 490 1/s. */
  shown?: string;
  /** Windows it was worked out from, so it's never offered back to them. */
  via?: string[];
  /** What kind of value it is, like 'angle'. A 'fraction' is part of a whole: 0.25 is 25 in a box marked %. */
  dim?: string;
  /** Its key alone says which one it is, whatever it's called now: a name a scratchpad defines. */
  fixed?: boolean;
  /** Goes into a box at full precision, not rounded to what's easy to read. */
  exact?: boolean;
}

/** A value that changes over time, drawn on a graph as (t, f(t)). */
export interface Series {
  key: string;
  label: string;
  /** f(t) in graph syntax, like '12 cos(0.6) t'. */
  expr: string;
  tmin: number;
  tmax: number;
  /** The unit of f(t), for the label. Time is always seconds. */
  unit?: string;
  /** Drawn as soon as a graph is linked (the values that tell the story). */
  first?: boolean;
  /** The lowest and highest value it reaches, for framing a graph. */
  range?: [number, number];
  /**
   * Measured, not worked out: (t, value) data points (a simulation's
   * recording). A graph shows them as a table of points; `expr` is unused.
   */
  points?: [number, number][];
  /** The letter it's written with, like 'vₓ', for naming a table's column. */
  symbol?: string;
}

/**
 * The formulas a solver used, with its givens, as a Formula window can load them
 * (the same shape as math/formula's FormulaSheet lines, values and find).
 */
export interface FeedSheet {
  /** One formula per line, in the Formula window's syntax. */
  lines: string;
  /** Each given letter's value and unit, like { v_0: { value: '20', unit: 'm/s' } }. */
  values: Record<string, { value: string; unit: string }>;
  /** The letters the solver found. Their unit in `values` (with no value) is the one to answer in. */
  find: string[];
  /** What each letter stands for: { v_0: 'Starting velocity' }. */
  meanings?: Record<string, string>;
  /**
   * The solver's box for each letter it was given, so a value changed in the
   * Formula window can go back into the solver (links/follow.ts). `units` are
   * the box's units; g's box takes any m/s² value.
   */
  boxes?: Record<string, { key: string; units: string[] }>;
}

/**
 * The formulas a Physics Sandbox runs on, element by element, with their
 * numbers now (physics/sandbox/laws.ts). A linked Formula window lists them,
 * loads one to work with, and can rewrite the ones the sandbox adds itself.
 */
export interface FeedLaws {
  groups: LawGroup[];
  /** A starter's solver formulas, for its numbers (the same sheet the solver shares). */
  starter?: { title: string; solver: string; sheet: FeedSheet };
  /** The sandbox window's moment: rewriting a law starts the run over. */
  running: boolean;
}

/** Where a box's value came from, kept in the window's data so "now 14" survives a reload. */
export interface Fill {
  /** The window it came from. */
  from: string;
  /** Which of its numbers or things. */
  key: string;
  label: string;
  /** What was put in the box. Once the box says something else, the student changed it and this is over. */
  text: string;
  unit?: string;
  /** Just a number put in, not tied to where it came from. */
  once?: boolean;
  /** Linked: the box (and the answer) follows it. Every other box only says "now 14". */
  live?: boolean;
  /** What it's called where it comes from, like "v" or "start". */
  name?: string;
  /** What the box is called. */
  box?: string;
  /** See Quantity. */
  fixed?: boolean;
}
/** By input key (a point's x). */
export type Fills = Record<string, Fill>;

export interface Feed {
  /** The window's short name, for labels like "From Kinematics". */
  title: string;
  quantities: Quantity[];
  /** Names it has, but doesn't share: switched off in its link menu. */
  hidden?: Quantity[];
  /** Points, shapes and the rest that isn't one number (things.ts). */
  things?: Thing[];
  series: Series[];
  /** The main curve the tool would send to a graph. */
  graph?: { text: string; points?: [number, number][]; more?: string[]; domain?: { min?: string; max?: string }; /** Corners of what should be in view, for a curve that isn't y = … (a circle). */ around?: [number, number][] };
  /** The formulas behind the answer, for a linked Formula window to show and work through. */
  sheet?: FeedSheet;
  /** A Physics Sandbox's formulas. */
  laws?: FeedLaws;
  /** Worked out, but with no formulas to share (factoring, or a box with a surd in it): a linked Formula window says so. */
  noSheet?: boolean;
  /** No problem open (just started, or "Next problem"): linked graphs clear what they drew from it. */
  empty?: boolean;
  /** Bumped on every publish, so readers can tell a new solve from an old one. */
  at: number;
}
