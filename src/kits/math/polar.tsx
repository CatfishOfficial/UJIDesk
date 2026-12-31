import { useTidyLabels } from '../../components/tools/tidyLabels';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { fnBox, num1, str, zeros } from '../calculus/calc';
import { at, exact, graphText, polyOf, put, read, show, simplify, uses, type Node } from './expr';
import { plain } from './geo';

/** Polar points and curves, and curves drawn by a moving point (parametric). */

type Choice = Extract<KitField, { kind: 'choice' }>;
const TAU = 2 * Math.PI;
const m1 = (v: number) => num1(v).m;
const eq = (v: number) => (num1(v).exact ? '=' : '≈');

/** Rings and spokes, with whatever goes on top. */
function Grid({ r, children, label, w = 260 }: { r: number; children: (P: (x: number, y: number) => [number, number]) => React.ReactNode; label: string; w?: number }) {
  const tidy = useTidyLabels();
  const c = w / 2;
  const k = (c - 20) / r;
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => r / s <= 5) ?? r / 4;
  const rings = Array.from({ length: Math.floor(r / step + 1e-9) }, (_, j) => (j + 1) * step);
  const P = (x: number, y: number): [number, number] => [c + x * k, c - y * k];
  return (
    <svg ref={tidy} className="fig polar" viewBox={`0 0 ${w} ${w}`} role="img" aria-label={label}>
      {rings.map((q) => <circle key={q} cx={c} cy={c} r={q * k} className="fig-grid" fill="none" />)}
      {Array.from({ length: 12 }, (_, j) => { const a = (j * Math.PI) / 6; return <line key={j} x1={c} y1={c} x2={c + Math.cos(a) * r * k} y2={c - Math.sin(a) * r * k} className={j % 3 === 0 ? 'fig-axis' : 'fig-grid'} />; })}
      {rings.filter((_, j) => rings.length < 5 || j % 2 === 1).map((q) => <text key={q} x={c + q * k} y={c + 11} textAnchor="middle" className="fig-tick-label">{np(q)}</text>)}
      {[['0', 0], ['π/2', 90], ['π', 180], ['3π/2', 270]].map(([t, d]) => { const a = (Number(d) * Math.PI) / 180; return <text key={t} x={c + Math.cos(a) * (r * k + 11)} y={c - Math.sin(a) * (r * k + 11) + 4} textAnchor="middle" className="fig-tick-label">{t}</text>; })}
      {children(P)}
    </svg>
  );
}

// ─── Points ────────────────────────────────────────────────────────────

const WAY: Choice = { kind: 'choice', key: 'c_way', label: 'You have', options: [{ id: 'xy', label: '(x, y)' }, { id: 'rt', label: '(r, θ)' }] };
/** 150, 150°, 5π/6, 2 rad → radians. Plain numbers are degrees. */
function readTheta(raw: string, key: string): { v: number; deg: boolean } {
  const s = raw.replace(/[−–]/g, '-').replace(/\s*(?:radians?|rad)\s*$/i, ' rad').trim();
  const inRad = /π|pi| rad$/i.test(s);
  const e = read(s.replace(/ rad$/, '').replace(/°|degrees?/gi, ''), key);
  if (uses(e)) fail('The angle should be a number, like 60 or 2π/3.', key);
  const v = at(e, 0);
  if (!Number.isFinite(v)) fail('That isn’t an angle UJI can read. Try 60 or 2π/3.', key);
  return inRad ? { v, deg: false } : { v: (v * Math.PI) / 180, deg: true };
}
const angM = (v: number, deg: boolean): Markup => (deg ? `${n(Number(((v * 180) / Math.PI).toPrecision(10)))}°` : m1(v));

function points(i: Inputs): KitOk {
  const toPolar = choiceOf(WAY, i) === 'xy';
  const { steps, add } = stepList();
  let [x, y, r, t] = [0, 0, 0, 0];
  let answer: Markup;
  let asks: KitOk['asks'];
  let deg = false;
  if (toPolar) {
    [x, y] = [num(i, 'x', 'x'), num(i, 'y', 'y')];
    if (x === 0 && y === 0) fail('That’s the middle: r is 0, and any angle works.', 'x');
    r = Math.hypot(x, y);
    t = Math.atan2(y, x);
    if (t < 0) t += TAU;
    const q = x > 0 ? (y >= 0 ? 1 : 4) : x < 0 ? (y >= 0 ? 2 : 3) : 0;
    const ref = x === 0 ? Math.PI / 2 : Math.atan(Math.abs(y / x));
    deg = !num1(t).exact;
    add('Distance from the middle', `r = √{${[x, y].map((v) => (/^\d+$/.test(m1(v)) ? `${m1(v)}^2` : `(${m1(v)})^2`)).join(' + ')}} ${eq(r)} ${m1(r)}`, 'Pythagoras: across and up are the two legs.', 'r');
    add('Angle, ignoring signs', x === 0 ? '"straight up or down:" 90°' : `tan^{-1}({${n(Math.abs(y))}/${n(Math.abs(x))}}) ${eq(ref)} ${m1(ref)}${num1(ref).exact ? ` = ${angM(ref, true)}` : ` "rad" ≈ ${angM(ref, true)}`}`, undefined, 'ref');
    add('Fix it for the quadrant', q ? `"quadrant ${['', 'I', 'II', 'III', 'IV'][q]}:" θ ${eq(t)} ${q === 1 ? '' : q === 2 ? 'π - ' : q === 3 ? 'π + ' : '2π - '}${q === 1 ? m1(t) : `${m1(ref)} ${eq(t)} ${m1(t)}`}` : `θ = ${m1(t)}`, 'The inverse tangent can’t tell opposite corners apart, so look at where the point is.', 't');
    answer = `(${m1(r)}, ${angM(t, deg)})`;
    asks = [
      askNum({ id: 'r', teach: 'Polar says how **far** and in which **direction**. How far is Pythagoras.', prompt: 'What’s r?', answer: r, slip: [[r * r, 'That’s r squared. Take the root.']], why: `The root of ${np(x)}² + ${np(y)}².`, after: `r ${eq(r)} ${m1(r)}` }),
      ...(q ? [askPick({ id: 'ref', teach: 'The direction depends on which corner the point is in, so check that before trusting tan⁻¹.', prompt: `Which quadrant is (${np(x)}, ${np(y)}) in?`, options: ['I', 'II', 'III', 'IV'].sort((a, b) => (a === ['', 'I', 'II', 'III', 'IV'][q] ? -1 : b === ['', 'I', 'II', 'III', 'IV'][q] ? 1 : 0)), why: 'Look at the signs of x and y.', after: `"quadrant ${['', 'I', 'II', 'III', 'IV'][q]}"` })] : []),
      askNum({ id: 't', teach: 'Find the angle from tan⁻¹ of up over across, then move it into the right quadrant.', prompt: 'What’s θ, in degrees?', answer: (t * 180) / Math.PI, places: 1, why: q === 1 ? 'Straight from tan⁻¹.' : 'Adjust for the quadrant.', after: answer }),
    ];
  } else {
    r = num(i, 'r', 'r');
    const th = readTheta(text(i, 't', 'Type the angle, like 60 or 2π/3.'), 't');
    [t, deg] = [th.v, th.deg];
    [x, y] = [r * Math.cos(t), r * Math.sin(t)].map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
    const rM = r < 0 ? `(${n(r)})` : n(r);
    add('Across', `x = r cos θ = ${rM} · cos(${angM(t, deg)}) ${eq(x)} ${m1(x)}`, undefined, 'x');
    add('Up', `y = r sin θ = ${rM} · sin(${angM(t, deg)}) ${eq(y)} ${m1(y)}`, undefined, 'y');
    if (r < 0) add('About that negative r', '"walk backwards"', 'Face the angle, then go the other way. It’s the same as adding half a turn.');
    answer = `(${m1(x)}, ${m1(y)})`;
    asks = [
      askNum({ id: 'x', teach: 'Drop a line from the point: r is the slanted side of a right triangle, so across is **r cos θ**.', prompt: 'What’s x?', answer: x, slip: [[y, 'That’s y. Across goes with cos.']], why: r === 1 ? 'r is 1, so it’s just the cosine.' : `${np(r)} times the cosine.`, after: `x ${eq(x)} ${m1(x)}` }),
      askNum({ id: 'y', teach: 'Up is **r sin θ**.', prompt: 'What’s y?', answer: y, slip: [[x, 'That’s x. Up goes with sin.']], why: r === 1 ? 'r is 1, so it’s just the sine.' : `${np(r)} times the sine.`, after: answer }),
    ];
  }
  const R0 = Math.hypot(x, y) * 1.15 || 1;
  const ang = Math.atan2(y, x);
  const turned = (k: number) => angM(t + k, deg);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: toPolar ? `(${np(x)}, ${np(y)}) in polar` : `(${np(r)}, ${plain(angM(t, deg))}) in x and y`,
    details: [...(toPolar ? [{ label: deg ? 'In radians' : 'In degrees', value: `θ ${eq(t)} ${deg ? n(t) : angM(t, true)}` }] : num1(x).exact && num1(y).exact && !(Number.isInteger(x) && Number.isInteger(y)) ? [{ label: 'As decimals', value: `(${n(x)}, ${n(y)})` }] : []), { label: 'Same point', value: `(${m1(r)}, ${turned(TAU)}),  (${m1(-r)}, ${turned(Math.PI)})` }],
    figure: <Grid r={R0} label="The point on a polar grid">{(P) => { const [px, py] = P(x, y); const [ox, oy] = P(0, 0); const a = ang < 0 ? ang + TAU : ang; const Q = 26; return <g>
      <path d={`M${ox + Q},${oy} A${Q},${Q} 0 ${a > Math.PI ? 1 : 0} 0 ${ox + Q * Math.cos(a)},${oy - Q * Math.sin(a)}`} className="fig-arc" />
      <path d={`M${ox},${oy} L${px},${oy} L${px},${py}`} className="fig-dash" fill="none" />
      <line x1={ox} y1={oy} x2={px} y2={py} className="cong-side" />
      <circle cx={px} cy={py} r={5} className="kit-dot" data-tone="coral" />
      <text x={(ox + px) / 2 - Math.sin(ang) * 13} y={(oy + py) / 2 - Math.cos(ang) * 13 + 4} textAnchor="middle" className="fig-label kit-point-label">{np(Number(Math.hypot(x, y).toPrecision(4)))}</text>
    </g>; }}</Grid>,
    things: [{ kind: 'shape', shape: 'segment', key: 'r', label: 'The point', at: [[0, 0], [x, y]], names: ['', 'P'] }],
    quantities: toPolar ? [{ key: 'r', label: 'r', symbol: 'r', value: r }, { key: 't', label: 'θ', symbol: 'θ', value: t }] : [{ key: 'x', label: 'x', symbol: 'x', value: x }, { key: 'y', label: 'y', symbol: 'y', value: y }],
    asks,
    guide: { goal: toPolar ? 'Write the point as a distance and a direction.' : 'Write the point as across and up.', idea: 'Same point, two ways to say it. **(x, y)** walks across then up. **(r, θ)** turns, then walks straight there.', plan: toPolar ? ['r = √(x² + y²).', 'tan θ = y ÷ x.', 'Put θ in the right quadrant.'] : ['x = r cos θ.', 'y = r sin θ.'], watch: toPolar ? ['tan⁻¹ only gives angles on the right-hand side.'] : ['Check whether the calculator is in degrees or radians.'], check: toPolar ? 'r cos θ should give back x.' : 'x² + y² should give back r².' },
  };
}

// ─── r = f(θ) ──────────────────────────────────────────────────────────

interface Shape { name: string; why: string; petals?: number }
/** Works out what a polar equation draws, from its values. */
function nameOf(e: Node): Shape | null {
  const f = (t: number) => at(e, t);
  if (!uses(e)) return { name: 'Circle', why: 'r is the same in every direction.' };
  const p = polyOf(e);
  if (p && p.length === 2) return { name: 'Spiral', why: 'r keeps growing as you turn.' };
  // a + b·trig(kθ)
  let hit: { k: number; trig: string; p: number } | null = null;
  let many = false;
  const walk = (m: Node): void => {
    if (m.t === 'fn' && uses(m)) { const [u, v] = [at(m.a, 0), at(m.a, 1)]; if (hit || !(m.name === 'sin' || m.name === 'cos') || Math.abs(at(m.a, 3) - 3 * v + 2 * u) > 1e-9) many = true; hit = { k: Math.abs(v - u), trig: m.name, p: u }; return; }
    if (m.t === 'neg') walk(m.a);
    if (m.t === 'bin') { if (uses(m) && (m.op === '^' || (m.op === '/' && uses(m.b)))) many = true; walk(m.a); walk(m.b); }
    if (m.t === 'var') many = true;
  };
  walk(e);
  const h = hit as { k: number; trig: string; p: number } | null;
  if (many || !h) return null;
  const vals = Array.from({ length: 7200 }, (_, j) => f((j * TAU * 2) / 7200));
  const [lo, hi] = [Math.min(...vals), Math.max(...vals)];
  const [a, b] = [(hi + lo) / 2, (hi - lo) / 2];
  const near = (u: number, v: number) => Math.abs(u - v) < 1e-4 * Math.max(1, Math.abs(v));
  if (near(a, 0)) {
    if (near(h.k, 1)) return { name: 'Circle', why: `It goes through the middle, ${np(Number(b.toPrecision(4)))} across, sitting on the ${h.trig === 'cos' ? 'x-axis' : 'y-axis'}.` };
    if (near(h.k, Math.round(h.k))) { const k = Math.round(h.k); const petals = k % 2 ? k : 2 * k; return { name: `Rose with ${petals} petals`, petals, why: k % 2 ? `The number with θ is odd, so there are ${k} petals.` : `The number with θ is even, so there are twice as many petals: ${petals}.` }; }
    return { name: 'Rose', why: 'Petals that overlap, because the number with θ isn’t whole.' };
  }
  if (!near(h.k, 1)) return null;
  const [A, B] = [Math.abs(a), b];
  if (near(A, B)) return { name: 'Cardioid', why: 'The two numbers match, so it just touches the middle: a heart shape.' };
  if (A < B) return { name: 'Limaçon with an inner loop', why: 'The plain number is smaller, so r goes negative for a bit and draws a loop inside.' };
  return A < 2 * B ? { name: 'Dimpled limaçon', why: 'The plain number is a bit bigger, so it never reaches the middle but has a dent.' } : { name: 'Convex limaçon', why: 'The plain number is at least twice the other, so there’s no dent.' };
}
function PolarCurve({ e, end }: { e: Node; end: number }) {
  const [t, setT] = useState(end);
  const f = (v: number) => at(e, v);
  const all = Array.from({ length: 721 }, (_, j) => f((j * end) / 720)).filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b);
  const R0 = Math.min(all[all.length - 1] ?? 1, (all[Math.floor(all.length * 0.9)] ?? 1) * 3) * 1.08 || 1;
  const path = (to: number, P: (x: number, y: number) => [number, number]) => {
    let d = '';
    let pen = false;
    for (let j = 0; j <= 720; j++) { const v = (j * to) / 720; const r = f(v); if (!Number.isFinite(r) || Math.abs(r) > R0 * 1.5) { pen = false; continue; } const [x, y] = P(r * Math.cos(v), r * Math.sin(v)); d += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`; pen = true; }
    return d;
  };
  const r = f(t);
  return (
    <Stack>
      <Grid r={R0} w={290} label="The curve on a polar grid">{(P) => { const [ox, oy] = P(0, 0); const [px, py] = P(r * Math.cos(t), r * Math.sin(t)); return <g>
        <path d={path(end, P)} className="kit-curve is-faint" />
        <path d={path(t, P)} className="kit-curve" data-tone="accent" />
        {Number.isFinite(r) && Math.abs(r) < R0 * 1.5 && <><line x1={ox} y1={oy} x2={px} y2={py} className="fig-dash" /><circle cx={px} cy={py} r={5} className="kit-dot" data-tone="coral" /></>}
      </g>; }}</Grid>
      <Wave label="Turn θ" value={(t * 180) / Math.PI} min={0} max={(end * 180) / Math.PI} step={3} onChange={(v) => setT((v * Math.PI) / 180)} format={(v) => `${np(Math.round(v))}°`} />
      <p className="kit-note">{Number.isFinite(r) ? `r = ${np(Number(r.toPrecision(3)))}${r < -1e-9 ? ': negative, so it draws on the opposite side' : ''}` : 'r doesn’t exist there'}</p>
    </Stack>
  );
}
function curve(i: Inputs): KitOk {
  const src = text(i, 'f', 'Type r in terms of θ, like 1 + cos θ.').replace(/^\s*r\s*=\s*/i, '').replace(/theta|θ/gi, 't').replace(/\b(sin|cos|tan)\s+(\d*)\s*t\b/gi, '$1($2t)');
  const e = read(src, 'f', 't');
  const E = put(e, { t: 'var', name: 'x' }, 't');
  const T = (m: Markup) => m.replace(/(?<![a-z])x(?![a-z])/g, 'θ');
  const f = (v: number) => at(E, v);
  const shape = nameOf(E);
  const spiral = shape?.name === 'Spiral';
  // Long enough to come back to where it started.
  const same = (P: number) => Array.from({ length: 40 }, (_, j) => 0.1 + j * 0.37).every((v) => { const [a, b] = [f(v), f(v + P)]; const s = Math.round(P / Math.PI) % 2 ? -1 : 1; return (!Number.isFinite(a) && !Number.isFinite(b)) || Math.abs(a - s * b) < 1e-9; });
  const end = spiral ? 2 * TAU : [Math.PI, TAU, 2 * TAU, 3 * TAU, 4 * TAU, 6 * TAU].find(same) ?? 2 * TAU;
  const { steps, add } = stepList();
  const marks = [0, 90, 180, 270].map((d) => ({ d, v: f((d * Math.PI) / 180) }));
  add('Try the easy angles', marks.map(({ d, v }) => `${d}°: ${Number.isFinite(v) ? m1(v) : '"none"'}`).join(',  '), 'How far out it is in each direction.', 'pts');
  const zs = uses(E) && !spiral ? zeros(f, -1e-7, end * (1 - 1e-7), 3600).map((v) => (Math.abs(v) < 1e-6 ? 0 : v)) : [];
  if (zs.length && zs.length < 13) add('Where it touches the middle', zs.map((v) => `θ ${eq(v)} ${m1(v)}`).join(',  '), 'That’s where r = 0.', 'z');
  const rs = Array.from({ length: 3601 }, (_, j) => f((j * end) / 3600)).filter(Number.isFinite);
  const big = Math.max(...rs.map(Math.abs));
  if (Number.isFinite(big) && big < 1e6 && !spiral) add('Farthest out', `|r| = ${m1(Number(big.toPrecision(9)))}`);
  add('What it draws', shape ? `"${shape.name}"` : '"its own shape"', shape?.why ?? 'It isn’t one of the shapes with a name.', 'name');
  // Swap to x and y when it's a circle or a line in disguise.
  let xy: Markup = '';
  if (!uses(E)) { const c = exact(E); if (c) xy = `x^2 + y^2 = ${fmtR(c.mul(c))}`; } else if (shape?.name === 'Circle') { const [a, b] = [f(0), f(Math.PI / 2)]; const [h, k] = [a / 2, b / 2].map((v) => (Math.abs(v) < 1e-12 ? 0 : v)); const part = (v: number, c: string) => (v === 0 ? `${c}^2` : `(${c} ${v > 0 ? '-' : '+'} ${m1(Math.abs(v))})^2`); xy = `${part(h, 'x')} + ${part(k, 'y')} = ${m1(h * h + k * k)}`; add('In x and y', xy, 'Multiply both sides by r: r² is x² + y², r cos θ is x, and r sin θ is y.'); }
  // ½∫r²
  const area = spiral || !Number.isFinite(big) || big > 1e4 ? null : (() => { const N = 7200; let s = 0; for (let j = 0; j < N; j++) { const v = f(((j + 0.5) * end) / N); s += (Number.isFinite(v) ? v * v : 0) * (end / N); } return s / 2; })();
  const loop = shape?.name.includes('inner loop');
  const answer: Markup = shape ? `"${shape.name}"` : `r = ${T(show(E))}`;
  const names = ['Circle', 'Cardioid', 'Rose', 'Spiral', 'Limaçon with an inner loop'].filter((s) => !shape?.name.startsWith(s.split(' ')[0]));
  return {
    ok: true, answer, answerPlain: shape?.name ?? plain(answer), answerSize: 'xl', steps, label: `r = ${str(E).replace(/(?<![a-z])x(?![a-z])/g, 'θ')}`, caption: shape?.why,
    details: [...(xy ? [{ label: 'In x and y', value: xy }] : []), ...(area && !loop ? [{ label: 'Area inside', value: m1(Number(area.toPrecision(10))) }] : []), { label: 'Drawn once by', value: spiral ? '"never repeats"' : `θ = 0 "to" ${m1(end)}` }],
    graph: Number.isFinite(big) ? { text: `r = ${graphText(E).replace(/(?<![a-z])x(?![a-z])/g, 'θ')}`, domain: { min: '0', max: String(Number(end.toPrecision(10))) }, around: [[-Math.min(big, 20), -Math.min(big, 20)], [Math.min(big, 20), Math.min(big, 20)]] } : undefined,
    figure: <PolarCurve key={i.f} e={E} end={end} />,
    asks: [
      askNum({ id: 'pts', teach: 'To sketch a polar curve, find **r** for a few easy angles, then join them up.', prompt: 'What’s r when θ = 0?', context: `r = ${T(show(E))}`, answer: Number.isFinite(marks[0].v) ? marks[0].v : 0, why: 'Put 0 in. cos 0 = 1 and sin 0 = 0.', after: marks.map(({ d, v }) => `${d}°: ${Number.isFinite(v) ? m1(v) : '"none"'}`).join(',  ') }),
      ...(shape ? [askPick({ id: 'name', teach: 'Learn the families. **a sin kθ** is a rose. **a ± b cos θ** is a heart shape. Just **a cos θ** is a circle.', prompt: 'What does it draw?', options: [shape.name, ...names.slice(0, 3)], why: shape.why, after: answer })] : []),
      ...(shape?.petals ? [askNum({ id: 'pet', teach: 'With an **odd** number next to θ, that’s how many petals. With an **even** one, double it.', prompt: 'How many petals?', answer: shape.petals, why: shape.why, after: `${shape.petals} "petals"` })] : []),
    ],
    guide: { goal: 'See what the equation draws.', idea: 'Picture a radar arm turning. At each angle θ, the equation says how far out along the arm to put the dot.', plan: ['Try 0°, 90°, 180° and 270°.', 'Find where r = 0.', 'Match it to a family.'], watch: ['Negative r goes out the back of the arm.', 'sin kθ with even k has 2k petals.'], check: 'Curves with cos match above and below. Curves with sin match left and right.' },
  };
}

// ─── Parametric ────────────────────────────────────────────────────────

function Trace({ X, Y, a, b }: { X: (t: number) => number; Y: (t: number) => number; a: number; b: number }) {
  // It starts where there's a point: x = ln t has none until t passes 0.
  const [t, setT] = useState(() => [0.3, 0.5, 0.6, 0.7, 0.8, 0.9, 0.98, 0.2, 0.1, 0.02].map((k) => a + (b - a) * k).find((q) => Number.isFinite(X(q)) && Number.isFinite(Y(q))) ?? a + (b - a) * 0.3);
  const pts = Array.from({ length: 401 }, (_, j): [number, number] => { const v = a + ((b - a) * j) / 400; return [X(v), Y(v)]; }).filter((p) => p.every(Number.isFinite));
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = Math.max(x1 - x0, y1 - y0, 1) * 0.12;
  const near = [X(t + (b - a) / 60), Y(t + (b - a) / 60)];
  const [px, py] = [X(t), Y(t)];
  const here = Number.isFinite(px) && Number.isFinite(py);
  const L = Math.hypot(near[0] - px, near[1] - py) || 1;
  const far = Math.max(x1 - x0, y1 - y0) * 0.16;
  return (
    <Stack>
      <Plot label="The path, with a dot moving along it" square h={230} x={[x0 - pad, x1 + pad]} y={[y0 - pad, y1 + pad]} paths={[{ pts }]} points={here ? [{ x: px, y: py, tone: 'coral', label: `(${np(Number(px.toPrecision(3)))}, ${np(Number(py.toPrecision(3)))})` }] : []} arrows={here && near.every(Number.isFinite) ? [{ from: [px, py], to: [px + ((near[0] - px) / L) * far, py + ((near[1] - py) / L) * far], tone: 'coral' }] : []} />
      <Wave label="Slide t" value={t} min={a} max={b} step={(b - a) / 200} onChange={setT} format={(v) => `t = ${np(Number(v.toFixed(2)))}`} tone="coral" />
      {!here && <p className="kit-note">There’s no point at this t.</p>}
    </Stack>
  );
}
function param(i: Inputs): KitOk {
  const rd = (key: string, what: string) => { const s = text(i, key, `Type ${what} in terms of t.`).replace(/^\s*[xy]\s*(?:\(\s*t\s*\))?\s*=\s*/i, '').replace(/θ|theta/gi, 't').replace(/\b(sin|cos|tan)\s+(\d*)\s*t\b/gi, '$1($2t)'); return put(read(s, key, 't'), { t: 'var', name: 'x' }, 't'); };
  const [X, Y] = [rd('x', 'x'), rd('y', 'y')];
  const T = (m: Markup) => m.replace(/(?<![a-z])x(?![a-z])/g, 't');
  const trig = (e: Node): { c: number; a: number; f: 'sin' | 'cos'; k: number } | null => {
    let f: 'sin' | 'cos' | null = null;
    let k = 0;
    let bad = false;
    const walk = (m: Node): void => { if (m.t === 'fn') { if (f || !(m.name === 'sin' || m.name === 'cos') || Math.abs(at(m.a, 0)) > 1e-12 || Math.abs(at(m.a, 2) - 2 * at(m.a, 1)) > 1e-12) bad = true; else { f = m.name; k = at(m.a, 1); } } else if (m.t === 'neg') walk(m.a); else if (m.t === 'bin') { if (m.op === '^' && uses(m)) bad = true; walk(m.a); walk(m.b); } else if (m.t === 'var') bad = true; };
    walk(e);
    if (!f || bad || !k) return null;
    const [mid, top] = f === 'sin' ? [at(e, 0), at(e, Math.PI / 2 / k)] : [at(e, Math.PI / 2 / k), at(e, 0)];
    return { c: mid, a: top - mid, f, k };
  };
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const [px, py] = [polyOf(X), polyOf(Y)];
  const [tx, ty] = [trig(X), trig(Y)];
  let answer: Markup = '';
  let caption = '';
  const swap = (p: NonNullable<typeof px>, into: Node, from: 'x' | 'y') => {
    // t = (x − b)/a goes into the other one.
    const to = from === 'x' ? 'y' : 'x';
    const v: Node = { t: 'var', name: 'x' };
    const inv = simplify({ t: 'bin', op: '/', a: { t: 'bin', op: '-', a: v, b: numNode(p[0].toNumber(), fmtR(p[0])) }, b: numNode(p[1].toNumber(), fmtR(p[1])) });
    const say = (m: Markup) => (from === 'x' ? m : m.replace(/(?<![a-z])x(?![a-z])/g, 'y'));
    add(`Get t from the ${from} equation`, `t = ${say(show(inv))}`, `${from} is a plain line in t, so it’s the easy one to turn around.`, 't');
    let out = put(into, inv);
    try { out = simplify(out, true); } catch { /* leave it as it is */ }
    const res = `${to} = ${say(show(out))}`;
    add(`Put it into the ${to} equation`, res, undefined, 'sub');
    asks.push(askPick({ id: 't', teach: 'To get rid of t, solve **one** equation for t and put it into the other. Pick the easier one.', prompt: 'Which equation is easier to solve for t?', context: `x = ${T(show(X))},  y = ${T(show(Y))}`, options: [`The ${from} equation`, `The ${to} equation`], why: 'It’s a plain line in t.', after: `t = ${say(show(inv))}` }));
    asks.push(askPick({ id: 'sub', teach: 'Now swap every t in the other equation for that.', prompt: 'What do you get?', options: [plain(res), plain(`${to} = ${say(show(into))}`), plain(`${to} = ${say(show(inv))}`)], why: 'Every t is gone.', after: res }));
    return res;
  };
  if (px && px.length === 2) answer = swap(px, Y, 'x');
  else if (py && py.length === 2) answer = swap(py, X, 'y');
  else if (tx && ty && tx.f !== ty.f && Math.abs(Math.abs(tx.k) - Math.abs(ty.k)) < 1e-12) {
    const part = (q: { c: number; a: number }, v: string) => { const s = Math.abs(q.c) < 1e-12 ? v : `${v} ${q.c > 0 ? '-' : '+'} ${m1(Math.abs(q.c))}`; return { one: Math.abs(Math.abs(q.a) - 1) < 1e-12 ? s : `{${s}/${m1(q.a)}}`, sq: Math.abs(Math.abs(q.a) - 1) < 1e-12 ? (s === v ? `${v}^2` : `(${s})^2`) : `{${s === v ? `${v}^2` : `(${s})^2`}/${m1(q.a * q.a)}}` }; };
    const [A, B] = [part(tx, 'x'), part(ty, 'y')];
    const round = Math.abs(Math.abs(tx.a) - Math.abs(ty.a)) < 1e-12;
    add('Get sin and cos on their own', `${tx.f}(${tx.k === 1 ? '' : m1(tx.k)}t) = ${A.one},  ${ty.f}(${ty.k === 1 ? '' : m1(ty.k)}t) = ${B.one}`, undefined, 't');
    answer = round ? `${part({ ...tx, a: 1 }, 'x').sq} + ${part({ ...ty, a: 1 }, 'y').sq} = ${m1(tx.a * tx.a)}` : `${A.sq} + ${B.sq} = 1`;
    add('Use sin² + cos² = 1', `${A.sq} + ${B.sq} = 1`, undefined, 'sub');
    if (round && Math.abs(Math.abs(tx.a) - 1) > 1e-12) add('Multiply through', answer);
    caption = round ? `A circle with radius ${np(Math.abs(tx.a))}, center (${np(tx.c)}, ${np(ty.c)}).` : `An ellipse, ${np(2 * Math.abs(tx.a))} wide and ${np(2 * Math.abs(ty.a))} tall.`;
    asks.push(askPick({ id: 't', teach: 'When x has a cos and y has a sin (or the other way around), don’t solve for t. Use **sin² + cos² = 1**.', prompt: 'What’s the plan?', options: ['Get sin and cos alone, square and add', 'Solve for t with an inverse', 'Divide y by x'], why: 'Squaring and adding makes t vanish.', after: `${A.sq} + ${B.sq} = 1` }), askPick({ id: 'sub', teach: 'Look at the two numbers underneath.', prompt: 'So what shape is it?', options: round ? ['A circle', 'An ellipse', 'A parabola'] : ['An ellipse', 'A circle', 'A parabola'], why: round ? 'Both are the same.' : 'They’re different, so it’s stretched.', after: answer }));
  } else {
    answer = `x = ${T(show(X))},  y = ${T(show(Y))}`;
    caption = 'There’s no tidy way to get rid of t here, so UJI draws it from t.';
    add('Make a table', [0, 1, 2].map((t) => `t = ${t}: (${n(at(X, t), 3)}, ${n(at(Y, t), 3)})`).join(',  '), 'Plot these and join them in order.', 't');
    asks.push(askNum({ id: 't', teach: 'You can always make a table: choose t, find x and y, plot the point.', prompt: 'What’s x when t = 1?', context: `x = ${T(show(X))}`, answer: Number.isFinite(at(X, 1)) ? at(X, 1) : 0, why: 'Put 1 in for t.', after: `(${n(at(X, 1), 3)}, ${n(at(Y, 1), 3)})` }));
  }
  const round = !!(tx || ty);
  const [a, b] = [has(i, 'a') ? at(readEnd(i, 'a'), 0) : round ? 0 : -3, has(i, 'b') ? at(readEnd(i, 'b'), 0) : round ? TAU / Math.min(...[tx?.k, ty?.k].filter((k): k is number => !!k).map(Math.abs)) : 3];
  if (!(a < b)) fail('The start of t has to come before the end.', 'b');
  const [fx, fy] = [(t: number) => at(X, t), (t: number) => at(Y, t)];
  const [s, e] = [[fx(a), fy(a)], [fx(b), fy(b)]];
  const pt = (p: number[]) => (p.every(Number.isFinite) ? `(${m1(p[0])}, ${m1(p[1])})` : '"no point there"');
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `x = ${plain(T(show(X)))}, y = ${plain(T(show(Y)))}`, caption: caption || 'The same curve, without t.',
    details: [{ label: `Starts at t = ${plain(m1(a))}`, value: pt(s) }, { label: `Ends at t = ${plain(m1(b))}`, value: pt(e) }],
    graph: { text: `(${[X, Y].map((e) => graphText(e).replace(/(?<![a-z])x(?![a-z])/g, 't')).join(', ')})`, domain: { min: String(Number(a.toPrecision(10))), max: String(Number(b.toPrecision(10))) }, around: cornersOf(Array.from({ length: 81 }, (_, j) => [fx(a + ((b - a) * j) / 80), fy(a + ((b - a) * j) / 80)])) },
    figure: <Trace key={JSON.stringify(i)} X={fx} Y={fy} a={a} b={b} />, asks,
    guide: { goal: 'Get rid of t, and see the path.', idea: 't is like a clock: at each moment it says where the dot is. Getting rid of t leaves just the **track**, without the timing.', plan: ['If one equation is easy, solve it for t and swap.', 'If there’s a sin and a cos, use sin² + cos² = 1.'], watch: ['The track may only be **part** of the x-y curve: check where t starts and stops.', 'Which way it moves gets lost, so mark an arrow.'], check: 'Pick a t, find (x, y), and put it into your answer.' },
  };
}
/** Two corners of the box these points fit in. */
function cornersOf(pts: [number, number][]): [number, number][] {
  const ok = pts.filter((p) => p.every(Number.isFinite));
  const [xs, ys] = [ok.map((p) => p[0]), ok.map((p) => p[1])];
  return ok.length ? [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]] : [];
}
const numNode = (v: number, raw: string): Node => { const m = /^(-?)(?:\{(\d+)\/(\d+)\}|([\d.]+))$/.exec(raw); if (!m) return { t: 'num', v, raw: String(v) }; const base: Node = m[4] ? { t: 'num', v: Math.abs(v), raw: m[4] } : { t: 'bin', op: '/', a: { t: 'num', v: Number(m[2]), raw: m[2] }, b: { t: 'num', v: Number(m[3]), raw: m[3] } }; return m[1] ? { t: 'neg', a: base } : base; };
const readEnd = (i: Inputs, key: string) => { const e = read(i[key], key); return uses(e) || !Number.isFinite(at(e, 0)) ? fail('This should be a number, like 0 or 2π.', key) : e; };

const reads = (v: string) => { try { return show(put(read(v.replace(/^\s*[rxy]\s*=\s*/i, '').replace(/theta|θ/gi, 't').replace(/\b(sin|cos|tan)\s+(\d*)\s*t\b/gi, '$1($2t)'), 'f', 't'), { t: 'var', name: 'x' }, 't')).replace(/(?<![a-z])x(?![a-z])/g, /θ|theta/i.test(v) ? 'θ' : 't'); } catch { return null; } };
const box = (key: string, label: string, placeholder?: string, optional = false): KitField => ({ kind: 'num', key, label, placeholder, optional });
const kit: KitDef = {
  modes: [
    { id: 'pt', label: 'Points', title: '(x, y) ↔ (r, θ)', solve: points, fields: (i) => (choiceOf(WAY, i) === 'xy' ? [WAY, box('x', 'x', '−1'), box('y', 'y', '√3')] : [WAY, box('r', 'r', '4'), { kind: 'expr', key: 't', label: 'θ', placeholder: '2π/3 or 120' }]), examples: [{ x: '−1', y: '√3' }, { c_way: 'rt', r: '4', t: '5π/6' }, { x: '3', y: '−4' }, { c_way: 'rt', r: '−2', t: '45' }], make: (r, c): Inputs => (c.c_way === 'rt' ? { r: String(int(r, 1, 9)), t: pick(r, ['π/6', '3π/4', '4π/3', '5π/3', '7π/6', 'π/2']) } : { x: String(int(r, -6, 6)), y: String(pick(r, [-6, -4, -3, -1, 1, 2, 3, 5])) }) },
    { id: 'curve', label: 'Curves', title: 'What r = f(θ) draws', solve: curve, fields: [{ ...fnBox('f', 'r =', '1 + cos θ'), reads } as KitField], examples: [{ f: '1 + cos θ' }, { f: '3 sin 2θ' }, { f: '4 cos θ' }, { f: '1 + 2 sin θ' }, { f: 'θ/2' }], make: (r) => ({ f: pick(r, [`${int(r, 2, 5)} cos ${int(r, 2, 5)}θ`, `${int(r, 2, 5)} sin ${int(r, 2, 5)}θ`, `${int(r, 1, 4)} + ${int(r, 1, 4)} cos θ`, `${int(r, 1, 4)} − ${int(r, 1, 4)} sin θ`, `${int(r, 2, 6)} sin θ`]) }) },
    { id: 'param', label: 'Parametric', title: 'x and y both from t: get rid of the t', solve: param, fields: [{ ...fnBox('x', 'x =', 't + 1', 't'), reads } as KitField, { ...fnBox('y', 'y =', 't^2 − 3', 't'), reads } as KitField, box('a', 't from', undefined, true), box('b', 't to', undefined, true)], examples: [{ x: 't + 1', y: 't^2 − 3' }, { x: '3 cos t', y: '2 sin t' }, { x: '2t − 1', y: '4t + 3', a: '0', b: '3' }, { x: 't − sin t', y: '1 − cos t', a: '0', b: '4π' }], make: (r) => pick(r, [{ x: `${int(r, 2, 4)}t + ${int(r, 1, 5)}`, y: `t^2 − ${int(r, 1, 5)}` }, { x: `${int(r, 2, 5)} cos t`, y: `${int(r, 2, 5)} sin t` }, { x: `t − ${int(r, 1, 5)}`, y: `${int(r, 2, 5)}t + ${int(r, 1, 6)}` }]) },
  ],
  khan: [khan('unit', 'Precalculus', 'https://www.khanacademy.org/math/precalculus')],
};
export default kit;
