import type { Markup } from '../../math/markup';
import type { Thing } from '../../links/things';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, pn, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, type Tone } from '../figures';
import { Dial } from '../toys';
import { DEG, plain } from '../math/geo';

/** Vectors: into parts and back, adding them up, and dot products. */

type Choice = Extract<KitField, { kind: 'choice' }>;
type V = [number, number];
const FROM: Choice = { kind: 'choice', key: 'c_from', label: 'You know', options: [{ id: 'polar', label: 'Size & direction' }, { id: 'xy', label: 'The two parts' }] };
const len = (v: number[]) => Math.hypot(...v);
const dirOf = ([x, y]: V) => { const d = Math.atan2(y, x) * DEG; return Math.abs(d) < 1e-9 ? 0 : d < 0 ? d + 360 : d; };
const clean = (v: number) => (Math.abs(v) < 1e-10 ? 0 : v);
const fromPolar = (m: number, deg: number): V => [clean(m * Math.cos(deg / DEG)), clean(m * Math.sin(deg / DEG))];
const D = (v: number): Markup => `${n(v)}°`;
const vm = (v: number[]): Markup => `(${v.map((c) => n(c)).join(', ')})`;
/** "53.1° north of east", for the map-minded. */
function compass(deg: number): string {
  const [a, main, off] = deg <= 90 ? [deg, 'east', 'north'] : deg <= 180 ? [180 - deg, 'west', 'north'] : deg <= 270 ? [deg - 180, 'west', 'south'] : [360 - deg, 'east', 'south'];
  const q = Number(a.toFixed(1));
  return q === 0 ? main : q === 90 ? off : `${q}° ${off} of ${main}`;
}
/** Reads (3, −4), 3i − 4j, "5 at 30°", "5 km east", "8 at 20° north of west". */
export function readVec(raw: string, key: string): number[] {
  const s = raw.replace(/[−–]/g, '-').trim();
  const bad = () => fail(`I can’t read “${raw.trim()}”. Type a vector like (3, −4), 3i − 4j, or 5 at 30°.`, key);
  const tuple = /^[(<⟨[]\s*(.+?)\s*[)>⟩\]]$/.exec(s);
  if (tuple) { const p = tuple[1].split(/[\s,]+/).map(Number); return p.length >= 2 && p.length <= 3 && p.every(Number.isFinite) ? p : bad(); }
  if (/^[-+\d.\s]*[ijk]\b/.test(s) && !/\b(at|of)\b|@/.test(s)) {
    const out = [0, 0, 0];
    const rest = s.replace(/\s/g, '').replace(/([-+]?\d*\.?\d*)([ijk])/g, (_, c: string, l: string) => { out['ijk'.indexOf(l)] += c === '' || c === '+' ? 1 : c === '-' ? -1 : Number(c); return ''; });
    return rest ? bad() : /k/.test(s) ? out : out.slice(0, 2);
  }
  const m = /^(-?\d+(?:\.\d+)?)\s*[a-zA-Z/²^2]*?\s*(?:@|at|,|∠)\s*(-?\d+(?:\.\d+)?)\s*(?:°|deg(?:rees)?)?\s*(?:(north|south|east|west|n|s|e|w)\s*of\s*(north|south|east|west|n|s|e|w))?$/i.exec(s);
  const BASE: Record<string, number> = { e: 0, n: 90, w: 180, s: 270 };
  if (m) {
    let deg = Number(m[2]);
    if (m[3]) {
      const [to, from] = [BASE[m[3][0].toLowerCase()], BASE[m[4][0].toLowerCase()]];
      const turn = ((to - from + 540) % 360) - 180;
      if (Math.abs(turn) !== 90) return fail(`“${m[3]} of ${m[4]}” doesn’t make a direction. Try north of east.`, key);
      deg = from + Math.sign(turn) * deg;
    }
    return fromPolar(Number(m[1]), deg);
  }
  const c = /^(-?\d+(?:\.\d+)?)\s*[a-zA-Z/²^2]*?\s*(?:due\s+)?(north|south|east|west|up|down|left|right|[nsew])$/i.exec(s);
  if (c) return fromPolar(Number(c[1]), { up: 90, down: 270, left: 180, right: 0 }[c[2].toLowerCase()] ?? BASE[c[2][0].toLowerCase()]);
  return bad();
}

function parts(i: Inputs): KitOk {
  const polar = choiceOf(FROM, i) === 'polar';
  const { steps, add } = stepList();
  let v: V;
  let [m, t] = [0, 0];
  if (polar) {
    m = num(i, 'm', 'the size', { above: 0 });
    t = num({ ...i, t: (i.t ?? '').replace('°', '') }, 't', 'the angle');
    v = fromPolar(m, t);
    add('Across: size times cosine', `x = ${n(m)} cos(${D(t)}) ${eqn(v[0])}`, 'Cosine goes with the side **next to** the angle.'.replace(/\*/g, ''), 'x');
    add('Up: size times sine', `y = ${n(m)} sin(${D(t)}) ${eqn(v[1])}`, 'The angle is measured from the positive x direction (east), turning left.', 'y');
  } else {
    v = [num(i, 'x', 'the x part'), num(i, 'y', 'the y part')];
    if (!len(v)) fail('Both parts are 0, so there’s no arrow.', 'x');
    m = len(v);
    t = dirOf(v);
    const raw = v[0] === 0 ? NaN : Math.atan(v[1] / v[0]) * DEG;
    add('Size: Pythagoras', `√{${pn(v[0])}^2 + ${pn(v[1])}^2} = √{${n(v[0] ** 2 + v[1] ** 2)}} ${eqn(m)}`, 'The two parts are the legs of a right triangle.', 'm');
    if (Number.isFinite(raw)) {
      add('Direction: inverse tangent of up over across', `θ = tan^{-1}({${n(v[1])}/${n(v[0])}}) ${eqn(raw)}°`, v[0] > 0 && v[1] >= 0 ? undefined : 'Your calculator only gives angles on the right side, so check which way the arrow points.', 't');
      if (Math.abs(raw - t) > 1e-9) add(v[0] < 0 ? 'It points left, so add 180°' : 'Below the x-axis: add 360° to count from 0', `θ = ${n(raw)}° + ${v[0] < 0 ? 180 : 360}° ${eqn(t)}°`, undefined, 't');
    } else add('Straight up or down', `θ = ${D(t)}`, undefined, 't');
  }
  const deg = ((t % 360) + 360) % 360;
  const answer = polar ? `${vm(v)}` : `${n(m)} "at" ${D(Number(t.toFixed(2)))}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: polar ? `Parts of ${np(m)} at ${np(t)}°` : `Size and direction of ${plain(vm(v))}`,
    caption: polar ? `${np(Math.abs(v[0]))} ${v[0] < 0 ? 'left' : 'right'} and ${np(Math.abs(v[1]))} ${v[1] < 0 ? 'down' : 'up'}.` : `That’s ${compass(deg)}.`,
    details: [{ label: 'With i and j', value: `${n(v[0])}"i" ${v[1] < 0 ? '-' : '+'} ${n(Math.abs(v[1]))}"j"` }, { label: 'On a map', value: `"${compass(deg)}"` }, { label: 'Unit vector', value: vm(v.map((c) => c / m)) }],
    figure: <Arrows label="The vector and its two parts" list={[{ v, name: np(m) }]} parts />,
    things: [{ kind: 'shape', shape: 'arrow', key: 'v', label: 'The vector', at: [[0, 0], [v[0], v[1]]], names: ['', 'v'] }],
    quantities: [{ key: 'x', label: 'x part', symbol: 'x', value: v[0] }, { key: 'y', label: 'y part', symbol: 'y', value: v[1] }, { key: 'm', label: 'Size', symbol: 'v', value: m }],
    asks: polar ? [
      askNum({ id: 'x', teach: 'A slanted arrow is one step **across** and one step **up**. The arrow is the hypotenuse, so across is its size times the **cosine** of the angle.', prompt: 'How far across?', answer: v[0], slip: v[0] !== v[1] ? [[v[1], 'That’s up: it uses sine.']] : undefined, calc: `${np(m)} × cos(${np(t)}°)`, why: `${np(m)} × cos ${np(t)}°.`, after: `x ${eqn(v[0])}` }),
      askNum({ id: 'y', teach: 'Up is the side **opposite** the angle, so it’s the size times the **sine**.', prompt: 'How far up?', answer: v[1], calc: `${np(m)} × sin(${np(t)}°)`, why: `${np(m)} × sin ${np(t)}°.`, after: `y ${eqn(v[1])}` }),
    ] : [
      askNum({ id: 'm', teach: 'Across and up make a right angle, so the arrow’s length comes from **Pythagoras**.', prompt: 'How long is the arrow?', answer: m, slip: [[Math.abs(v[0]) + Math.abs(v[1]), 'Don’t just add them: square, add, then root.']], why: `√(${np(v[0] ** 2)} + ${np(v[1] ** 2)}).`, after: `${n(m)}` }),
      askNum({ id: 't', teach: 'Tangent is up over across, so the angle is **tan⁻¹(y ÷ x)**. If the arrow points left, add 180°: the calculator can’t tell.', prompt: 'What’s the angle, from 0° to 360°?', answer: t, places: 1, why: `It points ${compass(deg)}.`, after: `θ ${eqn(t)}°` }),
    ],
    guide: { goal: polar ? 'Split the arrow into across and up.' : 'Find how long the arrow is and which way it points.', idea: 'Any arrow is a trip **across** and a trip **up**. Those two trips never interfere with each other, which is why physics splits everything into parts.', plan: polar ? ['Across = size × cos.', 'Up = size × sin.', 'Check the signs against the picture.'] : ['Size: √(x² + y²).', 'Angle: tan⁻¹(y ÷ x).', 'Fix the angle if it points left.'], watch: ['Is the calculator in degrees?', 'If the angle is measured from the **vertical**, sine and cosine swap.'], check: 'Square both parts and add: you should get the size squared.' },
  };
}

const splitList = (s: string) => s.split(/\s*(?:;|\n|\band\b|\+(?=\s*[(<])|,(?![^()<>]*[)>])(?!\s*-?\d+(?:\.\d+)?\s*(?:°|deg)))\s*/i).filter(Boolean);
const OP: Choice = { kind: 'choice', key: 'c_op', label: '', options: [{ id: '+', label: 'Add' }, { id: '-', label: 'Subtract', title: 'First − second' }] };
/** Each arrow starting where the last one ended, and the total from the start to the end. */
function tipToTail(list: V[], sum: V, name: (j: number) => string): Thing[] {
  let at: V = [0, 0];
  const out = list.map((v, j): Thing => {
    const from = at;
    at = [clean(from[0] + v[0]), clean(from[1] + v[1])];
    return { kind: 'shape', shape: 'arrow', key: `v${j}`, label: `Vector ${name(j)}`, at: [from, at], names: ['', name(j)], adds: true };
  });
  return [...out, { kind: 'shape', shape: 'arrow', key: 'sum', label: 'The total', at: [[0, 0], [sum[0], sum[1]]], names: ['', 'R'] }];
}

function total(i: Inputs): KitOk {
  const minus = choiceOf(OP, i) === '-';
  const raw = splitList(text(i, 'vs', 'Type the vectors, like 5 at 30°, 8 at 120°.'));
  if (raw.length < 2) fail('Type at least two vectors, with a comma between them.', 'vs');
  if (raw.length > 6) fail('Up to six at a time.', 'vs');
  if (minus && raw.length !== 2) fail('Subtracting takes exactly two vectors.', 'vs');
  const vs = raw.map((r) => { const v = readVec(r, 'vs'); if (v.length !== 2) fail('Flat vectors only here: two numbers each. Products takes three.', 'vs'); return v as V; });
  const { steps, add } = stepList();
  const used = minus ? [vs[0], vs[1].map((c) => -c) as V] : vs;
  if (raw.some((r) => !/^[(<⟨[]/.test(r.trim()))) add('Split each one into across and up', vs.map((v, j) => `"${'ABCDEF'[j]}" = ${vm(v)}`).join(',   '), 'x = size × cos, y = size × sin.', 'split');
  if (minus) add('Subtracting is adding the second one turned around', `-"B" = ${vm(used[1])}`);
  const sum: V = [clean(used.reduce((a, v) => a + v[0], 0)), clean(used.reduce((a, v) => a + v[1], 0))];
  add('Add all the across parts', `${used.map((v) => pn(v[0])).join(' + ')} ${eqn(sum[0])}`, undefined, 'x');
  add('Add all the up parts', `${used.map((v) => pn(v[1])).join(' + ')} ${eqn(sum[1])}`, undefined, 'x');
  const m = len(sum);
  const zero = m < 1e-9;
  const t = zero ? 0 : dirOf(sum);
  if (!zero) add('Back to size and direction', `√{${pn(sum[0])}^2 + ${pn(sum[1])}^2} ${eqn(m)},   θ = ${n(t)}°`, sum[0] < 0 ? 'It points left, so 180° was added to what the calculator gives.' : undefined, 'm');
  const answer = zero ? '0' : `${n(m)} "at" ${n(Number(t.toFixed(2)))}°`;
  const first = (raw.some((r) => !/^[(<⟨[]/.test(r.trim())));
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${raw.map((r) => r.trim()).join(minus ? ' minus ' : ' + ')}`, caption: zero ? 'They cancel out completely.' : `That’s ${compass(t)}.`,
    details: [{ label: 'As parts', value: vm(sum) }],
    figure: <Arrows label="The vectors tip to tail, and their total" list={used.map((v, j) => ({ v, name: minus && j ? '−B' : 'ABCDEF'[j] }))} chain />,
    things: tipToTail(used, sum, (j) => (minus && j ? '−B' : 'ABCDEF'[j])),
    quantities: [{ key: 'x', label: 'x part', symbol: 'x', value: sum[0] }, { key: 'y', label: 'y part', symbol: 'y', value: sum[1] }, { key: 'm', label: 'Size', symbol: 'R', value: m }],
    asks: [
      ...(first ? [askNum({ id: 'split', teach: 'You can’t just add the sizes, because the arrows point different ways. First split each one: across is size × cos, up is size × sin.', prompt: `What’s the across part of ${raw[0].trim()}?`, answer: vs[0][0], why: `It’s ${plain(vm(vs[0]))}.`, after: `"A" = ${vm(vs[0])}` })] : []),
      askNum({ id: 'x', teach: 'Across parts add to across parts, and up to up. They never mix.', prompt: 'What’s the total across?', context: used.map((v, j) => `"${'ABCDEF'[j]}" = ${vm(v)}`).join(',  '), answer: sum[0], why: `${used.map((v) => np(v[0])).join(' + ')}.`, after: vm(sum) }),
      ...(zero ? [] : [askNum({ id: 'm', teach: 'Now put the two totals back together with Pythagoras.', prompt: 'How long is the total?', answer: m, slip: [[used.reduce((a, v) => a + len(v), 0), 'That’s the sizes added. They only add like that when they all point the same way.']], why: `√(${np(sum[0])}² + ${np(sum[1])}²).`, after: answer })]),
    ],
    guide: { goal: minus ? 'Find A − B.' : 'Find the single arrow that does the same job as all of them.', idea: 'Put the arrows **tip to tail**: the total goes straight from the first tail to the last tip. To get numbers, add the across parts and the up parts separately.', plan: ['Split each into across and up.', 'Add the acrosses. Add the ups.', 'Pythagoras for the size, tan⁻¹ for the direction.'], watch: ['3 + 4 can be anything from 1 to 7, depending on the directions.', 'Left and down are negative.'], check: 'Sketch them tip to tail. Does the total point the right way?' },
  };
}

function products(i: Inputs): KitOk {
  const [a, b] = [readVec(text(i, 'a', 'Type the first vector, like (3, 4).'), 'a'), readVec(text(i, 'b', 'Type the second vector, like (5, −2).'), 'b')];
  const three = Math.max(a.length, b.length) === 3;
  if (three) for (const v of [a, b]) while (v.length < 3) v.push(0);
  const [A, B] = [len(a), len(b)];
  if (!A || !B) fail('One of them has no length, so there’s no angle to find.', A ? 'b' : 'a');
  const { steps, add } = stepList();
  const dot = clean(a.reduce((s, c, j) => s + c * b[j], 0));
  const cos = Math.max(-1, Math.min(1, dot / (A * B)));
  const ang = Math.acos(cos) * DEG;
  add('Dot product: multiply matching parts, then add', `${a.map((c, j) => `${pn(c)} · ${pn(b[j])}`).join(' + ')} ${eqn(dot)}`, undefined, 'dot');
  add('Both sizes', `|a| = √{${n(A * A)}} ${eqn(A)},   |b| = √{${n(B * B)}} ${eqn(B)}`);
  add('The angle between: dot over both sizes', `cos θ = {${n(dot)}/${n(A)} · ${n(B)}} ${eqn(cos)}  →  θ ${eqn(ang)}°`, dot === 0 ? 'A dot product of 0 means a right angle.' : undefined, 'ang');
  const cross = three ? [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map(clean) : [0, 0, clean(a[0] * b[1] - a[1] * b[0])];
  if (three) add('Cross product: a vector at right angles to both', `a × b = ${vm(cross)}`, 'For each part, cover its column and cross-multiply the other two.', 'cross');
  const answer = `a · b ${eqn(dot)},  θ ${eqn(Number(ang.toFixed(2)))}°`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${plain(vm(a))} and ${plain(vm(b))}`,
    caption: Math.abs(dot) < 1e-9 ? 'They’re at right angles.' : ang < 1e-6 ? 'They point exactly the same way.' : ang > 180 - 1e-6 ? 'They point exactly opposite ways.' : dot > 0 ? 'Positive: they point roughly the same way.' : 'Negative: they point roughly opposite ways.',
    details: [{ label: three ? 'Cross product' : 'Size of the cross product', value: three ? vm(cross) : n(Math.abs(cross[2])) }, { label: 'Area of their parallelogram', value: n(len(cross)) }, { label: 'Shadow of a on b', value: n(dot / B) }],
    figure: three ? undefined : <Arrows label="The two vectors from the same point" list={[{ v: a as V, name: 'a' }, { v: b as V, name: 'b' }]} />,
    things: three ? undefined : [{ kind: 'shape', shape: 'arrow', key: 'a', label: 'a', at: [[0, 0], [a[0], a[1]]], names: ['', 'a'] }, { kind: 'shape', shape: 'arrow', key: 'b', label: 'b', at: [[0, 0], [b[0], b[1]]], names: ['', 'b'] }],
    quantities: [{ key: 'dot', label: 'Dot product', symbol: 'a·b', value: dot }, { key: 'ang', label: 'Angle between', symbol: 'θ', value: ang, unit: '°' }],
    asks: [
      askNum({ id: 'dot', teach: 'The **dot product** multiplies matching parts and adds them up. The answer is a plain number, not an arrow.', prompt: 'What’s a · b?', context: `a = ${vm(a)},  b = ${vm(b)}`, answer: dot, why: `${a.map((c, j) => `${np(c)} × ${np(b[j])}`).join(' + ')}.`, after: `a · b ${eqn(dot)}` }),
      askNum({ id: 'ang', teach: 'It’s also $|a||b| cos θ$. So divide by both sizes, and take cos⁻¹.', prompt: 'What’s the angle between them, in degrees?', answer: ang, places: 1, why: `cos θ = ${np(Number(cos.toFixed(4)))}.`, after: `θ ${eqn(ang)}°` }),
      ...(three ? [askPick({ id: 'cross', teach: 'The **cross product** is an arrow at right angles to both. Its size is the area of their parallelogram.', prompt: 'Which one is a × b?', options: [plain(vm(cross)), plain(vm(cross.map((c) => clean(-c)))), plain(vm([cross[0], clean(-cross[1]) || 1, cross[2]]))].filter((o, j, z) => z.indexOf(o) === j), why: 'Its dot product with each of them is 0.', after: `a × b = ${vm(cross)}` })] : []),
    ],
    guide: { goal: 'Multiply two vectors, and find the angle between them.', idea: 'The dot product measures how much two arrows **agree**: big when they point the same way, 0 at right angles, negative when they’re opposed. Work done by a force is a dot product.', plan: ['Multiply matching parts and add.', 'Find both sizes.', 'cos θ = dot ÷ (size × size).'], watch: ['The dot product is a number. The cross product is a vector.', 'a × b points the opposite way to b × a.'], check: 'If the dot product is 0, the arrows should look square in the picture.' },
  };
}

const TONES: Tone[] = ['accent', 'coral', 'ink', 'accent', 'coral', 'ink'];
function Arrows({ list, parts: split, chain, label }: { list: { v: V; name: string }[]; parts?: boolean; chain?: boolean; label: string }) {
  let at: V = [0, 0];
  const arrows: { from: V; to: V; tone: Tone; label?: string; dash?: boolean }[] = [];
  list.forEach(({ v, name }, j) => {
    const to: V = [at[0] + v[0], at[1] + v[1]];
    arrows.push({ from: at, to, tone: TONES[j], label: name });
    if (chain) at = to;
  });
  if (chain && len(at) > 1e-9) arrows.push({ from: [0, 0], to: at, tone: 'green', label: 'total' });
  if (split) { const [x, y] = list[0].v; arrows.unshift({ from: [0, 0], to: [x, 0], tone: 'coral', label: np(x), dash: true }, { from: [x, 0], to: [x, y], tone: 'green', label: np(y), dash: true }); }
  const xs = [0, ...arrows.map((a) => a.to[0])];
  const ys = [0, ...arrows.map((a) => a.to[1])];
  const pad = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-6) * 0.16;
  return <Plot label={label} square w={300} h={220} x={[Math.min(...xs) - pad, Math.max(...xs) + pad]} y={[Math.min(...ys) - pad, Math.max(...ys) + pad]} arrows={arrows} />;
}
function Live({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  if (choiceOf(FROM, i) !== 'polar') return null;
  const t = Number((i.t ?? '').replace('−', '-').replace('°', ''));
  return <Dial label="Direction" value={has(i, 't') && Number.isFinite(t) ? ((t % 360) + 360) % 360 : 0} onChange={(v) => set({ t: String(v) })} />;
}
const readsList = (v: string) => { try { const l = splitList(v).map((r) => readVec(r, 'vs')); return l.length ? l.map((q, j) => `"${'ABCDEFGH'[j]}" ${vm(q)}`).join(',  ') : null; } catch { return null; } };
const reads1 = (v: string) => { try { return vm(readVec(v, 'a')); } catch { return null; } };
const kit: KitDef = {
  modes: [
    { id: 'parts', label: 'Parts', title: 'Size and direction ↔ across and up', fields: (i) => [FROM, ...(choiceOf(FROM, i) === 'polar' ? [{ kind: 'num', key: 'm', label: 'Size', placeholder: '10' }, { kind: 'num', key: 't', label: 'Angle', placeholder: '30', suffix: '°' }] : [{ kind: 'num', key: 'x', label: 'x (across)', placeholder: '3' }, { kind: 'num', key: 'y', label: 'y (up)', placeholder: '−4' }]) as KitField[]], live: (i, set) => <Live i={i} set={set} />, solve: parts, examples: [{ c_from: 'polar', m: '10', t: '30' }, { c_from: 'xy', x: '-3', y: '4' }, { c_from: 'polar', m: '25', t: '217' }], make: (r, cur): Inputs => (cur.c_from === 'xy' ? { c_from: 'xy', x: String(pick(r, [-8, -6, -5, -3, 3, 5, 6, 8])), y: String(pick(r, [-12, -8, -6, -4, 4, 6, 8, 12])) } : { c_from: 'polar', m: String(int(r, 3, 50)), t: String(int(r, 1, 35) * 10) }) },
    { id: 'add', label: 'Add', title: 'The total of several vectors', fields: [OP, { kind: 'expr', key: 'vs', label: 'Vectors', wants: 'vectors', placeholder: '5 at 30°, 8 at 120°', hint: 'Also (3, −4), 3i − 4j, 5 km east, or 8 at 20° north of west.', reads: readsList }], solve: total, examples: [{ c_op: '+', vs: '5 at 30°, 8 at 120°' }, { c_op: '+', vs: '(3, 4), (−1, 2), (5, −3)' }, { c_op: '+', vs: '30 km east, 40 km north' }, { c_op: '-', vs: '6 at 0°, 6 at 60°' }], make: (r, cur): Inputs => ({ c_op: cur.c_op || '+', vs: Array.from({ length: cur.c_op === '-' ? 2 : int(r, 2, 3) }, () => `${int(r, 2, 15)} at ${int(r, 0, 23) * 15}°`).join(', ') }) },
    { id: 'dot', label: 'Products', title: 'Dot product, cross product, angle between', fields: [{ kind: 'expr', key: 'a', label: 'a', wants: 'vector', placeholder: '(3, 4)', reads: reads1 }, { kind: 'expr', key: 'b', label: 'b', wants: 'vector', placeholder: '(5, −2)', reads: reads1 }], solve: products, examples: [{ a: '(3, 4)', b: '(5, −2)' }, { a: '(1, 2, 3)', b: '(4, −5, 6)' }, { a: '(2, 3)', b: '(−3, 2)' }], make: (r, cur): Inputs => { const k = (cur.a ?? '').split(',').length === 3 ? 3 : 2; const v = () => { const c = Array.from({ length: k }, () => int(r, -6, 7)); if (!c.some(Boolean)) c[0] = 2; return `(${c.join(', ')})`.replace(/-/g, '−'); }; return { a: v(), b: v() }; } },
  ],
  khan: [khan('unit', 'Vectors', 'https://www.khanacademy.org/math/precalculus/x9e81a4f98389efdf:vectors')],
};
export default kit;
