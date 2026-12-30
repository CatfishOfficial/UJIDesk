import { fmtR } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { fmtSurd, sqrtRational, surdValue } from '../../math/surd';
import { askNum, askPick, fail, int, khan, np, rat, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { R, nums, plain, ptM, readPt, type Pt } from './geo';

/** Distance and midpoint, the other end of a segment, and a point that splits one in a ratio. */

const br = (r: Rational) => (r.isNegative() || !r.isInteger() ? `(${fmtR(r)})` : fmtR(r));
const minus = (a: Rational, b: Rational) => `${fmtR(a)} - ${br(b)}`;
const P1: KitField = { kind: 'expr', key: 'p', label: 'First point', placeholder: '(1, 2)' };
const P2: KitField = { kind: 'expr', key: 'q', label: 'Second point', placeholder: '(5, 5)' };

function Fig({ a, b, m, name, legs }: { a: Pt; b: Pt; m?: Pt; name?: string; legs?: boolean }) {
  const [p, q] = [nums(a), nums(b)];
  const pad = Math.max(1.5, Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) * 0.28);
  return (
    <Plot label="The points on a grid" square w={300} h={220} x={[Math.min(p[0], q[0]) - pad, Math.max(p[0], q[0]) + pad]} y={[Math.min(p[1], q[1]) - pad, Math.max(p[1], q[1]) + pad]}
      paths={[...(legs && p[0] !== q[0] && p[1] !== q[1] ? [{ pts: [p, [q[0], p[1]], q] as [number, number][], dash: true, tone: 'ink' as const }] : []), { pts: [p, q] }]}
      points={[{ x: p[0], y: p[1], label: plain(ptM(a)) }, { x: q[0], y: q[1], label: plain(ptM(b)) }, ...(m ? [{ x: nums(m)[0], y: nums(m)[1], label: name ?? plain(ptM(m)), tone: 'coral' as const }] : [])]} />
  );
}

function both(i: Inputs): KitOk {
  const [p, q] = [readPt(text(i, 'p', 'Type the first point, like (1, 2).'), 'p'), readPt(text(i, 'q', 'Type the second point, like (5, 5).'), 'q')];
  const [dx, dy] = [q[0].sub(p[0]), q[1].sub(p[1])];
  const d2 = dx.mul(dx).add(dy.mul(dy));
  if (d2.isZero()) fail('Those are the same point.', 'q');
  const d = sqrtRational(d2);
  const m: Pt = [p[0].add(q[0]).div(R(2)), p[1].add(q[1]).div(R(2))];
  const { steps, add } = stepList();
  add('How far across, and how far up', `${minus(q[0], p[0])} = ${fmtR(dx)},   ${minus(q[1], p[1])} = ${fmtR(dy)}`, undefined, 'dx');
  add('Distance: Pythagoras', `d = √{${br(dx)}^2 + ${br(dy)}^2} = √{${fmtR(d2)}}${d.r === d2.n && d2.isInteger() ? '' : ` = ${fmtSurd(d)}`}${d.r === 1n ? '' : ` ≈ ${np(surdValue(d))}`}`, 'Across and up are the legs of a right triangle.', 'd');
  add('Midpoint: average the x’s and the y’s', `({${fmtR(p[0])} + ${br(q[0])}/2}, {${fmtR(p[1])} + ${br(q[1])}/2}) = ${ptM(m)}`, undefined, 'mx');
  const answer = `d = ${fmtSurd(d)},  "midpoint" ${ptM(m)}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `${plain(ptM(p))} to ${plain(ptM(q))}`,
    caption: d.r === 1n ? undefined : `The distance is about ${np(surdValue(d))}.`,
    details: [{ label: 'Slope', value: dx.isZero() ? '"none: it goes straight up"' : fmtR(dy.div(dx)) }],
    figure: <Fig a={p} b={q} m={m} name="midpoint" legs />,
    things: [{ kind: 'shape', shape: 'segment', key: 'ab', label: 'The segment', at: [nums(p), nums(q)], names: ['A', 'B'], also: [{ at: nums(m), name: 'M' }] }],
    quantities: [{ key: 'd', label: 'Distance', symbol: 'd', value: surdValue(d) }, { key: 'mx', label: 'Midpoint x', symbol: 'x', value: m[0].toNumber() }, { key: 'my', label: 'Midpoint y', symbol: 'y', value: m[1].toNumber() }],
    asks: [
      askNum({ id: 'dx', teach: 'Going from one point to the other is a walk across, then a walk up: two legs of a right triangle.', prompt: 'How far across is it? (Second x minus first x.)', answer: dx.toNumber(), why: `${plain(minus(q[0], p[0]))}. Up is ${np(dy.toNumber())}.`, after: `"across": ${fmtR(dx)},  "up": ${fmtR(dy)}` }),
      askNum({ id: 'd', teach: 'The straight line between them is the **hypotenuse**. Square both legs, add, take the root.', prompt: 'What’s the distance?', answer: surdValue(d), places: 1, calc: `√(${np(dx.toNumber())}² + ${np(dy.toNumber())}²)`, slip: [[d2.toNumber(), 'That’s the distance squared. Take the square root.']], why: `√${np(d2.toNumber())}.`, after: `d = ${fmtSurd(d)}` }),
      askNum({ id: 'mx', teach: 'The **midpoint** is halfway in both directions, so take the average of the x’s and of the y’s.', prompt: 'What’s the x of the midpoint?', answer: m[0].toNumber(), slip: [[dx.toNumber() / 2, 'That’s half the distance across. Add the x’s, then halve.']], why: `The y is ${np(m[1].toNumber())}.`, after: `"midpoint" ${ptM(m)}` }),
    ],
    guide: { goal: 'Find how far apart the points are, and the point halfway.', idea: 'Distance is **Pythagoras** on a grid. The midpoint is just the **average** of the two points.', plan: ['Subtract the x’s and the y’s.', 'Square, add, take the root.', 'Average the x’s and the y’s for the midpoint.'], watch: ['Subtract for distance, add for the midpoint.', 'A negative squared is positive.'], check: 'The midpoint should be the same distance from both ends.' },
  };
}

function end(i: Inputs): KitOk {
  const [p, m] = [readPt(text(i, 'p', 'Type the end you know, like (1, 2).'), 'p'), readPt(text(i, 'm', 'Type the midpoint, like (3, 5).'), 'm')];
  if (p[0].equals(m[0]) && p[1].equals(m[1])) fail('The midpoint has to be different from the end.', 'm');
  const q: Pt = [m[0].mul(R(2)).sub(p[0]), m[1].mul(R(2)).sub(p[1])];
  const { steps, add } = stepList();
  add('The midpoint is the average, so double it…', `2 · ${br(m[0])} = ${fmtR(m[0].mul(R(2)))},   2 · ${br(m[1])} = ${fmtR(m[1].mul(R(2)))}`, undefined, 'dbl');
  add('…and take away the end you know', `${minus(m[0].mul(R(2)), p[0])} = ${fmtR(q[0])},   ${minus(m[1].mul(R(2)), p[1])} = ${fmtR(q[1])}`, undefined, 'x');
  const answer = ptM(q);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Other end from ${plain(ptM(p))} with midpoint ${plain(ptM(m))}`,
    figure: <Fig a={p} b={q} m={m} />,
    things: [{ kind: 'shape', shape: 'segment', key: 'ab', label: 'The segment', at: [nums(p), nums(q)], names: ['A', 'B'], also: [{ at: nums(m), name: 'M' }] }],
    quantities: [{ key: 'x', label: 'x', symbol: 'x', value: q[0].toNumber() }, { key: 'y', label: 'y', symbol: 'y', value: q[1].toNumber() }],
    asks: [
      askNum({ id: 'dbl', teach: 'The midpoint is halfway: going from the end to the middle, then the same again, reaches the other end. In numbers: double the midpoint.', prompt: 'What’s the midpoint’s x, doubled?', answer: m[0].toNumber() * 2, why: 'That’s what the two x’s add up to.', after: `x + ${br(p[0])} = ${fmtR(m[0].mul(R(2)))}` }),
      askNum({ id: 'x', teach: 'Take away the end you know.', prompt: 'What’s the x of the other end?', answer: q[0].toNumber(), why: `And y is ${np(q[1].toNumber())}.`, after: ptM(q) }),
    ],
    guide: { goal: 'Find the other end of the segment.', idea: 'From the end to the midpoint is half the trip. Do the same step again and you’re there.', plan: ['Double the midpoint.', 'Subtract the end you know.'], watch: ['The midpoint isn’t an end: don’t average it.'], check: 'Average the two ends: you should get the midpoint.' },
  };
}

function split(i: Inputs): KitOk {
  const [p, q] = [readPt(text(i, 'p', 'Type the first point, like (1, 2).'), 'p'), readPt(text(i, 'q', 'Type the second point, like (5, 5).'), 'q')];
  const [a, b] = [rat(i, 'a', 'the first part'), rat(i, 'b', 'the second part')];
  for (const [v, k] of [[a, 'a'], [b, 'b']] as const) if (v.toNumber() <= 0) fail('Each part of the ratio has to be more than 0.', k);
  const f = a.div(a.add(b));
  const [dx, dy] = [q[0].sub(p[0]), q[1].sub(p[1])];
  if (dx.isZero() && dy.isZero()) fail('Those are the same point.', 'q');
  const m: Pt = [p[0].add(dx.mul(f)), p[1].add(dy.mul(f))];
  const { steps, add } = stepList();
  add('What part of the way is it?', `{${fmtR(a).replace(/[{}]/g, '')}/${fmtR(a.add(b)).replace(/[{}]/g, '')}} "of the way"`, `${np(a.toNumber())} parts out of ${np(a.add(b).toNumber())}.`, 'f');
  add('How far across, and how far up', `${minus(q[0], p[0])} = ${fmtR(dx)},   ${minus(q[1], p[1])} = ${fmtR(dy)}`);
  add('Go that part of the way from the first point', `x = ${fmtR(p[0])} + ${fmtR(f)} · ${br(dx)} = ${fmtR(m[0])},   y = ${fmtR(p[1])} + ${fmtR(f)} · ${br(dy)} = ${fmtR(m[1])}`, undefined, 'x');
  const answer = ptM(m);
  const wrong = b.div(a.add(b));
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Split ${plain(ptM(p))} to ${plain(ptM(q))} in the ratio ${np(a.toNumber())} : ${np(b.toNumber())}`,
    figure: <Fig a={p} b={q} m={m} />,
    things: [{ kind: 'shape', shape: 'segment', key: 'ab', label: 'The segment', at: [nums(p), nums(q)], names: ['A', 'B'], also: [{ at: nums(m), name: 'P' }] }],
    quantities: [{ key: 'x', label: 'x', symbol: 'x', value: m[0].toNumber() }, { key: 'y', label: 'y', symbol: 'y', value: m[1].toNumber() }],
    asks: [
      a.equals(b) ? askPick({ id: 'f', teach: 'Equal parts on both sides.', prompt: 'What part of the way along is the point?', options: ['Half', 'A third', 'A quarter'], why: 'It’s just the midpoint.', after: '{1/2}' }) : askNum({ id: 'f', teach: `A ratio of ${np(a.toNumber())} : ${np(b.toNumber())} cuts the segment into ${np(a.add(b).toNumber())} equal parts.`, prompt: 'What part of the way along is the point? (A fraction is fine.)', answer: f.toNumber(), slip: [[a.div(b).toNumber(), 'Compare with the whole segment, not the other part.'], [wrong.toNumber(), 'That’s measured from the other end.']], why: `${np(a.toNumber())} parts out of ${np(a.add(b).toNumber())}.`, after: `f = ${fmtR(f)}` }),
      askNum({ id: 'x', teach: 'Start at the first point and go that part of the way across.', prompt: 'What’s the x of the point?', answer: m[0].toNumber(), places: 1, why: `${np(p[0].toNumber())} + ${plain(fmtR(f))} of ${np(dx.toNumber())}.`, after: ptM(m) }),
    ],
    guide: { goal: 'Find the point that splits the segment in a ratio.', idea: 'A ratio a : b means **a parts out of a + b**. Start at the first point and go that fraction of the way.', plan: ['Fraction: a ÷ (a + b).', 'Multiply the across and the up by it.', 'Add to the first point.'], watch: ['2 : 3 is 2/5 of the way, not 2/3.'], check: 'The point should be closer to the first end if a is smaller.' },
  };
}

const pt = (x: number, y: number) => `(${x}, ${y})`.replace(/-/g, '−');
const kit: KitDef = {
  modes: [
    { id: 'both', label: 'Between', title: 'Distance and midpoint of two points', fields: [P1, P2], solve: both, examples: [{ p: '(1, 2)', q: '(5, 5)' }, { p: '(−3, 4)', q: '(3, −2)' }, { p: '(0.5, 1)', q: '(4, −2.5)' }], make: (r) => ({ p: pt(int(r, -8, 8), int(r, -8, 8)), q: pt(int(r, -8, 8), int(r, -8, 8)) }) },
    { id: 'end', label: 'Other end', title: 'From one end and the midpoint', fields: [{ ...P1, label: 'One end' } as KitField, { kind: 'expr', key: 'm', label: 'Midpoint', placeholder: '(3, 5)' }], solve: end, examples: [{ p: '(1, 2)', m: '(3, 5)' }, { p: '(−4, 7)', m: '(0.5, 2)' }], make: (r) => ({ p: pt(int(r, -8, 8), int(r, -8, 8)), m: pt(int(r, -6, 6), int(r, -6, 6)) }) },
    { id: 'split', label: 'In a ratio', title: 'A point part of the way along', fields: [P1, P2, { kind: 'num', key: 'a', label: 'Ratio, first part', placeholder: '2' }, { kind: 'num', key: 'b', label: 'Second part', placeholder: '3' }], solve: split, examples: [{ p: '(1, 2)', q: '(11, 7)', a: '2', b: '3' }, { p: '(−4, 6)', q: '(8, −2)', a: '1', b: '3' }], make: (r): Inputs => { const [a, b, x, y, u, v] = [int(r, 1, 4), int(r, 1, 4), int(r, -6, 4), int(r, -6, 4), int(r, -3, 3) || 1, int(r, -3, 3)]; return { p: pt(x, y), q: pt(x + u * (a + b), y + v * (a + b)), a: String(a), b: String(b) }; } },
  ],
  khan: [khan('unit', 'Analytic geometry', 'https://www.khanacademy.org/math/geometry/hs-geo-analytic-geometry')],
};
export default kit;
