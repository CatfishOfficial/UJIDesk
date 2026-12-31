import type { NewTopic } from './challengeNames';
import { Rational } from './rational';
import { fmtR, fmtSlopeIntercept, fmtTerms, type Markup } from './markup';
import { parseAnswer, roundedOff } from './answers';
import { answerUnit } from './answerText';
import { checkNumber, plainR, round, type NumberVerdict } from './surd';
import { fmtPoly, mulPoly, parsePoly, type Poly } from './poly';
import { solvePointSlope } from './pointSlope';
import { solveSystem } from './systems';
import { readQuadratic, solveQuadratic } from './quadratic';
import { checkFactoredAnswer, solveFactoring } from './factoring';
import { measureValue, solveArea, solvePythag, SHAPES, type Shape } from './geometry';
import { SIDE_NAME, solveTrig, type TrigSide } from './trig';
import { solveStats } from './stats';
import { aSub, solveSequence } from './sequences';
import { angleNameFor, MID_EMPTY, numText, readNames, segName, sideName, solveMidsegment, type AngleWhat, type MidNames } from './midsegment';
import { ISO_EMPTY, ISO_SIDE_ORDER, isoSide, pairText, readMarked, readPair, sidesInOrder, solveIsosceles } from './isosceles';
import { readLinearEq, solveLinearEq } from './linearEq';
import { TRI_ANGLE_EMPTY, solveTriangleAngles } from './triangleAngles';
import { CENTROID_EMPTY, partName, solveCentroid, type MedianPart } from './centroid';

/**
 * Practice topics for the newer tools. Each problem is stored as the same
 * inputs its tool takes (a "spec"), so checking reuses the real solver and
 * a student's own problem works exactly like a generated one.
 */
export type { NewTopic };
export type Spec = Record<string, string>;
type Difficulty = 'gentle' | 'regular' | 'spicy';

export interface FieldCheck {
  ok: boolean;
  note?: string;
}

export interface TopicDef {
  label: string;
  generate: (r: () => number, d: Difficulty) => Spec;
  prompt: (s: Spec) => { text: string; math: Markup };
  fields: (s: Spec) => { key: string; label: string }[];
  check: (s: Spec, answers: Record<string, string>) => Partial<Record<string, FieldCheck>>;
  hints: (s: Spec) => string[];
  /** The expected answers, as a student might type them. */
  answers: (s: Spec) => Partial<Record<string, string>>;
}

const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)];
const nonZero = (r: () => number, lo: number, hi: number) => {
  for (;;) {
    const v = int(r, lo, hi);
    if (v !== 0) return v;
  }
};
const R = (n: number | bigint, d: number | bigint = 1) => Rational.of(n, d);
const txt = (s: string) => s.replace(/-/g, '−');

/** Exact-or-rounded numbers: right, close-but-round-more, or wrong. */
function numeric(raw: string, target: number, places = 2, wrongNote?: string): FieldCheck {
  const v: NumberVerdict = checkNumber(raw, target, { places });
  if (v === 'exact' || v === 'rounded') return { ok: true };
  if (v === 'roundMore') return { ok: false, note: `Close. Give ${places} decimal place${places === 1 ? '' : 's'}.` };
  if (v === 'invalid') return { ok: false, note: 'Type a number.' };
  return { ok: false, note: wrongNote };
}

function exactValue(raw: string, want: Rational, extra?: (v: Rational) => string | undefined): FieldCheck {
  const a = parseAnswer(raw);
  if (!a || a.kind !== 'value') return { ok: false, note: 'Type a number or fraction.' };
  if (a.v.equals(want)) return { ok: true };
  return { ok: false, note: extra?.(a.v) ?? roundedOff(raw, want) ?? (a.v.equals(want.neg()) ? 'Right size, check the sign.' : undefined) };
}

// ─── Point-slope ────────────────────────────────────────────────────

const pointSlope: TopicDef = {
  label: 'Point-slope',
  generate: (r, d) => {
    const x1 = int(r, -6, 6);
    const y1 = int(r, -6, 6);
    const m = d === 'gentle' ? R(nonZero(r, -4, 4)) : R(nonZero(r, -6, 6), pick(r, d === 'spicy' ? [2, 3, 4, 5] : [1, 2, 3]));
    return { x1: String(x1), y1: String(y1), m: m.toString() };
  },
  prompt: (s) => ({ text: 'The line through this point with this slope. Write it as y = mx + b:', math: `(${fmtR(R(+s.x1))}, ${fmtR(R(+s.y1))}),  m = ${fmtR(Rational.parse(s.m)!)}` }),
  fields: () => [
    { key: 'm', label: 'm' },
    { key: 'b', label: 'b' },
  ],
  check: (s, a) => {
    const r = solvePointSlope({ x1: Rational.parse(s.x1)!, y1: Rational.parse(s.y1)!, m: Rational.parse(s.m) });
    if (r.kind !== 'line') return {};
    const x1 = Rational.parse(s.x1)!;
    const y1 = Rational.parse(s.y1)!;
    return {
      m: exactValue(a.m ?? '', r.m),
      b: exactValue(a.b ?? '', r.b, (v) => (v.equals(y1.add(r.m.mul(x1))) ? 'Distributing gives −m·x₁, so subtract it.' : v.equals(y1) ? "That's y₁. Solve for y first." : undefined)),
    };
  },
  hints: (s) => {
    const r = solvePointSlope({ x1: Rational.parse(s.x1)!, y1: Rational.parse(s.y1)!, m: Rational.parse(s.m) });
    if (r.kind !== 'line') return [];
    return ['Start with $y - y_1 = m(x - x_1)$. The slope is already m.', `So $${r.pointSlope}$. Distribute, then move y₁ across: b = y₁ − m·x₁.`, `Answer: $${r.slopeIntercept}$.`];
  },
  answers: (s) => {
    const r = solvePointSlope({ x1: Rational.parse(s.x1)!, y1: Rational.parse(s.y1)!, m: Rational.parse(s.m) });
    return r.kind === 'line' ? { m: r.m.toString(), b: r.b.toString() } : {};
  },
};

// ─── Systems ────────────────────────────────────────────────────────

function eqText(a: number, b: number, c: number): string {
  return txt(`${fmtTerms([{ coef: R(a), v: 'x' }, { coef: R(b), v: 'y' }])} = ${c}`);
}

const systems: TopicDef = {
  label: 'Systems',
  generate: (r, d) => {
    for (;;) {
      const x = int(r, -5, 6);
      const y = int(r, -5, 6);
      if (d === 'gentle') {
        // y = mx + b with x + y or x − y.
        const m = nonZero(r, -3, 3);
        const b = y - m * x;
        const s = pick(r, [1, -1]);
        if (m * s === -1) continue; // that would be the same line or parallel
        return { eq1: txt(fmtSlopeIntercept(R(m), R(b))), eq2: eqText(1, s, x + s * y) };
      }
      const span = d === 'regular' ? 4 : 7;
      const a1 = nonZero(r, -span, span);
      const b1 = nonZero(r, -span, span);
      const a2 = nonZero(r, -span, span);
      const b2 = nonZero(r, -span, span);
      if (a1 * b2 - a2 * b1 === 0) continue;
      if (a1 < 0 && b1 < 0) continue;
      return { eq1: eqText(a1, b1, a1 * x + b1 * y), eq2: eqText(a2, b2, a2 * x + b2 * y) };
    }
  },
  prompt: (s) => ({ text: 'Solve the system:', math: `${s.eq1},  ${s.eq2}` }),
  fields: () => [
    { key: 'x', label: 'x' },
    { key: 'y', label: 'y' },
  ],
  check: (s, a) => {
    const r = solveSystem(s.eq1, s.eq2);
    if (r.kind !== 'one') return {};
    const swapped = (v: Rational, other: Rational) => (v.equals(other) && !v.equals(r.x!.equals(other) ? r.x! : r.y!) ? 'That’s the other variable’s value.' : undefined);
    return { x: exactValue(a.x ?? '', r.x!, (v) => swapped(v, r.y!)), y: exactValue(a.y ?? '', r.y!, (v) => swapped(v, r.x!)) };
  },
  hints: (s) => {
    const r = solveSystem(s.eq1, s.eq2);
    if (r.kind !== 'one') return [];
    const first = r.steps.find((st) => st.id === 'first');
    return [
      r.method === 'substitution' ? 'One equation already says what y is. Substitute it into the other.' : 'Make one variable cancel: multiply so its coefficients match, then add or subtract.',
      first ? `That leaves $${first.eq}$. Put it back into either equation.` : 'Solve for one variable, then the other.',
      `Answer: $x = ${fmtR(r.x!)}$, $y = ${fmtR(r.y!)}$.`,
    ];
  },
  answers: (s) => {
    const r = solveSystem(s.eq1, s.eq2);
    return r.kind === 'one' ? { x: r.x!.toString(), y: r.y!.toString() } : {};
  },
};

// ─── Quadratics ─────────────────────────────────────────────────────

const quadratic: TopicDef = {
  label: 'Quadratics',
  generate: (r, d) => {
    // a(x − p)(x − q) with friendly roots; spicy allows a fraction.
    const p = int(r, -7, 7);
    let q = int(r, -7, 7);
    if (d === 'gentle' && r() < 0.15) q = p;
    const a = d === 'gentle' ? 1 : pick(r, d === 'regular' ? [1, 1, 2, 3] : [2, 3, 4]);
    let poly: Poly = mulPoly([R(-p), R(1)], [R(-q), R(1)]);
    if (d === 'spicy') poly = mulPoly([R(-p), R(1)], [R(-q), R(a)]);
    else poly = poly.map((c) => c.mul(R(a)));
    return { eq: txt(`${fmtPoly(poly)} = 0`).replace(/\{(\d+)\/(\d+)\}/g, '$1/$2') };
  },
  prompt: (s) => ({ text: 'Solve:', math: s.eq.replace(/−/g, '-') }),
  fields: (s) => {
    const r = quad(s);
    return r && r.roots.type === 'rational' && r.roots.r.length === 1
      ? [{ key: 'r1', label: 'x' }]
      : [
          { key: 'r1', label: 'x_1' },
          { key: 'r2', label: 'x_2' },
        ];
  },
  check: (s, a) => {
    const r = quad(s);
    if (!r || r.roots.type !== 'rational') return {};
    const want = r.roots.r;
    if (want.length === 1) return { r1: exactValue(a.r1 ?? '', want[0]) };
    // Either order is fine.
    const g1 = parseAnswer(a.r1 ?? '');
    const g2 = parseAnswer(a.r2 ?? '');
    const v1 = g1?.kind === 'value' ? g1.v : null;
    const v2 = g2?.kind === 'value' ? g2.v : null;
    const ok1 = !!v1 && want.some((w) => w.equals(v1));
    const ok2 = !!v2 && want.some((w) => w.equals(v2)) && !(v1 && v2 && v1.equals(v2));
    const signNote = (v: Rational | null) => (v && want.some((w) => w.equals(v.neg())) ? 'Check the sign: it’s −b in the formula.' : undefined);
    const closeNote = (raw = '') => want.map((w) => roundedOff(raw, w)).find(Boolean);
    return { r1: { ok: ok1, note: ok1 ? undefined : (signNote(v1) ?? closeNote(a.r1)) }, r2: { ok: ok2, note: ok2 ? undefined : v1 && v2 && v1.equals(v2) ? 'That’s the same one twice. The ± gives a second.' : (signNote(v2) ?? closeNote(a.r2)) } };
  },
  hints: (s) => {
    const r = quad(s);
    if (!r) return [];
    return [
      `Find the discriminant: $b^2 - 4ac = ${r.D}$.`,
      r.roots.type === 'rational' ? `√${r.D} is a whole number, so it factors. Or use $x = {-b ± √{b^2 - 4ac}/2a}$.` : 'Use the quadratic formula.',
      `Answer: $${r.answer}$.`,
    ];
  },
  answers: (s) => {
    const r = quad(s);
    if (!r || r.roots.type !== 'rational') return {};
    return r.roots.r.length === 1 ? { r1: r.roots.r[0].toString() } : { r1: r.roots.r[1].toString(), r2: r.roots.r[0].toString() };
  },
};

function quad(s: Spec) {
  const q = readQuadratic(s.eq);
  if (!q.ok) return null;
  const r = solveQuadratic(q.value);
  return r.kind === 'ok' ? r : null;
}

// ─── Factoring ──────────────────────────────────────────────────────

const factoring: TopicDef = {
  label: 'Factoring',
  generate: (r, d) => {
    for (;;) {
      const p = nonZero(r, -7, 7);
      const q = nonZero(r, -7, 7);
      const m1 = d === 'gentle' ? 1 : pick(r, [1, 2, 3]);
      const m2 = d === 'gentle' ? 1 : pick(r, [1, 1, 2]);
      const k = d === 'spicy' && r() < 0.5 ? pick(r, [2, 3, -1]) : 1;
      const poly = mulPoly([R(p), R(m1)], [R(q), R(m2)]).map((c) => c.mul(R(k)));
      // Skip ones whose binomials share a factor, e.g. (2x + 4).
      if ((m1 > 1 && p % m1 === 0) || (m2 > 1 && q % m2 === 0)) continue;
      return { expr: txt(fmtPoly(poly)) };
    }
  },
  prompt: (s) => ({ text: 'Factor completely:', math: s.expr.replace(/−/g, '-') }),
  fields: () => [{ key: 'f', label: '' }],
  check: (s, a) => {
    const p = parsePoly(s.expr);
    if (!p.ok) return {};
    const v = checkFactoredAnswer(a.f ?? '', p.value.poly);
    if (v === 'right') {
      // Fully factored means no common factor left inside a bracket.
      const r = solveFactoring(s.expr);
      const want = r.kind === 'factored' ? r.content : null;
      const lead = /^[\s=+]*(-?\d+)/.exec((a.f ?? '').replace(/−/g, '-'))?.[1];
      if (want && !want.abs().isOne() && (!lead || Math.abs(Number(lead)) !== Math.abs(Number(want.n)))) return { f: { ok: false, note: 'Equal, but a common factor is still hiding in a bracket. Take it out front.' } };
      return { f: { ok: true } };
    }
    return { f: { ok: false, note: v === 'equation' ? 'There’s no equation here, only the expression. Leave off the = 0.' : v === 'notFactored' ? 'That’s the same expression, just not factored yet.' : v === 'invalid' ? 'Type it with brackets, like (x + 2)(x + 3).' : 'Multiply it back out: it doesn’t match yet.' } };
  },
  hints: (s) => {
    const r = solveFactoring(s.expr);
    if (r.kind !== 'factored') return [];
    const a = r.prim[2];
    const target = a === 1n ? r.prim[0] : a * r.prim[0];
    return [
      !r.content.abs().isOne() ? `First take out the common factor, $${fmtR(r.content)}$.` : 'Look for a common factor first. (There isn’t one.)',
      `Find two numbers that multiply to ${target} and add to ${r.prim[1]}: ${r.pair![0]} and ${r.pair![1]}.`,
      `Answer: $${r.answer}$.`,
    ];
  },
  answers: (s) => {
    const r = solveFactoring(s.expr);
    return r.kind === 'factored' ? { f: r.answerPlain.replace(/−/g, '-') } : {};
  },
};

// ─── Pythagorean ────────────────────────────────────────────────────

const TRIPLES: [number, number, number][] = [
  [3, 4, 5],
  [5, 12, 13],
  [8, 15, 17],
  [7, 24, 25],
  [20, 21, 29],
  [9, 40, 41],
];

const pythag: TopicDef = {
  label: 'Pythagorean',
  generate: (r, d) => {
    if (d === 'spicy') {
      const a = int(r, 2, 9);
      const b = int(r, 2, 9);
      return { a: String(a), b: String(b), c: '' };
    }
    const [a0, b0, c0] = pick(r, TRIPLES);
    const k = pick(r, d === 'gentle' ? [1, 1, 2] : [1, 2, 3]);
    const [a, b, c] = [a0 * k, b0 * k, c0 * k];
    if (d === 'gentle') return { a: String(a), b: String(b), c: '' };
    return r() < 0.5 ? { a: String(a), b: '', c: String(c) } : { a: '', b: String(b), c: String(c) };
  },
  prompt: (s) => {
    const missing = !s.c ? 'c' : !s.a ? 'a' : 'b';
    return {
      text: missing === 'c' ? 'A right triangle has these legs. Find the hypotenuse:' : 'A right triangle has this leg and hypotenuse. Find the other leg:',
      math: `a = ${s.a || '?'},  b = ${s.b || '?'},  c = ${s.c || '?'}`,
    };
  },
  fields: (s) => [{ key: 'x', label: !s.c ? 'c' : !s.a ? 'a' : 'b' }],
  check: (s, a) => {
    const r = solvePythag({ a: s.a, b: s.b, c: s.c });
    if (r.kind !== 'side') return {};
    const sum = (+s.a || 0) + (+s.b || 0);
    return { x: numeric(a.x ?? '', r.decimal, 2, checkNumber(a.x ?? '', sum) === 'exact' ? 'Square the sides before adding.' : checkNumber(a.x ?? '', r.squared.toNumber()) === 'exact' ? 'That’s still squared. Take the square root.' : undefined) };
  },
  hints: (s) => {
    const r = solvePythag({ a: s.a, b: s.b, c: s.c });
    if (r.kind !== 'side') return [];
    return [r.missing === 'c' ? '$c^2 = a^2 + b^2$.' : `$${r.missing}^2 = c^2 - ${r.missing === 'a' ? 'b' : 'a'}^2$.`, `$${r.missing}^2 = ${fmtR(r.squared)}$. Take the square root.`, `Answer: $${r.answer}$.`];
  },
  answers: (s) => {
    const r = solvePythag({ a: s.a, b: s.b, c: s.c });
    return r.kind === 'side' ? { x: round(r.decimal, 2) } : {};
  },
};

// ─── Area ───────────────────────────────────────────────────────────

const area: TopicDef = {
  label: 'Area',
  generate: (r, d) => {
    const unit = pick(r, ['cm', 'm', 'in', 'ft']);
    const shape: Shape = d === 'gentle' ? pick(r, ['rectangle', 'square', 'triangle']) : d === 'regular' ? pick(r, ['triangle', 'parallelogram', 'trapezoid']) : pick(r, ['circle', 'trapezoid', 'circle']);
    const n = () => String(int(r, 2, d === 'gentle' ? 12 : 15));
    const base: Spec = { shape, unit };
    if (shape === 'rectangle') return { ...base, l: n(), w: n() };
    if (shape === 'square') return { ...base, s: n() };
    if (shape === 'triangle' || shape === 'parallelogram') return { ...base, b: String(2 * int(r, 1, 8)), h: n() };
    if (shape === 'trapezoid') return { ...base, b1: n(), b2: n(), h: String(2 * int(r, 1, 6)) };
    return r() < 0.5 ? { ...base, r: String(int(r, 1, 10)) } : { ...base, d: String(2 * int(r, 1, 10)) };
  },
  prompt: (s) => {
    const def = SHAPES.find((x) => x.id === s.shape)!;
    const SYM: Record<string, string> = { l: 'l', w: 'w', s: 's', b: 'b', h: 'h', b1: 'b_1', b2: 'b_2', r: 'r', d: 'd' };
    const dims = def.fields.filter((f) => s[f.key] && SYM[f.key]).map((f) => `${SYM[f.key]} = ${s[f.key]}`).join(',  ');
    const unit = s.unit ? ` in ${s.unit}²` : '';
    return { text: `Find the area of the ${def.label.toLowerCase()}${unit}${s.shape === 'circle' ? ' (leave π in, or round to 2 places)' : ''}:`, math: dims };
  },
  fields: () => [{ key: 'A', label: 'A' }],
  check: (s, a) => {
    const r = solveArea(s);
    if (r.kind !== 'ok') return {};
    const half = r.area.c.mul(R(2)).toNumber();
    const typed = answerUnit(a.A ?? '');
    if (s.unit && typed && typed !== s.unit && ['mm', 'cm', 'm', 'km', 'in', 'ft', 'yd'].includes(typed)) return { A: { ok: false, note: `This one is in ${s.unit}².` } };
    return { A: numeric(a.A ?? '', measureValue(r.area), 2, s.shape === 'triangle' && checkNumber(a.A ?? '', half) === 'exact' ? 'Don’t forget the ½.' : r.perimeter && checkNumber(a.A ?? '', measureValue(r.perimeter)) === 'exact' ? 'That’s the distance around. Area is the space inside.' : undefined) };
  },
  hints: (s) => {
    const r = solveArea(s);
    if (r.kind !== 'ok') return [];
    const f = r.steps.find((x) => x.id === 'formula')!;
    const work = r.steps.find((x) => x.id === 'area')!;
    return [`$${f.eq}$.`, `$${work.eq.split(' = ').slice(0, 2).join(' = ')}$.`, `Answer: $${work.eq.split(' = ').slice(1).join(' = ')}$.`];
  },
  answers: (s) => {
    const r = solveArea(s);
    return r.kind === 'ok' ? { A: r.area.pi ? `${r.area.c}π` : r.area.c.toString() } : {};
  },
};

// ─── Trig ───────────────────────────────────────────────────────────

const trig: TopicDef = {
  label: 'Trig',
  generate: (r, d) => {
    if (d === 'spicy' && r() < 0.6) {
      const [x, y] = pick(r, [
        ['opp', 'adj'],
        ['opp', 'hyp'],
        ['adj', 'hyp'],
      ] as [TrigSide, TrigSide][]);
      const small = int(r, 3, 9);
      const big = y === 'hyp' ? small + int(r, 2, 8) : int(r, 3, 12);
      return { angle: '', [x]: String(small), [y]: String(big), want: 'A' };
    }
    const angle = String(pick(r, d === 'gentle' ? [30, 45, 60, 20, 40, 50] : [25, 35, 42, 53, 58, 67, 72]));
    const known = pick(r, ['opp', 'adj', 'hyp'] as TrigSide[]);
    const want = pick(r, (['opp', 'adj', 'hyp'] as TrigSide[]).filter((x) => x !== known));
    return { angle, [known]: String(int(r, 4, 20)), want };
  },
  prompt: (s) => {
    const parts = [s.angle && `A = ${s.angle}°`, ...(['opp', 'adj', 'hyp'] as TrigSide[]).filter((k) => s[k]).map((k) => `${k} = ${s[k]}`)].filter(Boolean).join(',  ');
    return { text: s.want === 'A' ? 'Find angle A, to one decimal place:' : `Find the ${SIDE_NAME[s.want as TrigSide]} side, to two decimal places:`, math: parts };
  },
  fields: (s) => [{ key: 'x', label: s.want === 'A' ? 'A' : s.want }],
  check: (s, a) => {
    const r = solveTrig(s);
    if (r.kind !== 'ok') return {};
    const target = s.want === 'A' ? r.A : r.sides[s.want as TrigSide];
    const v = numeric(a.x ?? '', target, s.want === 'A' ? 1 : 2);
    if (!v.ok && !v.note && s.want === 'A' && checkNumber(a.x ?? '', (r.A * Math.PI) / 180) !== 'wrong') v.note = 'That’s radians. Switch the calculator to degrees.';
    return { x: v };
  },
  hints: (s) => {
    const r = solveTrig(s);
    if (r.kind !== 'ok') return [];
    const f = r.finds.find((x) => x.what === s.want) ?? r.finds[0];
    return ['SOH CAH TOA: pick the ratio that uses what you know and what you want.', `$${f.setup}$.`, `Answer: $${f.solve}$.`];
  },
  answers: (s) => {
    const r = solveTrig(s);
    if (r.kind !== 'ok') return {};
    return { x: s.want === 'A' ? r.A.toFixed(1) : r.sides[s.want as TrigSide].toFixed(2) };
  },
};

// ─── Midsegments ────────────────────────────────────────────────────

const MID_LETTERS: [string, string][] = [
  ['ABC', 'DEF'],
  ['RST', 'UVW'],
  ['PQR', 'LMN'],
  ['JKL', 'XYZ'],
  ['XYZ', 'PQR'],
  ['DEF', 'JKL'],
];
const linText = (a: number, b: number) => `${a === 1 ? '' : a}x${b === 0 ? '' : b > 0 ? ` + ${b}` : ` - ${-b}`}`;
const midNamesOf = (s: Spec) => (readNames(s) as { ok: true; names: MidNames }).names;

const midsegment: TopicDef = {
  label: 'Midsegments',
  generate: (r, d) => {
    const [tri, pool] = pick(r, MID_LETTERS);
    const m = [...pool];
    for (let i = m.length - 1; i > 0; i--) {
      const j = int(r, 0, i);
      [m[i], m[j]] = [m[j], m[i]];
    }
    const base: Spec = { ...MID_EMPTY, tri, mid1: m[0], mid2: m[1], mid3: m[2] };
    const n = midNamesOf(base);
    const i = int(r, 0, 2);
    if ((d === 'gentle' && r() < 0.6) || (d === 'regular' && r() < 0.35)) {
      if (r() < 0.5) return { ...base, mode: 'lengths', [`side${i + 1}`]: String(2 * int(r, 4, 24)), find: segName(n, i) };
      return { ...base, mode: 'lengths', [`seg${i + 1}`]: String(int(r, 3, 20)), find: sideName(n, i) };
    }
    if (d === 'spicy' && r() < 0.45) {
      const x = int(r, 2, 9);
      const a = int(r, 1, 4);
      const b = int(r, 1, 9);
      const c = 2 * a + pick(r, [1, 2, 3]);
      const e = 2 * (a * x + b) - c * x;
      return { ...base, mode: 'lengths', [`side${i + 1}`]: linText(c, e), [`seg${i + 1}`]: linText(a, b), find: pick(r, ['x', segName(n, i), sideName(n, i)]) };
    }
    let A: number[];
    for (;;) {
      A = [int(r, 30, 95), int(r, 30, 95)];
      A.push(180 - A[0] - A[1]);
      if (A[2] >= 25) break;
    }
    const e = pick(r, [(i + 1) % 3, (i + 2) % 3]);
    const o = 3 - i - e;
    const what: AngleWhat = d === 'spicy' ? (r() < 0.5 ? { kind: 'medial', at: i } : { kind: 'supp', at: i, end: e }) : { kind: 'corr', at: i, end: e, other: o };
    const hide = d === 'gentle' ? -1 : int(r, -1, 2);
    const out: Spec = { ...base, mode: 'angles', find: angleNameFor(n, what) };
    A.forEach((a, k) => (out[`ang${k + 1}`] = k === hide ? '' : String(a)));
    return out;
  },
  prompt: (s) => {
    const n = midNamesOf(s);
    const order = [2, 0, 1];
    const text = `${order.map((i) => n.m[i]).join(', ').replace(/, (?=[^,]*$)/, ' and ')} are the midpoints of ${order.map((i) => sideName(n, i)).join(', ').replace(/, (?=[^,]*$)/, ' and ')}. Find ${s.mode === 'angles' ? `∠${s.find}` : s.find}:`;
    const vals =
      s.mode === 'angles'
        ? [0, 1, 2].filter((i) => s[`ang${i + 1}`]).map((i) => `∠${n.v[i]} = ${s[`ang${i + 1}`]}°`)
        : [0, 1, 2].flatMap((i) => [s[`side${i + 1}`] && `${sideName(n, i)} = ${s[`side${i + 1}`]}`, s[`seg${i + 1}`] && `${segName(n, i)} = ${s[`seg${i + 1}`]}`]).filter(Boolean);
    return { text, math: vals.join(',  ') };
  },
  fields: (s) => [{ key: 'x', label: s.mode === 'angles' ? `∠${s.find}` : s.find || 'x' }],
  check: (s, a) => {
    const r = solveMidsegment(s);
    if (r.kind === 'error') return {};
    const v = numeric(a.x ?? '', r.value.toNumber(), 2);
    if (!v.ok && !v.note && r.kind === 'angle' && checkNumber(a.x ?? '', 180 - r.value.toNumber()) === 'exact') v.note = 'That’s its neighbor on the straight line.';
    if (!v.ok && !v.note && r.kind === 'length' && r.want.kind !== 'x' && r.x && checkNumber(a.x ?? '', r.x.toNumber()) === 'exact') v.note = 'That’s x. Put it back in for the length.';
    return { x: v };
  },
  hints: (s) => {
    const r = solveMidsegment(s);
    if (r.kind === 'error') return [];
    const key = r.steps[Math.max(0, r.steps.length - 2)];
    return [
      r.kind === 'angle' ? 'A midsegment is parallel to the side it doesn’t touch, and corresponding angles are equal.' : 'A midsegment is half the side it’s parallel to.',
      `${key.title}: $${key.eq}$.`,
      `Answer: $${r.answer}$.`,
    ];
  },
  answers: (s) => {
    const r = solveMidsegment(s);
    return r.kind === 'error' ? {} : { x: numText(r.value).replace('−', '-') };
  },
};

// ─── Statistics ─────────────────────────────────────────────────────

const stats: TopicDef = {
  label: 'Statistics',
  generate: (r, d) => {
    for (;;) {
      const n = d === 'gentle' ? pick(r, [5, 5, 7]) : int(r, 5, 8);
      const xs = Array.from({ length: n }, () => int(r, d === 'spicy' ? -10 : 1, d === 'gentle' ? 12 : 30));
      const sum = xs.reduce((a, b) => a + b, 0);
      if (d === 'gentle' && sum % n !== 0) continue;
      return { list: txt(xs.join(', ')) };
    }
  },
  prompt: (s) => ({ text: 'Find the mean and the median:', math: s.list.replace(/−/g, '-') }),
  fields: () => [
    { key: 'mean', label: 'mean' },
    { key: 'median', label: 'median' },
  ],
  check: (s, a) => {
    const r = solveStats(s.list);
    if (r.kind !== 'ok') return {};
    const mean = numeric(a.mean ?? '', r.mean.toNumber(), 2);
    if (!mean.ok && !mean.note && checkNumber(a.mean ?? '', r.median.toNumber()) === 'exact') mean.note = 'That’s the median. The mean is the sum divided by the count.';
    const median = numeric(a.median ?? '', r.median.toNumber(), 2);
    const mid = r.values[Math.floor(r.n / 2)];
    if (!median.ok && !median.note && checkNumber(a.median ?? '', mid.toNumber()) === 'exact') median.note = 'Sort the numbers first.';
    return { mean, median };
  },
  hints: (s) => {
    const r = solveStats(s.list);
    if (r.kind !== 'ok') return [];
    return [`Sum ${plainR(r.sum)}, count ${r.n}.`, `In order: ${r.sorted.map(plainR).join(', ')}.`, `Mean ${r.mean.isInteger() ? plainR(r.mean) : `≈ ${round(r.mean.toNumber(), 2)}`}, median ${plainR(r.median)}.`];
  },
  answers: (s) => {
    const r = solveStats(s.list);
    return r.kind === 'ok' ? { mean: round(r.mean.toNumber(), 2), median: r.median.toString() } : {};
  },
};

// ─── Sequences ──────────────────────────────────────────────────────

const sequences: TopicDef = {
  label: 'Sequences',
  generate: (r, d) => {
    const geo = d !== 'gentle' && r() < 0.5;
    const a1 = geo ? nonZero(r, -4, 6) : int(r, -10, 20);
    const step = geo ? pick(r, [2, 3, -2, 2]) : nonZero(r, -9, 9);
    const terms = Array.from({ length: 4 }, (_, i) => (geo ? a1 * step ** i : a1 + step * i));
    return { terms: txt(terms.join(', ')), n: d === 'spicy' ? String(geo ? int(r, 6, 9) : int(r, 10, 30)) : '' };
  },
  prompt: (s) => ({ text: s.n ? `Find term ${s.n}:` : 'What comes next?', math: `${s.terms.replace(/−/g, '-')}, …` }),
  fields: (s) => [{ key: 'x', label: s.n ? aSub(s.n) : 'next' }],
  check: (s, a) => {
    const r = solveSequence(s.terms, s.n);
    if (r.kind === 'error') return {};
    const want = s.n ? r.an : r.next;
    return { x: exactValue(a.x ?? '', want, () => (s.n && r.kind === 'arithmetic' && checkNumber(a.x ?? '', r.a1.add(r.step.mul(R(r.n))).toNumber()) === 'exact' ? 'Off by one: term n is n − 1 steps after the first.' : undefined)) };
  },
  hints: (s) => {
    const r = solveSequence(s.terms, s.n);
    if (r.kind === 'error') return [];
    return [
      r.kind === 'arithmetic' ? `It goes up by the same amount: d = ${plainR(r.step)}.` : `It multiplies by the same amount: r = ${plainR(r.step)}.`,
      s.n ? `$${r.formula}$.` : r.kind === 'arithmetic' ? 'Add d to the last term.' : 'Multiply the last term by r.',
      `Answer: ${plainR(s.n ? r.an : r.next)}.`,
    ];
  },
  answers: (s) => {
    const r = solveSequence(s.terms, s.n);
    return r.kind === 'error' ? {} : { x: (s.n ? r.an : r.next).toString() };
  },
};

// ─── Isosceles & equilateral ────────────────────────────────────────

const ISO_LETTERS = ['ABC', 'MNO', 'PQR', 'XYZ', 'DEF', 'JKL', 'RST'];

/** Two different expressions a·x + b and c·x + e that agree at x, with that value positive. */
function twoLegs(r: () => number, x: number): [string, string] {
  const a = int(r, 2, 6);
  let c = int(r, 1, 5);
  if (c === a) c = a - 1;
  let b = int(r, -5, 12);
  if (a * x + b <= 2) b = int(r, 1, 9);
  const L = a * x + b;
  return [linText(a, b), linText(c, L - c * x)];
}

const isoFind = (f: string) => (!f ? 'x' : /^[a-z]$/.test(f) ? f : f.length === 1 ? `m∠${f}` : f);

const isosceles: TopicDef = {
  label: 'Isosceles triangles',
  generate: (r, d) => {
    const tri = pick(r, ISO_LETTERS);
    const v = [...tri];
    const p = int(r, 0, 2);
    const [q, rr] = [0, 1, 2].filter((i) => i !== p) as [number, number];
    const base: Spec = { ...ISO_EMPTY, tri };
    const byAngles: Spec = { ...base, marked: 'angles', same: pairText(v, 'angles', [q, rr]) };
    const bySides: Spec = { ...base, marked: 'sides', same: pairText(v, 'sides', [q, rr]) };
    const leg = pick(r, [q, rr]);
    const other = leg === q ? rr : q;
    const roll = r();
    if (roll < (d === 'gentle' ? 0.5 : d === 'regular' ? 0.25 : 0.1)) {
      // The matching side, with the base there to tempt.
      const L = int(r, 5, 30);
      let B = int(r, 4, 2 * L - 1);
      if (B === L) B += 1;
      return { ...byAngles, [`side${leg + 1}`]: String(L), [`side${p + 1}`]: String(B), find: isoSide(v, other) };
    }
    if (d !== 'spicy' && roll < 0.75) {
      const b = int(r, 25, 80);
      if (r() < 0.5) return { ...bySides, [`ang${p + 1}`]: String(180 - 2 * b), find: v[leg] };
      return { ...bySides, [`ang${leg + 1}`]: String(b), find: v[p] };
    }
    const x = int(r, 2, 12);
    const kind = d === 'gentle' ? 'legs' : pick(r, ['legs', 'sum', 'equi']);
    if (kind === 'legs') {
      const [e1, e2] = twoLegs(r, x);
      return { ...pick(r, [byAngles, bySides]), [`side${leg + 1}`]: e1, [`side${other + 1}`]: e2, find: pick(r, ['x', isoSide(v, leg)]) };
    }
    if (kind === 'sum') {
      const b = int(r, 30, 75);
      const a = int(r, 2, 5);
      return { ...bySides, [`ang${leg + 1}`]: linText(a, b - a * x), [`ang${p + 1}`]: String(180 - 2 * b), find: pick(r, ['x', v[other]]) };
    }
    const [e1, e2] = twoLegs(r, x);
    return { ...base, marked: 'all', [`side${q + 1}`]: e1, [`side${p + 1}`]: e2, find: pick(r, ['x', isoSide(v, rr)]) };
  },
  prompt: (s) => {
    const v = [...(s.tri || 'ABC')];
    const T = v.join('');
    const marked = readMarked(s);
    const read = marked === 'all' ? null : readPair(v, marked, s.same);
    const pair = read && 'pair' in read ? read.pair : null;
    const marks = marked === 'all' ? `△${T} is equilateral.` : pair ? `In △${T}, ${marked === 'angles' ? `∠${v[pair[0]]} ≅ ∠${v[pair[1]]}` : sidesInOrder(v, pair, ' ≅ ')}.` : `△${T} is isosceles.`;
    const vals = [
      ...[0, 1, 2].filter((i) => s[`ang${i + 1}`]).map((i) => `m∠${v[i]} = ${s[`ang${i + 1}`]}${/^[\d.]+$/.test(s[`ang${i + 1}`]) ? '°' : ''}`),
      ...ISO_SIDE_ORDER.filter((i) => s[`side${i + 1}`]).map((i) => `${isoSide(v, i)} = ${s[`side${i + 1}`]}`),
    ];
    return { text: `${marks} Find ${isoFind((s.find ?? '').trim())}:`, math: vals.join(',  ') };
  },
  fields: (s) => [{ key: 'x', label: isoFind((s.find ?? '').trim()) }],
  check: (s, a) => {
    const r = solveIsosceles(s);
    if (r.kind === 'error') return {};
    const raw = a.x ?? '';
    const v = numeric(raw, r.value.toNumber(), 2);
    if (v.ok || v.note) return { x: v };
    const is = (n: number) => checkNumber(raw, n) === 'exact';
    const w = r.want;
    if (r.x && w.kind !== 'x' && is(r.x.toNumber())) v.note = 'That’s x. Put it back in for the answer.';
    else if (w.kind === 'side' && r.apex !== null && r.sides[r.apex] && is(r.sides[r.apex]!.toNumber())) v.note = 'That’s the base. The side you want matches the other leg.';
    else if (w.kind === 'angle' && r.angFrom[w.i] === 'halves' && r.apex !== null && is(180 - r.angles[r.apex]!.toNumber())) v.note = 'That’s both base angles together. Split it in half.';
    else if (w.kind === 'angle' && w.i === r.apex && r.pair && is(180 - r.angles[r.pair[0]]!.toNumber())) v.note = 'Take away both base angles, not just one.';
    return { x: v };
  },
  hints: (s) => {
    const r = solveIsosceles(s);
    if (r.kind === 'error') return [];
    const key = r.steps[Math.max(0, r.steps.length - 2)];
    return [
      r.marked === 'all' ? 'Equilateral: every side is equal, and every angle is 60°.' : r.marked === 'angles' ? 'Congruent angles have congruent sides across from them.' : 'Congruent sides have congruent angles across from them, and all three angles add up to 180°.',
      `${key.title}: $${key.eq}$.`,
      `Answer: $${r.answer}$.`,
    ];
  },
  answers: (s) => {
    const r = solveIsosceles(s);
    return r.kind === 'error' ? {} : { x: numText(r.value).replace('−', '-') };
  },
};

// ─── Solve for x ────────────────────────────────────────────────────

/** "3x + 4", "x − 2", "−2x", "7": for building equations. */
const side = (a: number, b: number) => (a === 0 ? String(b) : `${a === 1 ? '' : a === -1 ? '-' : a}x${b === 0 ? '' : b > 0 ? ` + ${b}` : ` - ${-b}`}`);

function linSolved(s: Spec) {
  const read = readLinearEq(s.eq ?? '');
  if (!read.ok) return null;
  const r = solveLinearEq(read.value);
  return r.kind === 'one' ? r : null;
}

const linearEq: TopicDef = {
  label: 'Solve for x',
  generate: (r, d) => {
    const x = d === 'gentle' ? int(r, 1, 10) : nonZero(r, -9, 12);
    if (d === 'gentle') {
      const a = int(r, 2, 7);
      const b = nonZero(r, -12, 12);
      return { eq: `${side(a, b)} = ${a * x + b}` };
    }
    if (d === 'regular' || r() < 0.5) {
      // x on both sides.
      const c = int(r, 1, 6);
      const a = c + int(r, 1, 5);
      const b = nonZero(r, -15, 15);
      const e = (a - c) * x + b;
      return r() < 0.5 ? { eq: `${side(a, b)} = ${side(c, e)}` } : { eq: `${side(c, e)} = ${side(a, b)}` };
    }
    // Brackets: k(x + m) = cx + e.
    const k = int(r, 2, 5);
    const m = nonZero(r, -6, 6);
    // Fewer x's on the right than the k on the left, so they don't cancel.
    const c = int(r, 1, k - 1);
    const e = k * (x + m) - c * x;
    return { eq: `${k}(x ${m > 0 ? '+' : '-'} ${Math.abs(m)}) = ${side(c, e)}` };
  },
  prompt: (s) => ({ text: 'Solve for x:', math: s.eq }),
  fields: () => [{ key: 'x', label: 'x' }],
  check: (s, a) => {
    const r = linSolved(s);
    return r ? { x: exactValue(a.x ?? '', r.x) } : {};
  },
  hints: (s) => {
    const r = linSolved(s);
    if (!r) return [];
    const key = r.steps.find((st) => st.id === 'move') ?? r.steps[0];
    return ['Gather the x terms on one side and the numbers on the other: same move on both sides.', `${key.title}: $${key.eq}$.`, `Answer: $${r.answer}$.`];
  },
  answers: (s) => {
    const r = linSolved(s);
    return r ? { x: r.x.toString() } : {};
  },
};

// ─── Triangle angles ────────────────────────────────────────────────

const TRI_LETTERS = ['ABC', 'DEF', 'PQR', 'XYZ', 'JKL', 'RST', 'LMN'];
const triAsk = (s: Spec) => {
  const r = solveTriangleAngles(s);
  if (r.kind === 'error') return 'x';
  return r.asked.kind === 'x' ? r.variable ?? 'x' : r.asked.kind === 'ext' ? 'the exterior angle' : r.asked.kind === 'angle' ? `m∠${r.v[r.asked.i]}` : 'x';
};

const triangleAngles: TopicDef = {
  label: 'Triangle angles',
  generate: (r, d) => {
    const tri = pick(r, TRI_LETTERS);
    const base: Spec = { ...TRI_ANGLE_EMPTY, tri };
    for (;;) {
      if (d === 'gentle') {
        const A = int(r, 25, 95);
        const B = int(r, 20, 150 - A);
        const blank = int(r, 0, 2);
        const vals = [A, B, 180 - A - B];
        if (vals[blank] < 15) continue;
        const out: Spec = { ...base };
        [0, 1, 2].forEach((i) => (out[`ang${i + 1}`] = i === blank ? '' : String(vals[i])));
        return out;
      }
      const x = int(r, 4, 20);
      const a = [int(r, 1, 5), int(r, 1, 5), int(r, 1, 5)];
      if (d === 'regular') {
        const b = [int(r, -20, 30), int(r, -20, 30)];
        const v0 = a[0] * x + b[0];
        const v1 = a[1] * x + b[1];
        const b2 = 180 - v0 - v1 - a[2] * x;
        const v2 = a[2] * x + b2;
        if ([v0, v1, v2].some((v) => v < 15 || v > 140)) continue;
        // Now and then one angle is a plain number.
        const plain = r() < 0.4 ? int(r, 0, 2) : -1;
        const vals = [linText(a[0], b[0]), linText(a[1], b[1]), linText(a[2], b2)];
        if (plain >= 0) vals[plain] = String([v0, v1, v2][plain]);
        if (vals.every((t) => !t.includes('x'))) continue;
        return { ...base, ang1: vals[0], ang2: vals[1], ang3: vals[2] };
      }
      // Exterior angle at the middle corner: equal to the two remote angles.
      const A = a[0] * x + int(r, -10, 25);
      const C = int(r, 25, 80);
      const ext = A + C;
      if (A < 15 || ext > 165) continue;
      // More x's than the remote angle has, so they don't cancel.
      const ae = a[0] + int(r, 1, 3);
      const be = ext - ae * x;
      return { ...base, mode: 'exterior', ang1: linText(a[0], A - a[0] * x), ang3: String(C), ext: linText(ae, be) };
    }
  },
  prompt: (s) => {
    const v = [...(s.tri || 'ABC')];
    const T = v.join('');
    const val = (t: string) => `${t}${/^\d+$/.test(t) ? '°' : ''}`;
    const vals = [0, 1, 2].filter((i) => s[`ang${i + 1}`]).map((i) => `m∠${v[i]} = ${val(s[`ang${i + 1}`])}`);
    if (s.mode === 'exterior' && s.ext) vals.unshift(`"exterior angle at ${v[1]}" = ${val(s.ext)}`);
    return { text: `In △${T}, find ${triAsk(s)}:`, math: vals.join(',  ') };
  },
  fields: (s) => [{ key: 'x', label: triAsk(s) }],
  check: (s, a) => {
    const r = solveTriangleAngles(s);
    return r.kind === 'error' ? {} : { x: exactValue((a.x ?? '').replace(/°/g, ''), r.value) };
  },
  hints: (s) => {
    const r = solveTriangleAngles(s);
    if (r.kind === 'error') return [];
    const key = r.steps[Math.min(1, r.steps.length - 1)];
    return [r.rule === 'sum' ? 'The three angles of a triangle add up to 180°.' : 'An exterior angle equals the two interior angles away from it.', `${key.title}: $${key.eq}$.`, `Answer: $${r.answer}$.`];
  },
  answers: (s) => {
    const r = solveTriangleAngles(s);
    return r.kind === 'error' ? {} : { x: r.value.toString() };
  },
};

// ─── Centroids ──────────────────────────────────────────────────────

const CEN_LETTERS: [string, string, string][] = [
  ['ABC', 'G', 'D'],
  ['PQR', 'G', 'S'],
  ['JKL', 'P', 'M'],
  ['XYZ', 'C', 'W'],
  ['DEF', 'G', 'H'],
  ['RST', 'O', 'M'],
];
const MEDIAN_UNITS: Record<MedianPart, number> = { vg: 2, gm: 1, vm: 3 };
/** What a centroid problem asks for: x, a piece of the median, or a point. */
const cenAsk = (s: Spec) => {
  const r = solveCentroid(s);
  if (r.kind === 'error') return { label: 'x', point: false };
  if (r.mode === 'coords') return { label: r.asked.kind === 'vertex' ? r.v[r.asked.i] : r.g, point: true };
  const L = { v: r.v, g: r.g, m: r.m };
  return { label: r.find && r.find !== 'x' ? partName(r.find, L) : r.variable ?? partName(r.found[0] ?? 'gm', L), point: false };
};

const centroid: TopicDef = {
  label: 'Centroids',
  generate: (r, d) => {
    const [tri, cen, mid] = pick(r, CEN_LETTERS);
    const base: Spec = { ...CENTROID_EMPTY, tri, cen, mid };
    const coords = d === 'gentle' || (d === 'regular' && r() < 0.5);
    if (coords) {
      for (;;) {
        const G = [int(r, -4, 5), int(r, -4, 5)];
        const A = [int(r, -6, 8), int(r, -6, 8)];
        const B = [int(r, -6, 8), int(r, -6, 8)];
        const C = [3 * G[0] - A[0] - B[0], 3 * G[1] - A[1] - B[1]];
        if (Math.abs(C[0]) > 12 || Math.abs(C[1]) > 12) continue;
        // A real triangle, not three points on a line.
        if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) === 0) continue;
        const pts = [A, B, C];
        const out: Spec = { ...base };
        const blank = d === 'gentle' ? -1 : int(r, 0, 2);
        pts.forEach((p, i) => {
          if (i === blank) return;
          out[`p${i + 1}x`] = String(p[0]);
          out[`p${i + 1}y`] = String(p[1]);
        });
        if (blank >= 0) {
          out.gx = String(G[0]);
          out.gy = String(G[1]);
        }
        return out;
      }
    }
    const parts: MedianPart[] = ['vg', 'gm', 'vm'];
    if (d === 'regular') {
      const u = int(r, 2, 12);
      const given = pick(r, parts);
      const find = pick(r, parts.filter((p) => p !== given));
      return { ...base, mode: 'median', [given]: String(u * MEDIAN_UNITS[given]), find };
    }
    // Spicy: x in two of the pieces.
    for (;;) {
      const x = int(r, 2, 9);
      const u = int(r, 3, 14);
      const pair = pick(r, [
        ['vg', 'gm'],
        ['gm', 'vm'],
        ['vg', 'vm'],
      ] as [MedianPart, MedianPart][]);
      const expr: Partial<Record<MedianPart, string>> = {};
      const coefs: number[] = [];
      for (const p of pair) {
        const a = int(r, 1, 5);
        const b = u * MEDIAN_UNITS[p] - a * x;
        coefs.push(a);
        expr[p] = linText(a, b);
      }
      // The x's mustn't cancel: unit-for-unit, the two sides need different amounts of x.
      if (coefs[0] * MEDIAN_UNITS[pair[1]] === coefs[1] * MEDIAN_UNITS[pair[0]]) continue;
      return { ...base, mode: 'median', ...expr, find: 'x' };
    }
  },
  prompt: (s) => {
    const r = solveCentroid(s);
    if (r.kind === 'error') return { text: 'Find the centroid:', math: '' };
    const T = r.v.join('');
    if (r.mode === 'coords') {
      const shown = r.pts.map((p, i) => (r.asked.kind === 'vertex' && r.asked.i === i ? '' : `${r.v[i]}(${txt(p[0].toString())}, ${txt(p[1].toString())})`)).filter(Boolean);
      if (r.asked.kind === 'vertex') shown.push(`${r.g}(${txt(r.G[0].toString())}, ${txt(r.G[1].toString())})`);
      return {
        text: r.asked.kind === 'vertex' ? `${r.g} is the centroid of △${T}. Find corner ${r.v[r.asked.i]}:` : `Find the centroid ${r.g} of △${T}:`,
        math: shown.join(',  '),
      };
    }
    const L = { v: r.v, g: r.g, m: r.m };
    const given = (['vg', 'gm', 'vm'] as MedianPart[]).filter((p) => s[p]).map((p) => `${partName(p, L)} = ${s[p]}`);
    return { text: `${r.g} is the centroid of △${T}, and ${partName('vm', L)} is a median. Find ${cenAsk(s).label}:`, math: given.join(',  ') };
  },
  fields: (s) => {
    const a = cenAsk(s);
    return a.point
      ? [
          { key: 'x', label: `x of ${a.label}` },
          { key: 'y', label: `y of ${a.label}` },
        ]
      : [{ key: 'x', label: a.label }];
  },
  check: (s, a) => {
    const r = solveCentroid(s);
    if (r.kind === 'error') return {};
    if (r.mode === 'coords') {
      const p = r.asked.kind === 'vertex' ? r.pts[r.asked.i] : r.real;
      return { x: exactValue(a.x ?? '', p[0]), y: exactValue(a.y ?? '', p[1]) };
    }
    const want = r.find && r.find !== 'x' ? r.len[r.find] : r.x ?? r.len[r.found[0] ?? 'gm'];
    return { x: exactValue(a.x ?? '', want) };
  },
  hints: (s) => {
    const r = solveCentroid(s);
    if (r.kind === 'error') return [];
    const key = r.steps[Math.min(1, r.steps.length - 1)];
    return [
      r.mode === 'coords' ? 'The centroid is the average of the three corners: add the x’s and divide by 3, then the y’s.' : 'The centroid is two-thirds of the way from the corner: the corner piece is twice the other.',
      `${key.title}: $${key.eq}$.`,
      `Answer: $${r.answer}$.`,
    ];
  },
  answers: (s) => {
    const r = solveCentroid(s);
    if (r.kind === 'error') return {};
    if (r.mode === 'coords') {
      const p = r.asked.kind === 'vertex' ? r.pts[r.asked.i] : r.real;
      return { x: p[0].toString(), y: p[1].toString() };
    }
    const want = r.find && r.find !== 'x' ? r.len[r.find] : r.x ?? r.len[r.found[0] ?? 'gm'];
    return { x: want.toString() };
  },
};

export const TOPICS: Record<NewTopic, TopicDef> = { pointSlope, systems, quadratic, factoring, pythag, area, trig, midsegment, isosceles, linearEq, triangleAngles, centroid, stats, sequences };
