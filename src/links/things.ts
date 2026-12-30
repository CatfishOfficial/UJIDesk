import { waysToType } from './equations';

/**
 * What linked windows can share besides plain numbers: points, shapes, and
 * (as the other tools join in) equations, lists and so on. A solver puts them
 * in `things` next to its `quantities`. A Graph draws the ones it can, and
 * boxes that want one offer it as a chip.
 */
export type Pt = [number, number];

export interface PointsThing {
  kind: 'points';
  key: string;
  /** What a student reads: "Where they cross". */
  label: string;
  at: Pt[];
  /** A, B, M…, in the same order. */
  names?: string[];
}

export interface ShapeThing {
  kind: 'shape';
  shape: 'segment' | 'polygon' | 'arrow';
  key: string;
  label: string;
  /** Two ends, or every corner in order. A segment can go on through more points. */
  at: Pt[];
  names?: string[];
  /** Points worth marking that aren't corners: a midpoint, a centroid. */
  also?: { at: Pt; name?: string }[];
  /** Only there to compare with (the shape before it moved): dashed, and not offered to boxes. */
  before?: boolean;
  /** An arrow that's one of several to add up. */
  adds?: boolean;
  /** Drawn over a function (slices, steps), so the graph may scale x and y apart. */
  stretch?: boolean;
}

/** A line of math: "2x − 3" or "x² + y² = 25", the way a student would type it. */
export interface EquationThing {
  kind: 'equation';
  key: string;
  label: string;
  text: string;
  /** What it's called: f, f′. */
  name?: string;
  /** One of the lines the problem started from, not something worked out. */
  typed?: boolean;
}

export type TriPart = 'a' | 'b' | 'c' | 'A' | 'B' | 'C';
/** A triangle: side a is across from corner A, and angles are in degrees. With no sides, it's only a shape. */
export interface TriangleThing {
  kind: 'triangle';
  key: string;
  label: string;
  parts: Partial<Record<TriPart, number>>;
}

/** A size with a direction: a force, a velocity, a leg of a trip. Right (or east) is +x and up (or north) is +y. */
export interface VectorThing {
  kind: 'vector';
  key: string;
  label: string;
  x: number;
  y: number;
  /** Or just 'length', for a trip in whatever unit the problem used. */
  unit?: string;
  /** One of several that add up to something: every force on a box, each leg of a trip. */
  adds?: boolean;
}

/** Numbers in a row, or a table of them: data, times and amounts, the counts in a two-way table. */
export interface ListThing {
  kind: 'list';
  key: string;
  label: string;
  /** Every column is as long as the others. `symbol` names it on a graph. */
  cols: { name: string; symbol?: string; values: number[] }[];
  /** A ratio (9 : 3 : 3 : 1) or a two-way table of counts isn't data to average or draw. */
  as?: 'ratio' | 'table';
  /** The tool's own curve already marks these points on a graph. */
  drawn?: boolean;
}

/** What a set of data comes down to. With no n, it's a whole distribution. */
export interface StatsThing {
  kind: 'stats';
  key: string;
  label: string;
  mean: number;
  sd: number;
  n?: number;
  /** The SD is a sample's (s), not everyone's (σ). */
  sample?: boolean;
  /** How sample results spread out (a standard error), not single values. Only good for finding chances. */
  ofSamples?: boolean;
}

/** So many yes out of so many asked. */
export interface ShareThing {
  kind: 'share';
  key: string;
  label: string;
  yes: number;
  of: number;
}

/** Something in a chemistry problem: an element, a compound or an ion, with how much of it there is when that's known. */
export interface SubstanceThing {
  kind: 'substance';
  key: string;
  label: string;
  /** Plain characters, without its charge: "Ca(OH)2", "SO4". */
  formula: string;
  charge?: number;
  /** Grams in a mole. */
  mass: number;
  mol?: number;
  /** A gas, so the gas laws work on it. */
  gas?: boolean;
}

/** A balanced equation, the way a box reads it: "N2(g) + 3H2(g) -> 2NH3(g)". */
export interface ReactionThing {
  kind: 'reaction';
  key: string;
  label: string;
  text: string;
  /** The formulas in it, without ions and electrons. */
  formulas: string[];
  /** The two halves of a battery it would make, as Batteries names them. */
  halves?: [string, string];
}

export type Thing = PointsThing | ShapeThing | EquationThing | TriangleThing | VectorThing | ListThing | StatsThing | ShareThing | SubstanceThing | ReactionThing;
/** What a box takes. A function is a rule in x, an equation has one letter to solve for, a curve has x and y. A formula is a chemical one, and an ion is one with its charge. */
export type Kind = 'point' | 'points' | 'function' | 'equation' | 'curve' | 'vector' | 'vectors' | 'list' | 'formula' | 'gas' | 'ion' | 'reaction';

/** 0.30000000000000004 is 0.3, and a drawing doesn't need ten digits. */
const tidy = (v: number, digits = 6) => Number(v.toPrecision(digits)) + 0;
const coords = (p: Pt, digits?: number) => `(${p.map((v) => tidy(v, digits)).join(', ')})`;
/** A point as a box reads it. */
export const pointText = (p: Pt) => coords(p, 10).replace(/-/g, '−');

const DRAW = { segment: 'segment', polygon: 'polygon', arrow: 'vector' } as const;

/** One row of a graph for a thing: its line of graph syntax, and points to mark on it. */
export interface DrawnRow {
  key: string;
  text: string;
  label?: string;
  points?: Pt[];
  pointNames?: string[];
  dashed?: boolean;
}

/** The points of a thing worth marking and offering: all of a set of points, and a shape's named corners. */
export function pointsOf(t: PointsThing | ShapeThing): { at: Pt; name?: string; extra?: boolean }[] {
  const own = t.at.map((at, i) => ({ at, name: t.names?.[i] }));
  return t.kind === 'shape' ? [...own.filter((p) => p.name), ...(t.also ?? []).map((p) => ({ ...p, extra: true }))] : own;
}

/** A thing a graph shows as a table: pairs of measurements, ready to fit a line to. */
export const tableOf = (t: Thing): ListThing | null => (t.kind === 'list' && !t.as && !t.drawn && t.cols.length > 1 && t.cols[0].values.length <= 500 ? t : null);

/** Numbers the way a list box reads them. */
export const listText = (values: number[]) => values.map((v) => (Math.abs(v) < 1e-6 && v ? v.toFixed(16).replace(/0+$/, '') : String(tidy(v, 8)))).join(', ').replace(/-/g, '−');

/** How a graph draws a thing, or null when there's nothing to draw. */
export function drawnRow(t: Thing): DrawnRow | null {
  // Curves have their own way onto a graph (Feed.graph), and a triangle or a force has no place of its own.
  if (!('at' in t) || !t.at.length || !t.at.flat().every(Number.isFinite)) return null;
  const marked = pointsOf(t);
  if (t.kind === 'points') {
    const text = t.at.length === 1 ? coords(t.at[0]) : `[${t.at.map((p) => coords(p)).join(', ')}]`;
    // Named points carry their names; the row draws the same dots under them.
    return { key: t.key, text, points: marked.map((p) => p.at), pointNames: marked.map((p) => p.name ?? '') };
  }
  return { key: t.key, text: `${DRAW[t.shape]}(${t.at.map((p) => coords(p)).join(', ')})`, points: marked.map((p) => p.at), pointNames: marked.map((p) => p.name ?? ''), dashed: t.before };
}

const SUPERS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "Ca(OH)₂", "SO₄²⁻". */
export function chemText(formula: string, charge = 0): string {
  const small = formula.replace(/(?<=[A-Za-z)\]])\d+/g, (d) => [...d].map((c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]).join(''));
  const size = Math.abs(charge) > 1 ? [...String(Math.abs(charge))].map((d) => SUPERS[Number(d)]).join('') : '';
  return `${small}${charge ? `${size}${charge > 0 ? '⁺' : '⁻'}` : ''}`;
}
/** A charge the way it's typed after a formula: "^2-". */
export const chargeText = (c: number) => (c ? `^${Math.abs(c) > 1 ? Math.abs(c) : ''}${c > 0 ? '+' : '-'}` : '');
/** "3H2(g)" → "3 H₂(g)" and an arrow, to show. */
const chemLine = (text: string) => text.replace(/ -> /, ' → ').replace(/\^(\d*)([+-])/g, (_, d: string, s: string) => `${[...d].map((c) => SUPERS[Number(c)]).join('')}${s === '+' ? '⁺' : '⁻'}`).replace(/(^|[+→] )(\d+)(?=[A-Z(])/g, '$1$2 ').replace(/(?<=[A-Za-z)])\d+/g, (d) => [...d].map((c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]).join(''));
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export interface ThingText {
  key: string;
  /** What the chip says: "A (1, 2)". */
  say: string;
  label: string;
  /** What goes in the box. */
  text: string;
  /** What a point is called on its own. */
  name?: string;
  /** Not what the thing is about: a midpoint marked on a shape, one formula out of a reaction. Offered, never filled in by itself. */
  extra?: boolean;
}

/**
 * A thing the way a box that wants this kind reads it. One thing can give
 * several: each corner of a shape is a point. `reads` says whether the box can
 * use a line of math, since every solver takes different ones.
 */
export function asText(t: Thing, wants: Kind, reads: (text: string) => boolean = () => true): ThingText[] {
  if (wants === 'vector' || wants === 'vectors') return vectorsOf(t).map((v, i) => ({ key: `${t.key}:v${i}`, say: `${v.name ? `${v.name}: ` : ''}${vectorText(v)}`, label: v.label, text: vectorText(v), name: v.name }));
  if (t.kind === 'reaction') {
    if (wants === 'formula' || wants === 'gas' || wants === 'ion') return t.formulas.filter(reads).map((f) => ({ key: `${t.key}:${f}`, say: chemText(f), label: `${chemText(f)} (${t.label.charAt(0).toLowerCase()}${t.label.slice(1)})`, text: f, extra: true }));
    // Some boxes don't read (g) and (aq).
    const text = wants === 'reaction' ? [t.text, t.text.replace(/\((s|l|g|aq)\)/g, '')].find(reads) : undefined;
    return text ? [{ key: t.key, say: clip(chemLine(text.replace(/\((s|l|g|aq)\)/g, '')), 32), label: t.label, text }] : [];
  }
  if (t.kind === 'substance') {
    // Steam counts. A solid doesn't.
    const charge = wants === 'ion' ? t.charge : 0;
    const text = wants === 'ion' || wants === 'formula' || (wants === 'gas' && (t.gas || t.formula === 'H2O')) ? `${t.formula}${chargeText(charge ?? 0)}` : null;
    return text && reads(text) ? [{ key: t.key, say: chemText(t.formula, charge), label: t.label, text }] : [];
  }
  if (wants === 'formula' || wants === 'gas' || wants === 'ion' || wants === 'reaction') return [];
  if (t.kind === 'list') {
    if (wants !== 'list' || t.as || t.cols[0].values.length < 2) return [];
    // What was measured comes before when it was measured.
    return t.cols.map((c, i) => ({ c, i })).reverse().flatMap(({ c, i }) => {
      const text = listText(c.values);
      const first = c.values.slice(0, 4).map((v) => tidy(v, 4)).join(', ').replace(/-/g, '−');
      return reads(text) ? [{ key: `${t.key}:${i}`, say: `${t.cols.length > 1 ? `${c.name}: ` : ''}${first}${c.values.length > 4 ? '…' : ''}`, label: t.cols.length > 1 ? `${c.name} (${t.label.charAt(0).toLowerCase()}${t.label.slice(1)})` : t.label, text, name: c.name }] : [];
    });
  }
  if (t.kind === 'triangle' || t.kind === 'vector' || t.kind === 'stats' || t.kind === 'share' || wants === 'list') return [];
  if (t.kind === 'equation') {
    if (wants === 'point' || wants === 'points') return [];
    const text = waysToType(t.text, wants).find(reads);
    const pretty = (text ?? '').replace(/\^2(?![\d.])/g, '²').replace(/\^3(?![\d.])/g, '³').replace(/-/g, '−').replace(/(?<=\d)\*(?=[a-z(])/g, '');
    return text ? [{ key: t.key, say: `${t.name ? `${t.name}: ` : ''}${pretty.length > 26 ? `${pretty.slice(0, 25)}…` : pretty}`, label: t.label, text: pretty, name: t.name }] : [];
  }
  if ((wants !== 'point' && wants !== 'points') || (t.kind === 'shape' && t.before)) return [];
  if (wants === 'point') return pointsOf(t).map((p, i) => ({ key: `${t.key}:${i}`, say: `${p.name ? `${p.name} ` : ''}${short(p.at)}`, label: p.name && (p.name.length < 3 || !t.label.toLowerCase().includes(p.name.toLowerCase())) ? `${p.name} (${t.label.charAt(0).toLowerCase()}${t.label.slice(1)})` : t.label, text: pointText(p.at), name: p.name, extra: p.extra }));
  if (t.at.length < 3) return [];
  return [{ key: t.key, say: t.names?.some(Boolean) ? t.names.join('') : `${t.at.length} points`, label: t.label, text: t.at.map(pointText).join(', ') }];
}
const short = ([x, y]: Pt) => `(${Number(x.toPrecision(4))}, ${Number(y.toPrecision(4))})`.replace(/-/g, '−');

/** The vectors in a thing: one of its own, an arrow, or a point seen from the start of the axes. */
export function vectorsOf(t: Thing): { x: number; y: number; label: string; name?: string; unit?: string; adds?: boolean }[] {
  if (t.kind === 'vector') return [{ x: t.x, y: t.y, label: t.label, name: t.label, unit: t.unit, adds: t.adds }];
  if (t.kind === 'shape' && t.shape === 'arrow' && t.at.length === 2) return [{ x: t.at[1][0] - t.at[0][0], y: t.at[1][1] - t.at[0][1], label: t.label, name: t.names?.[1] || t.label, adds: t.adds }];
  return t.kind === 'points' ? t.at.map(([x, y], i) => ({ x, y, label: t.label, name: t.names?.[i] || undefined })) : [];
}
/** (3, −4): every vector box reads it. */
export const vectorText = ({ x, y }: { x: number; y: number }) => `(${[x, y].map((v) => String(Math.abs(v) < 1e-9 * Math.hypot(x, y) ? 0 : tidy(v, 5))).join(', ')})`.replace(/-/g, '−');
