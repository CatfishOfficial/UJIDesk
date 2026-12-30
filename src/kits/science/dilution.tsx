import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { grouped } from '../../components/ui/MathView';
import { plain } from '../math/geo';
import { Scene, T, sci } from './sci';

/** Serial dilutions, plate counts and counting chambers. */

const s4 = (v: number) => Number(v.toPrecision(4));
/** Scientific for the big and the tiny, plain in between. */
const count = (v: number): Markup => (v !== 0 && (Math.abs(v) >= 1e5 || Math.abs(v) < 0.001) ? sci(v) : n(s4(v)));
const N = (key: string, label: string, suffix?: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, suffix, optional, placeholder });
type Choice = Extract<KitField, { kind: 'choice' }>;
const SQ: Choice = { kind: 'choice', key: 'c_sq', label: 'You counted', options: [{ id: '4', label: '4 corner squares' }, { id: '1', label: '1 big square' }, { id: '5', label: '5 big squares' }] };
/** 1:1,000 the way a lab label says it. */
const ratio = (f: number) => grouped(`1:${np(Number(f.toPrecision(6)))}`);

function Tubes({ f, k }: { f: number; k: number }) {
  const show = Math.min(k, 6); const gap = 300 / (show + 1); const w = Math.min(30, gap - 10);
  return (
    <Scene label={`${k} tubes, each ${np(f)} times weaker than the last`} w={300} h={136}>
      {Array.from({ length: show + 1 }, (_, j) => {
        const x = gap * (j + 0.5); const [y0, y1] = [34, 108];
        return (
          <g key={j}>
            <path d={`M${x - w / 2},${y0 + 14} H${x + w / 2} V${y1 - w / 2} A${w / 2},${w / 2} 0 0 1 ${x - w / 2},${y1 - w / 2} Z`} className="dilute-water" />
            <path d={`M${x - w / 2},${y0 + 14} H${x + w / 2} V${y1 - w / 2} A${w / 2},${w / 2} 0 0 1 ${x - w / 2},${y1 - w / 2} Z`} className="dilute-dye" style={{ opacity: Math.max(0.03, f ** (-j * 0.45)) }} />
            <path d={`M${x - w / 2 - 2},${y0} H${x + w / 2 + 2} M${x - w / 2},${y0} V${y1 - w / 2} A${w / 2},${w / 2} 0 0 0 ${x + w / 2},${y1 - w / 2} V${y0}`} className="sci-line" />
            {j > 0 && <path d={`M${x - gap + 4},26 C${x - gap + 8},8 ${x - 10},8 ${x - 3},24 M${x - 9},20 L${x - 3},25 L${x - 1},17`} className="dilute-hop" />}
            <T x={x} y={126} small>{j ? (f ** j < 1e6 ? ratio(f ** j) : `1:10${[...String(Math.round(j * Math.log10(f)))].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]).join('')}`) : 'start'}</T>
          </g>
        );
      })}
    </Scene>
  );
}
function serial(i: Inputs): KitOk {
  const [a, w, k] = [num(i, 'a', 'the amount moved', { above: 0 }), num(i, 'w', 'the water in each tube', { above: 0 }), num(i, 'k', 'the number of tubes', { int: true, min: 1, max: 20 })];
  const C = has(i, 'C') ? num(i, 'C', 'the starting amount', { above: 0 }) : null;
  const f = (a + w) / a; const F = f ** k;
  const { steps, add } = stepList();
  add('One tube', `{${n(a)} + ${n(w)}/${n(a)}} ${eqn(f)}`, 'Total volume over what you put in. It’s this many times weaker.', 'f');
  add('All the tubes', `${n(s4(f))}^{${n(k)}} ${F >= 1e6 ? `≈ ${sci(F)}` : eqn(F)}`, `The same step, ${np(k)} ${k === 1 ? 'time' : 'times'} over, so multiply.`, 'F');
  if (C) add('What’s left', `{${count(C)}/${count(F)}} ${eqn(C / F)}`, undefined, 'c');
  const big = F >= 1e6 ? sci(F) : n(s4(F));
  const answer = C ? count(C / F) : `1":"${big}`;
  return {
    ok: true, answer, answerPlain: C ? plain(answer) : F >= 1e6 ? `1:${plain(sci(F))}` : ratio(F), answerSize: 'xl', steps, label: 'Serial dilution', caption: C ? 'In the last tube, in the unit you started with.' : `The last tube is ${np(s4(F))} times weaker than the start.`, details: [{ label: 'Each step', value: `1":"${n(s4(f))}` }, ...(C ? [{ label: 'Whole dilution', value: `1":"${big}` }] : [])],
    figure: <Tubes f={f} k={k} />, quantities: [{ key: 'F', label: 'Dilution factor', symbol: 'F', value: F }, ...(C ? [{ key: 'C', label: 'Final concentration', symbol: 'C', value: C / F }] : [])],
    asks: [
      askNum({ id: 'f', teach: `You add ${np(a)} mL to ${np(w)} mL of water. The factor is the **total** over what you put in.`, prompt: 'How many times weaker is it after one tube?', answer: f, slip: [[w / a, 'Use the total: the water plus what you added.']], why: `${np(a + w)} ÷ ${np(a)}.`, after: `1":"${n(s4(f))}` }),
      ...(k > 1 ? [askNum({ id: 'F', teach: 'Every tube does it again, so the factors **multiply**.', prompt: `And after ${np(k)} tubes?`, answer: F, slip: [[f * k, 'Multiply it by itself, don’t add it up.']], why: `${np(s4(f))} to the power ${np(k)}.`, after: `1":"${big}` })] : []),
      ...(C ? [askPick({ id: 'c', teach: 'Now shrink the starting amount by the whole factor.', prompt: 'How do you get what’s left?', options: ['Start ÷ whole factor', 'Start × whole factor', 'Start ÷ number of tubes'], why: 'Weaker means divide.', after: answer })] : []),
    ],
    guide: { goal: 'Find how weak a solution is after several dilutions.', idea: 'Do a small dilution over and over. Each one **multiplies**, so 1:10 four times is 1:10,000.', plan: ['One tube: total ÷ what you added.', 'Raise it to the number of tubes.', 'Divide the start by that.'], watch: ['1 mL into 9 mL is 1:**10**, not 1:9.'], check: 'With 1:10 steps, the zeros match the tubes.' },
  };
}

function Dish({ c }: { c: number }) {
  const show = Math.min(400, Math.round(c));
  return <Scene label={`A plate with ${np(c)} colonies`} w={300} h={156}><circle cx={150} cy={78} r={74} className="sci-fill" data-tone="ink" /><circle cx={150} cy={78} r={74} className="sci-line" /><circle cx={150} cy={78} r={68} className="sci-line" opacity={0.4} />{Array.from({ length: show }, (_, j) => { const [r, t] = [62 * Math.sqrt((j + 0.5) / show), j * 2.39996 + Math.sin(j * 12.9) * 0.35]; return <circle key={j} className="kit-pop sci-fill-solid" data-tone="green" style={{ animationDelay: `${Math.min(700, j * 4)}ms` }} cx={150 + r * Math.cos(t)} cy={78 + r * Math.sin(t)} r={show > 200 ? 1.7 : show > 60 ? 2.6 : 3.6} />; })}</Scene>;
}
function cfu(i: Inputs): KitOk {
  const c = num(i, 'c', 'the colonies', { min: 0, int: true }); const V = num(i, 'V', 'the volume plated', { above: 0 }); const e = num(i, 'e', 'the dilution');
  // "4" and "-4" both mean 10⁻⁴; "0.0001" and "10000" mean themselves.
  const F = Number.isInteger(e) && Math.abs(e) <= 12 ? 10 ** Math.abs(e) : e > 0 && e < 1 ? 1 / e : e;
  if (!(F > 0)) fail('Type the dilution as a power, like 4 for 10⁻⁴, or as a decimal.', 'e');
  const val = (c * F) / V; const p = Math.log10(F); const tidy: Markup = Math.abs(p - Math.round(p)) < 1e-9 ? `10^{-${Math.round(p)}}` : `1/${n(F)}`;
  const { steps, add } = stepList();
  add('Colonies over volume and dilution', `{"colonies"/"volume" · "dilution"} = {${n(c)}/${n(V)} · ${tidy}}`, 'Each colony grew from one cell.', 'set');
  add('Work it out', `{${n(c)}/${sci(V / F)}} = ${sci(val)}`, undefined, 'x');
  const ok = c >= 30 && c <= 300;
  const answer: Markup = `${sci(val)} "CFU/mL"`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: 'Plate count', caption: ok ? 'Living cells in each mL of the original sample.' : c > 300 ? 'Over 300 colonies is too many to count well. Use a weaker plate.' : 'Under 30 colonies is too few to trust. Use a stronger plate.', details: [{ label: 'Good plate? (30 to 300)', value: ok ? '"yes"' : '"no"' }], figure: <Dish c={c} />, quantities: [{ key: 'N', label: 'Cells per mL', symbol: 'N', value: val * 1e6, unit: '1/m^3' }],
    asks: [askPick({ id: 'ok', teach: 'A plate is only good with **30 to 300** colonies. Fewer is luck. More run together.', prompt: `Is ${np(c)} a good count?`, options: ok ? ['Yes', 'No, too few', 'No, too many'] : c > 300 ? ['No, too many', 'No, too few', 'Yes'] : ['No, too few', 'No, too many', 'Yes'], why: `${np(c)} is ${ok ? 'inside' : 'outside'} 30 to 300.`, after: ok ? '"30 to 300"' : '"not a good plate"' }), askNum({ id: 'v', teach: 'Undo the plating first. If you spread 0.1 mL, a whole mL would have 10 times as many.', prompt: 'How many colonies would 1 mL of the diluted tube give?', answer: c / V, slip: [[c * V, 'Divide by the volume, don’t multiply.']], why: `${np(c)} ÷ ${np(V)}.`, after: `${n(c / V)}` }), askPick({ id: 'x', teach: `Then undo the dilution, by multiplying by ${np(F)}.`, prompt: 'So how many cells are in each mL of the original?', options: [plain(sci(val)), plain(sci(val * 10)), plain(sci(val / 10))], why: `${np(s4(c / V))} × ${np(F)}.`, after: answer })],
    guide: { goal: 'Count living bacteria from a plate.', idea: 'One cell grows into **one spot** you can see. Count spots, then undo the diluting.', plan: ['Pick a plate with 30 to 300.', 'Divide by the volume you spread.', 'Divide by the dilution (multiply by 10 for each step).'], watch: ['The dilution goes on the bottom as a small number, so the answer gets **big**.'], check: 'A cloudy culture has around 10⁸ to 10⁹ per mL.' },
  };
}
function chamber(i: Inputs): KitOk {
  const c = num(i, 'c', 'the cells counted', { min: 0, int: true }); const q = Number(choiceOf(SQ, i)); const d = has(i, 'd') ? num(i, 'd', 'the dilution factor', { min: 1 }) : 1;
  const avg = c / q; const val = avg * d * 1e4;
  const { steps, add } = stepList();
  add('Average for one square', `{${n(c)}/${n(q)}} ${eqn(avg)}`, undefined, 'a');
  add('Undo the dilution, and scale to 1 mL', `${n(s4(avg))} · ${n(d)} · 10^{4} = ${sci(val)}`, 'One big square holds 0.0001 mL, so 1 mL is 10,000 of them.', 'x');
  const answer: Markup = `${sci(val)} "cells/mL"`;
  return { ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: 'Counting chamber', caption: 'In the original sample, living and dead.', quantities: [{ key: 'N', label: 'Cells per mL', symbol: 'N', value: val * 1e6, unit: '1/m^3' }],
    figure: <Scene label={`${np(c)} cells over ${q} squares`} w={300} h={156}>{Array.from({ length: 9 }, (_, j) => { const [x, y] = [150 - 72 + (j % 3) * 48, 6 + Math.floor(j / 3) * 48]; const on = q === 1 ? j === 4 : [0, 2, 6, 8].includes(j) || (q === 5 && j === 4); const m = on ? Math.min(40, Math.round(avg)) : 0; return <g key={j}><rect x={x} y={y} width={48} height={48} className={on ? 'sci-fill' : 'sci-line'} data-tone="accent" stroke="var(--line-strong, var(--ink-3))" strokeWidth={1} />{Array.from({ length: m }, (__, t) => <circle key={t} cx={x + 5 + ((t * 0.7549 + j * 0.21) % 1) * 38} cy={y + 5 + ((t * 0.5698 + j * 0.47) % 1) * 38} r={2} className="sci-fill-solid" data-tone="green" />)}</g>; })}</Scene>,
    asks: [askNum({ id: 'a', teach: 'Average the squares, so one odd one matters less.', prompt: 'How many cells per square, on average?', answer: avg, why: `${np(c)} ÷ ${q}.`, after: n(s4(avg)) }), askPick({ id: 'x', teach: 'A big square holds **0.0001 mL**. Multiply by 10,000 to get to a whole mL, and by the dilution.', prompt: 'So how many cells in 1 mL?', options: [plain(sci(val)), plain(sci(val / 10)), plain(sci(val * 100))], why: `${np(s4(avg))} × ${np(d)} × 10⁴.`, after: answer })],
    guide: { goal: 'Count cells with a hemocytometer.', idea: 'It’s a slide with a grid of known size. Count a few squares, then **scale up** to a whole mL.', plan: ['Average per big square.', '× the dilution factor.', '× 10⁴.'], watch: ['The dilution factor is a whole number here, like 2 for half and half.'], check: 'Cell cultures usually land near 10⁵ to 10⁶ per mL.' } };
}
const kit: KitDef = {
  modes: [
    { id: 'serial', label: 'Serial', title: 'The same step, over and over', solve: serial, fields: [N('a', 'Moved each time', 'mL'), N('w', 'Water in each tube', 'mL'), N('k', 'Tubes'), N('C', 'Starting amount', undefined, true, '5e8')], examples: [{ a: '1', w: '9', k: '4' }, { a: '1', w: '9', k: '5', C: '3e8' }, { a: '0.5', w: '1.5', k: '3', C: '64' }], make: (r) => { const [a, w] = pick(r, [['1', '9'], ['0.1', '9.9'], ['1', '4'], ['0.5', '4.5'], ['2', '2']]); return { a, w, k: String(pick(r, [2, 3, 4])), C: '' }; } },
    { id: 'cfu', label: 'Plate count', title: 'Colonies to cells', solve: cfu, fields: [N('c', 'Colonies'), N('V', 'Spread on the plate', 'mL'), N('e', 'Dilution, 10 to the −', undefined, false, '5')], examples: [{ c: '156', V: '0.1', e: '5' }, { c: '42', V: '1', e: '6' }], make: (r) => ({ c: String(pick(r, [37, 48, 84, 125, 156, 210, 264, 12, 410])), V: String(pick(r, [0.1, 0.2, 1])), e: String(pick(r, [3, 4, 5, 6])) }) },
    { id: 'chamber', label: 'Count grid', title: 'Hemocytometer', solve: chamber, fields: [N('c', 'Cells counted'), SQ, N('d', 'Dilution factor', '×', true, '1')], examples: [{ c: '148', d: '2' }], make: (r, ch) => ({ c: String(pick(r, [22, 26, 31, 38]) * Number(choiceOf(SQ, ch))), d: String(pick(r, [1, 2, 5, 10])) }) },
  ],
  khan: [khan('unit', 'Biology: Bacteria', 'https://www.khanacademy.org/science/biology/bacteria-archaea')],
};
export default kit;
