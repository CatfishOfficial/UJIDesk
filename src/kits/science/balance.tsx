import { useState } from 'react';
import type { Markup } from '../../math/markup';
import type { Element } from '../../science/elements';
import { askNum, askPick, cap, khan, pick, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { MathGrid } from '../figures';
import { nameOf, Reaction, shareReaction } from './chem';
import { NET } from './netIonicMode';
import { balance, countOf, elementsIn, inspect, KIND, kindOf, readEquation, show, totalOf, write, type Equation, type Species } from './reaction';

/** Balancing equations, and what kind of reaction each one is. */

const q = (s: string): Markup => `"${s}"`;
const elName = (el: Element | 'charge') => (el === 'charge' ? 'charge' : el.name.toLowerCase());
const rowsOf = (e: Equation): (Element | 'charge')[] => { const all = [...e.left, ...e.right]; return [...elementsIn(all), ...(all.some((x) => x.charge) ? (['charge'] as const) : [])]; };
const sides = (e: Equation, c: number[], el: Element | 'charge'): [number, number] => [totalOf(e.left, c.slice(0, e.left.length), el), totalOf(e.right, c.slice(e.left.length), el)];
const signed = (el: Element | 'charge', v: number) => (el === 'charge' && v > 0 ? `+${v}` : String(v));

function solve(i: Inputs): KitOk {
  const e = readEquation(i.eq ?? '');
  const all = [...e.left, ...e.right];
  const c = balance(e);
  const typed = all.map((x) => x.coef ?? 1);
  const rows = rowsOf(e);
  const wasDone = all.some((x) => x.coef !== null) && rows.every((el) => { const [a, b] = sides(e, typed, el); return a === b; });
  const ones = all.map(() => 1);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const kind = kindOf(e);
  const off = rows.filter((el) => { const [a, b] = sides(e, ones, el); return a !== b; });
  add('Count the atoms on each side', rows.map((el) => { const [a, b] = sides(e, ones, el); return `${q(`${el === 'charge' ? 'charge' : el.symbol}:`)} ${signed(el, a)} "vs" ${signed(el, b)}`; }).join(',   '), off.length ? `${cap(off.map(elName).join(', '))} ${off.length > 1 ? 'don’t match' : 'doesn’t match'} yet.` : 'They all match already.', 'count');
  const by = inspect(e, c);
  if (off.length) {
    const s = all[by.start];
    add('Start with the most complicated one', `1 ${q(show(s))}`, `Give ${show(s)} a 1 for now. It fixes the most atoms at once.`, 'start');
    let last = '';
    for (const m of by.moves) {
      const x = all[m.species];
      const each = Math.abs(countOf(x, m.el));
      const val = m.value.isInteger() ? String(m.value.n) : `{${m.value.n}/${m.value.d}}`;
      add(`Match the ${elName(m.el)}`, `${val} ${q(show(x))}`, m.el === 'charge' ? 'So the charge is the same on both sides.' : m.from > 0 ? `${show(x)} has to supply ${tidyN(m.from)}, and each one has ${each}.` : undefined, last ? undefined : 'move');
      last = show(x);
    }
    if (!by.done) add('Work out the rest with algebra', q(write(e, c)), 'Give each number left a letter and write one equation for each element. They settle on these.');
    if (by.scale > 1) add(`Multiply everything by ${by.scale}`, q(write(e, c)), 'So there are no fractions left.', 'scale');
  }
  add('Check', rows.map((el) => { const [a, b] = sides(e, c, el); return `${q(`${el === 'charge' ? 'charge' : el.symbol}:`)} ${signed(el, a)} = ${signed(el, b)}`; }).join(',   '), undefined, 'check');
  const out = write(e, c, true);
  const first = off.find((el) => el !== 'charge') as Element | undefined;
  if (first) {
    const [a, b] = sides(e, ones, first);
    asks.push(askNum({ id: 'count', teach: 'Reactions only rearrange atoms, so each side needs the **same number** of every kind. Count what you have first.', prompt: `As it’s written, how many ${first.name.toLowerCase()} atoms are on the left?`, context: q(write(e, null)), answer: a, why: `${a} on the left and ${b} on the right, so it isn’t balanced yet.`, after: `${q(`${first.symbol}:`)} ${a} "vs" ${b}` }));
    asks.push(askPick({ id: 'start', teach: 'Only the big numbers **in front** can change. Changing a small number would make it a different substance.', prompt: 'Which one can you change?', options: ['The number in front of a formula', 'The small number inside a formula', 'Either one'], why: 'H₂O₂ isn’t “more water”. It’s hydrogen peroxide.', after: q('only the numbers in front') }));
  }
  // Ask for the numbers that aren't 1, up to three.
  const ask = all.map((x, j) => ({ x, j })).filter(({ j }) => c[j] > 1 || !off.length).slice(-3);
  ask.forEach(({ x, j }, k) => asks.push(askNum({ id: k === 0 ? 'move' : k === ask.length - 1 ? 'scale' : `n${j}`, teach: k === 0 ? 'Give the most complicated formula a 1, then match one element at a time. Leave anything on its own (like O₂) for last.' : 'Keep going until every element matches. If you get a fraction, multiply everything.', prompt: `In the smallest whole numbers, what goes in front of ${show(x)}?`, context: q(write(e, all.map((_, z) => (ask.slice(0, k).some((w) => w.j === z) ? c[z] : 1)))), answer: c[j], why: `With ${c[j]}, everything matches.`, hint: k ? 'Use the numbers you already have, and count that element on the other side.' : `Start by giving ${show(all[by.start])} a 1, and see what the others need.`, after: `${c[j]} ${q(show(x))}` })));
  const top = ['"before"', '"after"'];
  return {
    ok: true, answer: q(out), answerPlain: out, answerView: <Reaction e={e} c={c} />, steps, label: `Balance ${write(e, null)}`,
    caption: wasDone && typed.join() !== c.join() ? 'What you typed does balance. These are the smallest numbers.' : wasDone ? 'It was already balanced.' : `${KIND[kind].name}. ${KIND[kind].why}`,
    details: [{ label: 'Type', value: q(KIND[kind].name) }, ...all.map((x) => ({ x, name: x.charge || !x.parts.length ? null : nameOf({ text: x.text, parts: x.parts }) })).filter((y) => y.name).slice(0, 4).map((y) => ({ label: cap(y.name!), value: q(show(y.x)) }))],
    figure: <MathGrid label="Atoms on each side" top={top} side={rows.map((el) => q(el === 'charge' ? 'charge' : el.symbol))} cells={rows.map((el) => sides(e, c, el).map((v) => signed(el, v)))} tones={rows.map(() => ['green', 'green'])} />,
    quantities: [], things: [shareReaction(e, c)], asks,
    guide: { goal: 'Make both sides have the same atoms.', idea: 'Atoms aren’t made or destroyed in a reaction. They just **swap partners**. So everything that goes in has to come out.', plan: ['Count every element on both sides.', 'Give the most complicated formula a 1.', 'Match one element at a time, leaving lone elements for last.', 'Clear any fractions.', 'Count again.'], watch: ['Never touch the small numbers.', 'A number in front multiplies the **whole** formula.', 'If a group like SO₄ stays together, count it as one thing.'], check: `Count again with the numbers in: ${rows.slice(0, 3).map((el) => { const [a] = sides(e, c, el); return `${signed(el, a)} ${el === 'charge' ? 'charge' : el.symbol}`; }).join(', ')} on each side.` },
  };
}
const tidyN = (v: number) => String(Number(v.toFixed(3)));

/** Try the numbers yourself: every element turns green once it matches. */
function TryIt({ eq }: { eq: string }) {
  let e: Equation;
  try { e = readEquation(eq); balance(e); } catch { return null; }
  return <Steppers key={eq} e={e} />;
}
function Steppers({ e }: { e: Equation }) {
  const all = [...e.left, ...e.right];
  const [c, setC] = useState(() => all.map((x) => x.coef ?? 1));
  const rows = rowsOf(e);
  const good = rows.every((el) => { const [a, b] = sides(e, c, el); return a === b; });
  const step = (j: number, by: number) => setC(c.map((v, k) => (k === j ? Math.min(30, Math.max(1, v + by)) : v)));
  const one = (x: Species, j: number) => (
    <span key={j} className="sci-try-one" role="group" aria-label={show(x)}>
      <button type="button" onClick={() => step(j, 1)} disabled={c[j] >= 30} aria-label={`One more ${show(x)}`}>+</button>
      <span className="sci-try-name"><b>{c[j]}</b>{show(x)}</span>
      <button type="button" onClick={() => step(j, -1)} disabled={c[j] <= 1} aria-label={`One fewer ${show(x)}`}>−</button>
    </span>
  );
  return (
    <div className={`sci-try ${good ? 'is-good' : ''}`}>
      <div className="sci-try-row">
        {e.left.map((x, j) => one(x, j))}
        <span className="sci-try-arrow" aria-hidden>→</span>
        {e.right.map((x, j) => one(x, e.left.length + j))}
      </div>
      <div className="sci-try-atoms" role="status">
        {rows.map((el) => { const [a, b] = sides(e, c, el); return <span key={el === 'charge' ? 'charge' : el.symbol} className={a === b ? 'is-even' : ''}><b>{el === 'charge' ? 'charge' : el.symbol}</b> {signed(el, a)} {a === b ? '=' : '≠'} {signed(el, b)}</span>; })}
        {good && <strong>Balanced!</strong>}
      </div>
    </div>
  );
}

const EQS = ['Fe + O2 -> Fe2O3', 'C3H8 + O2 -> CO2 + H2O', 'Al + HCl -> AlCl3 + H2', 'KClO3 -> KCl + O2', 'N2 + H2 -> NH3', 'Na + H2O -> NaOH + H2', 'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O', 'C2H6 + O2 -> CO2 + H2O', 'Mg + N2 -> Mg3N2', 'Pb(NO3)2 + KI -> PbI2 + KNO3', 'Zn + AgNO3 -> Zn(NO3)2 + Ag', 'NH3 + O2 -> NO + H2O', 'P4 + O2 -> P2O5', 'H2O2 -> H2O + O2', 'Fe2O3 + CO -> Fe + CO2', 'AgNO3 + CaCl2 -> AgCl + Ca(NO3)2', 'C6H12O6 + O2 -> CO2 + H2O', 'Al2O3 -> Al + O2'];
const kit: KitDef = {
  modes: [
    {
      id: 'balance', label: 'Balance', title: 'Balance a chemical equation', solve,
      fields: [{ kind: 'expr', key: 'eq', label: 'The reaction', placeholder: 'Fe + O2 -> Fe2O3', wants: 'reaction', reads: (v) => { try { return q(write(readEquation(v), null, true)); } catch { return null; } } }],
      examples: [{ eq: 'Fe + O2 -> Fe2O3' }, { eq: 'C3H8 + O2 -> CO2 + H2O' }, { eq: 'Pb(NO3)2 + KI -> PbI2 + KNO3' }, { eq: 'MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O' }],
      make: (r) => ({ eq: pick(r, EQS) }), live: (i) => <TryIt eq={i.eq ?? ''} />,
    },
    NET,
  ],
  khan: [khan('unit', 'Chemical reactions and stoichiometry', 'https://www.khanacademy.org/science/chemistry/chemical-reactions-stoichiometry')],
};
export default kit;
