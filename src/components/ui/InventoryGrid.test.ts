import { describe, expect, it } from 'vitest';
import { MATH_CATALOG, SUBJECTS } from '../../data/catalog';
import { searchItems } from './InventoryGrid';

const top = (q: string) => searchItems(MATH_CATALOG, q)[0]?.id;

describe('the tool library', () => {
  it('has a subject for every tool, and no empty shelves', () => {
    expect(MATH_CATALOG.filter((c) => !c.subject).map((c) => c.id)).toEqual([]);
    for (const shelf of Object.values(SUBJECTS).flat()) expect(MATH_CATALOG.some((c) => c.category === shelf), shelf).toBe(true);
    expect(new Set(MATH_CATALOG.map((c) => c.id)).size).toBe(MATH_CATALOG.length);
  });
  it('finds a tool by its own name first', () => {
    for (const c of MATH_CATALOG) expect(top(c.name), c.name).toBe(c.id);
  });
  it('puts names before mentions', () => {
    expect(top('acids')).toBe('acids');
    expect(top('quadratic')).toBe('quadratic');
    expect(top('graph')).toBe('graph');
    expect(top('moles')).toBe('moles');
    expect(top('rate law')).toBe('kinetics');
    expect(searchItems(MATH_CATALOG, 'zebra')).toEqual([]);
  });
});
