import { describe, expect, it } from 'vitest';
import { BACKPACK_ITEMS, MATH_CATALOG } from '../../data/catalog';
import { SHELVES } from '../../data/shelves';
import { searchItems } from './InventoryGrid';

const top = (q: string) => searchItems(MATH_CATALOG, q)[0]?.id;

describe('the tool library', () => {
  it('has every tool on exactly one shelf, in the backpack and in All tools', () => {
    const listed = SHELVES.flatMap((s) => s.ids.split(' '));
    expect(new Set(listed).size, 'listed twice').toBe(listed.length);
    for (const items of [BACKPACK_ITEMS, MATH_CATALOG]) {
      expect(items.filter((c) => !listed.includes(c.id)).map((c) => c.id)).toEqual([]);
      expect(new Set(items.map((c) => c.id)).size).toBe(items.length);
    }
    const real = new Set([...BACKPACK_ITEMS, ...MATH_CATALOG].map((c) => c.id));
    expect(listed.filter((id) => !real.has(id)), 'on a shelf, but not a tool').toEqual([]);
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
  it('looks past small words and misspellings', () => {
    expect(top('how do I solve quadratic problems?')).toBe('quadratic');
    expect(top('quadradic')).toBe('quadratic');
    expect(top('quadratic forumla')).toBe('quadratic');
    expect(top('pythagoream therom')).toBe('pythag');
    expect(top('logarithims')).toBe('logs');
    expect(top('eletron configuration')).toBe('electronConfig');
    expect(searchItems(MATH_CATALOG, 'how do I')).toEqual([]);
    expect(searchItems(MATH_CATALOG, 'purple elephants')).toEqual([]);
  });
});
