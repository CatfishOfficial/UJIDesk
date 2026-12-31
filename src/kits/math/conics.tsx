import type { Thing } from '../../links/things';
import { Rational } from '../../math/rational';
import { fmtR, type Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, int, khan, np, pick, rat, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { Plot } from '../figures';
import { fmtSurd, nums, plain, ptM, R, readPt, surdValue, type Pt } from './geo';
import { sqrtRational } from '../../math/surd';
import { polyOfTwo } from './twoVar';

/** Conics: an equation into its shape and parts, and parts back into an equation. */

type Choice = Extract<KitField, { kind: 'choice' }>;
type Shape = 'circle' | 'ellipse' | 'hyperbola' | 'parabola';
/** a2 goes with x and b2 with y; for a hyperbola the negative one is the axis it doesn't cross. A parabola has 4p in p4. */
interface Conic { shape: Shape; c: Pt; a2: Rational; b2: Rational; p4: Rational; up: boolean }

const Z = Rational.ZERO;
const sq = (r: Rational) => r.mul(r);
/** 3x, x, x²/16 */
const piece = (c: Rational, v: string): string => (!v ? fmtR(c) : c.isOne() ? v : c.n === 1n ? `{${v}/${c.d}}` : `${fmtR(c)}${v}`);
/** " + 3x", " - y", "" */
const term = (c: Rational, v = ''): string => (c.isZero() ? '' : ` ${c.isNegative() ? '-' : '+'} ${piece(c.abs(), v)}`);
const lead = (c: Rational, v: string): string => `${c.isNegative() ? '-' : ''}${v ? piece(c.abs(), v) : c.abs().isOne() ? '' : fmtR(c.abs())}`;
const br = (v: string, k: Rational): Markup => (k.isZero() ? v : `(${v}${term(k.neg())})`);
const brSq = (v: string, k: Rational): Markup => `${br(v, k)}^2`;
const over = (m: Markup, d: Rational): Markup => (d.isOne() ? m : d.isInteger() ? `{${m}/${fmtR(d)}}` : `{${d.d}${m}/${d.n}}`);
const tidy = (m: string) => m.trim().replace(/\s+/g, ' ').replace(/^\+ /, '').replace(/^- /, '-');

export function standard({ shape, c: [h, k], a2, b2, p4, up }: Conic): Markup {
  if (shape === 'parabola') {
    const [l, r, lk, rk] = up ? ['x', 'y', h, k] : ['y', 'x', k, h];
    return `${brSq(l, lk)} = ${p4.isOne() ? br(r, rk).replace(/^\((.*)\)$/, '$1') : p4.neg().isOne() ? `-${br(r, rk)}` : p4.isInteger() ? `${fmtR(p4)}${br(r, rk)}` : `${fmtR(p4)}${br(r, rk)}`}`;
  }
  if (shape === 'circle') return `${brSq('x', h)} + ${brSq('y', k)} = ${fmtR(a2)}`;
  const [X, Y] = [over(brSq('x', h), a2.abs()), over(brSq('y', k), b2.abs())];
  return shape === 'ellipse' ? `${X} + ${Y} = 1` : a2.isNegative() ? `${Y} - ${X} = 1` : `${X} - ${Y} = 1`;
}
/** A point a surd away from another: (3 + √5, −2). */
const shift = ([h, k]: Pt, s: { c: Rational; r: bigint }, sign: 1 | -1, along: 'x' | 'y'): Markup => {
  const one = (v: Rational) => (s.r === 1n ? fmtR(sign === 1 ? v.add(s.c) : v.sub(s.c)) : v.isZero() ? `${sign < 0 ? '-' : ''}${fmtSurd(s)}` : `${fmtR(v)} ${sign < 0 ? '-' : '+'} ${fmtSurd(s)}`);
  return along === 'x' ? `(${one(h)}, ${fmtR(k)})` : `(${fmtR(h)}, ${one(k)})`;
};
const NAME: Record<Shape, string> = { circle: 'Circle', ellipse: 'Ellipse', hyperbola: 'Hyperbola', parabola: 'Parabola' };

function parts(q: Conic) {
  const [h, k] = nums(q.c);
  const details: { label: string; value: Markup }[] = [];
  if (q.shape === 'parabola') {
    const p = q.p4.div(R(4));
    const focus: Pt = q.up ? [q.c[0], q.c[1].add(p)] : [q.c[0].add(p), q.c[1]];
    const dir = q.up ? `y = ${fmtR(q.c[1].sub(p))}` : `x = ${fmtR(q.c[0].sub(p))}`;
    if (q.up) {
      // y = a(x − h)² + k, the way algebra writes it.
      const a = q.p4.recip();
      const h2 = q.c[0].isZero() ? 'x^2' : `(x ${q.c[0].isNegative() ? '+' : '-'} ${fmtR(q.c[0].abs())})^2`;
      details.push({ label: 'Vertex form', value: `y = ${a.isOne() ? '' : a.neg().isOne() ? '-' : fmtR(a)}${h2}${q.c[1].isZero() ? '' : ` ${q.c[1].isNegative() ? '-' : '+'} ${fmtR(q.c[1].abs())}`}` });
    }
    details.push({ label: 'Vertex', value: ptM(q.c) }, { label: 'Focus', value: ptM(focus) }, { label: 'Directrix', value: dir }, { label: 'Opens', value: `"${q.up ? (p.isNegative() ? 'down' : 'up') : p.isNegative() ? 'left' : 'right'}"` }, { label: 'Axis of symmetry', value: q.up ? `x = ${fmtR(q.c[0])}` : `y = ${fmtR(q.c[1])}` });
    return { details, p, focus, dir, foci: [nums(focus)], h, k, c2: Z, major: { c: Z, r: 1n }, minor: { c: Z, r: 1n }, cS: { c: Z, r: 1n }, along: 'x' as const, fociM: ptM(focus) };
  }
  const [A, B] = [q.a2.abs(), q.b2.abs()];
  const hyper = q.shape === 'hyperbola';
  const along: 'x' | 'y' = hyper ? (q.a2.isNegative() ? 'y' : 'x') : B.toNumber() > A.toNumber() ? 'y' : 'x';
  const [M, m] = along === 'x' ? [A, B] : [B, A];
  const c2 = hyper ? M.add(m) : M.sub(m);
  const [major, minor, cS] = [sqrtRational(M), sqrtRational(m), sqrtRational(c2)];
  details.push({ label: 'Center', value: ptM(q.c) });
  const fociM = `${shift(q.c, cS, -1, along)},  ${shift(q.c, cS, 1, along)}`;
  if (q.shape === 'circle') details.push({ label: 'Radius', value: fmtSurd(major) });
  else {
    details.push({ label: 'Vertices', value: `${shift(q.c, major, -1, along)},  ${shift(q.c, major, 1, along)}` });
    if (!hyper) details.push({ label: 'Co-vertices', value: `${shift(q.c, minor, -1, along === 'x' ? 'y' : 'x')},  ${shift(q.c, minor, 1, along === 'x' ? 'y' : 'x')}` });
    details.push({ label: 'Foci', value: fociM });
    if (hyper) {
      const s = sqrtRational(B.div(A));
      const m1 = s.r === 1n ? (s.c.isOne() ? '' : fmtR(s.c)) : fmtSurd(s);
      details.push({ label: 'Asymptotes', value: tidy(`y = ±${m1}${br('x', q.c[0])}${term(q.c[1])}`) });
    } else details.push({ label: 'Across and up', value: `"${np(2 * surdValue(sqrtRational(A)))} by ${np(2 * surdValue(sqrtRational(B)))}"` });
    details.push({ label: 'Eccentricity', value: `${np(Math.sqrt(c2.toNumber() / M.toNumber()))}` });
  }
  const f = surdValue(cS);
  const foci: [number, number][] = q.shape === 'circle' ? [] : along === 'x' ? [[h - f, k], [h + f, k]] : [[h, k - f], [h, k + f]];
  return { details, foci, h, k, c2, major, minor, cS, along, fociM, p: Z, focus: q.c, dir: '' };
}

function Picture({ q }: { q: Conic }) {
  const { h, k, foci, p, major, along } = parts(q);
  const [a, b] = [Math.sqrt(Math.abs(q.a2.toNumber())), Math.sqrt(Math.abs(q.b2.toNumber()))];
  const N = 120;
  let paths: { pts: [number, number][]; dash?: boolean; tone?: 'ink' | 'coral' | 'accent'; faint?: boolean }[] = [];
  let [w, t] = [a, b];
  let off: [number, number] = [0, 0];
  if (q.shape === 'parabola') {
    const pv = p.toNumber();
    const reach = Math.max(5 * Math.abs(pv), 3);
    const lim = Math.sqrt(4 * Math.abs(pv) * reach) * 1.6;
    const pts = Array.from({ length: N + 1 }, (_, i): [number, number] => { const u = -lim + (2 * lim * i) / N; const v = (u * u) / (4 * pv); return q.up ? [h + u, k + v] : [h + v, k + u]; });
    paths = [{ pts }, { pts: q.up ? [[h - 99 * reach, k - pv], [h + 99 * reach, k - pv]] : [[h - pv, k - 99 * reach], [h - pv, k + 99 * reach]], dash: true, tone: 'coral' }];
    const s = Math.sign(pv) * reach * 0.4;
    off = q.up ? [0, s] : [s, 0];
    [w, t] = [reach * 0.75, reach * 0.75];
  } else if (q.shape === 'hyperbola') {
    const big = Math.max(a, b);
    const U = Math.acosh(Math.max(2, (4 * big) / (along === 'x' ? a : b)));
    for (const s of [-1, 1]) paths.push({ pts: Array.from({ length: N + 1 }, (_, i): [number, number] => { const u = -U + (2 * U * i) / N; return along === 'x' ? [h + s * a * Math.cosh(u), k + b * Math.sinh(u)] : [h + a * Math.sinh(u), k + s * b * Math.cosh(u)]; }) });
    for (const s of [-1, 1]) paths.push({ pts: [[h - 9 * a, k - 9 * s * b], [h + 9 * a, k + 9 * s * b]], dash: true, tone: 'ink' });
    [w, t] = [Math.max(a, b) * 1.9, Math.max(a, b) * 1.7];
  } else {
    paths = [{ pts: Array.from({ length: N + 1 }, (_, i): [number, number] => { const u = (2 * Math.PI * i) / N; return [h + a * Math.cos(u), k + b * Math.sin(u)]; }) }];
    [w, t] = [a * 1.3, b * 1.3];
  }
  const M = surdValue(major);
  const tips: [number, number][] = q.shape === 'parabola' || q.shape === 'circle' ? [] : along === 'x' ? [[h - M, k], [h + M, k]] : [[h, k - M], [h, k + M]];
  return (
    <Plot
      label={`${NAME[q.shape]} with its parts marked`}
      square
      w={300}
      h={240}
      x={[h + off[0] - w, h + off[0] + w]}
      y={[k + off[1] - t, k + off[1] + t]}
      paths={paths}
      points={[{ x: h, y: k, label: q.shape === 'parabola' ? 'vertex' : 'center', tone: 'ink' }, ...tips.map(([x, y]) => ({ x, y })), ...foci.map(([x, y], i) => ({ x, y, label: i === foci.length - 1 ? 'focus' : undefined, tone: 'coral' as const }))]}
    />
  );
}
const graphText = (q: Conic) => {
  const g = (r: Rational) => `${r.toNumber()}`;
  const [X, Y] = [`(x - ${g(q.c[0])})^2`, `(y - ${g(q.c[1])})^2`].map((s) => s.replace(/- -/g, '+ ').replace(/\(([xy]) - 0\)/, '$1'));
  if (q.shape === 'parabola') return q.up ? `y = ${X}/${g(q.p4)} + ${g(q.c[1])}` : `${Y} = ${g(q.p4)}*(x - ${g(q.c[0])})`.replace(/- -/g, '+ ');
  return `${X}/${g(q.a2)} + ${Y}/${g(q.b2)} = 1`;
};

function done(q: Conic, extra: Pick<KitOk, 'steps' | 'asks' | 'label' | 'guide'>, answer: Markup, caption: string, std: boolean): KitOk {
  const r = parts(q);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', caption, details: std ? [{ label: 'Standard form', value: standard(q) }, ...r.details] : r.details, figure: <Picture q={q} />, graph: { text: graphText(q), around: reachOf(q) }, things: [marksOf(q)],
    quantities: [{ key: 'h', label: 'Center x', symbol: 'h', value: r.h }, { key: 'k', label: 'Center y', symbol: 'k', value: r.k },
      ...(q.shape === 'parabola' ? [{ key: 'p', label: 'Vertex to focus', symbol: 'p', value: q.p4.toNumber() / 4 }]
        : q.shape === 'circle' ? [{ key: 'r', label: 'Radius', symbol: 'r', value: surdValue(r.major) }]
        : [{ key: 'a', label: 'Center to vertex', symbol: 'a', value: surdValue(r.major) }, { key: 'b', label: 'Center to co-vertex', symbol: 'b', value: surdValue(r.minor) }, { key: 'c', label: 'Center to focus', symbol: 'c', value: surdValue(r.cS) }])], ...extra,
  };
}
/** The center (or vertex) and the foci. */
function marksOf(q: Conic): Thing {
  const r = parts(q);
  const foci = q.shape === 'circle' ? [] : r.foci;
  return { kind: 'points', key: 'marks', label: foci.length ? 'Center and foci' : 'The center', at: [[r.h, r.k], ...foci], names: [q.shape === 'parabola' ? 'Vertex' : 'Center', ...foci.map(() => 'Focus')] };
}
/** Enough of the curve to see its shape. */
function reachOf(q: Conic): [number, number][] {
  const r = parts(q);
  if (q.shape === 'parabola') {
    const p = Math.abs(q.p4.toNumber() / 4);
    const [far, wide] = [4 * p, 4 * p];
    const s = Math.sign(q.p4.toNumber());
    return q.up ? [[r.h - wide, r.k - s * p], [r.h + wide, r.k + s * far]] : [[r.h - s * p, r.k - wide], [r.h + s * far, r.k + wide]];
  }
  const [a, b] = [Math.sqrt(Math.abs(q.a2.toNumber())), Math.sqrt(Math.abs(q.b2.toNumber()))];
  const more = q.shape === 'hyperbola' ? 1.8 : 1;
  return [[r.h - a * more, r.k - b * more], [r.h + a * more, r.k + b * more]];
}
const WHY: Record<Shape, string> = {
  circle: 'x² and y² have the same number in front.',
  ellipse: 'x² and y² have the same sign but different numbers in front.',
  hyperbola: 'x² and y² have opposite signs.',
  parabola: 'Only one of x and y is squared.',
};
/** The steps and questions from standard form on: foci, vertices, asymptotes. */
function readOff(q: Conic, { add }: Pick<ReturnType<typeof stepList>, 'add'>, asks: KitOk['asks']) {
  const r = parts(q);
  if (q.shape === 'parabola') {
    add('Find p: the number in front is 4p', `4p = ${fmtR(q.p4)}  →  p = ${fmtR(r.p)}`, 'p is how far the focus is from the vertex.', 'p');
    add('Focus and directrix: p either side of the vertex', `"focus" ${ptM(r.focus)},  "directrix" ${r.dir}`, undefined, 'focus');
    asks.push(askNum({ id: 'p', teach: 'A parabola is every point as far from the **focus** as from a line called the **directrix**. The vertex is halfway, a distance p from each.', prompt: 'What’s p?', context: standard(q), answer: r.p.toNumber(), slip: [[q.p4.toNumber(), 'That’s 4p. Divide by 4.']], why: `4p = ${np(q.p4.toNumber())}.`, after: `p = ${fmtR(r.p)}` }));
    const wrong: Pt = q.up ? [q.c[0], q.c[1].sub(r.p)] : [q.c[0].sub(r.p), q.c[1]];
    const side: Pt = q.up ? [q.c[0].add(r.p), q.c[1]] : [q.c[0], q.c[1].add(r.p)];
    asks.push(askPick({ id: 'focus', teach: `${q.up ? 'x is squared, so it opens up or down' : 'y is squared, so it opens left or right'}. The focus is **inside** the curve.`, prompt: 'Where’s the focus?', options: [r.focus, wrong, side].map((p) => plain(ptM(p))), why: `p = ${np(r.p.toNumber())} from the vertex ${plain(ptM(q.c))}.`, after: `"focus" ${ptM(r.focus)}` }));
    return;
  }
  if (q.shape === 'circle') return;
  const hyper = q.shape === 'hyperbola';
  const [M, m] = r.along === 'x' ? [q.a2.abs(), q.b2.abs()] : [q.b2.abs(), q.a2.abs()];
  add(hyper ? 'Which way it opens: the positive one' : 'The bigger number is the long way', `a^2 = ${fmtR(M)},  b^2 = ${fmtR(m)}`, `So it ${hyper ? 'opens' : 'is longest'} ${r.along === 'x' ? 'left and right' : 'up and down'}, and a = ${plain(fmtSurd(r.major))}.`, 'a');
  add(`Foci: c² = a² ${hyper ? '+' : '−'} b²`, `c^2 = ${fmtR(M)} ${hyper ? '+' : '-'} ${fmtR(m)} = ${fmtR(r.c2)}  →  c = ${fmtSurd(r.cS)}`, 'The foci are c from the center, along the same way as a.', 'c');
  if (hyper) add('Asymptotes: up b’s root, across a’s', r.details.find((d) => d.label === 'Asymptotes')!.value, 'Take the square root of what’s under y over what’s under x.');
  asks.push(askNum({ id: 'a', teach: hyper ? 'A hyperbola crosses the axis of whichever term is **positive**. The number under it is a².' : 'In an ellipse, a² is the **bigger** of the two numbers underneath. a is how far the vertices are from the center.', prompt: 'What’s a?', context: standard(q), answer: surdValue(r.major), slip: [[M.toNumber(), 'That’s a². Take the square root.'], [surdValue(r.minor), hyper ? 'That’s b: look for the positive term.' : 'That’s b: a is the bigger one.']], why: `a² = ${np(M.toNumber())}.`, after: `a = ${fmtSurd(r.major)}` }));
  asks.push(askNum({ id: 'c', teach: hyper ? 'For a hyperbola the foci are further out than the vertices, so **add**: c² = a² + b².' : 'The foci are inside the ellipse, so c is less than a. **Subtract**: c² = a² − b².', prompt: 'What’s c, the distance from the center to a focus?', answer: surdValue(r.cS), places: 1, slip: [[r.c2.toNumber(), 'That’s c². Take the square root.'], [Math.sqrt(Math.abs(hyper ? M.sub(m).toNumber() : M.add(m).toNumber())), hyper ? 'Add for a hyperbola.' : 'Subtract for an ellipse.']], why: `c² = ${np(M.toNumber())} ${hyper ? '+' : '−'} ${np(m.toNumber())}.`, after: `c = ${fmtSurd(r.cS)}` }));
}

function fromEquation(i: Inputs): KitOk {
  const p = polyOfTwo(text(i, 'eq', 'Type the equation, like 4x² + 9y² − 16x + 18y − 11 = 0.'), 'eq');
  let [A, B, D, E, F] = [p.get(2, 0), p.get(0, 2), p.get(1, 0), p.get(0, 1), p.get(0, 0)];
  if (p.degree > 2) fail('Conics only go up to squares: x², y², x, y and numbers.', 'eq');
  if (!p.get(1, 1).isZero()) fail('That one has an xy term, so it’s a tilted conic. UJI only does upright ones.', 'eq');
  if (A.isZero() && B.isZero()) fail('With no x² or y², that’s a straight line. Try Lines.', 'eq');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const shape: Shape = A.isZero() || B.isZero() ? 'parabola' : A.equals(B) ? 'circle' : A.sign() === B.sign() ? 'ellipse' : 'hyperbola';
  if (A.isNegative() || (A.isZero() && B.isNegative())) [A, B, D, E, F] = [A, B, D, E, F].map((v) => v.neg());
  const general: Markup = tidy(`${A.isZero() ? '' : lead(A, 'x^2')}${B.isZero() ? '' : A.isZero() ? lead(B, 'y^2') : term(B, 'y^2')}${term(D, 'x')}${term(E, 'y')}${term(F)} = 0`);
  add('Which shape? Look at the squares', general, WHY[shape], 'shape');
  asks.push(askPick({ id: 'shape', teach: 'The squared terms tell you the shape. Same numbers in front: circle. Same sign: ellipse. Opposite signs: hyperbola. Only one squared: parabola.', prompt: 'Which shape is this?', context: general, options: [NAME[shape], ...Object.values(NAME).filter((n) => n !== NAME[shape])], why: WHY[shape], after: `"${NAME[shape]}"` }));
  let q: Conic;
  if (shape === 'parabola') {
    const up = !A.isZero();
    const [L, l1, o1, v, o] = up ? [A, D, E, 'x', 'y'] : [B, E, D, 'y', 'x'];
    if (o1.isZero()) fail(`There’s no ${o} in it, so it isn’t a parabola: it’s one or two straight lines (or nothing).`, 'eq');
    const half = l1.div(L).div(R(2));
    const s2 = sq(half);
    // v² + (l/L)v = −(o1/L)·o − F/L
    const [m, n] = [o1.div(L).neg(), F.div(L).neg()];
    if (!L.isOne() || !l1.isZero()) add(`${v}’s on one side${L.isOne() ? '' : `, and divide by ${np(L.toNumber())}`}`, tidy(`${v}^2${term(l1.div(L), v)} = ${lead(m, o)}${term(n)}`));
    if (!half.isZero()) {
      add('Complete the square: add (half the middle number)²', tidy(`${v}^2${term(l1.div(L), v)} + ${fmtR(s2)} = ${lead(m, o)}${term(n)} + ${fmtR(s2)}`), 'Both sides get it.', 'sq');
      asks.push(askNum({ id: 'sq', teach: `**Complete the square**: take half the number in front of ${v}, and square it.`, prompt: 'What gets added to both sides?', answer: s2.toNumber(), why: `Half of ${np(l1.div(L).toNumber())} is ${np(half.toNumber())}, squared.`, after: `${v}^2${term(l1.div(L), v)} + ${fmtR(s2)} = ${brSq(v, half.neg())}` }));
    }
    const vo = n.add(s2).div(m).neg();
    q = { shape, up, p4: m, a2: Z, b2: Z, c: up ? [half.neg(), vo] : [vo, half.neg()] };
    add((up ? q.c[1] : q.c[0]).isZero() ? 'That’s the form (…)² = 4p(…)' : `Factor the ${o} side too`, standard(q), `The vertex is ${plain(ptM(q.c))}.`, 'p');
  } else {
    const [hx, hy] = [D.div(A).div(R(2)), E.div(B).div(R(2))];
    const M = sq(hx).mul(A).add(sq(hy).mul(B)).sub(F);
    const flat = D.isZero() && E.isZero();
    if (!flat) {
      const G = (K: Rational, v: string, half: Rational, extra = '') => (half.isZero() ? lead(K, `${v}^2`) : `${lead(K, '')}(${v}^2${term(half.mul(R(2)), v)}${extra})`);
      const join = (x: string, y: string) => `${x} ${y.startsWith('-') ? `- ${y.slice(1)}` : `+ ${y}`}`;
      add('Group the x’s and the y’s, and take out the number in front', `${join(G(A, 'x', hx), G(B, 'y', hy))} = ${fmtR(F.neg())}`, 'The plain number goes across.', 'sq');
      const [xs, ys] = [sq(hx), sq(hy)];
      add('Complete each square', tidy(`${join(G(A, 'x', hx, term(xs)), G(B, 'y', hy, term(ys)))} = ${fmtR(F.neg())}${term(xs.mul(A))}${term(ys.mul(B))}`), A.isOne() && B.abs().isOne() ? 'Whatever goes in on the left goes on the right too.' : 'What goes on the right is multiplied by the number in front of the bracket.', 'sq');
      const [half, sH, v] = hx.isZero() ? [hy, ys, 'y'] : [hx, xs, 'x'];
      asks.push(askNum({ id: 'sq', teach: `**Complete the square**: inside the ${v} bracket, take half the number in front of ${v} and square it.`, prompt: `What goes in the ${v} bracket?`, context: G(v === 'x' ? A : B, v, half), answer: sH.toNumber(), why: `Half of ${np(half.mul(R(2)).toNumber())} is ${np(half.toNumber())}, squared.`, after: `${v}^2${term(half.mul(R(2)), v)}${term(sH)} = ${brSq(v, half.neg())}` }));
      add('Write each as a square', `${join(lead(A, brSq('x', hx.neg())), lead(B, brSq('y', hy.neg())))} = ${fmtR(M)}`);
    } else if (!F.isZero()) add('The plain number goes across', `${lead(A, 'x^2')}${term(B, 'y^2')} = ${fmtR(M)}`);
    if (M.isZero()) fail(shape === 'hyperbola' ? 'The right side comes out as 0, so it’s just two crossing lines, not a hyperbola.' : `Only one point works: ${plain(ptM([hx.neg(), hy.neg()]))}. It’s not a curve.`, 'eq');
    if (shape !== 'hyperbola' && M.sign() !== A.sign()) fail('Squares can’t add up to something negative, so no points fit that equation.', 'eq');
    q = { shape, c: [hx.neg(), hy.neg()], a2: M.div(A), b2: M.div(B), p4: Z, up: false };
    if (!M.isOne() || shape === 'circle') add(shape === 'circle' ? (A.isOne() ? 'The right side is r²' : `Divide by ${np(A.toNumber())}`) : `Divide by ${np(M.toNumber())} to get 1 on the right`, standard(q), `The center is ${plain(ptM(q.c))}. The signs in the brackets flip.`, 'centre');
    asks.push(askNum({ id: 'centre', teach: 'The center is **(h, k)** in (x − h)² and (y − k)², so the signs flip.', prompt: 'What’s the x of the center?', context: standard(q), answer: q.c[0].toNumber(), slip: q.c[0].isZero() ? undefined : [[-q.c[0].toNumber(), 'The sign flips: (x − 3) means 3.']], why: `The center is ${plain(ptM(q.c))}.`, after: `"center" ${ptM(q.c)}` }));
  }
  readOff(q, { add }, asks);
  return done(q, {
    steps, asks, label: plain(general),
    guide: { goal: 'Name the shape and find its parts.', idea: 'Slice a cone and the cut is a circle, an ellipse, a parabola or a hyperbola. Every one has an equation with squares in it, and **completing the square** shows where it sits and how big it is.', plan: ['Look at x² and y² to name the shape.', 'Complete the square for each letter that’s squared.', shape === 'parabola' ? 'Read off the vertex and p.' : 'Make the right side 1.', 'Find the foci.'], watch: ['Factor out the number in front **before** halving.', ...(shape === 'hyperbola' ? ['Hyperbola: c² = a² + b². Ellipse: c² = a² − b².'] : ['The signs inside the brackets flip.'])], check: shape === 'parabola' ? 'Put the vertex into the original equation: it should work.' : 'Put a vertex into the original equation: both sides should match.' },
  }, `"${NAME[shape]}:  "${standard(q)}`, WHY[shape], false);
}

// ─── From its parts ────────────────────────────────────────────────────

const SHAPE: Choice = { kind: 'choice', key: 'c_shape', label: 'Shape', options: [{ id: 'ellipse', label: 'Ellipse' }, { id: 'hyperbola', label: 'Hyperbola' }, { id: 'parabola', label: 'Parabola' }] };
const OPEN: Choice = { kind: 'choice', key: 'c_open', label: 'Opens', options: [{ id: 'x', label: 'Left and right' }, { id: 'y', label: 'Up and down' }] };
function fromParts(i: Inputs): KitOk {
  const shape = choiceOf(SHAPE, i) as Shape;
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let q: Conic;
  if (shape === 'parabola') {
    const [v, f] = [readPt(text(i, 'c', 'Type the vertex, like (2, 1).'), 'c'), readPt(text(i, 'f', 'Type the focus, like (2, 4).'), 'f')];
    const [dx, dy] = [f[0].sub(v[0]), f[1].sub(v[1])];
    if (dx.isZero() && dy.isZero()) fail('The focus and the vertex can’t be the same point.', 'f');
    if (!dx.isZero() && !dy.isZero()) fail('The focus should be straight above, below or beside the vertex. Otherwise the parabola is tilted.', 'f');
    const up = dx.isZero();
    const p = up ? dy : dx;
    q = { shape, c: v, up, p4: p.mul(R(4)), a2: Z, b2: Z };
    add('p is how far the focus is from the vertex', `p = ${fmtR(up ? f[1] : f[0])} - ${(up ? v[1] : v[0]).isNegative() ? `(${fmtR(up ? v[1] : v[0])})` : fmtR(up ? v[1] : v[0])} = ${fmtR(p)}`, p.isNegative() ? `Negative: it opens ${up ? 'down' : 'left'}.` : `It opens ${up ? 'up' : 'right'}.`, 'p');
    add(`Put it in ${up ? '(x − h)² = 4p(y − k)' : '(y − k)² = 4p(x − h)'}`, standard(q), undefined, 'form');
    asks.push(askNum({ id: 'p', teach: 'p goes from the vertex to the focus. Going down or left makes it negative.', prompt: 'What’s p?', answer: p.toNumber(), why: `From ${plain(ptM(v))} to ${plain(ptM(f))}.`, after: `p = ${fmtR(p)}` }));
    const wr = (o: Partial<Conic>) => plain(standard({ ...q, ...o }));
    asks.push(askPick({ id: 'form', teach: `It opens ${up ? 'up or down, so **x** is squared' : 'left or right, so **y** is squared'}. The other side gets 4p.`, prompt: 'Which equation is it?', options: [wr({}), wr({ up: !up }), wr({ p4: p }), wr({ p4: q.p4.neg() })].filter((o, j, a) => a.indexOf(o) === j), why: `4p = ${np(q.p4.toNumber())}, and the vertex is ${plain(ptM(v))}.`, after: standard(q) }));
  } else {
    const c = readPt(text(i, 'c', 'Type the center, like (2, −1).'), 'c');
    const pos = (key: string, what: string) => { const v = rat(i, key, what); return v.toNumber() > 0 ? v : fail(`${what[0].toUpperCase()}${what.slice(1)} has to be more than 0.`, key); };
    const hyper = shape === 'hyperbola';
    const open = choiceOf(OPEN, i) as 'x' | 'y';
    const [a, b] = hyper ? [pos('a', 'a, center to a vertex'), pos('b', 'b')] : [pos('a', 'how far it goes across'), pos('b', 'how far it goes up')];
    const [ax, by] = hyper && open === 'y' ? [b, a] : [a, b];
    q = { shape: !hyper && a.equals(b) ? 'circle' : shape, c, up: false, p4: Z, a2: hyper && open === 'y' ? sq(ax).neg() : sq(ax), b2: hyper && open === 'x' ? sq(by).neg() : sq(by) };
    add('Square both distances', hyper ? `a^2 = ${fmtR(sq(a))},  b^2 = ${fmtR(sq(b))}` : `${fmtR(a)}^2 = ${fmtR(sq(a))}  "under x",   ${fmtR(b)}^2 = ${fmtR(sq(b))}  "under y"`.replace(/(\{[^}]*\})\^2/g, '($1)^2'), undefined, 'sqr');
    add(hyper ? `The ${open} term is the positive one, because it opens ${open === 'x' ? 'left and right' : 'up and down'}` : 'Put them under x and y, with the center’s signs flipped', standard(q), hyper ? 'The center’s signs flip in the brackets.' : undefined, 'form');
    asks.push(askNum({ id: 'sqr', teach: `The equation uses the **squares** of the distances from the center.`, prompt: hyper ? `What’s a², the number under the ${open} part?` : 'What goes under the x part?', answer: sq(a).toNumber(), slip: [[a.toNumber(), 'Square it.'], [a.toNumber() * 2, 'Square it, don’t double it.']], why: `${np(a.toNumber())} squared.`, after: `${fmtR(sq(a))}` }));
    const wr = (o: Partial<Conic>) => plain(standard({ ...q, ...o }));
    asks.push(askPick({ id: 'form', teach: hyper ? 'The **positive** term is the way it opens.' : 'x’s distance goes under x, y’s under y, and the center’s signs flip.', prompt: 'Which equation is it?', options: [wr({}), wr({ c: [c[0].neg(), c[1].neg()] }), hyper ? wr({ a2: q.a2.neg(), b2: q.b2.neg() }) : wr({ a2: q.b2, b2: q.a2 }), wr({ c: [c[1], c[0]] })].filter((o, j, z) => z.indexOf(o) === j), why: `Center ${plain(ptM(c))}.`, after: standard(q) }));
    if (q.shape !== 'circle') {
      const r = parts(q);
      const [M, m] = r.along === 'x' ? [q.a2.abs(), q.b2.abs()] : [q.b2.abs(), q.a2.abs()];
      add(`Foci: c² = a² ${hyper ? '+' : '−'} b²`, `c^2 = ${fmtR(M)} ${hyper ? '+' : '-'} ${fmtR(m)} = ${fmtR(r.c2)}  →  c = ${fmtSurd(r.cS)}`, `So they’re at ${plain(r.fociM)}.`, 'c');
      asks.push(askNum({ id: 'c', teach: hyper ? 'For a hyperbola, **add**: c² = a² + b².' : 'For an ellipse, **subtract** the smaller square from the bigger: c² = a² − b².', prompt: 'How far are the foci from the center?', answer: surdValue(r.cS), places: 1, why: `√${np(r.c2.toNumber())}.`, after: `c = ${fmtSurd(r.cS)}` }));
    }
  }
  return done(q, { steps, asks, label: `${NAME[q.shape]} ${shape === 'parabola' ? 'with vertex' : 'centered at'} ${plain(ptM(q.c))}`, guide: { goal: `Write the ${shape}’s equation.`, idea: 'Standard form shows the shape at a glance: where the middle is, and how far it reaches each way.', plan: shape === 'parabola' ? ['Find p: vertex to focus.', 'Decide which letter is squared.', 'Put in h, k and 4p.'] : ['Square the two distances.', 'Put them under x and y.', 'Flip the center’s signs inside the brackets.'], watch: shape === 'parabola' ? ['Opens up or down: x is squared.', 'It’s 4p, not p.'] : ['The numbers underneath are **squares**.'], check: 'Put in a point you know, like a vertex: it should fit.' } }, standard(q), q.shape === 'circle' ? 'Both distances are the same, so it’s a circle.' : `${NAME[q.shape]} ${shape === 'parabola' ? 'with its vertex' : 'centred'} at ${plain(ptM(q.c))}.`, false);
}

const P = (x: number, y: number) => `(${x}, ${y})`.replace(/-/g, '−');
const makeEq = (r: Rng): Inputs => {
  const [h, k, a, b] = [int(r, -4, 4), int(r, -4, 4), int(r, 1, 5), int(r, 1, 5)];
  const t = (c: number, v: string) => (c === 0 ? '' : ` ${c < 0 ? '−' : '+'} ${Math.abs(c) === 1 && v ? '' : Math.abs(c)}${v}`);
  const w = (A: number, B: number, D: number, E: number, F: number) => `${A ? `${A === 1 ? '' : A}x²` : ''}${A ? t(B, 'y²') : `${B === 1 ? '' : B}y²`}${t(D, 'x')}${t(E, 'y')}${t(F, '')} = 0`;
  const kind = pick(r, ['ell', 'hyp', 'par', 'side'] as const);
  if (kind === 'par') { const p = pick(r, [-3, -2, -1, 1, 2, 3]); return { eq: w(1, 0, -2 * h, -4 * p, h * h + 4 * p * k) }; }
  if (kind === 'side') { const p = pick(r, [-3, -2, -1, 1, 2, 3]); return { eq: w(0, 1, -4 * p, -2 * k, k * k + 4 * p * h) }; }
  const s = kind === 'ell' ? 1 : -1;
  const [A, B] = [b * b, s * a * a];
  return { eq: w(A, B, -2 * A * h, -2 * B * k, A * h * h + B * k * k - a * a * b * b) };
};
const reads = (v: string): Markup | null => {
  try {
    const p = polyOfTwo(v, 'eq');
    if (p.degree !== 2 || !p.get(1, 1).isZero()) return null;
    const m = tidy(`${term(p.get(2, 0), 'x^2')}${term(p.get(0, 2), 'y^2')}${term(p.get(1, 0), 'x')}${term(p.get(0, 1), 'y')}${term(p.get(0, 0))}`);
    return `${m} = 0`;
  } catch {
    return null;
  }
};

const kit: KitDef = {
  modes: [
    { id: 'eq', label: 'From an equation', title: 'Which shape, where, and how big', fields: [{ kind: 'expr', key: 'eq', label: 'Equation', wants: 'curve', placeholder: '4x² + 9y² − 16x + 18y − 11 = 0', reads }], solve: fromEquation, examples: [{ eq: '4x² + 9y² − 16x + 18y − 11 = 0' }, { eq: 'x²/16 − y²/9 = 1' }, { eq: 'x² − 4x − 8y + 12 = 0' }, { eq: 'y² = −12x' }], make: makeEq },
    { id: 'parts', label: 'From its parts', title: 'Write the equation', fields: (i) => { const s = choiceOf(SHAPE, i); return [SHAPE, ...(s === 'hyperbola' ? [OPEN] : []), { kind: 'expr', key: 'c', label: s === 'parabola' ? 'Vertex' : 'Center', placeholder: s === 'parabola' ? '(2, 1)' : '(2, −1)' }, ...((s === 'parabola' ? [{ kind: 'expr', key: 'f', label: 'Focus', placeholder: '(2, 4)' }] : s === 'hyperbola' ? [{ kind: 'num', key: 'a', label: 'a: center to a vertex', placeholder: '3' }, { kind: 'num', key: 'b', label: 'b', placeholder: '4' }] : [{ kind: 'num', key: 'a', label: 'Center to the side', placeholder: '5' }, { kind: 'num', key: 'b', label: 'Center to the top', placeholder: '3' }]) as KitField[])]; }, solve: fromParts, examples: [{ c_shape: 'ellipse', c: '(2, −1)', a: '5', b: '3' }, { c_shape: 'hyperbola', c_open: 'x', c: '(0, 0)', a: '3', b: '4' }, { c_shape: 'parabola', c: '(2, 1)', f: '(2, 4)' }], make: (r, cur): Inputs => { const s = cur.c_shape || 'ellipse'; const [h, k] = [int(r, -5, 5), int(r, -5, 5)]; const p = pick(r, [-4, -3, -2, -1, 1, 2, 3, 4]); return s === 'parabola' ? { c_shape: s, c: P(h, k), f: r() < 0.5 ? P(h, k + p) : P(h + p, k) } : { c_shape: s, ...(cur.c_open ? { c_open: cur.c_open } : {}), c: P(h, k), a: String(int(r, 2, 8)), b: String(int(r, 1, 7)) }; } },
  ],
  khan: [khan('unit', 'Conic sections', 'https://www.khanacademy.org/math/precalculus/x9e81a4f98389efdf:conics')],
};
export default kit;
