import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../elements';
import { analyze } from './analyze';
import { isMetal } from './atoms';
import { molarMass, parseFormula } from './formula';
import { metalCharges } from './ionic';
import { cationName } from './names';
import { formulaFor, howNamed, nameOf, POLYATOMIC } from './nomenclature';

describe('naming compounds', () => {
  it.each([
    ['CuSO4', 'copper(II) sulfate'], ['Fe2O3', 'iron(III) oxide'], ['(NH4)2SO4', 'ammonium sulfate'], ['NH4NO3', 'ammonium nitrate'], ['Ca3(PO4)2', 'calcium phosphate'],
    ['Al(OH)3', 'aluminum hydroxide'], ['Na2O2', 'sodium peroxide'], ['BaO2', 'barium peroxide'], ['Hg2Cl2', 'mercury(I) chloride'], ['HgCl2', 'mercury(II) chloride'], ['PbO2', 'lead(IV) oxide'],
    ['K2Cr2O7', 'potassium dichromate'], ['KMnO4', 'potassium permanganate'], ['NaHCO3', 'sodium bicarbonate'], ['Fe(NO3)3', 'iron(III) nitrate'], ['ZnCl2', 'zinc chloride'], ['Ag2S', 'silver sulfide'],
    ['HClO4', 'perchloric acid'], ['H2SO3', 'sulfurous acid'], ['CuSO4·5H2O', 'copper(II) sulfate pentahydrate'], ['Mg(CH3COO)2', 'magnesium acetate'], ['MnO2', 'manganese(IV) oxide'],
  ])('%s is %s', (f, name) => { expect(nameOf(f)).toBe(name); });

  it.each([
    ['iron(III) chloride', 'FeCl3'], ['iron (iii) chloride', 'FeCl3'], ['ferrous sulfate', 'FeSO4'], ['Aluminium oxide', 'Al2O3'], ['ammonium phosphate', '(NH4)3PO4'], ['calcium hydroxide', 'Ca(OH)2'],
    ['dinitrogen pentoxide', 'N2O5'], ['carbon monoxide', 'CO'], ['phosphorus trichloride', 'PCl3'], ['diphosphorus pentoxide', 'P2O5'], ['sulfur hexafluoride', 'SF6'], ['nitric acid', 'HNO3'],
    ['lead(IV) oxide', 'PbO2'], ['sodium hydrogen carbonate', 'NaHCO3'], ['magnesium sulfate heptahydrate', 'MgSO4·7H2O'], ['tin(II) fluoride', 'SnF2'], ['mercury(I) nitrate', 'Hg2(NO3)2'], ['lithium peroxide', 'Li2O2'], ['silver nitrate', 'AgNO3'],
  ])('%s is %s', (name, f) => { expect(formulaFor(name)).toBe(f); });

  it('comes back to where it started, for every metal and every ion', () => {
    let count = 0;
    const anions = [...POLYATOMIC.filter((p) => p.q < 0).map((p) => p.name), 'chloride', 'oxide', 'sulfide', 'nitride', 'phosphide', 'fluoride', 'iodide', 'bromide'];
    for (const el of ELEMENTS.filter((e) => isMetal(e) && e.z < 90)) for (const q of metalCharges(el)) for (const a of anions) {
      const name = `${cationName(el, q)} ${a}`;
      const f = formulaFor(name);
      expect(f, name).not.toBeNull();
      expect(nameOf(f!), f!).toBe(name);
      const p = parseFormula(f!);
      expect(p.ok && molarMass(p.formula) > 0).toBe(true);
      count++;
    }
    expect(count).toBeGreaterThan(2000);
  });

  it('says how it got there', () => {
    expect(howNamed('Ca3(PO4)2').join(' ')).toMatch(/Ca²⁺.*PO₄³⁻.*three Ca²⁺ make \+6, and two PO₄³⁻ make −6.*brackets/);
    expect(howNamed('Fe2(SO4)3').join(' ')).toMatch(/iron\(III\)/);
    expect(howNamed('NaNO3').join(' ')).toMatch(/already cancel/);
    expect(howNamed('N2O5').join(' ')).toMatch(/di- is 2, and penta- is 5.*oxide/);
    expect(howNamed('CO').join(' ')).toMatch(/mono- is 1.*never gets/);
    expect(howNamed('C6H12O6')).toEqual([]);
  });

  it('won’t guess', () => {
    for (const s of ['iron oxide', 'copper chloride', 'blue oxide', 'sodium', 'sodium and chlorine', 'calcium(III) oxide', 'the chloride', 'hydrogen bond', 'gold rush', 'carbon footprint']) expect(formulaFor(s), s).toBeNull();
    for (const f of ['CaCl', 'NaO', 'C6H12O6', 'H2O', 'Na', 'FeCu', 'AlSO4']) expect(nameOf(f), f).toBeNull();
  });

  it('gives the Bonding tool names, and takes them', () => {
    expect(analyze('(NH4)2SO4')).toMatchObject({ name: 'ammonium sulfate' });
    expect(analyze('calcium phosphate')).toMatchObject({ pretty: 'Ca₃(PO₄)₂', name: 'calcium phosphate' });
    expect(analyze('aluminum oxide').kind).toBe('ionic');
    expect(analyze('water')).toMatchObject({ kind: 'covalent', pretty: 'H₂O' });
    expect(analyze('sodium and chlorine').kind).toBe('elements');
  });
});
