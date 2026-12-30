import { useEffect, useRef, useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, Row, Stack } from '../figures';
import { useOnScreen } from '../../components/ui/onScreen';
import { Wave } from '../toys';
import { at, graphText, polyOf, read, uses, show, type Node } from './expr';
import { eqx, num1 } from '../calculus/calc';
import { plain } from './geo';

/** Waves as equations: read the amplitude and period off one, build one from its highs and lows, or ride a Ferris wheel. */

type Choice = Extract<KitField, { kind: 'choice' }>;
type Kind = 'sin' | 'cos';
interface Curve { kind: Kind; a: number; b: number; c: number; d: number }
const m1 = (v: number) => num1(v).m;
const signed = (v: number): Markup => (Math.abs(v) < 1e-12 ? '' : ` ${v < 0 ? '-' : '+'} ${m1(Math.abs(v))}`);
const f = ({ kind, a, b, c, d }: Curve) => (x: number) => a * Math[kind](b * (x - c)) + d;
/** a sin(b(x − c)) + d, leaving out the 1s and 0s. */
function eqOf({ kind, a, b, c, d }: Curve, x = 'x'): Markup {
  const am = m1(a);
  const lead = am === '1' ? '' : am === '-1' ? '-' : am;
  const inner = `${x}${signed(-c)}`;
  const bm = m1(b);
  const arg = bm === '1' ? inner : Math.abs(c) < 1e-12 ? `${bm}${x}` : `${bm}(${inner})`;
  return `${lead}${lead && lead !== '-' ? ' ' : ''}${kind}(${arg})${signed(d)}`;
}

const gn = (v: number) => Number(v.toPrecision(8));
/** The same for the graph window, in plain decimals. */
const curveText = ({ kind, a, b, c, d }: Curve) => `y = ${gn(a)}*${kind}(${gn(b)}(x - (${gn(c)}))) + (${gn(d)})`.replace(' - (0)', '').replace(/ \+ \(0\)$/, '').replace(/- \((\d[\d.]*)\)/, '- $1').replace(/- \(-([\d.]+)\)/, '+ $1').replace(/\((x)\)/, '$1').replace(/\+ \((\d[\d.]*)\)$/, '+ $1').replace(/\+ \(-([\d.]+)\)$/, '- $1');

/** Its first high and low after the shift, so a graph knows how big it is. */
const turns = (w: Curve): [number, number][] => { const T = (2 * Math.PI) / Math.abs(w.b); const at0 = w.kind === 'sin' ? w.c + T / 4 : w.c; return [0, 0.5].map((k) => { const x = at0 + k * T; return [x, f(w)(x)]; }); };

/** The curve with its middle, top and bottom drawn in, and one cycle marked. */
function Pic({ w, x0, dot, name = 'x', y }: { w: Curve; x0?: number; dot?: [number, number]; name?: string; y?: string }) {
  const T = (2 * Math.PI) / Math.abs(w.b);
  const A = Math.abs(w.a);
  const top = w.kind === 'cos' ? w.c + (w.a < 0 ? T / 2 : 0) : w.c + ((w.a < 0 ? 3 : 1) * T) / 4;
  let peak = top - Math.floor((top - (x0 ?? 0)) / T) * T;
  if (peak - (x0 ?? 0) > T * 0.999) peak -= T;
  const lo = x0 ?? Math.min(0, w.c) - T * 0.25;
  return (
    <Plot label="The wave, with its middle, highs and lows" x={[lo, lo + T * 2.4]} y={[w.d - A * 1.4, w.d + A * 1.85]} xName={name} yName={y} curves={[{ f: f(w) }]}
      hlines={[{ y: w.d, label: `middle ${np(w.d)}`, tone: 'ink' }]}
      points={[{ x: peak, y: w.d + A, label: `high ${np(w.d + A)}` }, { x: peak + T / 2, y: w.d - A, label: `low ${np(w.d - A)}` }, { x: peak + T, y: w.d + A }, ...(dot ? [{ x: dot[0], y: dot[1], tone: 'coral' as const, label: np(Number(dot[1].toPrecision(4))) }] : [])]}
      arrows={[{ from: [peak, w.d + A * 1.5], to: [peak + T, w.d + A * 1.5], tone: 'coral', label: 'one cycle' }]} />
  );
}

/** Pulls a, b, c, d out of whatever was typed, as long as it's one sine or cosine of a straight line. */
function parse(e: Node): Curve {
  let found: { kind: Kind; arg: Node } | null = null;
  const bad = (): never => fail('UJI reads one sine or cosine, like 3 sin(2x − π) + 1.', 'eq');
  const go = (node: Node): { a: number; d: number } => {
    if (!uses(node)) return { a: 0, d: at(node, 0) };
    if (node.t === 'fn' && (node.name === 'sin' || node.name === 'cos')) { if (found) bad(); found = { kind: node.name, arg: node.a }; return { a: 1, d: 0 }; }
    if (node.t === 'neg') { const p = go(node.a); return { a: -p.a, d: -p.d }; }
    if (node.t === 'bin') {
      if (node.op === '+' || node.op === '-') { const [p, q] = [go(node.a), go(node.b)]; const s = node.op === '-' ? -1 : 1; return { a: p.a + s * q.a, d: p.d + s * q.d }; }
      if (node.op === '*' && (!uses(node.a) || !uses(node.b))) { const [k, r] = uses(node.a) ? [at(node.b, 0), go(node.a)] : [at(node.a, 0), go(node.b)]; return { a: k * r.a, d: k * r.d }; }
      if (node.op === '/' && !uses(node.b)) { const [r, k] = [go(node.a), at(node.b, 0)]; return { a: r.a / k, d: r.d / k }; }
    }
    return bad();
  };
  const { a, d } = go(e);
  const got = found as { kind: Kind; arg: Node } | null;
  if (!got) return bad();
  const L = (x: number) => at(got.arg, x);
  const [p, q] = [L(0), L(1)];
  if (![p, q, a, d].every(Number.isFinite) || Math.abs(L(2) - 2 * q + p) > 1e-9 || Math.abs(L(5) - 5 * q + 4 * p) > 1e-9) fail('Inside the sine should be a plain line in x, like 2x − π.', 'eq');
  const b = q - p;
  if (Math.abs(b) < 1e-12 || a === 0) bad();
  return { kind: got.kind, a, b, c: -p / b, d };
}

function reading(i: Inputs): KitOk {
  const e = read(text(i, 'eq', 'Type an equation, like 3 sin(2x − π) + 1.'), 'eq');
  let w = parse(e);
  const { steps, add } = stepList();
  const typed = `y = ${show(e)}`;
  // sin(−2x) = −sin(2x), and cos doesn't care.
  if (w.b < 0) { w = { ...w, b: -w.b, a: w.kind === 'sin' ? -w.a : w.a }; add('Turn the inside the right way around', `y = ${eqOf(w)}`, w.kind === 'sin' ? 'sin(−θ) = −sin θ.' : 'cos(−θ) = cos θ.'); }
  const std = `y = ${eqOf(w)}`;
  const A = Math.abs(w.a);
  const T = (2 * Math.PI) / w.b;
  if (Math.abs(w.c) > 1e-12 && Math.abs(w.b - 1) > 1e-12) add('Factor out the number with x', std, `So it reads ${w.kind}(b(x − c)). Only then can you see the real shift.`, 'fact');
  add('Amplitude: the size of the number in front', `|${m1(w.a)}| ${A === Math.abs(w.a) ? '=' : '≈'} ${m1(A)}`, 'How far it goes above and below its middle.', 'amp');
  add('Period: how long one wave takes', `{2π/${m1(w.b)}} ${eqx(T)}`, 'A plain sine takes 2π. The number with x speeds it up.', 'per');
  add('Shift and middle', `"shift" ${Math.abs(w.c) < 1e-12 ? '"none"' : `${m1(Math.abs(w.c))} "${w.c > 0 ? 'right' : 'left'}"`},  "middle" y = ${m1(w.d)}`, undefined, 'mid');
  add('Highest and lowest', `${m1(w.d)} + ${m1(A)} ${eqx(w.d + A)},  ${m1(w.d)} - ${m1(A)} ${eqx(w.d - A)}`, undefined, 'max');
  const answer = `"amplitude" ${m1(A)},  "period" ${m1(T)}`;
  const shiftM = Math.abs(w.c) < 1e-12 ? '"none"' : `${m1(Math.abs(w.c))} "${w.c > 0 ? 'right' : 'left'}"`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: plain(typed),
    details: [{ label: 'Shift', value: shiftM }, { label: 'Middle line', value: `y = ${m1(w.d)}` }, { label: 'Highest', value: m1(w.d + A) }, { label: 'Lowest', value: m1(w.d - A) }, { label: 'Waves in 2π', value: m1(w.b) }, ...(w.a < 0 ? [{ label: 'Flipped', value: '"yes: the front number is negative"' }] : [])],
    figure: <Pic w={w} />, graph: { text: `y = ${graphText(e)}`, more: [`y = ${gn(w.d)}`], points: turns(w) },
    quantities: [{ key: 'A', label: 'Amplitude', symbol: 'A', value: A }, { key: 'T', label: 'Period', symbol: 'T', value: T }, { key: 'd', label: 'Middle', symbol: 'd', value: w.d }],
    asks: [
      askNum({ id: 'amp', teach: 'The **amplitude** is how far it swings from its middle: the number in front, without its sign.', prompt: 'What’s the amplitude?', context: typed, answer: A, why: 'Distance is never negative.', after: `"amplitude" ${m1(A)}` }),
      askNum({ id: 'per', teach: 'A plain sine or cosine takes **2π** for one wave. The number multiplying x squeezes that: divide by it.', prompt: 'What’s the period? (Decimals are fine.)', context: `{2π/${m1(w.b)}}`, answer: T, slip: [[w.b, 'That’s how many waves fit in 2π. Divide 2π by it.'], [w.b * 2 * Math.PI, 'Divide by it, don’t multiply.']], why: `2π ÷ ${plain(m1(w.b))}.`, after: `"period" ${m1(T)}` }),
      ...(Math.abs(w.c) > 1e-12 && Math.abs(w.b - 1) > 1e-12 ? [askNum({ id: 'fact', teach: 'The shift is what makes the **inside 0**. Factor out the number with x to see it.', prompt: 'Which x makes the inside 0?', answer: w.c, slip: [[-w.c, 'Check the sign: x − c means a shift right.'], [w.c * w.b, 'Factor out the number with x first.']], why: 'Set the inside equal to 0 and solve.', after: std })] : []),
      askNum({ id: 'mid', teach: 'The number added at the end lifts the whole wave. That’s its **middle line**.', prompt: 'What’s the y of the middle line?', answer: w.d, why: 'It’s the number on its own.', after: `y = ${m1(w.d)}` }),
      askNum({ id: 'max', teach: 'From the middle, go **up** by the amplitude.', prompt: 'What’s the highest it gets?', answer: w.d + A, slip: [[A, 'That’s the amplitude. Add the middle.']], why: 'Middle plus amplitude.', after: `"from" ${m1(w.d - A)} "to" ${m1(w.d + A)}` }),
    ],
    guide: { goal: 'Read a wave from its equation.', idea: 'In **y = a sin(b(x − c)) + d**: a is the size, b the speed, c the slide sideways, d the lift.', plan: ['Factor so the inside reads b(x − c).', 'Amplitude = |a|.', 'Period = 2π ÷ b.', 'Shift = c, middle = d.'], watch: ['x − c goes right, x + c goes left.', 'b isn’t the period.'], check: 'The wave should run between d − |a| and d + |a|.' },
  };
}

// ─── Build one ─────────────────────────────────────────────────────────

const START: Choice = { kind: 'choice', key: 'c_at', label: 'You know when it’s', options: [{ id: 'high', label: 'highest' }, { id: 'low', label: 'lowest' }, { id: 'up', label: 'at the middle, going up' }] };
function build(i: Inputs): KitOk {
  const [hi, lo] = [num(i, 'hi', 'the highest value'), num(i, 'lo', 'the lowest value')];
  if (hi <= lo) fail('The highest has to be more than the lowest.', 'hi');
  const T = num(i, 'T', 'how long one cycle takes', { above: 0 });
  const how = choiceOf(START, i);
  const t0 = has(i, 't0') ? num(i, 't0', 'when that happens') : 0;
  const [A, d, b] = [(hi - lo) / 2, (hi + lo) / 2, (2 * Math.PI) / T];
  const w: Curve = { kind: how === 'up' ? 'sin' : 'cos', a: how === 'low' ? -A : A, b, c: t0, d };
  const { steps, add } = stepList();
  add('Middle: halfway between', `{${n(hi)} + ${lo < 0 ? `(${n(lo)})` : n(lo)}/2} ${eqx(d)}`, undefined, 'mid');
  add('Amplitude: from the middle to the top', `{${n(hi)} - ${lo < 0 ? `(${n(lo)})` : n(lo)}/2} ${eqx(A)}`, 'Half of the whole swing.', 'amp');
  add('Speed: 2π over the period', `b = {2π/${m1(T)}} ${eqx(b)}`, undefined, 'b');
  add('Sine or cosine?', how === 'up' ? '"sine"' : how === 'high' ? '"cosine"' : '"minus cosine"', how === 'up' ? 'Sine starts at the middle, going up.' : how === 'high' ? 'Cosine starts at its highest.' : 'Cosine starts at its highest, so flip it to start at the lowest.', 'kind');
  const rule = `y = ${eqOf(w)}`;
  add('Put it together', rule, Math.abs(t0) > 1e-12 ? `It happens at x = ${np(t0)}, so slide it there.` : undefined);
  const g = f(w);
  let answer: Markup = rule;
  let dot: [number, number] | undefined;
  if (has(i, 'x')) {
    const x = num(i, 'x', 'the x to find it at');
    const y = g(x);
    dot = [x, y];
    add(`At x = ${np(x)}`, `y ${eqx(y)}`, 'With the calculator in radians.', 'y');
    answer = `y ${eqx(y)}`;
  }
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: dot ? 'xl' : 'lg', steps, label: `A wave from ${np(lo)} to ${np(hi)}, every ${np(T)}`,
    details: [...(dot ? [{ label: 'Equation', value: rule }] : []), { label: 'Middle line', value: `y = ${m1(d)}` }, { label: 'Amplitude', value: m1(A) }, { label: 'Rounded', value: `y ≈ ${n(w.a, 3)} ${w.kind}(${n(b, 3)}${Math.abs(t0) > 1e-12 ? `(x ${t0 < 0 ? '+' : '-'} ${n(Math.abs(t0))})` : 'x'})${d ? ` ${d < 0 ? '-' : '+'} ${n(Math.abs(d))}` : ''}` }],
    graph: { text: curveText(w), points: [...turns(w), ...(dot ? [dot] : [])] },
    figure: <Pic w={w} x0={Math.min(0, t0, dot?.[0] ?? 0)} dot={dot} />,
    quantities: [{ key: 'A', label: 'Amplitude', symbol: 'A', value: A }, { key: 'b', label: 'b', symbol: 'b', value: b }, { key: 'd', label: 'Middle', symbol: 'd', value: d }, ...(dot ? [{ key: 'y', label: `Value at ${np(dot[0])}`, symbol: 'y', value: dot[1] }] : [])],
    asks: [
      askNum({ id: 'mid', teach: 'The **middle line** is halfway between the highest and the lowest: their average.', prompt: 'What’s the middle?', answer: d, slip: [[A, 'That’s half the swing. Add the two and halve.']], why: `(${np(hi)} + ${np(lo)}) ÷ 2.`, after: `d = ${m1(d)}` }),
      askNum({ id: 'amp', teach: 'The **amplitude** is how far it goes from the middle: half the swing.', prompt: 'What’s the amplitude?', answer: A, slip: [[hi - lo, 'That’s the whole swing, top to bottom. Halve it.']], why: `(${np(hi)} − ${np(lo)}) ÷ 2.`, after: `|a| = ${m1(A)}` }),
      askNum({ id: 'b', teach: 'One wave should take exactly the period. A plain sine takes 2π, so **b = 2π ÷ period**.', prompt: 'What’s b? (Decimals are fine.)', answer: b, slip: [[T, 'That’s the period. b is 2π divided by it.']], why: `2π ÷ ${np(T)}.`, after: `b ${eqx(b)}` }),
      askPick({ id: 'kind', teach: 'Pick the one that starts in the right place: **cosine** starts at the top, **sine** starts at the middle going up.', prompt: 'Which fits best?', options: how === 'up' ? ['sine', 'cosine', 'minus cosine'] : how === 'high' ? ['cosine', 'sine', 'minus cosine'] : ['minus cosine', 'cosine', 'sine'], why: how === 'up' ? 'It starts at the middle and climbs.' : how === 'high' ? 'It starts at its highest.' : 'It starts at its lowest: cosine upside down.', after: rule }),
      ...(dot ? [askNum({ id: 'y', teach: 'Put x into your equation. Make sure the calculator is in **radians**.', prompt: `What’s y at x = ${np(dot[0])}?`, answer: dot[1], places: 1, why: 'Work out the inside first.', after: answer })] : []),
    ],
    guide: { goal: 'Write an equation for something that repeats.', idea: 'Tides, daylight, temperatures: anything that swings up and down evenly is a sine wave. Four numbers pin it down.', plan: ['Middle = average of high and low.', 'Amplitude = half the difference.', 'b = 2π ÷ period.', 'Choose sine or cosine by where it starts.'], watch: ['High to low is only **half** a period.', 'Use radians.'], check: 'Put in the time of the high: you should get the high.' },
  };
}

// ─── Ferris wheel ──────────────────────────────────────────────────────

function Wheel({ r, mid, T, t1 }: { r: number; mid: number; T: number; t1: number }) {
  const [t, setT] = useState(t1);
  const [go, setGo] = useState(false);
  const last = useRef(0);
  const pic = useRef<SVGSVGElement>(null);
  const seen = useOnScreen(pic);
  useEffect(() => {
    if (!go || !seen) return;
    last.current = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      // One turn takes 6 seconds, whatever the real wheel does.
      const dt = ((now - last.current) / 6000) * T;
      last.current = now;
      setT((v) => (v + dt) % (2 * T));
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [go, seen, T]);
  const h = mid - r * Math.cos((2 * Math.PI * t) / T);
  const k = 118 / (mid + r);
  const [cx, g] = [70, 136];
  const ang = (2 * Math.PI * t) / T;
  const seat = (a: number): [number, number] => [cx + r * k * Math.sin(a), g - mid * k + r * k * Math.cos(a)];
  const [x, y] = seat(ang);
  return (
    <Stack>
      <Row>
        <svg ref={pic} className="fig kit-tri" viewBox="0 0 140 146" role="img" aria-label={`The rider is ${np(Number(h.toPrecision(3)))} high`}>
          <path d={`M${cx - 26},${g} L${cx},${g - mid * k} L${cx + 26},${g}`} className="fig-line" fill="none" />
          <circle cx={cx} cy={g - mid * k} r={r * k} className="fig-line" fill="none" />
          {Array.from({ length: 8 }, (_, j) => { const [sx, sy] = seat(ang + (j * Math.PI) / 4); return <g key={j}><line x1={cx} y1={g - mid * k} x2={sx} y2={sy} className="fig-grid" /><circle cx={sx} cy={sy} r={j ? 3 : 0} className="kit-dot" data-tone="ink" /></g>; })}
          <line x1={x} y1={y} x2={x} y2={g} className="fig-dash" />
          <circle cx={x} cy={y} r={6} className="kit-dot" data-tone="coral" />
          <line x1={6} x2={134} y1={g} y2={g} className="fig-axis" />
        </svg>
        <Plot label="Height against time" x={[0, 2 * T]} y={[0, (mid + r) * 1.15]} w={240} h={150} curves={[{ f: (v) => mid - r * Math.cos((2 * Math.PI * v) / T) }]} hlines={[{ y: mid, tone: 'ink' }]} points={[{ x: t, y: h, tone: 'coral', label: np(Number(h.toPrecision(3))) }]} xName="time" />
      </Row>
      <div className="kit-mover-row">
        <button type="button" className="btn btn-sm" onClick={() => setGo(!go)}>{go ? 'Stop' : 'Ride'}</button>
        <Wave label="Time" value={t} min={0} max={2 * T} step={T / 100} onChange={(v) => { setGo(false); setT(v); }} format={(v) => np(Number(v.toPrecision(3)))} />
      </div>
    </Stack>
  );
}
function wheel(i: Inputs): KitOk {
  const D = num(i, 'D', 'how wide the wheel is', { above: 0 });
  const low = has(i, 'low') ? num(i, 'low', 'how high you get on', { min: 0 }) : 0;
  const T = num(i, 'T', 'how long one turn takes', { above: 0 });
  const [r, mid, b] = [D / 2, low + D / 2, (2 * Math.PI) / T];
  const w: Curve = { kind: 'cos', a: -r, b, c: 0, d: mid };
  const rule = `h = ${eqOf(w, 't')}`;
  const { steps, add } = stepList();
  add('Radius: half the width', `{${n(D)}/2} ${eqx(r)}`, 'That’s the amplitude.', 'r');
  add('Height of the middle', `${n(low)} + ${m1(r)} ${eqx(mid)}`, 'The lowest seat, plus the radius.', 'mid');
  add('Speed', `b = {2π/${m1(T)}} ${eqx(b)}`, undefined, 'b');
  add('You start at the bottom, so it’s minus cosine', rule);
  const asks: KitOk['asks'] = [
    askNum({ id: 'r', teach: 'Going around, you rise and fall by the **radius** either side of the middle.', prompt: 'What’s the amplitude?', answer: r, slip: [[D, 'That’s all the way across. Halve it.']], why: `${np(D)} ÷ 2.`, after: `|a| = ${m1(r)}` }),
    askNum({ id: 'mid', teach: 'The **middle line** is the height of the wheel’s center.', prompt: 'How high is the center?', answer: mid, slip: low ? [[r, 'Add how high off the ground the bottom is.']] : [], why: `${np(low)} + ${np(r)}.`, after: `d = ${m1(mid)}` }),
    askNum({ id: 'b', teach: 'One turn is one wave, so **b = 2π ÷ the time for a turn**.', prompt: 'What’s b? (Decimals are fine.)', answer: b, why: `2π ÷ ${np(T)}.`, after: rule }),
  ];
  let answer: Markup = rule;
  const details: KitOk['details'] = [];
  const quantities: KitOk['quantities'] = [{ key: 'r', label: 'Radius', symbol: 'r', value: r }, { key: 'mid', label: 'Height of the middle', symbol: 'd', value: mid }];
  let t1 = T / 8;
  if (has(i, 't')) {
    t1 = num(i, 't', 'the time', { min: 0 });
    const h = f(w)(t1);
    add(`Height at t = ${np(t1)}`, `h ${eqx(h)}`, 'Use radians.', 'h');
    answer = `h ${eqx(h)}`;
    quantities.push({ key: 'h', label: 'Height', symbol: 'h', value: h });
    asks.push(askNum({ id: 'h', teach: 'Put the time into the equation, in radians.', prompt: `How high are you at t = ${np(t1)}?`, context: rule, answer: h, places: 1, why: 'Work out the inside first.', after: answer }));
  }
  if (has(i, 'H')) {
    const H = num(i, 'H', 'the height to reach');
    if (H < low - 1e-9 || H > low + D + 1e-9) fail(`The wheel only goes from ${np(low)} to ${np(low + D)}.`, 'H');
    const first = Math.acos(Math.max(-1, Math.min(1, (mid - H) / r))) / b;
    const [p, q] = [first, T - first];
    add(`When is it ${np(H)} high?`, `cos(${eqOf({ kind: 'cos', a: 1, b, c: 0, d: 0 }, 't').slice(4, -1)}) = {${n(mid)} - ${n(H)}/${m1(r)}}`, 'Get the cosine by itself.');
    add('Take the inverse cosine', q - p < 1e-9 ? `t ${eqx(p)}` : `t ${eqx(p)}  "and"  ${eqx(q).slice(2)}`, 'Once on the way up, once on the way down.', 'when');
    if (!has(i, 't')) { answer = q - p < 1e-9 ? `t ${eqx(p)}` : `t ${eqx(p)}  "and"  t ${eqx(q)}`; t1 = p; }
    details.push({ label: `Time above ${np(H)} each turn`, value: m1(q - p) });
    quantities.push({ key: 't1', label: 'First time', symbol: 't', value: p });
    asks.push(askNum({ id: 'when', teach: `Put ${np(H)} in for the height and work backwards to t. You pass it twice each turn: going up and coming down.`, prompt: `When are you first at ${np(H)}?`, answer: p, places: 1, why: 'Inverse cosine, then divide by b.', after: `t ${eqx(p)}` }));
  }
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer === rule ? 'lg' : 'xl', steps, label: `Ferris wheel ${np(D)} wide, ${np(T)} per turn`,
    details: [...(answer === rule ? [] : [{ label: 'Equation', value: rule }]), { label: 'Highest', value: m1(low + D) }, ...details], figure: <Wheel key={JSON.stringify(i)} r={r} mid={mid} T={T} t1={t1} />, graph: { text: curveText({ kind: 'cos', a: -r, b, c: 0, d: mid }), points: [[0, mid - r], [T / 2, mid + r]] }, quantities, asks,
    guide: { goal: 'Write your height as a wave.', idea: 'Riding a wheel round, your height goes up and down like a **cosine**. You start at the bottom, so it’s upside down.', plan: ['Amplitude = radius.', 'Middle = height of the center.', 'b = 2π ÷ time for one turn.', 'Start at the bottom: use −cos.'], watch: ['The width is **twice** the amplitude.', 'Use radians.'], check: 'At t = 0 you should be at the bottom, and at half a turn, at the top.' },
  };
}

const B = (key: string, label: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, optional, placeholder });
const S = String;
const kit: KitDef = {
  modes: [
    { id: 'read', label: 'Read it', title: 'Amplitude, period, shift and middle', solve: reading, fields: [{ kind: 'expr', key: 'eq', label: 'y =', wants: 'function', placeholder: '3 sin(2x − π) + 1', reads: (v) => { try { const e = read(v, 'eq'); return polyOf(e) ? null : show(e); } catch { return null; } } }], examples: [{ eq: '3 sin(2x − π) + 1' }, { eq: '−2 cos(x/3)' }, { eq: '4 sin(π/6 (x − 2)) + 10' }], make: (r) => ({ eq: `${pick(r, ['', '−'])}${int(r, 2, 6)} ${pick(r, ['sin', 'cos'])}(${pick(r, ['2x', '3x', '4x', '2x − π', '3x + π', 'x/2'])}) ${pick(r, ['+', '−'])} ${int(r, 1, 6)}` }) },
    { id: 'build', label: 'Build one', title: 'From its high, low and period', solve: build, fields: [START, B('hi', 'Highest'), B('lo', 'Lowest'), B('T', 'Time for one cycle'), B('t0', 'That happens at x =', true, '0'), B('x', 'Find y at x =', true)], examples: [{ hi: '9', lo: '1', T: '12' }, { hi: '82', lo: '58', T: '24', t0: '15', x: '9' }, { c_at: 'low', hi: '15', lo: '9', T: '365', t0: '355', x: '100' }], make: (r) => { const lo = int(r, -4, 10); return { hi: S(lo + 2 * int(r, 2, 9)), lo: S(lo), T: S(pick(r, [4, 6, 8, 10, 12, 24])), t0: S(int(r, 0, 5)) }; } },
    { id: 'wheel', label: 'Ferris wheel', title: 'Your height as you go around', solve: wheel, fields: [B('D', 'Width of the wheel'), B('low', 'Lowest point', true, '0'), B('T', 'Time for one turn'), B('t', 'Height at time', true), B('H', 'When at height', true)], examples: [{ D: '40', low: '2', T: '8', t: '3' }, { D: '100', low: '5', T: '20', H: '80' }, { D: '30', T: '6' }], make: (r) => ({ D: S(10 * int(r, 2, 14)), low: S(int(r, 1, 6)), T: S(pick(r, [4, 6, 8, 10, 12, 20])), t: S(int(r, 1, 9)) }) },
  ],
  khan: [khan('unit', 'Trigonometry', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:trig')],
};
export default kit;
