import { triangle as triThing } from '../../links/sets';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { NumberLine, Stack } from '../figures';
import { Wave } from '../toys';
import { DEG, plain } from './geo';

/** Which lengths can make a triangle, how long the third side can be, and which side is across from what. */

const len = (i: Inputs, k: string, what: string) => num(i, k, what, { above: 0 });
const EPS = 1e-9;
const angle = (opp: number, p: number, q: number) => Math.acos(Math.max(-1, Math.min(1, (p * p + q * q - opp * opp) / (2 * p * q)))) * DEG;

/** The longest side lies flat, and the other two swing down to meet (or don't). */
function Arms({ base, left, right }: { base: number; left: number; right: number }) {
  const [t, setT] = useState(100);
  const fits = left + right > base + EPS;
  const W = 300;
  const OPEN = 32;
  const goal = fits ? [angle(right, base, left), angle(left, base, right)] : [0, 0];
  // Room for the arms where they start and for where they meet.
  const tall = Math.max(Math.max(left, right) * Math.sin(OPEN / DEG), left * Math.sin(goal[0] / DEG));
  const k = Math.min(250 / base, 112 / tall);
  const H = tall * k + 46;
  const [x0, y0] = [(W - base * k) / 2, H - 22];
  const at = goal.map((g) => (OPEN * (1 - t / 100) + g * (t / 100)) / DEG);
  const p = [x0 + left * k * Math.cos(at[0]), y0 - left * k * Math.sin(at[0])];
  const q = [x0 + base * k - right * k * Math.cos(at[1]), y0 - right * k * Math.sin(at[1])];
  const met = fits && t === 100;
  const text = (a: number[], b: number[], s: string, dy: number) => <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 + dy} textAnchor="middle" className="fig-label kit-point-label">{s}</text>;
  return (
    <div className="kit-live">
      <svg className="fig kit-tri" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={fits ? 'The two shorter sides meet' : 'The two shorter sides can’t reach each other'}>
        {met && <path d={`M${x0},${y0} L${x0 + base * k},${y0} L${p} Z`} className="fig-shape" />}
        <line x1={x0} y1={y0} x2={x0 + base * k} y2={y0} className="fig-line" />
        <line x1={x0} y1={y0} x2={p[0]} y2={p[1]} className="cong-side" />
        <line x1={x0 + base * k} y1={y0} x2={q[0]} y2={q[1]} className="cong-side is-coral" />
        <circle cx={p[0]} cy={p[1]} r={4} className="kit-dot" data-tone="accent" />
        <circle cx={q[0]} cy={q[1]} r={4} className="kit-dot" data-tone="coral" />
        {text([x0, y0], p, np(left), -9)}
        {text([x0 + base * k, y0], q, np(right), -9)}
        {text([x0, y0], [x0 + base * k, y0], np(base), 17)}
      </svg>
      <Wave label="Swing them together" value={t} min={0} max={100} onChange={setT} format={(v) => `${v}%`} />
    </div>
  );
}

function can(i: Inputs): KitOk {
  const s = [len(i, 'a', 'the first side'), len(i, 'b', 'the second side'), len(i, 'c', 'the third side')].sort((p, q) => p - q);
  const [a, b, c] = s;
  const sum = a + b;
  const ok = sum > c + EPS;
  const flat = Math.abs(sum - c) <= EPS;
  const { steps, add } = stepList();
  add('The two shorter sides together', `${n(a)} + ${n(b)} ${eqn(sum)}`, 'If the two shortest reach past the longest, the other two checks pass on their own.', 'sum');
  add('Compare with the longest', `${n(sum)} ${ok ? '>' : flat ? '=' : '<'} ${n(c)}`, ok ? 'Long enough to meet.' : flat ? 'They only just reach, lying flat on the longest side. That’s a line, not a triangle.' : 'They can’t reach each other.', 'cmp');
  let kinds = '';
  const [sq, cq] = [a * a + b * b, c * c];
  const near = Math.abs(sq - cq) <= 1e-7 * cq;
  const bySide = Math.abs(a - c) < EPS ? 'equilateral' : Math.abs(a - b) < EPS || Math.abs(b - c) < EPS ? 'isosceles' : 'scalene';
  const byAngle = near ? 'right' : sq > cq ? 'acute' : 'obtuse';
  if (ok) {
    kinds = `${byAngle} ${bySide}`;
    add('What kind? Compare squares', `${n(a)}^2 + ${n(b)}^2 ${eqn(sq)} ${near ? '=' : sq > cq ? '>' : '<'} ${n(c)}^2 ${eqn(cq)}`, `Equal means a right angle, bigger means every angle is sharp, smaller means one is wide. Here: ${byAngle}.`, 'kind');
  }
  const answer: Markup = ok ? `"Yes: ${byAngle} and ${bySide}"` : '"No triangle"';
  return {
    ok: true, answer, answerPlain: ok ? `Yes: ${byAngle} and ${bySide}` : 'No triangle', answerSize: 'xl', steps, label: `Sides ${np(a)}, ${np(b)}, ${np(c)}`,
    caption: ok ? 'The two shorter sides reach past the longest one.' : flat ? 'The shorter sides only just reach, so it folds flat.' : `The shorter sides fall ${np(Number((c - sum).toPrecision(6)))} short.`,
    details: ok ? [{ label: 'Perimeter', value: n(a + b + c) }, { label: 'Area', value: n(Math.sqrt(Math.max(0, (a + b + c) * (sum - c) * (a + c - b) * (b + c - a))) / 4) }, { label: 'Angles', value: [angle(a, b, c), angle(b, a, c), angle(c, a, b)].map((v) => `${n(Number(v.toFixed(1)))}°`).join(',  ') }] : undefined,
    figure: <Arms key={s.join()} base={c} left={a} right={b} />,
    things: ok ? [triThing({ a, b, c })] : [],
    quantities: [{ key: 'sum', label: 'Shorter two together', symbol: 'a + b', value: sum }, { key: 'c', label: 'Longest side', symbol: 'c', value: c }],
    asks: [
      askNum({ id: 'sum', teach: 'Lay the longest side flat. The other two start from its ends and have to **meet**. So add the two shorter sides.', prompt: 'What do the two shorter sides add to?', answer: sum, why: `${np(a)} + ${np(b)}.`, after: `${n(a)} + ${n(b)} ${eqn(sum)}` }),
      askPick({ id: 'cmp', teach: 'They have to reach **past** each other. Just reaching isn’t enough: that lies flat.', prompt: `The longest side is ${np(c)}. Can they make a triangle?`, options: ok ? ['Yes', 'No'] : ['No', 'Yes'], why: `${np(sum)} is ${ok ? 'more than' : flat ? 'exactly' : 'less than'} ${np(c)}.`, after: answer }),
      ...(ok ? [askPick({ id: 'kind', teach: 'Compare the shorter sides squared and added with the longest squared. **Equal**: right. **Bigger**: acute. **Smaller**: obtuse.', prompt: 'What kind of triangle is it?', context: `${n(sq)}  "and"  ${n(cq)}`, options: [byAngle, ...['right', 'acute', 'obtuse'].filter((k) => k !== byAngle)], why: `${np(sq)} is ${near ? 'equal to' : sq > cq ? 'more than' : 'less than'} ${np(cq)}.`, after: `"${kinds}"` })] : []),
    ],
    guide: { goal: 'See if three lengths can close up into a triangle.', idea: 'Any two sides of a triangle together are **longer than the third**. If not, they can’t reach each other.', plan: ['Find the longest side.', 'Add the other two.', 'The sum has to be bigger.'], watch: ['**Equal** isn’t enough. It folds flat.', 'You only need to check the two shortest.'], check: 'Going from one corner to another straight is always shorter than going around.' },
  };
}

function Third({ a, b }: { a: number; b: number }) {
  const [lo, hi] = [Math.abs(a - b), a + b];
  const step = hi - lo > 4 ? 0.5 : (hi - lo) / 20;
  const [x, setX] = useState(Math.round(((lo + hi) / 2) / step) * step);
  const long = Math.max(a, b, x);
  const rest = [a, b, x].sort((p, q) => p - q);
  return (
    <Stack>
      <NumberLine label="How long the third side can be" spans={[{ from: lo, to: hi }]} dots={[{ x: lo, label: np(lo), open: true }, { x: hi, label: np(hi), open: true }]} />
      <Mini long={long} p={rest[0]} q={rest[1]} />
      <Wave label="Try a third side" value={x} min={Math.max(step, lo - 2 * step)} max={hi + 2 * step} step={step} onChange={setX} format={(v) => np(Number(v.toFixed(3)))} />
    </Stack>
  );
}
function Mini({ long, p, q }: { long: number; p: number; q: number }) {
  const fits = p + q > long + EPS;
  const k = Math.min(210 / long, 92 / Math.max(p * (fits ? Math.sin(angle(q, long, p) / DEG) : 0.1), 0.01));
  const [x0, y0] = [(260 - long * k) / 2, 112];
  const top = fits ? [x0 + p * k * Math.cos(angle(q, long, p) / DEG), y0 - p * k * Math.sin(angle(q, long, p) / DEG)] : null;
  return (
    <svg className="fig kit-tri" viewBox="0 0 260 136" role="img" aria-label={fits ? 'That length makes a triangle' : 'That length doesn’t reach'}>
      {top ? <path d={`M${x0},${y0} L${x0 + long * k},${y0} L${top} Z`} className="fig-shape" /> : <g><line x1={x0} x2={x0 + long * k} y1={y0} y2={y0} className="fig-line" /><line x1={x0} x2={x0 + p * k} y1={y0 - 7} y2={y0 - 7} className="cong-side" /><line x1={x0 + long * k - q * k} x2={x0 + long * k} y1={y0 - 7} y2={y0 - 7} className="cong-side is-coral" /></g>}
      {top ? <><text x={(x0 + top[0]) / 2 - 7} y={(y0 + top[1]) / 2} textAnchor="end" className="fig-label kit-point-label">{np(Number(p.toFixed(3)))}</text><text x={(x0 + long * k + top[0]) / 2 + 7} y={(y0 + top[1]) / 2} className="fig-label kit-point-label">{np(Number(q.toFixed(3)))}</text></> : <text x={130} y={70} textAnchor="middle" className="fig-label">doesn’t close</text>}
      <text x={130} y={130} textAnchor="middle" className="fig-label kit-point-label">{np(Number(long.toFixed(3)))}</text>
    </svg>
  );
}

function third(i: Inputs): KitOk {
  const [a, b] = [len(i, 'a', 'one side'), len(i, 'b', 'the other side')];
  const [lo, hi] = [Math.abs(a - b), a + b];
  const [p, q] = [Math.max(a, b), Math.min(a, b)];
  if (!(hi - lo > hi * 1e-9)) fail('Next to the other one, that side is too small to see. Try sizes closer together.', a < b ? 'a' : 'b');
  const { steps, add } = stepList();
  add('It has to be less than the sum', `x < ${n(a)} + ${n(b)} ${eqn(hi)}`, 'Any longer, and the two sides you have can’t span it.', 'hi');
  add('…and more than the difference', `x > ${n(p)} - ${n(q)} ${eqn(lo)}`, 'Any shorter, and it can’t bridge the gap.', 'lo');
  const [f, l] = [Math.floor(lo + EPS) + 1, Math.ceil(hi - EPS) - 1];
  const whole = Math.max(0, l - f + 1);
  add('Together', `${n(lo)} < x < ${n(hi)}`);
  const answer = `${n(lo)} < x < ${n(hi)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `Third side with ${np(a)} and ${np(b)}`,
    caption: 'More than the difference, less than the sum.',
    details: [{ label: 'Whole-number lengths', value: whole === 0 ? '"none"' : whole === 1 ? `"just" ${f}` : `${f} "to" ${l}  "(${whole} of them)"` }, { label: 'Perimeter', value: `"between" ${n(lo + hi)} "and" ${n(2 * hi)}` }],
    figure: <Third key={`${a},${b}`} a={a} b={b} />,
    quantities: [{ key: 'lo', label: 'More than', symbol: 'x', value: lo }, { key: 'hi', label: 'Less than', symbol: 'x', value: hi }],
    asks: [
      askNum({ id: 'hi', teach: 'Open the two sides out until they’re nearly flat. The gap between their ends is almost their **sum**, but never quite.', prompt: 'What does the third side have to be less than?', answer: hi, why: `${np(a)} + ${np(b)}.`, after: `x < ${n(hi)}` }),
      askNum({ id: 'lo', teach: 'Now fold them shut. The ends get as close as the **difference**, but never quite.', prompt: 'What does it have to be more than?', answer: lo, slip: [[0, 'It can’t get that short. Fold the sides together: how far apart are the ends?']], why: `${np(p)} − ${np(q)}.`, after: answer }),
      ...(whole > 0 ? [askNum({ id: 'count', teach: 'The ends themselves don’t count, since those fold flat.', prompt: 'How many whole-number lengths work?', answer: whole, slip: [[whole + 2, 'Leave out the two ends.'], [whole + 1, 'Leave out both ends.']], why: `${f} to ${l}.`, after: `${f} "to" ${l}` })] : []),
    ],
    guide: { goal: 'Find every length the third side could be.', idea: 'Hinge the two sides together. Opened flat the ends are the **sum** apart, folded shut they’re the **difference** apart. The third side is anything in between.', plan: ['Add the sides.', 'Subtract the sides.', 'The third side is between the two.'], watch: ['The ends don’t count: use < and not ≤.'], check: 'Pick a length in the middle and test all three pairs.' },
  };
}

// ─── Biggest angle, biggest side ───────────────────────────────────────

const KNOW: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_know', label: 'You know the', options: [{ id: 'angles', label: 'angles' }, { id: 'sides', label: 'sides' }] };
const SIDES = { A: 'BC', B: 'AC', C: 'AB' } as const;
type L = keyof typeof SIDES;
function order(i: Inputs): KitOk {
  const angles = choiceOf(KNOW, i) === 'angles';
  const { steps, add } = stepList();
  let v: Record<L, number>;
  const label = (l: L) => (angles ? `∠${l}` : `"${SIDES[l]}"`);
  const other = (l: L) => (angles ? `"${SIDES[l]}"` : `∠${l}`);
  if (angles) {
    const have = (['A', 'B', 'C'] as L[]).filter((l) => has(i, l));
    if (have.length < 2) fail('Give at least two of the angles.', have.includes('A') ? 'B' : 'A');
    v = { A: 0, B: 0, C: 0 };
    for (const l of have) v[l] = num(i, l, `angle ${l}`, { above: 0, max: 179.99 });
    const sum = v.A + v.B + v.C;
    if (have.length === 2) {
      const last = (['A', 'B', 'C'] as L[]).find((l) => !have.includes(l))!;
      if (sum >= 180) fail('Those two already use up 180°.', have[1]);
      v[last] = Number((180 - sum).toPrecision(12));
      add('The third angle', `∠${last} = 180° - ${n(sum)}° = ${n(v[last])}°`);
    } else if (Math.abs(sum - 180) > 1e-6) fail(`Those add to ${np(sum)}°, and a triangle’s angles add to 180°.`, 'C');
  } else {
    v = { A: len(i, 'A', 'side BC'), B: len(i, 'B', 'side AC'), C: len(i, 'C', 'side AB') };
    const big = Math.max(v.A, v.B, v.C);
    if (v.A + v.B + v.C - big <= big + EPS) fail('Those sides can’t make a triangle: the two shorter ones don’t reach past the longest.', 'A');
  }
  const ls = (['A', 'B', 'C'] as L[]).sort((p, q) => v[p] - v[q]);
  const unit = angles ? '°' : '';
  const chain = (f: (l: L) => string) => ls.map((l, k) => (k === 0 ? f(l) : `${Math.abs(v[l] - v[ls[k - 1]]) < 1e-9 ? '=' : '<'} ${f(l)}`)).join(' ');
  add(`Put the ${angles ? 'angles' : 'sides'} in order`, chain((l) => `${n(v[l])}${unit}`), undefined, 'sort');
  add('Name what’s across from each', ls.map((l) => `${label(l)} → ${other(l)}`).join(',  '), 'The part across from a corner doesn’t have that letter in it.', 'across');
  const answer = chain(other);
  add('Same order', answer);
  const names = ls.map((l) => plain(other(l)));
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `Order the ${angles ? 'sides' : 'angles'}`,
    caption: angles ? 'The longest side is across from the biggest angle.' : 'The biggest angle is across from the longest side.',
    asks: [
      askNum({ id: 'sort', teach: `Order what you know first.`, prompt: `Which ${angles ? 'angle' : 'side'} is the smallest? Type its size.`, answer: v[ls[0]], why: 'The smallest number.', after: chain((l) => `${n(v[l])}${unit}`) }),
      askPick({ id: 'across', teach: `Across from **corner A** is side **BC**: the one without an A in it. The smallest ${angles ? 'angle' : 'side'} faces the smallest ${angles ? 'side' : 'angle'}.`, prompt: `What’s across from ${plain(label(ls[0]))}?`, options: names, why: `The letter${angles ? '' : 's'} ${plain(label(ls[0])).replace('∠', '')} ${angles ? 'isn’t' : 'aren’t'} in it.`, after: answer }),
    ],
    guide: { goal: `Put the ${angles ? 'sides' : 'angles'} in order without measuring.`, idea: 'Open a pair of jaws wider and the gap across gets longer. **Bigger angle, longer side across from it.**', plan: ['Order what you know.', 'Swap each for what’s across from it.'], watch: ['Match by **across from**, not next to.'], check: 'The longest side and the biggest angle never touch… they face each other.' },
  };
}

const box = (key: string, label: string, optional = false): KitField => ({ kind: 'num', key, label, optional });
const kit: KitDef = {
  modes: [
    { id: 'can', label: 'Is it a triangle?', title: 'Three lengths: can they close up?', solve: can, fields: [box('a', 'One side'), box('b', 'Another side'), box('c', 'The third')], examples: [{ a: '5', b: '7', c: '10' }, { a: '3', b: '4', c: '9' }, { a: '5', b: '12', c: '13' }, { a: '4', b: '6', c: '10' }], make: (r) => ({ a: String(int(r, 3, 12)), b: String(int(r, 3, 12)), c: String(int(r, 4, 18)) }) },
    { id: 'third', label: 'Third side', title: 'How long can the third side be?', solve: third, fields: [box('a', 'One side'), box('b', 'The other side')], examples: [{ a: '7', b: '12' }, { a: '5', b: '5' }, { a: '2.5', b: '9' }], make: (r) => ({ a: String(int(r, 3, 15)), b: String(int(r, 3, 15)) }) },
    { id: 'order', label: 'Order', title: 'Biggest angle, longest side', solve: order, fields: (i) => (choiceOf(KNOW, i) === 'angles' ? [KNOW, box('A', 'Angle A', true), box('B', 'Angle B', true), box('C', 'Angle C', true)] : [KNOW, box('A', 'Side BC'), box('B', 'Side AC'), box('C', 'Side AB')]), examples: [{ A: '50', B: '70' }, { c_know: 'sides', A: '9', B: '6', C: '11' }, { A: '35', B: '110', C: '35' }], make: (r, cur): Inputs => { if (cur.c_know === 'sides') { const [p, q] = [int(r, 6, 12), int(r, 6, 12)]; return { A: String(p), B: String(q), C: String(int(r, Math.abs(p - q) + 1, p + q - 1)) }; } const a = int(r, 25, 85); return { A: String(a), B: String(int(r, 20, 90)) }; } },
  ],
  khan: [khan('unit', 'Triangles', 'https://www.khanacademy.org/math/geometry-home/triangle-properties')],
};
export default kit;
