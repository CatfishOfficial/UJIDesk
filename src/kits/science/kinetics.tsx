import { dataList } from '../../links/sets';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { parseNumberList } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, Stack } from '../figures';
import { Chips } from '../toys';
import { plain } from '../math/geo';
import { fromKelvin, kelvin, KELVIN, unitBox, unitIn } from './chem';

/** How fast reactions go: rate laws from experiments, concentration over time, which order, and temperature. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const opts = (ids: string[]) => ids.map((id) => ({ id, label: id }));
const B = (key: string, label: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, optional, placeholder });
const s3 = (v: number) => Number(v.toPrecision(3));
/** M^(1 − n)/time, the way it's said for each order. */
const kUnit = (order: number): Markup => { const p = order - 1; return Math.abs(p) < 1e-9 ? '"1/time"' : p < 0 ? (p === -1 ? '"M/time"' : `"M"^{${n(-p)}} "/time"`) : p === 1 ? '"1/(M·time)"' : `"1/(M"^{${n(p)}}"·time)"`; };
const ORD = ['zero', 'first', 'second', 'third'];
const ordWord = (v: number) => (Number.isInteger(v) && ORD[v] ? `${ORD[v]} order` : `order ${np(v)}`);

// ─── Rate law from experiments ─────────────────────────────────────────

const ROWS: Choice = { kind: 'choice', key: 'c_rows', label: 'Experiments', options: opts(['2', '3', '4', '5']) };
const COLS: Choice = { kind: 'choice', key: 'c_cols', label: 'Reactants', options: opts(['1', '2', '3']) };
const NAMES = ['A', 'B', 'C'];
const conc = (j: number): Markup => `"[${NAMES[j]}]"`;
/** Reads "0.1 0.1 2e-3; …": rates are often written with a power of ten. */
function table(src: string, rows: number, cols: number): number[][] {
  const lines = src.split(';').map((l) => l.trim().split(/[\s,]+/));
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
    const cell = (lines[r]?.[c] ?? '').replace(/[−–]/g, '-').replace(/[x×*]10\^?/i, 'e');
    if (!cell || cell === '_') fail('Fill in every number in the table.', 't');
    const v = Number(cell);
    if (!Number.isFinite(v)) fail(`“${cell}” isn’t a number. Small ones can be typed like 2e-3.`, 't');
    if (v <= 0) fail('Everything in the table has to be more than 0.', 't');
    return v;
  }));
}
function rates(i: Inputs): KitOk {
  const [R, C] = [Number(choiceOf(ROWS, i)), Number(choiceOf(COLS, i))];
  const T = table(text(i, 't', 'Fill in the table.'), R, C + 1);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const order: (number | null)[] = Array(C).fill(null);
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-9 * Math.max(a, b);
  for (let turn = 0; turn < C; turn++) {
    let best: { j: number; a: number; b: number; other: number[] } | null = null;
    for (let j = 0; j < C; j++) if (order[j] === null) for (let a = 0; a < R; a++) for (let b = 0; b < R; b++) {
      if (T[a][j] >= T[b][j] || same(T[a][j], T[b][j])) continue;
      const other = NAMES.slice(0, C).map((_, k) => k).filter((k) => k !== j && !same(T[a][k], T[b][k]));
      if (other.some((k) => order[k] === null)) continue;
      if (!best || other.length < best.other.length) best = { j, a, b, other };
    }
    if (!best) { const j = order.indexOf(null); fail(`No two experiments change [${NAMES[j]}] on its own, so its order can’t be worked out from these.`, 't'); }
    const { j, a, b, other } = best!;
    const cr = T[b][j] / T[a][j];
    let rr = T[b][C] / T[a][C];
    const known = other.map((k) => ({ k, f: (T[b][k] / T[a][k]) ** order[k]! }));
    const left = known.reduce((v, o) => v / o.f, rr);
    const raw = Math.log(left) / Math.log(cr);
    const near = Math.round(raw * 2) / 2;
    const m = Math.abs(raw - near) < 0.12 ? near : Number(raw.toFixed(2));
    order[j] = m || 0;
    const N = NAMES[j];
    const id = `o${N}`;
    if (known.length) add(`Compare experiments ${a + 1} and ${b + 1} for [${N}]`, `"rate" × ${n(s3(rr))},  ${known.map((o) => `${conc(o.k)} "explains" × ${n(s3(o.f))}`).join(',  ')}`, `Something else changed too, but its order is known. What’s left is × ${np(s3(left))}.`, id);
    else add(`Compare experiments ${a + 1} and ${b + 1} for [${N}]`, `${conc(j)} × ${n(s3(cr))},  "rate" × ${n(s3(rr))}`, C > 1 ? `Only [${N}] changes between them, so it’s the one to blame.` : undefined, id);
    rr = left;
    add(`The order in ${N}`, `${n(s3(cr))}^m = ${n(s3(rr))}  →  m = ${n(m)}`, m === 0 ? `The rate doesn’t care about [${N}].` : m === 1 ? 'The rate changes by the same factor.' : m === 2 ? 'The rate changes by the factor squared.' : undefined, id);
    asks.push(askNum({ id, teach: `Look for two experiments where **only [${N}]** changes. Then ask: when [${N}] is multiplied by ${np(s3(cr))}, what happens to the rate?`, prompt: `From experiments ${a + 1} and ${b + 1}, [${N}] × ${np(s3(cr))} makes the rate × ${np(s3(rr))}. What’s the order in ${N}?`, context: `${n(s3(cr))}^m = ${n(s3(rr))}`, answer: m, slip: [[rr, 'That’s how much the rate changes. Which power of the concentration change gives that?']], why: `${np(s3(cr))} to the power ${np(m)} is ${np(s3(rr))}.`, after: `m = ${n(m)}` }));
  }
  const ord = order as number[];
  const ks = T.map((row) => row[C] / ord.reduce((p, m, j) => p * row[j] ** m, 1));
  const k = ks.reduce((a, b) => a + b, 0) / R;
  const clean = Math.max(...ks) / Math.min(...ks) < 1.0001;
  const K = clean ? ks[0] : s3(k);
  const total = ord.reduce((a, b) => a + b, 0);
  const law = ord.map((m, j) => (m === 0 ? '' : m === 1 ? conc(j) : `${conc(j)}^{${n(m)}}`)).join('');
  const r0 = T[0];
  const under = ord.map((m, j) => (m === 0 ? '' : m === 1 ? `(${n(r0[j])})` : `(${n(r0[j])})^{${n(m)}}`)).join('');
  add('Put experiment 1 in to get k', under ? `k = {${n(r0[C])}/${under}} ${eqn(ks[0])}` : `k = ${n(r0[C])}`, clean ? 'Any row gives the same k.' : `Each row gives a slightly different k, so take the average: ${np(K)}.`, 'k');
  asks.push(askNum({ id: 'k', teach: 'With the orders known, only **k** is missing. Put one whole experiment into the rate law.', prompt: 'What’s k?', context: `${n(r0[C])} = k${under ? ` · ${under}` : ''}`, answer: ks[0], why: 'Divide the rate by the concentrations with their powers.', after: `k ${eqn(ks[0])}` }));
  const answer = `"rate" = ${n(K)}${/×/.test(n(K)) && law ? ' · ' : ''}${law}`;
  add('The rate law', answer);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Rate law from ${R} experiments`, caption: `${ord.map((m, j) => `${ordWord(m)} in ${NAMES[j]}`).join(', ')}.`.replace(/^./, (c) => c.toUpperCase()),
    details: [{ label: 'Overall order', value: n(total) }, { label: 'k', value: `${n(K)}  ${kUnit(total)}` }],
    figure: <Factors key={i.t} order={ord} />, quantities: [{ key: 'k', label: 'Rate constant', symbol: 'k', value: K }, { key: 'm', label: 'Overall order', symbol: 'm', value: total }],
    asks,
    guide: { goal: 'Find how the rate depends on each reactant.', idea: 'Change one thing at a time. If **doubling** a reactant doubles the rate, it’s first order. If it makes it 4 times faster, second. If nothing happens, zero.', plan: ['Find two rows where only one concentration changes.', 'Compare: how many times bigger is it, and how many times faster is the rate?', 'Do that for each reactant.', 'Put one row in to get k.'], watch: ['The orders come from the **experiments**, not from the numbers in the balanced equation.', 'k has odd-looking units that depend on the order.'], check: 'Try your law on a row you didn’t use.' },
  };
}
/** Pick how much more of one reactant, and see the rate jump. */
function Factors({ order }: { order: number[] }) {
  const [f, setF] = useState<string[]>(order.map((_, j) => (j === 0 ? '2' : '1')));
  const r = order.reduce((p, m, j) => p * Number(f[j]) ** m, 1);
  const bars = Math.min(9, r);
  return (
    <Stack>
      {order.map((m, j) => (
        <div key={j} className="kit-pickrow"><span>{`[${NAMES[j]}]`}</span><Chips label={`Times as much ${NAMES[j]}`} value={f[j]} options={['1', '2', '3'].map((id) => ({ id, label: `× ${id}` }))} onChange={(v) => setF(f.map((x, k) => (k === j ? v : x)))} /><small>{ordWord(m)}</small></div>
      ))}
      <div className="kit-pickrow is-out"><span>rate</span><div className="kit-speed" role="img" aria-label={`Rate times ${np(s3(r))}`}><i style={{ width: `${(100 * bars) / 9}%` }} /></div><b>{`× ${np(s3(r))}`}</b></div>
    </Stack>
  );
}

// ─── Concentration over time ───────────────────────────────────────────

const ORDER: Choice = { kind: 'choice', key: 'c_ord', label: 'Order', options: [{ id: '1', label: 'first' }, { id: '2', label: 'second' }, { id: '0', label: 'zero' }] };
const KNOW: Choice = { kind: 'choice', key: 'c_know', label: 'Speed given as', options: [{ id: 'k', label: 'k' }, { id: 'half', label: 'half-life' }] };
const at = (o: string, A0: number, k: number, t: number) => (o === '0' ? Math.max(0, A0 - k * t) : o === '1' ? A0 * Math.exp(-k * t) : 1 / (1 / A0 + k * t));
const halfOf = (o: string, A0: number, k: number) => (o === '0' ? A0 / (2 * k) : o === '1' ? Math.LN2 / k : 1 / (k * A0));
const LAW: Record<string, Markup> = { 0: '"[A]" = "[A]"_0 - kt', 1: 'ln "[A]" = ln "[A]"_0 - kt', 2: '{1/"[A]"} = {1/"[A]"_0} + kt' };
const HALF: Record<string, Markup> = { 0: '{"[A]"_0/2k}', 1: '{ln 2/k}', 2: '{1/k"[A]"_0}' };

function Curves({ o, A0, k, t, data }: { o: string; A0: number; k: number; t?: number; data?: [number, number][] }) {
  const [v, setV] = useState<'0' | '1' | '2'>(data ? (o as '0') : '0');
  const g = v === '0' ? (a: number) => a : v === '1' ? Math.log : (a: number) => 1 / a;
  const h = halfOf(o, A0, k);
  const end = data ? Math.max(...data.map((d) => d[0])) * 1.08 : Math.max((t ?? 0) * 1.25, o === '0' ? A0 / k : 3.4 * h);
  const stop = o === '0' ? A0 / k : Infinity;
  const f = (x: number) => (x > stop ? (v === '0' ? 0 : NaN) : g(at(o, A0, k, x)));
  const names = { 0: '[A]', 1: 'ln [A]', 2: '1/[A]' };
  const marks = v === '0' && !data ? [1, 2, 3].slice(0, o === '1' ? 3 : 1).map((q) => ({ x: q * h, y: A0 / 2 ** q, label: q === 1 ? 'half left' : '', open: true })) : [];
  const ys = (data ? data.map((d) => g(d[1])) : [f(0), f(Math.min(end, stop * 0.97))]).filter(Number.isFinite);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const pad = (hi - lo) * 0.14 || 1;
  return (
    <Stack>
      <Chips label="What to graph" value={v} options={(['0', '1', '2'] as const).map((id) => ({ id, label: names[id] }))} onChange={setV} />
      <Plot label={`${names[v]} over time`} x={[-end * 0.05, end]} y={v === '0' ? [-hi * 0.09, hi * 1.14] : [lo - pad, hi + pad]} curves={[{ f, from: 0 }]} points={data ? data.map(([x, a]) => ({ x, y: g(a), tone: 'coral' as const })) : [...marks, ...(t !== undefined && Number.isFinite(f(t)) ? [{ x: t, y: f(t), tone: 'coral' as const, label: v === '0' ? np(s3(f(t))) : '' }] : [])]} xName="time" yName={names[v]} />
      <p className="kit-note">{v === o ? `Straight: that’s how you know it’s ${ORD[Number(o)]} order.` : 'Curved. Try the others to find the straight one.'}</p>
    </Stack>
  );
}
function overTime(i: Inputs): KitOk {
  const o = choiceOf(ORDER, i);
  const half = choiceOf(KNOW, i) === 'half';
  const K = half ? 'h' : 'k';
  const keys = ['a0', K, 't', 'a'] as const;
  const gaps = keys.filter((q) => !has(i, q));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in three of the four, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'a');
  const w = gaps[0];
  const g = (q: string, what: string) => (q === w ? NaN : num(i, q, what, { above: 0 }));
  let [A0, h, t, A] = [g('a0', 'the starting concentration'), g(K, half ? 'the half-life' : 'k'), w === 't' ? NaN : num(i, 't', 'the time', { min: 0 }), g('a', 'the concentration at the end')];
  let k = half ? (o === '1' ? Math.LN2 / h : o === '0' ? A0 / (2 * h) : 1 / (h * A0)) : h;
  if (w !== 'a0' && w !== 'a' && A >= A0) fail('The reactant gets used up, so there should be less at the end.', 'a');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (half && w === 'a0' && o !== '1') fail('For this order the half-life depends on the starting amount, so give k instead.', 'a0');
  if (half && w !== 'h') {
    add('Get k from the half-life', `t_{½} = ${HALF[o]}  →  k ${eqn(k)}`, o === '1' ? 'For first order, the half-life never changes.' : 'This one depends on how much you start with.', 'k');
    asks.push(askNum({ id: 'k', teach: `For ${ORD[Number(o)]} order, the half-life is ${plain(HALF[o])}. Turn it around to get k.`, prompt: 'What’s k?', answer: k, why: o === '1' ? 'ln 2 ÷ the half-life.' : 'Swap k and the half-life.', after: `k ${eqn(k)}` }));
  }
  add(`The ${ORD[Number(o)]}-order law`, LAW[o], undefined, 'law');
  asks.unshift(askPick({ id: 'law', teach: 'Each order has its own equation for how much is left after a while.', prompt: `Which one is for ${ORD[Number(o)]} order?`, options: [plain(LAW[o]), ...['0', '1', '2'].filter((x) => x !== o).map((x) => plain(LAW[x]))], why: `${o === '0' ? 'It drops by the same amount each second.' : o === '1' ? 'It drops by the same fraction each second.' : 'One over the concentration goes up steadily.'}`, after: LAW[o] }));
  const L = (v: number) => n(Number(Math.log(v).toPrecision(4)));
  let val = 0; let sym: Markup = '"[A]"'; let name = ''; let last: Markup = '';
  if (w === 'a') {
    val = A = at(o, A0, k, t);
    if (o === '0' && A0 - k * t <= 0) fail(`It’s all used up by then: it runs out at t = ${np(s3(A0 / k))}.`, 't');
    name = 'Left at the end';
    last = o === '0' ? `"[A]" = ${n(A0)} - ${n(k)} · ${n(t)} ${eqn(A)}` : o === '1' ? `"[A]" = ${n(A0)} · e^{-${n(k * t)}} ${eqn(A)}` : `{1/"[A]"} = {1/${n(A0)}} + ${n(k * t)} ${eqn(1 / A)}`;
  } else if (w === 'a0') {
    if (o === '2' && 1 / A - k * t <= 0) fail('Nothing could have started high enough to leave that much. Check k and the time.', 'a');
    val = A0 = o === '0' ? A + k * t : o === '1' ? A * Math.exp(k * t) : 1 / (1 / A - k * t);
    sym = '"[A]"_0'; name = 'At the start';
    last = o === '0' ? `"[A]"_0 = ${n(A)} + ${n(k)} · ${n(t)} ${eqn(A0)}` : o === '1' ? `"[A]"_0 = ${n(A)} · e^{${n(k * t)}} ${eqn(A0)}` : `{1/"[A]"_0} = {1/${n(A)}} - ${n(k * t)} ${eqn(1 / A0)}`;
  } else {
    const kt = o === '0' ? A0 - A : o === '1' ? Math.log(A0 / A) : 1 / A - 1 / A0;
    const top = o === '0' ? `${n(A0)} - ${n(A)}` : o === '1' ? `ln ${n(A0)} - ln ${n(A)}` : `{1/${n(A)}} - {1/${n(A0)}}`;
    add('Put in what you know', `kt = ${top} ${eqn(kt)}`, o === '1' ? `ln ${np(A0)} is ${plain(L(A0))} and ln ${np(A)} is ${plain(L(A))}.` : undefined, 'kt');
    asks.push(askNum({ id: 'kt', teach: 'Move things around so **kt** is by itself.', prompt: 'What does kt come to?', context: `kt = ${top}`, answer: kt, why: o === '1' ? 'ln of the start, minus ln of the end.' : 'Take one from the other.', after: `kt ${eqn(kt)}` }));
    if (w === 't') { val = t = kt / k; sym = 't'; name = 'Time'; last = `t = {${n(kt)}/${n(k)}} ${eqn(t)}`; }
    else { if (!t) fail('The time has to be more than 0.', 't'); k = kt / t; if (half) { h = halfOf(o, A0, k); add('Then k', `k = {${n(kt)}/${n(t)}} ${eqn(k)}`); val = h; sym = 't_{½}'; name = 'Half-life'; last = `t_{½} = ${HALF[o]} ${eqn(h)}`; } else { val = k; sym = 'k'; name = 'Rate constant'; last = `k = {${n(kt)}/${n(t)}} ${eqn(k)}`; } }
  }
  add(w === 'a' || w === 'a0' ? 'Put in the numbers' : 'Solve', last, undefined, 'x');
  if ((w === 'a' || w === 'a0') && o === '2') add('Flip it over', `${sym} ${eqn(val)}`);
  const answer = `${sym} ${eqn(val)}`;
  asks.push(askNum({ id: 'x', teach: o === '1' && w === 'a' ? 'Undo the ln with e: [A] = [A]₀ · e^(−kt).' : 'Now put in the numbers and solve.', prompt: `What’s ${plain(sym)}?`, answer: val, why: plain(last), after: answer }));
  const hl = halfOf(o, A0, k);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `${ORD[Number(o)]}-order reaction`, caption: w === 't' || w === 'h' ? 'In whatever time unit k uses.' : w === 'k' ? `${name}, in ${plain(kUnit(Number(o)))}.` : `${name}. That’s ${np(s3((100 * A) / A0))}% of the start.`,
    details: [...(w === 'h' ? [] : [{ label: 'Half-life', value: n(s3(hl)) }]), { label: 'Half-lives gone by', value: o === '1' ? n(s3(t / hl)) : `${n(s3(Math.log2(A0 / A)))} "halvings"` }],
    figure: <Curves key={JSON.stringify(i)} o={o} A0={A0} k={k} t={t} />, quantities: [{ key: 'x', label: name, symbol: w === 'k' ? 'k' : w === 't' ? 't' : w === 'h' ? 't½' : '[A]', value: val }], asks,
    guide: { goal: 'Follow a concentration as the reaction runs.', idea: 'The order tells you the shape. **Zero**: a straight drop. **First**: half gone, then half of that, on a steady beat. **Second**: fast at first, then a long slow tail.', plan: ['Pick the equation for the order.', 'Put in the three numbers you have.', 'Solve for the last one.'], watch: ['Match the time units: k in 1/s needs seconds.', 'Only **first** order has a half-life that never changes.'], check: 'The end should be less than the start.' },
  };
}

// ─── Which order? ──────────────────────────────────────────────────────

const list = (i: Inputs, key: string, what: string) => { const r = parseNumberList(text(i, key, `Type ${what}, with commas between.`)); return r.ok ? r.values.map((v) => v.toNumber()) : fail(r.error, key); };
function line(xs: number[], ys: number[]) {
  const N = xs.length; const [mx, my] = [xs.reduce((a, b) => a + b, 0) / N, ys.reduce((a, b) => a + b, 0) / N];
  const [sxy, sxx, syy] = [xs.reduce((t, x, j) => t + (x - mx) * (ys[j] - my), 0), xs.reduce((t, x) => t + (x - mx) ** 2, 0), ys.reduce((t, y) => t + (y - my) ** 2, 0)];
  return { m: sxy / sxx, b: my - (sxy / sxx) * mx, r2: syy < 1e-15 ? 0 : (sxy * sxy) / (sxx * syy) };
}
function which(i: Inputs): KitOk {
  const [t, a] = [list(i, 'ts', 'the times'), list(i, 'as', 'the concentrations')];
  if (t.length !== a.length) fail(`There are ${t.length} times but ${a.length} concentrations.`, 'as');
  if (t.length < 3) fail('Give at least three points, or everything looks straight.', 'ts');
  if (a.some((v) => v <= 0)) fail('Concentrations have to be more than 0.', 'as');
  if (new Set(t).size !== t.length) fail('Each time should only be there once.', 'ts');
  const F = [(v: number) => v, Math.log, (v: number) => 1 / v];
  const names = ['[A]', 'ln [A]', '1/[A]'];
  const fits = F.map((f) => line(t, a.map(f)));
  const o = fits.reduce((b, f, j) => (f.r2 > fits[b].r2 + 1e-9 ? j : b), 0);
  const k = Math.abs(fits[o].m);
  if ((o === 2 ? fits[o].m : -fits[o].m) <= 0) fail('The concentration should go down as time goes on.', 'as');
  const A0 = o === 0 ? fits[0].b : o === 1 ? Math.exp(fits[1].b) : 1 / fits[2].b;
  const r = (v: number) => n(Number(v.toFixed(4)));
  const { steps, add } = stepList();
  add('Work out ln [A] and 1/[A] too', a.map((v, j) => `t = ${n(t[j])}: ${n(s3(Math.log(v)))}, ${n(s3(1 / v))}`).join(';  '), 'Each order makes a different one of these straight.', 'try');
  add('See which graph is straightest', names.map((q, j) => `"${q}:" r^2 = ${r(fits[j].r2)}`).join(',  '), 'r² is 1 for a perfectly straight line.', 'best');
  add('The slope is k', `${o === 2 ? 'k = "slope"' : 'k = -"slope"'} ${eqn(k)}`, o === 2 ? '1/[A] climbs, so the slope is k itself.' : 'The line goes down, so flip the sign.', 'k');
  const W = ORD[o]; const answer = `"${W} order,"  k ≈ ${n(s3(k))}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Order from ${t.length} readings`, caption: `${names[o]} against time is the straight one.`, details: [{ label: 'Half-life', value: n(s3(halfOf(String(o), A0, k))) }, { label: 'k is in', value: kUnit(o) }],
    figure: <Curves key={JSON.stringify(i)} o={String(o)} A0={A0} k={k} data={t.map((x, j) => [x, a[j]])} />, things: [dataList('data', 'The readings', [['Time', t, 't'], ['[A]', a, 'A']])], quantities: [{ key: 'k', label: 'Rate constant', symbol: 'k', value: k }],
    asks: [
      askNum({ id: 'try', teach: 'You can’t see the order from the numbers alone. Graph **[A]**, **ln [A]** and **1/[A]** against time: just one comes out straight.', prompt: `What’s ln [A] when t = ${np(t[1])}?`, calc: `ln(${a[1]})`, answer: Math.log(a[1]), why: `ln ${np(a[1])}.`, after: `ln ${n(a[1])} ${eqn(Math.log(a[1]))}` }),
      askPick({ id: 'best', teach: '[A] straight means zero order, ln [A] means first, 1/[A] means second.', prompt: `Here ${names[o]} is the straight one. So it’s…`, options: [`${W} order`, ...ORD.slice(0, 3).filter((x) => x !== W).map((x) => `${x} order`)], why: `${names[o]} goes with ${W} order.`, after: `"${W} order"` }),
      askNum({ id: 'k', teach: 'The steepness of the straight line is k.', prompt: `The slope is ${np(s3(fits[o].m))}. What’s k?`, answer: s3(k), why: 'k is always positive.', after: `k ≈ ${n(s3(k))}` }),
    ],
    guide: { goal: 'Find the order from readings over time.', idea: 'Zero order: **[A]** drops in a straight line. First: **ln [A]** does. Second: **1/[A]** climbs in one.', plan: ['Make two extra columns: ln [A] and 1/[A].', 'Graph all three against time.', 'The straight one gives the order, and its slope gives k.'], watch: ['A few early points can look straight for any order. Use the whole run.'], check: 'If the half-life stays the same all the way, it’s first order.' },
  };
}

// ─── Temperature ───────────────────────────────────────────────────────

const RK = 0.008314;
function arrhenius(i: Inputs): KitOk {
  const gaps = ['k1', 'T1', 'k2', 'T2', 'Ea'].filter((q) => !has(i, q));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in four of the five, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'k2');
  const w = gaps[0];
  let [T1, T2] = [kelvin(i, 'T1', 'the first temperature') ?? NaN, kelvin(i, 'T2', 'the second temperature') ?? NaN];
  const g = (q: string, what: string) => (q === w ? NaN : num(i, q, what, { above: 0 }));
  let [k1, k2, Ea] = [g('k1', 'the first k'), g('k2', 'the second k'), g('Ea', 'the activation energy')];
  if (T1 === T2) fail('The two temperatures have to be different.', 'T2');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (i.T1U !== 'K' || i.T2U !== 'K') add('Kelvin first', [w === 'T1' ? '' : `T_1 = ${n(T1)} "K"`, w === 'T2' ? '' : `T_2 = ${n(T2)} "K"`].filter(Boolean).join(',  '), 'Add 273.15 to °C.');
  add('Two temperatures, one formula', 'ln {k_2/k_1} = {E_a/R}({1/T_1} - {1/T_2})', 'R is 8.314 J/(mol·K), or 0.008314 kJ/(mol·K).', 'set');
  asks.push(askPick({ id: 'set', teach: 'Hotter particles hit harder, so more of them get over the **activation energy**. That makes k bigger, by a lot.', prompt: 'If the temperature goes up, k…', options: ['goes up', 'goes down', 'stays the same'], why: 'More collisions have enough energy.', after: 'ln {k_2/k_1} = {E_a/R}({1/T_1} - {1/T_2})' }));
  let val = 0; let sym: Markup = 'k_2'; let unit = ''; let last: Markup = '';
  if (w === 'T1' || w === 'T2') {
    const L = Math.log(k2 / k1);
    const inv = w === 'T2' ? 1 / T1 - (L * RK) / Ea : 1 / T2 + (L * RK) / Ea;
    if (inv <= 0) fail('No temperature is hot enough to do that. Check the two k’s and Eₐ.', w === 'T2' ? 'k2' : 'k1');
    add('The left side', `ln {${n(k2)}/${n(k1)}} ${eqn(L)}`, undefined, 'a');
    const TT = 1 / inv;
    if (w === 'T2') T2 = TT; else T1 = TT;
    last = `{1/${w === 'T2' ? 'T_2' : 'T_1'}} = {1/${n(w === 'T2' ? T1 : T2)}} ${w === 'T2' ? '-' : '+'} {${n(L)} · 0.008314/${n(Ea)}} ${eqn(inv)}`;
    asks.push(askNum({ id: 'a', teach: 'Start with the side that has only numbers.', prompt: 'What’s ln(k₂/k₁)?', calc: `ln(${k2}/${k1})`, answer: L, why: 'Divide, then take ln.', after: `ln {k_2/k_1} ${eqn(L)}` }));
    const u = unitIn(i, w, KELVIN);
    val = fromKelvin(TT, u); sym = w === 'T2' ? 'T_2' : 'T_1'; unit = u;
  } else {
    const D = 1 / T1 - 1 / T2;
    add('The bracket', `{1/${n(T1)}} - {1/${n(T2)}} ${eqn(D, 1e-15)}`, 'Keep plenty of digits: these are almost the same.', 'a');
    asks.push(askNum({ id: 'a', teach: 'Do the bracket first, and keep all the digits.', prompt: 'What’s 1/T₁ − 1/T₂?', calc: `1/${T1}-1/${T2}`, answer: D, why: 'One over each, then subtract.', after: `{1/T_1} - {1/T_2} ≈ ${n(D, 4, 1e-15)}` }));
    if (w === 'Ea') {
      const L = Math.log(k2 / k1);
      Ea = (L * RK) / D;
      if (Ea <= 0) fail('The hotter one should have the bigger k. Check they’re matched up right.', 'k2');
      last = `E_a = {0.008314 · ln(${n(k2)} ÷ ${n(k1)})/${n(D, 4, 1e-15)}} ${eqn(Ea)} "kJ/mol"`; val = Ea; sym = 'E_a'; unit = 'kJ/mol';
    } else {
      const e = (Ea / RK) * D;
      add('The whole right side', `{${n(Ea)}/0.008314} · ${n(D, 4, 1e-15)} ${eqn(e)}`);
      val = w === 'k2' ? (k2 = k1 * Math.exp(e)) : (k1 = k2 / Math.exp(e));
      last = w === 'k2' ? `k_2 = ${n(k1)} · e^{${n(e)}} ${eqn(k2)}` : `k_1 = {${n(k2)}/e^{${n(e)}}} ${eqn(k1)}`; sym = w === 'k2' ? 'k_2' : 'k_1';
    }
  }
  add('Solve', last, undefined, 'x');
  const answer = `${sym} ${eqn(val)}${unit ? ` "${unit}"` : ''}`;
  if (w.startsWith('T')) add('Flip it', answer);
  asks.push(askNum({ id: 'x', teach: w[0] === 'k' ? 'Undo the ln with e.' : 'Get the unknown alone.', prompt: `What’s ${plain(sym)}${unit ? `, in ${unit}` : ''}?`, answer: val, why: plain(last), after: answer }));
  const [lo, hi] = [Math.min(T1, T2), Math.max(T1, T2)];
  const f = (x: number) => k1 * Math.exp((Ea / RK) * (1 / T1 - 1 / x));
  const span = hi - lo;
  const times = Math.max(k1, k2) / Math.min(k1, k2);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: 'Rate and temperature', caption: `${np(s3(span))} degrees hotter makes it ${np(s3(times))} times as fast.`, details: [{ label: 'Faster for every 10 degrees by', value: `× ${n(s3(times ** (10 / span)))}` }],
    figure: <Plot label="The rate constant climbing with temperature" x={[lo - span * 0.4, hi + span * 0.25]} y={[-f(hi) * 0.08, f(hi + span * 0.25)]} numbers={f(hi) >= 0.01 && f(hi) < 1e5} curves={[{ f }]} points={[{ x: T1, y: k1, label: 'k₁' }, { x: T2, y: k2, label: 'k₂', tone: 'coral' }]} xName="temperature (K)" yName="k" />,
    quantities: [{ key: 'x', label: plain(sym), symbol: w, value: w.startsWith('T') ? (w === 'T1' ? T1 : T2) : val, unit: w.startsWith('T') ? 'K' : unit || undefined }], asks,
    guide: { goal: 'See how temperature changes the speed.', idea: 'To react, particles have to hit hard enough to get over a hill: the **activation energy**. A little extra heat gets a lot more of them over.', plan: ['Turn both temperatures into kelvin.', 'Work out 1/T₁ − 1/T₂.', 'Put it in and solve.'], watch: ['Eₐ in kJ needs R = 0.008314. In J it’s 8.314.', 'The bigger k belongs to the hotter temperature.'], check: 'Often, 10 degrees hotter makes it about twice as fast.' },
  };
}

const S = String;
const four = (label: string, key: string) => B(key, label, true);
const kit: KitDef = {
  modes: [
    { id: 'rates', label: 'Rate law', title: 'Rate law from a table of experiments', solve: rates, fields: (i) => { const C = Number(choiceOf(COLS, i)); return [ROWS, COLS, { kind: 'grid', key: 't', label: `${NAMES.slice(0, C).map((x) => `[${x}]`).join(', ')}, then the rate`, rows: Number(choiceOf(ROWS, i)), cols: C + 1 }]; }, examples: [{ c_rows: '3', c_cols: '2', t: '0.1 0.1 0.002; 0.2 0.1 0.004; 0.2 0.2 0.016' }, { c_rows: '3', c_cols: '2', t: '0.1 0.1 4e-5; 0.1 0.2 4e-5; 0.2 0.1 16e-5' }, { c_rows: '4', c_cols: '3', t: '0.1 0.1 0.1 0.0008; 0.2 0.1 0.1 0.0016; 0.2 0.2 0.1 0.0032; 0.1 0.1 0.2 0.0032' }],
      make: (r, c) => { const [C, R] = [Number(c.c_cols || 2), Math.max(Number(c.c_rows || 3), Number(c.c_cols || 2) + 1)]; const o = Array.from({ length: C }, () => int(r, 0, 2)); if (!o.some(Boolean)) o[0] = 1; const k = pick(r, [2, 4, 5, 8, 0.5]); const rows = Array.from({ length: R }, (_, a) => Array.from({ length: C }, (_, j) => (a === j + 1 ? pick(r, [0.2, 0.3]) : a > C ? 0.2 : 0.1))); return { c_rows: S(R), c_cols: S(C), t: rows.map((x) => [...x, Number((k * x.reduce((p, v, j) => p * v ** o[j], 1)).toPrecision(4))].join(' ')).join('; ') }; } },
    { id: 'time', label: 'Over time', title: 'How much is left, or how long it takes', solve: overTime, fields: (i) => [ORDER, KNOW, four('Start [A]₀', 'a0'), choiceOf(KNOW, i) === 'half' ? four('Half-life', 'h') : four('k', 'k'), four('Time', 't'), four('Left [A]', 'a')], examples: [{ a0: '0.8', k: '0.05', t: '20' }, { c_ord: '2', a0: '0.5', k: '0.4', a: '0.1' }, { c_know: 'half', a0: '100', h: '12', a: '20' }, { c_ord: '0', a0: '0.6', k: '0.02', t: '10' }], make: (r, c): Inputs => { const [a0, o] = [pick(r, [0.2, 0.4, 0.5, 0.8, 1]), choiceOf(ORDER, c)]; if (choiceOf(KNOW, c) === 'half') return { a0: S(a0), h: S(int(r, 5, 40)), t: S(int(r, 3, 20)) }; const k = pick(r, [0.02, 0.05, 0.04, 0.03]); return o === '0' ? { a0: S(a0), k: '0.005', t: S(int(r, 5, 30)) } : { a0: S(a0), k: S(k), ...(r() < 0.5 ? { t: S(int(r, 10, 40)) } : { a: S(Number((a0 / pick(r, [2, 4, 5])).toPrecision(3))) }) }; } },
    { id: 'which', label: 'Which order?', title: 'Find the order from readings', solve: which, fields: [{ kind: 'expr', key: 'ts', label: 'Times', placeholder: '0, 10, 20, 30', wants: 'list' }, { kind: 'expr', key: 'as', label: '[A] at each time', placeholder: '1, 0.61, 0.37, 0.22', wants: 'list' }], examples: [{ ts: '0, 10, 20, 30, 40', as: '1, 0.607, 0.368, 0.223, 0.135' }, { ts: '0, 10, 20, 30, 40', as: '1, 0.5, 0.333, 0.25, 0.2' }, { ts: '0, 10, 20, 30, 40', as: '1, 0.8, 0.6, 0.4, 0.2' }], make: (r) => { const [o, a0, u] = [pick(r, ['0', '1', '2']), pick(r, [1, 0.8, 0.5]), pick(r, [5, 10, 20])]; const k = (o === '0' ? a0 * 0.2 : o === '1' ? pick(r, [0.3, 0.5]) : pick(r, [0.5, 1]) / a0) / u; const t = [0, 1, 2, 3, 4].map((j) => j * u); return { ts: t.join(', '), as: t.map((x) => Number(at(o, a0, k, x).toPrecision(3))).join(', ') }; } },
    { id: 'arr', label: 'Temperature', title: 'Activation energy and k at two temperatures', solve: arrhenius, fields: [four('k₁', 'k1'), unitBox('T1', 'T₁', KELVIN), four('k₂', 'k2'), unitBox('T2', 'T₂', KELVIN), { kind: 'num', key: 'Ea', label: 'Eₐ', optional: true, suffix: 'kJ/mol' }], examples: [{ k1: '0.01', T1: '300', k2: '0.04', T2: '320', T1U: 'K', T2U: 'K' }, { k1: '0.002', T1: '25', T1U: '°C', T2: '35', T2U: '°C', Ea: '50' }], make: (r) => ({ k1: S(pick(r, [0.002, 0.01, 0.05])), T1: S(int(r, 290, 310)), T1U: 'K', T2: S(int(r, 315, 350)), T2U: 'K', Ea: S(5 * int(r, 8, 20)) }) },
  ],
  khan: [khan('unit', 'AP Chemistry: Kinetics', 'https://www.khanacademy.org/science/ap-chemistry-beta/x2eef969c74e0d802:kinetics')],
};
export default kit;
