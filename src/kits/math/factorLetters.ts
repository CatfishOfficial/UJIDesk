import { trimPoly, type Poly } from '../../math/poly';
import { toPlain, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askPick, fail, stepList, type KitOk } from '../kit';
import { join, line, nameOf, readParts, times, type Mono } from './like';

/**
 * Factoring with more than one letter: 3x²y + 6xy², x² − 4y², ax + ay + bx + by.
 * When the powers trade evenly between two groups of letters (x²; xy; y²), it's
 * really one letter in disguise, so the one-letter factoring does the work and
 * the other letters are put back after.
 */

type FactorInto = (p: Poly) => { front: Rational; zeros: number; parts: { q: Poly; times: number }[]; ways: { from: Poly; way: { name: string; why?: string } }[] };
const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const abs = (v: bigint) => (v < 0n ? -v : v);
const gcdB = (a: bigint, b: bigint): bigint => (b ? gcdB(b, a % b) : abs(a));
const lettersOf = (list: Mono[]) => [...new Set(list.flatMap((m) => Object.keys(m.v)))].sort();
/** Like terms joined, the first letter's highest power first: x², xy, y². The sign in front is decided by that one. */
const joined = (list: Mono[]): Mono[] => {
  const ls = lettersOf(list);
  return join(list).filter((g) => !g.sum.isZero()).map((g) => ({ c: g.sum, v: g.of[0].v }))
    .sort((a, b) => { for (const l of ls) { const d = (b.v[l] ?? 0) - (a.v[l] ?? 0); if (d) return d; } return 0; });
};
const spread = (a: Mono[], b: Mono[]) => joined(a.flatMap((x) => b.map((y) => times(x, y))));
const same = (a: Mono[], b: Mono[]) => a.length === b.length && a.every((m) => b.some((k) => nameOf(k) === nameOf(m) && k.c.equals(m.c)));
const minus = (l: Mono[]) => l.map((m) => ({ ...m, c: m.c.neg() }));
const power = (v: Record<string, number>, k: number): Mono => ({ c: R(1), v: Object.fromEntries(Object.entries(v).filter(([, e]) => e * k).map(([l, e]) => [l, e * k])) });

/** What every term has in it, with the first term's sign if that's a minus. */
export function shared(list: Mono[]): Mono {
  const num = list.reduce((g, m) => gcdB(g, m.c.n), 0n);
  const den = list.reduce((d, m) => (d * m.c.d) / gcdB(d, m.c.d), 1n);
  const c = R(num, den);
  const v: Record<string, number> = {};
  for (const l of lettersOf(list)) { const e = Math.min(...list.map((m) => m.v[l] ?? 0)); if (e) v[l] = e; }
  return { c: list[0].c.isNegative() ? c.neg() : c, v };
}
export const without = (list: Mono[], g: Mono): Mono[] => list.map((m) => ({ c: m.c.div(g.c), v: Object.fromEntries(Object.entries(m.v).map(([l, e]) => [l, e - (g.v[l] ?? 0)]).filter(([, e]) => e)) as Record<string, number> }));

interface Way { name: string; why: string; line?: Markup; parts: Mono[][] }
/** One step of breaking it up (nothing shared left in it), or null when it's as far as it goes. */
function breakUp(list: Mono[], one: FactorInto): Way | null {
  if (list.length < 2) return null;
  const ls = lettersOf(list);
  const at = (m: Mono) => ls.map((l) => m.v[l] ?? 0);
  // Do the powers all sit on one line? Then x² + 5xy + 6y² is t² + 5t + 6 with letters put back.
  const [a, b] = [at(list[0]), at(list[1])];
  const dir = a.map((e, j) => e - b[j]);
  const g = dir.reduce((x, y) => { let [p, q] = [Math.abs(x), Math.abs(y)]; while (q) [p, q] = [q, p % q]; return p; }, 0);
  const d = dir.map((e) => e / g);
  const lead = d.findIndex((e) => e);
  const ts = list.map((m) => { const e = at(m); const t = (e[lead] - b[lead]) / d[lead]; return Number.isInteger(t) && e.every((x, j) => x === b[j] + t * d[j]) ? t : null; });
  if (ts.every((t) => t !== null)) {
    const low = Math.min(...(ts as number[]));
    const deg = Math.max(...(ts as number[])) - low;
    const X = Object.fromEntries(ls.map((l, j) => [l, Math.max(0, d[j])]).filter(([, e]) => e)) as Record<string, number>;
    const Y = Object.fromEntries(ls.map((l, j) => [l, Math.max(0, -d[j])]).filter(([, e]) => e)) as Record<string, number>;
    const p: Poly = Array.from({ length: deg + 1 }, () => R(0));
    list.forEach((m, j) => { p[(ts[j] as number) - low] = m.c; });
    const back = (q: Poly): Mono[] => { const n = q.length - 1; return joined(q.map((c, k) => { const m = times(power(X, k), power(Y, n - k)); return { ...m, c }; }).reverse()); };
    if (deg > 12) return null;
    const got = one(p);
    const way = got.ways[0]?.way;
    if (way && got.parts.reduce((s, x) => s + x.times, 0) > 1) {
      const parts = got.parts.flatMap((x) => Array.from({ length: x.times }, () => back(trimPoly(x.q))));
      const two = list.length === 2 && list[1].c.isNegative();
      const twin = got.parts.length === 1 && got.parts[0].times === 2;
      const tri = list.length === 3 && deg === 2;
      const name = twin ? 'A perfect square' : tri ? 'A trinomial' : way.name === 'Try the tidy roots' ? 'Break it up' : way.name;
      const [c0, c1, c2] = p;
      const ends = c2.mul(c0);
      return { name, parts, why: twin ? 'The middle term is twice the two ends’ square roots multiplied.' : tri ? `Find two numbers that multiply to ${plain(ends.toString())} and add to ${plain(c1.toString())}.` : two && deg % 2 === 0 ? 'Two squares with a minus between them always split like this.' : list.length === 2 ? 'Two cubes have a pattern of their own.' : `Treat ${plain(line([power(X, 1)]))} as the letter, and ${plain(line([power(Y, 1)])) || '1'} rides along.` };
    }
    return null;
  }
  // Four terms: two pairs that leave the same bracket behind.
  if (list.length === 4) for (const [p, q, r, s] of [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]]) {
    const [one2, two2] = [[list[p], list[q]], [list[r], list[s]]];
    const [g1, g2] = [shared(one2), shared(two2)];
    const [r1, r2] = [without(one2, g1), without(two2, g2)];
    const flip = same(r1, minus(r2));
    if (!same(r1, r2) && !flip) continue;
    const k2 = flip ? { ...g2, c: g2.c.neg() } : g2;
    return { name: 'Group in pairs', why: 'Each pair leaves the same bracket behind, so take that out too.', line: `${wrap([g1], r1)} ${k2.c.isNegative() ? '-' : '+'} ${wrap([{ ...k2, c: k2.c.abs() }], r1)}`, parts: [r1, [g1, k2]] };
  }
  return null;
}
const wrap = (k: Mono[], inside: Mono[]): Markup => { const f = line(k); return `${f === '1' ? '' : f}(${line(inside)})`; };

export function factorLetters(raw: string, one: FactorInto): KitOk {
  const list = joined(readParts(raw).flatMap((p) => p.list));
  const ls = lettersOf(list);
  if (!list.length || !ls.length) return fail('There’s no letter left in it, so there’s nothing to factor.', 'f');
  if (list.some((m) => abs(m.c.n) > 10n ** 12n)) return fail('Those numbers are too big to factor here.', 'f');
  const front = shared(list);
  const rest = without(list, front);
  const { steps, add } = stepList();
  const had = nameOf(front) !== '' || !front.c.isOne();
  if (list.length === 1) return fail('That’s one term, so it’s already all multiplied together.', 'f');
  if (had) add(nameOf(front) || !front.c.equals(R(-1)) ? 'Take out what every term shares' : 'Take out the minus', `${line(list)} = ${out(front, [rest])}`, 'The biggest number that goes into all of them, and each letter they all have.', 'gcf');
  const done: Mono[][] = [];
  const ways: { from: Mono[]; way: Way }[] = [];
  const go = (f: Mono[]) => {
    const way = f.length > 1 ? breakUp(f, one) : null;
    if (!way) { done.push(f); return; }
    ways.push({ from: f, way });
    way.parts.forEach(go);
  };
  go(rest);
  for (const { from, way } of ways) add(way.name, `${line(from)} = ${way.line ? `${way.line} = ` : ''}${out({ c: R(1), v: {} }, way.parts)}`, way.why, 'way');
  const answer = out(front, done);
  // It has to multiply back to what was typed.
  if (!same(done.reduce((p, q) => spread(p, q), [front]), list)) return fail('UJI couldn’t factor that one.', 'f');
  const whole = !had && !ways.length;
  if (whole) add('It doesn’t break up', answer, 'The terms share nothing, and it isn’t a difference of squares, a pair of cubes, a trinomial or four terms that pair up.', 'way');
  else if (steps.length > 1) add('All together', `${line(list)} = ${answer}`);
  const ONE_SHY = ls.map((l) => ({ ...front, v: { ...front.v, [l]: Math.max(0, (front.v[l] ?? 0) - 1) } })).filter((m) => (front.v[ls[0]] ?? 0) >= 0 && nameOf(m) !== nameOf(front)).map((m) => ({ ...m, v: Object.fromEntries(Object.entries(m.v).filter(([, e]) => e)) }));
  const asks: KitOk['asks'] = [];
  if (had) asks.push(askPick({ id: 'gcf', teach: 'Look at the numbers first, then each letter on its own. A letter comes out only if **every** term has it, and only as many as the smallest power.', prompt: 'What can you take out of every term?', context: line(list), options: [...new Set([plain(line([front])), ...ONE_SHY.map((m) => plain(line([m]))), plain(line([{ ...times(front, { c: R(1), v: { [ls[0]]: 1 } }) }])), 'nothing'])], why: 'Every term has it, so it comes out in front.', after: out(front, [rest]) }));
  const w = ways[0];
  if (w) {
    const names = ['Difference of squares', 'A perfect square', 'Group in pairs', 'A trinomial'];
    asks.push(askPick({ id: 'way', teach: 'Count the terms. **Two**: look for squares or cubes. **Three**: a trinomial, with the second letter riding along. **Four**: try pairs.', prompt: 'Which way in fits here?', context: line(w.from), options: [w.way.name, ...names.filter((x) => x !== w.way.name).slice(0, 3)], why: w.way.why, after: out({ c: R(1), v: {} }, w.way.parts) }));
  } else if (whole) asks.push(askPick({ id: 'way', teach: 'Some expressions are like prime numbers: nothing smaller multiplies to them.', prompt: 'Can this one be broken up with whole numbers?', context: answer, options: ['No, it’s prime', 'Yes'], why: 'None of the ways in work.', after: answer }));
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 24 ? 'lg' : 'xl', steps, label: `Factor ${plain(line(list))}`,
    caption: whole ? 'It doesn’t factor with whole numbers. It’s prime.' : undefined,
    asks,
    guide: {
      goal: `Break ${plain(line(list))} into pieces that multiply to it.`,
      idea: 'More letters, same moves. Take out what they all share, then look for a pattern. In x² + 5xy + 6y² the y just rides along: it’s x² + 5x + 6 with a y on every second number.',
      plan: ['Take out the biggest number and every letter all the terms have.', 'Two terms: squares or cubes? Three: a trinomial? Four: pairs?', 'Do the same to each bracket until nothing breaks up.'],
      watch: ['Take the **smallest** power of each letter, not the biggest.', 'x² + y² doesn’t factor.'],
      check: 'Multiply it back out: you should get what you started with.',
    },
  };
}
/** 3xy(x + 2y)², with twins written as a power. */
function out(front: Mono, parts: Mono[][]): Markup {
  const f = line([front]);
  const lead = f === '1' ? '' : f === '-1' ? '-' : f;
  const groups: { p: Mono[]; n: number }[] = [];
  for (const p of parts) { const was = groups.find((x) => same(x.p, p)); if (was) was.n++; else groups.push({ p, n: 1 }); }
  if (!lead && groups.length === 1 && groups[0].n === 1) return line(groups[0].p);
  return `${lead}${groups.map((x) => `(${line(x.p)})${x.n > 1 ? `^${x.n}` : ''}`).join('')}`;
}
