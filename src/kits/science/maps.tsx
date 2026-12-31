import type { ReactNode } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { choice, N, rel, s4, say, wu } from './bits';
import { take, unitBox, unitIn, type Units } from './chem';
import { clamp, Scene, T } from './sci';

/** Maps: scale, gradient and contour lines. */

const PAGE: Units = { cm: (v) => v, in: (v) => v * 2.54, mm: (v) => v / 10 };
const LAND: Units = { km: (v) => v * 1000, mi: (v) => v * 1609.344, m: (v) => v, ft: (v) => v * 0.3048 };
const UP: Units = { m: (v) => v, ft: (v) => v * 0.3048 };
/** 1, 2 or 5 of something, just under a limit: for scale bars. */
const tidy = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return (v / p >= 5 ? 5 : v / p >= 2 ? 2 : 1) * p; };

function MapStrip({ cm, metres }: { cm: number; metres: number }) {
  const w = 216; const bar = tidy(metres / 2.2); const bw = (bar / metres) * w;
  return (
    <Scene label={`${say(cm)} cm on the map is ${say(metres / 1000)} km`} w={300} h={150}>
      <rect x={6} y={6} width={288} height={112} rx={8} className="map-land" />
      <path className="map-river" d="M6,38 C60,20 88,74 140,62 S232,30 294,52" /><path className="map-road" d="M42,86 C90,112 130,52 180,76 S236,92 258,64" />
      <path className="sci-line is-dash" data-tone="coral" d="M42,86 L258,64" />{[[42, 86, 'A'], [258, 64, 'B']].map(([x, y, l]) => <g key={l}><circle cx={x as number} cy={y as number} r={5} className="sci-fill-solid" data-tone="coral" /><T x={x as number} y={(y as number) + (l === 'A' ? 21 : -11)}>{l as ReactNode}</T></g>)}
      <path className="sci-line" d={`M24,136 H${24 + bw} M24,131 V141 M${24 + bw},131 V141`} /><T x={32 + bw} y={140} anchor="start" small>{bar >= 1000 ? `${say(bar / 1000)} km` : `${say(bar)} m`}</T>
    </Scene>
  );
}
function scale(i: Inputs): KitOk {
  const gaps = ['R', 'm', 'g'].filter((k) => !has(i, k)); if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of the three, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'g');
  const w = gaps[0]; const [um, ug] = [unitIn(i, 'm', PAGE), unitIn(i, 'g', LAND)];
  let R = w === 'R' ? 0 : num(i, 'R', 'the scale', { above: 0 }); let m = take(i, 'm', PAGE, 'the distance on the map', { above: 0 }) ?? 0; let g = take(i, 'g', LAND, 'the real distance', { above: 0 }) ?? 0;
  if (w === 'g') g = (m * R) / 100; else if (w === 'm') m = (g * 100) / R; else R = (g * 100) / m;
  const { steps, add } = stepList(); const inch = um === 'in' && (ug === 'mi' || ug === 'ft'); const [per, perU, pageU]: [number, string, string] = inch ? [(R * 2.54) / 100 / LAND[ug](1), ug, 'in'] : [R / 100 / (R >= 5000 ? 1000 : 1), R >= 5000 ? 'km' : 'm', 'cm'];
  const [page, land] = [inch ? m / 2.54 : m, g / LAND[perU](1)];
  if (w !== 'R') add(`What 1 ${pageU} on the map stands for`, `1 "${pageU}" → ${n(R)} "${pageU}" ${rel(per)} ${wu(per, perU)}`, inch ? (ug === 'mi' ? 'There are 63,360 inches in a mile.' : 'There are 12 inches in a foot.') : perU === 'km' ? 'There are 100,000 cm in a km.' : 'There are 100 cm in a meter.', 'p');
  if (w !== 'R' && w !== 'm' && um !== pageU) add('Same unit on the page', `${n(num(i, 'm', ''))} "${um}" ${rel(page)} ${wu(page, pageU)}`);
  if (w === 'm' && ug !== perU) add('Same unit on the ground', `${n(num(i, 'g', ''))} "${ug}" ${rel(land)} ${wu(land, perU)}`);
  if (w === 'g') add('Times how many you measured', `${n(s4(page))} · ${n(s4(per))} ${eqn(land)} "${perU}"`, undefined, 'x'); else if (w === 'm') add('How many fit in the real distance', `{${n(s4(land))}/${n(s4(per))}} ${eqn(page)} "${pageU}"`, undefined, 'x');
  else { add('Same unit for both', `${n(num(i, 'g', ''))} "${ug}" ${rel(g * 100)} ${wu(inch ? g / 0.0254 : g * 100, pageU)}`, undefined, 'p'); add('Real over map', `{${n(s4(inch ? g / 0.0254 : g * 100))}/${n(s4(page))}} ${eqn(R)}`, undefined, 'x'); }
  const val = w === 'g' ? g / LAND[ug](1) : w === 'm' ? m / PAGE[um](1) : R; const answer: Markup = w === 'R' ? `1":"${n(s4(R))}` : wu(val, w === 'g' ? ug : um);
  return {
    ok: true, answer, answerPlain: w === 'R' ? `1:${say(R)}` : `${np(s4(val))} ${w === 'g' ? ug : um}`, answerSize: 'xl', steps, label: w === 'R' ? 'Map scale' : 'Map distance', caption: w === 'R' ? `1 of anything on the map is ${say(R)} of them in real life.` : w === 'g' ? 'In real life, in a straight line.' : 'On the map.', details: [{ label: '1 cm on the map', value: R >= 5000 ? wu(R / 1e5, 'km') : wu(R / 100, 'm') }, { label: '1 inch on the map', value: R >= 12000 ? wu((R * 0.0254) / 1609.344, 'mi') : wu(R / 12, 'ft') }],
    figure: <MapStrip cm={m} metres={g} />, quantities: [{ key: 'g', label: 'Real distance', symbol: 'd', value: g / 1000, unit: 'km' }, { key: 'm', label: 'Distance on the map', symbol: 'm', value: m / PAGE[um](1), unit: um }, { key: 'R', label: 'Scale', symbol: 'R', value: R }],
    asks: [askPick({ id: 's', teach: 'A scale like **1:24,000** has no units on purpose. 1 cm is 24,000 cm, and 1 inch is 24,000 inches.', prompt: 'Which map shows more detail of a town?', options: ['1:10,000', '1:1,000,000', 'They’re the same'], why: 'Shrunk 10,000 times is bigger than shrunk a million times.', after: '1":"R = {"map"/"real"}' }), ...(w === 'R' ? [] : [askNum({ id: 'p', teach: `Turn ${say(R)} ${pageU} into something useful, like ${perU}.`, prompt: `How many ${perU} is 1 ${pageU} on the map?`, answer: per, why: `${say(R)} ${pageU} is ${np(s4(per))} ${perU}.`, after: `1 "${pageU}" ${rel(per)} ${wu(per, perU)}` })]), askNum({ id: 'x', teach: w === 'R' ? 'Put both in the same unit, then see **how many times bigger** real life is.' : w === 'g' ? 'Every one of those on the map counts for that much.' : 'See how many fit into the real distance.', prompt: w === 'R' ? 'The scale is 1 to what?' : w === 'g' ? `So how far is it, in ${perU}?` : `So how long is it on the map, in ${pageU}?`, answer: w === 'R' ? R : w === 'g' ? land : page, why: w === 'R' ? 'Real ÷ map.' : w === 'g' ? `${np(s4(page))} × ${np(s4(per))}.` : `${np(s4(land))} ÷ ${np(s4(per))}.`, after: answer })],
    guide: { goal: w === 'R' ? 'Find a map’s scale.' : 'Go between a map and real life.', idea: 'Everything on a map is shrunk by the **same number**. Multiply to get back to real life.', plan: ['What does 1 cm (or 1 inch) stand for?', 'Multiply for real life, divide for the map.'], watch: ['100,000 cm in a km. 63,360 inches in a mile.'], check: 'The real one should be a lot bigger.' },
  };
}

function Slope({ e1, e2, u, run }: { e1: number; e2: number; u: string; run: string }) {
  const up = e2 >= e1; const [ya, yb] = up ? [112, 34] : [34, 112]; const flat = e1 === e2; const [y1, y2] = flat ? [74, 74] : [ya, yb];
  return <Scene label={`From ${say(e1)} to ${say(e2)} ${u}`} w={300} h={156}><path d={`M40,${y1} C110,${y1} 150,${y2} 250,${y2} V126 H40 Z`} className="lift-hill" /><path className="sci-line is-dash" data-tone="coral" d={`M40,${y1} L250,${y2}`} />{[[40, y1, e1], [250, y2, e2]].map(([x, y, e], j) => <g key={j}><circle cx={x} cy={y} r={5} className="sci-fill-solid" data-tone="coral" /><T x={clamp(x, 44, 250)} y={y - 11}>{`${say(e)} ${u}`}</T></g>)}<path className="sci-line" d="M40,136 H250 M40,131 V141 M250,131 V141" /><T x={145} y={150} small>{run}</T></Scene>;
}
const steep = (pct: number) => (pct < 1 ? 'Almost flat, like a big river.' : pct < 5 ? 'Gentle. You’d hardly notice it walking.' : pct < 10 ? 'A steep road: about as much as highways allow.' : pct < 30 ? 'A steep hike.' : pct < 100 ? 'Very steep: hands-and-feet steep near the top end.' : 'Steeper than 45°. That’s climbing.');
function rise(e1: number, e2: number, ue: string, D: number, ud: string, i: Inputs, s: ReturnType<typeof stepList>, caption?: string): KitOk {
  const dh = e2 - e1; const grad = Math.abs(dh) / D; const pct = (100 * Math.abs(dh) * UP[ue](1)) / LAND[ud](D); const ang = (Math.atan(pct / 100) * 180) / Math.PI;
  s.add('How much it goes up or down', `${n(Math.max(e1, e2))} - ${n(Math.min(e1, e2))} = ${wu(Math.abs(dh), ue)}`, undefined, 'h'); s.add('Over how far', `{${wu(Math.abs(dh), ue)}/${wu(D, ud)}} ${eqn(grad)} "${ue}/${ud}"`, 'Gradient is rise over distance, just like slope.', 'x');
  s.add('As a percent', `{${n(s4(Math.abs(dh) * UP[ue](1)))} "m"/${n(s4(LAND[ud](D)))} "m"} · 100 ${eqn(pct)}"%"`, 'Same units on both, times 100.', 'p');
  const answer = wu(grad, `${ue}/${ud}`);
  return {
    ok: true, answer, answerPlain: `${np(s4(grad))} ${ue}/${ud}`, answerSize: 'xl', steps: s.steps, label: 'Gradient', caption: caption ?? (dh === 0 ? 'Flat.' : steep(pct)), details: [{ label: 'As a percent', value: `${n(Number(pct.toPrecision(3)))}"%"` }, { label: 'As an angle', value: `${n(Number(ang.toPrecision(3)))}"°"` }],
    figure: <Slope key={JSON.stringify(i)} e1={e1} e2={e2} u={ue} run={`${say(D)} ${ud}`} />, quantities: [{ key: 'g', label: 'Gradient', symbol: 'm', value: pct / 100 }, { key: 'pct', label: 'Percent slope', value: pct, unit: '%' }, { key: 'ang', label: 'Slope angle', symbol: 'θ', value: ang, unit: '°', dim: 'angle' }],
    asks: [askNum({ id: 'h', teach: 'First, how much **higher** is one place than the other?', prompt: `What’s the difference in height, in ${ue}?`, answer: Math.abs(dh), why: `${say(Math.max(e1, e2))} − ${say(Math.min(e1, e2))}.`, after: wu(Math.abs(dh), ue) }), askNum({ id: 'x', teach: 'Gradient says how much it climbs for **each** ' + (ud === 'mi' ? 'mile' : ud === 'km' ? 'kilometer' : ud === 'ft' ? 'foot' : 'meter') + '. Divide by the distance.', prompt: `What’s the gradient, in ${ue}/${ud}?`, answer: grad, slip: [[D / Math.abs(dh || 1), 'Flip it: height goes on top.']], why: `${say(Math.abs(dh))} ÷ ${np(D)}.`, after: answer })],
    guide: { goal: 'Find how steep the land is.', idea: 'It’s **slope** from math class: rise over run. On a map, lines packed close together mean steep.', plan: ['Difference in height.', 'Divide by the distance.'], watch: ['For a percent, both need the same unit.'], check: 'Rivers are around 1 m/km. A ski run is hundreds.' },
  };
}
function gradient(i: Inputs): KitOk {
  const [ue, ud] = [unitIn(i, 'e1', UP), unitIn(i, 'D', LAND)]; const e1 = num(i, 'e1', 'the first height'); const e2 = (UP[unitIn(i, 'e2', UP)](num(i, 'e2', 'the second height')) / UP[ue](1)); const D = num(i, 'D', 'the distance', { above: 0 }); const s = stepList();
  if (unitIn(i, 'e2', UP) !== ue) s.add('Same units', `${n(num(i, 'e2', ''))} "${unitIn(i, 'e2', UP)}" ${rel(e2)} ${wu(e2, ue)}`);
  return rise(e1, Number(e2.toPrecision(10)), ue, D, ud, i, s);
}

const WAY = choice('c_way', 'Going', { up: 'uphill', down: 'downhill' });
/** A hill from above, and the same hill from the side. */
function Contours({ lines, from, to, u }: { lines: number; from: number; to: number; u: string }) {
  const k = Math.min(9, Math.max(1, lines)); const step = (to - from) / Math.max(1, lines); const up = to >= from; const lo = Math.min(from, to); const s = Math.abs(step);
  const ring = (j: number, w = 1) => { const f = 1 - (j / (k + 1)) * 0.86; return { rx: 118 * f * w, ry: 62 * f * w, cx: 150 + j * 3.2, cy: 72 - j * 1.4 }; };
  return (
    <Scene label={`${lines} contour lines from ${say(from)} to ${say(to)} ${u}`} w={300} h={150}>
      {Array.from({ length: k + 1 }, (_, j) => { const r = ring(j); return <ellipse key={j} {...r} className="map-ring" style={{ fillOpacity: 0.12 + (0.2 * j) / k }} strokeWidth={(lo + j * s) % (5 * s) === 0 ? 2.6 : 1.2} />; })}
      {(() => { const [a, b] = [ring(0), ring(k)]; const [xa, xb] = [a.cx - a.rx, b.cx - b.rx]; const [A, B] = up ? [xa, xb] : [xb, xa]; const y = 71; return <><path className="sci-line is-dash" data-tone="coral" d={`M${A},${y} H${B}`} /><circle cx={A} cy={y} r={5} className="sci-fill-solid" data-tone="coral" /><circle cx={B} cy={y} r={5} className="sci-fill-solid" data-tone="coral" /><T x={A + (up ? -7 : 8)} y={y + 4} anchor={up ? 'end' : 'start'}>A</T><T x={B + (up ? 8 : -7)} y={y + 4} anchor={up ? 'start' : 'end'}>B</T></>; })()}
      <T x={150} y={148} small>{`${say(from)} ${u} at A, ${say(to)} ${u} at B`}</T>
    </Scene>
  );
}
function contour(i: Inputs): KitOk {
  const [I, k, e0] = [num(i, 'I', 'the contour interval', { above: 0 }), num(i, 'k', 'the number of lines', { int: true, min: 0, max: 500 }), num(i, 'e0', 'the height of A')]; const u = unitIn(i, 'e0', UP); const down = choiceOf(WAY, i) === 'down'; const e1 = e0 + (down ? -1 : 1) * I * k; const s = stepList();
  s.add('Every line is one step', `${n(k)} · ${n(I)} = ${wu(I * k, u)}`, 'All along one line, the height is the same.', 'r'); s.add(down ? 'Take it off the start' : 'Add it to the start', `${n(e0)} ${down ? '-' : '+'} ${n(I * k)} = ${wu(e1, u)}`, undefined, 'e');
  const fig = <Contours lines={k} from={e0} to={e1} u={u} />; const asks = [askNum({ id: 'r', teach: `Contour lines join places at the **same height**. Each one is ${np(I)} ${u} ${down ? 'below' : 'above'} the last.`, prompt: `How much does it go ${down ? 'down' : 'up'}, in ${u}?`, answer: I * k, why: `${np(k)} × ${np(I)}.`, after: wu(I * k, u) }), askNum({ id: 'e', teach: `Now ${down ? 'take that off' : 'add that to'} the height you started at.`, prompt: `How high is B, in ${u}?`, answer: e1, why: `${np(e0)} ${down ? '−' : '+'} ${np(I * k)}.`, after: wu(e1, u) })];
  const answer = wu(e1, u); const base: KitOk = { ok: true, answer, answerPlain: `${np(s4(e1))} ${u}`, answerSize: 'xl', steps: s.steps, label: 'Height from contour lines', caption: 'That’s how high B is.', figure: fig, quantities: [{ key: 'e', label: 'Height of B', symbol: 'h', value: UP[u](e1), unit: 'm' }], asks, guide: { goal: 'Read a height off a contour map.', idea: 'Imagine the sea rising one step at a time. Each shoreline is a **contour line**. Close together means steep, far apart means flat.', plan: ['Count the lines you cross.', 'Times the contour interval.', 'Add going up, subtract going down.'], watch: ['Don’t count the line you’re standing on.', 'Lines never cross.'], check: 'Every fifth line is usually thicker, with a number on it.' } };
  if (!has(i, 'D')) return base; const D = num(i, 'D', 'the distance', { above: 0 }); const g = rise(e0, e1, u, D, unitIn(i, 'D', LAND), i, s);
  return { ...base, steps: g.steps, details: [{ label: 'Gradient', value: g.answer! }, ...(g.details ?? [])], quantities: [...(base.quantities ?? []), ...(g.quantities ?? [])], asks: [...asks, g.asks[1]] };
}
function interval(i: Inputs): KitOk {
  const [a, b, k] = [num(i, 'a', 'the first labeled line'), num(i, 'b', 'the next labeled line'), num(i, 'k', 'the lines between', { int: true, min: 0, max: 100 })]; const d = Math.abs(b - a); if (!d) fail('Pick two lines with different heights.', 'b'); const val = d / (k + 1); const { steps, add } = stepList();
  add('Between the two numbers', `${n(Math.max(a, b))} - ${n(Math.min(a, b))} = ${n(d)}`, undefined, 'd'); add('Spaces, not lines', `${n(k)} + 1 = ${n(k + 1)}`, `${np(k)} lines in between make ${np(k + 1)} spaces, like fence posts.`, 's'); add('Split it evenly', `{${n(d)}/${n(k + 1)}} ${eqn(val)}`, undefined, 'x'); const lo = Math.min(a, b);
  return { ok: true, answer: n(s4(val)), answerPlain: np(s4(val)), answerSize: 'xl', steps, label: 'Contour interval', caption: 'Going from one line to the next, in the map’s unit.', figure: <Scene label={`${k} lines between ${say(a)} and ${say(b)}`} w={300} h={136}>{k <= 14 ? Array.from({ length: k + 2 }, (_, j) => { const y = 118 - (j / (k + 1)) * 100; const end = j === 0 || j === k + 1; return <g key={j}><path className={`sci-line ${end ? '' : 'is-faint'}`} d={`M24,${y} C90,${y - 9} 150,${y + 9} 232,${y}`} /><T x={240} y={y + 4} anchor="start" small={!end}>{(k <= 7 || end) ? say(lo + j * val) : ''}</T></g>; }) : <T x={150} y={70}>{`${say(k + 1)} spaces of ${say(val)}`}</T>}</Scene>, quantities: [{ key: 'I', label: 'Contour interval', symbol: 'I', value: val }],
    asks: [askNum({ id: 's', teach: 'Count the **spaces** between the two labeled lines, not the lines.', prompt: `${np(k)} plain lines sit between them. How many spaces is that?`, answer: k + 1, slip: [[k, 'That’s the lines. There’s one more space than that.']], why: 'Like a fence: one more gap than the posts in the middle.', after: n(k + 1) }), askNum({ id: 'x', teach: 'Now split the difference between those spaces.', prompt: 'What’s the contour interval?', answer: val, slip: [[d / Math.max(1, k), 'Divide by the spaces, not the lines.']], why: `${np(d)} ÷ ${np(k + 1)}.`, after: n(s4(val)) })],
    guide: { goal: 'Find how far apart contour lines are in height.', idea: 'Maps only number **every few lines**. The rest are evenly spaced between them.', plan: ['Subtract the two numbers.', 'Count the spaces.', 'Divide.'], watch: ['4 lines between means **5** spaces.'], check: 'It’s nearly always a round number, like 10, 20 or 50.' } };
}
const kit: KitDef = {
  modes: [
    { id: 'scale', label: 'Scale', title: 'Map to real life', solve: scale, fields: [N('R', 'Scale, 1 to', undefined, true, '24000'), unitBox('m', 'On the map', PAGE), unitBox('g', 'In real life', LAND)], examples: [{ R: '50000', m: '6.4' }, { R: '24000', m: '3.5', mU: 'in', gU: 'mi' }, { m: '4', g: '10' }, { R: '100000', g: '7.5' }], make: (r): Inputs => (r() < 0.6 ? { R: String(pick(r, [10000, 25000, 50000, 100000, 250000])), m: String(pick(r, [2.5, 4, 6.4, 8, 12])), mU: 'cm' } : { m: String(pick(r, [2, 4, 5, 8])), mU: 'cm', g: String(pick(r, [1, 2, 10, 20])), gU: 'km' }) },
    { id: 'grad', label: 'Gradient', title: 'How steep is it?', solve: gradient, fields: [unitBox('e1', 'Height of A', UP), unitBox('e2', 'Height of B', UP), unitBox('D', 'Distance between', LAND)], examples: [{ e1: '320', e2: '560', D: '4' }, { e1: '1200', e1U: 'ft', e2: '950', e2U: 'ft', D: '2.5', DU: 'mi' }], make: (r) => { const a = pick(r, [100, 240, 320, 500]); return { e1: String(a), e1U: 'm', e2: String(a + pick(r, [60, 120, 200, 350])), e2U: 'm', D: String(pick(r, [0.5, 2, 4, 5, 8])), DU: 'km' }; } },
    { id: 'contour', label: 'Contours', title: 'Counting lines', solve: contour, fields: [WAY, unitBox('e0', 'Height of A', UP), N('I', 'Contour interval'), N('k', 'Lines crossed to B'), unitBox('D', 'Distance (if you know it)', LAND)], examples: [{ e0: '200', I: '20', k: '6', D: '1.5' }, { e0: '850', e0U: 'ft', I: '10', k: '7', c_way: 'down' }], make: (r, c) => ({ e0: String(choiceOf(WAY, c) === 'down' ? pick(r, [400, 500, 850]) : pick(r, [100, 200, 260])), e0U: 'm', I: String(pick(r, [10, 20, 50])), k: String(pick(r, [3, 4, 5, 6, 7])), D: String(pick(r, [0.5, 1.5, 2])), DU: 'km' }) },
    { id: 'interval', label: 'Interval', title: 'What’s each line worth?', solve: interval, fields: [N('a', 'One labeled line'), N('b', 'The next labeled line'), N('k', 'Plain lines between')], examples: [{ a: '100', b: '200', k: '4' }], make: (r) => { const I = pick(r, [5, 10, 20, 25, 50]); const k = pick(r, [3, 4]); const a = pick(r, [100, 200, 300, 500]); return { a: String(a), b: String(a + I * (k + 1)), k: String(k) }; } },
  ],
  khan: [khan('practice', 'Scale drawings', 'https://www.khanacademy.org/math/cc-seventh-grade-math/x6b17ba59:scale-drawings/cc-7th-scale-drawings/e/interpreting-scale-drawings')],
};
export default kit;
