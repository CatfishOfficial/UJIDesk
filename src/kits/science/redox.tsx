import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, khan, n, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Row, Stack } from '../figures';
import { readsFormula, shareFormula, shareReaction } from './chem';
import { halvesOf } from './halves';
import { changes, electronsMoved, halves, oxidation, oxText, type Change, type Ox } from './oxidation';
import { balance, pretty, readEquation, readSpecies, show, write, type Species } from './reaction';
import { Scene, T } from './sci';

/** Redox: oxidation numbers, who loses and who gains, and balancing by half-reactions. */

const q = (s: string): Markup => `"${s}"`;
const word = (c: Change) => (c.to > c.from ? 'loses' : 'gains');
const e1 = (v: number) => `${n(Number(v.toFixed(3)))} electron${Math.abs(v - 1) < 1e-9 ? '' : 's'}`;

/** Each element of a formula with its oxidation number on top. */
function Tiles({ x, ox, hot }: { x: Species; ox: Ox[]; hot?: string }) {
  return (
    <div className="ox-tiles" role="img" aria-label={`${show(x)}: ${ox.map((o) => `${o.el.symbol} ${oxText(o.ox)}`).join(', ')}`}>
      {ox.map((o, j) => <span key={j} data-sign={Math.abs(o.ox) < 1e-9 ? '0' : o.ox > 0 ? '+' : '-'} className={hot === o.el.symbol ? 'is-hot' : ''}><i>{oxText(o.ox)}</i><b>{o.el.symbol}{o.n > 1 && <sub>{o.n}</sub>}</b></span>)}
    </div>
  );
}
const ruleOrder = (o: Ox) => (/total|peroxide|shared/.test(o.why) ? 1 : 0);
function numbers(i: Inputs): KitOk {
  const x = readSpecies(text(i, 'f', 'Type a formula, like KMnO4 or SO4^2-.'), 'f');
  if (x.text === 'e') fail('That’s an electron. Type a formula, like KMnO4.', 'f');
  const ox = oxidation(x);
  const last = [...ox].sort((a, b) => ruleOrder(b) - ruleOrder(a))[0];
  const { steps, add } = stepList();
  const label = (o: Ox) => `${o.el.symbol}${o.ion && ox.filter((y) => y.el === o.el).length > 1 ? ` in ${pretty(o.ion)}` : ''}`;
  const known = ox.filter((o) => o !== last);
  known.forEach((o) => add(`${label(o)}`, q(oxText(o.ox)), `${o.why}${o.ion ? ` (It’s in the ${pretty(o.ion)} ion.)` : ''}`, 'rule'));
  const m = (o: Ox) => (o === last ? `${o.n > 1 ? o.n : ''}x` : `${o.n > 1 ? `${o.n}` : ''}"(${oxText(o.ox)})"`);
  const total = x.charge;
  if (ox.length > 1 && !ox.some((o) => o.ion)) { add('They add up to the charge', `${ox.map(m).join(' + ')} = ${n(total)}`, total ? 'This one is an ion, so they add up to its charge.' : 'It has no charge, so everything cancels to 0.', 'x'); add(`Solve for ${label(last)}`, `x = ${q(oxText(last.ox))}`, last.ox % 1 ? 'It isn’t a whole number: the atoms aren’t all the same, and this is their average.' : undefined, 'x'); }
  else add(label(last), q(oxText(last.ox)), last.why, 'x');
  const answer = ox.map((o) => q(`${label(o)}: ${oxText(o.ox)}`)).join(',  ');
  return {
    ok: true, answer, answerPlain: ox.map((o) => `${label(o)}: ${oxText(o.ox)}`).join(', '), answerSize: 'lg', steps, label: `Oxidation numbers in ${show(x)}`, caption: 'What each atom’s charge would be, if every bond were completely one-sided.',
    figure: <Tiles x={x} ox={ox} />, quantities: ox.filter((o, j) => ox.findIndex((y) => y.el === o.el) === j).map((o) => ({ key: o.el.symbol, label: `Oxidation number of ${o.el.name.toLowerCase()}`, value: o.ox })), things: [shareFormula(x)],
    asks: [
      ...(known[0] ? [askPick({ id: 'rule', teach: 'A few elements almost never change: **F** is −1, group 1 is +1, group 2 is +2, **H** is +1 and **O** is −2. Fill those in first.', prompt: `What’s ${label(known[known.length - 1])} in ${show(x)}?`, options: [...new Set([oxText(known[known.length - 1].ox), oxText(-known[known.length - 1].ox || 1), '0', '+3'])].slice(0, 3), why: known[known.length - 1].why, after: known.map((o) => q(`${label(o)}: ${oxText(o.ox)}`)).join(',  ') })] : []),
      askNum({ id: 'x', teach: ox.length > 1 ? `Everything adds up to **the charge**, which is ${total ? oxText(total) : '0'} here. That leaves just one to find.` : 'With one element there’s nothing to share with.', prompt: `What’s ${label(last)}?`, ...(ox.length > 1 && !ox.some((o) => o.ion) ? { context: `${ox.map(m).join(' + ')} = ${n(total)}` } : {}), answer: last.ox, slip: last.n > 1 ? [[last.ox * last.n, `That’s all ${last.n} of them together. Share it out.`]] : [], why: last.why, after: answer }),
    ],
    guide: { goal: 'Give every atom its oxidation number.', idea: 'It’s bookkeeping for electrons. Pretend the greedier atom in each bond **keeps** the electrons, then see who’s up and who’s down.', plan: ['An element by itself: 0. A simple ion: its charge.', 'Fill in F, group 1, group 2, H, then O.', 'The rest must add up to the charge.'], watch: ['Multiply by how many atoms there are.', 'In peroxides like H₂O₂, oxygen is −1.'], check: 'Add them all up: you should get the charge.' },
  };
}

/** Electrons going from the one that loses them to the one that gains them. */
function Handover({ from, to, count, a, b }: { from: string; to: string; count: number; a: string; b: string }) {
  return (
    <Scene label={`${from} gives ${count} electrons to ${to}`} w={320} h={120}>
      {[[62, from, a, 'coral', 'is oxidized'], [258, to, b, 'accent', 'is reduced']].map(([x, name, ch, tone, w]) => (
        <g key={tone}>
          <circle cx={x as number} cy={48} r={33} className="sci-fill" data-tone={tone as string} />
          <T x={x as number} y={46}>{name}</T>
          <T x={x as number} y={62} small>{ch}</T>
          <T x={x as number} y={104} small>{w}</T>
        </g>
      ))}
      <path className="sci-flow" d="M98,48 H218" />
      <T x={158} y={34}>{`${n(Number(count.toFixed(2)))} e⁻`}</T>
    </Scene>
  );
}
function who(i: Inputs): KitOk {
  const e = readEquation(i.rx ?? '', 'rx');
  const c = balance(e, 'rx');
  const ch = changes(e);
  const line = write(e, c, false);
  if (!ch.length) {
    const { steps, add } = stepList();
    for (const el of new Set([...e.left, ...e.right].flatMap((x) => x.parts.map((p) => p.el)))) { const v = oxidation([...e.left].find((x) => x.parts.some((p) => p.el === el))!).find((o) => o.el === el)!; add(el.symbol, q(`${oxText(v.ox)} on both sides`), undefined, 'red'); }
    return {
      ok: true, answer: '"Not a redox reaction"', answerPlain: 'Not a redox reaction', answerSize: 'lg', steps, label: line, caption: 'Every atom keeps its oxidation number, so no electrons change hands.', details: [{ label: 'Balanced', value: q(line) }], quantities: [], things: [shareReaction(e, c)],
      asks: [askPick({ id: 'red', teach: 'Work out every oxidation number on the left, then on the right. If even one changes, it’s redox.', prompt: `In ${line}, does anything change?`, options: ['No, so it isn’t redox', 'Yes, so it’s redox'], why: 'They’re the same on both sides.', after: '"Not a redox reaction"' })],
      guide: guideWho,
    };
  }
  const up = ch.filter((k) => k.to > k.from); const down = ch.filter((k) => k.to < k.from);
  if (!up.length || !down.length) fail('Something here gains electrons without anything losing them. Check the charges.', 'rx');
  const E = electronsMoved(e, ch, c);
  const { steps, add } = stepList();
  add('Balance it first', q(line));
  const say = (xs: Species[]) => xs.map((x) => q(`${show(x)}: ${oxidation(x).map((o) => `${o.el.symbol} ${oxText(o.ox)}`).join(', ')}`)).join(';  ');
  add('Oxidation numbers on the left', say(e.left), undefined, 'red');
  add('And on the right', say(e.right), undefined, 'red');
  const list = (xs: Change[]) => xs.map((k) => q(`${k.el.symbol}: ${oxText(k.from)} → ${oxText(k.to)}`)).join(',  ');
  add('Goes up: loses electrons, so it’s oxidized', list(up), undefined, 'ox');
  add('Goes down: gains electrons, so it’s reduced', list(down), undefined, 'ox');
  const uniq = (xs: Change[]) => [...new Set(xs.map((k) => show(k.left)))].join(' and ');
  const [ra, oa] = [uniq(up), uniq(down)];
  if (ra === oa) add('Name the agents', q(`${ra} is both`), 'Some of it is oxidized and some is reduced. That’s called disproportionation.');
  else add('Name the agents', q(`${ra} is the reducing agent, ${oa} is the oxidizing agent`), 'Each one is named for what it does to the other one.', 'agent');
  const el = (xs: Change[]) => [...new Set(xs.map((k) => k.el.symbol))].join(' and ');
  const answer = `${q(`${el(up)} is oxidized,`)}  ${q(`${el(down)} is reduced`)}`;
  const u = up[0]; const d = down[0];
  return {
    ok: true, answer, answerPlain: `${el(up)} is oxidized, ${el(down)} is reduced`, answerSize: 'lg', steps, label: line, caption: `${e1(E)} change hands.`.replace(/^1 electron change/, '1 electron changes'),
    details: [{ label: 'Reducing agent', value: q(ra) }, { label: 'Oxidizing agent', value: q(oa) }, { label: 'Balanced', value: q(line) }],
    figure: <Handover from={u.el.symbol} to={d.el.symbol} count={E} a={`${oxText(u.from)} → ${oxText(u.to)}`} b={`${oxText(d.from)} → ${oxText(d.to)}`} />,
    quantities: [{ key: 'n', label: 'Electrons moved', symbol: 'n', value: E }], things: [shareReaction(e, c, up.length === 1 && down.length === 1 ? halvesOf(up[0], down[0]) : undefined)],
    asks: [
      askPick({ id: 'red', teach: 'Find the oxidation numbers on both sides and look for the ones that **change**.', prompt: `What does ${u.el.symbol} do here?`, options: [`${oxText(u.from)} → ${oxText(u.to)}`, `${oxText(u.to)} → ${oxText(u.from)}`, 'It stays the same'], why: `It’s ${oxText(u.from)} in ${show(u.left)} and ${oxText(u.to)} in ${show(u.right)}.`, after: list(up) }),
      askPick({ id: 'ox', teach: 'Electrons are negative. **Losing** them makes the number go **up**. OIL RIG: Oxidation Is Loss, Reduction Is Gain.', prompt: `So ${u.el.symbol} ${word(u)} electrons. It’s…`, options: ['oxidized', 'reduced'], why: 'Oxidation is loss.', after: answer }),
      ...(ra === oa ? [] : [askPick({ id: 'agent', teach: 'The names feel backwards. The **reducing agent** is the one that makes the other thing get reduced, by giving it electrons.', prompt: 'Which one is the reducing agent?', options: [...new Set([ra, oa])], why: 'It’s the one that gets oxidized itself.', after: `${q(`reducing agent: ${ra}`)}` })]),
    ],
    guide: guideWho,
  };
}
const guideWho: KitOk['guide'] = { goal: 'See who gives electrons to whom.', idea: 'In a redox reaction one thing **loses** electrons and another **gains** them. Oxidation numbers show it: up means lost, down means gained.', plan: ['Oxidation numbers on both sides.', 'Up = oxidized. Down = reduced.', 'The one that’s oxidized is the reducing agent.'], watch: ['OIL RIG: Oxidation Is Loss, Reduction Is Gain.', 'The agent is the whole substance, not just the atom.'], check: 'Electrons lost should equal electrons gained.' };

type Choice = Extract<KitField, { kind: 'choice' }>;
const IN: Choice = { kind: 'choice', key: 'c_in', label: 'In', options: [{ id: 'acid', label: 'acid' }, { id: 'base', label: 'base' }] };
function byHalves(i: Inputs): KitOk {
  const basic = choiceOf(IN, i) === 'base';
  const e = readEquation(i.eq ?? '', 'eq');
  const r = halves(e, basic);
  const [ox, red] = r.halves;
  const whole = readEquation(r.final);
  const { steps, add } = stepList();
  add('Who changes?', q([ox, red].map((h) => `${h.change.el.symbol}: ${oxText(h.change.from)} → ${oxText(h.change.to)}`).join(',  ')), undefined, 'split');
  add('Split it in two', `${q(ox.stages.atoms)};  ${q(red.stages.atoms)}`, 'The first is oxidized, the second is reduced. The changing atom is balanced already.', 'split');
  const same = (k: 'atoms' | 'water' | 'acid', m: 'atoms' | 'water' | 'acid') => [ox, red].every((h) => h.stages[k] === h.stages[m]);
  if (!same('atoms', 'water')) add('Fix the oxygen with H₂O', `${q(ox.stages.water)};  ${q(red.stages.water)}`, 'Add a water for each oxygen that’s missing.', 'w');
  if (!same('water', 'acid')) add('Fix the hydrogen with H⁺', `${q(ox.stages.acid)};  ${q(red.stages.acid)}`, undefined, 'h');
  add('Fix the charge with electrons', `${q(ox.stages.electrons)};  ${q(red.stages.electrons)}`, 'Electrons go on the more positive side.', 'e');
  if (ox.times > 1 || red.times > 1) add('Make the electrons match', [ox, red].map((h, j) => q(`${j ? 'second' : 'first'} × ${h.times}`)).join(',  '), `Then both have ${r.e} electrons.`, 'x');
  add('Add them and cancel', q(r.acid), 'The electrons are gone, and so is anything that was on both sides.', basic ? undefined : 'x');
  if (r.base?.add) { add(`It’s in base: add ${r.base.add} OH⁻ to both sides`, q(r.base.line), 'H⁺ and OH⁻ together make water.', 'b'); if (r.base.line !== r.final) add('Cancel the extra water', q(r.final), undefined, 'b'); }
  const mainE = (h: typeof ox) => h.e;
  const ask: KitOk['asks'] = [
    askPick({ id: 'split', teach: 'Find what changes its oxidation number, and make **two smaller reactions**: one for each.', prompt: 'Which one is the oxidation half?', options: [ox.stages.atoms, red.stages.atoms], why: `${ox.change.el.symbol} goes up, from ${oxText(ox.change.from)} to ${oxText(ox.change.to)}.`, after: `${q(ox.stages.atoms)};  ${q(red.stages.atoms)}` }),
    askNum({ id: 'e', teach: 'Balance the oxygen with **H₂O**, the hydrogen with **H⁺**, then the charge with **electrons**.', prompt: 'How many electrons does this half need?', context: q((red.stages.water !== red.stages.atoms ? red : ox).stages.acid), answer: mainE(red.stages.water !== red.stages.atoms ? red : ox), why: 'Add up the charge on each side. The difference is how many electrons to add.', after: `${q(ox.stages.electrons)};  ${q(red.stages.electrons)}` }),
    askNum({ id: 'x', teach: 'Every electron lost has to be gained by something. Multiply so both halves have the **same number**.', prompt: `One half has ${ox.e} and the other has ${red.e}. How many should both have?`, answer: r.e, why: 'The smallest number both go into.', after: q(r.acid) }),
    ...(r.base?.add ? [askNum({ id: 'b', teach: 'There’s no H⁺ floating around in a base. Cancel it with **OH⁻**, added to both sides.', prompt: 'How many OH⁻ do you add to each side?', answer: r.base.add, why: 'One for each H⁺.', after: q(r.final) })] : []),
  ];
  return {
    ok: true, answer: q(r.final), answerPlain: r.final, answerView: <Wrapping text={r.final} />, answerSize: 'lg', steps, label: `${write(e, null)} in ${basic ? 'base' : 'acid'}`, caption: r.watching.length ? `${[...new Set(r.watching.map((x) => show(x)))].join(' and ')} only ${r.watching.length > 1 ? 'watch' : 'watches'}, so UJI left ${r.watching.length > 1 ? 'them' : 'it'} out.` : `${r.e} electron${r.e > 1 ? 's' : ''} go from ${ox.change.el.symbol} to ${red.change.el.symbol}.`.replace('1 electron go', '1 electron goes'),
    details: [{ label: 'Oxidation', value: q(ox.stages.electrons) }, { label: 'Reduction', value: q(red.stages.electrons) }],
    figure: <Stack><Handover from={ox.change.el.symbol} to={red.change.el.symbol} count={r.e} a={`${oxText(ox.change.from)} → ${oxText(ox.change.to)}`} b={`${oxText(red.change.from)} → ${oxText(red.change.to)}`} /><Row>{[ox, red].map((h, j) => <Tiles key={j} x={h.change.left} ox={oxidation(h.change.left)} hot={h.change.el.symbol} />)}</Row></Stack>,
    quantities: [{ key: 'n', label: 'Electrons moved', symbol: 'n', value: r.e }], things: [shareReaction(whole, [...whole.left, ...whole.right].map((x) => x.coef ?? 1), halvesOf(ox.change, red.change))], asks: ask,
    guide: { goal: 'Balance the atoms and the charge.', idea: 'Do it in two halves: one that **loses** electrons and one that **gains** them. Water and H⁺ are free to use, because it all happens in water.', plan: ['Split into two halves.', 'Balance the main atom, then O with H₂O, then H with H⁺.', 'Balance the charge with electrons.', 'Match the electrons and add.', ...(basic ? ['Add OH⁻ to both sides to get rid of H⁺.'] : [])], watch: ['Balance the main atom **before** the oxygen.', 'Electrons must cancel completely.'], check: 'Count the atoms and the total charge on both sides.' },
  };
}

/** A long reaction that breaks between its pieces. */
const Wrapping = ({ text: t }: { text: string }) => <span className="sci-rx">{t.split(/ (?=[+→] )/).map((x, j) => <span key={j}>{x} </span>)}</span>;

const readsSpecies = (v: string): Markup | null => { try { return q(show(readSpecies(v))); } catch { return readsFormula(v); } };
const readsRx = (v: string): Markup | null => { try { return q(write(readEquation(v), null)); } catch { return null; } };
const RX = ['Zn + CuSO4 -> ZnSO4 + Cu', 'Fe2O3 + CO -> Fe + CO2', 'Mg + HCl -> MgCl2 + H2', 'CH4 + O2 -> CO2 + H2O', 'Cu + AgNO3 -> Cu(NO3)2 + Ag', 'MnO2 + HCl -> MnCl2 + Cl2 + H2O', 'Al + Fe2O3 -> Al2O3 + Fe', 'Cl2 + KBr -> KCl + Br2', 'H2O2 -> H2O + O2', 'Na + Cl2 -> NaCl'];
const HALF = ['MnO4- + Fe2+ -> Mn2+ + Fe3+', 'Cr2O7^2- + Fe2+ -> Cr3+ + Fe3+', 'Cu + NO3- -> Cu2+ + NO', 'MnO4- + C2O4^2- -> Mn2+ + CO2', 'Cr2O7^2- + I- -> Cr3+ + I2', 'Cu + NO3- -> Cu2+ + NO2', 'MnO4- + Cl- -> Mn2+ + Cl2', 'H2O2 + Fe2+ -> Fe3+ + H2O'];
const BASE = ['MnO4- + I- -> MnO2 + I2', 'MnO4- + CN- -> MnO2 + CNO-', 'Cl2 -> Cl- + ClO3-', 'CrO4^2- + SO3^2- -> Cr(OH)3 + SO4^2-', 'Al + NO3- -> Al(OH)4- + NH3'];
const other = (r: () => number, xs: string[], now?: string) => pick(r, xs.filter((x) => x !== now));
const kit: KitDef = {
  modes: [
    { id: 'ox', label: 'Oxidation numbers', title: 'The number for each atom', solve: numbers, fields: [{ kind: 'expr', key: 'f', label: 'Formula or ion', placeholder: 'KMnO4 or SO4^2-', reads: readsSpecies, wants: 'ion' }], examples: [{ f: 'KMnO4' }, { f: 'Cr2O7^2-' }, { f: 'NH4NO3' }, { f: 'H2O2' }], make: (r, c) => ({ f: other(r, ['K2Cr2O7', 'H2SO4', 'SO3^2-', 'HNO3', 'Fe2O3', 'NO2-', 'ClO4-', 'Na2S2O3', 'PO4^3-', 'CO2', 'MnO2', 'CaH2', 'Cu(NO3)2', 'KClO3', 'NaHCO3', 'NH4+'], c.f) }) },
    { id: 'who', label: 'Who’s oxidized?', title: 'Find the agents and the electrons', solve: who, fields: [{ kind: 'expr', key: 'rx', label: 'Reaction', placeholder: 'Zn + CuSO4 -> ZnSO4 + Cu', reads: readsRx, wants: 'reaction' }], examples: [{ rx: RX[0] }, { rx: RX[1] }, { rx: RX[5] }, { rx: 'NaOH + HCl -> NaCl + H2O' }], make: (r, c) => ({ rx: other(r, RX, c.rx) }) },
    { id: 'half', label: 'Half-reactions', title: 'Balance it in acid or base', solve: byHalves, fields: [IN, { kind: 'expr', key: 'eq', label: 'Reaction, with ions', placeholder: 'MnO4- + Fe2+ -> Mn2+ + Fe3+', reads: readsRx, wants: 'reaction' }], examples: [{ eq: HALF[0] }, { c_in: 'base', eq: BASE[0] }, { eq: HALF[2] }, { eq: HALF[3] }], make: (r, c) => ({ eq: other(r, choiceOf(IN, c) === 'base' ? BASE : HALF, c.eq) }) },
  ],
  khan: [khan('unit', 'Chemistry: Redox and electrochemistry', 'https://www.khanacademy.org/science/chemistry/oxidation-reduction')],
};
export default kit;
