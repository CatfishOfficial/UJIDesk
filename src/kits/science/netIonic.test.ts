import { describe, expect, it } from 'vitest';
import kit from './balance';
import { runKit } from '../kit';

const net = (mix: string) => { const r = runKit(kit, { mode: 'net', mix }); return r.ok ? r.answerPlain : `! ${r.error}`; };
const detail = (mix: string, label: string) => { const r = runKit(kit, { mode: 'net', mix }); return r.ok ? r.details?.find((d) => d.label === label)?.value : r.error; };

describe('net ionic equations', () => {
  it.each([
    ['AgNO3 + NaCl', 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s)'],
    ['AgNO3(aq) + NaCl(aq) -> AgCl(s) + NaNO3(aq)', 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s)'],
    ['silver nitrate + sodium chloride', 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s)'],
    ['Pb(NO3)2 + KI', 'Pb²⁺(aq) + 2 I⁻(aq) → PbI₂(s)'],
    ['BaCl2 + Na2SO4', 'Ba²⁺(aq) + SO₄²⁻(aq) → BaSO₄(s)'],
    ['HCl + NaOH', 'H⁺(aq) + OH⁻(aq) → H₂O(l)'],
    ['HNO3 + Ba(OH)2', 'H⁺(aq) + OH⁻(aq) → H₂O(l)'],
    ['H2SO4 + Ba(OH)2', '2 H⁺(aq) + SO₄²⁻(aq) + Ba²⁺(aq) + 2 OH⁻(aq) → BaSO₄(s) + 2 H₂O(l)'],
    ['Na2CO3 + HCl', 'CO₃²⁻(aq) + 2 H⁺(aq) → H₂O(l) + CO₂(g)'],
    ['NaHCO3 + HCl', 'HCO₃⁻(aq) + H⁺(aq) → H₂O(l) + CO₂(g)'],
    ['CaCO3 + HCl', 'CaCO₃(s) + 2 H⁺(aq) → Ca²⁺(aq) + H₂O(l) + CO₂(g)'],
    ['Mg(OH)2 + HCl', 'Mg(OH)₂(s) + 2 H⁺(aq) → Mg²⁺(aq) + 2 H₂O(l)'],
    ['CuO + H2SO4', 'CuO(s) + 2 H⁺(aq) → Cu²⁺(aq) + H₂O(l)'],
    ['HC2H3O2 + NaOH', 'HC₂H₃O₂(aq) + OH⁻(aq) → C₂H₃O₂⁻(aq) + H₂O(l)'],
    ['HCl + NaC2H3O2', 'H⁺(aq) + C₂H₃O₂⁻(aq) → HC₂H₃O₂(aq)'],
    ['H3PO4 + KOH', 'H₃PO₄(aq) + 3 OH⁻(aq) → PO₄³⁻(aq) + 3 H₂O(l)'],
    ['NH4Cl + NaOH', 'NH₄⁺(aq) + OH⁻(aq) → NH₃(g) + H₂O(l)'],
    ['NH3 + HCl', 'NH₃(aq) + H⁺(aq) → NH₄⁺(aq)'],
    ['Na2S + HCl', 'S²⁻(aq) + 2 H⁺(aq) → H₂S(g)'],
    ['FeCl3 + KOH', 'Fe³⁺(aq) + 3 OH⁻(aq) → Fe(OH)₃(s)'],
    ['K3PO4 + CaCl2', '2 PO₄³⁻(aq) + 3 Ca²⁺(aq) → Ca₃(PO₄)₂(s)'],
    ['Al2(SO4)3 + BaCl2', 'SO₄²⁻(aq) + Ba²⁺(aq) → BaSO₄(s)'],
    ['CuSO4 + Ba(OH)2', 'Cu²⁺(aq) + SO₄²⁻(aq) + Ba²⁺(aq) + 2 OH⁻(aq) → Cu(OH)₂(s) + BaSO₄(s)'],
    ['Zn + CuSO4', 'Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s)'],
    ['Cu + AgNO3', 'Cu(s) + 2 Ag⁺(aq) → Cu²⁺(aq) + 2 Ag(s)'],
    ['Mg + HCl', 'Mg(s) + 2 H⁺(aq) → Mg²⁺(aq) + H₂(g)'],
    ['Al + CuCl2', '2 Al(s) + 3 Cu²⁺(aq) → 2 Al³⁺(aq) + 3 Cu(s)'],
    ['Zn + HC2H3O2', 'Zn(s) + 2 HC₂H₃O₂(aq) → Zn²⁺(aq) + 2 C₂H₃O₂⁻(aq) + H₂(g)'],
    ['Cl2 + NaBr', 'Cl₂(g) + 2 Br⁻(aq) → 2 Cl⁻(aq) + Br₂(l)'],
    ['KNO3 + NaCl', 'No reaction'], ['NaCl + KCl', 'No reaction'], ['Cu + HCl', 'No reaction'], ['Ag + CuSO4', 'No reaction'], ['Br2 + NaCl', 'No reaction'], ['AgCl + NaNO3', 'No reaction'], ['CuS + HCl', 'No reaction'],
    ['AgCl', 'AgCl doesn’t dissolve'], ['NaCl', 'NaCl dissolves'], ['Ca(NO3)2', 'Ca(NO₃)₂ dissolves'], ['PbSO4', 'PbSO₄ doesn’t dissolve'],
  ])('%s', (mix, out) => expect(net(mix)).toBe(out));

  it.each([['Na + CuSO4', /water itself/], ['Cu + HNO3', /messier/], ['AlCl3 + Na2CO3', /falls apart/], ['C6H12O6 + NaCl', /isn’t sure|can’t tell/], ['Ag+ + Cl-', /already shows its ions/], ['AgNO3 + NaCl + KI', /two things/], ['', /./]])('%s says why not', (mix, why) => expect(net(mix)).toMatch(why));

  it('shows the whole way there', () => {
    expect(detail('Pb(NO3)2 + KI', 'Balanced equation')).toBe('"Pb(NO₃)₂(aq) + 2 KI(aq) → PbI₂(s) + 2 KNO₃(aq)"');
    expect(detail('Pb(NO3)2 + KI', 'Complete ionic equation')).toBe('"Pb²⁺(aq) + 2 NO₃⁻(aq) + 2 K⁺(aq) + 2 I⁻(aq) → PbI₂(s) + 2 K⁺(aq) + 2 NO₃⁻(aq)"');
    expect(detail('Pb(NO3)2 + KI', 'Spectator ions')).toBe('"NO₃⁻, K⁺"');
  });
});
