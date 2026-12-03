import { describe, expect, it } from 'vitest';
import { atomFacts, shellCounts } from './bohr';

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
