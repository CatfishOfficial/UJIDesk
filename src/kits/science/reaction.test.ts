import { describe, expect, it } from 'vitest';
import { balance, inspect, kindOf, readEquation, readFormula, readSpecies, show, write } from './reaction';

const done = (s: string) => { const e = readEquation(s); return write(e, balance(e)); };

describe('balancing', () => {
  it.each([
    ['Fe + O2 -> Fe2O3', '4 Fe + 3 O₂ → 2 Fe₂O₃', 'synthesis'],
    ['C3H8 + O2 = CO2 + H2O', 'C₃H₈ + 5 O₂ → 3 CO₂ + 4 H₂O', 'combustion'],
    ['C2H6+O2->CO2+H2O', '2 C₂H₆ + 7 O₂ → 4 CO₂ + 6 H₂O', 'combustion'],
    ['Al + HCl → AlCl3 + H2', '2 Al + 6 HCl → 2 AlCl₃ + 3 H₂', 'single'],
    ['Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O', '3 Ca(OH)₂ + 2 H₃PO₄ → Ca₃(PO₄)₂ + 6 H₂O', 'neutral'],
    ['Pb(NO3)2 + KI -> PbI2 + KNO3', 'Pb(NO₃)₂ + 2 KI → PbI₂ + 2 KNO₃', 'double'],
    ['KClO3 -> KCl + O2', '2 KClO₃ → 2 KCl + 3 O₂', 'decomposition'],
    ['hydrogen + oxygen yields water', '2 H₂ + O₂ → 2 H₂O', 'synthesis'],
    ['2 Na(s) + Cl2(g) -> NaCl(s)', '2 Na + Cl₂ → 2 NaCl', 'synthesis'],
    ['NH3 + O2 -> NO + H2O', '4 NH₃ + 5 O₂ → 4 NO + 6 H₂O', 'other'],
    ['KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2', '2 KMnO₄ + 16 HCl → 2 KCl + 2 MnCl₂ + 8 H₂O + 5 Cl₂', 'other'],
    ['Cu + Ag+ -> Cu2+ + Ag', 'Cu + 2 Ag⁺ → Cu²⁺ + 2 Ag', 'ionic'],
    ['MnO4- + Fe2+ + H+ -> Mn2+ + Fe3+ + H2O', 'MnO₄⁻ + 5 Fe²⁺ + 8 H⁺ → Mn²⁺ + 5 Fe³⁺ + 4 H₂O', 'ionic'],
    ['Zn -> Zn2+ + e-', 'Zn → Zn²⁺ + 2 e⁻', 'half'],
  ])('%s', (src, want, kind) => {
    expect(done(src)).toBe(want);
    const e = readEquation(src);
    expect(kindOf(e)).toBe(kind);
    // The by-hand route ends at the same numbers.
    const c = balance(e);
    const by = inspect(e, c);
    for (const m of by.moves) expect(m.value.toNumber() * c[by.start]).toBeCloseTo(c[m.species]);
  });
  it('says what is wrong', () => {
    expect(() => done('Fe + O2 -> FeCl3')).toThrow(/Oxygen is before the arrow/);
    expect(() => done('Fe + O2')).toThrow(/arrow/);
    expect(() => done('H2O2 -> H2 + H2O')).toThrow();
    expect(() => done('H2O2 + H2O -> H2O + O2 + H2')).toThrow(/more than one way/);
    expect(() => done('Xx + O2 -> XxO')).toThrow(/element symbol/);
  });
});

describe('reading', () => {
  it('ions, however they are typed', () => {
    for (const [s, want] of [['Fe3+', 'Fe³⁺'], ['SO42-', 'SO₄²⁻'], ['SO4^2-', 'SO₄²⁻'], ['NO3-', 'NO₃⁻'], ['NH4+', 'NH₄⁺'], ['PO₄³⁻', 'PO₄³⁻'], ['Cr2O7^2-', 'Cr₂O₇²⁻'], ['Cl-', 'Cl⁻']]) expect(show(readSpecies(s))).toBe(want);
  });
  it('names and small letters', () => {
    expect(readFormula('water').text).toBe('H2O');
    expect(readFormula('Baking soda').text).toBe('NaHCO3');
    expect(readFormula('h2so4').text).toBe('H2SO4');
    expect(() => readFormula('unobtainium')).toThrow(/by name/);
  });
});
