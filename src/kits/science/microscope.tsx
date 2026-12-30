import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Stack } from '../figures';
import { Chips } from '../toys';
import { plain } from '../math/geo';
import { Scene, T } from './sci';

/** Microscopes: how much you see, how big things really are, and reading a scale bar. */

/** Every length ends up in µm. */
const UM: Record<string, number> = { mm: 1000, cm: 1e4, 'µm': 1, nm: 0.001 };
const s4 = (v: number) => Number(v.toPrecision(4));
/** = when four figures say it all, ≈ when they don't. */
const rel = (v: number) => (Math.abs(s4(v) - v) <= 1e-9 * Math.abs(v) ? '=' : '≈');
/** 450 µm, 4.5 mm, 80 nm: whichever reads best. */
const size = (um: number): { m: Markup; p: string } => { const [v, u] = um >= 1000 ? [um / 1000, 'mm'] : um >= 0.1 ? [um, 'µm'] : [um * 1000, 'nm']; return { m: `${n(s4(v))} "${u}"`, p: `${np(s4(v))} ${u}` }; };
const len = (i: Inputs, key: string, what: string, d: string) => num(i, key, what, { above: 0 }) * UM[i[`${key}U`] in UM ? i[`${key}U`] : d];
const L = (key: string, label: string, units: string[]): KitField => ({ kind: 'unit', key, label, units });
const N = (key: string, label: string, suffix?: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, suffix, optional, placeholder });
const like = (um: number) => (um > 1000 ? 'big enough to see without a microscope' : um > 100 ? 'about as wide as a hair, or an egg cell' : um > 30 ? 'about the size of a plant cell' : um > 6 ? 'about the size of an animal cell' : um > 0.5 ? 'about the size of a bacterium or a mitochondrion' : um > 0.02 ? 'about the size of a virus: too small for a light microscope' : 'the size of a molecule');

/** What you'd see down the eyepiece, with cells that get bigger as the view gets smaller. */
function View({ fov, cell, lens, base }: { fov: number; cell: number; lens: number; base: number }) {
  const [at, setAt] = useState(String(lens));
  const opts = [...new Set([4, 10, 40, base, lens])].sort((a, b) => a - b).map(String);
  const f = (fov * lens) / Number(at);
  const d = Math.max(3.2, (cell / f) * 136);
  const cols = Math.min(44, Math.ceil(136 / d) + 2);
  return (
    <Stack>
      <Scene label={`The view is ${size(f).p} across at ${at}×`} w={300} h={164}>
        <defs><clipPath id="scope-view"><circle cx={150} cy={74} r={68} /></clipPath></defs>
        <circle cx={150} cy={74} r={68} className="sci-fill" data-tone="green" />
        <g clipPath="url(#scope-view)">
          {Array.from({ length: cols * cols }, (_, j) => { const [a, b] = [(j % cols) - (cols - 1) / 2, Math.floor(j / cols) - (cols - 1) / 2]; const [x, y] = [150 + (a + (Math.abs(Math.floor(b)) % 2 ? 0.5 : 0)) * d, 74 + b * d * 0.88]; return Math.hypot(x - 150, y - 74) < 68 + d ? <g key={j}><rect x={x - d / 2} y={y - d * 0.44} width={d * 0.96} height={d * 0.84} rx={d * 0.16} className="scope-cell" strokeWidth={Math.min(1.6, d / 14)} />{d > 9 && <circle cx={x + d * 0.14} cy={y - d * 0.06} r={d * 0.11} className="scope-nucleus" />}</g> : null; })}
        </g>
        <circle cx={150} cy={74} r={68} className="sci-line" />
        <path className="sci-line" d="M82,150 H218 M82,146 V154 M218,146 V154" />
        <T x={150} y={163} small>{size(f).p}</T>
      </Scene>
      <Chips label="Objective" value={at} options={opts.map((id) => ({ id, label: `${id}×` }))} onChange={setAt} />
    </Stack>
  );
}
function view(i: Inputs): KitOk {
  const eye = has(i, 'eye') ? num(i, 'eye', 'the eyepiece', { above: 0 }) : 10;
  const [lo, hi] = [num(i, 'lo', 'the first objective', { above: 0 }), num(i, 'hi', 'the other objective', { above: 0 })];
  const F = len(i, 'fov', 'the field of view', 'mm');
  const f = (F * lo) / hi;
  const cells = has(i, 'k') ? num(i, 'k', 'how many cells fit', { above: 0 }) : null;
  const { steps, add } = stepList();
  add('Total magnification', `${n(eye)} · ${n(lo)} = ${n(eye * lo)}×  →  ${n(eye)} · ${n(hi)} = ${n(eye * hi)}×`.replace(/×/g, '"×"'), 'Eyepiece times objective.', 'mag');
  add('More magnification, less to see', `"field" = {${size(F).m} · ${n(lo)}/${n(hi)}} ${rel(f)} ${size(f).m}`, `${np(hi / lo)} times stronger, so the view is ${np(hi / lo)} times narrower.`, 'f');
  const cell = cells ? f / cells : null;
  if (cell) add('Share it between the cells', `{${size(f).m}/${n(cells!)}} ${rel(cell)} ${size(cell).m}`, `That’s ${like(cell)}.`, 'c');
  const answer = cell ? `"each cell" ${rel(cell)} ${size(cell).m}` : `"field of view" = ${size(f).m}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Field of view at ${np(eye * hi)}×`, caption: cell ? `${np(cells!)} across a view of ${size(f).p}. That’s ${like(cell)}.` : `At ${np(eye * hi)}×, compared with ${size(F).p} at ${np(eye * lo)}×.`,
    details: [{ label: 'Magnification', value: `${n(eye * hi)}"×"` }, ...(cell ? [{ label: 'Field of view', value: size(f).m }] : [])], figure: <View key={JSON.stringify(i)} fov={f} cell={cell ?? 70} lens={hi} base={lo} />,
    quantities: [{ key: 'f', label: 'Field of view', symbol: 'f', value: f / 1e6, unit: 'm' }, ...(cell ? [{ key: 'c', label: 'Cell size', symbol: 'd', value: cell / 1e6, unit: 'm' }] : [])],
    asks: [
      askNum({ id: 'mag', teach: 'There are two lenses: the one you look into and the one by the slide. **Multiply** them.', prompt: `What’s the total magnification with the ${np(hi)}× objective?`, answer: eye * hi, slip: [[hi, 'Don’t forget the eyepiece.'], [eye + hi, 'Multiply, don’t add.']], why: `${np(eye)} × ${np(hi)}.`, after: `${n(eye * hi)}"×"` }),
      askNum({ id: 'f', teach: 'Zooming in makes things bigger, so you see **less** of the slide. Twice the zoom is half the view.', prompt: 'How wide is the view now, in µm?', context: `"it was" ${size(F).m} "at" ${n(lo)}"×"`, answer: f, slip: [[(F * hi) / lo, 'It gets narrower, not wider.']], why: `${np(s4(F))} × ${np(lo)} ÷ ${np(hi)}.`, after: `${n(s4(f))} "µm"` }),
      ...(cell ? [askNum({ id: 'c', teach: 'If that many cells fit side by side, split the view between them.', prompt: 'So how big is one cell, in µm?', answer: cell, why: `${np(s4(f))} ÷ ${np(cells!)}.`, after: `${n(s4(cell))} "µm"` })] : []),
    ],
    guide: { goal: 'Work out how much you can see, and how big a cell is.', idea: 'The view is like a round window. Zoom in 10 times and the window covers something **10 times narrower**.', plan: ['Magnification = eyepiece × objective.', 'New view = old view × old objective ÷ new one.', 'Cell size = view ÷ cells across.'], watch: ['1 mm is 1000 µm.', 'It shrinks as you zoom in.'], check: 'Most plant and animal cells are 10 to 100 µm.' },
  };
}

function real(i: Inputs): KitOk {
  const gaps = ['im', 'ac', 'M'].filter((k) => !has(i, k));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of the three, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'ac');
  const w = gaps[0];
  const im = w === 'im' ? 0 : len(i, 'im', 'the size in the picture', 'mm'); const ac = w === 'ac' ? 0 : len(i, 'ac', 'the real size', 'µm'); const M = w === 'M' ? 0 : num(i, 'M', 'the magnification', { above: 0 });
  const { steps, add } = stepList();
  add('One formula', '"magnification" = {"size in the picture"/"real size"}', 'Cover the one you want, and the other two show you what to do.', 'set');
  if (w !== 'im' && i.imU !== 'µm') add('Same units first', `${n(num(i, 'im', ''))} "${i.imU in UM ? i.imU : 'mm'}" = ${n(im)} "µm"`, '1 mm is 1000 µm.', 'u');
  const val = w === 'M' ? im / ac : w === 'ac' ? im / M : ac * M;
  const last = w === 'M' ? `{${n(im)}/${n(ac)}} ${eqn(val)}` : w === 'ac' ? `{${n(im)}/${n(M)}} ${eqn(val)} "µm"` : `${n(ac)} · ${n(M)} ${eqn(val)} "µm"`;
  add('Work it out', last, undefined, 'x');
  const answer = w === 'M' ? `${n(s4(val))}"×"` : `${size(val).m}`;
  return {
    ok: true, answer, answerPlain: w === 'M' ? `${np(s4(val))}×` : size(val).p, answerSize: 'xl', steps, label: w === 'M' ? 'Magnification of a picture' : w === 'ac' ? 'Real size from a picture' : 'Size in a picture', caption: w === 'M' ? `The picture is ${np(s4(val))} times bigger than the real thing.` : `${w === 'ac' ? 'The real size' : 'In the picture'}. ${w === 'ac' ? `That’s ${like(val)}.` : ''}`.trim(),
    quantities: [{ key: 'x', label: w === 'M' ? 'Magnification' : 'Size', symbol: 'x', value: w === 'M' ? val : val / 1e6, unit: w === 'M' ? undefined : 'm' }],
    asks: [askPick({ id: 'set', teach: 'Magnification says how many times bigger the **picture** is than the **real thing**.', prompt: `So how do you get ${w === 'M' ? 'the magnification' : w === 'ac' ? 'the real size' : 'the picture’s size'}?`, options: w === 'M' ? ['picture ÷ real', 'real ÷ picture', 'picture × real'] : w === 'ac' ? ['picture ÷ magnification', 'picture × magnification', 'magnification ÷ picture'] : ['real × magnification', 'real ÷ magnification', 'magnification ÷ real'], why: 'The picture is the bigger one.', after: '"magnification" = {"picture"/"real"}' }), ...(w !== 'im' ? [askNum({ id: 'u', teach: 'Put both sizes in the **same unit**. µm is easiest.', prompt: 'What’s the picture’s size in µm?', answer: im, why: '1 mm = 1000 µm, 1 cm = 10,000 µm.', after: `${n(im)} "µm"` })] : []), askNum({ id: 'x', teach: 'Now put the numbers in.', prompt: w === 'M' ? 'What’s the magnification?' : 'What’s the size, in µm?', answer: val, why: plain(last), after: answer })],
    guide: { goal: 'Go between a picture and the real thing.', idea: 'A picture of a cell is just the cell, **multiplied**. Divide to get back to real life.', plan: ['Same units for both sizes.', 'Magnification = picture ÷ real.'], watch: ['Measure in mm, then turn it into µm: × 1000.'], check: 'The real thing should be the smaller one.' },
  };
}

function scale(i: Inputs): KitOk {
  const [bar, obj] = [num(i, 'bar', 'the bar’s length on the page', { above: 0 }), num(i, 'obj', 'the object’s length on the page', { above: 0 })];
  const says = len(i, 'says', 'what the bar says', 'µm');
  const each = says / bar; const val = each * obj; const M = (bar * 1000) / says;
  const { steps, add } = stepList();
  add('How much is each mm on the page?', `{${size(says).m}/${n(bar)} "mm"} ${rel(each)} ${size(each).m} "for each mm"`, undefined, 'e');
  add('Times the object', `${n(obj)} · ${size(each).m} ${rel(val)} ${size(val).m}`, undefined, 'x');
  add('The magnification, too', `{${n(bar * 1000)} "µm"/${n(says)} "µm"} ${rel(M)} ${n(s4(M))}"×"`, 'The bar on the page over what it stands for.');
  const answer = size(val).m;
  const k = Math.min(260 / Math.max(bar, obj), 40);
  return {
    ok: true, answer, answerPlain: size(val).p, answerSize: 'xl', steps, label: 'Size from a scale bar', caption: `The real size. That’s ${like(val)}.`, details: [{ label: 'Magnification', value: `${n(s4(M))}"×"` }, { label: 'How many bars long', value: n(s4(obj / bar)) }],
    figure: <Scene label={`The object is ${np(s4(obj / bar))} scale bars long`} w={300} h={112}><rect x={150 - (obj * k) / 2} y={14} width={obj * k} height={44} rx={22} className="sci-fill" data-tone="green" /><circle cx={150 + obj * k * 0.1} cy={36} r={Math.min(11, obj * k * 0.12)} className="scope-nucleus" />{Array.from({ length: Math.min(30, Math.ceil(obj / bar - 1e-9)) }, (_, j) => { const x0 = 150 - (obj * k) / 2 + j * bar * k; const w = Math.min(bar, obj - j * bar) * k; return <rect key={j} x={x0} y={74} width={Math.max(1, w - 1.5)} height={6} className="sci-fill-solid" data-tone={j ? 'accent' : 'coral'} opacity={j ? 0.4 : 1} />; })}<T x={150} y={102}>{size(val).p}</T></Scene>,
    quantities: [{ key: 'x', label: 'Real size', symbol: 'x', value: val / 1e6, unit: 'm' }],
    asks: [askNum({ id: 'e', teach: 'A scale bar is a tiny ruler. Find what **one mm on the page** stands for.', prompt: 'How many µm is each mm on the page?', answer: each, why: `${np(says)} ÷ ${np(bar)}.`, after: size(each).m }), askNum({ id: 'x', teach: 'Now multiply by how long the object is on the page.', prompt: 'How long is it really, in µm?', answer: val, why: `${np(obj)} × ${np(s4(each))}.`, after: answer })],
    guide: { goal: 'Use a scale bar to find a real size.', idea: 'The bar shrinks and grows with the picture, so it’s always right. See **how many bars long** the object is.', plan: ['Measure the bar and the object with the same ruler.', 'Real size = object ÷ bar × what the bar says.'], watch: ['Use the ruler’s mm for both.'], check: 'Longer than the bar? Then the answer is more than the bar says.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'view', label: 'Field of view', title: 'How much you can see', solve: view, fields: [N('eye', 'Eyepiece', '×', true, '10'), N('lo', 'First objective', '×'), L('fov', 'Its field of view', ['mm', 'µm']), N('hi', 'New objective', '×'), N('k', 'Cells across', undefined, true)], examples: [{ eye: '10', lo: '4', fov: '4.5', hi: '40', k: '5' }, { lo: '10', fov: '1.8', hi: '40' }], make: (r) => { const [lo, fov] = pick(r, [['4', '4.5'], ['10', '1.8'], ['4', '4'], ['10', '2']]); return { eye: '10', lo, fov, fovU: 'mm', hi: pick(r, lo === '4' ? ['10', '40'] : ['40', '100']), k: String(pick(r, [3, 4, 5, 6, 9, 10])) }; } },
    { id: 'real', label: 'Real size', title: 'Picture, real thing, magnification', solve: real, fields: [L('im', 'Size in the picture', ['mm', 'cm', 'µm']), L('ac', 'Real size', ['µm', 'nm', 'mm']), N('M', 'Magnification', '×', true)], examples: [{ im: '40', ac: '50' }, { im: '3', imU: 'cm', M: '1200' }, { ac: '80', acU: 'nm', M: '50000' }], make: (r): Inputs => (r() < 0.5 ? { im: String(pick(r, [20, 30, 45, 60])), imU: 'mm', M: String(pick(r, [100, 400, 1000, 1500])) } : { im: String(pick(r, [20, 30, 45, 60])), imU: 'mm', ac: String(pick(r, [5, 10, 25, 50, 75])), acU: 'µm' }) },
    { id: 'bar', label: 'Scale bar', title: 'Measure with the bar', solve: scale, fields: [N('bar', 'Bar on the page', 'mm'), L('says', 'The bar says', ['µm', 'nm', 'mm']), N('obj', 'Object on the page', 'mm')], examples: [{ bar: '20', says: '10', obj: '65' }, { bar: '15', says: '500', saysU: 'nm', obj: '48' }], make: (r) => ({ bar: String(pick(r, [10, 15, 20, 25])), says: String(pick(r, [1, 2, 5, 10, 20, 50])), saysU: 'µm', obj: String(pick(r, [12, 28, 35, 48, 66, 80])) }) },
  ],
  khan: [khan('unit', 'Biology: Cells', 'https://www.khanacademy.org/science/biology/cell-structure-and-function')],
};
export default kit;
