import { circleText } from '../math/geo';
import { useState } from 'react';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, readGrid, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { Bars, Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { choice, N, rel, s4, say, wu } from './bits';
import { Scene, T, sci } from './sci';

/** Earthquakes: how far, where, and how strong. */

const speeds = (i: Inputs): [number, number] => {
  const p = has(i, 'vp') ? num(i, 'vp', 'the P wave speed', { above: 0 }) : 6; const s = has(i, 'vs') ? num(i, 'vs', 'the S wave speed', { above: 0 }) : 3.5;
  if (s >= p) fail('P waves are always faster than S waves.', 'vs');
  return [p, s];
};
const clock = (s: number) => (s < 100 ? `${say(s, 3)} s` : `${Math.floor(Math.round(s) / 60)} min ${Math.round(s) % 60} s`);

/** What a station writes down: quiet, then the small fast P, then the big slow S. */
function Trace({ tp, ts }: { tp: number; ts: number }) {
  const W = 320; const end = ts * 1.45; const X = (t: number) => 8 + (t / end) * (W - 16);
  const wig = Array.from({ length: 620 }, (_, j) => { const t = (j / 619) * end; const amp = 0.7 + (t > tp ? 11 * Math.exp(-(t - tp) / (0.5 * (ts - tp) + 1e-9)) + 3 : 0) + (t > ts ? 34 * Math.exp(-(t - ts) / (0.16 * end)) : 0); return `${X(t).toFixed(1)},${(72 + amp * Math.sin(j * 0.93) * (0.55 + 0.45 * Math.sin(j * 0.217 + 1))).toFixed(1)}`; });
  return (
    <Scene label={`P arrives after ${clock(tp)}, S after ${clock(ts)}`} w={W} h={146}>
      <polyline points={wig.join(' ')} className="quake-ink kit-curve" pathLength={1} />
      <path className="sci-line" d={`M${X(tp)},118 H${X(ts)} M${X(tp)},113 V123 M${X(ts)},113 V123`} data-tone="accent" />
      <path className="sci-line is-faint is-dash" d={`M${X(tp)},26 V112 M${X(ts)},26 V112`} />
      <T x={X(tp)} y={19}>P</T><T x={X(ts)} y={19}>S</T>
      <T x={(X(tp) + X(ts)) / 2} y={138}>{clock(ts - tp)}</T>
      <T x={8} y={138} anchor="start" small>quake starts</T>
    </Scene>
  );
}
function gap(i: Inputs): KitOk {
  const [p, s] = speeds(i);
  if (has(i, 'lag') === has(i, 'd')) fail(has(i, 'd') ? 'Leave one box empty, and UJI will find it.' : 'Type the S − P time, or the distance.', 'lag');
  const from = has(i, 'lag'); const each = 1 / s - 1 / p; // seconds of lag per km
  const lag = from ? num(i, 'lag', 'the S − P time', { above: 0 }) : num(i, 'd', 'the distance', { above: 0 }) * each; const d = lag / each;
  const [tp, ts] = [d / p, d / s];
  const { steps, add } = stepList();
  add('How much S falls behind', `{1/${n(s)}} - {1/${n(p)}} ${eqn(each)} "s for each km"`, 'S is slower, so the gap grows the farther they race.', 'e');
  add(from ? 'How many km make that gap' : 'Times the distance', from ? `{${n(lag)}/${n(s4(each))}} ${eqn(d)} "km"` : `${n(d)} · ${n(s4(each))} ${eqn(lag)} "s"`, undefined, 'x');
  add('When it started', `{${n(s4(d))}/${n(p)}} ${eqn(tp)} "s before P arrived"`, undefined, 't');
  const answer = from ? wu(d, 'km') : wu(lag, 's');
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: from ? 'Distance to an earthquake' : 'S − P time', caption: from ? 'To the epicenter. One station gives how far, but not which way: that takes three.' : `S gets there ${clock(lag)} after P.`, details: [{ label: 'P takes', value: `"${clock(tp)}"` }, { label: 'S takes', value: `"${clock(ts)}"` }],
    figure: <Trace key={JSON.stringify(i)} tp={tp} ts={ts} />, quantities: [{ key: 'd', label: 'Distance', symbol: 'd', value: d, unit: 'km' }, { key: 'lag', label: 'S − P time', symbol: 't', value: lag, unit: 's' }],
    asks: [askPick({ id: 'w', teach: 'An earthquake sends out two waves at once. **P** is fast, **S** is slow, like lightning and thunder.', prompt: 'If you’re farther away, what happens to the gap between them?', options: ['It gets longer', 'It gets shorter', 'It stays the same'], why: 'The slow one falls farther behind.', after: '"farther" = "longer gap"' }), askNum({ id: 'e', teach: `One km takes P ${np(s4(1 / p))} s and S ${np(s4(1 / s))} s. **Subtract** to see how much S falls behind.`, prompt: 'How many seconds of gap for each km?', answer: each, why: `1/${np(s)} − 1/${np(p)}.`, after: wu(each, 's for each km') }), askNum({ id: 'x', teach: from ? 'Now see how many km it takes to make the whole gap: **divide**.' : 'Every km adds that much. **Multiply**.', prompt: from ? 'How far away was it, in km?' : 'How long is the gap, in seconds?', answer: from ? d : lag, why: from ? `${np(lag)} ÷ ${np(s4(each))}.` : `${np(d)} × ${np(s4(each))}.`, after: answer })],
    guide: { goal: 'Find how far off an earthquake was.', idea: 'Two runners leave together at different speeds. The **gap at the finish** tells you how long the race was.', plan: ['Read the S − P time.', 'Divide by how much S falls behind in each km.'], watch: ['Use the gap, not the arrival time.', 'Speeds change with the rock. 6 and 3.5 km/s are typical near the surface.'], check: 'With 6 and 3.5 km/s, it’s about 8.4 km for every second.' },
  };
}

const COL = choice('c_col', 'Last column', { d: 'distance (km)', lag: 'S − P time (s)' });
function epicentre(i: Inputs): KitOk {
  const g = readGrid(i, 'st', 3, 3, 'the stations').map((r) => r.map((v) => v.toNumber()));
  const isLag = choiceOf(COL, i) === 'lag'; const [p, s] = speeds(i); const f = isLag ? 1 / (1 / s - 1 / p) : 1;
  const st = g.map(([x, y, d]) => ({ x, y, d: d * f }));
  if (st.some((q) => q.d < 0)) fail('A distance can’t be negative.', 'st');
  const [A, B, C] = st;
  // Subtracting circles leaves two straight lines.
  const row = (q: typeof A) => [2 * (q.x - A.x), 2 * (q.y - A.y), A.d ** 2 - q.d ** 2 - A.x ** 2 - A.y ** 2 + q.x ** 2 + q.y ** 2];
  const [r1, r2] = [row(B), row(C)]; const D = r1[0] * r2[1] - r1[1] * r2[0];
  if (Math.abs(D) < 1e-9) fail('The three stations are in a straight line, so there are two possible places. Move one of them.', 'st');
  const x = (r1[2] * r2[1] - r1[1] * r2[2]) / D; const y = (r1[0] * r2[2] - r1[2] * r2[0]) / D;
  const miss = Math.max(...st.map((q) => Math.abs(Math.hypot(x - q.x, y - q.y) - q.d))); const size = Math.max(...st.map((q) => q.d), 1); const good = miss < 0.02 * size;
  if (miss > 0.6 * size) fail('Those three circles don’t come close to meeting. Check the distances.', 'st');
  const r = (v: number) => Number(v.toFixed(size > 50 ? 0 : 1)) || 0; const at = `(${n(r(x))}, ${n(r(y))})`;
  const { steps, add } = stepList();
  if (isLag) add('Turn the gaps into distances', st.map((q, j) => `${n(g[j][2])} "s" → ${wu(q.d, 'km')}`).join(',   '), `Each second is ${np(s4(f))} km.`, 'd');
  const off = (v: string, c: number) => (c === 0 ? `${v}^{2}` : `(${v} ${c < 0 ? '+' : '-'} ${n(Math.abs(c))})^{2}`);
  add('A circle around each station', st.map((q) => `${off('x', q.x)} + ${off('y', q.y)} = ${n(s4(q.d))}^{2}`).join(',   '), 'The quake is somewhere on each one.', 'c');
  const lin = (q: number[]) => `${[q[0] && `${n(q[0])}x`, q[1] && `${q[0] ? `${q[1] < 0 ? '-' : '+'} ${n(Math.abs(q[1]))}` : n(q[1])}y`].filter(Boolean).join(' ')} ${rel(q[2])} ${n(s4(q[2]))}`;
  add('Subtract them in pairs', `${lin(r1)},   ${lin(r2)}`, 'The squares cancel, and two straight lines are left.');
  add('Where the lines cross', `(x, y) ${good ? '=' : '≈'} ${at}`, undefined, 'x');
  const [xs, ys] = [[...st.flatMap((q) => [q.x - q.d, q.x + q.d])], [...st.flatMap((q) => [q.y - q.d, q.y + q.d])]];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; const pad = Math.max(x1 - x0, y1 - y0) * 0.05;
  return {
    ok: true, answer: at, answerPlain: plain(at), answerSize: 'xl', steps, label: 'Epicenter', caption: good ? 'All three circles meet here.' : `The circles miss each other by up to ${say(miss, 2)} km, which is normal for real readings. This is the best spot in the middle.`,
    details: st.map((q, j) => ({ label: `From station ${j + 1}`, value: wu(Math.hypot(x - q.x, y - q.y), 'km') })),
    figure: <Plot label={`Three circles meeting at ${plain(at)}`} square h={250} x={[x0 - pad, x1 + pad]} y={[y0 - pad, y1 + pad]} paths={st.map((q, j) => ({ pts: Array.from({ length: 97 }, (_, t) => [q.x + q.d * Math.cos((t * Math.PI) / 48), q.y + q.d * Math.sin((t * Math.PI) / 48)] as [number, number]), tone: (['accent', 'green', 'ink'] as const)[j], fill: true }))} points={[...st.map((q, j) => ({ x: q.x, y: q.y, label: String(j + 1), tone: (['accent', 'green', 'ink'] as const)[j] })), { x, y, label: 'here', tone: 'coral' as const }]} />,
    graph: { text: circleText(A.x, A.y, A.d ** 2), more: [B, C].map((q) => circleText(q.x, q.y, q.d ** 2)), around: [[x0, y0], [x1, y1]] },
    things: [{ kind: 'points', key: 'epi', label: 'The epicenter', at: [[r(x), r(y)]], names: ['Epicenter'] }, { kind: 'points', key: 'st', label: 'Stations', at: st.map((q) => [q.x, q.y]), names: ['1', '2', '3'] }],
    quantities: [{ key: 'x', label: 'Epicenter x', symbol: 'x', value: x, unit: 'km' }, { key: 'y', label: 'Epicenter y', symbol: 'y', value: y, unit: 'km' }],
    asks: [askPick({ id: 'c', teach: 'One station only knows **how far**. So the quake could be anywhere on a circle around it.', prompt: 'How many stations do you need to find one spot?', options: ['3', '1', '2'], why: 'Two circles cross in two places. The third one picks.', after: '3 "circles"' }), ...(isLag ? [askNum({ id: 'd', teach: `Each second of gap is ${np(s4(f))} km.`, prompt: 'How far is it from station 1, in km?', answer: A.d, why: `${np(g[0][2])} × ${np(s4(f))}.`, after: wu(A.d, 'km') })] : []), askPick({ id: 'x', teach: 'Look for the point that’s the right distance from **all three**.', prompt: 'Where was it?', options: [plain(at), plain(`(${n(r(y) + (r(x) === r(y) ? 10 : 0))}, ${n(r(x))})`), plain(`(${n(-r(x) || r(x) + 20)}, ${n(r(y))})`)], why: `It’s ${say(A.d, 3)} km from station 1, ${say(B.d, 3)} from 2 and ${say(C.d, 3)} from 3.`, after: at })],
    guide: { goal: 'Find where an earthquake happened.', idea: 'Draw a circle around each station, as wide as its distance. The quake is **where they all meet**.', plan: ['Turn each S − P time into a distance.', 'Draw three circles.', 'Find where they cross.'], watch: ['Two circles cross **twice**, so you need the third.', 'Real ones leave a small triangle instead of a point.'], check: 'Measure from your spot back to each station.' },
  };
}

function Shake({ a, b }: { a: number; b: number }) {
  const [m, setM] = useState(Math.max(a, b)); const lo = Math.min(a, b);
  const k = 10 ** (m - lo); const wave = (amp: number, y: number) => Array.from({ length: 160 }, (_, j) => `${10 + j * 1.8},${(y + amp * Math.sin(j * 0.8) * Math.exp(-(((j - 60) / 45) ** 2))).toFixed(1)}`).join(' ');
  return (
    <Stack>
      <Scene label={`Magnitude ${np(m)} shakes the ground ${say(k, 3)} times as much as ${np(lo)}`} w={300} h={128}>
        <polyline points={wave(Math.min(46, 46 / Math.max(1, k)), 64)} className="quake-ink is-small" />
        <polyline points={wave(46, 64)} className="quake-ink" />
        <T x={292} y={16} anchor="end">{`${say(k, 3)}× the shaking`}</T><T x={292} y={122} anchor="end">{`${say(10 ** (1.5 * (m - lo)), 3)}× the energy`}</T>
      </Scene>
      <Wave label="Magnitude" value={m} min={lo} max={Math.max(lo + 2, Math.ceil(Math.max(a, b)))} step={0.1} onChange={(v) => setM(Number(v.toFixed(1)))} />
    </Stack>
  );
}
function magnitude(i: Inputs): KitOk {
  const [a, b] = [num(i, 'a', 'the first magnitude', { min: -2, max: 10 }), num(i, 'b', 'the second magnitude', { min: -2, max: 10 })];
  const [hi, lo] = [Math.max(a, b), Math.min(a, b)]; const d = Number((hi - lo).toFixed(6)); const [amp, en] = [10 ** d, 10 ** (1.5 * d)];
  const { steps, add } = stepList();
  add('How many steps apart', `${n(hi)} - ${n(lo)} = ${n(d)}`, undefined, 'd');
  add('Shaking: 10 times for each step', `10^{${n(d)}} ${eqn(amp)}`, 'How far the ground moves.', 's');
  add('Energy: about 32 times for each step', `10^{1.5 · ${n(d)}} = 10^{${n(1.5 * d)}} ${eqn(en)}`, undefined, 'e');
  const answer = `${n(Number(en.toPrecision(3)))}"× the energy"`;
  const joules = (m: number) => 10 ** (1.5 * m + 4.8);
  return {
    ok: true, answer, answerPlain: `${np(Number(en.toPrecision(3)))}× the energy`, answerSize: 'lg', steps, label: 'Comparing earthquakes', caption: d ? `Magnitude ${np(hi)} next to ${np(lo)}. The ground moves ${say(amp, 3)} times as far.` : 'They’re the same size.', details: [{ label: 'Shaking', value: `${n(Number(amp.toPrecision(3)))}"×"` }, { label: `Energy of the ${np(hi)}`, value: `${sci(joules(hi))} "J"` }, { label: `Energy of the ${np(lo)}`, value: `${sci(joules(lo))} "J"` }],
    figure: d ? <Shake key={`${a}|${b}`} a={a} b={b} /> : <Bars label="Two equal quakes" items={[{ label: 'First', value: a }, { label: 'Second', value: b }]} />, quantities: [{ key: 'e', label: 'Energy ratio', symbol: 'k', value: en }],
    asks: [askNum({ id: 'd', teach: 'Magnitude isn’t an ordinary scale: each step is a **multiplication**. Start by counting the steps.', prompt: 'How far apart are the magnitudes?', answer: d, why: `${np(hi)} − ${np(lo)}.`, after: n(d) }), ...(d ? [askNum({ id: 's', teach: 'Each step is **10 times** the shaking.', prompt: 'How many times more does the ground shake?', answer: amp, slip: [[10 * d, 'Multiply 10 by itself, don’t add tens up.']], why: `10 to the power ${np(d)}.`, after: `${n(s4(amp))}"×"` }), askNum({ id: 'e', teach: 'Each step is about **32 times** the energy. Exactly, it’s 10 to the power 1.5.', prompt: 'How many times more energy?', answer: en, slip: [[amp, 'That’s the shaking. Energy goes up faster.'], [32 * d, 'Multiply 32 by itself, don’t add them up.']], why: `10 to the power ${np(1.5 * d)}.`, after: answer })] : [])],
    guide: { goal: 'Compare two earthquakes.', idea: 'One step up is **10 times** the shaking and about **32 times** the energy. Two steps is 100 times and 1000 times.', plan: ['Subtract the magnitudes.', 'Shaking: 10 to that power.', 'Energy: 10 to 1.5 times that.'], watch: ['An 8 isn’t twice a 4. It’s a million times the energy.'], check: 'The energy number is always bigger than the shaking one.' },
  };
}
const kit: KitDef = {
  modes: [
    { id: 'gap', label: 'How far?', title: 'From the S − P time', solve: gap, fields: [N('lag', 'S − P time', 's', true), N('d', 'Distance', 'km', true), N('vp', 'P speed', 'km/s', true, '6'), N('vs', 'S speed', 'km/s', true, '3.5')], examples: [{ lag: '24' }, { d: '350' }, { lag: '45', vp: '8', vs: '4.5' }], make: (r): Inputs => (r() < 0.7 ? { lag: String(pick(r, [8, 12, 15, 20, 36, 50])) } : { d: String(pick(r, [84, 120, 210, 420])) }) },
    { id: 'epi', label: 'Where?', title: 'Three stations, one spot', solve: epicentre, fields: [COL, { kind: 'grid', key: 'st', label: 'Each station: x, y, and how far', rows: 3, cols: 3 }], examples: [{ st: '0 0 50; 100 0 80.62; 0 90 58.31' }, { st: '0 0 11.9; 120 0 11.9; 60 150 8.33', c_col: 'lag' }], make: (r) => { const [x, y] = [pick(r, [30, 40, 60]), pick(r, [30, 40, 80])]; const st = [[0, 0], [pick(r, [100, 120]), 0], [pick(r, [0, 20]), pick(r, [90, 140])]]; return { st: st.map(([a, b]) => `${a} ${b} ${Number(Math.hypot(x - a, y - b).toFixed(1))}`).join('; '), c_col: 'd' }; } },
    { id: 'mag', label: 'How strong?', title: 'Comparing magnitudes', solve: magnitude, fields: [N('a', 'One quake'), N('b', 'The other')], examples: [{ a: '7', b: '5' }, { a: '6.8', b: '9.1' }], make: (r) => { const lo = pick(r, [3, 4, 4.5, 5, 6]); return { a: String(lo), b: String(lo + pick(r, [1, 2, 3, 0.5, 1.5])) }; } },
  ],
  khan: [khan('unit', 'Cosmology and astronomy (seismic waves)', 'https://www.khanacademy.org/science/cosmology-and-astronomy')],
};
export default kit;
