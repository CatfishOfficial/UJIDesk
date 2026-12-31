import { describe, expect, it } from 'vitest';
import { EMPTY_SHEET, runSheet } from './sheet';
import { namePlain } from './format';
import { normalize } from './parse';

const answer = (lines: string) => {
  const r = runSheet({ ...EMPTY_SHEET, lines });
  return (r.result?.answers ?? []).map((a) => `${a.name} = ${a.text}`).join(', ');
};

describe('answers come out in the units the givens were typed in', () => {
  it('builds the unit from the givens’ lengths and times', () => {
    // π · 3² = 28.27… cm²
    expect(answer('A = pi r^2\nr = 3 cm')).toBe('A = 28.3 cm²');
    // 150 km ÷ 2 h = 75 km/h, whole, so no padding
    expect(answer('v = d/t\nd = 150 km\nt = 2 h')).toBe('v = 75 km/h');
    // 2 · 3 · 4 = 24 ft³
    expect(answer('V = l w h\nl = 2 ft\nw = 3 ft\nh = 4 ft')).toBe('V = 24 ft³');
    // 60 mph for 2 h = 120 mi
    expect(answer('d = v t\nv = 60 mph\nt = 2 h')).toBe('d = 120 mi');
  });
  it('matches a given of the same kind', () => {
    // 72 km/h + (2 m/s²)(3 s) = 20 m/s + 6 m/s = 26 m/s = 93.6 km/h
    expect(answer('v = v_0 + a t\nv_0 = 72 km/h\na = 2 m/s^2\nt = 3 s')).toBe('v = 93.6 km/h');
  });
  it('stays in SI when the givens disagree or the unit has a name', () => {
    expect(answer('x = a + b\na = 2 cm\nb = 3 mm')).toBe('x = 0.0230 m');
    expect(answer('KE = 1/2 m v^2\nm = 500 g\nv = 4 m/s')).toBe('KE = 4 J');
    expect(answer('P = W/t\nW = 3 kJ\nt = 2 min')).toBe('P = 25 W');
    expect(answer('F = m a\nm = 5 kg\na = 2 m/s^2')).toBe('F = 10 N');
    expect(answer('h = 1/2 g t^2\ng = 9.8 m/s^2\nt = 2 s')).toBe('h = 19.6 m');
  });
  it('still uses a unit that was asked for', () => {
    const r = runSheet({ ...EMPTY_SHEET, lines: 'A = pi r^2\nr = 3 cm', values: { A: { value: '', unit: 'mm^2' } }, find: ['A'] });
    expect(r.result?.answers[0].text).toBe('2830 mm²');
  });
});

describe('undust', () => {
  it('removes float dust but keeps real digits', async () => {
    const { undust } = await import('./format');
    expect(undust(74.99999999999999)).toBe(75);
    expect(undust(2.0000000000000004)).toBe(2);
    expect(undust(8.062257748298549)).toBe(8.062257748298549);
    expect(undust(0.1 + 0.2)).toBe(0.3);
    expect(undust(1 / 3)).toBe(1 / 3);
  });
});

describe('names with small letters, pasted back in', () => {
  it.each([['vₘₐₓ = 5\nK = 2 vₘₐₓ', 'K = 10'], ['Wₒᵤₜ = 80\nWᵢₙ = 100\nE = Wₒᵤₜ / Wᵢₙ', 'E = 0.800'], ['aₜ = 3\ny = aₜ^2', 'y = 9']])('%s', (lines, want) => expect(answer(lines)).toBe(want));
  it('reads back every name it writes', () => {
    for (const name of ['v_max', 'W_out', 'W_in', 'T_hot', 'a_t', 'F_1', 'x_ps']) expect(normalize(namePlain(name)).replace(/[{}]/g, '')).toBe(name);
  });
});
