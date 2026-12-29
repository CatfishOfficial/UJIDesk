/**
 * What a window shares with the windows it's linked to.
 *
 * A solver publishes this every time it solves (see feed.ts). Linked windows
 * read it: a graph draws the series, another solver offers the quantities as
 * chips beside its fields, the calculator offers them as values to insert.
 */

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
  /** A dimension name, like 'velocity', so fields of the same kind can pick it up. */
  dim?: string;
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

export interface Feed {
  /** The window's short name, for labels like "From Kinematics". */
  title: string;
  quantities: Quantity[];
  series: Series[];
  /** The main curve the tool would send to a graph. */
  graph?: { text: string; points?: [number, number][]; more?: string[]; domain?: { min?: string; max?: string } };
  /** The formulas behind the answer, for a linked Formula window to show and work through. */
  sheet?: FeedSheet;
  /** Worked out, but with no formulas to share (factoring, or a box with a surd in it): a linked Formula window says so. */
  noSheet?: boolean;
  /** No problem open (just started, or "Next problem"): linked graphs clear what they drew from it. */
  empty?: boolean;
  /** Bumped on every publish, so readers can tell a new solve from an old one. */
  at: number;
}
