import { describe, expect, it } from 'vitest';
import { atomFacts, commonCharge, ionFacts, shellCounts, valenceOf } from './bohr';
import { ELEMENTS, elementByZ } from './elements';
import { anionName, ionName } from './chem/names';

describe('Bohr model numbers', () => {
  it('fills shells from the real ground state', () => {
    expect(shellCounts(1)).toEqual([1]);
    expect(shellCounts(2)).toEqual([2]);
    expect(shellCounts(11)).toEqual([2, 8, 1]);
    expect(shellCounts(20)).toEqual([2, 8, 8, 2]);
    expect(shellCounts(24)).toEqual([2, 8, 13, 1]);
    expect(shellCounts(29)).toEqual([2, 8, 18, 1]);
    expect(shellCounts(54)).toEqual([2, 8, 18, 18, 8]);
  });

  it('adds up to Z for every element', () => {
    for (let z = 1; z <= 118; z++) expect(shellCounts(z).reduce((a, b) => a + b, 0), `Z = ${z}`).toBe(z);
  });

  it('counts the nucleus', () => {
    expect(atomFacts(6)).toMatchObject({ protons: 6, neutrons: 6, electrons: 6, outer: 4 });
    expect(atomFacts(11)).toMatchObject({ neutrons: 12, outer: 1 });
    expect(atomFacts(92)?.neutrons).toBe(146);
    expect(atomFacts(0)).toBeNull();
  });
});

describe('ions, valence electrons and common charges', () => {
  it('takes electrons off the outside, or adds them there', () => {
    expect(ionFacts(11, 1)).toMatchObject({ electrons: 10, shells: [2, 8], label: 'Na⁺' });
    expect(ionFacts(11, 1)?.likeNoble?.symbol).toBe('Ne');
    expect(ionFacts(17, -1)).toMatchObject({ electrons: 18, shells: [2, 8, 8], label: 'Cl⁻' });
    expect(ionFacts(8, -2)).toMatchObject({ shells: [2, 8], label: 'O²⁻' });
    // Iron loses its 4s electrons before 3d: 2, 8, 13 for Fe³⁺.
    expect(ionFacts(26, 3)).toMatchObject({ electrons: 23, shells: [2, 8, 13] });
    expect(ionFacts(6, 0)).toMatchObject({ electrons: 6, charge: 0, label: 'C' });
  });

  it('refuses a charge that can’t be', () => {
    expect(ionFacts(1, 2)).toBeNull();
  });

  it('counts valence electrons', () => {
    expect(valenceOf(elementByZ(6)!).count).toBe(4);
    expect(valenceOf(elementByZ(17)!).count).toBe(7);
    expect(valenceOf(elementByZ(26)!)).toMatchObject({ count: 2 });
    expect(valenceOf(elementByZ(26)!).note).toContain('d electrons');
    // The dots the periodic table draws: one per valence electron.
    const v = (z: number) => valenceOf(elementByZ(z)!).count;
    expect([v(1), v(2), v(10), v(11), v(31), v(82), v(24)]).toEqual([1, 2, 8, 1, 3, 4, 1]);
    expect(valenceOf(elementByZ(11)!).note).toBeUndefined();
  });

  it('knows each group’s usual charge', () => {
    const c = (sym: string) => commonCharge(ELEMENTS.find((e) => e.symbol === sym)!);
    expect([c('Na'), c('Mg'), c('Al'), c('N'), c('O'), c('Cl'), c('Ne')]).toEqual([1, 2, 3, -3, -2, -1, 0]);
    expect([c('Fe'), c('C'), c('H')]).toEqual([null, null, null]);
  });
});

describe('ion names', () => {
  const el = (sym: string) => ELEMENTS.find((e) => e.symbol === sym)!;
  it('names cations and anions the way chemists do', () => {
    expect(ionName(el('Na'), 1)).toBe('sodium ion');
    expect(ionName(el('Cl'), -1)).toBe('chloride ion');
    expect(ionName(el('O'), -2)).toBe('oxide ion');
    expect(ionName(el('Fe'), 3)).toBe('iron(III) ion');
    expect(ionName(el('Cu'), 2)).toBe('copper(II) ion');
    expect(anionName(el('S'))).toBe('sulfide');
  });
});
