import { findElement, type Element } from '../../science/elements';
import { composition, formulaOf } from '../../science/chem/formula';
import { askNum, askPick, cap, eqn, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Bars } from '../figures';
import { fm, formulaBox, gmol, M, nameOf, shareFormula } from './chem';
import { pretty, readFormula } from './reaction';

/** What compounds are made of: percent by mass, formulas from percents, and hydrates. */

const pc = (v: number) => Number(v.toFixed(2));

function percent(i: Inputs): KitOk {
  const f = readFormula(i.f ?? '', 'f');
  const rows = composition(f);
  const m = M(f);
  const g = has(i, 'g') ? num(i, 'g', 'the sample', { above: 0 }) : null;
  const { steps, add } = stepList();
  add('Molar mass', `${rows.map((c) => (c.n > 1 ? `${c.n} · ${c.el.mass}` : c.el.mass)).join(' + ')} = ${gmol(m)} "g/mol"`, 'The whole thing.', 'M');
  for (const c of rows) add(`${c.el.name}’s share`, `{${n(c.grams, 5)}/${gmol(m)}} · 100% ${eqn(pc(c.percent)).replace('=', '≈')}%`, undefined, c === rows[0] ? 'one' : undefined);
  if (g !== null) add(`In ${np(g)} g of it`, rows.map((c) => `"${c.el.symbol}:" ${n((g * c.percent) / 100)} "g"`).join(',   '), 'The same share of any amount.', 'g');
  const a = rows[0];
  const answer = rows.map((c) => `${n(pc(c.percent))}% "${c.el.symbol}"`).join(',  ');
  return {
    ok: true, answer, answerPlain: rows.map((c) => `${np(pc(c.percent))}% ${c.el.symbol}`).join(', '), answerSize: rows.length > 3 ? 'lg' : undefined, steps, label: `Percent composition of ${pretty(f.text)}`,
    caption: `By mass, in ${nameOf(f) ?? pretty(f.text)}.`,
    details: [{ label: 'Molar mass', value: `${gmol(m)} "g/mol"` }, ...(g !== null ? rows.map((c) => ({ label: `${c.el.name} in ${np(g)} g`, value: `${n((g * c.percent) / 100)} "g"` })) : [])],
    figure: <Bars label="Each element's share of the mass" unit="%" items={rows.map((c, j) => ({ label: c.el.symbol, value: pc(c.percent), tone: (['accent', 'coral', 'green', 'ink'] as const)[j % 4] }))} />,
    quantities: rows.map((c) => ({ key: c.el.symbol, label: `${c.el.name}, percent`, value: pc(c.percent), unit: '%' })), things: [shareFormula(f, g === null ? undefined : g / m)],
    asks: [
      askNum({ id: 'M', teach: 'You need the whole before you can find a share of it.', prompt: `What’s the molar mass of ${pretty(f.text)}?`, context: fm(f.text), answer: m, places: 1, why: 'Every atom’s mass, added up.', after: `${gmol(m)} "g/mol"` }),
      askNum({ id: 'one', teach: 'Percent is **part ÷ whole × 100**. The part is all of that element’s atoms, not just one.', prompt: `What percent of the mass is ${a.el.name.toLowerCase()}?`, context: `{${n(a.grams, 5)}/${gmol(m)}} · 100`, answer: pc(a.percent), places: 1, calc: `${a.grams}/${m}*100`, slip: a.n > 1 ? [[(a.el.mass / m) * 100, `That’s just one ${a.el.symbol}. There are ${a.n}.`]] : [], why: `${n(a.grams, 5)} of every ${gmol(m)} grams.`, after: `${n(pc(a.percent))}% "${a.el.symbol}"` }),
      ...(g !== null ? [askNum({ id: 'g', teach: 'The share is the same for a crumb or a truckload.', prompt: `How many grams of ${a.el.name.toLowerCase()} are in ${np(g)} g?`, answer: (g * a.percent) / 100, why: 'Percent of the total.', after: `${n((g * a.percent) / 100)} "g"` })] : []),
    ],
    guide: { goal: `Find what share of ${pretty(f.text)} each element is.`, idea: 'Atoms don’t weigh the same, so counting them isn’t enough. Water has twice as many H atoms as O, but it’s nearly **89% oxygen** by mass.', plan: ['Molar mass of the whole thing.', 'Each element’s mass ÷ the whole × 100.'], watch: ['Use every atom of the element, not just one.'], check: `They should add up to 100% (these make ${np(Number(rows.reduce((t, c) => t + pc(c.percent), 0).toFixed(1)))}%).` },
  };
}

/** "C 40.0, H 6.7, O 53.3" or "40% carbon, 6.7% hydrogen". */
export function readShares(src: string, key = 'x'): { el: Element; v: number }[] {
  const s = src.replace(/percent|grams?|%|(?<=\d)\s*g\b|:|=|\bof\b|\band\b/gi, ' ');
  const out: { el: Element; v: number }[] = [];
  for (const m of s.matchAll(/([A-Za-z]+)\s*(\d*\.?\d+)|(\d*\.?\d+)\s*([A-Za-z]+)/g)) {
    const el = findElement(m[1] ?? m[4]) ?? fail(`“${m[1] ?? m[4]}” isn’t an element UJI knows.`, key);
    const v = Number(m[2] ?? m[3]);
    if (!(v > 0)) fail(`Give ${el.name.toLowerCase()} a number above 0.`, key);
    if (out.some((x) => x.el === el)) fail(`${el.name} is there twice.`, key);
    out.push({ el, v });
  }
  if (out.length < 2) fail('Give at least two elements with their numbers, like C 40.0, H 6.7, O 53.3.', key);
  return out;
}
/** The smallest whole numbers these are close to, trying ×1, ×2, … ×8. */
export function wholeRatio(xs: number[]): { by: number; whole: number[] } {
  let best = { by: 1, whole: xs.map(Math.round), off: Infinity };
  for (let by = 1; by <= 8; by++) {
    const whole = xs.map((x) => Math.round(x * by));
    const off = Math.max(...xs.map((x, j) => Math.abs(x * by - whole[j]) / by ** 0.5));
    if (off < 0.09) return { by, whole };
    if (off < best.off) best = { by, whole, off };
  }
  return best;
}
/** Carbon, then hydrogen, then the rest by name (or metals first, when there's no carbon). */
const hill = (parts: [Element, number][]) => (parts.some(([e]) => e.symbol === 'C') ? [...parts].sort(([a], [b]) => (a.symbol === 'C' ? -2 : a.symbol === 'H' ? -1 : 0) - (b.symbol === 'C' ? -2 : b.symbol === 'H' ? -1 : 0) || a.symbol.localeCompare(b.symbol)) : parts);

function empirical(i: Inputs): KitOk {
  const shares = readShares(text(i, 'x', 'Give each element with its percent or grams, like C 40.0, H 6.7, O 53.3.'));
  const total = shares.reduce((t, x) => t + x.v, 0);
  const isPct = Math.abs(total - 100) < 1.5;
  const mol = shares.map((x) => x.v / x.el.mass);
  const least = Math.min(...mol);
  const ratio = mol.map((x) => x / least);
  const { by, whole } = wholeRatio(ratio);
  if (Math.max(...whole) > 60) fail('Those numbers don’t come out to a simple formula. Check them.', 'x');
  const f = readFormula(formulaOf(hill(shares.map((x, j) => [x.el, whole[j]]))));
  const em = M(f);
  const mm = has(i, 'mm') ? num(i, 'mm', 'the molar mass', { above: 0 }) : null;
  const { steps, add } = stepList();
  if (isPct) add('Pretend you have 100 g', shares.map((x) => `${n(x.v)} "g ${x.el.symbol}"`).join(',   '), 'Then the percents are grams.');
  add('Grams to moles', shares.map((x, j) => `"${x.el.symbol}:" {${n(x.v)}/${x.el.mass}} ${eqn(mol[j])}`).join(',   '), 'Divide each by its atomic mass.', 'mol');
  add('Divide by the smallest', shares.map((x, j) => `"${x.el.symbol}:" {${n(mol[j])}/${n(least)}} ≈ ${n(Number(ratio[j].toFixed(2)))}`).join(',   '), `The smallest is ${np(least)}.`, 'ratio');
  if (by > 1) add(`Multiply by ${by} to get whole numbers`, shares.map((x, j) => `"${x.el.symbol}:" ${n(Number(ratio[j].toFixed(2)))} · ${by} ≈ ${whole[j]}`).join(',   '), 'A .5 needs ×2, a .33 or .67 needs ×3, a .25 or .75 needs ×4.', 'by');
  else add('Round to whole numbers', shares.map((x, j) => `"${x.el.symbol}:" ${whole[j]}`).join(',   '), 'They’re close enough: measurements are never perfect.', 'by');
  add('Empirical formula', fm(f.text), 'The simplest ratio.', 'by');
  let answer = fm(f.text);
  let k = 1;
  let full = f;
  if (mm !== null) {
    k = Math.round(mm / em);
    if (k < 1 || Math.abs(mm / em - k) > 0.12 * Math.max(1, k / 4)) fail(`The molar mass should be a whole number of times ${gmol(em)}, which is what ${pretty(f.text)} weighs. ${np(mm)} is ${np(Number((mm / em).toFixed(2)))} times it.`, 'mm');
    full = readFormula(formulaOf(f.parts.map((p) => [p.el, p.n * k])));
    add('How many times does it fit in the real molar mass?', `{${n(mm)}/${gmol(em)}} ≈ ${k}`, undefined, 'k');
    add('Molecular formula', `${fm(f.text)} "× ${k} =" ${fm(full.text)}`, k === 1 ? 'They’re the same.' : 'Every small number gets multiplied.', 'k');
    answer = fm(full.text);
  }
  const p = shares[0];
  return {
    ok: true, answer, answerPlain: pretty(full.text), steps, things: [shareFormula(full)], label: `Formula from ${shares.map((x) => `${np(x.v)}${isPct ? '%' : ' g'} ${x.el.symbol}`).join(', ')}`,
    caption: `${mm !== null ? `The simplest ratio is ${pretty(f.text)}. ` : ''}${nameOf(full) ? `${cap(nameOf(full)!)} has this formula.` : ''}${isPct || Math.abs(total - 100) > 12 ? '' : ` Those add up to ${np(Number(total.toFixed(1)))}, so UJI took them as grams.`}`.trim() || undefined,
    details: [...(mm !== null ? [{ label: 'Empirical formula', value: fm(f.text) }] : []), { label: 'Empirical mass', value: `${gmol(em)} "g/mol"` }],
    figure: <Bars label="Moles of each element, compared with the smallest" items={shares.map((x, j) => ({ label: x.el.symbol, value: Number((ratio[j] * by).toFixed(2)), note: `${np(Number(ratio[j].toFixed(2)))}${by > 1 ? ` → ${whole[j]}` : ''}`, tone: (['accent', 'coral', 'green', 'ink'] as const)[j % 4] }))} />,
    asks: [
      askNum({ id: 'mol', teach: 'A formula counts **atoms**, not grams. So turn each into moles first.', prompt: `How many moles is ${np(p.v)} g of ${p.el.symbol}?`, context: `{${n(p.v)}/${p.el.mass}}`, answer: mol[0], calc: `${p.v}/${p.el.mass}`, slip: [[p.v * p.el.mass, 'Divide by the atomic mass, don’t multiply.']], why: 'Grams ÷ molar mass.', after: `"${p.el.symbol}:" ${n(mol[0])} "mol"` }),
      askPick({ id: 'ratio', teach: 'To see the ratio, divide them all by the smallest one. That one becomes 1.', prompt: 'Which one do you divide by?', context: shares.map((x, j) => `"${x.el.symbol}:" ${n(mol[j])}`).join(',  '), options: [np(least), ...mol.filter((x) => x !== least).map(np), '100'].slice(0, 4), why: 'The smallest, so nothing drops below 1.', after: shares.map((x, j) => `"${x.el.symbol}:" ${n(Number(ratio[j].toFixed(2)))}`).join(',  ') }),
      askPick({ id: 'by', teach: 'You can’t have half an atom. If they’re not whole yet, multiply them all by the same small number.', prompt: 'So what’s the simplest formula?', context: shares.map((x, j) => `"${x.el.symbol}:" ${n(Number(ratio[j].toFixed(2)))}`).join(',  '), options: [pretty(f.text), pretty(formulaOf(f.parts.map((q, j) => [q.el, q.n + (j === 0 ? 1 : 0)]))), pretty(formulaOf(f.parts.map((q, j) => [q.el, q.n + (j === f.parts.length - 1 ? 1 : 0)])))], why: by > 1 ? `Times ${by} makes them all whole.` : 'They’re already close to whole numbers.', after: fm(f.text) }),
      ...(mm !== null ? [askNum({ id: 'k', teach: 'The real molecule is some whole number of these units. Compare the masses.', prompt: `How many times does ${gmol(em)} go into ${np(mm)}?`, context: `{${n(mm)}/${gmol(em)}}`, answer: k, why: 'So multiply every small number by it.', after: fm(full.text) })] : []),
    ],
    guide: { goal: 'Find the formula from how much of each element there is.', idea: 'The small numbers in a formula are a **ratio of atoms**. Percents and grams compare weights, so turn them into moles to compare counts.', plan: ['Percent → grams (pretend 100 g).', 'Grams → moles.', 'Divide by the smallest.', 'Multiply until they’re whole.', 'With a molar mass: see how many times it fits.'], watch: ['Don’t round 1.5 to 2. Multiply everything by 2 instead.'], check: `Work out the percents of ${pretty(f.text)} and compare.` },
  };
}

function hydrate(i: Inputs): KitOk {
  const f = readFormula(i.salt ?? '', 'salt');
  const wet = num(i, 'wet', 'the mass before heating', { above: 0 });
  const dry = num(i, 'dry', 'the mass after heating', { above: 0 });
  if (dry >= wet) fail('Heating drives water off, so it has to weigh less afterwards.', 'dry');
  const m = M(f);
  const [w, a, b] = [wet - dry, dry / m, (wet - dry) / 18.02];
  const x = b / a;
  const k = Math.round(x);
  if (k < 1) fail('That’s less than one water for each formula. Check the masses.', 'wet');
  const { steps, add } = stepList();
  add('The water is what went missing', `${n(wet)} - ${n(dry)} = ${n(w)} "g"`, undefined, 'w');
  add('Moles of each', `${fm(f.text)}":" {${n(dry)}/${gmol(m)}} ${eqn(a)},   "H₂O:" {${n(w)}/18.02} ${eqn(b)}`, undefined, 'mol');
  add('Waters for each one', `{${n(b)}/${n(a)}} ≈ ${n(Number(x.toFixed(2)))} "→" ${k}`, 'It has to be a whole number.', 'x');
  const out = `${pretty(f.text)}·${k > 1 ? k : ''}H₂O`;
  return {
    ok: true, answer: `"${out}"`, answerPlain: out, steps, label: `Hydrate of ${pretty(f.text)}`, caption: `${k} water${k > 1 ? 's' : ''} for every ${pretty(f.text)}.${Math.abs(x - k) > 0.2 ? ` It came out as ${np(Number(x.toFixed(2)))}, so the measurements are a bit off.` : ''}`,
    details: [{ label: 'Percent water', value: `${n(pc((w / wet) * 100))}%` }, { label: 'Molar mass with the water', value: `${gmol(m + k * 18.015)} "g/mol"` }],
    figure: <Bars label="What the hydrate was made of" unit=" g" items={[{ label: pretty(f.text), value: dry, note: `${np(dry)} g` }, { label: 'water', value: w, note: `${np(Number(w.toPrecision(5)))} g`, tone: 'coral' }]} />,
    quantities: [{ key: 'x', label: 'Waters', symbol: 'x', value: k }], things: [shareFormula(readFormula(out), a)],
    asks: [
      askNum({ id: 'w', teach: 'Heating a hydrate boils the water out of the crystal. The mass that disappears **is** the water.', prompt: 'How many grams of water left?', answer: w, why: 'Before minus after.', after: `${n(w)} "g water"` }),
      askNum({ id: 'mol', teach: 'Moles again, since the formula counts pieces.', prompt: `How many moles of ${pretty(f.text)} are left?`, context: `{${n(dry)}/${gmol(m)}}`, answer: a, calc: `${dry}/${m}`, why: 'Grams ÷ molar mass.', after: `${n(a)} "mol"` }),
      askNum({ id: 'x', teach: 'Divide the water’s moles by the salt’s.', prompt: 'How many waters go with each one? Round to a whole number.', context: `{${n(b)}/${n(a)}}`, answer: k, why: 'That’s the number in front of H₂O.', after: `"${out}"` }),
    ],
    guide: { goal: `Find x in ${pretty(f.text)}·xH₂O.`, idea: 'Some crystals keep water **locked inside**, always the same number for each formula. Heat drives it out, and the drop in mass tells you how much there was.', plan: ['Water = before − after.', 'Both to moles.', 'Water ÷ salt.'], watch: ['The dot isn’t multiplication. It means “comes with”.'], check: 'It should land close to a whole number.' },
  };
}

const EMP: [string, string, string][] = [['C 40.0, H 6.7, O 53.3', '180.2', ''], ['C 85.6, H 14.4', '56.1', ''], ['Fe 69.9, O 30.1', '', ''], ['K 26.6, Cr 35.4, O 38.0', '', ''], ['P 43.6, O 56.4', '283.9', ''], ['N 30.4, O 69.6', '92.0', ''], ['Na 32.4, S 22.6, O 45.0', '', ''], ['C 92.3, H 7.7', '78.1', '']];
const SALTS: [string, number][] = [['CuSO4', 5], ['MgSO4', 7], ['CaCl2', 2], ['BaCl2', 2], ['Na2CO3', 10], ['CoCl2', 6], ['CaSO4', 2]];
const kit: KitDef = {
  modes: [
    { id: 'percent', label: 'Percent', title: 'Percent composition by mass', solve: percent, fields: [formulaBox('f', 'Formula', 'H2O, or glucose'), { kind: 'num', key: 'g', label: 'Sample', optional: true, suffix: 'g' }], examples: [{ f: 'H2O' }, { f: 'C6H12O6', g: '50' }, { f: 'Fe2O3' }], make: (r) => ({ f: pick(r, ['CO2', 'NaHCO3', 'NH4NO3', 'CaCO3', 'C2H6O', 'KMnO4', 'Mg(OH)2', 'C3H8']) }) },
    { id: 'empirical', label: 'Find the formula', title: 'Empirical and molecular formulas', solve: empirical, fields: [{ kind: 'expr', key: 'x', label: 'Percent or grams of each', placeholder: 'C 40.0, H 6.7, O 53.3' }, { kind: 'num', key: 'mm', label: 'Molar mass', optional: true, suffix: 'g/mol' }], examples: [{ x: 'C 40.0, H 6.7, O 53.3', mm: '180.2' }, { x: 'P 43.6, O 56.4' }, { x: '69.9% iron, 30.1% oxygen' }], make: (r) => { const [x, mm] = pick(r, EMP); return { x, mm }; } },
    { id: 'hydrate', label: 'Hydrates', title: 'How much water is in the crystal?', solve: hydrate, fields: [formulaBox('salt', 'Without the water', 'CuSO4'), { kind: 'num', key: 'wet', label: 'Before heating', suffix: 'g' }, { kind: 'num', key: 'dry', label: 'After heating', suffix: 'g' }], examples: [{ salt: 'CuSO4', wet: '5.00', dry: '3.20' }, { salt: 'MgSO4', wet: '12.3', dry: '6.01' }], make: (r) => { const [salt, k] = pick(r, SALTS); const dry = int(r, 200, 900) / 100; const m = M(readFormula(salt)); return { salt, dry: dry.toFixed(2), wet: (dry * (1 + (k * 18.02) / m)).toFixed(2) }; } },
  ],
  khan: [khan('unit', 'Chemical reactions and stoichiometry', 'https://www.khanacademy.org/science/chemistry/chemical-reactions-stoichiometry')],
};
export default kit;
