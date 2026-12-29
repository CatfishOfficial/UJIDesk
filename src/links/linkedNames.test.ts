import { describe, expect, it } from 'vitest';
import { linkedNames, splitLinked, substituteLinked, suggestNames, unknownName, wordAt, graphNames, type NamedOffer } from './linkedNames';
import { compute } from '../math/calcCompute';

const offer = (symbol: string, value: number, unit?: string, label = symbol, key = symbol): NamedOffer => ({ key, label, symbol, value, unit, from: 'w1', title: 'Triangle angles' });
const tri = linkedNames([offer('∠A', 32, '°', 'Angle A', 'angleA'), offer('∠B', 105, '°', 'Angle B', 'angleB'), offer('∠C', 43, '°', 'Angle C', 'angleC')]);

describe('linked names in a calculation', () => {
  it('skips names the calculator already uses, and values with no symbol', () => {
    const n = linkedNames([offer('e', 2), offer('sin', 1), { key: 'answer', label: 'Answer', value: 4, from: 'w', title: 'T' }, offer('c', 5), offer('c', 9)]);
    expect([...n.keys()]).toEqual(['c']);
    expect(n.get('c')!.value).toBe(5); // the first window wins
  });

  it('finds linked names, also written m∠B, and leaves function names alone', () => {
    expect(splitLinked('m∠B + ∠C', tri)).toEqual([
      { text: 'm∠B', offer: tri.get('∠B') },
      { text: ' + ' },
      { text: '∠C', offer: tri.get('∠C') },
    ]);
    const abc = linkedNames([offer('a', 3), offer('b', 4), offer('c', 5)]);
    expect(splitLinked('cos(a)', abc).filter((p) => p.offer).map((p) => p.text)).toEqual(['a']);
    expect(splitLinked('2ab', abc).filter((p) => p.offer).map((p) => p.text)).toEqual(['a', 'b']);
    expect(splitLinked('abs(c)', abc).filter((p) => p.offer).map((p) => p.text)).toEqual(['c']);
  });

  it('puts the current values in, and the calculator works them out', () => {
    expect(substituteLinked('180 − ∠A − ∠C', tri, 'deg')).toBe('180 − (32) − (43)');
    expect((compute(substituteLinked('180 − ∠A − ∠C', tri, 'deg'), 'deg') as { value: string }).value).toBe('105');
    const abc = linkedNames([offer('a', 3), offer('b', -4)]);
    expect((compute(substituteLinked('√(a^2 + b^2)', abc, 'deg'), 'deg') as { value: string }).value).toBe('5');
    expect((compute(substituteLinked('2ab', abc, 'deg'), 'deg') as { value: string }).value).toBe('−24');
  });

  it('turns degrees into radians when the calculator is in RAD', () => {
    expect((compute(substituteLinked('cos(∠A + ∠A + 26)', tri, 'deg'), 'deg') as { value: string }).value).toBe('0');
    expect(Number((compute(substituteLinked('sin(∠A)', tri, 'rad'), 'rad') as { value: string }).value)).toBeCloseTo(Math.sin((32 * Math.PI) / 180), 6);
  });

  it('names an unknown name, but not the calculator’s own words', () => {
    expect(unknownName('∠D + 2', tri)).toBe('∠D');
    expect(unknownName('2pi + sin(30) + ∠B', tri)).toBeNull();
    expect(unknownName('q + 1', tri)).toBe('q');
  });

  it('suggests linked values for what’s being typed', () => {
    expect(wordAt('2 + ∠b', 6)).toEqual({ word: '∠b', start: 4 });
    expect(wordAt('2 + ', 4)).toBeNull();
    expect(suggestNames('b', tri).map((s) => s.name)).toEqual(['∠B']);
    expect(suggestNames('ang', tri).map((s) => s.name)).toEqual(['∠A', '∠B', '∠C']);
    expect(suggestNames('∠', tri).map((s) => s.name)).toEqual(['∠A', '∠B', '∠C']);
    expect(suggestNames('∠B', tri)).toEqual([]); // already the whole name
    const v = linkedNames([offer('v', 3), offer('v₀', 1)]);
    expect(suggestNames('v', v).map((s) => s.name)).toEqual(['v', 'v₀']);
    expect(suggestNames('q', tri)).toEqual([]);
    const lL = linkedNames([offer('l', 42), offer('L', 7.5)]);
    expect(suggestNames('L', lL)).toEqual([]); // already a whole name: no l
    expect(suggestNames('ℓ', lL)).toEqual([]);
  });
});

describe('linked names on a graph', () => {
  const offer = (symbol: string, value: number, unit?: string) => ({ key: symbol, label: symbol, symbol, value, unit, from: 'k', title: 'Kinematics' });

  it('spells them the graph way, leaving out names it cannot hold', () => {
    const names = graphNames([offer('v₀', 12, 'm/s'), offer('vₓ', 3), offer('KE', 5), offer('θ', 30, '°'), offer('A', 2), offer('m∠B', 40)]);
    expect([...names.keys()]).toEqual(['v_0', 'v_x', 'A']);
  });

  it('works like a constant, unless a row defines the same letter', async () => {
    const { runProgram } = await import('../math/graph/program');
    const [r] = runProgram([{ id: 'a', text: 'y = v_0 x' }], { linked: { v_0: 12 } });
    expect(r.status).toBe('ok');
    expect(r.linked).toEqual(['v_0']);
    const [, own] = runProgram([{ id: 'a', text: 'v_0 = 3' }, { id: 'b', text: 'y = v_0 x' }], { linked: { v_0: 12 } });
    expect(own.status).toBe('ok');
    expect(own.linked).toBeUndefined();
    const [missing] = runProgram([{ id: 'a', text: 'y = v_0 x' }]);
    expect(missing.missing).toEqual(['v_0']);
  });
});
