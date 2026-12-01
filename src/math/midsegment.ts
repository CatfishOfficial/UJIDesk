import { Rational } from './rational';
import { fmtR, fmtTerms, type Markup } from './markup';
import { checkNumber } from './surd';
import { addPoly, coef, degree, evalPolyExact, fmtPoly, parsePoly, scalePoly, subPoly, type Poly } from './poly';
import type { Step } from './steps';
import type { CheckResult, LessonDecision } from './lessons';
import { calcNum } from './calcExpr';
import { numberFeedback } from './geometry';

/**
 * Triangle midsegments. Join the midpoints of two sides of a triangle and that
 * segment is parallel to the third side and half as long. Every point keeps
 * the letter the problem gives it, because naming is the hard part: the tool
 * turns "∠RWU" into "the corner that matches ∠T".
 *
 * Indexing follows "side a is across from A": vertex i, its angle i, the side
 * across from it (side i), that side's midpoint (mid i) and the midsegment
 * parallel to it (seg i, joining the other two midpoints) all share index i.
 * The inner (medial) triangle's angle at mid i then equals angle i.
 */

export type MidMode = 'angles' | 'lengths';
export const MID_MODES: readonly MidMode[] = ['angles', 'lengths'];

export const MID_EMPTY: Record<string, string> = {
  mode: 'angles',
  tri: '',
  mid1: '',
  mid2: '',
  mid3: '',
  ang1: '',
  ang2: '',
  ang3: '',
  side1: '',
  side2: '',
  side3: '',
  seg1: '',
  seg2: '',
  seg3: '',
  find: '',
};

type Inputs = Record<string, string>;
type Tri<T> = [T, T, T];

export interface MidNames {
  /** Corner letters, in the order the triangle is named (R, S, T). */
  v: Tri<string>;
  /** Midpoint letters: mid i sits on the side across from corner i. */
  m: Tri<string>;
  /** Midpoints nobody lettered, which got a spare letter. */
  auto: Tri<boolean>;
}

const ONE80 = Rational.of(180);
const TWO = Rational.of(2);
const HALF = Rational.of(1, 2);
const J = (i: number) => (i + 1) % 3;
const K = (i: number) => (i + 2) % 3;
/** The two corners on side i, in naming order. */
const ends = (i: number): [number, number] => (i === 0 ? [1, 2] : i === 1 ? [0, 2] : [0, 1]);

export const sideName = (n: MidNames, i: number) => ends(i).map((x) => n.v[x]).join('');
export const segName = (n: MidNames, i: number) => ends(i).map((x) => n.m[x]).sort().join('');
export const triName = (n: MidNames) => n.v.join('');
/** The inner triangle, its letters in alphabetical order (UVW). */
export const innerName = (n: MidNames) => [...n.m].sort().join('');

/** A number for display: whole, a short decimal, or a fraction. */
export function numText(r: Rational): string {
  if (r.isInteger()) return r.toString().replace('-', '−');
  const d = r.toDecimalString(4);
  return d && !d.startsWith('≈') ? d.replace('-', '−') : r.toString().replace('-', '−');
}
const numM = (r: Rational): Markup => {
  if (r.isInteger()) return r.toString();
  const d = r.toDecimalString(4);
  return d && !d.startsWith('≈') ? d : fmtR(r);
};
const deg = (r: Rational): Markup => `${numM(r)}°`;
const degP = (r: Rational) => `${numText(r)}°`;

const SPARE = 'DEFUVWLMNPQXYZGHJK';
const letters = (s: string | undefined) =>
  (s ?? '')
    .replace(/triangle|△|Δ/gi, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();

export function readNames(inputs: Inputs): { ok: true; names: MidNames } | { ok: false; message: string; field: string } {
  const typed = letters(inputs.tri);
  const tri = typed || 'ABC';
  if (tri.length !== 3 || new Set(tri).size !== 3) return { ok: false, message: 'Name the triangle with three different letters, like RST.', field: 'tri' };
  const used = new Set(tri);
  const m: string[] = [];
  for (let i = 0; i < 3; i++) {
    const s = letters(inputs[`mid${i + 1}`]);
    const field = `mid${i + 1}`;
    if (s.length > 1) return { ok: false, message: 'A midpoint is one letter, like W.', field };
    if (s && used.has(s)) return { ok: false, message: `${s} is already used${tri.includes(s) ? ' for a corner' : ''}. Each point needs its own letter.`, field };
    if (s) used.add(s);
    m.push(s);
  }
  const auto = m.map((s) => !s) as Tri<boolean>;
  for (let i = 0; i < 3; i++) {
    if (m[i]) continue;
    m[i] = [...SPARE].find((c) => !used.has(c))!;
    used.add(m[i]);
  }
  return { ok: true, names: { v: [tri[0], tri[1], tri[2]], m: m as Tri<string>, auto } };
}

type Pt = { kind: 'v' | 'm'; i: number };
function pointOf(n: MidNames, c: string): Pt | null {
  const v = n.v.indexOf(c);
  if (v >= 0) return { kind: 'v', i: v };
  const m = n.m.indexOf(c);
  return m >= 0 ? { kind: 'm', i: m } : null;
}

/** "Which side is W on?": a letter that isn't in the figure, said helpfully. */
function unknownPoint(n: MidNames, c: string): { message: string; field: string } {
  const blank = n.auto.findIndex(Boolean);
  if (blank >= 0) return { message: `Where is ${c}? Type each midpoint's letter in the box for its side.`, field: `mid${blank + 1}` };
  return { message: `There's no point ${c} here. The points are ${[...n.v, ...n.m].join(', ')}.`, field: 'find' };
}

// ─── Angles ─────────────────────────────────────────────────────────

/**
 * Every angle you can name in the figure is one of these. At mid i the four
 * rays, in order around it, point to vertex j, mid k, mid j and vertex k; the
 * gaps between them are ∠k, ∠i and ∠j.
 */
export type AngleWhat =
  | { kind: 'vertex'; at: number }
  /** At mid `at`, between the side toward vertex `end` and the midsegment to mid `other`: equals ∠other (the midsegment is parallel to side `end`). */
  | { kind: 'corr'; at: number; end: number; other: number }
  /** The inner triangle's angle at mid `at`: equals ∠at. */
  | { kind: 'medial'; at: number }
  /** At mid `at`, between the side toward vertex `end` and the midsegment to mid `end`: 180° − ∠end. */
  | { kind: 'supp'; at: number; end: number }
  | { kind: 'straight'; at: number };

/** The two corners other than `x` and `y`'s partner: the remaining one of {j, k}. */
const otherOf = (at: number, e: number) => (e === J(at) ? K(at) : J(at));

export function readAngleName(raw: string | undefined): string {
  return (raw ?? '')
    .replace(/m\s*(?=∠)/g, '')
    .replace(/\b(find|the|measure|of|angle|what|is)\b/gi, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
}

export function classifyAngle(n: MidNames, name: string): AngleWhat | { error: string; field?: string } {
  if (name.length !== 1 && name.length !== 3) return { error: 'Name the angle by its corner (W) or by three points (RWU).', field: 'find' };
  const pts = [...name].map((c) => pointOf(n, c));
  const missing = [...name].findIndex((_, idx) => !pts[idx]);
  if (missing >= 0) {
    const u = unknownPoint(n, name[missing]);
    return { error: u.message, field: u.field };
  }
  if (name.length === 1) {
    const p = pts[0]!;
    return p.kind === 'v' ? { kind: 'vertex', at: p.i } : { kind: 'medial', at: p.i };
  }
  if (new Set(name).size !== 3) return { error: 'An angle needs three different points, like RWU.', field: 'find' };
  const [X, Y, Z] = pts as Pt[];
  const i = Y.i;
  const j = J(i);
  const k = K(i);
  if (Y.kind === 'v') {
    // From corner i, one side runs to vertex j (through mid k), the other to vertex k (through mid j).
    const ray = (p: Pt) => (p.kind === 'v' ? (p.i === j ? 0 : 1) : p.i === k ? 0 : p.i === j ? 1 : -1);
    const a = ray(X);
    const b = ray(Z);
    if (a < 0 || b < 0) return { error: `${name[1]} and ${a < 0 ? name[0] : name[2]} aren't joined in this figure, so there's no ∠${name}.`, field: 'find' };
    if (a === b) return { error: `${name[0]} and ${name[2]} are on the same side from ${name[1]}, so that angle is 0°. Check the letters.`, field: 'find' };
    return { kind: 'vertex', at: i };
  }
  const ray = (p: Pt) => (p.kind === 'v' ? (p.i === j ? 0 : p.i === k ? 3 : -1) : p.i === k ? 1 : 2);
  let a = ray(X);
  let b = ray(Z);
  if (a < 0 || b < 0) return { error: `${name[1]} isn't joined to ${n.v[i]} here: that segment would be a median, not a midsegment.`, field: 'find' };
  if (a > b) [a, b] = [b, a];
  if (a === 0 && b === 1) return { kind: 'corr', at: i, end: j, other: k };
  if (a === 2 && b === 3) return { kind: 'corr', at: i, end: k, other: j };
  if (a === 1 && b === 2) return { kind: 'medial', at: i };
  if (a === 0 && b === 2) return { kind: 'supp', at: i, end: j };
  if (a === 1 && b === 3) return { kind: 'supp', at: i, end: k };
  return { kind: 'straight', at: i };
}

/** A three-letter name for an angle of each kind (for practice problems and lessons). */
export function angleNameFor(n: MidNames, w: AngleWhat): string {
  const { v, m } = n;
  switch (w.kind) {
    case 'vertex':
      return `${m[K(w.at)]}${v[w.at]}${m[J(w.at)]}`;
    case 'corr':
      return `${v[w.end]}${m[w.at]}${m[w.other]}`;
    case 'medial':
      return `${m[K(w.at)]}${m[w.at]}${m[J(w.at)]}`;
    case 'supp':
      return `${v[w.end]}${m[w.at]}${m[w.end]}`;
    case 'straight':
      return `${v[J(w.at)]}${m[w.at]}${v[K(w.at)]}`;
  }
}

/** Which of the triangle's angles a case needs. */
function needs(w: AngleWhat): number[] {
  switch (w.kind) {
    case 'vertex':
      return [w.at];
    case 'corr':
      return [w.other];
    case 'supp':
      return [w.end];
    case 'medial':
      return [J(w.at), K(w.at)];
    case 'straight':
      return [];
  }
}

/** One corresponding-angle link: at mid `at`, toward vertex `end`, along the midsegment to mid `other`. */
interface Corr {
  at: number;
  end: number;
  other: number;
}
const corrAngle = (n: MidNames, c: Corr, flip = false) => (flip ? `${n.m[c.other]}${n.m[c.at]}${n.v[c.end]}` : `${n.v[c.end]}${n.m[c.at]}${n.m[c.other]}`);
const corrBig = (n: MidNames, c: Corr, flip = false) => (flip ? `${n.v[c.at]}${n.v[c.other]}${n.v[c.end]}` : `${n.v[c.end]}${n.v[c.other]}${n.v[c.at]}`);
const corrSeg = (n: MidNames, c: Corr) => `${n.m[c.at]}${n.m[c.other]}`;

export interface MidAngleResult {
  kind: 'angle';
  names: MidNames;
  angles: Tri<Rational>;
  given: Tri<boolean>;
  /** The corner found from the 180° sum, when the problem needed it. */
  filled: number | null;
  /** The angle as asked: three letters (RWU), or a corner's one letter. */
  asked: string;
  /** The angle asked for; null when the question is just x. */
  what: AngleWhat | null;
  /** Set when the corners were typed with x: the unknown, its value, and each corner's expression. */
  variable: string | null;
  x: Rational | null;
  exprs: (Poly | null)[];
  value: Rational;
  steps: Step[];
  answer: Markup;
  answerPlain: string;
}

export interface MidLengthResult {
  kind: 'length';
  names: MidNames;
  variable: string | null;
  x: Rational | null;
  /** The pair (side and its midsegment) x was solved from. */
  from: number | null;
  sides: Tri<Rational | null>;
  segs: Tri<Rational | null>;
  /** What was typed, for the lesson and the figure. */
  sideExpr: Tri<Poly | null>;
  segExpr: Tri<Poly | null>;
  perimeter: Rational | null;
  want: Want;
  wantName: string;
  value: Rational;
  steps: Step[];
  answer: Markup;
  answerPlain: string;
}

export type MidResult = MidAngleResult | MidLengthResult | { kind: 'error'; message: string; field?: string };

export function solveMidsegment(inputs: Inputs): MidResult {
  const names = readNames(inputs);
  if (!names.ok) return { kind: 'error', message: names.message, field: names.field };
  return inputs.mode === 'lengths' ? solveLengths(inputs, names.names) : solveAngles(inputs, names.names);
}

/** The corner angles as typed: numbers, or expressions in x that the 180° sum solves. */
export interface AngleReading {
  /** Each corner's value in degrees, null when not given. With x, all three. */
  got: (Rational | null)[];
  /** What was typed, when it uses x. */
  exprs: (Poly | null)[];
  variable: string | null;
  x: Rational | null;
}

export function readAngles(inputs: Inputs, v: readonly string[]): ({ ok: true } & AngleReading) | { ok: false; message: string; field: string } {
  const exprs: (Poly | null)[] = [];
  let variable: string | null = null;
  for (let i = 0; i < 3; i++) {
    const field = `ang${i + 1}`;
    const r = readLen((inputs[field] ?? '').replace(/°|deg(rees)?/gi, ''), `∠${v[i]}`, field);
    if (!r.ok) return { ok: false, message: `∠${v[i]} should be degrees, like 41, or an expression like 2x + 5.`, field };
    if (r.variable) {
      if (variable && variable !== r.variable) return { ok: false, message: `Use one letter for the unknown (${variable} or ${r.variable}, not both).`, field };
      variable = r.variable;
    }
    exprs.push(r.len?.expr ?? null);
  }
  let x: Rational | null = null;
  if (variable) {
    const blank = exprs.findIndex((e) => !e);
    if (blank >= 0) return { ok: false, message: `To find ${variable}, give all three angles: they add up to 180°.`, field: `ang${blank + 1}` };
    const sum = (exprs as Poly[]).reduce((s, e) => addPoly(s, e), [Rational.ZERO] as Poly);
    const eq = subPoly(sum, [ONE80]);
    if (degree(eq) !== 1) return { ok: false, message: `The ${variable}'s cancel out, so these can't add up to 180° for any ${variable}. Check the expressions.`, field: 'ang3' };
    x = coef(eq, 0).neg().div(coef(eq, 1));
  }
  const got = exprs.map((e) => (e ? (degree(e) === 1 ? evalPolyExact(e, x!) : coef(e, 0)) : null));
  for (let i = 0; i < 3; i++) {
    const a = got[i];
    if (a && (a.sign() <= 0 || a.sub(ONE80).sign() >= 0))
      return { ok: false, message: x ? `With ${variable} = ${numText(x)}, ∠${v[i]} comes out to ${degP(a)}, but an angle of a triangle is between 0° and 180°.` : `∠${v[i]} has to be between 0° and 180°.`, field: `ang${i + 1}` };
  }
  return { ok: true, got, exprs: exprs.map((e) => (e && degree(e) === 1 ? e : null)), variable, x };
}

function solveAngles(inputs: Inputs, n: MidNames): MidResult {
  const { v } = n;
  const read = readAngles(inputs, v);
  if (!read.ok) return { kind: 'error', message: read.message, field: read.field };
  const { got, x, variable } = read;
  // "Find x": just the unknown, from the 180° sum.
  const findRaw = (inputs.find ?? '').trim();
  const wantX = /^[a-z]$/.test(findRaw) || (!!variable && /^(find\s+)?(the\s+value\s+of\s+)?[a-z]$/i.test(findRaw) && findRaw.slice(-1) === variable);
  if (wantX && !x) return { kind: 'error', message: "There's no x in these angles. Type an angle to find instead, like RWU.", field: 'find' };
  const asked = wantX ? '' : readAngleName(inputs.find);
  if (!asked && !wantX) return { kind: 'error', message: 'Which angle should it find? Type it like RWU.', field: 'find' };
  const classified = wantX ? null : classifyAngle(n, asked);
  if (classified && 'error' in classified) return { kind: 'error', message: classified.error, field: classified.field };
  const what = classified as AngleWhat | null;

  const given = got.map(Boolean) as Tri<boolean>;
  const count = given.filter(Boolean).length;
  const known = got.filter(Boolean) as Rational[];
  const total = known.reduce((s, a) => s.add(a), Rational.ZERO);
  if (count === 3 && !total.equals(ONE80)) return { kind: 'error', message: `A triangle's angles add up to 180°, but these make ${degP(total)}.`, field: 'ang3' };
  if (count === 2 && total.sub(ONE80).sign() >= 0) return { kind: 'error', message: `Those two angles already make ${degP(total)}, and all three have to add up to 180°.`, field: `ang${given.indexOf(false) + 1}` };

  // Complete the triangle when two corners are known (one step, only if it's needed).
  const angles = got.map((a) => a ?? (count === 2 ? ONE80.sub(total) : null)) as (Rational | null)[];
  const missingNeed = what ? needs(what).find((i) => !given[i]) : undefined;
  if (missingNeed !== undefined && count < 2) {
    const want = what?.kind === 'medial' ? 'two of the triangle’s angles' : `∠${v[missingNeed]} (or the other two angles)`;
    return { kind: 'error', message: `This one needs ${want}.`, field: `ang${missingNeed + 1}` };
  }
  const filled = missingNeed !== undefined ? missingNeed : null;
  const A = angles.map((a) => a ?? Rational.ZERO) as Tri<Rational>;

  const steps: Step[] = [];
  if (x && variable) {
    // The corners in x add up to 180°: that equation gives x, and x gives the corners.
    const exprs = read.exprs;
    const terms = [0, 1, 2].map((i) => (exprs[i] ? `(${fmtPoly(exprs[i]!, variable)})` : numM(A[i])));
    const sum = [0, 1, 2].reduce((s, i) => addPoly(s, exprs[i] ?? [A[i]]), [Rational.ZERO] as Poly);
    steps.push({
      id: 'xsum',
      title: `The angles of △${triName(n)} add up to 180°, so add the expressions and solve`,
      eq: `${terms.join(' + ')} = 180  →  ${fmtPoly(sum, variable)} = 180  →  ${variable} = ${numM(x)}`,
      lesson: 'x',
    });
    const subs = [0, 1, 2]
      .filter((i) => exprs[i])
      .map((i) => `∠${v[i]} = ${fmtTerms([{ coef: coef(exprs[i]!, 1), v: `(${numM(x)})` }, { coef: coef(exprs[i]!, 0) }])} = ${deg(A[i])}`);
    steps.push({ id: 'xsub', title: `Put ${variable} = ${numText(x)} back in for each angle`, eq: subs.join(',  '), lesson: what ? 'xsub' : 'x' });
  }
  if (filled !== null) {
    const [p, q] = [0, 1, 2].filter((x) => x !== filled);
    steps.push({ id: 'sum', title: `The angles of △${triName(n)} add up to 180°`, eq: `∠${v[filled]} = 180° - ${deg(A[p])} - ${deg(A[q])} = ${deg(A[filled])}`, lesson: 'sum' });
  }
  const shown = !what || asked.length === 3 ? asked : what.kind === 'medial' ? angleNameFor(n, what) : asked;
  const corrSteps = (c: Corr, sfx = '') => {
    steps.push({
      id: `parallel${sfx}`,
      title: `${n.m[c.at]} and ${n.m[c.other]} are midpoints of ${sideName(n, c.at)} and ${sideName(n, c.other)}, so ${corrSeg(n, c)} is a midsegment, parallel to the third side`,
      eq: `${corrSeg(n, c)} ∥ ${sideName(n, c.end)}`,
      lesson: `parallel${sfx}`,
    });
    steps.push({
      id: `match${sfx}`,
      title: `Side ${sideName(n, c.at)} crosses both parallels, so these are corresponding angles, and they're equal`,
      eq: `∠${corrAngle(n, c)} = ∠${corrBig(n, c)} = ${deg(A[c.other])}`,
      lesson: `match${sfx}`,
    });
  };

  let value: Rational = x ?? Rational.ZERO;
  switch (what?.kind) {
    case undefined:
      break;
    case 'vertex': {
      value = A[what.at];
      if (asked.length === 3) {
        const [x, z] = [asked[0], asked[2]];
        steps.push({ id: 'same', title: `${x} and ${z} lie on the sides from ${v[what.at]}, so ∠${asked} is the triangle's own corner`, eq: `∠${asked} = ∠${v[what.at]}`, lesson: 'same' });
      }
      steps.push({ id: 'value', title: given[what.at] ? 'It’s given' : 'Which we just found', eq: `∠${shown} = ${deg(value)}`, lesson: 'value' });
      break;
    }
    case 'corr': {
      value = A[what.other];
      const flip = pointOf(n, asked[0])?.kind === 'm';
      const c = { at: what.at, end: what.end, other: what.other };
      steps.push({
        id: 'parallel',
        title: `${n.m[c.at]} and ${n.m[c.other]} are midpoints of ${sideName(n, c.at)} and ${sideName(n, c.other)}, so ${corrSeg(n, c)} is a midsegment, parallel to the third side`,
        eq: `${corrSeg(n, c)} ∥ ${sideName(n, c.end)}`,
        lesson: 'parallel',
      });
      steps.push({
        id: 'match',
        title: `Side ${sideName(n, c.at)} crosses both parallels, so ∠${asked} and ∠${corrBig(n, c, flip)} are corresponding angles`,
        eq: `∠${asked} = ∠${corrBig(n, c, flip)} = ∠${v[c.other]}`,
        lesson: 'match',
      });
      steps.push({ id: 'value', title: 'Corresponding angles are equal', eq: `∠${asked} = ${deg(value)}`, lesson: 'value' });
      break;
    }
    case 'supp': {
      value = ONE80.sub(A[what.end]);
      const c = { at: what.at, end: otherOf(what.at, what.end), other: what.end };
      corrSteps(c);
      steps.push({
        id: 'value',
        title: `∠${asked} and ∠${corrAngle(n, c)} sit side by side on the straight line ${sideName(n, what.at)}, so they add up to 180°`,
        eq: `∠${asked} = 180° - ${deg(A[what.end])} = ${deg(value)}`,
        lesson: 'value',
      });
      break;
    }
    case 'medial': {
      const i = what.at;
      value = ONE80.sub(A[J(i)]).sub(A[K(i)]);
      corrSteps({ at: i, end: J(i), other: K(i) }, '1');
      corrSteps({ at: i, end: K(i), other: J(i) }, '2');
      steps.push({
        id: 'value',
        title: `The three angles at ${n.m[i]} fill the straight line ${sideName(n, i)}, so they add up to 180°`,
        eq: `∠${shown} = 180° - ${deg(A[K(i)])} - ${deg(A[J(i)])} = ${deg(value)}`,
        note: `It matches ∠${v[i]}, the corner across from ${n.m[i]}: the inner triangle has the same angles as △${triName(n)}.`,
        lesson: 'value',
      });
      break;
    }
    case 'straight': {
      value = ONE80;
      steps.push({ id: 'value', title: `${asked[0]}, ${asked[1]} and ${asked[2]} all lie on side ${sideName(n, what.at)}, a straight line`, eq: `∠${asked} = 180°`, lesson: 'value' });
      break;
    }
  }
  return {
    kind: 'angle',
    names: n,
    angles: A,
    given,
    filled,
    asked,
    what,
    variable,
    x,
    exprs: read.exprs,
    value,
    steps,
    answer: what ? `∠${shown} = ${deg(value)}` : `${variable} = ${numM(value)}`,
    answerPlain: what ? `∠${shown} = ${degP(value)}` : `${variable} = ${numText(value)}`,
  };
}

// ─── Lengths ────────────────────────────────────────────────────────

export type Want =
  | { kind: 'x' }
  | { kind: 'side'; i: number }
  | { kind: 'seg'; i: number }
  /** Half a side: from a corner to the midpoint on it (RU). */
  | { kind: 'half'; i: number; corner: number }
  | { kind: 'perimeter'; which: 'big' | 'inner' | 'corner'; name: string };

interface Len {
  expr: Poly;
  hasVar: boolean;
}

function readLen(raw: string | undefined, label: string, field: string): { ok: true; len: Len | null; variable?: string } | { ok: false; message: string; field: string } {
  const t = (raw ?? '').trim();
  if (!t) return { ok: true, len: null };
  const p = parsePoly(t);
  if (!p.ok || p.value.isEquation) return { ok: false, message: `${label} should be a length like 18, or an expression like 2x + 3.`, field };
  const d = degree(p.value.poly);
  if (d > 1) return { ok: false, message: `${label} can only use x to the first power, like 2x + 3.`, field };
  return { ok: true, len: { expr: p.value.poly, hasVar: d === 1 }, variable: d === 1 ? p.value.variable : undefined };
}

export function readWant(n: MidNames, raw: string | undefined): Want | { error: string } | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  const perimeter = /perimeter/i.test(s);
  const t = s.replace(/\b(perimeter|length|find|the|of|triangle|segment|value|what|is)\b/gi, '').replace(/[△Δ]/g, '');
  const ls = t.replace(/[^A-Za-z]/g, '');
  if (ls.length === 1) return /[a-z]/.test(ls) ? { kind: 'x' } : { error: `${ls} is a point. Ask for a segment (like WU), x, or a triangle's perimeter (like UVW).` };
  if (!ls && perimeter) return { kind: 'perimeter', which: 'inner', name: innerName(n) };
  const L = ls.toUpperCase();
  const pts = [...L].map((c) => pointOf(n, c));
  const bad = [...L].findIndex((_, i) => !pts[i]);
  if (bad >= 0) return { error: unknownPoint(n, L[bad]).message };
  if (L.length === 2) {
    const [a, b] = pts as Pt[];
    if (a.i === b.i && a.kind === b.kind) return { error: 'A segment needs two different points.' };
    if (a.kind === 'v' && b.kind === 'v') return { kind: 'side', i: 3 - a.i - b.i };
    if (a.kind === 'm' && b.kind === 'm') return { kind: 'seg', i: 3 - a.i - b.i };
    const [corner, mid] = a.kind === 'v' ? [a, b] : [b, a];
    if (corner.i === mid.i) return { error: `${L} isn't drawn in this figure: that would be a median.` };
    return { kind: 'half', i: mid.i, corner: corner.i };
  }
  if (L.length === 3) {
    const vs = pts.filter((p) => p!.kind === 'v') as Pt[];
    if (vs.length === 3) return { kind: 'perimeter', which: 'big', name: L };
    if (vs.length === 0) return { kind: 'perimeter', which: 'inner', name: L };
    if (vs.length === 1 && pts.every((p) => p!.kind === 'v' || p!.i !== vs[0].i)) return { kind: 'perimeter', which: 'corner', name: L };
    return { error: `△${L} isn't one of the triangles in this figure.` };
  }
  return { error: 'Say what to find: x, a segment like WU, or a triangle like UVW for its perimeter.' };
}

export const wantLabel = (n: MidNames, w: Want, variable = 'x'): string => {
  switch (w.kind) {
    case 'x':
      return variable;
    case 'side':
      return sideName(n, w.i);
    case 'seg':
      return segName(n, w.i);
    case 'half':
      return `${n.v[w.corner]}${n.m[w.i]}`;
    case 'perimeter':
      return `perimeter of △${w.name}`;
  }
};

function solveLengths(inputs: Inputs, n: MidNames): MidResult {
  const side: (Len | null)[] = [];
  const seg: (Len | null)[] = [];
  let variable: string | null = null;
  for (let i = 0; i < 3; i++) {
    for (const [list, key, label] of [
      [side, `side${i + 1}`, sideName(n, i)],
      [seg, `seg${i + 1}`, segName(n, i)],
    ] as const) {
      const r = readLen(inputs[key], label, key);
      if (!r.ok) return { kind: 'error', message: r.message, field: r.field };
      if (r.variable) {
        if (variable && variable !== r.variable) return { kind: 'error', message: `Use one letter for the unknown (${variable} or ${r.variable}, not both).`, field: key };
        variable = r.variable;
      }
      (list as (Len | null)[]).push(r.len);
    }
  }

  // x comes from a pair with both lengths: the side is twice its midsegment.
  let x: Rational | null = null;
  let from: number | null = null;
  for (let i = 0; i < 3; i++) {
    const s = side[i];
    const m = seg[i];
    if (!s || !m) continue;
    const eq = subPoly(s.expr, scalePoly(m.expr, TWO));
    const d = degree(eq);
    if (d === 1) {
      const xi = coef(eq, 0).neg().div(coef(eq, 1));
      if (x && !x.equals(xi)) return { kind: 'error', message: `${sideName(n, from!)} and ${sideName(n, i)} give different values of ${variable}. Check the expressions.`, field: `seg${i + 1}` };
      if (!x) {
        x = xi;
        from = i;
      }
    } else if (d === 0) {
      if (!s.hasVar && !m.hasVar)
        return { kind: 'error', message: `${sideName(n, i)} = ${numText(coef(s.expr, 0))} but ${segName(n, i)} = ${numText(coef(m.expr, 0))}: a midsegment is exactly half the side it's parallel to.`, field: `seg${i + 1}` };
      return { kind: 'error', message: `No value of ${variable} makes ${sideName(n, i)} twice ${segName(n, i)}. Check the expressions.`, field: `seg${i + 1}` };
    }
  }
  if (variable && !x) {
    const lone = [0, 1, 2].find((i) => side[i]?.hasVar || seg[i]?.hasVar)!;
    return {
      kind: 'error',
      message: `To find ${variable}, give ${segName(n, lone)} and ${sideName(n, lone)} together: the midsegment and the side it's parallel to.`,
      field: side[lone] ? `seg${lone + 1}` : `side${lone + 1}`,
    };
  }

  const val = (l: Len) => (l.hasVar ? evalPolyExact(l.expr, x!) : coef(l.expr, 0));
  for (let i = 0; i < 3; i++) {
    for (const [l, name, key] of [
      [side[i], sideName(n, i), `side${i + 1}`],
      [seg[i], segName(n, i), `seg${i + 1}`],
    ] as const) {
      if (l && val(l).sign() <= 0)
        return { kind: 'error', message: l.hasVar ? `With ${variable} = ${numText(x!)}, ${name} comes out to ${numText(val(l))}, and lengths have to be positive.` : 'Lengths have to be positive.', field: key };
    }
  }
  const sides = [0, 1, 2].map((i) => (side[i] ? val(side[i]!) : seg[i] ? val(seg[i]!).mul(TWO) : null)) as Tri<Rational | null>;
  const segs = sides.map((s) => (s ? s.mul(HALF) : null)) as Tri<Rational | null>;
  const perimeter = sides.every(Boolean) ? (sides as Rational[]).reduce((a, b) => a.add(b), Rational.ZERO) : null;

  let want = readWant(n, inputs.find);
  if (want && 'error' in want) return { kind: 'error', message: want.error, field: 'find' };
  if (!want) {
    const one = [0, 1, 2].find((i) => !!side[i] !== !!seg[i]);
    if (variable) want = { kind: 'x' };
    else if (one !== undefined) want = side[one] ? { kind: 'seg', i: one } : { kind: 'side', i: one };
    else if (perimeter) want = { kind: 'perimeter', which: 'inner', name: innerName(n) };
    else return { kind: 'error', message: 'Give a side or a midsegment, and say what to find.', field: 'find' };
  }
  if (want.kind === 'x' && !variable) return { kind: 'error', message: "There's no x in these lengths. Ask for a segment instead, like WU.", field: 'find' };

  const w = want;
  const need = w.kind === 'side' || w.kind === 'seg' || w.kind === 'half' ? [w.i] : w.kind === 'perimeter' ? [0, 1, 2] : [];
  const lacking = need.find((i) => !sides[i]);
  if (lacking !== undefined) {
    const what = w.kind === 'perimeter' ? `the perimeter, give all three sides (or their midsegments). ${sideName(n, lacking)} is missing` : `${wantLabel(n, w)}, give ${sideName(n, lacking)} or ${segName(n, lacking)}`;
    return { kind: 'error', message: `To find ${what}.`, field: `side${lacking + 1}` };
  }

  // ─ Steps ─
  const steps: Step[] = [];
  const v = variable ?? 'x';
  const sub = (l: Len) => fmtTerms([{ coef: coef(l.expr, 1), v: `(${fmtR(x!)})` }, { coef: coef(l.expr, 0) }]);
  const rule = (i: number) =>
    steps.push({ id: 'rule', title: `${segName(n, i)} joins the midpoints of two sides, so it's parallel to the third side, ${sideName(n, i)}, and half as long`, eq: `${segName(n, i)} = {1/2}${sideName(n, i)}`, lesson: 'rule' });
  if (x && from !== null) {
    const L = side[from]!.expr;
    const R = scalePoly(seg[from]!.expr, TWO);
    rule(from);
    steps.push({ id: 'setup', title: 'So the side is twice the midsegment. Put in the expressions', eq: `${fmtPoly(L, v)} = 2(${fmtPoly(seg[from]!.expr, v)})`, lesson: 'setup' });
    const a = coef(L, 1).sub(coef(R, 1));
    const b = coef(R, 0).sub(coef(L, 0));
    steps.push({
      id: 'solve',
      title: `Multiply out, gather the ${v} terms on one side, and solve`,
      eq: `${fmtPoly(L, v)} = ${fmtPoly(R, v)}  →  ${fmtTerms([{ coef: a, v }])} = ${fmtR(b)}  →  ${v} = ${fmtR(x)}`,
      lesson: 'x',
    });
  } else if (need.length === 1) rule(need[0]);
  else if (need.length === 3) steps.push({ id: 'rule', title: 'Each midsegment is half the side it’s parallel to', eq: `${segName(n, 0)} = {1/2}${sideName(n, 0)}, and the same for the others`, lesson: 'rule' });

  const sideSteps = (i: number) => {
    if (side[i]) {
      if (side[i]!.hasVar) steps.push({ id: `side${i}`, title: `Put ${v} = ${numText(x!)} into ${sideName(n, i)}`, eq: `${sideName(n, i)} = ${sub(side[i]!)} = ${numM(sides[i]!)}`, lesson: 'value' });
      return;
    }
    const m = seg[i]!;
    if (m.hasVar) steps.push({ id: `seg${i}`, title: `Put ${v} = ${numText(x!)} into ${segName(n, i)}`, eq: `${segName(n, i)} = ${sub(m)} = ${numM(segs[i]!)}`, lesson: 'value' });
    steps.push({ id: `double${i}`, title: `${sideName(n, i)} is twice ${segName(n, i)}`, eq: `${sideName(n, i)} = 2(${numM(segs[i]!)}) = ${numM(sides[i]!)}`, lesson: 'value' });
  };
  const segSteps = (i: number) => {
    if (seg[i]) {
      if (seg[i]!.hasVar) steps.push({ id: `seg${i}`, title: `Put ${v} = ${numText(x!)} into ${segName(n, i)}`, eq: `${segName(n, i)} = ${sub(seg[i]!)} = ${numM(segs[i]!)}`, lesson: 'value' });
      return;
    }
    if (side[i]!.hasVar) steps.push({ id: `side${i}`, title: `Put ${v} = ${numText(x!)} into ${sideName(n, i)}`, eq: `${sideName(n, i)} = ${sub(side[i]!)} = ${numM(sides[i]!)}`, lesson: 'value' });
    steps.push({ id: `half${i}`, title: `${segName(n, i)} is half of ${sideName(n, i)}`, eq: `${segName(n, i)} = {1/2}(${numM(sides[i]!)}) = ${numM(segs[i]!)}`, lesson: 'value' });
  };

  let value: Rational;
  switch (w.kind) {
    case 'x':
      value = x!;
      break;
    case 'side':
      sideSteps(w.i);
      value = sides[w.i]!;
      break;
    case 'seg':
      segSteps(w.i);
      value = segs[w.i]!;
      break;
    case 'half': {
      sideSteps(w.i);
      value = sides[w.i]!.mul(HALF);
      const name = `${n.v[w.corner]}${n.m[w.i]}`;
      steps.push({ id: 'halfSide', title: `${n.m[w.i]} is the midpoint of ${sideName(n, w.i)}, so it cuts it in half`, eq: `${name} = {1/2}(${numM(sides[w.i]!)}) = ${numM(value)}`, lesson: 'value' });
      break;
    }
    case 'perimeter': {
      for (const i of [0, 1, 2]) if (!side[i] || side[i]!.hasVar) sideSteps(i);
      const P = perimeter!;
      steps.push({
        id: 'perimeter',
        title: `Perimeter of △${triName(n)}: add its three sides`,
        eq: `${(sides as Rational[]).map(numM).join(' + ')} = ${numM(P)}`,
        lesson: w.which === 'big' ? 'value' : 'big',
      });
      value = w.which === 'big' ? P : P.mul(HALF);
      if (w.which !== 'big')
        steps.push({
          id: 'halfP',
          title: w.which === 'inner' ? `Each side of △${w.name} is a midsegment, half a side of △${triName(n)}, so its perimeter is half` : `△${w.name}'s sides are each half a side of △${triName(n)}, so its perimeter is half`,
          eq: `{1/2}(${numM(P)}) = ${numM(value)}`,
          lesson: 'value',
        });
      break;
    }
  }
  // A segment keeps the letters in the order the problem wrote them (DE, not ED).
  const typedName = letters(inputs.find);
  const wantName = (w.kind === 'side' || w.kind === 'seg' || w.kind === 'half') && typedName.length === 2 ? typedName : wantLabel(n, w, v);
  const answer = w.kind === 'perimeter' ? `P(△${w.name}) = ${numM(value)}` : `${wantName} = ${numM(value)}`;
  const answerPlain = w.kind === 'perimeter' ? `Perimeter of △${w.name} = ${numText(value)}` : `${wantName} = ${numText(value)}`;
  return {
    kind: 'length',
    names: n,
    variable,
    x,
    from,
    sides,
    segs,
    sideExpr: side.map((l) => l?.expr ?? null) as Tri<Poly | null>,
    segExpr: seg.map((l) => l?.expr ?? null) as Tri<Poly | null>,
    perimeter,
    want: w,
    wantName,
    value,
    steps,
    answer,
    answerPlain,
  };
}

// ─── Lessons ────────────────────────────────────────────────────────

function angleCheck(raw: string, want: Rational, slips: [Rational, string][] = []): CheckResult {
  const v = checkNumber(raw, want.toNumber(), { places: 1 });
  if (v === 'exact' || v === 'rounded') return { ok: true };
  for (const [r, note] of slips) if (checkNumber(raw, r.toNumber()) === 'exact') return { ok: false, feedback: note };
  if (v === 'invalid') return { ok: false, feedback: 'Type the angle in degrees, like 41.' };
  return numberFeedback(v);
}

function lengthCheck(raw: string, want: Rational, slips: [Rational, string][] = []): CheckResult {
  const v = checkNumber(raw, want.toNumber(), { places: 2 });
  if (v === 'exact' || v === 'rounded') return { ok: true };
  for (const [r, note] of slips) if (checkNumber(raw, r.toNumber()) === 'exact') return { ok: false, feedback: note };
  return numberFeedback(v);
}

const sideOptions = (n: MidNames) => [2, 0, 1].map((i) => ({ id: `s${i}`, label: sideName(n, i) }));
const angleOptions = (n: MidNames) => [0, 1, 2].map((i) => ({ id: `a${i}`, label: `∠${n.v[i]}` }));

export function buildMidsegmentLesson(r: Extract<MidResult, { kind: 'angle' | 'length' }>): LessonDecision[] {
  return r.kind === 'angle' ? angleLesson(r) : lengthLesson(r);
}

function angleLesson(r: MidAngleResult): LessonDecision[] {
  const n = r.names;
  const { v, m } = n;
  const A = r.angles;
  const T = triName(n);
  const out: LessonDecision[] = [];
  if (r.filled !== null) {
    const f = r.filled;
    const [p, q] = [0, 1, 2].filter((x) => x !== f);
    out.push({
      id: 'sum',
      teach: 'The three angles of any triangle add up to **180°**. Two are known, so the third is whatever is left.',
      why: `180° − ${degP(A[p])} − ${degP(A[q])} = ${degP(A[f])}.`,
      answer: numText(A[f]).replace('−', '-'),
      prompt: `First, the corner that isn't given. What is $∠${v[f]}$?`,
      context: `${deg(A[p])} + ${deg(A[q])} + ∠${v[f]} = 180°`,
      input: { kind: 'number', label: `∠${v[f]}` },
      helper: 'calculator',
      calc: `180 − ${calcNum(A[p])} − ${calcNum(A[q])}`,
      hints: ['Add the two angles you know, then take that away from 180°.'],
      after: `∠${v[f]} = ${deg(A[f])}`,
      check: (raw) => angleCheck(raw, A[f], [[A[p].add(A[q]), 'That’s the two known angles added. Take it away from 180°.']]),
    });
  }

  /** The two decisions behind one corresponding-angle link: which side is parallel, and which corner matches. */
  const corr = (c: Corr, sfx = ''): LessonDecision[] => {
    const seg = corrSeg(n, c);
    return [
      {
        id: `parallel${sfx}`,
        teach: sfx === '2' ? `Same idea on the other side of ${m[c.at]}: another midsegment, another parallel side.` : 'A **midsegment** joins the midpoints of two sides of a triangle. The **midsegment theorem** says it’s parallel to the third side, and half as long.',
        why: `${m[c.at]} is on ${sideName(n, c.at)} and ${m[c.other]} is on ${sideName(n, c.other)}. The side neither one touches is ${sideName(n, c.end)}, so ${seg} ∥ ${sideName(n, c.end)}.`,
        answer: `s${c.end}`,
        prompt: `${m[c.at]} and ${m[c.other]} are midpoints of ${sideName(n, c.at)} and ${sideName(n, c.other)}. Which side of △${T} is $${seg}$ parallel to?`,
        input: { kind: 'choice', options: sideOptions(n) },
        hints: ['It’s the side that neither midpoint is on.'],
        after: `${seg} ∥ ${sideName(n, c.end)}`,
        check: (id) =>
          id === `s${c.end}`
            ? { ok: true }
            : { ok: false, feedback: `${seg} touches ${id === `s${c.at}` ? sideName(n, c.at) : sideName(n, c.other)} at its midpoint, so it can’t be parallel to it. Try the side neither midpoint is on.` },
      },
      {
        id: `match${sfx}`,
        teach: `Side ${sideName(n, c.at)} is a straight line crossing both parallels: ${seg} at ${m[c.at]}, and ${sideName(n, c.end)} at ${v[c.other]}. Angles in the **same position** at the two crossings are **corresponding angles**, and along parallel lines they’re equal.`,
        why: `At ${m[c.at]}, ∠${corrAngle(n, c)} opens from the direction of ${v[c.end]} up to the midsegment; at ${v[c.other]}, ∠${corrBig(n, c)} opens from the direction of ${v[c.end]} up to ${sideName(n, c.end)}. Same position, so ∠${corrAngle(n, c)} = ∠${v[c.other]} = ${degP(A[c.other])}.`,
        answer: `a${c.other}`,
        prompt: `$∠${corrAngle(n, c)}$ is a corresponding angle to which corner of △${T}?`,
        input: { kind: 'choice', options: angleOptions(n) },
        hints: [`Look where ${sideName(n, c.at)} meets ${sideName(n, c.end)}, the parallel side. That's the second crossing.`],
        after: `∠${corrAngle(n, c)} = ∠${v[c.other]} = ${deg(A[c.other])}`,
        check: (id) => (id === `a${c.other}` ? { ok: true } : { ok: false, feedback: `∠${v[Number(id.slice(1))]} isn’t where ${sideName(n, c.at)} crosses ${sideName(n, c.end)}. Find that crossing.` }),
      },
    ];
  };

  // Corners written with x: solve for x from the 180° sum, then put it back in.
  if (r.x && r.variable) {
    const xv = r.variable;
    const xs = r.x;
    const terms = [0, 1, 2].map((i) => (r.exprs[i] ? `(${fmtPoly(r.exprs[i]!, xv)})` : numM(A[i])));
    const sum = [0, 1, 2].reduce((s, i) => addPoly(s, r.exprs[i] ?? [A[i]]), [Rational.ZERO] as Poly);
    const a1 = coef(sum, 1);
    const rhs = ONE80.sub(coef(sum, 0));
    out.push({
      id: 'x',
      teach: `The three angles of △${T} add up to **180°**. Add the expressions, set the total equal to 180, and solve for ${xv}.`,
      why: `${toPlainLin(sum, xv)} = 180, so ${toPlainLin([Rational.ZERO, a1], xv)} = ${numText(rhs)} and ${xv} = ${numText(xs)}.`,
      answer: numText(xs).replace('−', '-'),
      prompt: `Solve for $${xv}$.`,
      context: `${terms.join(' + ')} = 180`,
      input: { kind: 'number', label: xv },
      helper: 'calculator',
      calc: a1.isOne() ? undefined : `${calcNum(rhs)} ÷ ${calcNum(a1)}`,
      hints: [`Collect the ${xv} terms and the plain numbers: ${toPlainLin(sum, xv)} = 180.`],
      after: `${xv} = ${numM(xs)}`,
      check: (raw) => lengthCheck(raw, xs, [[ONE80, `That’s the total. Solve the equation for ${xv}.`]]),
    });
    // The corner the rest of the lesson leans on, when it was written with x.
    const lean = r.what ? needs(r.what).find((i) => r.exprs[i]) : undefined;
    if (lean !== undefined)
      out.push({
        id: 'xsub',
        teach: `Now put ${xv} = ${numText(xs)} back into ∠${v[lean]}'s expression to get the angle itself.`,
        why: `∠${v[lean]} = ${toPlainLin(r.exprs[lean]!, xv)} with ${xv} = ${numText(xs)}, which is ${degP(A[lean])}.`,
        answer: numText(A[lean]),
        prompt: `What is $∠${v[lean]}$?`,
        context: `∠${v[lean]} = ${fmtPoly(r.exprs[lean]!, xv)}`,
        input: { kind: 'number', label: `∠${v[lean]}` },
        helper: 'calculator',
        hints: [`Replace ${xv} with ${numText(xs)}, then work it out.`],
        after: `∠${v[lean]} = ${deg(A[lean])}`,
        check: (raw) => angleCheck(raw, A[lean], [[xs, `That’s ${xv}. Put it into the expression for the angle.`]]),
      });
  }
  const w = r.what;
  if (!w) return out;
  const asked = r.answer.replace(/ = .*$/, '').replace('∠', '');
  switch (w.kind) {
    case 'vertex': {
      if (r.asked.length === 3)
        out.push({
          id: 'same',
          teach: `Points on a side don’t change the angle at a corner: a ray from ${v[w.at]} through a midpoint is still that side.`,
          why: `${r.asked[0]} and ${r.asked[2]} each lie on a side from ${v[w.at]}, so ∠${r.asked} is ∠${v[w.at]}.`,
          answer: `a${w.at}`,
          prompt: `$∠${r.asked}$ is the same angle as which corner of △${T}?`,
          input: { kind: 'choice', options: angleOptions(n) },
          hints: [`The middle letter is the corner: ${r.asked[1]}.`],
          after: `∠${r.asked} = ∠${v[w.at]}`,
          check: (id) => (id === `a${w.at}` ? { ok: true } : { ok: false, feedback: 'The middle letter of an angle’s name is its corner.' }),
        });
      out.push({
        id: 'value',
        teach: r.given[w.at] ? 'That corner’s angle is given.' : 'You found that corner a moment ago.',
        why: `∠${asked} = ${degP(r.value)}.`,
        answer: numText(r.value),
        prompt: `What is $∠${asked}$?`,
        input: { kind: 'number', label: `∠${asked}` },
        hints: [`It’s ∠${v[w.at]}.`],
        after: r.answer,
        check: (raw) => angleCheck(raw, r.value),
      });
      break;
    }
    case 'corr': {
      const c = { at: w.at, end: w.end, other: w.other };
      out.push(...corr(c));
      out.push({
        id: 'value',
        teach: 'Corresponding angles along parallel lines are equal, so the angle you want copies that corner.',
        why: `∠${r.asked} = ∠${v[w.other]} = ${degP(r.value)}.`,
        answer: numText(r.value),
        prompt: `So what is $∠${r.asked}$?`,
        context: `∠${r.asked} = ∠${v[w.other]}`,
        input: { kind: 'number', label: `∠${r.asked}` },
        hints: [`It’s the same as ∠${v[w.other]}.`],
        after: r.answer,
        check: (raw) => angleCheck(raw, r.value, [[ONE80.sub(r.value), 'That’s its neighbour on the straight line. Corresponding angles are equal, not supplementary.']]),
      });
      break;
    }
    case 'supp': {
      const c = { at: w.at, end: otherOf(w.at, w.end), other: w.end };
      out.push(...corr(c));
      out.push({
        id: 'value',
        teach: `∠${r.asked} and ∠${corrAngle(n, c)} sit side by side on the straight line ${sideName(n, w.at)}. Angles that make a straight line add up to **180°** (a linear pair).`,
        why: `180° − ${degP(A[w.end])} = ${degP(r.value)}.`,
        answer: numText(r.value),
        prompt: `What is $∠${r.asked}$?`,
        context: `∠${r.asked} + ∠${corrAngle(n, c)} = 180°`,
        input: { kind: 'number', label: `∠${r.asked}` },
        helper: 'calculator',
        calc: `180 − ${calcNum(A[w.end])}`,
        hints: [`Take ∠${corrAngle(n, c)} away from 180°.`],
        after: r.answer,
        check: (raw) => angleCheck(raw, r.value, [[A[w.end], `That’s ∠${corrAngle(n, c)}. ∠${r.asked} is the rest of the straight line.`]]),
      });
      break;
    }
    case 'medial': {
      const i = w.at;
      out.push(...corr({ at: i, end: J(i), other: K(i) }, '1'));
      out.push(...corr({ at: i, end: K(i), other: J(i) }, '2'));
      out.push({
        id: 'value',
        teach: `The three angles at ${m[i]} fill the straight line ${sideName(n, i)}, so together they make **180°**. Two of them you just found.`,
        why: `180° − ${degP(A[K(i)])} − ${degP(A[J(i)])} = ${degP(r.value)}, the same as ∠${v[i]}, the corner across from ${m[i]}. The inner triangle has the same angles as △${T}.`,
        answer: numText(r.value),
        prompt: `What is $∠${asked}$?`,
        context: `${deg(A[K(i)])} + ∠${asked} + ${deg(A[J(i)])} = 180°`,
        input: { kind: 'number', label: `∠${asked}` },
        helper: 'calculator',
        calc: `180 − ${calcNum(A[K(i)])} − ${calcNum(A[J(i)])}`,
        hints: ['Take the other two angles at that point away from 180°.'],
        after: r.answer,
        check: (raw) => angleCheck(raw, r.value),
      });
      break;
    }
    case 'straight':
      out.push({
        id: 'value',
        teach: 'Points on the same straight line make a **straight angle**.',
        why: `${r.asked[0]}, ${r.asked[1]} and ${r.asked[2]} are all on ${sideName(n, w.at)}, so the angle is 180°.`,
        answer: '180',
        prompt: `What is $∠${r.asked}$?`,
        input: { kind: 'number', label: `∠${r.asked}` },
        hints: ['All three points are on one side of the triangle.'],
        after: r.answer,
        check: (raw) => angleCheck(raw, ONE80),
      });
      break;
  }
  return out;
}

function lengthLesson(r: MidLengthResult): LessonDecision[] {
  const n = r.names;
  const T = triName(n);
  const v = r.variable ?? 'x';
  const focus = r.from ?? (r.want.kind === 'side' || r.want.kind === 'seg' || r.want.kind === 'half' ? r.want.i : 0);
  const out: LessonDecision[] = [
    {
      id: 'rule',
      teach: 'A **midsegment** joins the midpoints of two sides of a triangle. The **midsegment theorem**: it’s parallel to the third side, and exactly **half as long**.',
      why: `${segName(n, focus)} joins the midpoints of the other two sides, so ${segName(n, focus)} = ½ × ${sideName(n, focus)}, or ${sideName(n, focus)} = 2 × ${segName(n, focus)}.`,
      answer: 'half',
      prompt: `How long is the midsegment $${segName(n, focus)}$ compared with $${sideName(n, focus)}$, the side it's parallel to?`,
      input: {
        kind: 'choice',
        options: [
          { id: 'same', label: 'The same length' },
          { id: 'half', label: 'Half as long' },
          { id: 'double', label: 'Twice as long' },
        ],
      },
      hints: ['It joins the middles of two sides, so it goes half as far across.'],
      after: `${segName(n, focus)} = {1/2}${sideName(n, focus)}`,
      check: (id) => (id === 'half' ? { ok: true } : { ok: false, feedback: id === 'double' ? 'The other way around: the side is twice the midsegment.' : 'It’s shorter: it only reaches halfway across the triangle.' }),
    },
  ];
  if (r.x && r.from !== null) {
    const i = r.from;
    const se = fmtPoly(r.sideExpr[i]!, v);
    const me = fmtPoly(r.segExpr[i]!, v);
    out.push({
      id: 'setup',
      teach: 'Both lengths are written with x, so turn the theorem into an equation: the side equals twice the midsegment.',
      why: `${sideName(n, i)} = 2 × ${segName(n, i)}, so $${se} = 2(${me})$.`,
      answer: 'right',
      prompt: 'Which equation fits?',
      input: {
        kind: 'choice',
        options: [
          { id: 'flip', label: `$2(${se}) = ${me}$` },
          { id: 'right', label: `$${se} = 2(${me})$` },
          { id: 'same', label: `$${se} = ${me}$` },
        ],
      },
      hints: [`${sideName(n, i)} is the longer one: it's twice ${segName(n, i)}.`],
      after: `${se} = 2(${me})`,
      check: (id) => (id === 'right' ? { ok: true } : { ok: false, feedback: id === 'flip' ? 'That makes the midsegment twice the side. The side is the long one.' : 'They aren’t equal: one is twice the other.' }),
    });
    const L = r.sideExpr[i]!;
    const R = scalePoly(r.segExpr[i]!, TWO);
    const a = coef(L, 1).sub(coef(R, 1));
    const b = coef(R, 0).sub(coef(L, 0));
    out.push({
      id: 'x',
      teach: `Multiply out the bracket, move the ${v} terms to one side and the numbers to the other, then divide.`,
      why: `${toPlainLin(L, v)} = ${toPlainLin(R, v)}, so ${toPlainLin([Rational.ZERO, a], v)} = ${numText(b)} and ${v} = ${numText(r.x)}.`,
      answer: numText(r.x).replace('−', '-'),
      prompt: `Solve for $${v}$.`,
      context: `${fmtPoly(L, v)} = ${fmtPoly(R, v)}`,
      input: { kind: 'number', label: v },
      helper: 'calculator',
      calc: a.isOne() ? undefined : `${calcNum(b)} ÷ ${calcNum(a)}`,
      hints: [`Subtract to get the ${v} terms together: ${toPlainLin([Rational.ZERO, a], v)} = ${numText(b)}.`],
      after: `${v} = ${fmtR(r.x)}`,
      check: (raw) => lengthCheck(raw, r.x!),
    });
  }
  const w = r.want;
  if (w.kind === 'x') return out;
  if (w.kind === 'perimeter' && w.which !== 'big') {
    out.push({
      id: 'big',
      teach: 'Perimeter is the distance all the way around: add the three sides.',
      why: `${(r.sides as Rational[]).map(numText).join(' + ')} = ${numText(r.perimeter!)}.`,
      answer: numText(r.perimeter!),
      prompt: `First, the perimeter of the big triangle, △${T}.`,
      context: (r.sides as Rational[]).map(numM).join(' + '),
      input: { kind: 'number', label: 'P' },
      helper: 'calculator',
      calc: (r.sides as Rational[]).map(calcNum).join(' + '),
      hints: ['Add the three sides of the big triangle.'],
      after: `P(△${T}) = ${numM(r.perimeter!)}`,
      check: (raw) => lengthCheck(raw, r.perimeter!),
    });
  }
  const ownExpr = !!r.x && (w.kind === 'side' ? r.sideExpr[w.i] : w.kind === 'seg' ? r.segExpr[w.i] : null);
  const teach =
    w.kind === 'perimeter'
      ? w.which === 'big'
        ? 'Perimeter is the distance all the way around: add the three sides.'
        : `Every side of △${w.name} is half a side of △${T}, so its perimeter is half too.`
      : w.kind === 'half'
        ? `${n.m[w.i]} is the midpoint of ${sideName(n, w.i)}, so it splits it into two equal halves.`
        : ownExpr
          ? `Put ${v} back into the expression for ${r.wantName}. The question wants the length, not just ${v}.`
          : w.kind === 'seg'
            ? `The midsegment is half its parallel side.`
            : `The side is twice its midsegment.`;
  const slips: [Rational, string][] =
    w.kind === 'seg' ? [[r.value.mul(Rational.of(4)), 'That’s doubled. The midsegment is the shorter one: halve the side.']] : w.kind === 'side' ? [[r.value.mul(Rational.of(1, 4)), 'That’s halved. The side is the longer one: double the midsegment.']] : [];
  if (r.x) slips.push([r.x, `That’s ${v}. Put it into the expression to get the length.`]);
  out.push({
    id: 'value',
    teach,
    why: `${r.answerPlain}.`,
    answer: numText(r.value),
    prompt: `What is ${w.kind === 'perimeter' ? `the perimeter of △${w.name}` : `$${r.wantName}$`}?`,
    input: { kind: 'number', label: w.kind === 'perimeter' ? 'P' : r.wantName },
    helper: 'calculator',
    hints: [ownExpr ? `Put ${v} = ${numText(r.x!)} into its expression.` : w.kind === 'side' ? 'Double the midsegment.' : w.kind === 'perimeter' && w.which === 'big' ? 'Add the three sides.' : 'Halve the side.'],
    after: r.answer,
    check: (raw) => lengthCheck(raw, r.value, slips),
  });
  return out;
}

const toPlainLin = (p: Poly, v: string) =>
  fmtPoly(p, v)
    .replace(/\{(-?\d+)\/(\d+)\}/g, '$1/$2')
    .replace(/-/g, '−');

// ─── Figure shape ──────────────────────────────────────────────────

/** Angles to draw the triangle with: the real ones when they're known, else a friendly default. */
export function figureAngles(inputs: Inputs): Tri<number> {
  const fallback: Tri<number> = [62, 54, 64];
  // The same reading the solver uses, so angles written with x are drawn once x is known.
  const read = readAngles(inputs, ['A', 'B', 'C']);
  const a = read.ok ? read.got.map((r) => (r ? r.toNumber() : null)) : [null, null, null];
  const known = a.filter((x): x is number => x !== null);
  let out: number[] | null = null;
  if (known.length === 3) out = a as number[];
  else if (known.length === 2) out = a.map((x) => x ?? 180 - known[0] - known[1]);
  if (!out && inputs.mode === 'lengths') {
    // Three side lengths (numbers only) give the real shape, by the law of cosines.
    const s = [1, 2, 3].map((i) => {
      const r = Rational.parse(inputs[`side${i}`] ?? '') ?? Rational.parse(inputs[`seg${i}`] ?? '')?.mul(TWO);
      return r && r.sign() > 0 ? r.toNumber() : null;
    });
    if (s.every((x) => x !== null)) {
      const [p, q, r] = s as number[];
      const ang = (opp: number, b: number, c: number) => (Math.acos((b * b + c * c - opp * opp) / (2 * b * c)) * 180) / Math.PI;
      const t = [ang(p, q, r), ang(q, p, r), ang(r, p, q)];
      if (t.every((x) => Number.isFinite(x) && x > 0)) out = t;
    }
  }
  if (!out || Math.abs(out.reduce((x, y) => x + y, 0) - 180) > 0.01 || out.some((x) => x < 16)) return fallback;
  return out as Tri<number>;
}
