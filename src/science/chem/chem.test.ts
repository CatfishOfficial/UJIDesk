import { describe, expect, it } from 'vitest';
import { analyze, guessFor, readElements } from './analyze';
import { molecularName, suggest } from './compounds';
import { molarMass, parseFormula } from './formula';
import { findElement } from '../elements';

const formula = (t: string) => {
  const r = parseFormula(t);
  if (!r.ok) throw new Error(r.error);
  return r.formula;
};

const covalent = (t: string) => {
  const a = analyze(t);
  if (a.kind !== 'covalent') throw new Error(`${t}: ${a.kind}${'why' in a ? ` (${a.why})` : 'message' in a ? ` (${a.message})` : ''}`);
  return a;
};

/** Bonds between non-hydrogen atoms, as "C=O" (atoms in either order). */
const heavyBonds = (t: string) => {
  const a = covalent(t);
  return a.lewis.bonds
    .filter((b) => a.lewis.atoms[b.a].el.z !== 1 && a.lewis.atoms[b.b].el.z !== 1)
    .map((b) => [a.lewis.atoms[b.a].el.symbol, a.lewis.atoms[b.b].el.symbol].sort().join(['', '-', '=', '≡'][b.order]))
    .sort();
};

describe('formulas', () => {
  it('reads brackets, hydrates and subscripts', () => {
    expect(formula('Ca(OH)2').parts.map((p) => `${p.el.symbol}${p.n}`)).toEqual(['Ca1', 'O2', 'H2']);
    expect(formula('CuSO4·5H2O').parts.find((p) => p.el.symbol === 'O')?.n).toBe(9);
    expect(formula('H₂O').parts.map((p) => p.n)).toEqual([2, 1]);
  });

  it('works out molar mass', () => {
    expect(molarMass(formula('H2O'))).toBeCloseTo(18.015, 2);
    expect(molarMass(formula('Ca(OH)2'))).toBeCloseTo(74.09, 1);
    expect(molarMass(formula('NaCl'))).toBeCloseTo(58.44, 1);
  });

  it('says what’s wrong with a formula', () => {
    expect(parseFormula('co2')).toMatchObject({ ok: false });
    expect(parseFormula('Xx2')).toMatchObject({ ok: false });
    expect(parseFormula('Ca(OH2')).toMatchObject({ ok: false });
    expect(parseFormula('2H2O')).toMatchObject({ ok: false });
  });
});

describe('covalent molecules: Lewis structures, shapes and polarity', () => {
  it('water: bent and polar, two lone pairs on O', () => {
    const a = covalent('H2O');
    expect(a.geometry.summary).toBe('bent');
    expect(a.polarity.polar).toBe(true);
    expect(a.lewis.atoms.find((x) => x.el.symbol === 'O')?.lone).toBe(4);
  });

  it('carbon dioxide: two double bonds, linear, nonpolar', () => {
    expect(heavyBonds('CO2')).toEqual(['C=O', 'C=O']);
    const a = covalent('CO2');
    expect(a.geometry.summary).toBe('linear');
    expect(a.polarity.polar).toBe(false);
    expect(a.polarity.reason).toContain('cancel');
  });

  it('the classic shapes', () => {
    const shape = (t: string) => covalent(t).geometry.summary;
    expect(shape('CH4')).toBe('tetrahedral');
    expect(shape('NH3')).toBe('trigonal pyramidal');
    expect(shape('BF3')).toBe('trigonal planar');
    expect(shape('PCl5')).toBe('trigonal bipyramidal');
    expect(shape('SF6')).toBe('octahedral');
    expect(shape('XeF4')).toBe('square planar');
    expect(shape('ClF3')).toBe('T-shaped');
    expect(shape('SF4')).toBe('seesaw');
    expect(shape('XeF2')).toBe('linear');
    // Seven electron groups (six bonds and a lone pair): every F gets its own spot, none on top of another.
    expect(shape('XeF6')).toBe('pentagonal pyramidal');
    const P = covalent('XeF6').geometry.positions;
    const gaps = P.flatMap((p, i) => P.slice(i + 1).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])));
    expect(Math.min(...gaps)).toBeGreaterThan(1.5);
  });

  it('polar or not', () => {
    const polar = (t: string) => covalent(t).polarity.polar;
    expect([polar('CH4'), polar('BF3'), polar('XeF4'), polar('PCl5'), polar('CCl4')]).toEqual([false, false, false, false, false]);
    expect([polar('NH3'), polar('HCl'), polar('SF4'), polar('CH3Cl'), polar('HCN')]).toEqual([true, true, true, true, true]);
    expect(covalent('CH4').polarity.reason).toContain('nonpolar');
  });

  it('double and triple bonds', () => {
    expect(heavyBonds('HCN')).toEqual(['C≡N']);
    expect(heavyBonds('O2')).toEqual(['O=O']);
    expect(heavyBonds('N2')).toEqual(['N≡N']);
    expect(heavyBonds('C2H4')).toEqual(['C=C']);
    expect(heavyBonds('C2H2')).toEqual(['C≡C']);
  });

  it('small chains find their own skeleton', () => {
    expect(heavyBonds('CH4O')).toEqual(['C-O']);
    expect(heavyBonds('H2O2')).toEqual(['O-O']);
    expect(heavyBonds('CH2O2')).toEqual(['C-O', 'C=O']);
    expect(heavyBonds('C2H6')).toEqual(['C-C']);
    // Ethanol, not dimethyl ether, and it says there's an isomer.
    expect(heavyBonds('C2H6O')).toEqual(['C-C', 'C-O']);
    expect(covalent('C2H6O').lewis.isomer).toBe(true);
    // Sulfuric acid: S in the middle, no O–O links.
    expect(heavyBonds('H2SO4').every((b) => b.includes('S'))).toBe(true);
  });

  it('notes boron’s six electrons, expanded octets, resonance and radicals', () => {
    expect(covalent('BF3').lewis.notes.join(' ')).toContain('fine for boron');
    expect(covalent('SF6').lewis.notes.join(' ')).toContain('more than 8');
    expect(covalent('SO2').lewis.notes.join(' ')).toContain('Resonance');
    expect(covalent('NO').lewis.notes.join(' ')).toContain('radical');
  });

  it('every atom has a 3D position, bonds a sensible length apart', () => {
    const a = covalent('C2H6O');
    for (const b of a.lewis.bonds) {
      const [p, q] = [a.geometry.positions[b.a], a.geometry.positions[b.b]];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      expect(d).toBeGreaterThan(0.8);
      expect(d).toBeLessThan(2);
    }
  });

  it('names molecules with prefixes when there’s no common name', () => {
    expect(molecularName(formula('N2O4'))).toBe('dinitrogen tetroxide');
    expect(molecularName(formula('CO'))).toBe('carbon monoxide');
    expect(molecularName(formula('PCl5'))).toBe('phosphorus pentachloride');
    expect(covalent('H2O').name).toBe('water');
  });
});

describe('ionic compounds', () => {
  it('crosses charges over into a formula, with a name', () => {
    const ionic = (t: string) => {
      const a = analyze(t);
      if (a.kind !== 'ionic') throw new Error(`${t}: ${a.kind}`);
      return a.ionic;
    };
    expect(ionic('NaCl')).toMatchObject({ cationCharge: 1, anionCharge: -1, formula: 'NaCl', name: 'sodium chloride' });
    expect(ionic('MgCl2')).toMatchObject({ cationCount: 1, anionCount: 2, name: 'magnesium chloride' });
    expect(ionic('Al2O3')).toMatchObject({ cationCharge: 3, anionCharge: -2, cationCount: 2, anionCount: 3 });
    // FeCl3 means iron is +3.
    expect(ionic('FeCl3')).toMatchObject({ cationCharge: 3, name: 'iron(III) chloride' });
    expect(ionic('ZnO').name).toBe('zinc oxide');
  });

  it('picks a transition metal’s charge when asked', () => {
    const fe = findElement('Fe')!;
    const o = findElement('O')!;
    expect(guessFor([fe, o], 3)).toBe('Fe2O3');
    expect(guessFor([fe, o], 2)).toBe('FeO');
  });

  it('refuses charges that don’t balance', () => {
    expect(analyze('NaCl2').kind).toBe('facts');
  });

  it('polyatomic ions get the facts, not a dot diagram', () => {
    const a = analyze('Ca(OH)2');
    expect(a.kind).toBe('facts');
    if (a.kind === 'facts') expect(a.why).toContain('polyatomic');
  });
});

describe('picked elements', () => {
  it('reads a list of elements, by symbol or name', () => {
    expect(readElements('Na, Cl')?.map((e) => e.symbol)).toEqual(['Na', 'Cl']);
    expect(readElements('carbon and hydrogen')?.map((e) => e.symbol)).toEqual(['C', 'H']);
  });

  it('suggests compounds, and guesses the one to show', () => {
    const a = analyze('C, H, O');
    expect(a.kind).toBe('elements');
    if (a.kind === 'elements') expect(a.suggestions.map((s) => s.formula)).toContain('C2H6O');
    const els = (t: string) => readElements(t)!;
    expect(guessFor(els('Na, Cl'))).toBe('NaCl');
    expect(guessFor(els('Mg, N'))).toBe('Mg3N2');
    expect(guessFor(els('C, H'))).toBe('CH4');
    expect(guessFor(els('N, H'))).toBe('NH3');
    expect(guessFor(els('O'))).toBe('O2');
    expect(guessFor(els('C, Cl'))).toBe('CCl4');
    expect(suggest(els('S, O')).map((s) => s.formula)).toEqual(['SO2', 'SO3']);
  });

  it('metals together, and noble gases, are explained', () => {
    expect(analyze('CuZn').kind).toBe('facts');
    expect(analyze('Ne2').kind).toBe('facts');
  });
});
