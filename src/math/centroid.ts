import { Rational } from './rational';
import { fmtR, fmtRParen, type Markup } from './markup';
import { degree, evalPolyExact, parsePoly, scalePoly, type Poly } from './poly';
import type { Step } from './steps';
import type { CheckResult, LessonDecision } from './lessons';
import { parseAnswer } from './answers';
import { checkNumber, plainR } from './surd';
import { calcNum } from './calcExpr';
import { numberFeedback } from './geometry';
import { buildLinearEqLesson, solveLinearEq, type LinEqResult } from './linearEq';

/**
 * Centroids. A triangle's three medians (each from a corner to the midpoint of
 * the side across from it) cross at one point, the centroid. Two facts:
 *
 * - On a coordinate grid it's the average of the corners:
 *   G = ((x₁ + x₂ + x₃)/3, (y₁ + y₂ + y₃)/3). Run backwards, that finds a
 *   missing corner from the centroid and the other two.
 * - It sits two-thirds of the way along every median from the corner, so it
 *   splits the median 2 : 1. With V the corner and M the midpoint across from
 *   it: VG = 2·GM, VM = 3·GM, VG = ⅔·VM. Lengths can be numbers or expressions
 *   in x.
 */

export type CentroidMode = 'coords' | 'median';
/** The median's three pieces: corner to centroid, centroid to midpoint, the whole median. */
export type MedianPart = 'vg' | 'gm' | 'vm';
export const MEDIAN_PARTS: MedianPart[] = ['vg', 'gm', 'vm'];

export const CENTROID_EMPTY: Record<string, string> = {
  mode: 'coords',
  tri: '',
  cen: '',
  mid: '',
  p1x: '',
  p1y: '',
  p2x: '',
  p2y: '',
  p3x: '',
  p3y: '',
  gx: '',
  gy: '',
  vg: '',
  gm: '',
  vm: '',
  find: '',
};

type Inputs = Record<string, string>;
type Tri<T> = [T, T, T];
export type Pt = [Rational, Rational];

/** How many GM's long each piece is. */
const UNITS: Record<MedianPart, number> = { vg: 2, gm: 1, vm: 3 };
const ZERO = Rational.of(0);
const THREE = Rational.of(3);

export const readCentroidMode = (inputs: Inputs): CentroidMode => (inputs.mode === 'median' ? 'median' : 'coords');

const oneLetter = (raw: string | undefined) => (raw ?? '').replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase();

/** The letters: corners (typed, three different, else A, B, C), the centroid (else G) and the median's midpoint (else D). */
export function centroidLetters(inputs: Inputs): { v: Tri<string>; g: string; m: string } {
  const t = (inputs.tri ?? '').replace(/triangle|△|Δ/gi, '').replace(/[^A-Za-z]/g, '').toUpperCase();
  const v: Tri<string> = t.length === 3 && new Set(t).size === 3 ? [t[0], t[1], t[2]] : ['A', 'B', 'C'];
  const free = (want: string, spare: string, taken: string[]) => (want && !taken.includes(want) ? want : [...spare].find((c) => !taken.includes(c))!);
  const g = free(oneLetter(inputs.cen), 'GPOQ', v);
  const m = free(oneLetter(inputs.mid), 'DMEFNK', [...v, g]);
  return { v, g, m };
}

/** "AG", "GD", "AD" for the median from the first corner. */
export function partName(part: MedianPart, l: { v: Tri<string>; g: string; m: string }): string {
  return part === 'vg' ? `${l.v[0]}${l.g}` : part === 'gm' ? `${l.g}${l.m}` : `${l.v[0]}${l.m}`;
}

const pt = (p: Pt): Markup => `(${fmtR(p[0])}, ${fmtR(p[1])})`;
const ptPlain = (p: Pt) => `(${plainR(p[0])}, ${plainR(p[1])})`;
export const midpoint = (a: Pt, b: Pt): Pt => [a[0].add(b[0]).div(Rational.of(2)), a[1].add(b[1]).div(Rational.of(2))];

// ─── Results ───────────────────────────────────────────────────────

interface Shared {
  kind: 'ok';
  v: Tri<string>;
  g: string;
  m: string;
  steps: Step[];
  answer: Markup;
  answerPlain: string;
}

export type CoordAsked = { kind: 'centroid' } | { kind: 'vertex'; i: number } | { kind: 'check'; fits: boolean };

export type CoordResult = Shared & {
  mode: 'coords';
  /** All three corners, the missing one found. */
  pts: Tri<Pt>;
  /** The centroid: worked out, or as given when checking. */
  G: Pt;
  /** Where the corners actually put it, when checking a given centroid. */
  real: Pt;
  asked: CoordAsked;
  /** The midpoint of the side across from each corner, where its median ends. */
  mids: Tri<Pt>;
};

export type MedianResult = Shared & {
  mode: 'median';
  variable?: string;
  x?: Rational;
  lin: Extract<LinEqResult, { kind: 'one' }> | null;
  /** Each piece's length by the end. */
  len: Record<MedianPart, Rational>;
  /** What was typed for each piece ('' for blank). */
  typed: Record<MedianPart, string>;
  withX: Record<MedianPart, boolean>;
  /** The pieces worked out (blank to begin with), and the one the question wants, if it said. */
  found: MedianPart[];
  find: MedianPart | 'x' | null;
  /** Which two pieces the equation came from, with x. */
  pair: [MedianPart, MedianPart] | null;
  /** Every length given was already right (nothing to find). */
  check: boolean;
};

export type CentroidResult = CoordResult | MedianResult | { kind: 'error'; message: string; field?: string };

export function solveCentroid(inputs: Inputs): CentroidResult {
  return readCentroidMode(inputs) === 'median' ? solveMedian(inputs) : solveCoords(inputs);
}

// ─── Coordinates ───────────────────────────────────────────────────

const POINTS = ['p1', 'p2', 'p3', 'g'] as const;

function readPoint(inputs: Inputs, key: string, name: string): { ok: true; p: Pt | null } | { ok: false; message: string; field: string } {
  const rx = (inputs[`${key}x`] ?? '').trim();
  const ry = (inputs[`${key}y`] ?? '').trim();
  if (!rx && !ry) return { ok: true, p: null };
  if (!rx || !ry) return { ok: false, message: `${name} needs both coordinates (or neither, to find it).`, field: `${key}${rx ? 'y' : 'x'}` };
  const x = Rational.parse(rx.replace(/[−–]/g, '-'));
  if (!x) return { ok: false, message: `${name}'s x should be a number, like 3, −2.5 or 1/2.`, field: `${key}x` };
  const y = Rational.parse(ry.replace(/[−–]/g, '-'));
  if (!y) return { ok: false, message: `${name}'s y should be a number, like 3, −2.5 or 1/2.`, field: `${key}y` };
  return { ok: true, p: [x, y] };
}

const collinear = (a: Pt, b: Pt, c: Pt) => b[0].sub(a[0]).mul(c[1].sub(a[1])).sub(b[1].sub(a[1]).mul(c[0].sub(a[0]))).isZero();
const sum3 = (a: Rational, b: Rational, c: Rational) => a.add(b).add(c);
const plus = (xs: Rational[]) => xs.map((x, i) => (i ? fmtRParen(x) : fmtR(x))).join(' + ');

function solveCoords(inputs: Inputs): CentroidResult {
  const L = centroidLetters(inputs);
  const { v, g } = L;
  const names = [...v, g];
  const read: (Pt | null)[] = [];
  for (const [i, key] of POINTS.entries()) {
    const r = readPoint(inputs, key, i < 3 ? `Corner ${names[i]}` : `The centroid ${g}`);
    // With all three corners there, half a centroid (one box left, or a reading that kept only
    // one coordinate) is just the centroid to find.
    if (!r.ok && i === 3 && read.every(Boolean) && !(inputs.gx ?? '').trim() !== !(inputs.gy ?? '').trim()) {
      read.push(null);
      continue;
    }
    if (!r.ok) return { kind: 'error', message: r.message, field: r.field };
    read.push(r.p);
  }
  const blanks = read.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
  if (blanks.length > 1) {
    const which = blanks.map((i) => names[i]).join(' and ');
    return { kind: 'error', message: `Give three of the four points (the corners and the centroid) to find the fourth. ${which} are empty.`, field: `${POINTS[blanks[0]]}x` };
  }
  const steps: Step[] = [];
  const rule: Step = {
    id: 'rule',
    title: 'The centroid is the average of the three corners',
    eq: `${g} = ({x_1 + x_2 + x_3/3}, {y_1 + y_2 + y_3/3})`,
    lesson: 'rule',
  };
  steps.push(rule);
  let asked: CoordAsked;
  let pts: Tri<Pt>;
  let G: Pt;
  let real: Pt;

  if (blanks.length === 0 || blanks[0] === 3) {
    pts = read.slice(0, 3) as Tri<Pt>;
    const sx = sum3(pts[0][0], pts[1][0], pts[2][0]);
    const sy = sum3(pts[0][1], pts[1][1], pts[2][1]);
    real = [sx.div(THREE), sy.div(THREE)];
    steps.push(
      { id: 'sumx', title: 'Add the x-coordinates', eq: `${plus(pts.map((p) => p[0]))} = ${fmtR(sx)}`, lesson: 'sumx' },
      { id: 'gx', title: 'Divide by 3', eq: `x = {${fmtR(sx)}/3} = ${fmtR(real[0])}`, lesson: 'gx' },
      { id: 'sumy', title: 'Add the y-coordinates', eq: `${plus(pts.map((p) => p[1]))} = ${fmtR(sy)}`, lesson: 'sumy' },
      { id: 'gy', title: 'Divide by 3', eq: `y = {${fmtR(sy)}/3} = ${fmtR(real[1])}`, lesson: 'gy' },
    );
    if (blanks.length === 0) {
      G = read[3]!;
      const fits = G[0].equals(real[0]) && G[1].equals(real[1]);
      asked = { kind: 'check', fits };
      steps.push({ id: 'check', title: fits ? 'It matches' : "It doesn't match", eq: `${g}${pt(real)}`, note: fits ? `${g}${ptPlain(G)} is the centroid.` : `The centroid is at ${ptPlain(real)}, not ${ptPlain(G)}.` });
    } else {
      G = real;
      asked = { kind: 'centroid' };
    }
  } else {
    // A missing corner: the centroid's coordinates times 3 are the corners' totals.
    const i = blanks[0];
    G = read[3]!;
    const known = [0, 1, 2].filter((k) => k !== i).map((k) => read[k]!);
    const tx = G[0].mul(THREE);
    const ty = G[1].mul(THREE);
    const missing: Pt = [tx.sub(known[0][0]).sub(known[1][0]), ty.sub(known[0][1]).sub(known[1][1])];
    pts = [0, 1, 2].map((k) => (k === i ? missing : read[k]!)) as Tri<Pt>;
    real = G;
    const vi = v[i];
    steps.push(
      { id: 'xtotal', title: `The three x-coordinates add up to 3 times ${g}'s x`, eq: `3 · ${fmtRParen(G[0])} = ${fmtR(tx)}`, lesson: 'xtotal' },
      { id: 'xmiss', title: `Take away the two x's you know`, eq: `x = ${fmtR(tx)} - ${fmtRParen(known[0][0])} - ${fmtRParen(known[1][0])} = ${fmtR(missing[0])}`, lesson: 'xmiss' },
      { id: 'ytotal', title: `The three y-coordinates add up to 3 times ${g}'s y`, eq: `3 · ${fmtRParen(G[1])} = ${fmtR(ty)}`, lesson: 'ytotal' },
      { id: 'ymiss', title: `Take away the two y's you know`, eq: `y = ${fmtR(ty)} - ${fmtRParen(known[0][1])} - ${fmtRParen(known[1][1])} = ${fmtR(missing[1])}`, lesson: 'ymiss' },
      {
        id: 'check',
        title: 'Check',
        eq: `({${plus(pts.map((p) => p[0]))}/3}, {${plus(pts.map((p) => p[1]))}/3}) = ${pt(G)}`,
        note: `With ${vi}${ptPlain(missing)}, the corners average to ${g}.`,
      },
    );
    asked = { kind: 'vertex', i };
  }
  if (collinear(...pts)) return { kind: 'error', message: `Those corners lie on one straight line, so they don't make a triangle.`, field: blanks[0] !== undefined && blanks[0] < 3 ? `gx` : 'p3x' };
  const mids: Tri<Pt> = [midpoint(pts[1], pts[2]), midpoint(pts[0], pts[2]), midpoint(pts[0], pts[1])];
  const answer =
    asked.kind === 'centroid' ? `${g}${pt(G)}` : asked.kind === 'vertex' ? `${v[asked.i]}${pt(pts[asked.i])}` : asked.fits ? `"Yes: ${g} is the centroid"` : `"No: the centroid is" ${pt(real)}`;
  const answerPlain =
    asked.kind === 'centroid' ? `${g}${ptPlain(G)}` : asked.kind === 'vertex' ? `${v[asked.i]}${ptPlain(pts[asked.i])}` : asked.fits ? `Yes, ${g} is the centroid` : `No, the centroid is ${ptPlain(real)}`;
  return { kind: 'ok', mode: 'coords', ...L, pts, G, real, asked, mids, steps, answer, answerPlain };
}

// ─── Medians ───────────────────────────────────────────────────────

type Read = { ok: true; expr: Poly | null; text: string; variable?: string } | { ok: false; message: string; field: string };

function readLength(raw: string | undefined, label: string, field: string): Read {
  const text = (raw ?? '').trim();
  if (!text) return { ok: true, expr: null, text };
  const p = parsePoly(text);
  if (!p.ok || p.value.isEquation) return { ok: false, message: `${label} should be a length, like 12, or an expression like 3x + 2.`, field };
  const d = degree(p.value.poly);
  if (d > 1) return { ok: false, message: `${label} can only use ${p.value.variable} to the first power, like 3${p.value.variable} + 2.`, field };
  return { ok: true, expr: p.value.poly, text, variable: d === 1 ? p.value.variable : undefined };
}

/** An expression for a product: wrapped in brackets when it has more than one term. */
const wrap = (t: string) => (/[+\-−]/.test(t.replace(/^[-−]/, '')) ? `(${t})` : t);
const typedM = (t: string): Markup => t.replace(/[−–]/g, '-').replace(/\s+/g, ' ');
const putIn = (t: string, v: string, x: Rational) => typedM(t).replace(new RegExp(v, 'g'), `(${fmtR(x)})`);

/** The 2 : 1 fact for two pieces, as an equation that keeps whole numbers: VG = 2·GM, VM = 3·GM, 3·VG = 2·VM. */
function relation(a: MedianPart, b: MedianPart): { left: MedianPart; right: MedianPart; kl: number; kr: number } {
  const [p, q] = UNITS[a] > UNITS[b] ? [a, b] : [b, a];
  // p is the longer piece: p·UNITS[q] = q·UNITS[p]
  return UNITS[q] === 1 ? { left: p, right: q, kl: 1, kr: UNITS[p] } : { left: p, right: q, kl: UNITS[q], kr: UNITS[p] };
}

const RATIO_TITLE: Record<string, string> = {
  'vg,gm': 'The centroid splits the median 2 : 1, so the corner piece is twice the other',
  'vm,gm': 'The whole median is 3 times the short piece',
  'vm,vg': 'The corner piece is ⅔ of the whole median',
};

function solveMedian(inputs: Inputs): CentroidResult {
  const L = centroidLetters(inputs);
  const nm = (p: MedianPart) => partName(p, L);
  const reads: Record<MedianPart, Read> = {
    vg: readLength(inputs.vg, nm('vg'), 'vg'),
    gm: readLength(inputs.gm, nm('gm'), 'gm'),
    vm: readLength(inputs.vm, nm('vm'), 'vm'),
  };
  for (const p of MEDIAN_PARTS) {
    const r = reads[p];
    if (!r.ok) return { kind: 'error', message: r.message, field: r.field };
  }
  const ok = reads as Record<MedianPart, Extract<Read, { ok: true }>>;
  const E = { vg: ok.vg.expr, gm: ok.gm.expr, vm: ok.vm.expr };
  const typed = { vg: ok.vg.text, gm: ok.gm.text, vm: ok.vm.text };
  const given = MEDIAN_PARTS.filter((p) => E[p]);
  const vars = [...new Set(MEDIAN_PARTS.map((p) => ok[p].variable).filter(Boolean))] as string[];
  if (vars.length > 1) return { kind: 'error', message: `Use one letter for the unknown: I see ${vars.join(' and ')}.` };
  const variable = vars[0];
  if (!given.length) return { kind: 'error', message: `Give at least one length along the median: ${nm('vg')}, ${nm('gm')} or the whole of ${nm('vm')}.`, field: 'vg' };
  const findRaw = (inputs.find ?? '').trim().toLowerCase();
  const steps: Step[] = [];
  let x: Rational | undefined;
  let lin: Extract<LinEqResult, { kind: 'one' }> | null = null;
  let pair: [MedianPart, MedianPart] | null = null;

  if (variable) {
    if (given.length < 2) return { kind: 'error', message: `With ${variable} in a length, give two of the three: then the 2 : 1 split makes an equation.`, field: MEDIAN_PARTS.find((p) => !E[p]) };
    // With all three, use two that have the unknown in them (the short pieces first); the third is the check.
    const hasX = (p: MedianPart) => !!ok[p].variable;
    const PAIRS: [MedianPart, MedianPart][] = [['vg', 'gm'], ['gm', 'vm'], ['vg', 'vm']];
    const two = given.length === 3 ? PAIRS.find(([a, b]) => hasX(a) || hasX(b))! : (given as [MedianPart, MedianPart]);
    pair = two;
    const rel = relation(two[0], two[1]);
    const side = (p: MedianPart, k: number) => ({ poly: k === 1 ? E[p]! : scalePoly(E[p]!, Rational.of(k)), text: k === 1 ? typed[p] : `${k}(${typed[p]})`, shown: k === 1 ? typedM(typed[p]) : `${k}${wrap(typedM(typed[p]))}` });
    const l = side(rel.left, rel.kl);
    const r = side(rel.right, rel.kr);
    const key = [rel.left, rel.right].join(',');
    const named = `${rel.kl === 1 ? '' : `${rel.kl} · `}${nm(rel.left)} = ${rel.kr} · ${nm(rel.right)}`;
    steps.push({ id: 'rule', title: `${RATIO_TITLE[key]}: ${named}`, eq: `${l.shown} = ${r.shown}`, lesson: 'ratio' });
    const s = solveLinearEq({ left: l.poly, right: r.poly, variable, leftText: l.text, rightText: r.text });
    if (s.kind === 'error') return { kind: 'error', message: s.message };
    if (s.kind !== 'one') return { kind: 'error', message: `The ${variable}'s cancel out, so ${s.kind === 'none' ? `no value of ${variable} works` : `${variable} could be anything`}. Check the expressions.` };
    lin = s;
    x = s.x;
    steps.push(...s.steps.filter((st) => st.id !== 'check'));
  }

  // Every piece from the short one, GM.
  const at = (p: MedianPart) => (E[p] ? evalPolyExact(E[p]!, x ?? ZERO) : null);
  const vals = { vg: at('vg'), gm: at('gm'), vm: at('vm') };
  const base = given.map((p) => vals[p]!.div(Rational.of(UNITS[p])));
  const unit = base[0];
  for (const p of MEDIAN_PARTS) {
    const val = vals[p];
    if (val && val.sign() <= 0) return { kind: 'error', message: `That makes ${nm(p)} = ${plainR(val)}, and a length has to be more than 0. Check the ${variable ? 'expressions' : 'numbers'}.`, field: p };
  }
  if (!variable && base.some((u) => !u.equals(unit))) {
    const [a, b] = given;
    const rel = relation(a, b);
    return { kind: 'error', message: `These don't fit the 2 : 1 split: ${rel.kl === 1 ? '' : `${rel.kl}·`}${nm(rel.left)} should equal ${rel.kr}·${nm(rel.right)}. Leave blank the one to find.`, field: given[given.length - 1] };
  }
  const len = { vg: unit.mul(Rational.of(2)), gm: unit, vm: unit.mul(THREE) };
  if (variable && given.length === 3) {
    const off = given.find((p) => !vals[p]!.equals(len[p]));
    if (off) return { kind: 'error', message: `With ${variable} = ${plainR(x!)}, ${nm(off)} comes out ${plainR(vals[off]!)}, but the 2 : 1 split needs ${plainR(len[off])}. Check the expressions.`, field: off };
  }
  const found = MEDIAN_PARTS.filter((p) => !E[p]);
  const findPart = (MEDIAN_PARTS as string[]).includes(findRaw) ? (findRaw as MedianPart) : findRaw === 'x' || findRaw === variable ? 'x' : null;

  if (variable && x) {
    const shown = given.map((p) => `${nm(p)} = ${ok[p].variable ? `${putIn(typed[p], variable, x)} = ` : ''}${fmtR(len[p])}`);
    steps.push({ id: 'each', title: `Put ${variable} = ${fmtR(x)} back into each length`, eq: shown.join(',  '), lesson: 'seg' });
  } else {
    steps.push({ id: 'rule', title: 'The centroid splits each median 2 : 1, measured from the corner', eq: `${nm('vg')} = 2 · ${nm('gm')},   ${nm('vm')} = 3 · ${nm('gm')}`, lesson: 'ratio' });
  }
  // Work out each blank piece from the one given.
  const from = given[0];
  for (const p of found) {
    const id = `find-${p}`;
    const k = Rational.of(UNITS[p]).div(Rational.of(UNITS[from]));
    const how =
      p === 'vm' && given.includes('vg') && given.includes('gm')
        ? { title: `The whole median is the two pieces together`, eq: `${nm('vm')} = ${fmtR(len.vg)} + ${fmtR(len.gm)} = ${fmtR(len.vm)}` }
        : k.isInteger()
          ? { title: `${nm(p)} is ${plainR(k)} times ${nm(from)}`, eq: `${nm(p)} = ${plainR(k)} · ${fmtR(len[from])} = ${fmtR(len[p])}` }
          : { title: `${nm(p)} is ${k.toString()} of ${nm(from)}`, eq: `${nm(p)} = {${k.n}/${k.d}} · ${fmtR(len[from])} = ${fmtR(len[p])}` };
    steps.push({ id, title: how.title, eq: how.eq, lesson: id });
  }
  const check = !variable && !found.length;
  if (check) steps.push({ id: 'check', title: 'They fit', eq: `${fmtR(len.vg)} = 2 · ${fmtR(len.gm)}`, note: 'The corner piece is twice the other, and the two make the whole median.' });
  else if (variable) steps.push({ id: 'check', title: 'Check', eq: `${fmtR(len.vg)} = 2 · ${fmtR(len.gm)},   ${fmtR(len.vg)} + ${fmtR(len.gm)} = ${fmtR(len.vm)}`, note: 'The corner piece is twice the other.' });

  const showParts = findPart && findPart !== 'x' ? [findPart] : found;
  const lens = (ps: MedianPart[], plain: boolean) => ps.map((p) => `${nm(p)} = ${plain ? plainR(len[p]) : fmtR(len[p])}`).join(plain ? ', ' : ',  ');
  const answer = variable && (!findPart || findPart === 'x') ? `${variable} = ${fmtR(x!)}` : check ? '"Yes: they split 2 : 1"' : lens(showParts, false);
  const answerPlain = variable && (!findPart || findPart === 'x') ? `${variable} = ${plainR(x!)}` : check ? 'They split 2 : 1' : lens(showParts, true);
  const withX = { vg: !!E.vg && degree(E.vg) === 1, gm: !!E.gm && degree(E.gm) === 1, vm: !!E.vm && degree(E.vm) === 1 };
  return { kind: 'ok', mode: 'median', ...L, variable, x, lin, len, typed, withX, found, find: findPart, pair, check, steps, answer, answerPlain };
}

// ─── Lesson ────────────────────────────────────────────────────────

function exact(raw: string, want: Rational): CheckResult {
  const clean = raw.replace(/[−–]/g, '-').trim();
  const a = parseAnswer(clean);
  if (a && a.kind === 'value' && a.v.equals(want)) return { ok: true };
  if (!want.isInteger()) {
    const verdict = checkNumber(clean, want.toNumber(), { places: 2 });
    if (verdict !== 'wrong' && verdict !== 'invalid') return numberFeedback(verdict);
  }
  if (!a || a.kind !== 'value') return { ok: false, feedback: 'Type a number, like 4, −2 or 7/3.' };
  return { ok: false, feedback: a.v.equals(want.neg()) ? 'Right size, check the sign.' : 'Not quite. Check the arithmetic.' };
}

const RATIO_CHOICE: LessonDecision['input'] = {
  kind: 'choice',
  options: [
    { id: '2:1', label: '2 : 1, the longer piece at the corner' },
    { id: '1:1', label: '1 : 1, right in the middle' },
    { id: '1:2', label: '1 : 2, the longer piece at the midpoint' },
  ],
};

export function buildCentroidLesson(r: CoordResult | MedianResult): LessonDecision[] {
  return r.mode === 'coords' ? coordLesson(r) : medianLesson(r);
}

function coordLesson(r: CoordResult): LessonDecision[] {
  const { g, v, pts, G } = r;
  const out: LessonDecision[] = [];
  const stepEq = (id: string) => r.steps.find((s) => s.id === id)?.eq ?? '';
  if (r.asked.kind === 'vertex') {
    const i = r.asked.i;
    const known = [0, 1, 2].filter((k) => k !== i);
    for (const [ax, k] of [
      ['x', 0],
      ['y', 1],
    ] as const) {
      const total = G[k].mul(THREE);
      const a = pts[known[0]][k];
      const b = pts[known[1]][k];
      out.push(
        {
          id: `${ax}total`,
          teach:
            ax === 'x'
              ? `${g}'s x is the average of the three corners' x's: their total divided by 3. Run that backwards: **3 times ${g}'s x** is the total.`
              : `Same again for y: 3 times ${g}'s y is what the three y's add up to.`,
          why: `3 × ${plainR(G[k])} = ${plainR(total)}.`,
          prompt: `What do the three ${ax}-coordinates add up to?`,
          input: { kind: 'number', label: `total of the ${ax}'s` },
          helper: 'calculator',
          calc: `3 × ${calcNum(G[k])}`,
          check: (raw) => exact(raw, total),
          hints: [`Multiply ${g}'s ${ax}-coordinate by 3.`, `3 × ${plainR(G[k])}`],
          after: stepEq(`${ax}total`),
          answer: total.toString(),
        },
        {
          id: `${ax}miss`,
          teach: `Two of those ${ax}'s are ${v[known[0]]}'s and ${v[known[1]]}'s. Whatever's left of the total is ${v[i]}'s.`,
          why: `${plainR(total)} − ${plainR(a)} − ${plainR(b)} = ${plainR(pts[i][k])}.`,
          prompt: `What is ${v[i]}'s ${ax}-coordinate?`,
          input: { kind: 'number', label: `${ax} of ${v[i]}` },
          helper: 'calculator',
          calc: `${calcNum(total)} − ${calcNum(a)} − ${calcNum(b)}`,
          check: (raw) => exact(raw, pts[i][k]),
          hints: [`Subtract the two ${ax}'s you know from the total.`, `${plainR(total)} − ${plainR(a)} − ${plainR(b)}`],
          after: stepEq(`${ax}miss`),
          answer: pts[i][k].toString(),
        },
      );
    }
    return out;
  }
  for (const [ax, k] of [
    ['x', 0],
    ['y', 1],
  ] as const) {
    const s = sum3(pts[0][k], pts[1][k], pts[2][k]);
    const avg = s.div(THREE);
    out.push(
      {
        id: `sum${ax}`,
        teach:
          ax === 'x'
            ? `The centroid is where the three medians cross, and it's the **balance point** of the triangle. On a grid it's simply the **average** of the corners: add up the x's and divide by 3, then the same for the y's.`
            : 'Now the same for the y-coordinates.',
        why: `${pts.map((p) => plainR(p[k])).join(' + ')} = ${plainR(s)}.`,
        prompt: `What do the three ${ax}-coordinates add up to?`,
        input: { kind: 'number', label: `total of the ${ax}'s` },
        helper: 'calculator',
        calc: pts.map((p) => calcNum(p[k])).join(' + '),
        check: (raw) => exact(raw, s),
        hints: ['Add all three, minding the signs.', pts.map((p) => plainR(p[k])).join(' + ')],
        after: stepEq(`sum${ax}`),
        answer: s.toString(),
      },
      {
        id: `g${ax}`,
        teach: 'An average of three numbers is their total divided by 3.',
        why: `${plainR(s)} ÷ 3 = ${plainR(avg)}.`,
        prompt: `So what is the centroid's ${ax}-coordinate?`,
        input: { kind: 'number', label: `${ax} of ${g}` },
        helper: 'calculator',
        calc: `${calcNum(s)} ÷ 3`,
        check: (raw) => exact(raw, avg),
        hints: ['Divide the total by 3.', `${plainR(s)} ÷ 3 (a fraction is fine)`],
        after: stepEq(`g${ax}`),
        answer: avg.toString(),
      },
    );
  }
  if (r.asked.kind === 'check') {
    const fits = r.asked.fits;
    out.push({
      id: 'fits',
      teach: `Compare that with the point given for ${g}, ${ptPlain(G)}.`,
      why: fits ? 'Both coordinates match.' : `The corners put the centroid at ${ptPlain(r.real)}.`,
      prompt: `Is ${g}${ptPlain(G)} the centroid?`,
      input: { kind: 'choice', options: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] },
      check: (id) => ((id === 'yes') === fits ? { ok: true } : { ok: false, feedback: `Compare each coordinate with the averages you found.` }),
      hints: ['Does each average match?', fits ? 'They both match.' : 'At least one is different.'],
      after: r.steps[r.steps.length - 1].eq,
      answer: fits ? 'yes' : 'no',
    });
  }
  return out;
}

function medianLesson(r: MedianResult): LessonDecision[] {
  const L = { v: r.v, g: r.g, m: r.m };
  const nm = (p: MedianPart) => partName(p, L);
  const out: LessonDecision[] = [
    {
      id: 'ratio',
      teach: `${nm('vm')} is a **median**: it runs from corner ${r.v[0]} to ${r.m}, the midpoint of the side across. The three medians cross at the **centroid**, ${r.g}, which is always **two-thirds** of the way from the corner.`,
      why: `So ${nm('vg')} is twice ${nm('gm')}: the median splits 2 : 1, and the whole of it is 3 of the short piece.`,
      prompt: `${r.g} splits the median ${nm('vm')} in what ratio, ${nm('vg')} : ${nm('gm')}?`,
      input: RATIO_CHOICE,
      check: (id) => (id === '2:1' ? { ok: true } : { ok: false, feedback: id === '1:1' ? "That would be the midpoint. The centroid is closer to the side than to the corner." : 'Other way around: the corner piece is the longer one.' }),
      hints: ['The centroid is two-thirds of the way from the corner.', 'Two-thirds to one-third is 2 : 1.'],
      after: r.steps.find((s) => s.id === 'rule')!.eq,
      answer: '2:1',
    },
  ];
  if (r.lin && r.x && r.variable) {
    out.push(...buildLinearEqLesson(r.lin));
    // One length worked out with x, the longest given one.
    const p = (['vm', 'vg', 'gm'] as MedianPart[]).find((q) => r.withX[q]);
    if (p)
      out.push({
        id: 'seg',
        teach: `${r.variable} is a step on the way: put it back into the lengths.`,
        why: `${r.typed[p]} with ${r.variable} = ${plainR(r.x)} is ${plainR(r.len[p])}.`,
        prompt: `Now put ${r.variable} = ${plainR(r.x)} back in. What is ${nm(p)} = ${r.typed[p]}?`,
        input: { kind: 'number', label: nm(p) },
        helper: 'calculator',
        calc: r.typed[p].replace(new RegExp(r.variable, 'g'), `×${calcNum(r.x)}`).replace(/^×/, '').replace(/(\d)×/, '$1 × '),
        check: (raw) => exact(raw, r.len[p]),
        hints: [`Replace ${r.variable} with ${plainR(r.x)}.`, r.typed[p].replace(new RegExp(r.variable, 'g'), `(${plainR(r.x)})`)],
        after: `${nm(p)} = ${fmtR(r.len[p])}`,
        answer: r.len[p].toString(),
        optional: true,
      });
  }
  const from = MEDIAN_PARTS.find((p) => !r.found.includes(p))!;
  for (const p of r.found) {
    const step = r.steps.find((s) => s.id === `find-${p}`)!;
    const k = Rational.of(UNITS[p]).div(Rational.of(UNITS[from]));
    out.push({
      id: `find-${p}`,
      teach:
        p === 'vm'
          ? `The whole median is ${nm('vg')} and ${nm('gm')} together: 2 pieces and 1 piece make 3.`
          : p === 'vg'
            ? `${nm('vg')} is the corner piece: 2 of the 3 equal parts of the median.`
            : `${nm('gm')} is the short piece: 1 of the 3 equal parts of the median.`,
      why: `${step.title}, so it's ${plainR(r.len[p])}.`,
      prompt: `What is ${nm(p)}?`,
      input: { kind: 'number', label: nm(p) },
      helper: 'calculator',
      calc: k.isInteger() ? `${plainR(k)} × ${calcNum(r.len[from])}` : `${calcNum(r.len[from])} × ${k.n} ÷ ${k.d}`,
      check: (raw) => exact(raw, r.len[p]),
      hints: [
        p === 'gm' ? `Split ${nm(from)} into ${UNITS[from]} equal parts: ${nm('gm')} is one of them.` : `${nm(p)} is ${UNITS[p]} of the short pieces.`,
        `${nm(p)} = ${plainR(r.len[p])}`,
      ],
      after: step.eq,
      answer: r.len[p].toString(),
    });
  }
  return out;
}

export function centroidSummary(r: CoordResult | MedianResult): { label: string; value: Markup }[] {
  if (r.mode === 'coords') {
    const out: { label: string; value: Markup }[] = [];
    if (r.asked.kind !== 'centroid') out.push({ label: 'Centroid', value: `${r.g}${pt(r.real)}` });
    out.push({ label: 'Corners', value: r.pts.map((p, i) => `${r.v[i]}${pt(p)}`).join(',  ') });
    out.push({ label: 'Medians end at', value: r.mids.map((p, i) => `${pt(p)} "across from ${r.v[i]}"`).join(',  ') });
    return out;
  }
  const L = { v: r.v, g: r.g, m: r.m };
  return [{ label: 'Along the median', value: MEDIAN_PARTS.map((p) => `${partName(p, L)} = ${fmtR(r.len[p])}`).join(',  ') }];
}

/** Numbers for the coordinate figure, as far as they're typed (null for a blank or unreadable point). */
export function typedPoints(inputs: Inputs): { corners: Tri<[number, number] | null>; g: [number, number] | null } {
  const num = (k: string) => {
    const r = Rational.parse((inputs[k] ?? '').trim().replace(/[−–]/g, '-'));
    return r ? r.toNumber() : null;
  };
  const p = (key: string): [number, number] | null => {
    const x = num(`${key}x`);
    const y = num(`${key}y`);
    return x === null || y === null ? null : [x, y];
  };
  return { corners: [p('p1'), p('p2'), p('p3')], g: p('g') };
}
