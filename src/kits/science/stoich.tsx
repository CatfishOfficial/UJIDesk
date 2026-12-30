import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Bars } from '../figures';
import { MathView } from '../../components/ui/MathView';
import { plain } from '../math/geo';
import { AVOGADRO, gmol, shareFormula, shareReaction } from './chem';
import { balance, readEquation, show, write, type Equation, type Species } from './reaction';

/** Stoichiometry: how much of one thing makes how much of another, what runs out first, and percent yield. */

type Unit = 'g' | 'mol' | 'L' | 'particles';
const UNITS: { id: Unit; label: string }[] = [{ id: 'g', label: 'grams' }, { id: 'mol', label: 'moles' }, { id: 'L', label: 'liters of gas' }, { id: 'particles', label: 'particles' }];
const word = (u: Unit) => u;
const unitAt = (i: Inputs, key: string): Unit => UNITS.find((u) => u.id === i[`${key}U`])?.id ?? 'g';
const q = (s: string): Markup => `"${s}"`;
const per = (u: Unit, x: Species) => ({ g: Number(x.mass.toFixed(2)), mol: 1, L: 22.4, particles: AVOGADRO })[u];
const perM = (u: Unit, x: Species): Markup => (u === 'g' ? gmol(x.mass) : n(per(u, x)));

interface Rx { e: Equation; all: Species[]; c: number[]; line: string }
function reaction(i: Inputs): Rx {
  const e = readEquation(i.eq ?? '');
  const c = balance(e);
  return { e, all: [...e.left, ...e.right], c, line: write(e, c) };
}
/** What there is to pick from: the reaction's formulas (or the example's, while it's empty). */
const HINT = 'N2 + H2 -> NH3';
function choices(i: Inputs, side: 'all' | 'left' | 'right', skip = 0): { id: string; label: string }[] {
  let e: Equation;
  try { e = readEquation(i.eq || HINT); } catch { e = readEquation(HINT); }
  const xs = side === 'all' ? [...e.left, ...e.right] : e[side];
  // The one people usually mean goes first.
  const list = skip < 0 ? [...e.right, ...e.left] : [...xs.slice(skip), ...xs.slice(0, skip)];
  return list.map((x) => ({ id: x.text, label: show(x) }));
}
const at = (rx: Rx, id: string) => rx.all.findIndex((x) => x.text === id);

function amounts(i: Inputs): KitOk {
  const rx = reaction(i);
  const a = at(rx, i.c_a);
  const v = num(i, 'amt', 'the amount', { above: 0 });
  const b = at(rx, i.c_b);
  if (a === b) fail('That’s the same one twice. Pick a different one to find.', 'amt');
  const [ua, ub] = [unitAt(i, 'amt'), (i.c_ub || 'g') as Unit];
  const [A, B] = [rx.all[a], rx.all[b]];
  const [ka, kb] = [per(ua, A), per(ub, B)];
  const ma = v / ka;
  const mb = (ma * rx.c[b]) / rx.c[a];
  const out = mb * kb;
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const unbalanced = rx.all.some((x, j) => (x.coef ?? 1) !== rx.c[j]);
  add('The balanced equation', q(rx.line), unbalanced ? 'UJI balanced it first. The numbers in front matter here.' : 'It’s balanced already.');
  if (ua !== 'mol') {
    add(`${show(A)} to moles`, `{${n(v)} ${q(word(ua))}/${perM(ua, A)}} ${eqn(ma)} "mol"`, ua === 'g' ? `Divide by its molar mass, ${gmol(A.mass)} g/mol.` : ua === 'L' ? 'One mole of any gas is 22.4 L at STP.' : 'One mole is 6.022 × 10²³.', 'ma');
    asks.push(askNum({ id: 'ma', teach: 'A balanced equation counts **moles**, not grams. So turn what you have into moles first.', prompt: `How many moles of ${show(A)} is that?`, context: `{${n(v)}/${perM(ua, A)}}`, answer: ma, calc: `${v}/${ka}`, slip: [[v * ka, 'Divide to get to moles.']], why: 'Divide by what one mole is.', after: `${n(ma)} "mol"` }));
  }
  add('Use the numbers in front', `${n(ma)} · {${rx.c[b]}/${rx.c[a]}} ${eqn(mb)} "mol" ${q(show(B))}`, `For every ${rx.c[a]} ${show(A)}, there are ${rx.c[b]} ${show(B)}.`, 'mb');
  asks.push(askPick({ id: 'ratio', teach: 'The numbers in front are a **recipe**. They tell you how moles of one thing compare to moles of another.', prompt: `To go from moles of ${show(A)} to moles of ${show(B)}, multiply by…`, context: q(rx.line), options: [`${rx.c[b]}/${rx.c[a]}`, ...(rx.c[a] !== rx.c[b] ? [`${rx.c[a]}/${rx.c[b]}`] : ['2/1']), `${gmol(B.mass)}/${gmol(A.mass)}`], why: 'What you want goes on top, what you have goes underneath.', after: `{${rx.c[b]}/${rx.c[a]}}` }));
  asks.push(askNum({ id: 'mb', teach: 'Multiply by that ratio.', prompt: `How many moles of ${show(B)}?`, context: `${n(ma)} · {${rx.c[b]}/${rx.c[a]}}`, answer: mb, calc: `${ma}*${rx.c[b]}/${rx.c[a]}`, why: 'Moles to moles is just the recipe.', after: `${n(mb)} "mol"` }));
  if (ub !== 'mol') {
    add(`Moles of ${show(B)} to ${UNITS.find((u) => u.id === ub)!.label}`, `${n(mb)} · ${perM(ub, B)} ${eqn(out)} ${q(word(ub))}`, ub === 'g' ? `Its molar mass is ${gmol(B.mass)} g/mol.` : undefined, 'out');
    asks.push(askNum({ id: 'out', teach: 'Last, turn the moles into what the question wants.', prompt: `How many ${ub === 'g' ? 'grams' : word(ub)} is that?`, context: `${n(mb)} · ${perM(ub, B)}`, answer: out, calc: `${mb}*${kb}`, why: 'Leaving moles, you multiply.', after: `${n(out)} ${q(word(ub))}` }));
  }
  const answer = `${n(out)} ${q(word(ub))} ${q(show(B))}`;
  const chain = [`${n(v)} ${q(`${word(ua)} ${show(A)}`)}`, ...(ua !== 'mol' ? [`${n(ma)} "mol" ${q(show(A))}`] : []), `${n(mb)} "mol" ${q(show(B))}`, ...(ub !== 'mol' ? [answer] : [])];
  return {
    ok: true, answer, answerPlain: `${np(out)} ${word(ub)} ${show(B)}`, steps, label: `${np(v)} ${word(ua)} ${show(A)} to ${show(B)}`,
    caption: `${rx.e.left.includes(A) ? (rx.e.left.includes(B) ? 'That’s how much it needs.' : 'As long as there’s plenty of everything else.') : 'That’s how much it goes with.'}`,
    details: [{ label: 'Balanced', value: q(rx.line) }, { label: 'Mole ratio', value: `${rx.c[a]} ${q(show(A))} ":" ${rx.c[b]} ${q(show(B))}` }],
    figure: <div className="sci-chain" role="img" aria-label="The road from one to the other">{chain.map((x, j) => <span key={j}><MathView m={x} /></span>)}</div>,
    quantities: [{ key: 'out', label: `${show(B)}`, symbol: ub === 'g' ? 'm' : 'n', value: out, ...(ub === 'particles' ? {} : { unit: word(ub) }) }], asks,
    things: [shareReaction(rx.e, rx.c), shareFormula(B, mb, { key: 'out', label: rx.e.right.includes(B) ? 'made' : 'needed' })],
    guide: { goal: `Find how much ${show(B)} goes with ${np(v)} ${word(ua)} of ${show(A)}.`, idea: 'A balanced equation is a **recipe counted in moles**. If one sandwich takes 2 slices of bread, 10 slices make 5 sandwiches. You just can’t weigh the bread and the ham and expect the grams to match.', plan: ['Balance it.', 'What you have → moles.', 'Moles × (want ÷ have), from the numbers in front.', 'Moles → what they asked for.'], watch: ['Never use the ratio on grams.', 'The molar mass doesn’t include the number in front.'], check: 'The mole step should match the recipe: more in front, more moles.' },
  };
}

function limiting(i: Inputs): KitOk {
  const rx = reaction(i);
  if (rx.e.left.length < 2) fail('There’s only one thing on the left, so nothing else can run out. Use the Amounts tab.', 'eq');
  const a = at(rx, i.c_a);
  const va = num(i, 'va', 'its amount', { above: 0 });
  const b = at(rx, i.c_b2);
  const vb = num(i, 'vb', 'its amount', { above: 0 });
  if (a === b) fail('Pick two different things you have.', 'va');
  const p = at(rx, i.c_prod);
  const [ua, ub] = [unitAt(i, 'va'), unitAt(i, 'vb')];
  const got = has(i, 'act') ? num(i, 'act', 'how much you really got', { min: 0 }) : null;
  const [A, B, P] = [rx.all[a], rx.all[b], rx.all[p]];
  const [ma, mb] = [va / per(ua, A), vb / per(ub, B)];
  const [ta, tb] = [ma / rx.c[a], mb / rx.c[b]];
  const tie = Math.abs(ta - tb) < 1e-3 * Math.max(ta, tb);
  const runs = Math.min(ta, tb);
  const [L, X] = ta <= tb ? [A, B] : [B, A];
  const [cx, mx, u] = ta <= tb ? [rx.c[b], mb, ub] : [rx.c[a], ma, ua];
  const made = runs * rx.c[p];
  const best = made * per('g', P);
  const left = (mx - runs * cx) * per(u, X);
  const { steps, add } = stepList();
  add('The balanced equation', q(rx.line));
  const toMol = (v: number, w: Unit, x: Species, m: number) => (w === 'mol' ? `${q(`${show(x)}:`)} ${n(m)}` : `${q(`${show(x)}:`)} {${n(v)}/${perM(w, x)}} ${eqn(m)}`);
  if (ua !== 'mol' || ub !== 'mol') add('Both to moles', `${toMol(va, ua, A, ma)},   ${toMol(vb, ub, B, mb)}`, undefined, 'mol');
  add('Divide each by its number in front', `${q(`${show(A)}:`)} {${n(ma)}/${rx.c[a]}} ${eqn(ta)},   ${q(`${show(B)}:`)} {${n(mb)}/${rx.c[b]}} ${eqn(tb)}`, 'That’s how many times the recipe can run on each one.', 'runs');
  add('The smaller one runs out first', q(tie ? 'they run out together' : `${show(L)} is limiting`), tie ? 'Nothing is left over.' : `${show(X)} is left over.`, 'who');
  add(`${show(P)} it can make`, `${n(runs)} · ${rx.c[p]} ${eqn(made)} "mol",   ${n(made)} · ${gmol(P.mass)} ${eqn(best)} "g"`, 'The theoretical yield: the most you could possibly get.', 'best');
  if (!tie) add('What’s left over', `${n(mx)} - ${n(runs)} · ${cx} ${eqn(mx - runs * cx)} "mol" ${q(show(X))}${u !== 'mol' ? ` "=" ${n(left)} ${q(word(u))}` : ''}`);
  const pct = got === null ? null : (got / best) * 100;
  if (pct !== null) add('Percent yield', `{${n(got!)}/${n(best)}} · 100% ${eqn(Number(pct.toFixed(1)))}%`, 'What you really got, out of the most you could have.', 'pct');
  const main = `${n(best)} "g" ${q(show(P))}`;
  const other = (x: Species) => show(x);
  return {
    ok: true, answer: pct !== null ? `${n(Number(pct.toFixed(1)))}% "yield"` : main, answerPlain: pct !== null ? `${np(Number(pct.toFixed(1)))}% yield` : plain(main), steps, label: `Limiting reactant: ${rx.line}`,
    caption: `${tie ? 'They run out at the same time.' : `${show(L)} runs out first.`}${pct !== null ? ` The most you could get is ${np(best)} g.` : ''}${pct !== null && pct > 100.5 ? ' Over 100% usually means the product is still wet or not pure.' : ''}`,
    details: [{ label: 'Limiting', value: q(tie ? 'neither' : show(L)) }, { label: 'Theoretical yield', value: main }, ...(tie ? [] : [{ label: `${show(X)} left over`, value: `${n(left)} ${q(word(u))}` }])],
    figure: <Bars label="How many times the reaction can run on each" items={[{ x: A, t: ta }, { x: B, t: tb }].map(({ x, t }) => ({ label: show(x), value: t, note: `${np(Number(t.toPrecision(3)))}×`, tone: x === L && !tie ? 'coral' : 'accent', lit: x === L && !tie }))} />,
    quantities: [{ key: 'best', label: 'Theoretical yield', symbol: 'm', value: best, unit: 'g' }, ...(pct !== null ? [{ key: 'pct', label: 'Percent yield', value: pct, unit: '%' }] : [])],
    things: [shareReaction(rx.e, rx.c), shareFormula(P, got === null ? made : got / P.mass, { key: 'out', label: got === null ? 'the most it can make' : 'what you got' }), ...(tie ? [] : [shareFormula(X, mx - runs * cx, { key: 'left', label: 'left over' })])],
    asks: [
      ...(ua !== 'mol' ? [askNum({ id: 'mol', teach: 'Grams can’t tell you what runs out, because recipes count **moles**.', prompt: `How many moles of ${show(A)} do you have?`, context: `{${n(va)}/${perM(ua, A)}}`, answer: ma, calc: `${va}/${per(ua, A)}`, why: 'Divide by the molar mass.', after: `${n(ma)} "mol"` })] : []),
      askNum({ id: 'runs', teach: 'Divide the moles by the number in front. That’s how many times you could make the recipe with it.', prompt: `How many times could it run on the ${show(B)}?`, context: `{${n(mb)}/${rx.c[b]}}`, answer: tb, calc: `${mb}/${rx.c[b]}`, why: 'Like asking how many sandwiches your bread makes.', after: n(tb) }),
      askPick({ id: 'who', teach: 'With 10 slices of bread but only 2 slices of ham, ham decides how many sandwiches you get.', prompt: 'Which one runs out first?', context: `${q(`${show(A)}:`)} ${n(ta)},   ${q(`${show(B)}:`)} ${n(tb)}`, options: tie ? ['Both at once', other(A), other(B)] : [show(L), show(X), 'Both at once'], why: tie ? 'They match exactly.' : 'It can run the fewest times.', after: q(tie ? 'both at once' : `${show(L)} is limiting`) }),
      askNum({ id: 'best', teach: 'The one that runs out decides everything, so use **only** that one from here.', prompt: `What’s the most ${show(P)} you can make, in grams?`, context: `${n(runs)} · ${rx.c[p]} · ${gmol(P.mass)}`, answer: best, calc: `${runs}*${rx.c[p]}*${per('g', P)}`, why: 'Runs × number in front × molar mass.', after: main }),
      ...(pct !== null ? [askNum({ id: 'pct', teach: 'Real reactions never get all of it. **Percent yield** is what you got out of what was possible.', prompt: 'What’s the percent yield?', context: `{${n(got!)}/${n(best)}} · 100`, answer: Number(pct.toFixed(1)), places: 1, slip: [[(best / got!) * 100, 'Upside down: what you got goes on top.']], why: 'Actual ÷ theoretical × 100.', after: `${n(Number(pct.toFixed(1)))}%` })] : []),
    ],
    guide: { goal: 'Find what runs out first, and how much you can make.', idea: 'You keep going until **one** ingredient is gone. It doesn’t matter how much of the other one is left. The one that runs out is the limiting reactant.', plan: ['Both to moles.', 'Divide each by its number in front.', 'The smaller result is limiting.', 'Use it to find the product.'], watch: ['The one with fewer grams isn’t always the one that runs out.', 'Even fewer moles doesn’t mean limiting. Check the number in front.'], check: `The total mass can’t grow: everything that comes out weighs what went in.` },
  };
}

const PROBLEMS: { eq: string; a: string; b: string; b2?: string }[] = [
  { eq: 'N2 + H2 -> NH3', a: 'N2', b: 'NH3', b2: 'H2' }, { eq: 'Fe + O2 -> Fe2O3', a: 'Fe', b: 'Fe2O3', b2: 'O2' }, { eq: 'C3H8 + O2 -> CO2 + H2O', a: 'C3H8', b: 'CO2', b2: 'O2' }, { eq: 'Al + Cl2 -> AlCl3', a: 'Al', b: 'AlCl3', b2: 'Cl2' }, { eq: 'Zn + HCl -> ZnCl2 + H2', a: 'Zn', b: 'H2', b2: 'HCl' }, { eq: 'H2 + O2 -> H2O', a: 'H2', b: 'H2O', b2: 'O2' }, { eq: 'Mg + O2 -> MgO', a: 'Mg', b: 'MgO', b2: 'O2' },
];
const eqBox: KitField = { kind: 'expr', key: 'eq', label: 'The reaction', placeholder: 'N2 + H2 -> NH3', wants: 'reaction', hint: 'It doesn’t have to be balanced.', reads: (v) => { try { const e = readEquation(v); let c: number[] | null = null; try { c = balance(e); } catch { /* shown when solving */ } return q(write(e, c)); } catch { return null; } } };
const kit: KitDef = {
  modes: [
    {
      id: 'amounts', label: 'Amounts', title: 'From one thing to another', solve: amounts,
      fields: (i) => [eqBox, { kind: 'choice', key: 'c_a', label: 'You know', options: choices(i, 'all'), below: true }, { kind: 'choice', key: 'c_b', label: 'You want', options: choices(i, 'all', -1), below: true }, { kind: 'choice', key: 'c_ub', label: 'Answer in', options: UNITS, below: true }, { kind: 'unit', key: 'amt', label: 'How much you know', units: UNITS.map((u) => u.id), placeholder: '28' }],
      examples: [{ eq: 'N2 + H2 -> NH3', c_a: 'N2', amt: '28', c_b: 'NH3' }, { eq: 'KClO3 -> KCl + O2', c_a: 'KClO3', amt: '24.5', c_b: 'O2', c_ub: 'L' }, { eq: 'C3H8 + O2 -> CO2 + H2O', c_a: 'C3H8', amt: '2', amtU: 'mol', c_b: 'O2', c_ub: 'mol' }],
      make: (r) => { const p = pick(r, PROBLEMS); return { eq: p.eq, c_a: p.a, c_b: p.b, amt: (2 + r() * 60).toFixed(1) }; },
    },
    {
      id: 'limiting', label: 'Limiting & yield', title: 'What runs out first?', solve: limiting,
      fields: (i) => [eqBox, { kind: 'choice', key: 'c_a', label: 'You have', options: choices(i, 'left'), below: true }, { kind: 'choice', key: 'c_b2', label: 'And', options: choices(i, 'left', 1), below: true }, { kind: 'choice', key: 'c_prod', label: 'To make', options: choices(i, 'right'), below: true }, { kind: 'unit', key: 'va', label: 'How much of the first', units: UNITS.map((u) => u.id), placeholder: '28' }, { kind: 'unit', key: 'vb', label: 'How much of the other', units: UNITS.map((u) => u.id), placeholder: '3' }, { kind: 'num', key: 'act', label: 'You really got', optional: true, suffix: 'g' }],
      examples: [{ eq: 'N2 + H2 -> NH3', c_a: 'N2', va: '28', c_b2: 'H2', vb: '3', c_prod: 'NH3' }, { eq: 'Al + Cl2 -> AlCl3', c_a: 'Al', va: '5.4', c_b2: 'Cl2', vb: '30', act: '21.5' }, { eq: 'H2 + O2 -> H2O', c_a: 'H2', va: '4', vaU: 'mol', c_b2: 'O2', vb: '2', vbU: 'mol' }],
      make: (r) => { const p = pick(r, PROBLEMS); return { eq: p.eq, c_a: p.a, c_b2: p.b2!, c_prod: p.b, va: (3 + r() * 40).toFixed(1), vb: (3 + r() * 40).toFixed(1) }; },
    },
  ],
  khan: [khan('unit', 'Chemical reactions and stoichiometry', 'https://www.khanacademy.org/science/chemistry/chemical-reactions-stoichiometry')],
};
export default kit;
