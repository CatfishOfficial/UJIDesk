import { describe, expect, it, vi } from 'vitest';
import type { Inputs } from '../components/tools/problem/types';
import type { WindowType } from '../state/types';
import { fieldsOf, isTopicKit, wantsOf } from '../kits/kit';
import { loadKit } from '../kits/load';
import { isKitType } from '../kits/meta';
import { chemOffers } from '../science/share';
import { planFill } from './fill';
import { canLink } from './ports';
import { setsFor, substance } from './sets';
import { canDraw } from './sync';
import { catchShell, everyExample, everySolver } from './testing';
import { asText, chemText, type ReactionThing, type SubstanceThing, type Thing } from './things';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));
const all = await everyExample();
const solvers = await everySolver();
const chem = (t: Thing) => t.kind === 'substance' || t.kind === 'reaction';
const givers = all.filter((s) => s.view.things?.some(chem));
const from = (type: WindowType, mode: string, i = 0) => all.filter((s) => s.type === type && s.mode === mode)[i];
const things = (type: WindowType, mode: string, i = 0) => from(type, mode, i).view.things!;
const plan = (type: WindowType, given: Thing[], fromType?: WindowType) => planFill(type, 'w1', [], given, fromType);
const run = (type: WindowType, i: Inputs) => solvers[type]!.solve({ ...solvers[type]!.empty, ...i });
const TAKES: WindowType[] = ['balance', 'moles', 'stoich', 'composition', 'gases', 'solutions', 'thermochem', 'equilibrium', 'gibbs', 'redox', 'electrochem', 'electronConfig'];

describe('substances and reactions', () => {
  it('come from every chemistry tool', () => {
    expect([...new Set(givers.map((s) => s.type))].sort()).toEqual(['balance', 'composition', 'electrochem', 'electronConfig', 'equilibrium', 'gases', 'gibbs', 'moles', 'nuclearDecay', 'redox', 'solutions', 'stoich', 'thermochem']);
    for (const s of givers) expect(canDraw(s.view), `${s.type}.${s.mode}`).toBe(false);
  });
  it('fill every tool that takes them, whatever they came from', () => {
    const wrong: string[] = [];
    const used = new Set<string>();
    for (const g of givers)
      for (const t of TAKES)
        for (const have of (t === 'stoich' ? [{ eq: 'N2 + 3H2 -> 2NH3' }, { eq: 'Zn + CuSO₄ → ZnSO₄ + Cu' }] : [{}]) as Inputs[])
          for (const s of setsFor(t, g.view.things!, have)) {
            used.add(`${t}.${s.mode}`);
            const r = run(t, { ...have, mode: s.mode, ...s.inputs });
            if (!r.ok && (!r.field || s.inputs[r.field])) wrong.push(`${g.type}.${g.mode} → ${t}.${s.mode} ${JSON.stringify(s.inputs)}: ${r.error}`);
          }
    expect(wrong).toEqual([]);
    expect([...used].sort()).toEqual(['composition.percent', 'electrochem.cell', 'electrochem.faraday', 'electronConfig.', 'gases.ideal', 'moles.map', 'solutions.colligative', 'solutions.molarity', 'stoich.amounts', 'stoich.limiting', 'thermochem.cup']);
  });
  it('are read by every box that asks for one', async () => {
    const wrong: string[] = [];
    const asked = new Set<string>();
    for (const t of TAKES) {
      if (!isKitType(t)) continue;
      const kit = await loadKit(t);
      if (isTopicKit(kit)) continue;
      for (const m of kit.modes)
        for (const f of fieldsOf(m, {})) {
          const wants = f.kind === 'expr' ? wantsOf(f) : undefined;
          if (wants !== 'formula' && wants !== 'gas' && wants !== 'ion' && wants !== 'reaction') continue;
          asked.add(`${t}.${m.id}.${f.key}`);
          const seen = new Set<string>();
          for (const g of givers)
            for (const thing of g.view.things!)
              for (const o of asText(thing, wants, (text) => { const r = run(t, { mode: m.id, [f.key]: text }); return r.ok || r.field !== f.key; })) {
                if (seen.has(o.text)) continue;
                seen.add(o.text);
                if (f.kind === 'expr' && f.reads && f.reads(o.text) === null) wrong.push(`${t}.${m.id}.${f.key}: ${o.text}`);
              }
          expect(seen.size, `${t}.${m.id}.${f.key}`).toBeGreaterThan(3);
        }
    }
    expect(wrong).toEqual([]);
    expect(asked.size).toBeGreaterThan(20);
  });
  it('sends a reaction that is balanced already', () => {
    let n = 0;
    for (const g of givers)
      for (const t of g.view.things!)
        if (t.kind === 'reaction' && !t.text.includes('1/2')) {
          n++;
          const r = run('balance', { mode: 'balance', eq: t.text });
          const again = r.ok ? (r.things![0] as ReactionThing).text : '';
          // Twice the smallest numbers balances too.
          expect(again === t.text || (r.ok && /does balance/.test(r.caption ?? '')), t.text).toBe(true);
        }
    expect(n).toBeGreaterThan(20);
  });
  it('goes from Balancing to Stoichiometry to Solutions', async () => {
    const p = (await plan('stoich', things('balance', 'balance', 0)))!;
    expect(p).toMatchObject({ says: '4 Fe + 3 O₂ → 2 Fe₂O₃', inputs: { mode: 'amounts', eq: '4Fe + 3O2 -> 2Fe2O3' } });
    const s = run('stoich', { ...p.inputs, amt: '11.169' });
    expect(s.ok && s.things).toMatchObject([{ kind: 'reaction' }, { formula: 'Fe2O3', label: 'Fe₂O₃ (made)' }]);
    const made = (s.ok ? s.things![1] : null) as SubstanceThing;
    expect(made.mol).toBeCloseTo(0.1, 3);
    expect((await plan('solutions', [made]))!.inputs).toMatchObject({ mode: 'molarity', f: 'Fe2O3', nU: 'mol' });
    // Rust isn't a gas. Ammonia is.
    expect(await plan('gases', [made])).toBeNull();
    expect((await plan('gases', things('stoich', 'amounts')))!.inputs).toMatchObject({ mode: 'ideal', f: 'NH3', nU: 'mol' });
  });
  it('offers moles to Stoichiometry only once its reaction has that in it', () => {
    const salt = [substance('NaCl', 58.44, { mol: 0.5 })];
    expect(setsFor('stoich', salt)).toEqual([]);
    expect(setsFor('stoich', salt, { eq: 'N2 + H2 -> NH3' })).toEqual([]);
    expect(setsFor('stoich', salt, { eq: '2 Na + Cl₂ → 2 NaCl(s)' }).map((s) => s.mode)).toEqual(['amounts']);
    const cl = [substance('Cl2', 70.9, { mol: 0.5 })];
    expect(setsFor('stoich', cl, { eq: '2Na + Cl2 -> 2NaCl' }).map((s) => s.inputs)).toEqual([{ c_a: 'Cl2', amt: '0.5', amtU: 'mol' }, { c_b2: 'Cl2', vb: '0.5', vbU: 'mol' }]);
  });
  it('takes the halves of a redox reaction to a battery', async () => {
    expect((await plan('electrochem', things('redox', 'who')))!.inputs).toMatchObject({ mode: 'cell', c_a: 'zn', c_b: 'cu' });
    expect((await plan('electrochem', things('redox', 'half')))!.inputs).toMatchObject({ mode: 'cell', c_a: 'fe3', c_b: 'mno4' });
  });
  it('keeps steam as steam', async () => {
    const r = run('thermochem', { mode: 'formation', eq: 'CH4 + O2 -> CO2 + H2O', c_w: 'g' });
    const p = (await plan('gibbs', r.ok ? r.things! : []))!;
    expect(p.inputs.eq).toBe('CH4 + 2O2 -> CO2 + 2H2O(g)');
    const g = run('gibbs', p.inputs);
    expect(g.ok && g.details?.find((d) => d.label === 'ΔH')?.value).toContain('-802');
  });
  it('writes formulas properly', () => {
    expect([chemText('Ca(OH)2'), chemText('SO4', -2), chemText('Na', 1), chemText('CuSO4·5H2O')]).toEqual(['Ca(OH)₂', 'SO₄²⁻', 'Na⁺', 'CuSO₄·5H₂O']);
    const rx: ReactionThing = { kind: 'reaction', key: 'rx', label: 'Balanced reaction', text: 'Cu(s) + 2Ag^+(aq) -> Cu^2+(aq) + 2Ag(s)', formulas: ['Cu', 'Ag'] };
    expect(asText(rx, 'reaction')[0].say).toBe('Cu + 2 Ag⁺ → Cu²⁺ + 2 Ag');
    for (const k of ['equation', 'function', 'curve', 'list', 'point', 'vector'] as const) for (const t of [rx, substance('H2O', 18)]) expect(asText(t, k)).toEqual([]);
  });
});

describe('the periodic table, Atom model and Bonding', () => {
  it('link to solvers and each other, but not to a graph', () => {
    for (const t of ['periodicTable', 'atomModel', 'bonding'] as const) {
      expect(canLink(t, 'moles')).toBe(true);
      expect(canLink('bonding', t)).toBe(true);
      expect(canLink(t, 'calculator')).toBe(true);
      expect(canLink(t, 'graph')).toBe(false);
      expect(canLink(t, 'sticky')).toBe(false);
    }
  });
  it('show an element or a formula from another tool', () => {
    const iron = things('electronConfig', '', 2);
    expect(chemOffers('atomModel', iron)).toMatchObject([{ say: 'Fe³⁺', data: { z: 26, charge: 3 } }]);
    expect(chemOffers('periodicTable', iron)).toMatchObject([{ data: { q: '', selected: [26] } }]);
    expect(chemOffers('bonding', iron)).toEqual([]);
    const rx = things('balance', 'balance', 1);
    expect(chemOffers('bonding', rx).map((o) => o.say)).toEqual(['C₃H₈', 'O₂', 'CO₂', 'H₂O']);
    expect(chemOffers('periodicTable', [substance('H2O', 18)])[0].data).toMatchObject({ q: 'H2O', selected: [1, 8] });
    expect(chemOffers('atomModel', rx)).toEqual([]);
  });
  it('fill the tools they go with', async () => {
    expect((await plan('moles', [substance('Fe', 55.845)], 'periodicTable'))!.inputs).toMatchObject({ mode: 'mass', f: 'Fe' });
    expect((await plan('electronConfig', [substance('Na', 22.99, { charge: 1 })], 'atomModel'))!.inputs).toMatchObject({ el: 'Na', charge: '1+' });
    expect(run('electronConfig', { el: 'Cl', charge: '1-' }).ok).toBe(true);
    expect(await plan('atomModel', [substance('Na', 22.99, { charge: 1 })])).toMatchObject({ says: 'Na⁺', data: { z: 11, charge: 1 } });
  });
});
