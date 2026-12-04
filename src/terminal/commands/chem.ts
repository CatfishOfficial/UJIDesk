import type { Command, CommandContext } from '../types';
import { analyze, type Analysis } from '../../science/chem/analyze';
import { composition, molarMass, parseFormula, subscript } from '../../science/chem/formula';

/**
 * Chemistry from the terminal: bond (how a compound's atoms bond, then the
 * Bonding window with it) and molar (molar mass and composition). Answers,
 * like the electron configurations, so both pause during a practice set.
 */

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Opens the Bonding window on it, reusing one that's open. */
function openBonding(ctx: CommandContext, input: string) {
  const open = ctx.env.windows().find((w) => w.type === 'bonding');
  if (open) {
    ctx.env.updateData(open.id, { input });
    ctx.env.focus(open.id);
  } else ctx.env.openWindow('bonding', { data: { input } });
}

function summary(ctx: CommandContext, a: Exclude<Analysis, { kind: 'elements' | 'error' }>) {
  const kind = a.kind === 'facts' ? a.bond : a.kind;
  ctx.printSpans([{ text: a.pretty, style: 'gold' }, { text: `  ${a.name ? cap(a.name) : 'a compound'}`, style: 'bold' }, { text: `  · ${kind}`, style: 'dim' }]);
  const rows: string[][] = [];
  if (a.kind === 'ionic') {
    for (const s of a.ionic.steps) ctx.print(`  ${s}`);
  }
  if (a.kind === 'covalent') {
    const one = a.geometry.shapes.length === 1 ? a.geometry.shapes[0] : null;
    rows.push(['shape', `${a.geometry.summary}${one?.angle ? ` (${one.angle.split(' (')[0]})` : ''}`]);
    rows.push(['polarity', `${a.polarity.polar ? 'polar' : 'nonpolar'}: ${a.polarity.reason}`]);
    rows.push(['electrons', `${a.lewis.electrons} valence electrons, ${a.lewis.bonds.length} bonds`]);
  }
  if (a.kind === 'facts') ctx.print(`  ${a.why}`, 'dim');
  rows.push(['molar mass', `${a.mass.toFixed(2)} g/mol`]);
  ctx.table(rows, { styles: ['dim'] });
  if (a.kind === 'covalent') for (const n of a.lewis.notes) ctx.print(`  ${n}`, 'dim');
}

export const chemCommands: Command[] = [
  {
    name: 'bond',
    group: 'tools',
    usage: 'bond <formula | elements>',
    summary: 'How a compound’s atoms bond: bond H2O, bond NaCl, bond C, H',
    practice: 'block',
    raw: true,
    details: ['bond H2O        covalent: shape, polarity, the Lewis structure in the Bonding window', 'bond MgCl2      ionic: how the electrons move, and the formula from the charges', 'bond Na, Cl     elements: what they make (and other compounds of them)'],
    run(ctx) {
      const input = ctx.rest.trim();
      if (!input) {
        ctx.print('Usage: bond H2O   (or a formula like NaCl, or elements like Na, Cl)', 'err');
        return 1;
      }
      const a = analyze(input);
      if (a.kind === 'error') {
        ctx.print(a.message, 'err');
        return 1;
      }
      if (a.kind === 'elements') {
        if (a.suggestions.length) ctx.print(`Compounds of ${a.elements.map((e) => e.symbol).join(', ')}: ${a.suggestions.slice(0, 6).map((s) => subscript(s.formula)).join(', ')}`, 'dim');
        if (!a.guess) {
          ctx.print(a.suggestions.length ? 'Pick one: bond <formula>.' : `${a.elements.map((e) => e.name).join(' and ')} don’t make a simple compound here.`, a.suggestions.length ? 'dim' : 'err');
          return a.suggestions.length ? 0 : 1;
        }
        const g = analyze(a.guess);
        if (g.kind === 'error' || g.kind === 'elements') return 1;
        summary(ctx, g);
      } else summary(ctx, a);
      openBonding(ctx, input);
    },
  },
  {
    name: 'molar',
    aliases: ['molarmass'],
    group: 'tools',
    usage: 'molar <formula>',
    summary: 'Molar mass and composition: molar H2O, molar Ca(OH)2',
    practice: 'block',
    raw: true,
    run(ctx) {
      const input = ctx.rest.trim();
      const p = parseFormula(input);
      if (!input || !p.ok) {
        ctx.print(input ? (p.ok ? '' : p.error) : 'Usage: molar H2O', 'err');
        return 1;
      }
      const f = p.formula;
      ctx.printSpans([{ text: subscript(f.text), style: 'gold' }, { text: `  ${molarMass(f).toFixed(2)} g/mol`, style: 'ok' }]);
      ctx.table(
        composition(f).map((c) => [c.el.symbol, `${c.n} × ${c.el.mass}`, `${c.grams.toFixed(2)} g`, `${c.percent.toFixed(1)}%`]),
        { styles: [undefined, 'dim', undefined, 'hl'] },
      );
    },
  },
];
