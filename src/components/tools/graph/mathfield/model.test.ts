import { describe, expect, it } from 'vitest';
import { Editor, fromText, toText } from './model';
import { runProgram } from '../../../../math/graph/program';

const valueAt = (text: string, x: number) => {
  const p = runProgram([{ id: 'a', text }])[0].plots[0];
  if (!p) return NaN;
  if (p.type === 'fx') return p.f(x);
  if (p.type === 'implicit') return p.g(x, 1.3);
  return NaN;
};
const typed = (keys: string, start = '') => {
  const e = new Editor(start);
  for (const k of keys) {
    if (k === '→') e.right();
    else if (k === '←') e.left();
    else if (k === '⌫') e.backspace();
    else e.type(k);
  }
  return e;
};

describe('math field text', () => {
  it('round-trips without changing the meaning', () => {
    for (const s of ['y = x² - 1/2x + √3', 'y = (x+1)/(x-2)', '3x + 4y = 12', 'y = 2/3x - 1', 'y = sqrt(x - 1) + abs(x)', 'y = x^(1/3)', 'y = (x^2)/4 + 1', 'y = sum_(n=1)^(5) n x^n', 'x^2 + y^2 <= 9', 'y = nthroot(x, 3)', 'y = |x - 2|', 'y = d/dx x^3', 'y = 2^-x']) {
      const back = toText(fromText(s));
      expect(valueAt(back, 2.7), `${s} → ${back}`).toBeCloseTo(valueAt(s, 2.7), 9);
      expect(toText(fromText(back))).toBe(back);
    }
  });

  it('types like Desmos: operators leave exponents, brackets after a radical are its own', () => {
    expect(typed('x^2+y^2=4').text()).toBe('x^2+y^2=4');
    expect(typed('x^2<=4').text()).toBe('x^2<=4');
    expect(typed('2^-x').text()).toBe('2^(-x)');
    expect(typed('e^(2-x)+1').text()).toBe('e^((2-x))+1');
    expect(typed('x_1+2').text()).toBe('x_1+2');
    expect(typed('sqrt(x)+1').text()).toBe('sqrt(x)+1');
    expect(typed('sqrt((x+1)(x-1))').text()).toBe('sqrt((x+1)(x-1))');
    expect(typed('|x-2|+1').text()).toBe('abs(x-2)+1');
    // A fraction's bottom keeps everything until → (Desmos does the same).
    expect(typed('y=1/2x+3').text()).toBe('y=1/(2x+3)');
    expect(typed('y=1/2→x+3').text()).toBe('y=1/2x+3');
  });

  it('keeps primes, subscripts and calls as they were', () => {
    for (const s of ["y=f'(x)", "y=f''(x)", 'y_1~ax_1+b', 'g(t)=t^2']) expect(toText(fromText(s))).toBe(s);
  });
  it('builds the right boxes', () => {
    const b = fromText('y = (x+1)/(x-2)');
    expect(b.items.map((i) => i.k)).toEqual(['ch', 'ch', 'frac']);
    expect(toText(b.items[2].blocks[0])).toBe('x+1');
    expect(fromText('x^10').items[1].k).toBe('sup');
    expect(fromText('x²').items[1].k).toBe('sup');
  });
  it('keeps a mixed number and a fraction to a power in one piece', () => {
    const e = typed('3/2');
    expect(e.text()).toBe('3/2');
    const mixed = typed('3', '');
    mixed.fraction();
    expect(mixed.text()).toBe('3/()');
    expect(toText(fromText('(1/2)^2'))).toBe('(1/2)^2');
  });
});

describe('typing in the math field', () => {
  it('makes fractions from what came before', () => {
    expect(typed('y=1/2→x').text()).toBe('y=1/2x');
    expect(typed('(x+1)/3').text()).toBe('(x+1)/3');
    // Nothing before the bar: an empty fraction to fill in, which can't plot until it's filled.
    expect(typed('y=/2').text()).toBe('y=2/()');
    expect(runProgram([{ id: 'a', text: 'y=2/()' }])[0].status).toBe('error');
  });
  it('raises exponents and steps back out', () => {
    expect(typed('x^2→+1').text()).toBe('x^2+1');
    expect(typed('e^2x').text()).toBe('e^(2x)');
  });
  it('turns command words into symbols', () => {
    expect(typed('sqrt2').text()).toBe('sqrt(2)');
    expect(typed('2pi').text()).toBe('2π');
    expect(typed('r=theta').text()).toBe('r=θ');
    expect(typed('x<=3').text()).toBe('x<=3');
    expect(typed('point').text()).toBe('point');
  });
  it('backspaces into and out of boxes', () => {
    expect(typed('x^2→⌫').text()).toBe('x^2');
    const e = typed('x^2→⌫⌫⌫');
    expect(e.text()).toBe('x');
  });
});
