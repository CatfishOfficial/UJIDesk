import { dataList } from '../../links/sets';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { parseNumberList } from '../../math/surd';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, pick, pn, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { MathGrid, Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { eqx, num1 } from '../calculus/calc';
import { plain } from './geo';

/** Direct, inverse and joint variation: find the constant k, then use it. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const POW: Choice = { kind: 'choice', key: 'c_pow', label: 'It goes with', options: [{ id: '1', label: 'x' }, { id: '2', label: 'x²' }, { id: '3', label: 'x³' }, { id: 'r', label: '√x' }] };
const raise = (x: number, p: string) => (p === 'r' ? Math.sqrt(x) : x ** Number(p));
const undo = (v: number, p: string) => (p === 'r' ? v * v : p === '3' ? Math.cbrt(v) : p === '2' ? Math.sqrt(v) : v);
const powM = (x: Markup, p: string): Markup => (p === 'r' ? `√{${x}}` : p === '1' ? x : `${x}^${p}`);
const kText = (k: number) => num1(k).m;
/** k in front of something: 3x, {3/2}x, -x. */
const lead = (k: number, rest: Markup): Markup => { const m = kText(k); return m === '1' ? rest : m === '-1' ? `-${rest}` : /^-?\d+$/.test(m) && !/^[√\d{]/.test(rest) ? `${m}${rest}` : `${m} · ${rest}`.replace(/^(\{[^}]*\}) · (?=[a-z√])/, '$1'); };

function Curve({ f, a, b, name, k }: { f: (x: number) => number; a: [number, number]; b: [number, number]; name: string; k: number }) {
  const both = Math.min(a[0], b[0]) < 0;
  const hi = Math.max(Math.abs(a[0]), Math.abs(b[0])) * 1.35;
  const lo = both ? -hi : 0;
  const [x, setX] = useState(b[0]);
  const y = f(x);
  const ys = [a[1], b[1], 0];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const pad = (y1 - y0) * 0.35;
  return (
    <div className="kit-live">
      <Plot label={`${name} variation`} x={[lo, hi]} y={[y0 - (y0 < 0 ? pad : (y1 - y0) * 0.08), y1 + (y1 > 0 ? pad : (y1 - y0) * 0.08)]} curves={[{ f }]} points={[{ x: a[0], y: a[1], label: `(${np(a[0])}, ${np(a[1])})` }, { x, y, tone: 'coral', label: x === b[0] || Math.abs(x - a[0]) > hi * 0.1 ? `(${np(Number(x.toPrecision(3)))}, ${np(Number(y.toPrecision(4)))})` : undefined }]} />
      {!both && <Wave label="Slide x" value={x} min={hi / 40} max={hi} step={hi / 200} onChange={setX} format={(v) => np(Number(v.toPrecision(3)))} />}
      <p className="kit-note">{name === 'Direct' ? 'y ÷ x stays' : 'x times y stays'} {np(Number(k.toPrecision(6)))}, wherever you slide.</p>
    </div>
  );
}

const sized = (t: number) => (t >= 1 ? `${np(Number(t.toPrecision(4)))} times bigger` : `${np(Number((1 / t).toPrecision(4)))} times smaller`);
const plainName = (p: string) => ({ 1: 'x', 2: 'x squared', 3: 'x cubed', r: 'the square root of x' })[p];
function simple(direct: boolean) {
  return (i: Inputs): KitOk => {
    const p = choiceOf(POW, i);
    const [x1, y1] = [num(i, 'x1', 'the first x'), num(i, 'y1', 'the first y')];
    if (x1 === 0) fail(direct ? 'With x = 0, y is always 0, so that doesn’t help find k. Use another pair.' : 'Inverse variation never has x = 0.', 'x1');
    if (y1 === 0) fail(direct ? 'Then k would be 0, and y would always be 0.' : 'Inverse variation never has y = 0.', 'y1');
    if (p === 'r' && x1 < 0) fail('A square root needs x to be positive.', 'x1');
    const [hx, hy] = [has(i, 'x2'), has(i, 'y2')];
    if (hx && hy) fail('Leave one of the last two empty, and UJI will find it.', 'y2');
    const q = raise(x1, p);
    const k = direct ? y1 / q : y1 * q;
    const X = powM('x', p);
    const rule: Markup = direct ? `y = ${lead(k, X)}` : `y = {${kText(k)}/${X}}`;
    const { steps, add } = stepList();
    add(direct ? '“Varies directly” means' : '“Varies inversely” means', direct ? `y = k${X}` : `y = {k/${X}}`, direct ? 'k is the same for every pair.' : `So ${p === '1' ? 'x · y' : `y times ${plainName(p)}`} is always the same number, k.`, 'form');
    const x1p = powM(p === '1' || p === 'r' ? n(x1) : pn(x1), p);
    add('Put in the pair you know', direct ? `k = {y/${X}} = {${n(y1)}/${x1p}} ${eqx(k)}` : `k = ${X} · y = ${x1p} · ${pn(y1)} ${eqx(k)}`, undefined, 'k');
    add('So the rule is', rule);
    const asks: KitOk['asks'] = [
      askPick({ id: 'form', teach: direct ? '**Directly**: when x goes up, y goes up with it, by the same factor.' : '**Inversely**: when x goes up, y goes down, so x is on the **bottom**.', prompt: `y varies ${direct ? 'directly' : 'inversely'} with ${plainName(p)}. Which rule is that?`, options: [direct ? `y = k times ${plainName(p)}` : `y = k divided by ${plainName(p)}`, direct ? `y = k divided by ${plainName(p)}` : `y = k times ${plainName(p)}`, 'y = x + k'], why: direct ? 'Directly means multiply.' : 'Inversely means divide.', after: direct ? `y = k${X}` : `y = {k/${X}}` }),
      askNum({ id: 'k', teach: 'Put in the pair you know, and get k on its own.', prompt: 'What’s k?', context: direct ? `${n(y1)} = k · ${x1p}` : `${n(y1)} = {k/${x1p}}`, answer: k, slip: [[direct ? y1 * q : y1 / q, direct ? 'k is multiplied, so divide to undo it.' : 'k is being divided, so multiply to undo it.']], why: direct ? 'Divide y by the x part.' : 'Multiply y by the x part.', after: rule }),
    ];
    let answer: Markup = rule;
    let x2 = x1 * 2;
    let y2 = 0;
    const f = (x: number) => (direct ? k * raise(x, p) : k / raise(x, p));
    if (hx) {
      x2 = num(i, 'x2', 'the new x');
      if (!direct && x2 === 0) fail('Dividing by 0 doesn’t work.', 'x2');
      if (p === 'r' && x2 < 0) fail('A square root needs x to be positive.', 'x2');
      y2 = f(x2);
      const x2p = powM(p === '1' || p === 'r' ? n(x2) : pn(x2), p);
      add(`Use it for x = ${np(x2)}`, direct ? `y = ${kText(k)} · ${p === '1' ? pn(x2) : x2p} ${eqx(y2)}` : `y = {${kText(k)}/${x2p}} ${eqx(y2)}`, undefined, 'use');
      answer = `y ${eqx(y2)}`;
      asks.push(askNum({ id: 'use', teach: 'Now k is known, the rule works for **any** x.', prompt: `What’s y when x = ${np(x2)}?`, context: rule, answer: y2, why: 'Put x into the rule.', after: answer }));
    } else if (hy) {
      y2 = num(i, 'y2', 'the new y');
      if (y2 === 0) fail(direct ? 'y = 0 only when x = 0.' : 'Inverse variation never reaches y = 0.', 'y2');
      const v = direct ? y2 / k : k / y2;
      if (v < 0 && (p === '2' || p === 'r')) fail(`No real x does that: ${plainName(p)} can’t be negative.`, 'y2');
      x2 = undo(v, p);
      add(`Use it for y = ${np(y2)}`, direct ? `${X} = ${n(y2)} ÷ ${/^-|\//.test(kText(k)) ? `(${kText(k)})` : kText(k)} ${eqx(v)}` : `${X} = ${kText(k)} ÷ ${pn(y2)} ${eqx(v)}`, undefined, 'use');
      const xs: Markup = p === '2' ? `x = ±${num1(x2).m}` : `x ${eqx(x2)}`;
      if (p !== '1') add(p === '2' ? 'Take the square root' : p === '3' ? 'Take the cube root' : 'Square it', xs);
      answer = xs;
      asks.push(askNum({ id: 'use', teach: 'Put the new y into the rule and get x on its own.', prompt: `What’s x when y = ${np(y2)}?${p === '2' ? ' (Give the positive one.)' : ''}`, context: rule, answer: x2, why: `First ${plainName(p)} is ${np(v)}.`, after: xs }));
    }
    const times = x2 / x1;
    return {
      ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `y varies ${direct ? 'directly' : 'inversely'} with ${plainName(p)}, (${np(x1)}, ${np(y1)})`,
      caption: hx || hy ? (times > 0 && Math.abs(times - 1) > 1e-9 ? `x got ${sized(times)}, so y got ${sized(direct ? raise(times, p) : 1 / raise(times, p))}.` : undefined) : 'Type a new x or y to use the rule.',
      details: [{ label: 'Constant', value: `k ${eqx(k)}` }, ...(answer === rule ? [] : [{ label: 'Rule', value: rule }])],
      figure: p === '1' ? <Curve key={JSON.stringify(i)} f={f} a={[x1, y1]} b={[x2, f(x2)]} name={direct ? 'Direct' : 'Inverse'} k={k} /> : <Plot label="The rule as a graph" x={[Math.min(0, x1, x2) * 1.3, Math.max(0, x1, x2) * 1.3]} y={[Math.min(0, y1, f(x2)) * 1.3, Math.max(0, y1, f(x2)) * 1.3]} curves={[{ f }]} points={[{ x: x1, y: y1, label: `(${np(x1)}, ${np(y1)})` }, ...(hx || hy ? [{ x: x2, y: f(x2), label: `(${np(x2)}, ${np(f(x2))})`, tone: 'coral' as const }] : [])]} />,
      graph: { text: `y = ${Number(k.toPrecision(8))}${direct ? '*' : '/'}${{ '1': 'x', '2': 'x^2', '3': 'x^3', r: 'sqrt(x)' }[p]}`, points: [[x1, y1], ...(hx || hy ? [[x2, f(x2)] as [number, number]] : [])] },
      quantities: [{ key: 'k', label: 'Constant of variation', symbol: 'k', value: k }, ...(hx ? [{ key: 'y', label: 'New y', symbol: 'y', value: y2 }] : hy ? [{ key: 'x', label: 'New x', symbol: 'x', value: x2 }] : [])],
      asks,
      guide: { goal: 'Find k, then use the rule.', idea: direct ? '**Direct**: y is always the same number of times x. Double x and y doubles.' : '**Inverse**: x and y multiply to the same number. Double x and y halves.', plan: ['Write the rule with k in it.', 'Put in the pair you know to get k.', 'Put in the new number.'], watch: [direct ? 'Direct variation always goes through (0, 0).' : 'Inversely means divide, so x goes on the bottom.', ...(p === '1' ? [] : [`Don’t forget it’s ${plainName(p)}, not just x.`])], check: direct ? 'y ÷ the x part should be k for both pairs.' : 'y × the x part should be k for both pairs.' },
    };
  };
}

const FORM: Choice = { kind: 'choice', key: 'c_form', label: 'z varies', options: [{ id: 'xy', label: 'with x and y' }, { id: 'x/y', label: 'with x, inversely with y' }, { id: 'xy2', label: 'with x and y²' }, { id: 'x/y2', label: 'with x, inversely with y²' }] };
function joint(i: Inputs): KitOk {
  const form = choiceOf(FORM, i);
  const over = form.includes('/');
  const sq = form.endsWith('2');
  const Y = sq ? 'y^2' : 'y';
  const part = (x: number, y: number) => { const v = sq ? y * y : y; return over ? x / v : x * v; };
  const partM = (x: Markup, y: Markup): Markup => { const v = sq ? `${y}^2` : y; return over ? `{${x}/${v}}` : `${x} · ${v}`; };
  const [x1, y1, z1] = [num(i, 'x1', 'the first x'), num(i, 'y1', 'the first y'), num(i, 'z1', 'the first z')];
  for (const [v, f] of [[x1, 'x1'], [y1, 'y1'], [z1, 'z1']] as const) if (v === 0) fail('None of the first three can be 0, or there’s no way to get k.', f);
  const empty = ['x2', 'y2', 'z2'].filter((f) => !has(i, f));
  if (empty.length === 0) fail('Leave one of the last three empty, and UJI will find it.', 'z2');
  if (empty.length === 2) fail('Give two of the last three.', empty[0]);
  const justRule = empty.length === 3;
  const u = part(x1, y1);
  const k = z1 / u;
  const K = num1(k).m;
  const rule: Markup = over ? `z = ${K === '1' ? `{x/${Y}}` : `{${lead(k, 'x')}/${Y}}`.replace(/^\{\{([^/}]+)\/([^}]+)\}x\/(.+)\}$/, '{$1x/$2$3}')}` : `z = ${lead(k, `x${Y}`)}`;
  const { steps, add } = stepList();
  const start: Markup = over ? `z = {kx/${Y}}` : `z = kx${Y}`;
  add('Write it with a k', start, over ? 'What it varies directly with goes on top, inversely on the bottom.' : '“Jointly” means multiplied together.', 'form');
  add('Put in the three you know', `${n(z1)} = k · ${partM(over ? n(x1) : pn(x1), pn(y1))}`, undefined, 'k');
  add('Get k', `k = ${n(z1)} ÷ ${over || u < 0 ? `(${num1(u).m})` : num1(u).m} ${eqx(k)}`);
  const asks: KitOk['asks'] = [
    askPick({ id: 'form', teach: '**With** (or directly, or jointly) goes on **top**. **Inversely** goes on the **bottom**.', prompt: 'Which rule matches the words?', options: [over ? `z = kx over ${sq ? 'y²' : 'y'}` : `z = kx${sq ? 'y²' : 'y'}`, over ? `z = kx${sq ? 'y²' : 'y'}` : `z = kx over ${sq ? 'y²' : 'y'}`, `z = k + x + ${sq ? 'y²' : 'y'}`], why: over ? 'Inversely means divide.' : 'Jointly means multiply.', after: start }),
    askNum({ id: 'k', teach: 'Put in the three numbers that go together and solve for k.', prompt: 'What’s k?', context: `${n(z1)} = k · ${partM(over ? n(x1) : pn(x1), pn(y1))}`, answer: k, why: `Divide ${np(z1)} by ${np(u)}.`, after: rule }),
  ];
  const w = justRule ? '' : empty[0];
  let v = 0;
  let answer: Markup = rule;
  if (justRule) add('So the rule is', rule);
  else if (w === 'z2') {
    const [x, y] = [num(i, 'x2', 'the new x'), num(i, 'y2', 'the new y')];
    if (over && y === 0) fail('Dividing by 0 doesn’t work.', 'y2');
    v = k * part(x, y);
    add('Put in the new numbers', `z = ${K} · ${partM(over ? n(x) : pn(x), pn(y))} ${eqx(v)}`, undefined, 'use');
    answer = `z ${eqx(v)}`;
  } else {
    const z = num(i, 'z2', 'the new z');
    if (w === 'x2') {
      const y = num(i, 'y2', 'the new y');
      if (y === 0) fail(over ? 'Dividing by 0 doesn’t work.' : 'With y = 0, z is always 0.', 'y2');
      v = z / (k * part(1, y));
      add('Put in the new numbers', `${n(z)} = ${K} · ${partM('x', pn(y))}`);
      add('Get x', `x ${eqx(v)}`, undefined, 'use');
      answer = `x ${eqx(v)}`;
    } else {
      const x = num(i, 'x2', 'the new x');
      if (z === 0 || x === 0) fail('With a 0 there, y could be anything (or nothing).', z === 0 ? 'z2' : 'x2');
      const t = over ? (k * x) / z : z / (k * x);
      if (sq && t < 0) fail('No real y does that: y² can’t be negative.', 'z2');
      v = sq ? Math.sqrt(t) : t;
      add('Put in the new numbers', `${n(z)} = ${K} · ${partM(over ? n(x) : pn(x), 'y')}`);
      add(sq ? 'Get y²' : 'Get y', `${Y} ${eqx(t)}`, undefined, 'use');
      answer = sq ? `y = ±${num1(v).m}` : `y ${eqx(v)}`;
      if (sq) add('Take the square root', answer);
    }
  }
  const letter = w === 'x2' ? 'x' : w === 'y2' ? 'y' : 'z';
  if (!justRule) asks.push(askNum({ id: 'use', teach: 'Same k, new numbers.', prompt: `What’s the new ${letter}?${letter === 'y' && sq ? ' (Give the positive one.)' : ''}`, context: rule, answer: v, why: 'Put them in and solve.', after: answer }));
  const row = (x: Markup, y: Markup, z: Markup) => [x, y, z];
  const show = (key: string) => (w === key ? num1(v).m : n(num(i, key, 'it')));
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `z = ${plain(start).slice(4)}, z = ${np(z1)} at x = ${np(x1)}, y = ${np(y1)}`, details: [{ label: 'Constant', value: `k ${eqx(k)}` }, { label: 'Rule', value: rule }],
    caption: over ? `Twice the x doubles z. Twice the y makes it ${sq ? 'a quarter' : 'half'}.` : `Twice the x doubles z. Twice the y makes it ${sq ? '4 times' : 'double'}.`,
    figure: <MathGrid label="The two sets of numbers" top={['x', 'y', 'z']} side={justRule ? undefined : ['"first"', '"then"']} cells={[row(n(x1), n(y1), n(z1)), ...(justRule ? [] : [row(show('x2'), show('y2'), show('z2'))])]} tones={[[undefined, undefined, undefined], ['x2', 'y2', 'z2'].map((key) => (key === w ? 'coral' : undefined))]} />,
    quantities: [{ key: 'k', label: 'Constant of variation', symbol: 'k', value: k }, ...(justRule ? [] : [{ key: 'v', label: `New ${letter}`, symbol: letter, value: v }])],
    asks,
    guide: { goal: 'Find k, then the missing number.', idea: 'Turn the words into a rule with one unknown number, k. Lots of science is like this: gravity goes **with** both masses and **inversely with** distance squared.', plan: ['Direct on top, inverse on the bottom, k in front.', 'Put in the full set to get k.', 'Put in the new set.'], watch: ['Square the y before multiplying or dividing.'], check: 'Put both sets into the rule. Each should work.' },
  };
}

function table(i: Inputs): KitOk {
  const list = (key: string, what: string) => { const r = parseNumberList(text(i, key, `Type the ${what} values, like 1, 2, 4.`)); return r.ok ? r.values : fail(r.error, key); };
  const [xs, ys] = [list('xs', 'x'), list('ys', 'y')];
  if (xs.length !== ys.length) fail(`There are ${xs.length} x’s but ${ys.length} y’s.`, 'ys');
  if (xs.length < 2) fail('Give at least two pairs.', 'xs');
  const zero = xs.some((x) => x.isZero());
  const qs = xs.map((x, k) => (x.isZero() ? null : ys[k].div(x)));
  const ps = xs.map((x, k) => x.mul(ys[k]));
  const q0 = qs.find((q) => q)!;
  if (!q0) return fail('Those x’s are all 0.', 'xs');
  const direct = qs.every((q, k) => (q ? q.equals(q0) : ys[k].isZero())) && !q0.isZero();
  const inverse = !zero && !ps[0].isZero() && ps.every((p) => p.equals(ps[0]));
  const both = direct && inverse;
  const { steps, add } = stepList();
  add('Divide: y ÷ x', qs.map((q) => (q ? num1(q.toNumber()).m : '"–"')).join(',  '), direct ? 'All the same, so it’s direct.' : 'Not all the same, so it isn’t direct.', 'q');
  add('Multiply: x · y', ps.map((p) => num1(p.toNumber()).m).join(',  '), inverse ? 'All the same, so it’s inverse.' : 'Not all the same, so it isn’t inverse.', 'p');
  const k = direct ? q0.toNumber() : ps[0].toNumber();
  const answer: Markup = direct ? `"Direct":  y = ${lead(k, 'x')}` : inverse ? `"Inverse":  y = {${num1(k).m}/x}` : '"Neither"';
  add('So', answer);
  const line = !direct && !inverse && xs.length > 2 && (() => { const m = (a: number, b: number) => ys[b].sub(ys[a]).toNumber() / xs[b].sub(xs[a]).toNumber(); return xs.every((_, j) => j < 1 || Math.abs(m(0, j) - m(0, 1)) < 1e-9); })();
  const f = direct ? (x: number) => k * x : inverse ? (x: number) => k / x : null;
  const [X, Y] = [xs.map((v) => v.toNumber()), ys.map((v) => v.toNumber())];
  const span = (v: number[]): [number, number] => { const [a, b] = [Math.min(0, ...v), Math.max(0, ...v)]; const d = (b - a || 1) * 0.14; return [a - (a < 0 ? d : d / 3), b + d]; };
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `Table with ${xs.length} pairs`, caption: both ? 'With just these pairs, it could be either one.' : direct ? 'y ÷ x is always the same.' : inverse ? 'x · y is always the same.' : line ? 'It’s a straight line, but it misses (0, 0), so it isn’t direct variation.' : 'Neither y ÷ x nor x · y stays the same.',
    figure: <Stack><MathGrid label="The table with both checks" top={['x', 'y', '"y ÷ x"', '"x · y"']} cells={xs.map((x, j) => [num1(x.toNumber()).m, num1(Y[j]).m, qs[j] ? num1(qs[j]!.toNumber()).m : '"–"', num1(ps[j].toNumber()).m])} tones={xs.map(() => [undefined, undefined, direct ? 'green' : undefined, inverse ? 'green' : undefined])} /><Plot label="The pairs as points" x={span(X)} y={span(Y)} h={170} curves={f ? [{ f }] : []} points={X.map((x, j) => ({ x, y: Y[j], tone: 'coral' as const }))} /></Stack>,
    things: [dataList('data', 'The table', [['x', X], ['y', Y]])],
    ...(direct || inverse ? { quantities: [{ key: 'k', label: 'Constant of variation', symbol: 'k', value: k }] } : {}),
    asks: [
      askPick({ id: 'q', teach: 'Test for direct first: **divide** each y by its x.', prompt: 'Does y ÷ x stay the same?', options: direct ? ['Yes', 'No'] : ['No', 'Yes'], why: `You get ${plain(qs.map((q) => (q ? num1(q.toNumber()).m : '–')).join(', '))}.`, after: qs.map((q) => (q ? num1(q.toNumber()).m : '"–"')).join(',  ') }),
      askPick({ id: 'p', teach: 'Now test for inverse: **multiply** each pair.', prompt: 'Does x times y stay the same?', options: inverse ? ['Yes', 'No'] : ['No', 'Yes'], why: `You get ${plain(ps.map((p) => num1(p.toNumber()).m).join(', '))}.`, after: answer }),
    ],
    guide: { goal: 'Tell direct from inverse from a table.', idea: 'Direct: **y ÷ x** never changes. Inverse: **x · y** never changes. If both change, it’s neither.', plan: ['Divide each pair.', 'Multiply each pair.', 'See which one stays the same.'], watch: ['A line that misses (0, 0) isn’t direct variation.', 'y going up with x isn’t enough on its own.'], check: 'Put one of the x’s into your rule.' },
  };
}

const box = (key: string, label: string, optional = false): KitField => ({ kind: 'num', key, label, optional });
const PAIRS = [box('x1', 'When x is'), box('y1', 'y is'), box('x2', 'New x', true), box('y2', 'New y', true)];
const S = String;
const kit: KitDef = {
  modes: [
    { id: 'direct', label: 'Direct', title: 'y = kx: they grow together', solve: simple(true), fields: [POW, ...PAIRS], examples: [{ x1: '4', y1: '10', x2: '6' }, { c_pow: '2', x1: '3', y1: '18', x2: '5' }, { x1: '8', y1: '6', y2: '15' }, { c_pow: 'r', x1: '16', y1: '12', x2: '25' }], make: (r, c) => { const p = c.c_pow ?? '1'; const [x, z, k] = [int(r, 2, 6), int(r, 3, 9), int(r, 2, 7)]; return p === 'r' ? { x1: S(x * x), y1: S(k * x), x2: S(z * z) } : { x1: S(x), y1: S(k * x ** Number(p)), x2: S(z) }; } },
    { id: 'inverse', label: 'Inverse', title: 'y = k/x: one up, the other down', solve: simple(false), fields: [POW, ...PAIRS], examples: [{ x1: '4', y1: '9', x2: '6' }, { c_pow: '2', x1: '2', y1: '9', x2: '3' }, { x1: '5', y1: '12', y2: '20' }], make: (r, c) => { const p = c.c_pow ?? '1'; const [x, z, k] = [int(r, 2, 5), int(r, 2, 6), int(r, 2, 6)]; return p === 'r' ? { x1: S(x * x), y1: S(k * z), x2: S(z * z) } : { x1: S(x), y1: S(k * z ** Number(p)), x2: S(z) }; } },
    { id: 'joint', label: 'Joint', title: 'With two things at once', solve: joint, fields: [FORM, box('x1', 'When x is'), box('y1', 'and y is'), box('z1', 'z is'), box('x2', 'New x', true), box('y2', 'New y', true), box('z2', 'New z', true)], examples: [{ x1: '2', y1: '3', z1: '30', x2: '4', y2: '5' }, { c_form: 'x/y', x1: '6', y1: '4', z1: '9', x2: '10', y2: '3' }, { c_form: 'x/y2', x1: '8', y1: '2', z1: '6', x2: '12', y2: '3' }, { x1: '2', y1: '5', z1: '40', x2: '3', z2: '48' }], make: (r) => { const [x, y, k] = [int(r, 2, 6), int(r, 2, 5), int(r, 2, 5)]; return { x1: S(x), y1: S(y), z1: S(k * x * y), x2: S(int(r, 2, 9)), y2: S(int(r, 2, 6)) }; } },
    { id: 'table', label: 'From a table', title: 'Direct, inverse or neither?', solve: table, fields: [{ kind: 'expr', key: 'xs', label: 'x values', placeholder: '1, 2, 4, 8', wants: 'list' }, { kind: 'expr', key: 'ys', label: 'y values', placeholder: '24, 12, 6, 3', wants: 'list' }], examples: [{ xs: '1, 2, 4, 8', ys: '24, 12, 6, 3' }, { xs: '2, 4, 6', ys: '5, 10, 15' }, { xs: '1, 2, 3', ys: '5, 7, 9' }], make: (r) => { const kind = int(r, 0, 2); const k = pick(r, [12, 24, 36]); const xs = [1, 2, 3, 4]; const m = int(r, 2, 6); const b = int(r, 1, 5); return { xs: xs.join(', '), ys: xs.map((x) => (kind === 0 ? k / x : kind === 1 ? m * x : m * x + b)).join(', ') }; } },
  ],
  khan: [khan('practice', 'Direct and inverse variation', 'https://www.khanacademy.org/math/algebra-home/alg-rational-expr-eq-func/alg-direct-and-inverse-variation/e/direct_and_inverse_variation')],
};
export default kit;
