import type { Markup } from '../../math/markup';
import { addPoly, coef, degree, evalPoly, evalPolyExact, fmtPoly, lcmDenominators, mulPoly, scalePoly, subPoly, trimPoly, type Poly } from '../../math/poly';
import { fmtR } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, askPick, fail, int, khan, np, nz, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Plot } from '../figures';
import { plain, R } from './geo';
import { realRoots, surdPair, type Root } from './roots';
import { sqrtRational } from '../../math/surd';
import { facM, factor } from './rational';
import { polyOfTwo, type TwoVar } from './twoVar';

/** Two curves meeting: a line with a parabola or circle, two parabolas, or two curves in x² and y². */

const M1 = R(-1);
const terms = (p: TwoVar) => { const out: { a: number; b: number; c: Rational }[] = []; for (let a = 0; a <= p.degree; a++) for (let b = 0; a + b <= p.degree; b++) { const c = p.get(a, b); if (!c.isZero()) out.push({ a, b, c }); } return out; };
/** The equation as "y = …", when y shows up once, on its own. */
function alone(p: TwoVar, y: 'x' | 'y'): Poly | null {
  const ts = terms(p).map((t) => (y === 'y' ? { x: t.a, y: t.b, c: t.c } : { x: t.b, y: t.a, c: t.c }));
  const mine = ts.filter((t) => t.y);
  if (mine.length !== 1 || mine[0].y !== 1 || mine[0].x) return null;
  const out: Poly = [R(0)];
  for (const t of ts) if (!t.y) { while (out.length <= t.x) out.push(R(0)); out[t.x] = t.c.neg().div(mine[0].c); }
  return trimPoly(out);
}
const kind = (p: TwoVar): string => {
  const [a, b, xy] = [p.get(2, 0), p.get(0, 2), p.get(1, 1)];
  if (p.degree === 1) return 'line';
  if (p.degree > 2) return 'curve';
  if (!xy.isZero()) return 'hyperbola';
  if (a.isZero() || b.isZero()) return 'parabola';
  return a.equals(b) ? 'circle' : a.sign() === b.sign() ? 'ellipse' : 'hyperbola';
};
const show = (p: TwoVar): Markup => {
  const ts = terms(p).filter((t) => t.a || t.b).sort((s, t) => t.a + t.b - s.a - s.b || t.a - s.a);
  const flip = ts[0]?.c.isNegative();
  const c0 = p.get(0, 0);
  const lead = ts.map((t, i) => { const c = flip ? t.c.neg() : t.c; const v = `${t.a ? `x${t.a > 1 ? `^${t.a}` : ''}` : ''}${t.b ? `y${t.b > 1 ? `^${t.b}` : ''}` : ''}`; const m = c.abs(); return `${i ? (c.isNegative() ? ' - ' : ' + ') : c.isNegative() ? '-' : ''}${m.isOne() ? '' : fmtR(m)}${v}`; }).join('');
  return `${lead} = ${fmtR(flip ? c0 : c0.neg())}`;
};
/** The way it was typed when that's already “y = …”. */
const asTyped = (src: string, p: TwoVar): Markup => { const v = /^\s*([xy])\s*=/i.exec(src)?.[1].toLowerCase() as 'x' | 'y' | undefined; const f = v && alone(p, v); return f ? `${v} = ${fmtPoly(f, v === 'y' ? 'x' : 'y')}` : show(p); };
const cls = (r: Root) => (r.r ? '=' : /√/.test(r.m) ? '=' : '≈');
interface Hit { x: Root; y: { v: number; m: Markup } }
const pt = (h: Hit): Markup => `(${h.x.m}, ${h.y.m})`;

function solve(i: Inputs): KitOk {
  const [p, q] = [polyOfTwo(text(i, 'p', 'Type the first equation, like y = x² − 2x − 1.'), 'p'), polyOfTwo(text(i, 'q', 'Type the second equation, like y = x + 3.'), 'q')];
  for (const [e, k] of [[p, 'p'], [q, 'q']] as const) if (!terms(e).some((t) => t.a || t.b)) fail('That equation has no x or y left in it.', k);
  if (p.degree <= 1 && q.degree <= 1) fail('Those are both straight lines, so use Systems.', 'q');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const names = [kind(p), kind(q)];
  // Solve the simplest one for a letter: a line first, then the lower power.
  const ways = ([[p, q, 0], [q, p, 1]] as const).flatMap(([e, other, w]) => (['y', 'x'] as const).map((v) => ({ e, other, w, v, f: alone(e, v) }))).filter((c): c is typeof c & { f: Poly } => !!c.f).sort((a, b) => degree(a.f) - degree(b.f) || Number(a.v === 'x') - Number(b.v === 'x'));
  let hits: Hit[] = [];
  let complexNote = false;
  if (ways.length) {
    const { e, other, v, f } = ways[0];
    const u = v === 'y' ? 'x' : 'y';
    const both = alone(other, v);
    const swap = (list: Hit[]) => (v === 'y' ? list : list.map((h) => ({ x: { v: h.y.v, m: h.y.m, times: h.x.times }, y: { v: h.x.v, m: h.x.m } })));
    let poly: Poly = [R(0)];
    if (both) {
      add(`Both equal ${v}, so they equal each other`, `${fmtPoly(both, u)} = ${fmtPoly(f, u)}`, `Where two curves meet, they have the same ${v}.`, 'sub');
      poly = subPoly(both, f);
    } else {
      const first = show(e);
      if (`${v} = ${fmtPoly(f, u)}` !== first) add(`Get ${v} on its own in the simpler one`, `${v} = ${fmtPoly(f, u)}`, undefined, 'sub');
      const parts = terms(other).map((t) => (v === 'y' ? { u: t.a, v: t.b, c: t.c } : { u: t.b, v: t.a, c: t.c }));
      const c0 = other.get(0, 0);
      const seen = parts.filter((t) => t.u || t.v).sort((a, b) => b.u - a.u);
      const line = seen.map((t, j) => { const m = t.c.abs(); const c = `${m.isOne() && (t.u || t.v) ? '' : fmtR(m)}${t.u ? `${u}${t.u > 1 ? `^${t.u}` : ''}` : ''}${t.v ? `${t.u || !m.isOne() ? '' : ''}(${fmtPoly(f, u)})${t.v > 1 ? `^${t.v}` : ''}` : ''}`; return `${j ? (t.c.isNegative() ? ' - ' : ' + ') : t.c.isNegative() ? '-' : ''}${c}`; }).join('');
      add(`Put that in for ${v} in the other one`, `${line} = ${fmtR(c0.neg())}`, `Now there’s only ${u}.`, 'sub');
      for (const t of parts) { let term: Poly = [...Array.from({ length: t.u }, () => R(0)), t.c]; for (let j = 0; j < t.v; j++) term = mulPoly(term, f); poly = addPoly(poly, term); }
      if (degree(poly) > 8) fail('That one gets too big: the powers go past 8.', 'q');
    }
    asks.push(askPick({ id: 'sub', teach: both ? `Where they cross, both curves have the same **${v}**. Both are already “${v} = …”, so set the two right sides equal.` : `Get one letter on its own in the simpler equation, then put that whole thing in place of ${v} in the other. That’s **substitution**.`, prompt: both ? 'What do you write first?' : `What goes in for ${v}?`, options: (both ? [`${plain(fmtPoly(both, u))} = ${plain(fmtPoly(f, u))}`, `${plain(fmtPoly(both, u))} + ${plain(fmtPoly(f, u))} = 0`, `${u} = ${v}`] : [plain(fmtPoly(f, u)), plain(fmtPoly(scalePoly(f, M1), u)), u]).filter((o, j, a) => a.indexOf(o) === j), why: `Then there’s only ${u} left.`, after: both ? `${fmtPoly(both, u)} = ${fmtPoly(f, u)}` : `${v} = ${fmtPoly(f, u)}` }));
    const L = lcmDenominators(poly);
    poly = scalePoly(poly, R(coef(poly, Math.max(0, degree(poly))).isNegative() ? -L : L));
    if (degree(poly) < 0) fail('Those two are the same curve, so they meet everywhere.', 'q');
    add('Everything on one side', `${fmtPoly(poly, u)} = 0`, undefined, 'poly');
    if (degree(poly) === 0) { complexNote = true; }
    const roots = degree(poly) > 0 ? realRoots(poly).filter((r, j, a) => a.findIndex((s) => Math.abs(s.v - r.v) < 1e-9) === j).sort((a, b) => a.v - b.v) : [];
    if (degree(poly) === 2) {
      const [c, b, a] = [coef(poly, 0), coef(poly, 1), coef(poly, 2)];
      const disc = b.mul(b).sub(a.mul(c).mul(R(4)));
      if (disc.isNegative()) add('The discriminant is negative', `b^2 - 4ac = ${fmtR(disc)}`, 'So no real number works: the curves never touch.', 'poly');
      asks.push(askNum({ id: 'poly', teach: 'Move everything to one side, and it’s an ordinary quadratic. Its **discriminant**, b² − 4ac, already says how many times the curves meet: positive means twice, 0 means once, negative means never.', prompt: 'What’s b² − 4ac?', context: `${fmtPoly(poly, u)} = 0`, answer: disc.toNumber(), why: disc.isNegative() ? 'Negative, so they never meet.' : disc.isZero() ? 'Zero: they just touch, once.' : 'Positive, so they meet twice.', after: `b^2 - 4ac = ${fmtR(disc)}` }));
    }
    if (roots.length) {
      const exact = roots.every((r) => r.r);
      add(exact && degree(poly) > 1 ? 'Factor and solve' : degree(poly) === 2 ? 'Quadratic formula' : 'Solve it', `${exact && degree(poly) > 1 ? `${u === 'x' ? facM(factor(poly)) : facM(factor(poly), 'y')} = 0  →  ` : ''}${roots.map((r) => `${u} ${cls(r)} ${r.m}`).join(',  ')}`, undefined, 'root');
      const val = (r: Root): { v: number; m: Markup } => {
        if (r.r) { const y = evalPolyExact(f, r.r); return { v: y.toNumber(), m: fmtR(y) }; }
        const y = evalPoly(f, r.v);
        if (degree(f) < 1) return { v: y, m: fmtR(f[0]) };
        // A straight line keeps the root exact: y = x + 1 at (−1 + √19)/2 is (1 + √19)/2.
        if (degree(f) === 1 && degree(poly) === 2) {
          const [c, b, a] = [coef(poly, 0), coef(poly, 1), coef(poly, 2)];
          const s = sqrtRational(b.mul(b).sub(a.mul(c).mul(R(4))));
          const mid = b.neg().div(a.mul(R(2))).mul(coef(f, 1)).add(coef(f, 0));
          const k = s.c.div(a.mul(R(2))).mul(coef(f, 1)).mul(R(r.v > -b.toNumber() / (2 * a.toNumber()) ? 1 : -1));
          return { v: y, m: surdPair(mid, k.abs(), s.r, k.isNegative() ? -1 : 1) };
        }
        return { v: y, m: np(y).replace('−', '-') };
      };
      const list: Hit[] = roots.map((r) => ({ x: r, y: val(r) }));
      add(`Put each one back to get ${v}`, list.map((h) => `${v} = ${degree(f) < 1 ? '' : `${h.x.r ? fmtPoly(f, u).replace(new RegExp(`^${u}(?!\\^)`), h.x.m).replace(new RegExp(`^${u}`), `(${h.x.m})`).replace(new RegExp(`(\\d|[-+·] )${u}`, 'g'), `$1(${h.x.m})`).replace(new RegExp(`^-${u}`), `-(${h.x.m})`) : fmtPoly(f, u)} ${h.x.r || /[√]/.test(h.y.m) ? '=' : '≈'} `}${h.y.m}`).slice(0, 4).join(',   '), `Use the simpler equation, ${v} = ${plain(fmtPoly(f, u))}.`, 'back');
      const big = roots[roots.length - 1];
      asks.push(askNum({ id: 'root', teach: `Solve it for ${u} by factoring or the quadratic formula.`, prompt: roots.length > 1 ? `What’s the bigger ${u}?` : `What’s ${u}?`, context: `${fmtPoly(poly, u)} = 0`, label: u, answer: big.v, places: 2, why: `${plain(roots.map((r) => `${u} ${cls(r)} ${r.m}`).join(' or '))}.`, after: roots.map((r) => `${u} ${cls(r)} ${r.m}`).join(',  ') }));
      asks.push(askNum({ id: 'back', teach: `Each ${u} has its own ${v}. Put it back into the **simpler** equation.`, prompt: `When ${u} ${cls(big)} ${plain(big.m)}, what’s ${v}?`, context: `${v} = ${fmtPoly(f, u)}`, label: v, answer: list[list.length - 1].y.v, places: 2, why: `So one meeting point is ${plain(pt(swap([list[list.length - 1]])[0]))}.`, after: pt(swap([list[list.length - 1]])[0]) }));
      hits = swap(list);
    }
    if (complexNote) asks.push(askPick({ id: 'poly', teach: 'When the letters all cancel, look at what’s left.', prompt: `What does $${fmtPoly(poly, u)} = 0$ tell you?`, options: ['They never meet', 'They meet everywhere', 'They meet once'], why: 'It’s never true.', after: '"no solution"' }));
  } else {
    // Only x², y² and numbers in both: a linear system in x² and y².
    const ok = (e: TwoVar) => terms(e).every((t) => (t.a === 0 && t.b === 0) || (t.a === 2 && t.b === 0) || (t.a === 0 && t.b === 2));
    if (!ok(p) || !ok(q)) fail('UJI needs one of these to give y (or x) on its own, like y = x² + 1 or x + y = 5, or both to have only x² and y².', 'q');
    const [a, b, c] = [p.get(2, 0), p.get(0, 2), p.get(0, 0).neg()];
    const [d, e, f] = [q.get(2, 0), q.get(0, 2), q.get(0, 0).neg()];
    const det = a.mul(e).sub(b.mul(d));
    if (det.isZero()) fail(a.mul(f).equals(c.mul(d)) && b.mul(f).equals(c.mul(e)) ? 'Those two are the same curve, so they meet everywhere.' : 'Those two never meet: they’re the same shape at different sizes.', 'q');
    const X = c.mul(e).sub(b.mul(f)).div(det);
    const Y = a.mul(f).sub(c.mul(d)).div(det);
    const [k1, k2] = [e, b].map((v) => v.abs());
    const same = b.sign() === e.sign();
    const [m1, m2] = [k1, k2].map((k) => k.div(k1.equals(k2) ? k1 : R(1)));
    const mult = (s: Rational, r: Rational, t: Rational, k: Rational): Markup => `${`${s.mul(k).isOne() ? '' : s.mul(k).neg().isOne() ? '-' : fmtR(s.mul(k))}x^2`}${r.isZero() ? '' : ` ${r.isNegative() ? '-' : '+'} ${r.mul(k).abs().isOne() ? '' : fmtR(r.mul(k).abs())}y^2`} = ${fmtR(t.mul(k))}`;
    if (!m1.isOne() || !m2.isOne()) add('Match the numbers in front of y²', `${mult(a, b, c, m1)},   ${mult(d, e, f, m2)}`, 'Multiply each equation through.', 'elim');
    const [A2, C2] = same ? [a.mul(m1).sub(d.mul(m2)), c.mul(m1).sub(f.mul(m2))] : [a.mul(m1).add(d.mul(m2)), c.mul(m1).add(f.mul(m2))];
    add(`${same ? 'Subtract' : 'Add'} them, and y² disappears`, `${A2.isOne() ? '' : A2.neg().isOne() ? '-' : fmtR(A2)}x^2 = ${fmtR(C2)}  →  x^2 = ${fmtR(X)}`, 'Both only have x² and y², so treat those as the unknowns.', 'elim');
    add('Put that back to get y²', `y^2 = ${fmtR(Y)}`, undefined, 'back');
    asks.push(askNum({ id: 'elim', teach: `Both equations only have **x²** and **y²**. So treat those as the two unknowns and use elimination: ${same ? 'subtract' : 'add'} to get rid of y².`, prompt: 'What’s x²?', context: `${show(p)},   ${show(q)}`, answer: X.toNumber(), why: `${np(A2.toNumber())}x² = ${np(C2.toNumber())}.`, after: `x^2 = ${fmtR(X)}` }));
    asks.push(askNum({ id: 'back', teach: 'Put x² back into either equation.', prompt: 'What’s y²?', answer: Y.toNumber(), why: 'Use whichever equation looks easier.', after: `y^2 = ${fmtR(Y)}` }));
    if (!X.isNegative() && !Y.isNegative()) {
      const rs = (v: Rational) => realRoots([v.neg(), R(0), R(1)]).filter((r, j, z) => z.findIndex((s) => Math.abs(s.v - r.v) < 1e-9) === j).sort((s, t) => s.v - t.v);
      hits = rs(X).flatMap((x) => rs(Y).map((y): Hit => ({ x, y: { v: y.v, m: y.m } })));
      add('Take both roots of each, in every combination', hits.map(pt).join(',  '), hits.length === 4 ? 'Two x’s and two y’s make four points.' : undefined, 'count');
      asks.push(askNum({ id: 'count', teach: 'x² = 9 means x is 3 **or** −3, and the same goes for y. Every pairing works, because only the squares matter.', prompt: 'How many meeting points are there?', answer: hits.length, why: 'The picture has the same symmetry.', after: hits.map(pt).join(',  ') }));
    } else add('A square can’t be negative', X.isNegative() ? `x^2 = ${fmtR(X)}` : `y^2 = ${fmtR(Y)}`, 'So they never meet.');
  }
  // One last check, in the originals.
  const value = (e: TwoVar, x: number, y: number) => terms(e).reduce((s, t) => s + t.c.toNumber() * x ** t.a * y ** t.b, 0);
  if (hits.some((h) => [p, q].some((e) => Math.abs(value(e, h.x.v, h.y.v)) > 1e-5 * (1 + terms(e).reduce((s, t) => s + Math.abs(t.c.toNumber() * h.x.v ** t.a * h.y.v ** t.b), 0))))) fail('UJI got tangled up in that one. Try writing it a different way.', 'q');
  const answer: Markup = hits.length ? hits.map(pt).join('  "and"  ') : '"They never meet"';
  const xs = hits.map((h) => h.x.v);
  const ys = hits.map((h) => h.y.v);
  // Fit the meeting points and any circle or ellipse.
  const reach = [p, q].flatMap((e) => (['circle', 'ellipse'].includes(kind(e)) ? (() => { const [A, B, D, E, F] = [e.get(2, 0), e.get(0, 2), e.get(1, 0), e.get(0, 1), e.get(0, 0)].map((r) => r.toNumber()); const [h, k] = [-D / (2 * A), -E / (2 * B)]; const M = A * h * h + B * k * k - F; return M / A > 0 ? [{ x: h, y: k, rx: Math.sqrt(M / A), ry: Math.sqrt(M / B) }] : []; })() : []));
  const vert = [p, q].map((e) => alone(e, 'y')).filter((f): f is Poly => !!f && degree(f) === 2).map((f) => { const x = -coef(f, 1).toNumber() / (2 * coef(f, 2).toNumber()); return { x, y: evalPoly(f, x) }; });
  const allX = [...xs, ...reach.flatMap((r) => [r.x - r.rx, r.x + r.rx]), ...vert.map((o) => o.x)];
  const allY = [...ys, ...reach.flatMap((r) => [r.y - r.ry, r.y + r.ry]), ...vert.map((o) => o.y)];
  const span = (v: number[]) => { const [lo, hi] = v.length ? [Math.min(...v), Math.max(...v)] : [-4, 4]; const pad = Math.max(1.5, (hi - lo) * 0.22); return [lo - pad, hi + pad] as [number, number]; };
  const X = span(allX);
  const Y = span(allY);
  const curves = (e: TwoVar, tone: 'accent' | 'coral') => { const f = alone(e, 'y'); return f ? { curves: [{ f: (x: number) => evalPoly(f, x), tone }], paths: [] } : { curves: [], paths: trace(e, X, Y).map((pts) => ({ pts, tone })) }; };
  const [c1, c2] = [curves(p, 'accent'), curves(q, 'coral')];
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/"/g, ''), answerSize: answer.length > 28 ? 'lg' : 'xl', steps, label: `${plain(asTyped(i.p, p))} and ${plain(asTyped(i.q, q))}`,
    caption: hits.length === 1 ? 'They touch at just one point.' : hits.length ? `They meet at ${hits.length} points.` : 'No real numbers fit both.',
    details: [{ label: 'The shapes', value: `"${names[0]} and ${names[1]}"` }, ...(hits.some((h) => /[√]/.test(h.x.m + h.y.m)) ? [{ label: 'As decimals', value: hits.map((h) => `(${np(h.x.v)}, ${np(h.y.v)})`.replace(/−/g, '-')).join(',  ') }] : [])],
    figure: <Plot label="The two curves and where they meet" square={reach.length > 0} h={reach.length ? 240 : 200} x={X} y={Y} curves={[...c1.curves, ...c2.curves]} paths={[...c1.paths, ...c2.paths]} points={hits.map((h) => ({ x: h.x.v, y: h.y.v, label: plain(`(${np(Number(h.x.v.toFixed(2)))}, ${np(Number(h.y.v.toFixed(2)))})`), tone: 'green' as const }))} />,
    graph: { text: forGraph(asTyped(i.p, p)), more: [forGraph(asTyped(i.q, q))], points: hits.map((h): [number, number] => [h.x.v, h.y.v]) },
    quantities: hits.slice(0, 2).flatMap((h, j) => [{ key: `x${j + 1}`, label: `x of point ${j + 1}`, symbol: 'x', value: h.x.v }, { key: `y${j + 1}`, label: `y of point ${j + 1}`, symbol: 'y', value: h.y.v }]),
    asks,
    guide: { goal: 'Find every point on both curves.', idea: 'A solution is an x and y that fit **both** equations, which is exactly where the two graphs cross. A line can cross a parabola or a circle twice, once (just touching) or not at all.', plan: ways.length ? ['Get one letter on its own.', 'Put it into the other equation.', 'Solve the quadratic.', 'Go back for the other letter.'] : ['Treat x² and y² as the unknowns.', 'Eliminate one.', 'Take both roots.', 'Pair them up.'], watch: ['Square the **whole** bracket: (x + 1)² isn’t x² + 1.', 'Each answer is a point, so it needs an x and a y.'], check: 'Put each point into both original equations.' },
  };
}
/** Markup's {3/4} as the graph writes it. */
const forGraph = (m: Markup) => m.replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)');
/** Points along e(x, y) = 0 inside the box, for curves that aren't y = f(x). */
function trace(e: TwoVar, [x0, x1]: [number, number], [y0, y1]: [number, number]): [number, number][][] {
  const f = (x: number) => { const C = [0, 0, 0]; for (const t of terms(e)) if (t.b < 3) C[t.b] += t.c.toNumber() * x ** t.a; return C; };
  const N = 260;
  const up: [number, number][][] = [[]];
  const down: [number, number][][] = [[]];
  // Work outwards past the box so the ends don't get clipped short.
  const pad = (x1 - x0) * 0.05;
  const xs: number[] = Array.from({ length: N + 1 }, (_, j) => x0 - pad + ((x1 - x0 + 2 * pad) * j) / N);
  // Ends of each stretch: where the square root is exactly 0.
  const disc = (x: number) => { const [c, b, a] = f(x); return b * b - 4 * a * c; };
  const edges: number[] = [];
  for (let j = 0; j < N; j++) if (disc(xs[j]) * disc(xs[j + 1]) < 0) { let [lo, hi] = [xs[j], xs[j + 1]]; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (disc(lo) * disc(m) <= 0) hi = m; else lo = m; } edges.push(disc(hi) >= 0 ? hi : lo); }
  for (const x of [...xs, ...edges].sort((a, b) => a - b)) {
    const [c, b, a] = f(x);
    if (Math.abs(a) < 1e-12) { if (Math.abs(b) > 1e-9) up[up.length - 1].push([x, -c / b]); else up.push([]); continue; }
    const D = b * b - 4 * a * c;
    if (D < -1e-9) { up.push([]); down.push([]); continue; }
    const s = Math.sqrt(Math.max(0, D));
    up[up.length - 1].push([x, (-b + s) / (2 * a)]);
    down[down.length - 1].push([x, (-b - s) / (2 * a)]);
  }
  const tall = 40 * (y1 - y0);
  return [...up, ...down].map((l) => l.filter(([, y]) => Math.abs(y) < tall)).filter((l) => l.length > 1);
}

const s = (k: number, t = '') => (k === 0 ? '' : k < 0 ? ` − ${k === -1 && t ? '' : -k}${t}` : ` + ${k === 1 && t ? '' : k}${t}`);
const first = (k: number, t: string) => `${k === 1 ? '' : k === -1 ? '−' : String(k).replace('-', '−')}${t}`;
const reads = (v: string): Markup | null => { try { return asTyped(v, polyOfTwo(v, 'p')); } catch { return null; } };
const kit: KitDef = {
  modes: [
    {
      id: 'solve', label: 'Two curves', title: 'Where a line, parabola, circle or other curve meet',
      fields: [{ kind: 'expr', key: 'p', label: 'First equation', wants: 'curve', placeholder: 'y = x² − 2x − 1', reads }, { kind: 'expr', key: 'q', label: 'Second equation', wants: 'curve', placeholder: 'y = x + 3', reads }],
      solve, examples: [{ p: 'y = x² − 2x − 1', q: 'y = x + 3' }, { p: 'x² + y² = 25', q: 'x + y = 7' }, { p: 'x² + y² = 25', q: 'x² − y² = 7' }, { p: 'y = x²', q: 'y = −x² + 8' }, { p: 'xy = 12', q: 'x + y = 7' }],
      make: (r): Inputs => {
        if (r() < 0.6) { const [a, x1, x2] = [pick(r, [1, 1, -1, 2]), int(r, -4, 1), int(r, 1, 5)]; const [m, b] = [nz(r, -3, 3), int(r, -5, 5)]; const B = -a * (x1 + x2) + m; const C = a * x1 * x2 + b; return { p: `y = ${first(a, 'x²')}${s(B, 'x')}${s(C)}`, q: `y = ${first(m, 'x')}${s(b)}` }; }
        const [u, v, w] = pick(r, [[3, 4, 5], [6, 8, 10], [5, 12, 13]] as const); const [sx, sy] = [pick(r, [1, -1]), pick(r, [1, -1])]; const [x, y] = r() < 0.5 ? [u * sx, v * sy] : [v * sx, u * sy];
        return { p: `x² + y² = ${w * w}`, q: r() < 0.5 ? `x + y = ${x + y}`.replace('-', '−') : `y = x${s(y - x)}` };
      },
    },
  ],
  khan: [khan('unit', 'Systems of equations', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:eq/x2ec2f6f830c9fb89:quad-sys/v/line-and-parabola-system')],
};
export default kit;
