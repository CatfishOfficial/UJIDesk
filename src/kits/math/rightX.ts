import { rightTriangle } from '../../links/sets';
import type { SolvedView } from '../../components/tools/problem/types';
import { readNumber } from '../../math/surd';
import { KitError, askNum, cap, eqn, exactly, fail, n, np, stepList, type Inputs, type KitOk } from '../kit';
import { plain } from './geo';
import { at, hasLetter, huntX, poly3, putBack, quad, readExpr, wrap, type Expr } from './triangleX';

/** Right triangles with x in their sides or angle, for the Pythagorean and SOH CAH TOA tools. */

type P = 'angle' | 'opp' | 'adj' | 'hyp';
export interface RightNames {
  /** Which box each part is typed in, what it's called, and its letter in the working. */
  parts: Partial<Record<P, { key: string; say: string; sym: string }>>;
}
const RAD = Math.PI / 180;
const RATIO = { opphyp: ['sin', 'opp', 'hyp'], adjhyp: ['cos', 'adj', 'hyp'], oppadj: ['tan', 'opp', 'adj'] } as const;
const fn = { sin: (d: number) => Math.sin(d * RAD), cos: (d: number) => Math.cos(d * RAD), tan: (d: number) => Math.tan(d * RAD) };
const inv = { sin: Math.asin, cos: Math.acos, tan: Math.atan };

/** Whether this needs x worked out. A lone x beside two numbers just marks the side to find. */
export function needsX(i: Inputs, names: RightNames): boolean {
  const keys = Object.values(names.parts).map((p) => p.key);
  if (!hasLetter(i, keys)) return false;
  const typed = keys.filter((k) => (i[k] ?? '').replace(/°/g, '').trim() && i[k].trim() !== '?');
  const lone = typed.filter((k) => /^[a-z]$/i.test(i[k].replace(/°/g, '').trim()));
  const numbers = typed.filter((k) => readNumber(i[k].replace(/°/g, '')));
  return !(lone.length === 1 && numbers.length === typed.length - 1 && numbers.length <= 2);
}
/** The same boxes with a lone x emptied, for the solver that only reads numbers. */
export const dropLone = (i: Inputs, keys: string[]): Inputs => ({ ...i, ...Object.fromEntries(keys.filter((k) => /^[a-z]$/i.test((i[k] ?? '').replace(/°/g, '').trim())).map((k) => [k, ''])) });

export function rightWithX(i: Inputs, names: RightNames): SolvedView {
  try {
    const { asks, guide, ...r } = work(i, names);
    return { ...r, workHeader: r.label!, decisions: () => asks, guide: { ...guide, khan: [] } };
  } catch (e) {
    if (e instanceof KitError) return { ok: false, error: e.message, field: e.field };
    throw e;
  }
}

function work(i: Inputs, { parts }: RightNames): KitOk {
  const N = parts as Record<P, { key: string; say: string; sym: string }>;
  const T: Partial<Record<P, Expr>> = {};
  const seen = new Set<string>();
  const all = (['angle', 'opp', 'adj', 'hyp'] as P[]).filter((p) => N[p]);
  for (const p of all) {
    const raw = (i[N[p].key] ?? '').trim();
    const r = readExpr(raw === '?' ? '' : raw, N[p].key, `the ${N[p].say}`);
    if (!r) continue;
    T[p] = r.e;
    if (r.v) seen.add(r.v);
    else if (r.e.c <= 0 || (p === 'angle' && r.e.c >= 90)) fail(p === 'angle' ? 'The angle has to be between 0° and 90° in a right triangle.' : `The ${N[p].say} has to be more than 0.`, N[p].key);
  }
  if (seen.size > 1) fail(`Use one letter for the unknown: I see ${[...seen].join(' and ')}.`);
  const v = [...seen][0];
  const typed = all.filter((p) => T[p]);
  const letters = typed.filter((p) => T[p]!.m);
  const sides = (['opp', 'adj', 'hyp'] as const).filter((p) => T[p]);
  if (typed.length < 3) fail(`${v} is one more thing to find, so UJI needs ${N.angle ? 'three things: the angle and two sides, or all three sides' : 'all three sides'}.`, N[all.find((p) => !T[p])!].key);
  if (typed.length > 3) fail('Three things are enough: the angle and two sides, or all three sides. Clear one so nothing disagrees.');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const sym = (p: P) => N[p].sym;
  let xs: number[] = [];
  const fits = (x: number) => typed.every((p) => at(T[p]!, x) > 1e-7 && (p !== 'angle' || at(T[p]!, x) < 90)) && (!T.hyp || sides.every((p) => p === 'hyp' || at(T[p]!, x) < at(T.hyp!, x)));
  const settle = (list: number[]) => {
    xs = [...new Set(list.filter((x) => Number.isFinite(x) && fits(x)).map((x) => Number(x.toPrecision(12))))].sort((p, q) => p - q);
    if (!xs.length) fail(list.length ? `${v} would be ${list.map((x) => np(Number(x.toPrecision(5)))).join(' or ')}, and that doesn’t make a real triangle. Check the parts.` : `No value of ${v} makes a right triangle with those parts. Check them.`, N[letters[0]].key);
  };
  const say = (list: number[]) => list.map((x) => `${v} ${eqn(x)}`).join('  "or"  ');
  const dropped = (list: number[]) => { const bad = list.filter((x) => !xs.some((y) => Math.abs(y - x) < 1e-6 * Math.max(1, Math.abs(x)))); return bad.length ? `${bad.map((x) => np(x)).join(' and ')} would make a side 0 or less, so leave it out.` : undefined; };
  const ask = (teach: string, eq: string, why: string) => asks.push(askNum({ id: 'x', teach, prompt: xs.length > 1 ? `What’s the smaller value of ${v} that works?` : `What’s ${v}?`, context: eq, answer: xs[0], places: 1, why, after: say(xs) }));

  if (sides.length === 3) {
    const [a, b, c] = [T.opp!, T.adj!, T.hyp!];
    const eq = `${wrap(a)}^2 + ${wrap(b)}^2 = ${wrap(c)}^2`;
    add('Pythagoras: leg² + leg² = hypotenuse²', eq, undefined, 'x');
    const co = [a.m ** 2 + b.m ** 2 - c.m ** 2, 2 * (a.m * a.c + b.m * b.c - c.m * c.c), a.c ** 2 + b.c ** 2 - c.c ** 2];
    const s = (Math.abs(co[0]) > 1e-12 ? co[0] : co[1]) < 0 ? -1 : 1;
    const [p, q, r] = co.map((k) => k * s);
    const list = quad(p, q, r).sort((x, y) => x - y);
    settle(list);
    add('Multiply out and gather everything on one side', `${poly3(p, q, r, v)} = 0`, Math.abs(p) < 1e-12 ? `The ${v}² terms cancel.` : undefined);
    add(list.length > 1 ? 'Solve the quadratic' : `So ${v} is`, say(list), dropped(list));
    ask('All three sides are written with one unknown, so **Pythagoras** is an equation you can solve. Multiply out the squares, then get everything on one side.', eq, `It comes to ${plain(poly3(p, q, r, v))} = 0.`);
  } else {
    const A = T.angle!;
    const [f, top, foot] = RATIO[sides.join('') as keyof typeof RATIO] ?? RATIO[[...sides].reverse().join('') as keyof typeof RATIO];
    const [t, b] = [T[top]!, T[foot]!];
    const eq = `${f} ${A.m ? `(${A.text})` : `${A.text}°`} = {${t.text}/${b.text}}`;
    add(`${f} is ${N[top].say} over ${N[foot].say}`, eq, undefined, 'x');
    if (!A.m) {
      const k = fn[f](A.c);
      const [m, c] = [t.m - k * b.m, k * b.c - t.c];
      if (Math.abs(m) < 1e-12) fail(`The ${v}’s cancel out, so ${v} can’t be found from these.`, N[letters[0]].key);
      settle([c / m]);
      add(`Multiply both sides by the ${N[foot].say}`, `${t.text} = ${n(k)}${b.m ? wrap(b) : ` · ${b.text}`}`, `${f} ${np(A.c)}° ${exactly(k) ? '=' : '≈'} ${np(k)}.`);
      if (Math.abs(m - 1) > 1e-9 || t.c) add(`Get the ${v}’s together`, `${n(Number(Math.abs(m).toPrecision(5)))}${v} = ${n(Number((c * Math.sign(m)).toPrecision(5)))}`);
      add(`So ${v} is`, say(xs));
    } else if (!t.m && !b.m) {
      const k = t.c / b.c;
      if (f !== 'tan' && k >= 1) fail('The hypotenuse is always the longest side.', N.hyp.key);
      const d = inv[f](k) / RAD;
      settle([(d - A.c) / A.m]);
      add(`Undo the ${{ sin: 'sine', cos: 'cosine', tan: 'tangent' }[f]}`, `${A.text} = ${f}^{-1}(${n(Number(k.toPrecision(4)))}) ${eqn(d)}°`);
      add(`Get ${v} alone`, say(xs));
    } else {
      settle(huntX((x) => at(t, x) - fn[f](at(A, x)) * at(b, x), [A, t, b], [A], 90));
      add('Find where both sides match', say(xs), `There’s no tidy way to get ${v} alone here. Graph both sides and see where they cross: that’s what UJI did.`);
    }
    ask(`The two sides are the **${N[top].say}** and the **${N[foot].say}**, so the ratio is **${f}**. Put everything in, ${v} and all, and solve.`, eq, `${v} ${plain(eqn(xs[0]))}.`);
  }
  const x = xs[0];
  const val = Object.fromEntries(typed.map((p) => [p, at(T[p]!, x)])) as Record<P, number>;
  add(`Put ${v} back in${xs.length > 1 ? ` (the first one)` : ''}`, letters.map((p) => `${sym(p)} ${putBack(T[p]!.text, v, x, val[p])}${p === 'angle' ? '°' : ''}`).join(',  '), undefined, 'back');
  const p0 = letters[0];
  asks.push(askNum({ id: 'back', teach: `That’s ${v}, not a side or an angle yet. Put it back into each expression.`, prompt: `So what’s the ${N[p0].say}?`, context: `${sym(p0)} = ${T[p0]!.text}`, answer: val[p0], places: 1, why: `Put ${np(x)} in for ${v}.`, after: `${sym(p0)} ${eqn(val[p0])}` }));
  const out: string[] = [...letters].map((p) => `${sym(p)} ${eqn(val[p])}${p === 'angle' ? '°' : ''}`);
  if (sides.length === 2) {
    const miss = (['opp', 'adj', 'hyp'] as const).find((p) => !T[p])!;
    const [p, q] = sides.map((s) => val[s]);
    const got = miss === 'hyp' ? Math.hypot(p, q) : Math.sqrt(val.hyp ** 2 - val[miss === 'opp' ? 'adj' : 'opp'] ** 2);
    val[miss] = got;
    add(`The ${N[miss].say}: Pythagoras`, miss === 'hyp' ? `${sym(miss)} = √{${n(p)}^2 + ${n(q)}^2} ${eqn(got)}` : `${sym(miss)} = √{${n(val.hyp)}^2 - ${n(val[miss === 'opp' ? 'adj' : 'opp'])}^2} ${eqn(got)}`, undefined, 'last');
    asks.push(askNum({ id: 'last', teach: 'It’s a right triangle, so Pythagoras gives the last side.', prompt: `What’s the ${N[miss].say}?`, answer: got, places: 1, why: `${sym(miss)} ${plain(eqn(got))}.`, after: `${sym(miss)} ${eqn(got)}` }));
    out.push(`${sym(miss)} ${eqn(got)}`);
  }
  const answer = [say(xs), ...out].join(',  ');
  const more = xs.slice(1).map((y) => ({ label: `With ${v} ${exactly(y) ? '=' : '≈'} ${np(y)}`, value: letters.map((p) => `${sym(p)} ${eqn(at(T[p]!, y))}${p === 'angle' ? '°' : ''}`).join(',  ') }));
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, details: more.length ? more : undefined,
    label: `Right triangle with ${typed.map((p) => `${sym(p)} = ${T[p]!.text.replace(/-/g, '−')}${p === 'angle' ? '°' : ''}`).join(', ')}`,
    caption: more.length ? `Two values of ${v} work.` : `Found ${v} first, then put it back in.`,
    things: [rightTriangle(val.opp, val.adj)],
    quantities: [{ key: 'x', label: v, symbol: v, value: x }, ...(['opp', 'adj', 'hyp'] as const).map((p) => ({ key: N[p].key, label: cap(N[p].say), symbol: sym(p), value: val[p] }))],
    asks,
    guide: {
      goal: `Find ${v}, then the sides.`,
      idea: sides.length === 3 ? '**Pythagoras** works with letters too: square each side, x and all, and you get an equation to solve.' : 'A **trig ratio** works with letters too: pick sine, cosine or tangent from the two sides you have, and solve the equation.',
      plan: [sides.length === 3 ? 'Write leg² + leg² = hypotenuse².' : 'Name the two sides and pick the ratio.', `Solve for ${v}.`, 'Put it back into each expression.'],
      watch: [...(sides.length === 3 ? ['(x + 2)² is x² + 4x + 4, not x² + 4.', `A quadratic can give two answers. Throw out any ${v} that makes a side negative.`] : ['The calculator has to be in degrees.']), `${v} usually isn’t the answer: the question wants the side it’s in.`],
      check: 'The two shorter sides squared should add up to the longest one squared.',
    },
  };
}

/** The shape to draw while typing, once x can be worked out. */
export function rightShape(i: Inputs, names: RightNames): { base: number; height: number } | null {
  if (!needsX(i, names)) return null;
  const r = rightWithX(i, names);
  const q = (k?: string) => (r.ok ? r.quantities?.find((x) => x.key === k)?.value : undefined);
  const [h, b] = [q(names.parts.opp!.key), q(names.parts.adj!.key)];
  return h && b ? { base: b, height: h } : null;
}
