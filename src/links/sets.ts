import type { WindowType } from '../state/types';
import type { Inputs } from '../components/tools/problem/types';
import { chemText, listText, vectorsOf, vectorText, type ListThing, type Pt, type ReactionThing, type ShareThing, type StatsThing, type SubstanceThing, type Thing, type TriangleThing, type TriPart, type VectorThing } from './things';

/**
 * Whole sets: a triangle, a vector, a table of data, a mean with its SD and n,
 * or so many moles of something fills several boxes at once, so it's one
 * chip above the boxes ("Triangle from SOH CAH TOA") instead of one per box.
 * `setsFor` says what a tool would fill from what's shared with it, and both
 * the chip and "Use this in…" use it.
 */

const RAD = Math.PI / 180;
type Tri = TriangleThing['parts'];
type Whole = Record<TriPart, number>;
/** Five digits: with four, a right triangle's own sides come back as 89.99°. */
const round = (v: number, digits = 5) => Number(v.toPrecision(digits)) + 0;
const say = (v: number) => String(round(v));

/** Fills in what follows from the parts given: the angles from three sides, the last angle from two. */
function complete(p: Tri): Tri {
  const t = { ...p };
  if (t.a && t.b && t.c) {
    const at = (x: number, y: number, z: number) => Math.acos(Math.max(-1, Math.min(1, (y * y + z * z - x * x) / (2 * y * z)))) / RAD;
    t.A ??= at(t.a, t.b, t.c);
    t.B ??= at(t.b, t.a, t.c);
    t.C ??= at(t.c, t.a, t.b);
  }
  if (t.A && t.B && !t.C) t.C = 180 - t.A - t.B;
  return t;
}

/** A triangle to share: the parts that are known, and what follows from them. */
export const triangle = (parts: Tri, label = 'The triangle', key = 'tri'): TriangleThing => ({ kind: 'triangle', key, label, parts: complete(parts) });
/** A right triangle with angle A across from `opp`. */
export const rightTriangle = (opp: number, adj: number): TriangleThing => triangle({ a: opp, b: adj, c: Math.hypot(opp, adj), C: 90 });
/** cos 90° isn't quite 0 to a computer. */
const dustless = (v: number, other: number) => (Math.abs(v) < 1e-9 * Math.abs(other) ? 0 : v);
/** A vector to share, from its parts. */
export const vector = (key: string, label: string, x: number, y: number, unit?: string, adds?: boolean): VectorThing => ({ kind: 'vector', key, label, x: dustless(x, y), y: dustless(y, x), unit, ...(adds ? { adds } : {}) });

const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** The triangles in what's shared. Any shape with three corners is one. */
function trianglesIn(things: Thing[]): { t: Tri; key: string; label: string }[] {
  return things.flatMap((g) => {
    if (g.kind === 'triangle') return [{ t: g.parts, key: g.key, label: g.label }];
    if (g.kind !== 'shape' || g.shape !== 'polygon' || g.at.length !== 3 || g.before) return [];
    const [A, B, C] = g.at;
    const t = { a: far(B, C), b: far(A, C), c: far(A, B) };
    return t.a && t.b && t.c && Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) > 1e-9 ? [{ t: complete(t), key: g.key, label: g.label }] : [];
  });
}

const whole = (t: Tri): t is Whole => (['a', 'b', 'c', 'A', 'B', 'C'] as const).every((k) => !!t[k] && t[k]! > 0);
const angles = (t: Tri) => !!t.A && !!t.B && !!t.C;
/** The legs of a right triangle: across from its first sharp corner, and beside it. */
function legs(t: Tri): { opp: number; adj: number; angle: number } | null {
  if (!whole(t)) return null;
  const R = (['C', 'B', 'A'] as const).find((k) => Math.abs(t[k] - 90) < 0.02);
  if (!R) return null;
  const [P, Q] = (['A', 'B', 'C'] as const).filter((k) => k !== R);
  return { opp: t[P.toLowerCase() as 'a'], adj: t[Q.toLowerCase() as 'a'], angle: t[P] };
}

type Fill<T> = (t: T) => Inputs | null;
/** Exactly these, and the rest of the six empty: a triangle with a part too many can't be checked. */
const six = (t: Tri, ...use: TriPart[]): Inputs => Object.fromEntries((['a', 'b', 'c', 'A', 'B', 'C'] as const).map((k) => [k < 'a' ? `${k.toLowerCase()}A` : k, use.includes(k) ? say(t[k]!) : '']));
const sides: Fill<Tri> = (t) => (whole(t) ? six(t, 'a', 'b', 'c') : null);
const sas: Fill<Tri> = (t) => (whole(t) ? six(t, 'a', 'b', 'C') : null);

/** Tools that take a triangle, by tab. The first tab that can is the one "Use this in…" opens. */
const TRIANGLES: Partial<Record<WindowType, Record<string, Fill<Tri>>>> = {
  anyTriangle: { any: sides },
  lawSines: { side: (t) => (whole(t) ? six(t, 'A', 'B', 'a') : null), angle: (t) => (whole(t) ? six(t, 'a', 'b', 'A') : null) },
  lawCosines: { side: sas, angle: sides },
  triArea: { area: sas },
  triInequality: {
    can: (t) => (whole(t) ? { a: say(t.a), b: say(t.b), c: say(t.c) } : null),
    order: (t) => (angles(t) ? { c_know: 'angles', A: say(t.A!), B: say(t.B!), C: '' } : null),
  },
  similar: { sides: (t) => (whole(t) ? { a: say(t.a), b: say(t.b), c: say(t.c) } : null) },
  triangleAngles: { sum: (t) => (angles(t) ? { ang1: say(t.A!), ang2: say(t.B!), ang3: '' } : null) },
  isosceles: {
    '': (t) => {
      if (!whole(t)) return null;
      // Name the corner between the equal sides A.
      const top = (['A', 'B', 'C'] as const).find((k) => { const [p, q] = (['a', 'b', 'c'] as const).filter((s) => s !== k.toLowerCase()); return Math.abs(t[p] - t[q]) < 1e-3 * t[p]; });
      return top ? { marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: say(t[top]), ang2: '', ang3: '', side1: '', side2: '', side3: '', find: 'B' } : null;
    },
  },
  trig: { '': (t) => { const r = legs(t); return r && { angle: '', opp: say(r.opp), adj: say(r.adj), hyp: '' }; } },
  trigRatios: { sides: (t) => { const r = legs(t); return r && { opp: say(r.opp), adj: say(r.adj), hyp: '' }; } },
  pythag: { one: (t) => { const r = legs(t); return r && { a: say(r.opp), b: say(r.adj), c: '' }; } },
  sightings: { look: (t) => { const r = legs(t); return r && { A: say(r.angle), d: say(r.adj), h: '', l: '', eye: '' }; } },
  specialRight: {
    '45': (t) => { const r = legs(t); return r && Math.abs(r.angle - 45) < 0.02 ? { c_45: 'leg', v: say(r.opp) } : null; },
    '30': (t) => { const r = legs(t); return r && Math.min(Math.abs(r.angle - 30), Math.abs(r.angle - 60)) < 0.02 ? { c_30: 'short', v: say(Math.min(r.opp, r.adj)) } : null; },
  },
  area: { '': (t) => (whole(t) ? { shape: 'triangle', b: say(t.c), h: say(t.a * Math.sin(t.B * RAD)), s1: say(t.a), s2: say(t.b) } : null) },
};

type Vec = ReturnType<typeof vectorsOf>[number];
const size = (v: Vec) => Math.hypot(v.x, v.y);
const turn = (v: Vec) => (Math.atan2(v.y, v.x) / RAD + 360) % 360;
/** Clockwise from north, as a map gives it. */
const bearing = (v: Vec) => { const b = round((450 - turn(v)) % 360) % 360; return String(b).replace(/^\d+/, (d) => d.padStart(3, '0')); };
const speed = (v: Vec) => !v.unit || v.unit === 'm/s';
const length = (v: Vec) => !v.unit || v.unit === 'length';

/** Tools with a size and an angle in separate boxes, by tab. */
const VECTORS: Partial<Record<WindowType, Record<string, Fill<Vec>>>> = {
  vectors: { parts: (v) => ({ c_from: 'polar', m: say(size(v)), t: say(turn(v)) }) },
  kinematics: { projectile: (v) => (speed(v) && v.x > 0 && v.y > 0 ? { v0: say(size(v)), v0U: 'm/s', angle: say(turn(v)), angleU: '°' } : null) },
  polar: { pt: (v) => (v.unit ? null : { c_way: 'xy', x: say(v.x), y: say(v.y) }) },
};
/** Tools that take several at once. */
const LISTS: Partial<Record<WindowType, Record<string, Fill<Vec[]>>>> = {
  vectors: { add: (vs) => ({ c_op: '+', vs: vs.map(vectorText).join(', ') }), dot: (vs) => (vs.length === 2 ? { a: vectorText(vs[0]), b: vectorText(vs[1]) } : null) },
  sightings: { trip: (vs) => (vs.length === 2 && vs.every(length) ? { b1: bearing(vs[0]), d1: say(size(vs[0])), b2: bearing(vs[1]), d2: say(size(vs[1])) } : null) },
};

/** A list to share, or a table: ['Time', times, 't'], ['Amount', amounts, 'y']. */
export const dataList = (key: string, label: string, cols: [name: string, values: number[], symbol?: string][], more: Pick<ListThing, 'as' | 'drawn'> = {}): ListThing => ({ kind: 'list', key, label, cols: cols.map(([name, values, symbol]) => ({ name, values, symbol })), ...more });
export const meanAndSD = (mean: number, sd: number, n?: number, sample?: boolean, label = n ? 'Mean, SD and n' : 'Mean and SD', key = 'stats'): StatsThing => ({ kind: 'stats', key, label, mean, sd, n, sample });
export const yesOutOf = (yes: number, of: number, label = `${yes} out of ${of}`, key = 'share'): ShareThing => ({ kind: 'share', key, label, yes, of });

const pairs = (x: string, y: string): Fill<ListThing> => (l) => (l.as || l.cols.length !== 2 || l.cols[0].values.length < 2 ? null : { [x]: listText(l.cols[0].values), [y]: listText(l.cols[1].values) });
const grid = (l: ListThing) => l.cols[0].values.map((_, r) => l.cols.map((c) => say(c.values[r])).join(' ')).join('; ');
const ratio = (l: ListThing) => l.cols[0].values.map(say).join(':');
/** Tools that take a table of data. */
const DATA: Partial<Record<WindowType, Record<string, Fill<ListThing>>>> = {
  enzymes: { rate: pairs('ts', 'ys') },
  kinetics: { which: pairs('ts', 'as') },
  beer: { calib: pairs('xs', 'ys') },
  variation: { table: pairs('xs', 'ys') },
  riemann: { table: pairs('xs', 'ys') },
  probability: { table: (l) => (l.as === 'table' && l.cols.length === 2 && l.cols[0].values.length === 2 ? { grid: grid(l) } : null) },
  chiSquare: {
    // Its names for the offspring only fit a cross.
    cross: (l) => (l.as === 'ratio' && l.key === 'cross' && ['9:3:3:1', '3:1', '1:2:1', '1:1', '1:1:1:1'].includes(ratio(l)) ? { c_ratio: ratio(l) } : null),
    fit: (l) => (l.as === 'ratio' ? { e: ratio(l) } : null),
    table: (l) => (l.as === 'table' && l.cols.length <= 4 && l.cols[0].values.length <= 4 ? { c_r: String(l.cols[0].values.length), c_c: String(l.cols.length), t: grid(l) } : null),
  },
};
const inTest: Fill<StatsThing> = (s) => (s.n ? { c_sd: s.sample ? 's' : 'o', m: say(s.mean), s: say(s.sd), n: String(s.n) } : null);
/** Tools that take a mean and an SD, with or without n. */
const STATS: Partial<Record<WindowType, Record<string, Fill<StatsThing>>>> = {
  distributions: { area: (s) => ({ m: say(s.mean), s: say(s.sd) }), inv: (s) => ({ m: say(s.mean), s: say(s.sd) }) },
  // Its n is how many the next sample takes.
  sampling: { mean: (s) => (s.ofSamples ? null : { mu: say(s.mean), sg: say(s.sd) }) },
  confidence: { mean: inTest, size: (s) => (s.ofSamples ? null : { c_for: 'm', s: say(s.sd) }) },
  hypothesis: { mean: inTest },
};
const SHARES: Partial<Record<WindowType, Record<string, Fill<ShareThing>>>> = {
  confidence: { prop: (s) => ({ x: String(s.yes), n: String(s.of) }) },
  hypothesis: { prop: (s) => ({ x: String(s.yes), n: String(s.of) }) },
};
/** Two groups to compare, from one window. */
function groups(type: WindowType, things: Thing[]): Inputs | null {
  if (type !== 'confidence' && type !== 'hypothesis') return null;
  const [a, b, ...rest] = things.filter((t) => (t.kind === 'stats' && !!t.n) || t.kind === 'share');
  if (!a || !b || rest.length) return null;
  if (a.kind === 'share' && b.kind === 'share') return { c_two: 'p', x1: String(a.yes), n1: String(a.of), x2: String(b.yes), n2: String(b.of) };
  return a.kind === 'stats' && b.kind === 'stats' ? { c_two: 'm', m1: say(a.mean), s1: say(a.sd), n1: String(a.n), m2: say(b.mean), s2: say(b.sd), n2: String(b.n) } : null;
}

/** An element, compound or ion to share. */
export const substance = (formula: string, mass: number, more: Partial<Omit<SubstanceThing, 'kind' | 'formula' | 'mass'>> = {}): SubstanceThing => ({ kind: 'substance', key: 'what', label: chemText(formula, more.charge), formula, mass, ...more });

const oneAtom = (s: SubstanceThing) => /^[A-Z][a-z]?$/.test(s.formula);
const inMoles = (fill: (s: SubstanceThing & { mol: number }) => Inputs | null): Fill<SubstanceThing> => (s) => (s.mol && s.mol > 0 ? fill(s as SubstanceThing & { mol: number }) : null);
const grams = (s: SubstanceThing & { mol: number }) => say(s.mol * s.mass);
const charge = (c = 0) => (c ? `${Math.abs(c)}${c > 0 ? '+' : '-'}` : '');
/** The formulas on each side of a reaction as it's typed. */
const typedSides = (eq = ''): string[][] =>
  eq.replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).split(/<?[-=–—]*>|→|⇌|=/).map((side) => side.split(/\s\+\s|\+(?=\s*\d*\s*[A-Z(])/).map((x) => x.trim().replace(/^[\d./]+\s*/, '').replace(/\s*\((s|l|g|aq)\)$/, '')));

/** Tools that take a formula with an amount, or an element. `have` is what's in the boxes already. */
const SUBSTANCES: Partial<Record<WindowType, Record<string, (s: SubstanceThing, have: Inputs) => Inputs | null>>> = {
  moles: { map: inMoles((s) => ({ f: s.formula, amt: say(s.mol), c_from: 'mol', c_to: 'g' })) },
  solutions: { molarity: inMoles((s) => ({ f: s.formula, n: say(s.mol), nU: 'mol' })), colligative: inMoles((s) => ({ f: s.formula, g: grams(s) })) },
  gases: { ideal: inMoles((s) => (s.gas ? { f: s.formula, n: say(s.mol), nU: 'mol' } : null)) },
  composition: { percent: inMoles((s) => ({ f: s.formula, g: grams(s) })) },
  thermochem: { cup: inMoles((s) => ({ f: s.formula, g: grams(s) })) },
  electrochem: { faraday: inMoles((s) => (oneAtom(s) ? { f: s.formula, m: grams(s) } : null)) },
  // An amount means something here once the reaction has that formula in it.
  stoich: {
    amounts: (s, have) => {
      const [left, right = []] = typedSides(have.eq);
      if (!s.mol || ![...left, ...right].includes(s.formula)) return null;
      // It asks for the first product until it's told otherwise, so knowing that one means looking for something else.
      const same = (have.c_b && [...left, ...right].includes(have.c_b) ? have.c_b : right[0]) === s.formula;
      return { c_a: s.formula, amt: say(s.mol), amtU: 'mol', ...(same ? { c_b: left[0] } : {}) };
    },
    limiting: (s, have): Inputs | null => {
      const at = s.mol ? typedSides(have.eq)[0].indexOf(s.formula) : -1;
      return at < 0 ? null : at ? { c_b2: s.formula, vb: say(s.mol!), vbU: 'mol' } : { c_a: s.formula, va: say(s.mol!), vaU: 'mol' };
    },
  },
  electronConfig: { '': (s) => (oneAtom(s) ? { el: s.formula, charge: charge(s.charge) } : null) },
  // These aren't solvers: their windows read this their own way (science/share.ts).
  periodicTable: { '': (s) => ({ f: s.formula }) },
  atomModel: { '': (s) => (oneAtom(s) ? { f: s.formula, charge: String(s.charge ?? 0) } : null) },
  bonding: { '': (s) => (oneAtom(s) || s.charge ? null : { f: s.formula }) },
};
const REACTIONS: Partial<Record<WindowType, Record<string, Fill<ReactionThing>>>> = {
  electrochem: { cell: (r) => (r.halves ? { c_a: r.halves[0], c_b: r.halves[1] } : null) },
};
/** Boxes that decide what else fits: a reaction decides whose moles make sense. */
export const FIRST_BOX: Partial<Record<WindowType, string>> = { stoich: 'eq' };

export interface SetFill {
  key: string;
  /** What it is: "Triangle", "Launch velocity", "All 4". */
  say: string;
  /** The tab it's for, when the tool has tabs. */
  mode: string;
  inputs: Inputs;
}

/** Whether a tool can work with a set: it solves, or what's missing is some other box. */
export const setWorks = (solve: (i: Inputs) => { ok: boolean; field?: string }, base: Inputs, set: SetFill): boolean => {
  try {
    const r = solve({ ...base, ...set.inputs });
    return r.ok || !r.field || !set.inputs[r.field];
  } catch {
    return false;
  }
};

/** Every set these things could fill in this tool, on any of its tabs, with what's in its boxes now. */
export function setsFor(type: WindowType, things: Thing[], have: Inputs = {}): SetFill[] {
  const out: SetFill[] = [];
  const add = (mode: string, key: string, name: string, inputs: Inputs | null) => {
    if (inputs && !out.some((o) => o.mode === mode && JSON.stringify(o.inputs) === JSON.stringify(inputs))) out.push({ key: `${mode}:${key}`, say: name, mode, inputs });
  };
  const tris = TRIANGLES[type] ? trianglesIn(things) : [];
  for (const [mode, fill] of Object.entries(TRIANGLES[type] ?? {})) tris.forEach(({ t, key, label }, i) => add(mode, key, i ? label : 'Triangle', fill(t)));
  // The distance between two points is the hypotenuse of how far across and how far up.
  if (type === 'pythag')
    for (const g of things)
      if (g.kind === 'shape' && g.shape === 'segment' && g.at.length === 2) {
        const [a, b] = [0, 1].map((k) => Math.abs(g.at[1][k] - g.at[0][k]));
        if (a && b) add('one', g.key, 'Across and up', { a: say(a), b: say(b), c: '' });
      }
  add('two', 'both', 'Both groups', groups(type, things));
  for (const g of things) {
    // A table with several columns of results is several tables.
    if (g.kind === 'list')
      for (const [mode, fill] of Object.entries(DATA[type] ?? {})) {
        const parts = g.as || g.cols.length < 3 ? [g] : g.cols.slice(1).map((c) => ({ ...g, cols: [g.cols[0], c] }));
        parts.forEach((l, i) => add(mode, `${g.key}${i || ''}`, l.as === 'ratio' ? `${l.cols[0].values.map((v) => round(v, 3)).join(' : ')} ratio` : l.as ? l.label : l.cols.map((c) => c.name).join(' and '), fill(l)));
      }
    if (g.kind === 'stats') for (const [mode, fill] of Object.entries(STATS[type] ?? {})) add(mode, g.key, mode === 'size' ? 'SD' : fill === inTest || !g.n ? g.label : 'Mean and SD', fill(g));
    if (g.kind === 'substance') for (const [mode, fill] of Object.entries(SUBSTANCES[type] ?? {})) add(mode, g.key, g.mol ? `${round(g.mol, 4)} mol of ${chemText(g.formula)}` : chemText(g.formula, g.charge), fill(g, have));
    if (g.kind === 'reaction') for (const [mode, fill] of Object.entries(REACTIONS[type] ?? {})) add(mode, g.key, 'Both halves', fill(g));
    if (g.kind === 'share') for (const [mode, fill] of Object.entries(SHARES[type] ?? {})) add(mode, g.key, g.label, fill(g));
  }
  if (!VECTORS[type] && !LISTS[type]) return out;
  // Points can be vectors too, but only where a box asks for one: here it would be a guess.
  const vecs = things.filter((t) => t.kind !== 'points').flatMap(vectorsOf).filter((v) => size(v) > 0);
  const adds = vecs.filter((v) => v.adds);
  const several = adds.length > 1 ? adds : things.some((t) => t.kind === 'vector') ? [] : vecs;
  for (const [mode, fill] of Object.entries(LISTS[type] ?? {})) if (several.length > 1) add(mode, 'all', several.length === 2 ? `${several[0].name} and ${several[1].name}` : `All ${several.length} vectors`, fill(several));
  for (const [mode, fill] of Object.entries(VECTORS[type] ?? {})) for (const v of vecs) add(mode, v.label, v.name ?? v.label, fill(v));
  return out;
}
