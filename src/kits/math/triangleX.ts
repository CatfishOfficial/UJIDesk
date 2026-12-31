import { parsePoly, type Poly } from '../../math/poly';
import { Rational } from '../../math/rational';
import { readNumber } from '../../math/surd';
import { solveLinearEq } from '../../math/linearEq';
import type { Markup } from '../../math/markup';
import { askNum, cap, eqn, exactly, fail, n, np, stepList, type Inputs, type KitOk } from '../kit';

/**
 * Triangles with x in them: an angle of x + 45, a side of 2x − 1. Finds every
 * x that makes a real triangle, with the algebra as steps. Boxes are the ones
 * the triangle tools share: sides a, b, c and angles aA, bA, cA.
 */

type S = 'a' | 'b' | 'c';
type A = 'A' | 'B' | 'C';
export type Part = S | A;
export type Values = Partial<Record<Part, number>>;
const SIDES: S[] = ['a', 'b', 'c'];
const up = (s: S) => s.toUpperCase() as A;
const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);
const keyOf = (p: Part) => (p < 'a' ? `${p.toLowerCase()}A` : p);
const nameOf = (p: Part) => (p < 'a' ? `angle ${p}` : `side ${p}`);

/** m·x + c, and how it was typed. */
export interface Expr {
  m: number;
  c: number;
  text: Markup;
  poly: Poly;
}
export const at = (e: Expr, x: number) => e.m * x + e.c;
const tidy = (t: string): Markup => t.replace(/°|deg(rees)?/gi, '').replace(/[−–]/g, '-').replace(/\*/g, '').replace(/\s+/g, '').replace(/(?<=[\w)])([+-])/g, ' $1 ').trim();
/** Brackets when it's more than one term and something multiplies it. */
export const wrap = (e: Expr): Markup => (/ [+-] /.test(e.text) ? `(${e.text})` : e.text);

/** Whether any part has a letter in it. */
export const hasLetter = (i: Inputs, keys = SIDES.flatMap((s) => [s, `${s}A`])) => keys.some((k) => /[a-z]/i.test((i[k] ?? '').replace(/sqrt|pi|deg(rees)?|(?<=\d)e(?=[-+−]?\d)/gi, '')));

/** One box as m·x + c. Null when it's empty; throws for anything else. */
export function readExpr(raw: string, key: string, what: string): { e: Expr; v?: string } | null {
  const t = raw.replace(/°|deg(rees)?/gi, '').trim();
  if (!t) return null;
  const num = readNumber(t);
  if (num && Number.isFinite(num.value)) return { e: { m: 0, c: num.value, text: n(num.value), poly: [Rational.parse(t) ?? Rational.parse(num.value.toFixed(10))!] } };
  const p = parsePoly(t);
  if (!p.ok || p.value.isEquation) return fail(`${cap(what)} should be a number like 12, or something with x like 2x + 10.`, key);
  const { poly, variable } = p.value;
  if (poly.length > 2) return fail(`${cap(what)} can only have plain ${variable}’s in it, like 2${variable} + 10.`, key);
  return { e: { m: poly[1]?.toNumber() ?? 0, c: poly[0]?.toNumber() ?? 0, text: tidy(t), poly }, v: poly.length > 1 ? variable : undefined };
}

/** The rest of a triangle from two angles, or from three sides. Null if there's no such triangle. */
export function complete(t: Values): (Record<Part, number> & { sized: boolean }) | null {
  const v = { ...t };
  const miss = SIDES.filter((s) => v[up(s)] === undefined);
  if (miss.length === 1) v[up(miss[0])] = 180 - SIDES.reduce((sum, s) => sum + (v[up(s)] ?? 0), 0);
  if (miss.length <= 1) {
    if (SIDES.some((s) => !(v[up(s)]! > 0)) || Math.abs(SIDES.reduce((sum, s) => sum + v[up(s)]!, 0) - 180) > 0.02) return null;
    const k = SIDES.find((s) => v[s] !== undefined);
    const unit = k ? v[k]! / sin(v[up(k)]!) : 1;
    for (const s of SIDES) v[s] ??= unit * sin(v[up(s)]!);
    return { ...(v as Record<Part, number>), sized: !!k };
  }
  const [a, b, c] = SIDES.map((s) => v[s]);
  if (!a || !b || !c || a >= b + c || b >= a + c || c >= a + b) return null;
  const angle = (o: number, p: number, q: number) => Math.acos(Math.max(-1, Math.min(1, (p * p + q * q - o * o) / (2 * p * q)))) / RAD;
  return { a, b, c, A: v.A ?? angle(a, b, c), B: v.B ?? angle(b, a, c), C: v.C ?? angle(c, a, b), sized: true };
}

export interface WithX {
  v: string;
  /** Every value that works, smallest first, with the typed parts worked out. */
  found: { x: number; parts: Values }[];
  /** The parts typed as plain numbers, and the ones with x in them. */
  plain: Part[];
  letters: Part[];
  label: string;
}

export const quad = (p: number, q: number, r: number): number[] => {
  const size = Math.max(Math.abs(p), Math.abs(q), Math.abs(r)) || 1;
  if (Math.abs(p) < 1e-10 * size) return Math.abs(q) < 1e-10 * size ? [] : [-r / q];
  const d = q * q - 4 * p * r;
  if (d < -1e-9 * q * q) return [];
  const root = Math.sqrt(Math.max(0, d));
  return [...new Set([(-q - root) / (2 * p), (-q + root) / (2 * p)])];
};
/** p x² + q x + r as markup. */
export const poly3 = (p: number, q: number, r: number, v: string): Markup => {
  const near0 = 1e-9 * Math.max(Math.abs(p), Math.abs(q), Math.abs(r));
  const terms = ([[p, `${v}^2`], [q, v], [r, '']] as const).filter(([k]) => Math.abs(k) > near0);
  return terms.map(([k, t], j) => `${j ? (k < 0 ? ' - ' : ' + ') : k < 0 ? '-' : ''}${t && Math.abs(Math.abs(k) - 1) < 1e-9 ? '' : n(Math.abs(k))}${t}`).join('') || '0';
};

/** Looks for every x where F is 0, between the values that make a part 0 or an angle too wide. */
export function huntX(F: (x: number) => number, exprs: Expr[], angles: Expr[], most: number): number[] {
  let [lo, hi] = [-1e6, 1e6];
  for (const e of exprs) if (e.m) {
    if (e.m > 0) lo = Math.max(lo, -e.c / e.m);
    else hi = Math.min(hi, -e.c / e.m);
  }
  for (const e of angles) if (e.m) {
    const full = (most - e.c) / e.m;
    if (e.m > 0) hi = Math.min(hi, full);
    else lo = Math.max(lo, full);
  }
  if (hi <= lo) return [];
  const out: number[] = [];
  const N = 4000;
  const X = (j: number) => lo + ((hi - lo) * (j + 0.5)) / N;
  for (let j = 0; j + 1 < N; j++) {
    let [p, q] = [X(j), X(j + 1)];
    const fp = F(p);
    if (fp === 0) { out.push(p); continue; }
    if (fp * F(q) >= 0) continue;
    for (let k = 0; k < 80; k++) { const mid = (p + q) / 2; if (fp * F(mid) > 0) p = mid; else q = mid; }
    out.push((p + q) / 2);
  }
  return out;
}

/** Finds x. The steps and the question it takes are added to the lists it's given. */
export function solveX(i: Inputs, add: ReturnType<typeof stepList>['add'], asks: KitOk['asks']): WithX {
  const T: Partial<Record<Part, Expr>> = {};
  const seen = new Set<string>();
  for (const p of [...SIDES, ...SIDES.map(up)] as Part[]) {
    const r = readExpr(i[keyOf(p)] ?? '', keyOf(p), nameOf(p));
    if (!r) continue;
    T[p] = r.e;
    if (r.v) seen.add(r.v);
    else if (r.e.c <= 0 || (p < 'a' && r.e.c >= 180)) fail(p < 'a' ? `${cap(nameOf(p))} has to be between 0° and 180°.` : `${cap(nameOf(p))} has to be more than 0.`, keyOf(p));
  }
  if (seen.size > 1) fail(`Use one letter for the unknown: I see ${[...seen].join(' and ')}.`);
  const v = [...seen][0] ?? 'x';
  const typed = Object.keys(T) as Part[];
  const letters = typed.filter((p) => T[p]!.m !== 0);
  const angles = SIDES.filter((s) => T[up(s)]);
  const sides = SIDES.filter((s) => T[s]);
  const label = `Triangle with ${typed.map((p) => `${p} = ${T[p]!.text.replace(/-/g, '−')}${p < 'a' ? '°' : ''}`).join(', ')}`;
  if (angles.length < 3 && typed.length < 4) {
    const blank = SIDES.find((s) => !T[up(s)]);
    fail(`${v} is one more thing to find, so UJI needs one more part: ${angles.length === 2 ? `angle ${up(blank!)} or another side` : 'four in all, or all three angles'}.`, blank ? `${blank}A` : undefined);
  }

  let xs: number[] = [];
  const teachX = (teach: string, eq: Markup, why: string, prompt = `What’s ${v}?`) => asks.push(askNum({ id: 'x', teach, prompt, context: eq, answer: xs[0], places: 1, why, after: xs.map((x) => `${v} ${eqn(x)}`).join('  "or"  ') }));
  /** Whether x makes every typed part possible, and all of them agree. */
  const fits = (x: number): Values | null => {
    const parts = Object.fromEntries(typed.map((p) => [p, at(T[p]!, x)])) as Values;
    if (typed.some((p) => !(parts[p]! > 1e-7) || (p < 'a' && parts[p]! >= 180))) return null;
    const whole = complete(parts);
    if (!whole) return null;
    // Worked out again from a side and the angles (or the sides), every typed part has to come out the same.
    const again = complete(angles.length >= 2 ? { A: whole.A, B: whole.B, C: whole.C, ...(sides[0] ? { [sides[0]]: parts[sides[0]] } : {}) } : { a: parts.a, b: parts.b, c: parts.c });
    return again && typed.every((p) => (p >= 'a' && !again.sized) || Math.abs(again[p] - parts[p]!) <= 0.012 * Math.max(parts[p]!, p < 'a' ? 20 : 0)) ? parts : null;
  };
  const settle = (list: number[]) => {
    xs = [...new Set(list.filter((x) => Number.isFinite(x) && fits(x)).map((x) => Number(x.toPrecision(12))))].sort((p, q) => p - q);
    if (!xs.length) fail(list.length ? `${v} would be ${list.map((x) => np(Number(x.toPrecision(5)))).join(' or ')}, and that doesn’t make a real triangle. Check the parts.` : `No value of ${v} makes a triangle with those parts. Check them.`, letters[0] && keyOf(letters[0]));
  };
  const answers = (list: number[]) => list.map((x) => `${v} ${eqn(x)}`).join('  "or"  ');
  const dropped = (list: number[]) => { const bad = list.filter((x) => !xs.some((y) => Math.abs(y - x) < 1e-6 * Math.max(1, Math.abs(x)))); return bad.length ? `${bad.map((x) => np(x)).join(' and ')} doesn’t make a real triangle, so leave it out.` : undefined; };
  const hunt = (F: (x: number) => number, exprs: Expr[]) => huntX(F, exprs, angles.map((k) => T[up(k)]!), 180);
  const HUNTED = `There’s no tidy way to get ${v} alone here. Graph both sides and see where they cross: that’s what UJI did.`;

  if (angles.length === 3 && angles.some((s) => T[up(s)]!.m)) {
    // All three angles: they add to 180.
    const E = SIDES.map((s) => T[up(s)]!);
    const left = E.reduce<Poly>((sum, e) => [0, 1].map((k) => (sum[k] ?? Rational.of(0)).add(e.poly[k] ?? Rational.of(0))), []);
    const text = E.map(wrap).join(' + ');
    const r = solveLinearEq({ left, right: [Rational.of(180)], variable: v, leftText: text, rightText: '180' });
    if (r.kind !== 'one') return fail(r.kind === 'error' ? r.message : `The ${v}’s cancel out, so the angles can’t tell us what ${v} is. Check the expressions.`, keyOf(letters[0]));
    settle([r.x.toNumber()]);
    add('The angles add to 180°', `${text} = 180`, undefined, 'x');
    for (const s of r.steps) if (s.id !== 'check') add(s.title, s.eq, s.note);
    if (!r.steps.some((s) => s.id !== 'check')) add(`So ${v} is`, r.answer);
    teachX('The three angles of a triangle always add to **180°**. Add them up, x’s and all, and set that equal to 180.', `${text} = 180`, `Together they’re ${np(left[1].toNumber())}${v} ${left[0].toNumber() < 0 ? '−' : '+'} ${np(Math.abs(left[0].toNumber()))}.`);
  } else {
    // The third angle, still with x in it, when it's needed for a pair.
    const full = { ...T };
    if (angles.length === 2) {
      const miss = SIDES.find((s) => !T[up(s)])!;
      const [p, q] = angles.map((s) => T[up(s)]!);
      const [m, c] = [-(p.m + q.m), 180 - p.c - q.c];
      full[up(miss)] = { m, c, text: m ? `${n(c)} ${m < 0 ? '-' : '+'} ${Math.abs(m) === 1 ? '' : n(Math.abs(m))}${v}` : n(c), poly: [] };
    }
    const pairs = SIDES.filter((s) => T[s] && full[up(s)]);
    if (angles.length >= 2 && pairs.length >= 2) {
      // The two pairs that were typed, before one that was worked out, and one of them has to have x in it.
      const uses = (s: S, t: S) => [T[s]!, full[up(s)]!, T[t]!, full[up(t)]!];
      const combos = pairs.flatMap((s, j) => pairs.slice(j + 1).map((t) => [s, t] as [S, S])).filter(([s, t]) => uses(s, t).some((e) => e.m)).sort((p, q) => Number(p.some((s) => !T[up(s)])) - Number(q.some((s) => !T[up(s)])));
      if (!combos.length) return fail(`Those parts don’t say anything about ${v}. Give a side or an angle that goes with it.`, keyOf(letters[0]));
      const [s, t] = combos[0];
      const [a, sA, b, sB] = uses(s, t);
      const derived = [s, t].find((k) => !T[up(k)]);
      if (derived) add(`Angle ${up(derived)} is what’s left of 180°`, `${up(derived)} = 180 - ${angles.map((k) => wrap(T[up(k)]!)).join(' - ')} = ${full[up(derived)]!.text}`);
      const eq = `{${a.text}/sin ${sA.m ? `(${sA.text})` : `${sA.text}°`}} = {${b.text}/sin ${sB.m ? `(${sB.text})` : `${sB.text}°`}}`;
      add('Law of sines: a side over the sine of its angle', eq, 'Both fractions are the same number.', 'x');
      if (!sA.m && !sB.m) {
        const [ka, kb] = [sin(sB.c), sin(sA.c)];
        const m = a.m * ka - b.m * kb;
        const c = b.c * kb - a.c * ka;
        if (Math.abs(m) < 1e-12) return fail(`The ${v}’s cancel out, so ${v} can’t be found from these. Check the expressions.`, keyOf(letters[0]));
        settle([c / m]);
        add('Cross-multiply', `${wrap(a)} · sin ${n(sB.c)}° = ${wrap(b)} · sin ${n(sA.c)}°`);
        add('Work out the sines', `${n(ka)}${a.m ? wrap(a) : ` · ${a.text}`} = ${n(kb)}${b.m ? wrap(b) : ` · ${b.text}`}`);
        add(`Get the ${v}’s together`, `${n(Number(Math.abs(m).toPrecision(5)))}${v} = ${n(Number((c * Math.sign(m)).toPrecision(5)))}`);
        add(`So ${v} is`, answers(xs));
      } else {
        const F = (x: number) => at(a, x) * sin(at(sB, x)) - at(b, x) * sin(at(sA, x));
        const only = [sA, sB].filter((e) => e.m).length === 1 && !a.m && !b.m ? (sA.m ? { e: sA, side: a, other: b, ang: sB, name: up(s) } : { e: sB, side: b, other: a, ang: sA, name: up(t) }) : null;
        if (only) {
          const k = (only.side.c * sin(only.ang.c)) / only.other.c;
          if (k > 1 + 1e-9) return fail(`The sine of angle ${only.name} would have to be ${np(Number(k.toPrecision(4)))}, and sine never goes past 1. No such triangle.`, keyOf(only.name));
          const one = Math.asin(Math.min(1, k)) / RAD;
          const both = [one, 180 - one].filter((d, j) => j === 0 || Math.abs(d - one) > 1e-7);
          const list = both.map((d) => (d - only.e.c) / only.e.m);
          settle(list);
          add(`Get sin ${only.name} alone`, `sin ${only.name} = {${only.side.text} · sin ${n(only.ang.c)}°/${only.other.text}} ${eqn(k)}`);
          add('Undo the sine', both.map((d) => `${only.name} ${eqn(d)}°`).join('  "or"  '), both.length > 1 ? 'Two angles have the same sine.' : undefined);
          add(`Angle ${only.name} is ${only.e.text}, so get ${v}`, answers(list), dropped(list));
        } else {
          settle(hunt(F, [a, sA, b, sB]));
          add(`Find where both sides match`, answers(xs), HUNTED);
        }
      }
      teachX('Each side and the angle across from it make a pair, and **side ÷ sine of its angle** is the same for every pair. Set two of them equal.', eq, `${v} ${exactly(xs[0]) ? '=' : '≈'} ${np(xs[0])}${xs.length > 1 ? `, or ${np(xs[1])}` : ''}.`, xs.length > 1 ? `What’s the smaller value of ${v}?` : undefined);
    } else {
      // Three sides and an angle.
      const s = angles[0];
      const [p, q] = SIDES.filter((k) => k !== s);
      const [o, P, Q, G] = [T[s]!, T[p]!, T[q]!, T[up(s)]!];
      const eq = `${wrap(o)}^2 = ${wrap(P)}^2 + ${wrap(Q)}^2 - 2${P.m ? wrap(P) : ` · ${P.text}`}${Q.m ? wrap(Q) : ` · ${Q.text}`} · cos ${G.m ? `(${G.text})` : `${G.text}°`}`;
      add('Law of cosines', eq, `Angle ${up(s)} is across from side ${s} and between the other two.`, 'x');
      if (!G.m) {
        const k = cos(G.c);
        const clean = Math.abs(2 * k - Math.round(2 * k)) < 1e-12 ? Math.round(2 * k) / 2 : k;
        const mul = (e: Expr, f: Expr, w: number) => [e.m * f.m * w, (e.m * f.c + e.c * f.m) * w, e.c * f.c * w];
        const co = [0, 1, 2].map((j) => mul(P, P, 1)[j] + mul(Q, Q, 1)[j] - mul(P, Q, 2 * clean)[j] - mul(o, o, 1)[j]);
        // Smallest whole-number version reads best, with a plus in front.
        const flip = (co[0] || co[1]) < 0 ? -1 : 1;
        const [f, g, h] = co.map((c) => c * flip);
        const list = quad(f, g, h).sort((x, y) => x - y);
        settle(list);
        add(`Multiply out and gather everything on one side`, `${poly3(f, g, h, v)} = 0`, `cos ${np(G.c)}° ${exactly(clean) ? '=' : '≈'} ${np(clean)}.`);
        add(list.length > 1 ? 'Solve the quadratic' : `So ${v} is`, answers(list), dropped(list));
      } else if (!o.m && !P.m && !Q.m) {
        const k = (P.c ** 2 + Q.c ** 2 - o.c ** 2) / (2 * P.c * Q.c);
        if (Math.abs(k) >= 1) return fail('Those three sides can’t meet, so there’s no triangle.', s);
        const d = Math.acos(k) / RAD;
        settle([(d - G.c) / G.m]);
        add(`Get cos ${up(s)} alone`, `cos ${up(s)} = {${P.text}^2 + ${Q.text}^2 - ${o.text}^2/2 · ${P.text} · ${Q.text}} ${eqn(k)},  ${up(s)} ${eqn(d)}°`);
        add(`Angle ${up(s)} is ${G.text}, so get ${v}`, answers(xs));
      } else {
        settle(hunt((x) => at(P, x) ** 2 + at(Q, x) ** 2 - 2 * at(P, x) * at(Q, x) * cos(at(G, x)) - at(o, x) ** 2, [o, P, Q, G]));
        add('Find where both sides match', answers(xs), HUNTED);
      }
      teachX('Three sides and one angle: the **law of cosines** has all four in it, so it’s an equation with only one unknown.', eq, `${v} ${exactly(xs[0]) ? '=' : '≈'} ${np(xs[0])}${xs.length > 1 ? `, or ${np(xs[1])}` : ''}.`, xs.length > 1 ? `What’s the smaller value of ${v} that works?` : `What’s ${v}?`);
    }
  }
  const found = xs.map((x) => ({ x, parts: fits(x)! }));
  // One typed with x comes out as a number now.
  const show = letters.map((p) => `${p} ${putBack(T[p]!.text, v, xs[0], found[0].parts[p]!)}${p < 'a' ? '°' : ''}`);
  add(`Put ${v} back in${xs.length > 1 ? ` (${v} ${plainEq(xs[0])} first)` : ''}`, show.join(',  '), undefined, 'back');
  const p0 = letters[0];
  asks.push(askNum({ id: 'back', teach: `That’s ${v}, not a part of the triangle yet. Put it back into each expression.`, prompt: `So what’s ${nameOf(p0)}${p0 < 'a' ? ', in degrees' : ''}${xs.length > 1 ? `, when ${v} is ${np(xs[0])}` : ''}?`, context: `${p0} = ${T[p0]!.text}`, answer: found[0].parts[p0]!, places: 1, why: `Put ${np(xs[0])} in for ${v}.`, after: `${p0} ${eqn(found[0].parts[p0]!)}${p0 < 'a' ? '°' : ''}` }));
  return { v, found, plain: typed.filter((p) => !letters.includes(p)), letters, label };
}
const plainEq = (x: number) => `${exactly(x) ? '=' : '≈'} ${np(x)}`;

/** "= 2(33) + 5 = 71": an expression with x put in, and what it comes to. */
export const putBack = (text: Markup, v: string, x: number, value: number): Markup => (text === v ? eqn(value) : `= ${text.replace(new RegExp(v, 'g'), `(${n(x)})`).replace(/^\(([\d.]+)\)(?= )/, '$1')} ${eqn(value)}`);

/** The angles to draw while typing, once x can be worked out. */
export function shapeWithX(i: Inputs): [number, number, number] | null {
  if (!hasLetter(i)) return null;
  try {
    const w = complete(solveX(i, () => {}, []).found[0].parts);
    return w && [w.A, w.B, w.C];
  } catch {
    return null;
  }
}
