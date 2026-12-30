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
  /** Drawn over a function (slices, steps), so the graph may scale x and y apart. */
  stretch?: boolean;
}

export type Thing = PointsThing | ShapeThing;
export type Kind = 'point' | 'points';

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
export function pointsOf(t: Thing): { at: Pt; name?: string; extra?: boolean }[] {
  const own = t.at.map((at, i) => ({ at, name: t.names?.[i] }));
  return t.kind === 'shape' ? [...own.filter((p) => p.name), ...(t.also ?? []).map((p) => ({ ...p, extra: true }))] : own;
}

/** How a graph draws a thing, or null when there's nothing to draw. */
export function drawnRow(t: Thing): DrawnRow | null {
  if (!t.at.length || !t.at.flat().every(Number.isFinite)) return null;
  const marked = pointsOf(t);
  if (t.kind === 'points') {
    const text = t.at.length === 1 ? coords(t.at[0]) : `[${t.at.map((p) => coords(p)).join(', ')}]`;
    // Named points carry their names; the row draws the same dots under them.
    return { key: t.key, text, points: marked.map((p) => p.at), pointNames: marked.map((p) => p.name ?? '') };
  }
  return { key: t.key, text: `${DRAW[t.shape]}(${t.at.map((p) => coords(p)).join(', ')})`, points: marked.map((p) => p.at), pointNames: marked.map((p) => p.name ?? ''), dashed: t.before };
}

export interface ThingText {
  key: string;
  /** What the chip says: "A (1, 2)". */
  say: string;
  label: string;
  /** What goes in the box. */
  text: string;
  /** What a point is called on its own. */
  name?: string;
  /** A point marked on a shape that isn't one of its corners. */
  extra?: boolean;
}

/** A thing the way a box that wants this kind reads it. One thing can give several: each corner of a shape is a point. */
export function asText(t: Thing, wants: Kind): ThingText[] {
  if (t.kind === 'shape' && t.before) return [];
  if (wants === 'point') return pointsOf(t).map((p, i) => ({ key: `${t.key}:${i}`, say: `${p.name ? `${p.name} ` : ''}${short(p.at)}`, label: p.name && (p.name.length < 3 || !t.label.toLowerCase().includes(p.name.toLowerCase())) ? `${p.name} (${t.label.charAt(0).toLowerCase()}${t.label.slice(1)})` : t.label, text: pointText(p.at), name: p.name, extra: p.extra }));
  if (t.at.length < 3) return [];
  return [{ key: t.key, say: t.names?.some(Boolean) ? t.names.join('') : `${t.at.length} points`, label: t.label, text: t.at.map(pointText).join(', ') }];
}
const short = ([x, y]: Pt) => `(${Number(x.toPrecision(4))}, ${Number(y.toPrecision(4))})`.replace(/-/g, '−');
