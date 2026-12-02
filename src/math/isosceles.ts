import { Rational } from './rational';
import { fmtR, fmtTerms, type Markup } from './markup';
import { checkNumber } from './surd';
import { addPoly, coef, degree, evalPolyExact, fmtPoly, parsePoly, scalePoly, subPoly, type Poly } from './poly';
import type { Step } from './steps';
import type { CheckResult, LessonDecision } from './lessons';
import { calcNum } from './calcExpr';
import { numberFeedback } from './geometry';
import { numText } from './midsegment';

/**
 * Isosceles and equilateral triangles. The figure's marks say what matches:
 * two angles with the same arc, two sides with the same tick, or all three
 * sides. The base angles theorem ties the two together (congruent sides have
 * congruent angles across from them, and the other way around), and the
 * angles add up to 180°. That's enough for a missing side or angle, x in any
 * of their expressions, and the perimeter.
 *
 * Indexing as in midsegment.ts: corner i, its angle i and the side across from
 * it (side i) share index i. Two marked angles at corners q and r, or the two
 * marked sides q and r (across from those corners), both make the third
 * corner p = 3 − q − r the vertex: the legs are sides q and r, the base is
 * side p, and the base angles are ∠q and ∠r.
 */

export type IsoMarked = 'angles' | 'sides' | 'all';
export const ISO_MARKS: readonly IsoMarked[] = ['angles', 'sides', 'all'];

export const ISO_EMPTY: Record<string, string> = {
  marked: 'angles',
  tri: '',
  same: '',
  ang1: '',
  ang2: '',
  ang3: '',
  side1: '',
  side2: '',
  side3: '',
  find: '',
};

type Inputs = Record<string, string>;
type Tri<T> = [T, T, T];

const ONE80 = Rational.of(180);
const SIXTY = Rational.of(60);
const HALF = Rational.of(1, 2);
/** The two corners on side i, in naming order. */
const ends = (i: number): [number, number] => (i === 0 ? [1, 2] : i === 1 ? [0, 2] : [0, 1]);
/** The sides in reading order of the triangle's name: for MNO, MN, NO, MO. */
export const ISO_SIDE_ORDER = [2, 0, 1];

export const isoSide = (v: readonly string[], i: number) => ends(i).map((k) => v[k]).join('');
/** Two marked sides, named in reading order (AB and AC, not AC and AB). */
export const sidesInOrder = (v: readonly string[], [a, b]: [number, number], join = ' and ') => (ISO_SIDE_ORDER.indexOf(a) < ISO_SIDE_ORDER.indexOf(b) ? [a, b] : [b, a]).map((i) => isoSide(v, i)).join(join);

const numM = (r: Rational): Markup => {
  if (r.isInteger()) return r.toString();
  const d = r.toDecimalString(4);
  return d && !d.startsWith('≈') ? d : fmtR(r);
};
const deg = (r: Rational): Markup => `${numM(r)}°`;
const degP = (r: Rational) => `${numText(r)}°`;

const letters = (s: string | undefined) =>
  (s ?? '')
    .replace(/triangle|△|Δ/gi, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();

export function readCorners(inputs: Inputs): { ok: true; v: Tri<string> } | { ok: false; message: string; field: string } {
  const tri = letters(inputs.tri) || 'ABC';
  if (tri.length !== 3 || new Set(tri).size !== 3) return { ok: false, message: 'Name the triangle with three different letters, like MNO.', field: 'tri' };
  return { ok: true, v: [tri[0], tri[1], tri[2]] };
}

export const readMarked = (inputs: Inputs): IsoMarked => (ISO_MARKS.includes(inputs.marked as IsoMarked) ? (inputs.marked as IsoMarked) : 'angles');

/** How the tool writes a marked pair back into the "same" field. */
export const pairText = (v: readonly string[], marked: 'angles' | 'sides', [a, b]: [number, number]) =>
  marked === 'angles' ? `∠${v[a]}, ∠${v[b]}` : sidesInOrder(v, [a, b], ', ');

/**
 * Which two are marked the same: two corners ("∠M, ∠O", "M O", "MO", "∠NMO ≅ ∠MON")
 * or two sides ("MN, NO"). As indices, smallest first; null when nothing's picked.
 */
export function readPair(v: readonly string[], marked: 'angles' | 'sides', raw: string | undefined): { pair: [number, number] } | { error: string } | null {
  const T = v.join('');
  const tokens = (raw ?? '')
    .replace(/m\s*(?=∠)/g, ' ')
    .replace(/\b(?:[Aa]nd|[Aa]ngles?|[Ss]ides?|congruent|equal|to|is|are|the)\b/g, ' ')
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean);
  if (!tokens.length) return null;
  const sort = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);
  if (marked === 'angles') {
    const cs = tokens.length === 1 && tokens[0].length === 2 ? [...tokens[0]] : tokens.map((k) => (k.length === 3 ? k[1] : k));
    if (cs.length !== 2 || cs.some((c) => c.length !== 1)) return { error: `Pick the two angles marked the same, like ∠${v[0]} and ∠${v[2]}.` };
    const bad = cs.find((c) => !T.includes(c));
    if (bad) return { error: `There's no corner ${bad} in △${T}.` };
    if (cs[0] === cs[1]) return { error: 'Pick two different angles.' };
    return { pair: sort(T.indexOf(cs[0]), T.indexOf(cs[1])) };
  }
  if (tokens.length !== 2 || tokens.some((k) => k.length !== 2)) return { error: `Pick the two sides marked the same, like ${isoSide(v, 2)} and ${isoSide(v, 0)}.` };
  const idx = tokens.map((k) => (k[0] !== k[1] && T.includes(k[0]) && T.includes(k[1]) ? [...T].findIndex((c) => !k.includes(c)) : -1));
  const bad = idx.findIndex((i) => i < 0);
  if (bad >= 0) return { error: `${tokens[bad]} isn't a side of △${T}.` };
  if (idx[0] === idx[1]) return { error: 'Pick two different sides.' };
  return { pair: sort(idx[0], idx[1]) };
}

function readVal(raw: string | undefined, label: string, field: string, angle: boolean): { ok: true; expr: Poly | null; variable?: string } | { ok: false; message: string; field: string } {
  const t = (angle ? (raw ?? '').replace(/°|deg(rees)?/gi, '') : raw ?? '').trim();
  if (!t) return { ok: true, expr: null };
  const p = parsePoly(t);
  if (!p.ok || p.value.isEquation)
    return { ok: false, message: angle ? `${label} should be degrees, like 40, or an expression like 2x + 5.` : `${label} should be a length like 12, or an expression like 3x - 1.`, field };
  const d = degree(p.value.poly);
  if (d > 1) return { ok: false, message: `${label} can only use ${p.value.variable} to the first power, like 2${p.value.variable} + 5.`, field };
  return { ok: true, expr: p.value.poly, variable: d === 1 ? p.value.variable : undefined };
}

// ─── The figure's facts, worked out ─────────────────────────────────

/** Where a value came from: typed, copied from its marked partner, the 180° sum, half of what the vertex leaves, or equilateral. */
export type Source = 'typed' | 'mirror' | 'sum' | 'halves' | 'equi' | null;

export type EqKind = 'equalAngles' | 'equalSides' | 'sum' | 'equiAngle' | 'equiSides';

/** One equation the marks (or the angle sum) give, written the way the student would. */
export interface IsoEq {
  kind: EqKind;
  lhs: Poly;
  rhs: Poly;
  text: Markup;
  /** Equal pairs: the two corners or sides. Sum: i is the typed base angle and j its mirrored twin, when one was copied. */
  i?: number;
  j?: number;
}

interface Analysis {
  v: Tri<string>;
  marked: IsoMarked;
  pair: [number, number] | null;
  apex: number | null;
  variable: string | null;
  x: Rational | null;
  xEq: IsoEq | null;
  angExpr: Tri<Poly | null>;
  sideExpr: Tri<Poly | null>;
  angles: Tri<Rational | null>;
  sides: Tri<Rational | null>;
  angFrom: Tri<Source>;
  sideFrom: Tri<Source>;
  /** For a copied value, the corner or side it was copied from. */
  angSrc: Tri<number | null>;
  sideSrc: Tri<number | null>;
}

type Err = { kind: 'error'; message: string; field?: string };

function analyze(inputs: Inputs): Analysis | Err {
  const c = readCorners(inputs);
  if (!c.ok) return { kind: 'error', message: c.message, field: c.field };
  const v = c.v;
  const S = (i: number) => isoSide(v, i);
  const marked = readMarked(inputs);
  let pair: [number, number] | null = null;
  if (marked !== 'all') {
    const p = readPair(v, marked, inputs.same);
    if (!p)
      return {
        kind: 'error',
        message: marked === 'angles' ? 'Which two angles are marked the same (matching arcs)? Pick them above the figure.' : 'Which two sides are marked the same (matching tick marks)? Pick them above the figure.',
        field: 'same',
      };
    if ('error' in p) return { kind: 'error', message: p.error, field: 'same' };
    pair = p.pair;
  }
  const apex = pair ? 3 - pair[0] - pair[1] : null;

  let variable: string | null = null;
  const angExpr: (Poly | null)[] = [];
  const sideExpr: (Poly | null)[] = [];
  for (let i = 0; i < 3; i++) {
    for (const [list, key, label, angle] of [
      [angExpr, `ang${i + 1}`, `∠${v[i]}`, true],
      [sideExpr, `side${i + 1}`, S(i), false],
    ] as const) {
      const r = readVal(inputs[key], label, key, angle);
      if (!r.ok) return { kind: 'error', message: r.message, field: r.field };
      if (r.variable) {
        if (variable && variable !== r.variable) return { kind: 'error', message: `Use one letter for the unknown (${variable} or ${r.variable}, not both).`, field: key };
        variable = r.variable;
      }
      (list as (Poly | null)[]).push(r.expr);
    }
  }
  const vn = variable ?? 'x';
  const f = (p: Poly) => fmtPoly(p, vn);
  // A sum term in brackets when it has two parts: 50 + (2x + 10).
  const term = (p: Poly) => (degree(p) === 1 && !coef(p, 0).isZero() ? `(${f(p)})` : f(p));

  const ang = [...angExpr];
  const side = [...sideExpr];
  const angFrom: Source[] = angExpr.map((e) => (e ? 'typed' : null));
  const sideFrom: Source[] = sideExpr.map((e) => (e ? 'typed' : null));
  const angSrc: (number | null)[] = [null, null, null];
  const sideSrc: (number | null)[] = [null, null, null];
  const eqs: IsoEq[] = [];

  if (marked === 'all') {
    for (let i = 0; i < 3; i++) {
      if (ang[i]) eqs.push({ kind: 'equiAngle', lhs: ang[i]!, rhs: [SIXTY], text: `${f(ang[i]!)} = 60`, i });
      else {
        ang[i] = [SIXTY];
        angFrom[i] = 'equi';
      }
    }
    const typed = [0, 1, 2].filter((i) => side[i]);
    for (const j of typed.slice(1)) eqs.push({ kind: 'equiSides', lhs: side[typed[0]]!, rhs: side[j]!, text: `${f(side[typed[0]]!)} = ${f(side[j]!)}`, i: typed[0], j });
    if (typed.length)
      for (let i = 0; i < 3; i++)
        if (!side[i]) {
          side[i] = side[typed[0]];
          sideFrom[i] = 'equi';
          sideSrc[i] = typed[0];
        }
  } else {
    const [q, r] = pair!;
    const p = apex!;
    const match = (list: (Poly | null)[], from: Source[], src: (number | null)[], kind: EqKind) => {
      if (list[q] && list[r]) eqs.push({ kind, lhs: list[q]!, rhs: list[r]!, text: `${f(list[q]!)} = ${f(list[r]!)}`, i: q, j: r });
      else if (list[q] || list[r]) {
        const [a, b] = list[q] ? [q, r] : [r, q];
        list[b] = list[a];
        from[b] = 'mirror';
        src[b] = a;
      }
    };
    match(ang, angFrom, angSrc, 'equalAngles');
    match(side, sideFrom, sideSrc, 'equalSides');
    const known = [0, 1, 2].filter((i) => ang[i]);
    if (known.length === 3) {
      const sum = addPoly(addPoly(ang[0]!, ang[1]!), ang[2]!);
      const twin = angFrom[q] === 'mirror' ? q : angFrom[r] === 'mirror' ? r : null;
      if (twin !== null) {
        const base = twin === q ? r : q;
        eqs.push({ kind: 'sum', lhs: sum, rhs: [ONE80], text: `2(${f(ang[base]!)}) + ${term(ang[p]!)} = 180`, i: base, j: twin });
      } else eqs.push({ kind: 'sum', lhs: sum, rhs: [ONE80], text: `${[0, 1, 2].map((i) => term(ang[i]!)).join(' + ')} = 180` });
    } else if (known.length === 2) {
      const m = [0, 1, 2].find((i) => !ang[i])!;
      ang[m] = subPoly([ONE80], addPoly(ang[known[0]]!, ang[known[1]]!));
      angFrom[m] = 'sum';
    } else if (known.length === 1 && known[0] === p) {
      const half = scalePoly(subPoly([ONE80], ang[p]!), HALF);
      ang[q] = half;
      ang[r] = half;
      angFrom[q] = angFrom[r] = 'halves';
    }
  }

  // x comes from the first equation that has it; every other one has to agree.
  let x: Rational | null = null;
  let xEq: IsoEq | null = null;
  for (const e of eqs) {
    const d = subPoly(e.lhs, e.rhs);
    if (degree(d) === 1) {
      x = coef(d, 0).neg().div(coef(d, 1));
      xEq = e;
      break;
    }
  }
  const at = (p: Poly) => (degree(p) === 1 ? evalPolyExact(p, x!) : coef(p, 0));
  for (const e of eqs) {
    const d = subPoly(e.lhs, e.rhs);
    if (degree(d) === 1 ? evalPolyExact(d, x!).isZero() : coef(d, 0).isZero()) continue;
    const hasVar = degree(e.lhs) === 1 || degree(e.rhs) === 1;
    if (hasVar && !x) {
      const what = e.kind === 'sum' ? 'the three angles add up to 180°' : `${e.text.replace(/ = /, ' equal ')}`;
      return { kind: 'error', message: `No value of ${vn} makes ${what}. Check the expressions.`, field: e.kind === 'equalSides' || e.kind === 'equiSides' ? `side${e.j! + 1}` : 'ang3' };
    }
    const pre = hasVar ? `With ${vn} = ${numText(x!)} (from ${xEq!.text}), ` : '';
    const [a, b] = [at(e.lhs), at(e.rhs)];
    const cap = (s: string) => (pre ? s : s[0].toUpperCase() + s.slice(1));
    switch (e.kind) {
      case 'equalAngles':
        return { kind: 'error', message: `${pre}${cap(`∠${v[e.i!]} = ${degP(a)} and ∠${v[e.j!]} = ${degP(b)}, but they're marked congruent. Check the marks or the numbers.`)}`, field: `ang${e.j! + 1}` };
      case 'equalSides':
        return { kind: 'error', message: `${pre}${S(e.i!)} = ${numText(a)} and ${S(e.j!)} = ${numText(b)}, but they're marked congruent. Check the marks or the numbers.`, field: `side${e.j! + 1}` };
      case 'equiSides':
        return { kind: 'error', message: `${pre}${S(e.i!)} = ${numText(a)} and ${S(e.j!)} = ${numText(b)}, but an equilateral triangle's sides are all the same.`, field: `side${e.j! + 1}` };
      case 'equiAngle':
        return { kind: 'error', message: `${pre}${cap(`every angle of an equilateral triangle is 60°, so ∠${v[e.i!]} can't be ${degP(a)}.`)}`, field: `ang${e.i! + 1}` };
      case 'sum': {
        const twin = e.j !== undefined ? ` (∠${v[e.j]} matches ∠${v[e.i!]})` : '';
        const last = [2, 1, 0].find((i) => angExpr[i])!;
        return { kind: 'error', message: `${pre}${cap(`the angles add up to ${degP(a)}${twin}, but a triangle's angles always add up to 180°.`)}`, field: `ang${last + 1}` };
      }
    }
  }
  if (variable && !x) {
    const ai = [0, 1, 2].find((i) => angExpr[i] && degree(angExpr[i]!) === 1);
    const si = [0, 1, 2].find((i) => sideExpr[i] && degree(sideExpr[i]!) === 1);
    if (ai !== undefined && pair) {
      const [q, r] = pair;
      const p = apex!;
      if (ai === p) return { kind: 'error', message: `To find ${vn}, give a base angle (∠${v[q]} or ∠${v[r]}): then the three angles add up to 180°.`, field: `ang${q + 1}` };
      return { kind: 'error', message: `To find ${vn}, give ∠${v[p]} too: with the base angles matching, the three angles add up to 180°.`, field: `ang${p + 1}` };
    }
    const i = si ?? ai ?? 0;
    if (marked === 'all') return { kind: 'error', message: `To find ${vn}, give another side: an equilateral triangle's sides are all equal.`, field: `side${((i + 1) % 3) + 1}` };
    if (i === apex) return { kind: 'error', message: `${S(i)} is the base, which isn't tied to the legs, so it can't give ${vn} on its own.`, field: `side${i + 1}` };
    const partner = pair![0] === i ? pair![1] : pair![0];
    return { kind: 'error', message: `To find ${vn}, give ${S(partner)} too: the marks make it equal to ${S(i)}.`, field: `side${partner + 1}` };
  }

  const angles = ang.map((a) => (a ? at(a) : null)) as Tri<Rational | null>;
  const sides = side.map((s) => (s ? at(s) : null)) as Tri<Rational | null>;
  const typedFirst = [0, 1, 2].sort((a, b) => Number(angFrom[b] === 'typed') - Number(angFrom[a] === 'typed'));
  for (const i of typedFirst) {
    const a = angles[i];
    if (!a || (a.sign() > 0 && a.sub(ONE80).sign() < 0)) continue;
    if (angFrom[i] === 'typed')
      return {
        kind: 'error',
        message: x && degree(angExpr[i]!) === 1 ? `With ${vn} = ${numText(x)}, ∠${v[i]} comes out to ${degP(a)}, but a triangle's angles are between 0° and 180°.` : `∠${v[i]} has to be between 0° and 180°.`,
        field: `ang${i + 1}`,
      };
    const typedAng = [0, 1, 2].find((k) => angFrom[k] === 'typed') ?? 0;
    if (pair && i === apex && angFrom[i] === 'sum' && (angFrom[pair[0]] === 'mirror' || angFrom[pair[1]] === 'mirror')) {
      const b = angles[pair[0]]!;
      return {
        kind: 'error',
        message: `Two base angles of ${degP(b)} already make ${degP(b.mul(Rational.of(2)))}, which leaves nothing for ∠${v[i]}. Base angles are always less than 90°.`,
        field: `ang${typedAng + 1}`,
      };
    }
    return { kind: 'error', message: `∠${v[i]} would come out to ${degP(a)}: the other angles already use up 180°. Check the angles.`, field: `ang${typedAng + 1}` };
  }
  for (const i of [0, 1, 2]) {
    const s = sides[i];
    if (!s || s.sign() > 0) continue;
    const k = sideFrom[i] === 'typed' ? i : (sideSrc[i] ?? i);
    return {
      kind: 'error',
      message: x && sideExpr[k] && degree(sideExpr[k]!) === 1 ? `With ${vn} = ${numText(x)}, ${S(k)} comes out to ${numText(sides[k]!)}, and lengths have to be positive.` : 'Lengths have to be positive.',
      field: `side${k + 1}`,
    };
  }
  if (sides.every(Boolean)) {
    const order = [0, 1, 2].sort((a, b) => sides[a]!.sub(sides[b]!).sign());
    const [a, b, c] = order.map((i) => sides[i]!);
    if (a.add(b).sub(c).sign() <= 0) {
      const longest = order[2];
      const k = sideFrom[longest] === 'typed' ? longest : (sideSrc[longest] ?? longest);
      return { kind: 'error', message: `Sides of ${numText(a)}, ${numText(b)} and ${numText(c)} can't make a triangle: the two shorter sides have to add up to more than the longest.`, field: `side${k + 1}` };
    }
  }
  return {
    v,
    marked,
    pair,
    apex,
    variable,
    x,
    xEq,
    angExpr: angExpr as Tri<Poly | null>,
    sideExpr: sideExpr as Tri<Poly | null>,
    angles,
    sides,
    angFrom: angFrom as Tri<Source>,
    sideFrom: sideFrom as Tri<Source>,
    angSrc: angSrc as Tri<number | null>,
    sideSrc: sideSrc as Tri<number | null>,
  };
}

// ─── What to find ───────────────────────────────────────────────────

export type IsoWant = { kind: 'x' } | { kind: 'side'; i: number } | { kind: 'angle'; i: number } | { kind: 'perimeter' };

export function readWant(v: readonly string[], raw: string | undefined): IsoWant | { error: string } | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  if (/perimeter/i.test(s)) return { kind: 'perimeter' };
  const angleish = /∠|angle|°/i.test(s);
  const t = s
    .replace(/m\s*(?=∠)/g, ' ')
    .replace(/\b(?:[Ff]ind|[Ww]hat|[Tt]he|[Mm]easure|of|is|[Ll]ength|[Vv]alue|[Ss]ide|[Ss]egment|[Aa]ngle|[Tt]riangle)\b/g, ' ')
    .replace(/[^A-Za-z]/g, '');
  const T = v.join('');
  const help = `Say what to find: a side (like ${isoSide(v, 0)}), an angle (like ∠${v[0]}), x, or the perimeter.`;
  if (!t) return { error: help };
  if (t.length === 1 && /[a-z]/.test(t)) return { kind: 'x' };
  const L = t.toUpperCase();
  const bad = [...L].find((c) => !T.includes(c));
  if (bad) return { error: `There's no point ${bad} in △${T}. ${help}` };
  if (L.length === 1) return { kind: 'angle', i: T.indexOf(L) };
  if (L.length === 2 && !angleish) return L[0] === L[1] ? { error: 'A side needs two different corners.' } : { kind: 'side', i: [...T].findIndex((c) => !L.includes(c)) };
  if (L.length === 3 && new Set(L).size === 3) return { kind: 'angle', i: T.indexOf(L[1]) };
  return { error: help };
}

// ─── Solve ──────────────────────────────────────────────────────────

export interface IsoResult extends Analysis {
  kind: 'ok';
  want: IsoWant;
  wantName: string;
  value: Rational;
  /** Which facts the answer leans on: matching sides, matching angles (and the 180° sum), or both. */
  uses: { sides: boolean; angles: boolean };
  steps: Step[];
  answer: Markup;
  answerPlain: string;
}

export type IsoOutcome = IsoResult | Err;

const ANGLE_EQS: EqKind[] = ['equalAngles', 'sum', 'equiAngle'];

export function solveIsosceles(inputs: Inputs): IsoOutcome {
  const a = analyze(inputs);
  if ('kind' in a) return a;
  const { v, marked, pair, apex, variable, x, xEq, angExpr, sideExpr, angles, sides, angFrom, sideFrom, angSrc, sideSrc } = a;
  const T = v.join('');
  const S = (i: number) => isoSide(v, i);
  const vn = variable ?? 'x';

  let want = readWant(v, inputs.find);
  if (want && 'error' in want) return { kind: 'error', message: want.error, field: 'find' };
  if (want?.kind === 'x' && !variable) {
    const L = letters(inputs.find);
    if (L.length === 1 && T.includes(L)) want = { kind: 'angle', i: T.indexOf(L) };
    else return { kind: 'error', message: `There's no ${(inputs.find ?? '').trim()} in these values. Ask for a side (like ${S(0)}) or an angle (like ∠${v[0]}).`, field: 'find' };
  }
  if (!want) {
    const ai = [0, 1, 2].find((i) => angles[i] && angFrom[i] !== 'typed');
    const si = [0, 1, 2].find((i) => sides[i] && sideFrom[i] !== 'typed');
    if (variable) want = { kind: 'x' };
    else if (si !== undefined && (sideExpr.some(Boolean) || ai === undefined)) want = { kind: 'side', i: si };
    else if (ai !== undefined) want = { kind: 'angle', i: ai };
    else return { kind: 'error', message: angExpr.some(Boolean) || sideExpr.some(Boolean) ? `Say what to find: a side (like ${S(0)}), an angle (like ∠${v[0]}), x, or the perimeter.` : 'Give a side or an angle, and say what to find.', field: 'find' };
  }

  // Is it there to find?
  const leg = (i: number) => (pair ? (pair[0] === i ? pair[1] : pair[0]) : null);
  if (want.kind === 'side' && !sides[want.i]) {
    const i = want.i;
    if (marked === 'all') return { kind: 'error', message: `To find ${S(i)}, give any one side: an equilateral triangle's sides are all equal.`, field: `side${((i + 1) % 3) + 1}` };
    if (i === apex) return { kind: 'error', message: `${S(i)} is the base: it isn't one of the matching sides, so the problem has to give it.`, field: `side${i + 1}` };
    return { kind: 'error', message: `To find ${S(i)}, give ${S(leg(i)!)}: the marks make them equal.`, field: `side${leg(i)! + 1}` };
  }
  if (want.kind === 'angle' && !angles[want.i]) {
    const other = want.i === apex ? pair![0] : (apex ?? 0);
    return { kind: 'error', message: `To find ∠${v[want.i]}, give one of the other angles: the base angles match, and all three add up to 180°.`, field: `ang${other + 1}` };
  }
  if (want.kind === 'perimeter' && !sides.every(Boolean)) {
    if (marked === 'all') return { kind: 'error', message: 'To find the perimeter, give one side: an equilateral triangle’s sides are all equal.', field: 'side1' };
    if (!sides[apex!]) return { kind: 'error', message: `To find the perimeter, give the base, ${S(apex!)}, too: it isn't tied to the legs.`, field: `side${apex! + 1}` };
    return { kind: 'error', message: `To find the perimeter, give a leg: ${S(pair![0])} or ${S(pair![1])}.`, field: `side${pair![0] + 1}` };
  }

  const uses = {
    sides: want.kind === 'side' || want.kind === 'perimeter' || (!!xEq && !ANGLE_EQS.includes(xEq.kind)),
    angles: want.kind === 'angle' || (!!xEq && ANGLE_EQS.includes(xEq.kind)),
  };

  // ─ Steps ─
  const steps: Step[] = [];
  const done = new Set<string>();
  const push = (s: Step) => {
    if (done.has(s.id)) return;
    done.add(s.id);
    steps.push(s);
  };
  if (marked === 'all') {
    push({
      id: 'rule',
      title: `All three sides are marked congruent, so △${T} is equilateral: every side matches, and every angle is 60°`,
      eq: uses.angles && !uses.sides ? `m∠${v[0]} = m∠${v[1]} = m∠${v[2]} = 60°` : `${S(2)} = ${S(0)} = ${S(1)}`,
      lesson: 'rule',
    });
  } else {
    const [q, r] = pair!;
    const p = apex!;
    if (uses.sides)
      push({
        id: 'ruleSides',
        title: marked === 'sides' ? `${sidesInOrder(v, [q, r])} are marked congruent` : `∠${v[q]} and ∠${v[r]} are marked congruent, so the sides across from them are congruent too`,
        eq: `${S(q)} = ${S(r)}`,
        note: marked === 'angles' ? `${S(q)} is across from ∠${v[q]}, and ${S(r)} is across from ∠${v[r]}. ${S(p)} runs between the marked angles: it's the base.` : `${S(p)} is the base.`,
        lesson: 'ruleSides',
      });
    if (uses.angles)
      push({
        id: 'ruleAngles',
        title: marked === 'angles' ? `∠${v[q]} and ∠${v[r]} are marked congruent: they're the base angles` : `${sidesInOrder(v, [q, r])} are marked congruent, so the angles across from them, the base angles, are congruent too`,
        eq: `m∠${v[q]} = m∠${v[r]}`,
        note: marked === 'sides' ? `∠${v[q]} is across from ${S(q)}, and ∠${v[r]} is across from ${S(r)}. ∠${v[p]}, where the marked sides meet, is the vertex angle.` : `∠${v[p]} is the vertex angle.`,
        lesson: 'ruleAngles',
      });
  }
  if (x && xEq) {
    push({ id: 'setup', title: setupTitle(xEq, v), eq: xEq.text, lesson: 'setup' });
    const d = subPoly(xEq.lhs, xEq.rhs);
    push({
      id: 'solve',
      title: `Gather the ${vn} terms on one side and the numbers on the other, then divide`,
      eq: `${fmtTerms([{ coef: coef(d, 1), v: vn }])} = ${fmtR(coef(d, 0).neg())}  →  ${vn} = ${fmtR(x)}`,
      lesson: 'x',
    });
  }

  const sub = (p: Poly) => fmtTerms([{ coef: coef(p, 1), v: `(${fmtR(x!)})` }, { coef: coef(p, 0) }]);
  const putX = (kind: 'ang' | 'side', i: number) => {
    const e = kind === 'ang' ? angExpr[i] : sideExpr[i];
    if (!e || degree(e) < 1) return;
    push({
      id: `x-${kind}${i}`,
      title: `Put ${vn} = ${numText(x!)} into ${kind === 'ang' ? `∠${v[i]}` : S(i)}`,
      eq: kind === 'ang' ? `m∠${v[i]} = ${sub(e)} = ${deg(angles[i]!)}` : `${S(i)} = ${sub(e)} = ${numM(sides[i]!)}`,
      lesson: 'value',
    });
  };
  const sideStep = (i: number) => {
    if (sideFrom[i] === 'typed') return putX('side', i);
    const j = sideSrc[i]!;
    putX('side', j);
    push({
      id: `side${i}`,
      title: sideFrom[i] === 'equi' ? 'Every side of an equilateral triangle is the same length' : `${S(i)} matches ${S(j)}`,
      eq: `${S(i)} = ${S(j)} = ${numM(sides[i]!)}`,
      lesson: 'value',
    });
  };
  const angStep = (i: number) => {
    const from = angFrom[i];
    if (from === 'typed') return putX('ang', i);
    if (from === 'equi') return push({ id: `ang${i}`, title: 'Every angle of an equilateral triangle is 60°', eq: `m∠${v[i]} = 60°`, lesson: 'value' });
    if (from === 'mirror') {
      const j = angSrc[i]!;
      putX('ang', j);
      return push({ id: `ang${i}`, title: `∠${v[i]} matches ∠${v[j]}`, eq: `m∠${v[i]} = m∠${v[j]} = ${deg(angles[i]!)}`, lesson: 'value' });
    }
    if (from === 'sum') {
      const others = [0, 1, 2].filter((k) => k !== i);
      others.forEach(angStep);
      return push({ id: `ang${i}`, title: `The three angles add up to 180°, so ∠${v[i]} is what's left`, eq: `m∠${v[i]} = 180° − ${others.map((k) => deg(angles[k]!)).join(' − ')} = ${deg(angles[i]!)}`, lesson: 'value' });
    }
    if (from === 'halves') {
      angStep(apex!);
      push({ id: `ang${i}`, title: `The two base angles are equal, so they split what's left after ∠${v[apex!]} in half`, eq: `m∠${v[i]} = (180° − ${deg(angles[apex!]!)}) ÷ 2 = ${deg(angles[i]!)}`, lesson: 'value' });
    }
  };

  let value: Rational;
  let wantName: string;
  let answer: Markup;
  let answerPlain: string;
  const typedName = letters(inputs.find);
  switch (want.kind) {
    case 'x':
      value = x!;
      wantName = vn;
      answer = `${vn} = ${numM(value)}`;
      answerPlain = `${vn} = ${numText(value)}`;
      break;
    case 'side':
      sideStep(want.i);
      value = sides[want.i]!;
      wantName = typedName.length === 2 ? typedName : S(want.i);
      answer = `${wantName} = ${numM(value)}`;
      answerPlain = `${wantName} = ${numText(value)}`;
      break;
    case 'angle':
      angStep(want.i);
      value = angles[want.i]!;
      wantName = `m∠${typedName.length === 3 ? typedName : v[want.i]}`;
      answer = `${wantName} = ${deg(value)}`;
      answerPlain = `${wantName} = ${degP(value)}`;
      break;
    case 'perimeter': {
      ISO_SIDE_ORDER.forEach(sideStep);
      value = (sides as Rational[]).reduce((s, k) => s.add(k), Rational.ZERO);
      push({ id: 'perimeter', title: `The perimeter is all the way around: add the three sides`, eq: `P = ${ISO_SIDE_ORDER.map((i) => numM(sides[i]!)).join(' + ')} = ${numM(value)}`, lesson: 'value' });
      wantName = `perimeter of △${T}`;
      answer = `P = ${numM(value)}`;
      answerPlain = `Perimeter of △${T} = ${numText(value)}`;
      break;
    }
  }
  return { kind: 'ok', ...a, want, wantName, value, uses, steps, answer, answerPlain };
}

function setupTitle(e: IsoEq, v: readonly string[]): string {
  switch (e.kind) {
    case 'equalAngles':
      return 'The marked angles are equal, so their expressions are equal';
    case 'equalSides':
      return 'The congruent sides are the same length, so their expressions are equal';
    case 'sum':
      return e.j !== undefined ? `A triangle's angles add up to 180°, and ∠${v[e.j]} is the same as ∠${v[e.i!]}, so count it twice` : `A triangle's angles add up to 180°`;
    case 'equiAngle':
      return 'Every angle of an equilateral triangle is 60°';
    case 'equiSides':
      return 'The sides of an equilateral triangle are all equal';
  }
}

// ─── Lessons ────────────────────────────────────────────────────────

const angleCheck = (raw: string, want: Rational, slips: [Rational, string][] = []): CheckResult => {
  const v = checkNumber(raw, want.toNumber(), { places: 1 });
  if (v === 'exact' || v === 'rounded') return { ok: true };
  for (const [r, note] of slips) if (checkNumber(raw, r.toNumber()) === 'exact') return { ok: false, feedback: note };
  if (v === 'invalid') return { ok: false, feedback: 'Type the angle in degrees, like 46.' };
  return numberFeedback(v);
};
const lengthCheck = (raw: string, want: Rational, slips: [Rational, string][] = []): CheckResult => {
  const v = checkNumber(raw, want.toNumber(), { places: 2 });
  if (v === 'exact' || v === 'rounded') return { ok: true };
  for (const [r, note] of slips) if (checkNumber(raw, r.toNumber()) === 'exact') return { ok: false, feedback: note };
  return numberFeedback(v);
};
const plainLin = (p: Poly, v: string) =>
  fmtPoly(p, v)
    .replace(/\{(-?\d+)\/(\d+)\}/g, '$1/$2')
    .replace(/-/g, '−');

export function buildIsoscelesLesson(r: IsoResult): LessonDecision[] {
  const { v } = r;
  const T = v.join('');
  const S = (i: number) => isoSide(v, i);
  const vn = r.variable ?? 'x';
  const out: LessonDecision[] = [];

  if (r.marked === 'all') {
    out.push({
      id: 'rule',
      teach: 'An **equilateral** triangle has all three sides congruent. Congruent sides have congruent angles across from them (the **base angles theorem**), so all three angles match too, and three equal angles that add up to 180° are **60° each**.',
      why: `All three sides of △${T} are marked, so every side is the same length and every angle is 60°.`,
      answer: 'all',
      prompt: `All three sides of △${T} are marked congruent. What does that tell you?`,
      input: {
        kind: 'choice',
        options: [
          { id: 'two', label: 'Two sides match; the third is different' },
          { id: 'all', label: 'Every side matches, and every angle is 60°' },
          { id: 'right', label: 'It has a right angle' },
        ],
      },
      hints: ['Three congruent sides means three congruent angles, sharing 180°.'],
      after: `${S(2)} = ${S(0)} = ${S(1)},  m∠${v[0]} = m∠${v[1]} = m∠${v[2]} = 60°`,
      check: (id) => (id === 'all' ? { ok: true } : { ok: false, feedback: id === 'two' ? 'That’s isosceles. Here all three sides are marked.' : 'Its angles are all 60°, so none of them is 90°.' }),
    });
  } else {
    const [q, rr] = r.pair!;
    const p = r.apex!;
    const sidePairs: [number, number][] = [
      [p, q],
      [q, rr],
      [p, rr],
    ];
    if (r.uses.sides && r.marked === 'angles')
      out.push({
        id: 'ruleSides',
        teach: 'Congruent angles have congruent sides **across from** them: the converse of the **base angles theorem**. The side across from an angle is the one that doesn’t touch it.',
        why: `${S(q)} doesn’t touch ∠${v[q]}, and ${S(rr)} doesn’t touch ∠${v[rr]}, so ${S(q)} ≅ ${S(rr)}. ${S(p)} runs between the marked angles: it’s the base, and it can be any length.`,
        answer: 'legs',
        prompt: `∠${v[q]} and ∠${v[rr]} are marked congruent. Which two sides must be congruent?`,
        input: { kind: 'choice', options: sidePairs.map(([a, b]) => ({ id: a === q && b === rr ? 'legs' : `${a}${b}`, label: `$${sidesInOrder(v, [a, b], '$ and $')}$` })) },
        hints: [`Across from ∠${v[q]} means the side that doesn’t touch ${v[q]}.`],
        after: `${S(q)} = ${S(rr)}`,
        check: (id) => (id === 'legs' ? { ok: true } : { ok: false, feedback: `${S(p)} touches both marked angles: it’s the base. Use the sides across from the marked angles.` }),
      });
    if (r.uses.sides && r.marked === 'sides')
      out.push({
        id: 'ruleSides',
        teach: 'An isosceles triangle’s two congruent sides are its **legs**. The third side is the **base**, and it can be any length.',
        why: `${S(q)} and ${S(rr)} are the marked legs, so ${S(p)} is the base. It isn’t tied to the legs.`,
        answer: `s${p}`,
        prompt: `${sidesInOrder(v, [q, rr])} are marked congruent. Which side is the base?`,
        input: { kind: 'choice', options: ISO_SIDE_ORDER.map((i) => ({ id: `s${i}`, label: `$${S(i)}$` })) },
        hints: ['The base is the side without a tick mark.'],
        after: `${S(q)} = ${S(rr)},  base ${S(p)}`,
        check: (id) => (id === `s${p}` ? { ok: true } : { ok: false, feedback: `${S(Number(id.slice(1)))} is one of the marked legs.` }),
      });
    if (r.uses.angles && r.marked === 'sides')
      out.push({
        id: 'ruleAngles',
        teach: 'The **base angles theorem**: if two sides of a triangle are congruent, the angles **across from** them are congruent. Those are the **base angles**, at the two ends of the third side.',
        why: `∠${v[q]} is across from ${S(q)}, and ∠${v[rr]} is across from ${S(rr)}, so ∠${v[q]} ≅ ∠${v[rr]}. ∠${v[p]}, where the marked sides meet, is the vertex angle.`,
        answer: 'base',
        prompt: `${sidesInOrder(v, [q, rr])} are marked congruent. Which two angles must be congruent?`,
        input: { kind: 'choice', options: sidePairs.map(([a, b]) => ({ id: a === q && b === rr ? 'base' : `${a}${b}`, label: `$∠${v[Math.min(a, b)]}$ and $∠${v[Math.max(a, b)]}$` })) },
        hints: [`Across from ${S(q)} means the corner it doesn’t touch.`],
        after: `m∠${v[q]} = m∠${v[rr]}`,
        check: (id) => (id === 'base' ? { ok: true } : { ok: false, feedback: `∠${v[p]} sits between the two marked sides: it’s the vertex angle, and it can be different. The matching angles are across from the marked sides.` }),
      });
    if (r.uses.angles && r.marked === 'angles')
      out.push({
        id: 'ruleAngles',
        teach: 'The two congruent angles of an isosceles triangle are its **base angles**. The third, the **vertex angle**, can be different, and all three still add up to 180°.',
        why: `∠${v[q]} and ∠${v[rr]} are the marked pair, the base angles, so ∠${v[p]} is the vertex angle.`,
        answer: `a${p}`,
        prompt: `∠${v[q]} and ∠${v[rr]} are marked congruent. Which angle is the vertex angle, the one that can be different?`,
        input: { kind: 'choice', options: [0, 1, 2].map((i) => ({ id: `a${i}`, label: `$∠${v[i]}$` })) },
        hints: ['It’s the angle without an arc.'],
        after: `m∠${v[q]} = m∠${v[rr]},  vertex ∠${v[p]}`,
        check: (id) => (id === `a${p}` ? { ok: true } : { ok: false, feedback: `∠${v[Number(id.slice(1))]} is one of the marked pair.` }),
      });
  }

  if (r.x && r.xEq) {
    const e = r.xEq;
    const f = (p: Poly) => fmtPoly(p, vn);
    const options: { id: string; label: string }[] = [{ id: 'right', label: `$${e.text}$` }];
    const notes: Record<string, string> = {};
    if (e.kind === 'sum') {
      const [b, tw] = [e.i, e.j];
      const p = r.apex!;
      if (b !== undefined && tw !== undefined) {
        options.push({ id: 'once', label: `$${f(r.angExpr[b] ?? [Rational.ZERO])} + ${f(r.angExpr[p] ?? [Rational.ZERO])} = 180$` });
        notes.once = `That’s only two of the three angles. ∠${v[tw]} is ${f(r.angExpr[b]!)} too.`;
      }
      const base = e.i ?? r.pair![0];
      if (r.angExpr[base] && r.angExpr[p]) {
        options.push({ id: 'equal', label: `$${f(r.angExpr[base]!)} = ${f(r.angExpr[p]!)}$` });
        notes.equal = `∠${v[p]} is the vertex angle: it isn’t one of the matching pair.`;
      } else {
        options.push({ id: 'ninety', label: `$${e.text.replace(/= 180$/, '= 90')}$` });
        notes.ninety = 'A triangle’s angles add up to 180°.';
      }
    } else if (e.kind === 'equiAngle') {
      options.push({ id: 'ninety', label: `$${f(e.lhs)} = 90$` }, { id: 'one80', label: `$${f(e.lhs)} = 180$` });
      notes.ninety = 'An equilateral triangle has no right angle: each angle is 60°.';
      notes.one80 = '180° is all three angles together. Each one is a third of that.';
    } else {
      const angle = e.kind === 'equalAngles';
      options.push({ id: 'sum', label: `$${f(e.lhs)} + ${f(e.rhs)} = 180$` }, { id: 'double', label: `$${f(e.lhs)} = 2(${f(e.rhs)})$` });
      notes.sum = angle ? 'Those two aren’t a straight line. They’re congruent: set them equal.' : '180 is for angles. Congruent sides are just equal.';
      notes.double = 'Congruent means equal, not double.';
    }
    // Keep the right one from always being first.
    const shown = [options[1], options[0], ...options.slice(2)].filter(Boolean);
    out.push({
      id: 'setup',
      teach:
        e.kind === 'sum'
          ? 'Every triangle’s angles add up to 180°. Write each angle as its expression; the matching base angle uses the same one.'
          : e.kind === 'equiAngle'
            ? 'Each angle of an equilateral triangle is 60°, so set the expression equal to 60.'
            : e.kind === 'equalAngles'
              ? 'The marked angles are equal, so set their expressions equal to each other.'
              : 'Congruent sides have the same length, so set their expressions equal.',
      why: `${setupTitle(e, v)}: $${e.text}$.`,
      answer: 'right',
      prompt: 'Which equation fits?',
      input: { kind: 'choice', options: shown },
      hints: [e.kind === 'sum' ? 'Add all three angles, counting the matching one twice.' : 'Congruent means equal.'],
      after: e.text,
      check: (id) => (id === 'right' ? { ok: true } : { ok: false, feedback: notes[id] ?? 'Not that one.' }),
    });
    const d = subPoly(e.lhs, e.rhs);
    const a = coef(d, 1);
    const b = coef(d, 0).neg();
    out.push({
      id: 'x',
      teach: `Collect the ${vn} terms on one side and the numbers on the other, then divide.`,
      why: `${plainLin(e.lhs, vn)} = ${plainLin(e.rhs, vn)}, so ${plainLin([Rational.ZERO, a], vn)} = ${numText(b)} and ${vn} = ${numText(r.x)}.`,
      answer: numText(r.x).replace('−', '-'),
      prompt: `Solve for $${vn}$.`,
      context: e.text,
      input: { kind: 'number', label: vn },
      helper: 'calculator',
      calc: a.isOne() ? undefined : `${calcNum(b)} ÷ ${calcNum(a)}`,
      hints: [`Simplify to ${plainLin([Rational.ZERO, a], vn)} = ${numText(b)}.`],
      after: `${vn} = ${fmtR(r.x)}`,
      check: (raw) => lengthCheck(raw, r.x!),
    });
  }

  const w = r.want;
  if (w.kind === 'x') return out;
  const slips: [Rational, string][] = [];
  if (r.x) slips.push([r.x, `That’s ${vn}. Put it back in to get the ${w.kind === 'angle' ? 'angle' : 'length'}.`]);
  let teach: string;
  let context: Markup | undefined;
  let calc: string | undefined;
  if (w.kind === 'side') {
    const i = w.i;
    const from = r.sideFrom[i];
    const j = r.sideSrc[i];
    teach =
      from === 'typed'
        ? `Put ${vn} back into the expression for ${S(i)}. The question wants the length, not ${vn}.`
        : from === 'equi'
          ? 'Every side of an equilateral triangle is the same length.'
          : `${S(i)} is congruent to ${S(j!)}, so it’s the same length.`;
    if (r.apex !== null && i !== r.apex && r.sides[r.apex]) slips.push([r.sides[r.apex]!, `That’s ${S(r.apex)}, the base. ${S(i)} matches ${S(j ?? i)}.`]);
  } else if (w.kind === 'angle') {
    const i = w.i;
    const from = r.angFrom[i];
    const p = r.apex;
    if (from === 'sum') {
      const others = [0, 1, 2].filter((k) => k !== i);
      teach = 'The three angles add up to 180°: take the two you know away from 180°.';
      context = `m∠${v[i]} = 180° − ${others.map((k) => deg(r.angles[k]!)).join(' − ')}`;
      calc = `180 − ${others.map((k) => calcNum(r.angles[k]!)).join(' − ')}`;
      if (p === i) slips.push([ONE80.sub(r.angles[others[0]]!), 'That only takes away one base angle. There are two.']);
    } else if (from === 'halves') {
      teach = 'Take the vertex angle away from 180°. The two base angles are equal, so they share what’s left in half.';
      context = `m∠${v[i]} = (180° − ${deg(r.angles[p!]!)}) ÷ 2`;
      calc = `(180 − ${calcNum(r.angles[p!]!)}) ÷ 2`;
      slips.push([ONE80.sub(r.angles[p!]!), 'That’s both base angles together. Split it in half.']);
    } else if (from === 'mirror') {
      teach = `∠${v[i]} is congruent to ∠${v[r.angSrc[i]!]}, so it has the same measure.`;
      if (p !== null && r.angles[p] && p !== i) slips.push([r.angles[p]!, `That’s ∠${v[p]}, the vertex angle. ∠${v[i]} matches ∠${v[r.angSrc[i]!]}.`]);
    } else if (from === 'equi') teach = 'Every angle of an equilateral triangle is 60°.';
    else teach = `Put ${vn} back into the expression for ∠${v[i]}. The question wants the angle, not ${vn}.`;
  } else {
    teach = 'Perimeter is the distance all the way around: add all three sides, both legs included.';
    context = ISO_SIDE_ORDER.map((i) => numM(r.sides[i]!)).join(' + ');
    calc = ISO_SIDE_ORDER.map((i) => calcNum(r.sides[i]!)).join(' + ');
    if (r.pair) slips.push([r.value.sub(r.sides[r.pair[0]]!), 'That’s only two sides. Both legs count.']);
  }
  const angle = w.kind === 'angle';
  out.push({
    id: 'value',
    teach,
    why: `${r.answerPlain}.`,
    answer: numText(r.value).replace('−', '-'),
    prompt: w.kind === 'perimeter' ? `What is the perimeter of △${T}?` : `What is $${r.wantName}$?`,
    context,
    input: { kind: 'number', label: w.kind === 'perimeter' ? 'P' : r.wantName },
    helper: 'calculator',
    calc,
    hints: [teach],
    after: r.answer,
    check: (raw) => (angle ? angleCheck(raw, r.value, slips) : lengthCheck(raw, r.value, slips)),
  });
  return out;
}

// ─── Figure shape ───────────────────────────────────────────────────

/** How to draw the triangle: corner letters, which corner is on top, and the base angle (degrees). */
export function isoShape(inputs: Inputs): { v: Tri<string>; apex: number; base: number; marked: IsoMarked; pair: [number, number] | null } {
  const c = readCorners(inputs);
  const v: Tri<string> = c.ok ? c.v : ['A', 'B', 'C'];
  const marked = readMarked(inputs);
  const read = marked === 'all' ? null : readPair(v, marked, inputs.same);
  const pair = read && 'pair' in read ? read.pair : null;
  const apex = pair ? 3 - pair[0] - pair[1] : 0;
  let base = marked === 'all' ? 60 : 64;
  const a = marked === 'all' ? null : analyze(inputs);
  if (a && !('kind' in a) && pair) {
    const b = a.angles[pair[0]];
    const leg = a.sides[pair[0]];
    const bs = a.sides[apex];
    if (b) base = b.toNumber();
    else if (leg && bs && bs.toNumber() < 2 * leg.toNumber()) base = (Math.acos(bs.toNumber() / 2 / leg.toNumber()) * 180) / Math.PI;
  }
  return { v, apex, base: Math.min(76, Math.max(22, base)), marked, pair };
}
