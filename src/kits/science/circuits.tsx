import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { useSmooth } from '../../components/ui/Smooth';
import { askNum, askPick, choiceOf, eqn, fail, int, khan, measure, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { MathGrid } from '../figures';
import { plain } from '../math/geo';
import { eng } from './sci';

/** DC circuits: Ohm's law and power, a network you build, two batteries (Kirchhoff), and the electricity bill. */

const V = ['V', 'mV', 'kV'];
const I = ['A', 'mA'];
const R = ['Ω', 'kΩ', 'MΩ'];
const P = ['W', 'mW', 'kW'];
const em = (v: number, unit: string): Markup => `${eng(v, unit).replace('−', '-').replace(/ (\S+)$/, ' "$1"')}`;

// ─── Ohm's law ─────────────────────────────────────────────────────────

type Q = 'V' | 'I' | 'R' | 'P';
const UNIT: Record<Q, string> = { V: 'V', I: 'A', R: 'Ω', P: 'W' };
const WORD: Record<Q, string> = { V: 'voltage', I: 'current', R: 'resistance', P: 'power' };
/** Each unknown from the two you know: the formula and the sum. */
const FROM: Record<string, [Q, Markup, (a: Record<Q, number>) => number, (a: Record<Q, number>) => Markup][]> = {
  VI: [['R', 'R = {V/I}', (a) => a.V / a.I, (a) => `{${n(a.V)}/${n(a.I)}}`], ['P', 'P = VI', (a) => a.V * a.I, (a) => `${n(a.V)} · ${n(a.I)}`]],
  VR: [['I', 'I = {V/R}', (a) => a.V / a.R, (a) => `{${n(a.V)}/${n(a.R)}}`], ['P', 'P = {V^2/R}', (a) => a.V ** 2 / a.R, (a) => `{${n(a.V)}^2/${n(a.R)}}`]],
  VP: [['I', 'I = {P/V}', (a) => a.P / a.V, (a) => `{${n(a.P)}/${n(a.V)}}`], ['R', 'R = {V^2/P}', (a) => a.V ** 2 / a.P, (a) => `{${n(a.V)}^2/${n(a.P)}}`]],
  IR: [['V', 'V = IR', (a) => a.I * a.R, (a) => `${n(a.I)} · ${n(a.R)}`], ['P', 'P = I^2R', (a) => a.I ** 2 * a.R, (a) => `${n(a.I)}^2 · ${n(a.R)}`]],
  IP: [['V', 'V = {P/I}', (a) => a.P / a.I, (a) => `{${n(a.P)}/${n(a.I)}}`], ['R', 'R = {P/I^2}', (a) => a.P / a.I ** 2, (a) => `{${n(a.P)}/${n(a.I)}^2}`]],
  RP: [['V', 'V = √{PR}', (a) => Math.sqrt(a.P * a.R), (a) => `√{${n(a.P)} · ${n(a.R)}}`], ['I', 'I = √{{P/R}}', (a) => Math.sqrt(a.P / a.R), (a) => `√{{${n(a.P)}/${n(a.R)}}}`]],
};
function ohm(i: Inputs): KitOk {
  const read = { V: measure(i, 'V', V, 'the voltage', { above: 0 }), I: measure(i, 'I', I, 'the current', { above: 0 }), R: measure(i, 'R', R, 'the resistance', { above: 0 }), P: measure(i, 'P', P, 'the power', { above: 0 }) };
  const known = (['V', 'I', 'R', 'P'] as Q[]).filter((k) => read[k] !== null);
  if (known.length < 2) fail('Fill in any two, and UJI finds the other two.', (['V', 'I', 'R', 'P'] as Q[]).find((k) => read[k] === null));
  if (known.length > 2) fail('Two is enough: leave the ones you want to find empty.', known[2]);
  const all = Object.fromEntries(known.map((k) => [k, read[k]])) as Record<Q, number>;
  const { steps, add } = stepList();
  add('What you know', known.map((k) => `${k} = ${n(all[k])} "${UNIT[k]}"`).join(',   '));
  const got = FROM[known.join('')];
  const asks: KitOk['asks'] = [];
  for (const [k, f, calc, sum] of got) {
    const [v, put] = [calc(all), sum(all)];
    add(`Find the ${WORD[k]}`, `${f} = ${put} ${eqn(v)} "${UNIT[k]}"`, undefined, k);
    asks.push(askNum({ id: k, teach: k === 'P' ? '**Power** is energy each second: $P = VI$. Swap in Ohm’s law and it’s also $I^2 R$ or $V^2/R$.' : '**Ohm’s law**: $V = IR$. Voltage pushes, resistance holds back, current is what gets through.', prompt: `What’s the ${WORD[k]}, in ${k === 'P' ? 'watts' : k === 'R' ? 'ohms' : k === 'V' ? 'volts' : 'amps'}?`, context: f, answer: v, why: `${plain(put)}.`, after: `${k} ${eqn(v)} "${UNIT[k]}"` }));
  }
  const full = { ...all, ...Object.fromEntries(got.map(([k, , calc]) => [k, calc(all)])) } as Record<Q, number>;
  const answer = got.map(([k]) => `${k} = ${em(full[k], UNIT[k])}`).join(',  ');
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Ohm’s law with ${known.map((k) => `${k} = ${eng(full[k], UNIT[k])}`).join(' and ')}`,
    figure: <Circuit net={{ t: 'r', v: full.R, id: 1 }} volts={full.V} amps={full.I} />,
    quantities: (['V', 'I', 'R', 'P'] as Q[]).map((k) => ({ key: k, label: WORD[k][0].toUpperCase() + WORD[k].slice(1), symbol: k, value: full[k], unit: UNIT[k] })), asks,
    guide: { goal: 'Find the two you don’t know from the two you do.', idea: 'Think of water in a hose. **Voltage** is the pressure, **current** is the flow, **resistance** is how narrow the hose is. $V = IR$.', plan: ['Write down the two you know, in V, A, Ω or W.', 'Pick the formula with those two in it.', 'Use $V = IR$ and $P = VI$ for everything.'], watch: ['mA is thousandths: 20 mA = 0.02 A.', 'Doubling the voltage gives 4 times the power.'], check: 'Multiply your V and I: it should match the power.' },
  };
}

// ─── A network of resistors ────────────────────────────────────────────

export type Net = { t: 'r'; v: number; id: number } | { t: 's' | 'p'; kids: Net[] };
/** Reads "4 + (6 || 3)": + is one after another, || is side by side (and goes first). */
export function readNet(src: string, key = 'net'): Net {
  const s = src.replace(/\bparallel(?: with| to)?\b|\/\/|∥|\|\|/gi, '|').replace(/\bseries(?: with)?\b|\band\b/gi, '+').replace(/ohms?|Ω/gi, '').replace(/[[{]/g, '(').replace(/[\]}]/g, ')');
  const t = s.match(/\d+\.?\d*|\.\d+|[kKM](?![a-z])|[()+|]|\S/g) ?? [];
  let [p, id] = [0, 0];
  const join = (kind: 's' | 'p', kids: Net[]): Net => (kids.length === 1 ? kids[0] : { t: kind, kids: kids.flatMap((k) => (k.t === kind ? k.kids : [k])) });
  const atom = (): Net => {
    if (t[p] === '(') { p++; const a = sum(); if (t[p] !== ')') fail('A bracket is never closed.', key); p++; return a; }
    if (!/^[\d.]/.test(t[p] ?? '')) return fail(t[p] ? `I can’t read “${t[p]}” there. Use + for one after another and || for side by side.` : 'Something is missing at the end.', key);
    let v = Number(t[p++]);
    if (/^[kK]$/.test(t[p] ?? '')) { v *= 1e3; p++; } else if (t[p] === 'M') { v *= 1e6; p++; }
    if (!(v > 0)) fail('Every resistor has to be more than 0 Ω.', key);
    return { t: 'r', v, id: ++id };
  };
  const par = (): Net => { const k = [atom()]; while (t[p] === '|') { p++; k.push(atom()); } return join('p', k); };
  const sum = (): Net => { const k = [par()]; while (t[p] === '+') { p++; k.push(par()); } return join('s', k); };
  const out = sum();
  if (p < t.length) fail(t[p] === ')' ? 'There’s a bracket too many.' : `Put a + or || before “${t[p]}”.`, key);
  if (id > 10) fail('Up to 10 resistors at a time.', key);
  return out;
}
const total = (x: Net): number => (x.t === 'r' ? x.v : x.t === 's' ? x.kids.reduce((a, k) => a + total(k), 0) : 1 / x.kids.reduce((a, k) => a + 1 / total(k), 0));
const short = (v: number) => (v >= 1e6 ? `${np(v / 1e6)}M` : v >= 1e4 ? `${np(v / 1e3)}k` : np(v));
const write = (x: Net, inP = false): string => (x.t === 'r' ? short(x.v) : x.t === 'p' ? x.kids.map((k) => write(k, true)).join(' || ') : inP ? `(${x.kids.map((k) => write(k)).join(' + ')})` : x.kids.map((k) => write(k)).join(' + '));
const flat = (x: Net): Extract<Net, { t: 'r' }>[] => (x.t === 'r' ? [x] : x.kids.flatMap(flat));
/** Volts across and amps through every resistor, given the volts across the whole thing. */
function share(x: Net, volts: number, out = new Map<number, { v: number; i: number }>()) {
  if (x.t === 'r') out.set(x.id, { v: volts, i: volts / x.v });
  else if (x.t === 'p') x.kids.forEach((k) => share(k, volts, out));
  else { const i = volts / total(x); x.kids.forEach((k) => share(k, i * total(k), out)); }
  return out;
}
const sub = (id: number) => `R_{${id}}`;

function network(i: Inputs): KitOk {
  const net = readNet(text(i, 'net', 'Build a circuit, like 4 + (6 || 3).'));
  const volts = measure(i, 'Vb', V, 'the battery', { above: 0 });
  const rs = flat(net);
  if (rs.length < 2) fail('Add at least one more resistor. For a single one, use Ohm’s law.', 'net');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  // Inside out: each group becomes one resistor.
  const squash = (x: Net): Markup => {
    if (x.t === 'r') return n(x.v);
    const vals = x.kids.map((k) => { squash(k); return total(k); });
    const out = total(x);
    const id = `g${asks.length}`;
    if (x.t === 's') {
      add('One after another: add them', `${vals.map((v) => n(v)).join(' + ')} ${eqn(out)} "Ω"`, 'The current has to get through every one.', id);
      asks.push(askNum({ id, teach: 'In **series** (one after another) the same current goes through all of them, so resistances **add**.', prompt: 'What do these come to together, in ohms?', context: vals.map((v) => n(v)).join(' + '), answer: out, why: 'Just add.', after: `${n(out)} "Ω"` }));
    } else {
      const two = vals.length === 2;
      add('Side by side: add the 1-overs, then flip', two ? `{${n(vals[0])} · ${n(vals[1])}/${n(vals[0])} + ${n(vals[1])}} ${eqn(out)} "Ω"` : `{1/${vals.map((v) => `{1/${n(v)}}`).join(' + ')}} ${eqn(out)} "Ω"`, two ? 'With just two, “product over sum” is the shortcut.' : 'The total is smaller than the smallest one.', id);
      asks.push(askNum({ id, teach: 'In **parallel** (side by side) the current has more ways through, so the total is **smaller** than any of them. Add 1 over each, then flip.', prompt: 'What do these come to together, in ohms?', context: vals.map((v) => n(v)).join(' "||" '), answer: out, slip: [[vals.reduce((a, b) => a + b, 0), 'That’s for one after another. Side by side has to come out smaller.'], [1 / out, 'Nearly: now flip it.']], why: 'Add 1 over each, then 1 over that.', after: `${n(out)} "Ω"` }));
    }
    return n(out);
  };
  squash(net);
  const Req = total(net);
  const parts = volts !== null ? share(net, volts) : null;
  const amps = volts !== null ? volts / Req : 0;
  if (volts !== null && parts) {
    add('Current out of the battery', `I = {V/R} = {${n(volts)}/${n(Req)}} ${eqn(amps)} "A"`, undefined, 'I');
    asks.push(askNum({ id: 'I', teach: 'Now it’s one battery and one resistor. $I = V / R$.', prompt: 'What current does the battery give, in amps?', answer: amps, why: `${np(volts)} ÷ ${np(Req)}.`, after: `I ${eqn(amps)} "A"` }));
    add('Go back out, one resistor at a time', rs.slice(0, 5).map((x) => `${sub(x.id)}: ${n(parts.get(x.id)!.v)} "V", ${n(parts.get(x.id)!.i)} "A"`).join(',   '), 'Same current for resistors in a row. Same voltage for resistors side by side.', 'one');
    const x = rs[rs.length - 1];
    asks.push(askNum({ id: 'one', teach: 'Work back outward: things **in a row share the current**, things **side by side share the voltage**.', prompt: `What’s the voltage across the last resistor, the ${np(x.v)} Ω one?`, answer: parts.get(x.id)!.v, why: `${np(parts.get(x.id)!.i)} A through ${np(x.v)} Ω.`, after: `${n(parts.get(x.id)!.v)} "V"` }));
  }
  const answer = volts !== null ? `R = ${em(Req, 'Ω')},  I = ${em(amps, 'A')}` : `R = ${em(Req, 'Ω')}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: volts !== null ? 'lg' : 'xl', steps, label: `Circuit ${write(net)} Ω${volts !== null ? ` on ${eng(volts, 'V')}` : ''}`,
    caption: volts === null ? 'Add a battery to see the current everywhere.' : undefined,
    details: volts !== null ? [{ label: 'Power used', value: em(volts * amps, 'W') }] : undefined,
    figure: parts ? <MathGrid label="Voltage, current and power for each resistor" top={['"Ω"', '"volts"', '"amps"', '"watts"']} side={rs.map((x) => sub(x.id))} cells={rs.map((x) => { const q = parts.get(x.id)!; return [n(x.v), n(q.v, 3), n(q.i, 3), n(q.v * q.i, 3)]; })} /> : undefined,
    quantities: [{ key: 'R', label: 'Total resistance', symbol: 'R', value: Req, unit: 'Ω' }, ...(volts !== null ? [{ key: 'I', label: 'Current', symbol: 'I', value: amps, unit: 'A' }] : [])], asks,
    guide: { goal: 'Turn the whole circuit into one resistor, then work back out.', idea: 'Find a pair that’s clearly **in a row** or **side by side**, and swap it for one resistor. Keep going until only one is left.', plan: ['Start with the innermost group.', 'In a row: add. Side by side: add 1-overs and flip.', 'I = V ÷ total.', 'Work back outward for each one.'], watch: ['In a row means nothing branches off between them.', 'Two equal ones side by side make half of one.'], check: 'The watts of all the resistors should add up to V × I of the battery.' },
  };
}

// ─── Drawing ───────────────────────────────────────────────────────────

const [RW, RH] = [58, 40];
interface Box { w: number; h: number }
const size = (x: Net): Box => {
  if (x.t === 'r') return { w: RW, h: RH };
  const k = x.kids.map(size);
  return x.t === 's' ? { w: k.reduce((a, b) => a + b.w, 0), h: Math.max(...k.map((b) => b.h)) } : { w: Math.max(...k.map((b) => b.w)) + 24, h: k.reduce((a, b) => a + b.h, 0) };
};
type Item = { wires: string[]; rs: { x: number; y: number; r: Extract<Net, { t: 'r' }> }[] };
function lay(x: Net, x0: number, x1: number, y: number, out: Item) {
  const box = size(x);
  if (x.t === 'r') {
    const c = (x0 + x1) / 2;
    out.wires.push(`M${x0},${y} H${c - 17}`, `M${c + 17},${y} H${x1}`);
    out.rs.push({ x: c, y, r: x });
  } else if (x.t === 's') {
    const extra = (x1 - x0 - box.w) / x.kids.length;
    let at = x0;
    for (const k of x.kids) { const w = size(k).w + extra; lay(k, at, at + w, y, out); at += w; }
  } else {
    let top = y - box.h / 2;
    const ys = x.kids.map((k) => { const h = size(k).h; const mid = top + h / 2; top += h; return mid; });
    out.wires.push(`M${x0},${y} H${x0 + 9}`, `M${x1 - 9},${y} H${x1}`);
    x.kids.forEach((k, j) => {
      if (Math.abs(ys[j] - y) > 0.1) out.wires.push(`M${x0 + 9},${y} V${ys[j]}`, `M${x1 - 9},${ys[j]} V${y}`);
      lay(k, x0 + 9, x1 - 9, ys[j], out);
    });
  }
}
const zig = (x: number, y: number) => `M${x - 17},${y} l3,-6 l5.5,12 l5.5,-12 l5.5,12 l5.5,-12 l5.5,12 l3.5,-6`;
export function Circuit({ net, volts, amps, chosen, onPick }: { net: Net; volts?: number | null; amps?: number; chosen?: number | null; onPick?: (id: number) => void }) {
  const smooth = useSmooth();
  const b = size(net);
  const W = Math.max(210, b.w + 50);
  const H = b.h + 62;
  const y = b.h / 2 + 8;
  const items: Item = { wires: [], rs: [] };
  lay(net, 24, W - 24, y, items);
  const bottom = H - 18;
  // Positive end on the left: current goes up the left side, across, and back down the right.
  const wires = [`M${W / 2 - 7},${bottom} H24 V${y}`, ...items.wires, `M${W - 24},${y} V${bottom} H${W / 2 + 7}`];
  return (
    <svg className="fig sci sci-circuit" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A circuit: ${write(net)} ohms${volts ? ` with ${eng(volts, 'V')}` : ''}`} style={{ maxWidth: Math.max(280, Math.min(420, W * 1.25)) }}>
      <path className="sci-line" d={wires.join(' ')} />
      {smooth && !!amps && <path className="sci-flow" d={wires.join(' ')} />}
      <path className="sci-line" data-tone="coral" d={`M${W / 2 - 6},${bottom - 13} v26`} />
      <path className="sci-line" data-tone="accent" d={`M${W / 2 + 6},${bottom - 7} v14`} strokeWidth={4} />
      <text x={W / 2 - 14} y={bottom - 8} textAnchor="end" className="fig-tick-label">+</text>
      {volts ? <text x={W / 2} y={bottom - 18} textAnchor="middle" className="fig-label kit-point-label">{eng(volts, 'V')}</text> : null}
      {items.rs.map(({ x, y: ry, r }) => (
        <g key={r.id} className={`sci-resistor ${onPick ? 'is-live' : ''} ${chosen === r.id ? 'is-on' : ''}`} {...(onPick ? { role: 'button', tabIndex: 0, 'aria-label': `${short(r.v)} ohm resistor`, 'aria-pressed': chosen === r.id, onClick: () => onPick(r.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r.id); } } } : {})}>
          <rect x={x - 24} y={ry - 19} width={48} height={32} rx={8} className="sci-hit" />
          <path className="sci-line" d={zig(x, ry)} />
          <text x={x} y={ry - 9} textAnchor="middle" className="fig-label kit-point-label">{eng(r.v, 'Ω')}</text>
        </g>
      ))}
    </svg>
  );
}

/** The builder: tap a resistor, then add one after it or beside it, or take it out. */
function Builder({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const [on, setOn] = useState<number | null>(null);
  let net: Net | null = null;
  try { net = readNet((i.net ?? '').trim() || '10'); } catch { return null; }
  const rs = flat(net);
  const chosen = on !== null && rs.some((r) => r.id === on) ? on : rs[rs.length - 1].id;
  const edit = (how: 's' | 'p' | 'x') => {
    const walk = (x: Net): Net | null => {
      if (x.t === 'r') return x.id !== chosen ? x : how === 'x' ? null : { t: how, kids: [x, { t: 'r', v: 10, id: 0 }] };
      const kids = x.kids.map(walk).filter((k): k is Net => !!k);
      return kids.length > 1 ? { t: x.t, kids } : (kids[0] ?? null);
    };
    const next = walk(net!);
    if (next) set({ net: write(next) });
    setOn(how === 'x' ? null : chosen + 1);
  };
  let volts: number | null = null;
  try { volts = measure(i, 'Vb', V, 'the battery', { above: 0 }); } catch { /* shown when solving */ }
  return (
    <div className="sci-builder">
      <Circuit net={net} volts={volts} amps={volts ? volts / total(net) : 0} chosen={chosen} onPick={setOn} />
      <div className="sci-builder-bar" role="group" aria-label="Change the circuit at the chosen resistor">
        <button type="button" className="btn btn-sm" onClick={() => edit('s')} disabled={rs.length >= 10}>+ After it</button>
        <button type="button" className="btn btn-sm" onClick={() => edit('p')} disabled={rs.length >= 10}>+ Beside it</button>
        <button type="button" className="btn btn-sm btn-quiet" onClick={() => edit('x')} disabled={rs.length < 2}>Remove</button>
      </div>
    </div>
  );
}

// ─── Two batteries ─────────────────────────────────────────────────────

const FLIP: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_flip', label: 'Right battery', options: [{ id: 'same', label: '+ on top' }, { id: 'flip', label: '+ at the bottom' }] };
function kirchhoff(i: Inputs): KitOk {
  const get = (k: string, u: string[], what: string, o = {}) => measure(i, k, u, what, o) ?? fail(`Give ${what} too.`, k);
  const [E1, E2raw] = [get('E1', V, 'the left battery', { min: 0 }), get('E2', V, 'the right battery', { min: 0 })];
  const [R1, R2, R3] = [get('R1', R, 'R₁', { above: 0 }), get('R2', R, 'R₂', { above: 0 }), get('R3', R, 'R₃', { above: 0 })];
  if (!E1 && !E2raw) fail('With both batteries at 0 V, nothing flows.', 'E1');
  const E2 = choiceOf(FLIP, i) === 'flip' ? -E2raw : E2raw;
  // E1 = (R1 + R3)·I1 + R3·I2, and E2 = R3·I1 + (R2 + R3)·I2.
  const [a, b, d] = [R1 + R3, R3, R2 + R3];
  // Multiplied out, so a huge R3 doesn't swallow the other two.
  const D = R1 * R2 + R3 * (R1 + R2);
  const z = (v: number) => (Math.abs(v) < 1e-12 * Math.max(Math.abs(E1), Math.abs(E2)) ? 0 : v);
  const [I1, I2] = [z((E1 * R2 + R3 * (E1 - E2)) / D), z((E2 * R1 + R3 * (E2 - E1)) / D)];
  const I3 = (E1 * R2 + E2 * R1) / D;
  const { steps, add } = stepList();
  const L1: Markup = `${n(E1)} = ${n(a)}I_1 + ${n(b)}I_2`;
  const L2: Markup = `${n(E2)} = ${n(b)}I_1 + ${n(d)}I_2`;
  add('Name the currents', 'I_1 + I_2 = I_3', 'Guess that I₁ and I₂ come up from the batteries, and both go down the middle. If a guess is wrong, that one just comes out negative.', 'node');
  add('Go around the left loop', `${n(E1)} = ${n(R1)}I_1 + ${n(R3)}I_3`, 'What the battery lifts, the resistors drop.', 'loop');
  add('Go around the right loop', `${n(E2)} = ${n(R2)}I_2 + ${n(R3)}I_3`, E2 < 0 ? 'The right battery is turned around, so it counts as negative.' : undefined, 'loop');
  add('Swap in I₃ = I₁ + I₂', `${L1},   ${L2}`, 'Now it’s two equations with two letters.');
  add('Get rid of I₂', `(${n(a)} · ${n(d)} - ${n(b)}^2)I_1 = ${n(E1)} · ${n(d)} - ${n(E2).startsWith('-') ? `(${n(E2)})` : n(E2)} · ${n(b)}`, `The first times ${np(d)}, minus the second times ${np(b)}.`, 'I1');
  add('So', `I_1 ${eqn(I1)} "A"`, undefined, 'I1');
  add('Put it back', `I_2 = {${n(E2)} - ${n(b)} · ${n(I1).startsWith('-') ? `(${n(I1)})` : n(I1)}/${n(d)}} ${eqn(I2)} "A"`, undefined, 'I2');
  add('And the middle', `I_3 = I_1 + I_2 ${eqn(I3)} "A"`, undefined, 'I3');
  const answer = `I_1 = ${em(I1, 'A')},  I_2 = ${em(I2, 'A')},  I_3 = ${em(I3, 'A')}`;
  const back = [I1 < 0 ? 'I₁' : '', I2 < 0 ? 'I₂' : '', I3 < 0 ? 'I₃' : ''].filter(Boolean);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Two batteries: ${eng(E1, 'V')} and ${eng(E2, 'V')}`,
    caption: back.length ? `${back.join(' and ')} came out negative, so ${back.length > 1 ? 'they really flow' : 'it really flows'} the other way.` : 'All three flow the way they’re drawn.',
    details: [{ label: 'Voltage across the middle', value: em(I3 * R3, 'V') }, { label: 'Battery power, left and right', value: `${em(E1 * I1, 'W')}, ${em(E2 * I2, 'W')}` }],
    figure: <TwoLoops E1={E1} E2={E2} R1={R1} R2={R2} R3={R3} I1={I1} I2={I2} I3={I3} />,
    quantities: [{ key: 'I1', label: 'Left current', symbol: 'I₁', value: I1, unit: 'A' }, { key: 'I2', label: 'Right current', symbol: 'I₂', value: I2, unit: 'A' }, { key: 'I3', label: 'Middle current', symbol: 'I₃', value: I3, unit: 'A' }],
    asks: [
      askPick({ id: 'node', teach: '**Junction rule**: charge doesn’t pile up. Whatever flows into a corner flows out again.', prompt: 'I₁ and I₂ both flow into the top middle corner, and I₃ flows out. So?', options: ['I₁ + I₂ = I₃', 'I₁ = I₂ + I₃', 'I₁ + I₂ + I₃ = 0'], why: 'In equals out.', after: 'I_1 + I_2 = I_3' }),
      askPick({ id: 'loop', teach: '**Loop rule**: go all the way around any loop and you’re back where you started. So what the battery adds, the resistors use up.', prompt: 'Which is right for the left loop?', options: [plain(`${n(E1)} = ${n(R1)}I₁ + ${n(R3)}I₃`), plain(`${n(E1)} = ${n(R1)}I₁ + ${n(R2)}I₂`), plain(`${n(E1)} = (${n(R1)} + ${n(R3)})I₁`)], why: 'The left loop has the left battery, R₁ and the middle R₃, and the middle carries I₃.', after: `${L1},   ${L2}` }),
      askNum({ id: 'I1', teach: 'Put I₁ + I₂ in for I₃. That leaves two equations with two unknowns: solve them any way you like.', prompt: 'What’s I₁, in amps?', context: `${L1},   ${L2}`, answer: I1, why: `I₁ ${plain(eqn(I1))} A.`, after: `I_1 ${eqn(I1)} "A"` }),
      askNum({ id: 'I2', teach: 'Put I₁ back into either one.', prompt: 'What’s I₂, in amps?', context: L2, answer: I2, why: `I₂ ${plain(eqn(I2))} A.`, after: `I_2 ${eqn(I2)} "A"` }),
      askNum({ id: 'I3', teach: 'The middle carries both.', prompt: 'What’s I₃, in amps?', answer: I3, why: 'I₁ + I₂.', after: `I_3 ${eqn(I3)} "A"` }),
    ],
    guide: { goal: 'Find the current in every branch when there’s more than one battery.', idea: 'You can’t squash this into one resistor. Use **Kirchhoff’s rules**: currents into a corner equal currents out, and voltages around any loop add to 0.', plan: ['Name a current in each branch and guess its direction.', 'Junction rule: one equation.', 'Loop rule: one equation per loop.', 'Solve.'], watch: ['A negative current isn’t wrong. It flows the other way.', 'Mind which way around each battery goes.'], check: 'Power from the batteries = power used by all three resistors.' },
  };
}
function TwoLoops({ E1, E2, R1, R2, R3, I1, I2, I3 }: Record<'E1' | 'E2' | 'R1' | 'R2' | 'R3' | 'I1' | 'I2' | 'I3', number>) {
  const smooth = useSmooth();
  const [L, M, Rr, bot] = [40, 160, 280, 150];
  const vz = (x: number, y: number) => `M${x},${y - 17} l-6,3 l12,5.5 l-12,5.5 l12,5.5 l-12,5.5 l12,5.5 l-6,3.5`;
  const bat = (x: number, E: number) => (
    <g>
      <path className="sci-line" data-tone="coral" d={`M${x - 12},${E < 0 ? 126 : 114} h24`} />
      <path className="sci-line" data-tone="accent" d={`M${x - 6},${E < 0 ? 114 : 126} h12`} strokeWidth={4} />
    </g>
  );
  const wire = { 1: `M${M},${bot} H${L} V126 M${L},114 V34 H103 M137,34 H${M}`, 2: `M${M},${bot} H${Rr} V126 M${Rr},114 V34 H217 M183,34 H${M}`, 3: `M${M},34 V75 M${M},109 V${bot}` };
  const tag = (x: number, y: number, dir: 'r' | 'l' | 'd', I: number, name: string, side: 'start' | 'end' | 'middle', dx: number, dy: number) => {
    const s = I < 0 ? -1 : 1;
    const [ux, uy] = dir === 'r' ? [s, 0] : dir === 'l' ? [-s, 0] : [0, s];
    return (
      <g className="kit-arrow" data-tone="green">
        <path d={`M${x + ux * 7},${y + uy * 7} L${x - ux * 4 - uy * 6},${y - uy * 4 - ux * 6} L${x - ux * 4 + uy * 6},${y - uy * 4 + ux * 6} Z`} />
        <text x={x + dx} y={y + dy} textAnchor={side} className="fig-label kit-point-label">{`${name} ${eng(Math.abs(I), 'A')}`}</text>
      </g>
    );
  };
  return (
    <svg className="fig sci sci-circuit" viewBox="0 0 320 172" role="img" aria-label="Two batteries feeding a middle resistor, with each current" style={{ maxWidth: 380 }}>
      <path className="sci-line" d={Object.values(wire).join(' ')} />
      {smooth && ([[wire[1], I1], [wire[2], I2], [wire[3], I3]] as const).map(([d, I], k) => (I ? <path key={k} className={`sci-flow ${I < 0 ? 'is-back' : ''}`} d={d} /> : null))}
      <path className="sci-line" d={`${zig(120, 34)} ${zig(200, 34)} ${vz(M, 92)}`} />
      {bat(L, E1)}
      {bat(Rr, E2)}
      <text x={120} y={56} textAnchor="middle" className="fig-label kit-point-label">{eng(R1, 'Ω')}</text>
      <text x={200} y={56} textAnchor="middle" className="fig-label kit-point-label">{eng(R2, 'Ω')}</text>
      <text x={M + 14} y={96} className="fig-label kit-point-label">{eng(R3, 'Ω')}</text>
      <text x={L + 18} y={124} className="fig-label kit-point-label">{eng(E1, 'V')}</text>
      <text x={Rr - 18} y={124} textAnchor="end" className="fig-label kit-point-label">{eng(Math.abs(E2), 'V')}</text>
      {tag(74, 34, 'r', I1, 'I₁', 'middle', 0, -12)}
      {tag(246, 34, 'l', I2, 'I₂', 'middle', 0, -12)}
      {tag(M, 134, 'd', I3, 'I₃', 'start', 12, 4)}
    </svg>
  );
}

// ─── The bill ──────────────────────────────────────────────────────────

const PW = ['W', 'kW'];
function bill(i: Inputs): KitOk {
  const w = measure(i, 'W', PW, 'the power', { above: 0 }) ?? fail('Give the power too. It’s on the label.', 'W');
  const h = num(i, 'h', 'the hours a day', { above: 0, max: 24 });
  const d = num({ ...i, d: (i.d ?? '').trim() || '30' }, 'd', 'the number of days', { above: 0 });
  const p = num({ ...i, p: (i.p ?? '').replace(/^[$£€]/, '') }, 'p', 'the price', { min: 0 });
  const kwh = (w / 1000) * h * d;
  const cost = kwh * p;
  const { steps, add } = stepList();
  add('Power in kilowatts', `${n(w)} ÷ 1000 ${eqn(w / 1000)} "kW"`, undefined, 'kw');
  add('Hours it runs', `${n(h)} · ${n(d)} ${eqn(h * d)} "h"`);
  add('Energy: kilowatts times hours', `${n(w / 1000)} · ${n(h * d)} ${eqn(kwh)} "kWh"`, 'A kWh is what a 1000 W heater uses in an hour.', 'kwh');
  add('Times the price', `${n(kwh)} · ${n(p)} = ${cost.toFixed(2)}`, undefined, 'cost');
  const answer = `"$${cost.toFixed(2)}"`;
  return {
    ok: true, answer, answerPlain: `$${cost.toFixed(2)}`, steps, label: `Cost of running ${eng(w, 'W')} for ${np(h)} hours a day`, caption: `${np(Number(kwh.toPrecision(4)))} kWh over ${np(d)} day${d === 1 ? '' : 's'}.`,
    details: [{ label: 'Energy', value: `${n(kwh)} "kWh"` }, { label: 'In joules', value: em(kwh * 3.6e6, 'J') }, { label: 'Over a whole year', value: `"$${((cost / d) * 365).toFixed(2)}"` }],
    quantities: [{ key: 'E', label: 'Energy used', symbol: 'E', value: kwh, unit: 'kWh' }, { key: 'cost', label: 'Cost in dollars', value: cost }],
    asks: [
      askNum({ id: 'kwh', teach: 'You pay for **energy**, not power. Energy is power × time, and the bill counts it in **kilowatt-hours**.', prompt: 'How many kWh does it use in all?', answer: kwh, slip: [[kwh * 1000, 'That’s watt-hours. Divide by 1000.']], why: `${np(w / 1000)} kW × ${np(h * d)} h.`, after: `${n(kwh)} "kWh"` }),
      askNum({ id: 'cost', teach: 'Each kWh has a price.', prompt: 'So what does it cost, in dollars?', answer: cost, why: `${np(kwh)} × ${np(p)}.`, after: answer }),
    ],
    guide: { goal: 'Work out what it costs to leave something on.', idea: 'The label gives **power**: how fast it uses energy. Multiply by the time and you get energy. The bill charges for that, in kWh.', plan: ['Watts ÷ 1000 = kilowatts.', 'Times the hours.', 'Times the price per kWh.'], watch: ['Heaters, kettles and dryers cost far more than lights and chargers.'], check: 'A 1000 W thing running for 1 hour is exactly 1 kWh.' },
  };
}

const E12 = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 30];
const kit: KitDef = {
  modes: [
    { id: 'ohm', label: 'Ohm’s law', title: 'Give any two of voltage, current, resistance and power', fields: [{ kind: 'unit', key: 'V', label: 'Voltage V', units: V }, { kind: 'unit', key: 'I', label: 'Current I', units: I }, { kind: 'unit', key: 'R', label: 'Resistance R', units: R }, { kind: 'unit', key: 'P', label: 'Power P', units: P }], solve: ohm, examples: [{ V: '12', R: '8' }, { V: '120', P: '60' }, { I: '20', IU: 'mA', R: '330' }, { V: '9', I: '0.5' }], make: (r, cur): Inputs => { const have = (['V', 'I', 'R', 'P'] as Q[]).filter((k) => (cur[k] ?? '').trim()).slice(0, 2); const ks = have.length === 2 ? have : (['V', 'R'] as Q[]); const [v, a] = [pick(r, [3, 5, 6, 9, 12, 24, 120, 240]), pick(r, [0.2, 0.5, 1.5, 2, 3, 4, 5])]; const all: Record<Q, number> = { V: v, I: a, R: v / a, P: v * a }; return Object.fromEntries(ks.flatMap((k) => [[k, String(Number(all[k].toPrecision(3)))], [`${k}U`, UNIT[k]]])); } },
    { id: 'net', label: 'Build one', title: 'Resistors in series and parallel', fields: [{ kind: 'expr', key: 'net', label: 'Resistors, in ohms', placeholder: '4 + (6 || 3)', hint: '+ is one after another, || is side by side. Or tap a resistor above.' }, { kind: 'unit', key: 'Vb', label: 'Battery', units: V, placeholder: 'optional' }], live: (i, set) => <Builder i={i} set={set} />, solve: network, examples: [{ net: '4 + (6 || 3)', Vb: '12' }, { net: '10 || 15 || 30', Vb: '9' }, { net: '2 + 3 + 5' }, { net: '8 + (12 || (4 + 2))', Vb: '24' }], make: (r): Inputs => { const v = () => pick(r, E12); return { net: pick(r, [`${v()} + (${v()} || ${v()})`, `${v()} || ${v()} || ${v()}`, `(${v()} + ${v()}) || ${v()}`, `${v()} + ${v()} + (${v()} || ${v()})`]), Vb: String(pick(r, [6, 9, 12, 24])), VbU: 'V' }; } },
    { id: 'kir', label: 'Two batteries', title: 'Kirchhoff’s rules: two loops sharing a middle resistor', fields: [FLIP, { kind: 'unit', key: 'E1', label: 'Left battery', units: V }, { kind: 'unit', key: 'E2', label: 'Right battery', units: V }, { kind: 'unit', key: 'R1', label: 'Left resistor R₁', units: R }, { kind: 'unit', key: 'R2', label: 'Right resistor R₂', units: R }, { kind: 'unit', key: 'R3', label: 'Middle resistor R₃', units: R }], solve: kirchhoff, examples: [{ E1: '12', E2: '6', R1: '2', R2: '4', R3: '6' }, { E1: '10', E2: '5', R1: '1', R2: '2', R3: '3', c_flip: 'flip' }, { E1: '9', E2: '9', R1: '3', R2: '3', R3: '3' }], make: (r, cur): Inputs => ({ c_flip: cur.c_flip || 'same', E1: String(int(r, 5, 24)), E2: String(int(r, 3, 15)), R1: String(int(r, 1, 8)), R2: String(int(r, 1, 8)), R3: String(int(r, 2, 12)), E1U: 'V', E2U: 'V', R1U: 'Ω', R2U: 'Ω', R3U: 'Ω' }) },
    { id: 'bill', label: 'Cost', title: 'What it costs to run something', fields: [{ kind: 'unit', key: 'W', label: 'Power', units: PW }, { kind: 'num', key: 'h', label: 'Hours a day', placeholder: '3' }, { kind: 'num', key: 'd', label: 'Days', placeholder: '30', optional: true }, { kind: 'num', key: 'p', label: 'Price per kWh', placeholder: '0.15' }], solve: bill, examples: [{ W: '1500', h: '3', d: '30', p: '0.15' }, { W: '10', h: '6', d: '365', p: '0.15' }], make: (r): Inputs => ({ W: String(pick(r, [9, 60, 100, 250, 800, 1200, 1500, 2000])), WU: 'W', h: String(pick(r, [0.5, 1, 2, 3, 5, 8])), d: String(pick(r, [7, 30, 365])), p: String(int(r, 11, 32) / 100) }) },
  ],
  khan: [khan('unit', 'Circuits', 'https://www.khanacademy.org/science/physics/circuits-topic')],
};
export default kit;
