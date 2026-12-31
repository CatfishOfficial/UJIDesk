import type { Markup } from '../../math/markup';
import type { ReactNode } from 'react';
import { askPick, fail, pick, stepList, type Inputs, type KitMode, type KitOk } from '../kit';
import { Reaction, shareReaction } from './chem';
import { ion, look, netIonic, readMix, type Bit3, type Net } from './netIonic';
import { pretty, readSpecies, show, write, type Species } from './reaction';

/** Net ionic equations: what forms, what dissolves, and the ions that only watch. */

const q = (s: string): Markup => `"${s}"`;
const one = (b: Bit3, state = true): string => show({ text: b.text, charge: b.q, state: b.state } as Species, state);
const row = (xs: Bit3[], state = true) => xs.map((b) => `${b.n > 1 ? `${b.n} ` : ''}${one(b, state)}`).join(' + ');

/** Everything in the beaker, with the ions that only watch crossed out. */
function Beaker({ r }: { r: Net }) {
  const out = (b: Bit3) => r.spectators.some((s) => s.text === b.text && s.q === b.q && s.state === b.state);
  const side = (xs: Bit3[], name: string): ReactNode => (
    <div className="sci-ions-side">
      <small>{name}</small>
      {xs.map((b) => <span key={`${b.text}${b.q}${b.state}`} className={out(b) ? 'is-out' : b.q ? '' : 'is-made'}>{b.n > 1 && <b>{b.n} </b>}{one(b)}{out(b) && <span className="sr-only"> (spectator)</span>}</span>)}
    </div>
  );
  return <div className="sci-ions" role="group" aria-label="Every ion, before and after">{side(r.left, 'before')}<span className="sci-try-arrow" aria-hidden>↓</span>{side(r.right, 'after')}</div>;
}

const GUIDE: KitOk['guide'] = {
  goal: 'Write only the part of the reaction that really happens.',
  idea: 'Salt water doesn’t have little NaCl pairs in it. The ions **float around on their own**. When you mix two solutions, most of them keep floating. Only the ones that grab each other, and leave as a solid, water or a gas, have reacted.',
  plan: ['Swap partners to get the products.', 'Check each one with the solubility rules: (aq) or (s).', 'Balance it.', 'Split everything marked (aq) into ions. Leave solids, water, gases and weak acids whole.', 'Cross out what’s the same on both sides.'],
  watch: ['Only split things marked (aq).', 'Small numbers become big ones: CaCl₂ gives **2** Cl⁻, not Cl₂.', 'Ions like SO₄²⁻ stay together as a group.'],
  check: 'The atoms and the charge should both match on each side.',
};

function alone(raw: string): KitOk {
  const x = readSpecies(raw, 'mix');
  const t = look({ ...x, state: '' });
  const { steps, add } = stepList();
  const says = t.ions ? 'dissolves' : t.state === 's' ? 'doesn’t dissolve' : 'stays whole';
  add('Look up the rule', q(`${pretty(t.text)}(${t.state})`), t.why, 'rule');
  if (t.ions) add('So in water it comes apart', q(`${pretty(t.text)} → ${t.ions.map((b) => `${b.n > 1 ? `${b.n} ` : ''}${ion(b)}`).join(' + ')}`), undefined, 'split');
  return {
    ok: true, answer: q(`${pretty(t.text)} ${says}`), answerPlain: `${pretty(t.text)} ${says}`, answerSize: 'lg', steps, label: pretty(t.text), caption: `${t.why} Add what you’re mixing it with, like + NaCl.`,
    asks: [askPick({ id: 'rule', teach: 'A short list of **solubility rules** says what dissolves in water.', prompt: `Does ${pretty(t.text)} come apart into ions in water?`, options: t.ions ? ['Yes', 'No'] : ['No', 'Yes'], why: t.why, after: q(`${pretty(t.text)}(${t.state})`) })],
    guide: GUIDE,
  };
}

function solve(i: Inputs): KitOk {
  const { left, right } = readMix(i.mix ?? '');
  if (left.length === 1 && !right) return alone(left[0].text);
  if (left.length !== 2 && !right) fail('Mix two things at a time, like AgNO3 + NaCl.', 'mix');
  const r = netIonic(left, right);
  const label = `Net ionic equation: ${left.map((x) => pretty(x.text)).join(' + ')}`;
  const { steps, add } = stepList();
  if ('none' in r) {
    const why = r.none.replace(/\*\*/g, '');
    add('See if anything can happen', q('no reaction'), why, 'swap');
    return {
      ok: true, answer: q('No reaction'), answerPlain: 'No reaction', steps, label, caption: why,
      asks: [askPick({ id: 'swap', teach: 'Something only happens if the two of them can trade, and the trade makes a solid, water or a gas.', prompt: 'What happens when you mix them?', options: ['Nothing', 'A new solid forms', 'It bubbles'], why, after: q('no reaction') })],
      guide: GUIDE,
    };
  }
  const all = [...r.mol.left, ...r.mol.right];
  const made = all.slice(r.mol.left.length);
  const split = r.things.map((t, j) => ({ t, j }));
  const madeText = made.map((x) => pretty(x.text)).join(' and ');
  if (r.how !== 'typed') add(r.how === 'swap' ? 'Swap partners' : r.how === 'ammonia' ? 'The ammonia takes the H⁺' : 'The eager one takes the other’s place', q(`${left.map((x) => pretty(x.text)).join(' + ')} → ${made.map((x) => pretty(x.text)).join(' + ')}`), r.how === 'swap' ? 'Each positive ion goes with the other one’s negative ion. Match the charges to get each formula.' : r.how === 'ammonia' ? undefined : 'Higher on the activity series means quicker to become an ion.', 'swap');
  split.forEach(({ t, j }) => add(`${pretty(t.text)}: ${t.ions ? 'split it up' : 'keep it whole'}`, q(`${pretty(t.text)}(${t.state})${t.ions ? ` → ${t.ions.map((b) => `${b.n > 1 ? `${b.n} ` : ''}${ion(b)}`).join(' + ')}` : ''}`), t.why, j === r.mol.left.length ? 'state' : undefined));
  const full = write(r.mol, r.c, true);
  add('Balance it', q(full), undefined, 'balance');
  const ionic = `${row(r.left)} → ${row(r.right)}`;
  add('Write every ion on its own', q(ionic), 'The numbers multiply: the one in front times the small one inside.', 'ionic');
  const watch = r.spectators.map((b) => one(b, false));
  const details = [{ label: 'Balanced equation', value: q(full) }, { label: 'Complete ionic equation', value: q(ionic) }, { label: 'Spectator ions', value: q(watch.join(', ') || 'none') }];
  const askSwap = r.how !== 'typed' && r.how !== 'ammonia' ? [askPick({ id: 'swap', teach: r.how === 'swap' ? 'In water the ions float free. Mix two solutions and each positive ion can end up with the **other** negative one.' : 'A more eager element pushes a less eager one out of its compound.', prompt: `What could ${left.map((x) => pretty(x.text)).join(' and ')} make?`, options: [madeText, 'One new thing with everything in it', 'Nothing new, ever'], why: `They make ${madeText}.`, after: q(madeText) })] : [];
  if (!r.net) {
    add('Everything cancels', q('no reaction'), 'Every ion is still floating around at the end, so nothing really happened.', 'net');
    return {
      ok: true, answer: q('No reaction'), answerPlain: 'No reaction', steps, label, caption: 'Everything stays dissolved, so all the ions are spectators.', details, figure: <Beaker r={r} />,
      asks: [...askSwap, askPick({ id: 'net', teach: 'Now check the products. If both dissolve, no ion ever left the water.', prompt: `Do ${madeText} both stay dissolved?`, options: ['Yes, so nothing reacted', 'No, a solid forms'], why: 'Every ion is the same before and after, so there’s no net ionic equation.', after: q('no reaction') })],
      guide: GUIDE,
    };
  }
  if (watch.length) add('Cross out the ones that only watch', q(watch.join(', ')), 'Spectator ions: the same before and after.', 'watch');
  const solids = made.map((_, j) => r.things[r.mol.left.length + j]).filter((t) => t.state === 's' && /[A-Z].*[A-Z]/.test(t.text));
  if (solids.length) details.push({ label: 'Precipitate', value: q(solids.map((t) => `${pretty(t.text)}(s)`).join(', ')) });
  const out = write(r.net.e, r.net.c, true);
  add('What’s left is the net ionic equation', q(out), undefined, 'net');
  const leaves = made.map((_, j) => r.things[r.mol.left.length + j]).filter((t) => !t.ions);
  const solid = leaves.find((t) => t.state === 's');
  const stay = made.map((_, j) => r.things[r.mol.left.length + j]).find((t) => t.ions);
  const others = r.net.e.left.filter((x) => x.charge).map((x) => show(x));
  return {
    ok: true, answer: q(out), answerPlain: out, answerView: <Reaction e={r.net.e} c={r.net.c} />, steps, label, details, figure: <Beaker r={r} />,
    caption: all.some((x) => x.text === 'H2SO4') ? 'This splits sulfuric acid all the way, into 2 H⁺ and SO₄²⁻. Some classes stop at HSO₄⁻.' : solid && r.how !== 'metal' && r.how !== 'halogen' ? `${pretty(solid.text)} is the solid that forms (the precipitate).` : leaves.some((t) => t.state === 'g') ? `It bubbles: ${leaves.filter((t) => t.state === 'g').map((t) => pretty(t.text)).join(' and ')} is a gas.` : leaves.some((t) => t.text === 'H2O') ? 'It makes water, and that’s what drives it.' : undefined,
    things: [shareReaction(r.mol, r.c)],
    asks: [
      ...askSwap,
      ...(solid && stay ? [askPick({ id: 'state', teach: 'The solubility rules say which of them stays dissolved.', prompt: 'Which one is a solid that doesn’t dissolve?', options: [pretty(solid.text), pretty(stay.text), 'Both dissolve'], why: solid.why, after: q(`${pretty(solid.text)}(s)`) })] : []),
      ...(watch.length ? [askPick({ id: 'watch', teach: 'Split everything marked (aq) into ions. Some look exactly the same on both sides: they’re **spectators**.', prompt: 'Which ones are only watching?', context: q(ionic), options: [watch.join(' and '), others.join(' and ') || 'None of them', 'All of them'], why: `${watch.join(' and ')} ${watch.length > 1 ? 'are' : 'is'} the same before and after, so cross ${watch.length > 1 ? 'them' : 'it'} out.`, after: q(`cross out ${watch.join(', ')}`) })] : []),
      askPick({ id: 'net', teach: 'Whatever’s left is what really happened.', prompt: 'So what’s the net ionic equation?', options: [out, ionic, full].filter((x, j, a) => a.indexOf(x) === j), why: 'Only the pieces that changed are in it.', after: q(out) }),
    ],
    guide: GUIDE,
  };
}

const MIXES = ['AgNO3 + NaCl', 'Pb(NO3)2 + KI', 'BaCl2 + Na2SO4', 'HCl + NaOH', 'Na2CO3 + HCl', 'CuSO4 + NaOH', 'Zn + CuSO4', 'Mg + HCl', 'CaCl2 + K2CO3', 'FeCl3 + KOH', 'HNO3 + Ba(OH)2', 'KNO3 + NaCl', 'Cu + AgNO3', 'CaCO3 + HCl', 'NH4Cl + NaOH', 'K3PO4 + CaCl2', 'HC2H3O2 + NaOH', 'Cl2 + NaBr', 'Na2S + Cu(NO3)2', 'Al + CuCl2'];
export const NET: KitMode = {
  id: 'net', label: 'Net ionic', title: 'What really reacts when you mix two solutions', solve,
  fields: [{ kind: 'expr', key: 'mix', label: 'What you’re mixing', placeholder: 'AgNO3 + NaCl', hint: 'UJI works out the products. You can type them too.', reads: (v) => { try { const { left, right } = readMix(v); return q(right ? write({ left, right }, null, true) : left.map((x) => show(x)).join(' + ')); } catch { return null; } } }],
  examples: [{ mix: 'AgNO3 + NaCl' }, { mix: 'Pb(NO3)2 + KI' }, { mix: 'Na2CO3 + HCl' }, { mix: 'Zn + CuSO4' }],
  make: (r) => ({ mix: pick(r, MIXES) }),
};
