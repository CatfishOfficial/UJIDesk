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
}

export interface Feed {
  /** The window's short name, for labels like "From Kinematics". */
  title: string;
  quantities: Quantity[];
  series: Series[];
  /** The main curve the tool would send to a graph. */
  graph?: { text: string; points?: [number, number][]; more?: string[]; domain?: { min?: string; max?: string } };
  /** No problem open (just started, or "Next problem"): linked graphs clear what they drew from it. */
  empty?: boolean;
  /** Bumped on every publish, so readers can tell a new solve from an old one. */
  at: number;
}
