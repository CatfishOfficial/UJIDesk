import { fmtR, type Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { polyOf, read, show, uses, at as valueAt, type Node } from './expr';
import { DEG, R, plain } from './geo';

/** Angle pairs (parallel lines, complementary, supplementary, vertical) and the angles of polygons. */

type Choice = Extract<KitField, { kind: 'choice' }>;
type Spot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
interface Pair { id: string; label: string; sum: 0 | 90 | 180; rule: string; spots?: [Spot, Spot] }
/** Angles 1–4 round the top crossing (1 top left, 2 top right, 3 bottom left, 4 bottom right), 5–8 round the lower one. */
const PAIRS: Pair[] = [
  { id: 'corr', label: 'Corresponding', sum: 0, rule: 'Corresponding angles sit in the same corner of each crossing. With parallel lines they’re equal.', spots: [2, 6] },
  { id: 'altin', label: 'Alternate interior', sum: 0, rule: 'Alternate interior angles are between the lines, on opposite sides. With parallel lines they’re equal.', spots: [3, 6] },
  { id: 'altex', label: 'Alternate exterior', sum: 0, rule: 'Alternate exterior angles are outside the lines, on opposite sides. With parallel lines they’re equal.', spots: [2, 7] },
  { id: 'same', label: 'Same-side interior', sum: 180, rule: 'Same-side interior angles are between the lines, on one side. With parallel lines they add to 180°.', spots: [4, 6] },
  { id: 'vert', label: 'Vertical', sum: 0, rule: 'Vertical angles are across from each other where two lines cross. They’re always equal.', spots: [2, 3] },
  { id: 'line', label: 'Supplementary (a straight line)', sum: 180, rule: 'Two angles along a straight line add to 180°.', spots: [1, 2] },
  { id: 'right', label: 'Complementary (a right angle)', sum: 90, rule: 'Complementary angles fit together into a right angle: they add to 90°.' },
];
const PAIR: Choice = { kind: 'choice', key: 'c_pair', label: 'The two angles are', options: PAIRS.map(({ id, label }) => ({ id, label })) };

function Lines({ spots, one, two, open, found }: { spots: [Spot, Spot]; one: string; two: string; open: number; found: boolean }) {
  // The slanted line leans by the size of the "2" angle: between it and the line to the right.
  const lean = Math.max(35, Math.min(145, open));
  const single = spots[1] <= 4;
  const [cx, W] = [150, 300];
  const ys = single ? [90] : [58, 128];
  const [dx, dy] = [Math.cos(lean / DEG), Math.sin(lean / DEG)];
  const cross = ys.map((y) => cx + ((93 - y) / dy) * dx);
  const reach = 82 / dy;
  const place = (s: Spot): [number, number, number, number, number] => {
    const k = s > 4 ? 1 : 0;
    const base = ((s - 1) % 4) + 1;
    const [from, to] = base === 1 ? [lean, 180] : base === 2 ? [0, lean] : base === 3 ? [180, 180 + lean] : [180 + lean, 360];
    return [cross[k], ys[k], from, to, (from + to) / 2];
  };
  const wedge = (s: Spot, t: string, tone: 'accent' | 'coral', r: number, isFound: boolean) => {
    const [x, y, a, b, m] = place(s);
    const P = (d: number, q: number) => `${(x + q * Math.cos(d / DEG)).toFixed(1)},${(y - q * Math.sin(d / DEG)).toFixed(1)}`;
    const side = Math.cos(m / DEG) > 0;
    return (
      <g key={s}>
        <path d={`M${x},${y} L${P(a, r)} A${r},${r} 0 0 0 ${P(b, r)} Z`} className="kit-area" data-tone={tone} />
        <path d={`M${P(a, r)} A${r},${r} 0 0 0 ${P(b, r)}`} className="kit-curve" data-tone={tone} />
        <text x={x + (r + 5) * Math.cos(m / DEG)} y={y - (r + 6) * Math.sin(m / DEG) + 4} textAnchor={side ? 'start' : 'end'} className={`fig-label kit-point-label ${isFound ? 'is-found' : ''}`}>{t}</text>
      </g>
    );
  };
  return (
    <svg className="fig kit-tri" viewBox={`0 0 ${W} 186`} role="img" aria-label="The two angles, marked where the lines cross">
      {wedge(spots[0], one, 'accent', 20, false)}
      {wedge(spots[1], two, 'coral', 20, found)}
      {ys.map((y) => <g key={y}><line x1={14} x2={W - 14} y1={y} y2={y} className="fig-line" />{!single && <path d={`M34,${y - 4} L41,${y} L34,${y + 4}`} className="fig-mark" />}</g>)}
      <line x1={cx + dx * reach} y1={93 - dy * reach} x2={cx - dx * reach} y2={93 + dy * reach} className="fig-line" />
    </svg>
  );
}
function RightPair({ one, two, a, found }: { one: string; two: string; a: number; found: boolean }) {
  const t = Math.max(14, Math.min(76, a));
  const [x, y, L] = [70, 150, 120];
  const P = (d: number, r: number): [number, number] => [x + r * Math.cos(d / DEG), y - r * Math.sin(d / DEG)];
  const lab = (d: number, s: string, f: boolean) => { const [u, v] = P(d, 62); return <text x={u} y={v + 4} textAnchor={d > 60 ? 'middle' : 'start'} className={`fig-label kit-point-label ${f ? 'is-found' : ''}`}>{s}</text>; };
  return (
    <svg className="fig kit-tri" viewBox="0 0 260 170" role="img" aria-label="Two angles filling a right angle">
      <path d={`M${x},${y} L${P(0, 34)} A34,34 0 0 0 ${P(t, 34)} Z`} className="kit-area" data-tone="accent" />
      <path d={`M${x},${y} L${P(t, 34)} A34,34 0 0 0 ${P(90, 34)} Z`} className="kit-area" data-tone="coral" />
      <path d={`M${P(0, L)} L${x},${y} L${P(90, L)} M${x},${y} L${P(t, L)}`} className="fig-line" fill="none" />
      <path d={`M${x + 12},${y} V${y - 12} H${x}`} className="fig-mark" />
      {lab(t / 2, one, false)}
      {lab((t + 90) / 2, two, found)}
    </svg>
  );
}

const shownAngle = (e: Node) => (uses(e) ? show(e) : `${show(e)}°`);
function pairs(i: Inputs): KitOk {
  const p = PAIRS.find((q) => q.id === choiceOf(PAIR, i))!;
  const line = (key: string): { e: Node; k: Rational; c: Rational } => {
    const e = read(text(i, key, 'Type an angle, like 65 or 3x + 10.').replace(/°/g, ''), key);
    const q = polyOf(e);
    if (!q || q.length > 2) return fail('Use a number, or something like 3x + 10.', key);
    return { e, k: q[1] ?? R(0), c: q[0] ?? R(0) };
  };
  const one = line('p');
  const blank = !has(i, 'q');
  const two = blank ? null : line('q');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const isSum = p.sum > 0;
  add('How the two compare', isSum ? `"first" + "second" = ${p.sum}°` : '"first" = "second"', p.rule, 'rule');
  asks.push(askPick({ id: 'rule', teach: p.rule, prompt: `So ${p.label.toLowerCase().replace(/ \(.*/, '')} angles…`, options: isSum ? [`add to ${p.sum}°`, 'are equal', `add to ${p.sum === 180 ? 90 : 180}°`] : ['are equal', 'add to 180°', 'add to 90°'], why: p.rule, after: isSum ? `"first" + "second" = ${p.sum}°` : '"first" = "second"' }));
  let answer: Markup;
  let a: number;
  let b: number;
  const range = (v: number, key: string) => { if (v <= 1e-9 || v >= (p.sum || 180) - 1e-9) fail(`That makes an angle of ${np(v)}°, which can’t be right for this pair.`, key); };
  let x: Rational | null = null;
  if (!two) {
    if (uses(one.e)) fail('With an x in it, UJI needs the other angle too.', 'q');
    a = one.c.toNumber();
    range(a, 'p');
    b = isSum ? p.sum - a : a;
    add(isSum ? `Take it from ${p.sum}°` : 'So it’s the same', isSum ? `${p.sum}° - ${n(a)}° = ${n(b)}°` : `${n(b)}°`, undefined, 'out');
    answer = `${n(b)}°`;
    asks.push(askNum({ id: 'out', teach: isSum ? 'The other angle is what’s left.' : 'Equal means equal: no working out.', prompt: 'What’s the other angle, in degrees?', answer: b, why: isSum ? `${p.sum} − ${np(a)}.` : 'They match.', after: answer }));
  } else {
    if (!uses(one.e) && !uses(two.e)) {
      const ok = isSum ? Math.abs(one.c.add(two.c).toNumber() - p.sum) < 1e-9 : one.c.equals(two.c);
      fail(ok ? 'Those fit, and there’s nothing left to find. Leave one empty, or put an x in.' : isSum ? `Those add to ${np(one.c.add(two.c).toNumber())}°, not ${p.sum}°, so they can’t be this pair.` : 'Those aren’t equal, so they can’t be this pair (if the lines are parallel).', 'q');
    }
    const [k, c] = isSum ? [one.k.add(two.k), R(p.sum).sub(one.c).sub(two.c)] : [one.k.sub(two.k), two.c.sub(one.c)];
    add('Write the equation', isSum ? `(${show(one.e)}) + (${show(two.e)}) = ${p.sum}` : `${show(one.e)} = ${show(two.e)}`, undefined, 'x');
    if (k.isZero()) fail(c.isZero() ? 'Those are always equal, so x could be anything.' : 'The x’s cancel, so there’s no x that works.', 'q');
    x = c.div(k);
    add('Collect the x’s on one side and the numbers on the other', `${k.isOne() ? '' : k.equals(R(-1)) ? '-' : fmtR(k)}x = ${fmtR(c)}`);
    if (!k.isOne()) add('Divide', `x = ${fmtR(x)}`, undefined, 'x');
    a = valueAt(one.e, x.toNumber());
    b = valueAt(two.e, x.toNumber());
    range(a, 'p');
    range(b, 'q');
    add('Put x back in for the angles', `${uses(one.e) ? `${show(one.e)} = ` : ''}${n(a)}°,   ${uses(two.e) ? `${show(two.e)} = ` : ''}${n(b)}°`, isSum ? `They add to ${p.sum}°.` : 'They match, as they should.', 'out');
    answer = `x = ${fmtR(x)}`;
    asks.push(askNum({ id: 'x', teach: `Turn the rule into an equation: ${isSum ? `add the two and set it to ${p.sum}` : 'set the two equal'}. Then solve.`, prompt: 'What’s x?', context: steps[1].eq, answer: x.toNumber(), why: `${plain(answer)}.`, after: answer }));
    asks.push(askNum({ id: 'out', teach: 'x isn’t the angle yet. Put it back in.', prompt: 'How big is the first angle, in degrees?', answer: a, slip: a !== x.toNumber() ? [[x.toNumber(), 'That’s x. Put it into the first angle.']] : [], why: `The other is ${np(b)}°.`, after: `${n(a)}°,  ${n(b)}°` }));
  }
  const lab = (v: number) => `${np(v)}°`;
  // The slanted line is drawn at the real angle: angle 2's size, or what's left of 180° beside it.
  const sp = p.spots;
  const open = sp ? ([2, 3, 6, 7].includes(sp[0]) ? a : 180 - a) : a;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${p.label.replace(/ \(.*/, '')} angles: ${plain(shownAngle(one.e))}${two ? ` and ${plain(shownAngle(two.e))}` : ''}`,
    caption: x ? `The angles are ${np(a)}° and ${np(b)}°.` : p.rule,
    figure: sp ? <Lines spots={sp} one={lab(a)} two={lab(b)} open={open} found={blank} /> : <RightPair one={lab(a)} two={lab(b)} a={a} found={blank} />,
    quantities: [...(x ? [{ key: 'x', label: 'x', symbol: 'x', value: x.toNumber() }] : []), { key: 'a', label: 'First angle', symbol: 'A', value: a, unit: '°', dim: 'angle' }, { key: 'b', label: 'Second angle', symbol: 'B', value: b, unit: '°', dim: 'angle' }],
    asks,
    guide: { goal: two ? 'Find x, then the angles.' : 'Find the other angle.', idea: 'There are really only two kinds of angle pair: **equal**, or **adding to 180° (or 90°)**. If one looks sharp and the other wide, they add up; if they look alike, they’re equal.', plan: ['Name the pair.', 'Write the rule as an equation.', ...(two ? ['Solve for x.', 'Put x back in.'] : [])], watch: ['The parallel-line rules need the lines to actually be parallel.', ...(two ? ['The question might want the angle, not x.'] : [])], check: 'Look at the picture: does a sharp angle have a small number?' },
  };
}

// ─── Polygons ──────────────────────────────────────────────────────────

const NAMES: Record<number, string> = { 3: 'triangle', 4: 'quadrilateral', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon', 9: 'nonagon', 10: 'decagon', 12: 'dodecagon' };
const KNOW: Choice = { kind: 'choice', key: 'c_know', label: 'You know', options: [{ id: 'n', label: 'Number of sides' }, { id: 'in', label: 'One inside angle', title: 'Of a regular polygon' }, { id: 'ex', label: 'One outside angle', title: 'Of a regular polygon' }, { id: 'sum', label: 'The angle sum' }] };
function Poly({ sides, inside, outside }: { sides: number; inside: string; outside: string }) {
  const N = Math.min(sides, 40);
  const [cx, cy, r] = [112, 98, 78];
  // A flat side along the bottom, with its right end carried on to show the outside angle.
  const at = (j: number): [number, number] => { const t = -Math.PI / 2 - Math.PI / N + (j * 2 * Math.PI) / N; return [cx + r * Math.cos(t), cy - r * Math.sin(t)]; };
  const pts = Array.from({ length: N }, (_, j) => at(j));
  const c = pts[1];
  const turn = 360 / N;
  const P = (d: number, q: number): string => `${(c[0] + q * Math.cos(d / DEG)).toFixed(1)},${(c[1] - q * Math.sin(d / DEG)).toFixed(1)}`;
  return (
    <svg className="fig kit-tri" viewBox="0 0 250 196" role="img" aria-label={`A regular shape with ${sides} sides`}>
      <path d={`M${pts.join('L')}Z`} className="fig-shape" />
      {N < 13 && pts.map((p, j) => j > 1 && j < N - 1 && <line key={j} x1={pts[0][0]} y1={pts[0][1]} x2={p[0]} y2={p[1]} className="fig-dash" />)}
      <path d={`M${c} L${P(0, 58)}`} className="fig-dash" />
      <path d={`M${c} L${P(turn, 17)} A17,17 0 0 0 ${P(180, 17)} Z`} className="kit-area" data-tone="accent" />
      <path d={`M${c} L${P(0, 26)} A26,26 0 0 0 ${P(turn, 26)} Z`} className="kit-area" data-tone="coral" />
      <text x={c[0] + 32} y={c[1] - 8} className="fig-label kit-point-label">{outside}</text>
      <text x={c[0] - 14} y={c[1] - 18} textAnchor="end" className="fig-label kit-point-label">{inside}</text>
    </svg>
  );
}
function polygon(i: Inputs): KitOk {
  const know = choiceOf(KNOW, i);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let N: number;
  const whole = (v: number, field: string, what: string) => { const k = Math.round(v); if (Math.abs(v - k) > 1e-6 || k < 3) fail(`No polygon fits: ${what} would give ${np(Number(v.toPrecision(4)))} sides.`, field); return k; };
  if (know === 'n') N = num(i, 'n', 'the number of sides', { int: true, min: 3, max: 1000 });
  else if (know === 'sum') {
    const s = num(i, 's', 'the angle sum', { min: 180 });
    N = whole(s / 180 + 2, 's', 'that sum');
    add('How many triangles is that?', `{${n(s)}°/180°} = ${N - 2}`, 'Any polygon cuts into triangles from one corner, 180° each.', 'n');
    add('Two more sides than triangles', `n = ${N - 2} + 2 = ${N}`, undefined, 'n');
    asks.push(askNum({ id: 'n', teach: 'A polygon cuts into **triangles** from one corner, always two fewer than its sides. Each is 180°.', prompt: 'How many sides does it have?', answer: N, slip: [[N - 2, 'That’s the number of triangles. There are two more sides.']], why: `${np(s)} ÷ 180 = ${N - 2} triangles, plus 2.`, after: `n = ${N}` }));
  } else {
    const g = num(i, know === 'in' ? 'a' : 'e', know === 'in' ? 'the inside angle' : 'the outside angle', { above: 0, max: 179.999 });
    const ex = know === 'in' ? 180 - g : g;
    N = whole(360 / ex, know === 'in' ? 'a' : 'e', 'that angle');
    if (know === 'in') add('Outside angle: the rest of a straight line', `180° - ${n(g)}° = ${n(ex)}°`, undefined, 'n');
    add('Outside angles make one full turn', `n = {360°/${n(ex)}°} = ${N}`, 'Walk all the way around and you turn through 360°.', 'n');
    asks.push(askNum({ id: 'n', teach: `Walk round the edge: at every corner you turn by the **outside** angle, and by the end you’ve turned 360°.${know === 'in' ? ' The outside angle is 180° minus the inside one.' : ''}`, prompt: 'How many sides does it have?', answer: N, why: `360 ÷ ${np(ex)} = ${N}.`, after: `n = ${N}` }));
  }
  const sum = (N - 2) * 180;
  const inside = R(sum, N);
  const outside = R(360, N);
  if (know !== 'sum') add('Sum of the inside angles', `(${N} - 2) · 180° = ${sum}°`, 'It cuts into n − 2 triangles of 180° each.', 'sum');
  if (know === 'n' || know === 'sum') add('Each inside angle, if it’s regular', `{${sum}°/${N}} ${eqn(inside.toNumber())}°`, 'Regular means every side and angle is the same.', 'in');
  if (know === 'n' || know === 'sum') add('Each outside angle, if it’s regular', `{360°/${N}} ${eqn(outside.toNumber())}°`, 'Outside angles always make one full turn.', 'ex');
  if (know !== 'sum') asks.push(askNum({ id: 'sum', teach: 'Draw lines from one corner to all the others: you get **n − 2** triangles, and each is worth 180°.', prompt: 'What do all the inside angles add to?', answer: sum, slip: [[N * 180, 'Two fewer triangles than sides: use n − 2.']], why: `${N - 2} triangles × 180°.`, after: `${sum}°` }));
  if (know === 'n' || know === 'sum') asks.push(askNum({ id: 'in', teach: 'If it’s **regular**, they’re all the same size, so share it out.', prompt: 'How big is each inside angle?', answer: inside.toNumber(), places: 1, why: `${sum} ÷ ${N}.`, after: `${n(inside.toNumber())}°` }));
  const name = NAMES[N] ?? `${N}-gon`;
  const answer = know === 'n' ? `"sum" = ${sum}°,  "each" ${eqn(inside.toNumber())}°` : `n = ${N}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `Angles of a ${name}`,
    caption: know === 'n' ? 'The “each” is for a regular one: all sides and angles the same.' : `That’s ${/^[aeiou8]/.test(name) ? 'an' : 'a'} ${name}.`,
    details: [{ label: 'Sum inside', value: `${sum}°` }, { label: 'Each inside (regular)', value: `${n(inside.toNumber())}°` }, { label: 'Each outside (regular)', value: `${n(outside.toNumber())}°` }, { label: 'Diagonals', value: String((N * (N - 3)) / 2) }],
    figure: <Poly sides={N} inside={`${np(inside.toNumber())}°`} outside={`${np(outside.toNumber())}°`} />,
    quantities: [{ key: 'n', label: 'Sides', symbol: 'n', value: N }, { key: 'sum', label: 'Angle sum', symbol: 'S', value: sum, unit: '°', dim: 'angle' }, { key: 'in', label: 'Inside angle', symbol: 'A', value: inside.toNumber(), unit: '°', dim: 'angle' }],
    asks,
    guide: { goal: `Work out the angles of a ${name}.`, idea: 'From one corner, a polygon with n sides cuts into **n − 2 triangles**. That’s where $(n - 2) · 180°$ comes from. The outside angles always add to 360°, whatever the shape.', plan: ['Sum inside: (n − 2) × 180°.', 'Each inside: sum ÷ n, if regular.', 'Each outside: 360° ÷ n, if regular.'], watch: ['“Each angle” only works for regular polygons.'], check: 'One inside angle and its outside angle should add to 180°.' },
  };
}

function missingAngle(i: Inputs): KitOk {
  const parts = text(i, 'list', 'Type the angles you know, like 110, 95, 120.').replace(/°/g, '').split(/[,;\s]+/).filter(Boolean).map((v) => Number(v.replace(/[−–]/g, '-')));
  if (parts.some((v) => !Number.isFinite(v) || v <= 0 || v >= 360)) fail('Type angles between 0 and 360, separated by commas.', 'list');
  if (parts.length < 2) fail('Type at least two angles.', 'list');
  if (parts.length > 19) fail('Up to 19 angles at a time.', 'list');
  const N = parts.length + 1;
  const sum = (N - 2) * 180;
  const have = parts.reduce((a, b) => a + b, 0);
  const x = sum - have;
  const name = NAMES[N] ?? `${N}-gon`;
  if (x <= 0) fail(`A ${name}’s angles add to ${sum}°, and those already make ${np(have)}°.`, 'list');
  if (x >= 360) fail(`That would leave ${np(x)}° for one corner, which is too much. Is one missing?`, 'list');
  const { steps, add } = stepList();
  add(`${N} angles, so ${N} sides`, `(${N} - 2) · 180° = ${sum}°`, undefined, 'sum');
  add('Add the ones you know', `${parts.map((v) => n(v)).join(' + ')} = ${n(have)}°`, undefined, 'have');
  add('The rest is the missing one', `${sum}° - ${n(have)}° = ${n(x)}°`, undefined, 'x');
  return {
    ok: true, answer: `x = ${n(x)}°`, answerPlain: `x = ${np(x)}°`, steps, label: `Missing angle of a ${name}: ${parts.map(np).join(', ')}`,
    caption: x > 180 ? 'Over 180°, so that corner points inward.' : `The last corner of ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}.`,
    quantities: [{ key: 'x', label: 'Missing angle', symbol: 'x', value: x, unit: '°', dim: 'angle' }],
    asks: [
      askNum({ id: 'sum', teach: `Counting the missing one there are ${N} angles, so it’s a ${name}. It cuts into ${N - 2} triangle${N > 3 ? 's' : ''}.`, prompt: 'What should all the angles add to?', answer: sum, why: `${N - 2} × 180°.`, after: `${sum}°` }),
      askNum({ id: 'have', teach: 'Add up what you have.', prompt: 'What do the known angles add to?', answer: have, why: `${parts.map(np).join(' + ')}.`, after: `${n(have)}°` }),
      askNum({ id: 'x', teach: 'What’s left is the missing angle.', prompt: 'So what is it?', answer: x, why: `${sum} − ${np(have)}.`, after: `x = ${n(x)}°` }),
    ],
    guide: { goal: 'Find the one angle you’re not given.', idea: 'The angles of a polygon always add to $(n - 2) · 180°$. Count the missing one when you count n.', plan: ['Count the angles, including the missing one.', 'Find the total.', 'Take away the ones you know.'], watch: ['Count the missing angle too when you find n.'], check: 'All of them together should make the total.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'pair', label: 'Angle pairs', title: 'Parallel lines, vertical, complementary, supplementary', fields: [PAIR, { kind: 'expr', key: 'p', label: 'First angle', placeholder: '3x + 10' }, { kind: 'expr', key: 'q', label: 'Second angle', placeholder: '5x − 20, or leave empty', optional: true }], solve: pairs, examples: [{ c_pair: 'corr', p: '3x + 10', q: '5x − 20' }, { c_pair: 'same', p: '2x + 15', q: '3x + 5' }, { c_pair: 'line', p: '65' }, { c_pair: 'right', p: '2x', q: 'x + 15' }], make: (r, cur): Inputs => { const p = PAIRS.find((q) => q.id === cur.c_pair) ?? PAIRS[0]; if (r() < 0.25) return { c_pair: p.id, p: String(int(r, 15, (p.sum || 180) - 15)) }; const x = int(r, 6, 18); const [k, m] = pick(r, [[2, 3], [3, 5], [4, 2], [3, 1], [5, 4]]); const a = int(r, Math.max(k * x + 1, p.sum === 90 ? 20 : 30), p.sum === 90 ? Math.max(k * x + 2, 70) : Math.max(k * x + 2, 140)); const b = p.sum ? p.sum - a : a; const e = (c: number, v: number) => `${c === 1 ? '' : c}x${v - c * x ? ` ${v - c * x > 0 ? '+' : '−'} ${Math.abs(v - c * x)}` : ''}`; return { c_pair: p.id, p: e(k, a), q: e(m, b) }; } },
    { id: 'poly', label: 'Polygons', title: 'Angle sums, and regular shapes', fields: (i) => { const k = choiceOf(KNOW, i); return [KNOW, k === 'n' ? { kind: 'num', key: 'n', label: 'Sides', placeholder: '8' } : k === 'sum' ? { kind: 'num', key: 's', label: 'Angle sum', placeholder: '1080', suffix: '°' } : k === 'in' ? { kind: 'num', key: 'a', label: 'Inside angle', placeholder: '140', suffix: '°' } : { kind: 'num', key: 'e', label: 'Outside angle', placeholder: '30', suffix: '°' }]; }, solve: polygon, examples: [{ c_know: 'n', n: '8' }, { c_know: 'in', a: '140' }, { c_know: 'sum', s: '1260' }, { c_know: 'ex', e: '24' }], make: (r, cur): Inputs => { const k = cur.c_know || 'n'; const N = pick(r, [3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24]); return { c_know: k, ...(k === 'n' ? { n: String(int(r, 5, 20)) } : k === 'sum' ? { s: String((N - 2) * 180) } : k === 'in' ? { a: String(180 - 360 / N) } : { e: String(360 / N) }) }; } },
    { id: 'miss', label: 'Missing angle', title: 'All but one angle of a shape', fields: [{ kind: 'expr', key: 'list', label: 'The angles you know', placeholder: '110, 95, 120', hint: 'UJI counts them, adds one, and works out the shape.' }], solve: missingAngle, examples: [{ list: '110, 95, 120' }, { list: '120, 130, 95, 110, 125' }], make: (r): Inputs => { const N = int(r, 4, 7); const avg = ((N - 2) * 180) / N; return { list: Array.from({ length: N - 1 }, () => Math.round(avg + int(r, -22, 22))).join(', ') }; } },
  ],
  khan: [khan('unit', 'Angles', 'https://www.khanacademy.org/math/geometry-home/geometry-angles')],
};
export default kit;
