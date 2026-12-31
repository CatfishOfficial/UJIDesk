import { useEffect, useRef, useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { graphText, put as putIn, sub, x as X } from '../math/expr';
import { plain } from '../math/geo';
import { at, both, D, eqv, eqx, fnBox, num1, point, put, read, show, simplify, uses, valueAt, zeros, type Node, rule } from './calc';
import { area, integrate } from './integrate';

/** Motion along a line with calculus: position, velocity and acceleration from each other. */

const T = 't';
/** The stretch from 0 (or a) to b, in pieces where it doesn't turn round. */
const cutsOf = (v: (t: number) => number, a: number, b: number) => [a, ...zeros(v, a, b).filter((t) => t > a + 1e-9 && t < b - 1e-9), b];

/** A dot on a line, and the graph of where it is. Press play, or slide the time. */
function Mover({ s, v, a, b, t0 }: { s: (t: number) => number; v: (t: number) => number; a: number; b: number; t0: number }) {
  // sin(t)/t has no value at t = 0: start at the first time it does.
  const [t, setT] = useState(() => (Number.isFinite(s(t0)) ? t0 : (Array.from({ length: 101 }, (_, k) => a + ((b - a) * k) / 100).find((q) => Number.isFinite(s(q)) && Number.isFinite(v(q))) ?? t0)));
  const [on, setOn] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    last.current = performance.now();
    const pace = (b - a) / 5000;
    const tick = (now: number) => {
      const dt = Math.min(60, now - last.current);
      last.current = now;
      setT((q) => { const next = q + dt * pace; if (next >= b) { setOn(false); return b; } return next; });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, a, b]);
  const all = Array.from({ length: 121 }, (_, k) => s(a + ((b - a) * k) / 120)).filter(Number.isFinite);
  const [lo, hi] = [Math.min(0, ...all), Math.max(0, ...all)];
  const span = hi - lo || 1;
  const PX = (q: number) => 24 + ((q - lo) / span) * 272;
  const [p, w] = [s(t), v(t)];
  const here = Number.isFinite(p);
  const len = Math.sign(w) * Math.min(60, Math.abs(w / (Math.max(...Array.from({ length: 41 }, (_, k) => Math.abs(v(a + ((b - a) * k) / 40))).filter(Number.isFinite), 1e-9))) * 60);
  const step = Number(((b - a) / 100).toPrecision(1));
  return (
    <div className="kit-live">
      <svg className="fig sci" viewBox="0 0 320 54" role="img" aria-label={`At t = ${np(Number(t.toFixed(2)))} ${here ? `it’s at ${np(Number(p.toPrecision(3)))}` : 'it has no position'}`}>
        <path className="sci-line" d="M14,34 H306" />
        <path className="sci-line" d={`M${PX(0)},29 V39`} /><text className="fig-tick-label" x={PX(0)} y={50} textAnchor="middle">0</text>
        {here && Math.abs(len) > 3 && <path className="kit-mover-v" d={`M${PX(p)},18 h${len} m${-Math.sign(len) * 5},-4 l${Math.sign(len) * 5},4 l${-Math.sign(len) * 5},4`} />}
        {here && <circle className="kit-dot" data-tone="coral" cx={PX(p)} cy={34} r={7} />}
      </svg>
      <Plot label="Where it is over time" x={[a - (b - a) * 0.06, b * 1.04]} h={150} curves={[{ f: s, from: a, to: b }]} points={here ? [{ x: t, y: p, tone: 'coral' }] : []} xName="t" yName="position" />
      <div className="kit-mover-row">
        <button type="button" className="btn btn-sm" onClick={() => { if (!on && t >= b - 1e-9) setT(a); setOn(!on); }}>{on ? 'Pause' : 'Play'}</button>
        <Wave label="Time" value={t} min={a} max={b} step={step} onChange={(q) => { setOn(false); setT(q); }} format={(q) => `t = ${np(Number(q.toFixed(2)))}`} tone="coral" />
      </div>
      <p className="kit-note">{!here ? `There’s no position at t = ${np(Number(t.toFixed(2)))}: the function has no value there.` : !Number.isFinite(w) ? `Position ${np(Number(p.toPrecision(4)))}. There’s no single velocity here.` : `Position ${np(Number(p.toPrecision(4)))}, velocity ${np(Number(w.toPrecision(4)))}: ${Math.abs(w) < 1e-6 ? 'stopped' : w > 0 ? 'moving right' : 'moving left'}.`}</p>
    </div>
  );
}
const speedWord = (v: number, a: number) => (Math.abs(v) < 1e-9 ? 'It’s stopped for an instant.' : Math.abs(a) < 1e-9 ? 'Its speed is steady right then.' : v * a > 0 ? 'Velocity and acceleration point the same way, so it’s speeding up.' : 'Velocity and acceleration point opposite ways, so it’s slowing down.');
const evenly = (q: Node) => put(q, X, T);

/** Where it turns, and how far it went in all, from a to b. */
function trip(S: (t: number) => number, v: (t: number) => number, a: number, b: number) {
  const cuts = cutsOf(v, a, b);
  const legs = cuts.slice(1).map((c, k) => ({ a: cuts[k], b: c, d: S(c) - S(cuts[k]) }));
  return { cuts, legs, total: legs.reduce((s, l) => s + Math.abs(l.d), 0) };
}

function fromPos(i: Inputs): KitOk {
  const s = read(text(i, 's', 'Type the position first, like t³ − 6t² + 9t.'), 's', T);
  if (!uses(s, T)) fail('There’s no t in it, so it never moves.', 's');
  const [v, a] = [D(s, T), D(D(s, T), T)];
  const at1 = has(i, 't') ? point(i, 't', 'the time') : null;
  const end = has(i, 'T') ? num(i, 'T', 'the end time', { above: 0 }) : null;
  const [S, V] = [(q: number) => at(s, q, T), (q: number) => at(v, q, T)];
  const { steps, add } = stepList();
  add('Velocity is the derivative of position', `v(t) = s'(t) = ${show(v)}`, 'How fast the position is changing.', 'v');
  add('Acceleration is the derivative of velocity', `a(t) = v'(t) = ${show(a)}`, 'How fast the velocity is changing.', 'a');
  const asks: KitOk['asks'] = [];
  const pieces = (d: Node, wrong: Node[]) => [...new Set([plain(show(d)), ...wrong.map((w) => plain(show(simplify(w))))])].slice(0, 4);
  asks.push(askPick({ id: 'v', teach: 'Velocity is **how fast position changes**. That’s exactly what a derivative is.', prompt: 'What’s v(t)?', context: `s(t) = ${show(s)}`, options: pieces(v, [a, s, sub({ t: 'num', v: 0, raw: '0' }, v)]), why: 'Take the derivative of s.', after: `v(t) = ${show(v)}` }), askPick({ id: 'a', teach: 'Acceleration is how fast the **velocity** changes, so do it again.', prompt: 'And a(t)?', context: `v(t) = ${show(v)}`, options: pieces(a, [v, sub({ t: 'num', v: 0, raw: '0' }, a), s]), why: 'Take the derivative of v.', after: `a(t) = ${show(a)}` }));
  let answer: Markup = `v(t) = ${show(v)},  a(t) = ${show(a)}`;
  let caption: string | undefined;
  const details: KitOk['details'] = [];
  const t1 = at1 ? at(at1, 0) : null;
  const H = end ?? Math.max(4, (t1 ?? 0) * 1.4);
  const rest = zeros(V, 0, H).filter((q) => q >= 0);
  const always = rest.length > 40;
  if (at1 && t1 !== null) {
    if (t1 < 0) fail('Time starts at 0 here.', 't');
    const q = put(at1, X, T);
    const [sv, vv, av] = [s, v, a].map((f) => valueAt(evenly(f), q));
    if (![sv, vv, av].every((z) => Number.isFinite(z.v))) fail('It isn’t defined at that time.', 't');
    add(`At t = ${plain(show(at1))}`, `s ${eqv(sv)},   v ${eqv(vv)},   a ${eqv(av)}`, speedWord(vv.v, av.v), 'now');
    answer = `v(${show(at1)}) ${vv.exact ? '=' : '≈'} ${vv.m},  a(${show(at1)}) ${av.exact ? '=' : '≈'} ${av.m}`;
    caption = speedWord(vv.v, av.v);
    details.push({ label: 'Position then', value: both(sv) }, { label: 'v(t)', value: show(v) }, { label: 'a(t)', value: show(a) });
    asks.push(askNum({ id: 'now', teach: 'Put the time into v, not into s.', prompt: `What’s the velocity at t = ${plain(show(at1))}?`, answer: vv.v, slip: Math.abs(sv.v - vv.v) > 0.01 ? [[sv.v, 'That’s the position. Use v(t).']] : [], why: 'v at that time.', after: `v(${show(at1)}) ${eqv(vv)}` }));
    if (Math.abs(vv.v) > 1e-9 && Math.abs(av.v) > 1e-9) asks.push(askPick({ id: 'up', teach: 'Same signs: the push is **along** with the motion. Opposite signs: the push is **against** it.', prompt: `v is ${vv.v > 0 ? 'positive' : 'negative'} and a is ${av.v > 0 ? 'positive' : 'negative'}. So it’s…`, options: vv.v * av.v > 0 ? ['speeding up', 'slowing down'] : ['slowing down', 'speeding up'], why: 'Compare the signs.', after: `v ${vv.v > 0 ? '>' : '<'} 0,  a ${av.v > 0 ? '>' : '<'} 0` }));
  }
  if (rest.length && !always) {
    add('When does it stop?', `${show(v)} = 0  →  ${rest.slice(0, 5).map((q) => `t ${eqx(q)}`).join(',  ')}${rest.length > 5 ? ', …' : ''}`, `Set the velocity to 0.${end ? '' : ` (Looking from 0 to ${np(Number(H.toPrecision(3)))}.)`}`, 'rest');
    details.push({ label: 'Stopped at', value: `t = ${rest.slice(0, 5).map((q) => num1(q).m).join(', ')}` });
    asks.push(askNum({ id: 'rest', teach: 'To turn around, it has to stop first. Stopped means **velocity 0**.', prompt: rest.length > 1 ? 'What’s the first time it’s stopped?' : 'When is it stopped?', context: `${show(v)} = 0`, answer: rest[0], why: 'Solve v(t) = 0.', after: `${rest.slice(0, 5).map((q) => `t ${eqx(q)}`).join(',  ')}` }));
  } else if (!always) details.push({ label: 'Stopped', value: '"never, in this stretch"' });
  if (end !== null) {
    const tr = trip(S, V, 0, end);
    const [d, dist] = [S(end) - S(0), num1(tr.total)];
    if (!Number.isFinite(tr.total)) fail('The position isn’t defined that whole time.', 'T');
    add('Add up each leg', `${tr.legs.map((l) => `|${num1(S(l.b)).m} - ${num1(S(l.a)).m.startsWith('-') ? `(${num1(S(l.a)).m})` : num1(S(l.a)).m}|`).join(' + ')} ${dist.exact ? '=' : '≈'} ${dist.m}`, tr.legs.length > 1 ? 'It turns around, so do each direction on its own and make them all positive.' : 'It never turns around, so one subtraction does it.', 'dist');
    if (!at1) { answer = `"distance" ${dist.exact ? '=' : '≈'} ${dist.m}`; details.push({ label: 'v(t)', value: show(v) }, { label: 'a(t)', value: show(a) }); }
    else details.push({ label: `Distance by t = ${np(end)}`, value: dist.m });
    details.push({ label: 'Displacement', value: num1(d).m });
    caption ??= tr.legs.length > 1 ? `It turns around ${tr.legs.length === 2 ? 'once' : `${tr.legs.length - 1} times`}, so the distance is more than the displacement.` : 'It keeps going the same way.';
    asks.push(askNum({ id: 'dist', teach: '**Distance** counts every step, there and back. So find each leg on its own, and add their sizes.', prompt: `How far does it travel from t = 0 to ${np(end)}?`, answer: tr.total, slip: Math.abs(Math.abs(d) - tr.total) > 1e-6 ? [[d, 'That’s the displacement. It turned around, so add up each leg.']] : [], why: 'Split it where the velocity is 0.', after: `"distance" ${dist.exact ? '=' : '≈'} ${dist.m}` }));
  }
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Motion of s(t) = ${plain(show(s))}`, caption, details,
    figure: <Mover key={show(s) + H} s={S} v={V} a={0} b={H} t0={t1 ?? 0} />, graph: { text: `y = ${graphText(evenly(s))}`, more: [`y = ${graphText(evenly(v))}`, `y = ${graphText(evenly(a))}`] }, things: [rule('s', 'Position', evenly(s)), rule('v', 'Velocity', evenly(v)), rule('a', 'Acceleration', evenly(a))], asks, guide: GUIDE,
  };
}
const GUIDE: KitOk['guide'] = { goal: 'Describe how something moves along a line.', idea: 'Position, velocity and acceleration are a chain. Go **down** it by differentiating, and **up** it by integrating.', plan: ['v = s′ and a = v′.', 'v = 0 is where it can turn around.', 'Same signs for v and a: speeding up.'], watch: ['Distance and displacement are different once it turns around.', 'A negative velocity means moving left, not slowing down.'], check: 'Press play and watch: is it going the way you said?' };

function fromVel(i: Inputs): KitOk {
  const v = read(text(i, 'v', 'Type the velocity first, like 3t² − 12t + 9.'), 'v', T);
  const a = num(i, 'a', 'the start time', { min: 0 });
  const b = num(i, 'b', 'the end time');
  if (b <= a) fail('It should end after it starts.', 'b');
  const s0 = has(i, 's0') ? num(i, 's0', 'the starting position') : null;
  const V = (q: number) => at(v, q, T);
  if (!Number.isFinite(area(V, a, b, 60))) fail('The velocity isn’t defined that whole time.', 'v');
  const r = integrate(evenly(v));
  const F0 = r && Number.isFinite(at(r.F, a)) && Number.isFinite(at(r.F, b)) ? r.F : null;
  const S = (q: number) => (s0 ?? 0) + (F0 ? at(F0, q) - at(F0, a) : area(V, a, q, 80));
  const tr = trip(S, V, a, b);
  const [d, dist] = [num1(S(b) - S(a)), num1(tr.total)];
  const inT = (f: Node) => show(putIn(f, { t: 'var', name: T }));
  const { steps, add } = stepList();
  const bounds = `_{${n(a)}}^{${n(b)}}`;
  if (F0) add('Go back up the chain', `∫ v(t) dt = ${inT(F0)} + C`, 'Position is the antiderivative of velocity.', 'F');
  add('Displacement', `∫${bounds} v(t) dt ${d.exact ? '=' : '≈'} ${d.m}`, 'How far it ends from where it began.', 'd');
  const eq = (q: number) => num1(q).m;
  if (tr.legs.length > 1) add('Where does it turn around?', `v(t) = 0  →  ${tr.cuts.slice(1, -1).map((q) => `t ${eqx(q)}`).join(',  ')}`, undefined, 'turn');
  add('Distance adds up every leg', `∫${bounds} |v(t)| dt = ${tr.legs.map((l) => (l.d < 0 ? `|${eq(l.d)}|` : eq(l.d))).join(' + ')} ${dist.exact ? '=' : '≈'} ${dist.m}`, tr.legs.length > 1 ? 'Going back counts too, so make each leg positive.' : 'It never turns around, so it’s the same size.', 'dist');
  const endAt = s0 !== null ? num1(S(b)) : null;
  if (endAt) add('Where it ends up', `s(${n(b)}) = ${n(s0!)} + ${d.m.startsWith('-') ? `(${d.m})` : d.m} ${endAt.exact ? '=' : '≈'} ${endAt.m}`, 'Start, plus the displacement.', 'end');
  const answer = `"displacement" ${d.exact ? '=' : '≈'} ${d.m},  "distance" ${dist.exact ? '=' : '≈'} ${dist.m}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Trip with v(t) = ${plain(show(v))}`, caption: tr.legs.length > 1 ? `It turns around at t = ${tr.cuts.slice(1, -1).map((q) => plain(eq(q))).join(', ')}.` : 'It keeps going the same way the whole time.',
    details: [...(endAt ? [{ label: 'Ends up at', value: endAt.m }] : []), { label: 'Average velocity', value: n((S(b) - S(a)) / (b - a)) }, { label: 'a(t)', value: show(D(v, T)) }],
    figure: <Mover key={show(v) + a + b} s={S} v={V} a={a} b={b} t0={a} />, graph: { text: `y = ${graphText(evenly(v))}` }, things: [rule('v', 'Velocity', evenly(v)), rule('a', 'Acceleration', evenly(D(v, T)))],
    asks: [
      askPick({ id: 'd', teach: 'To go from velocity back to position, **integrate**. The area under the velocity graph is how far it moved.', prompt: 'How do you get the displacement?', options: ['integrate v', 'differentiate v', 'put the end time into v'], why: 'Area under velocity is change in position.', after: `∫${bounds} v(t) dt` }),
      askNum({ id: 'net', teach: 'Work it out: the antiderivative at the end, minus at the start.', prompt: 'What’s the displacement?', answer: d.v, why: 'F(end) − F(start).', after: `${d.exact ? '=' : '≈'} ${d.m}` }),
      ...(tr.legs.length > 1 ? [askNum({ id: 'turn', teach: 'It can only turn around where v is 0.', prompt: 'What’s the first time it turns around?', context: `${show(v)} = 0`, answer: tr.cuts[1], why: 'Solve v(t) = 0.', after: `t ${eqx(tr.cuts[1])}` })] : []),
      askNum({ id: 'dist', teach: 'For **distance**, every leg counts as positive.', prompt: 'So how far did it travel in all?', answer: tr.total, slip: tr.legs.length > 1 ? [[d.v, 'That’s the displacement. Going back still counts as distance.']] : [], why: 'Add up the sizes of the legs.', after: `"distance" ${dist.exact ? '=' : '≈'} ${dist.m}` }),
      ...(endAt ? [askNum({ id: 'end', teach: 'It started somewhere, then moved by the displacement.', prompt: 'Where does it end up?', answer: endAt.v, why: 'Start + displacement.', after: `s(${n(b)}) ${endAt.exact ? '=' : '≈'} ${endAt.m}` })] : []),
    ],
    guide: GUIDE,
  };
}

const kit: KitDef = {
  modes: [
    { id: 'pos', label: 'From position', title: 'You know s(t)', solve: fromPos, fields: [fnBox('s', 'Position s(t)', 't^3 - 6t^2 + 9t', T), { kind: 'num', key: 't', label: 'At time t', optional: true }, { kind: 'num', key: 'T', label: 'Distance from 0 to', optional: true }], examples: [{ s: 't^3 - 6t^2 + 9t', t: '2', T: '5' }, { s: '5t^2 - 20t + 3' }, { s: 'sin(t)', T: '4' }], make: (r) => { const [p, q] = [int(r, 1, 3), int(r, 4, 6)]; return { s: `2t^3 - ${3 * (p + q)}t^2 + ${6 * p * q}t`, t: String(int(r, 1, 6)), T: String(q + int(r, 1, 2)) }; } },
    { id: 'vel', label: 'From velocity', title: 'You know v(t)', solve: fromVel, fields: [fnBox('v', 'Velocity v(t)', '3t^2 - 12t + 9', T), { kind: 'num', key: 'a', label: 'From t =' }, { kind: 'num', key: 'b', label: 'To t =' }, { kind: 'num', key: 's0', label: 'Starting position', optional: true }], examples: [{ v: '3t^2 - 12t + 9', a: '0', b: '4', s0: '2' }, { v: '2t - 6', a: '0', b: '5' }, { v: 'cos(t)', a: '0', b: '3' }], make: (r) => ({ v: pick(r, [`${2 * int(r, 1, 3)}t - ${2 * int(r, 2, 6)}`, `t^2 - ${int(r, 2, 5)}t`, `${3 * int(r, 1, 2)}t^2 - ${6 * int(r, 1, 3)}t`]), a: '0', b: String(int(r, 3, 7)), s0: String(int(r, 0, 9)) }) },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
export default kit;
