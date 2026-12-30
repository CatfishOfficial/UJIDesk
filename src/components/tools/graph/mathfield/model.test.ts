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

describe('math field selection', () => {
  // y = (x+1)/(x-2) + 3: root items are y,=,frac,+,3 once spaces are dropped.
  const setup = () => {
    const e = new Editor('y=(x+1)/(x-2)+3');
    const frac = e.root.items.find((it) => it.k === 'frac')!;
    return { e, frac, top: frac.blocks[0], bottom: frac.blocks[1], at: e.root.items.indexOf(frac) };
  };

  it('drags inside one box', () => {
    const e = new Editor('y=2x+10');
    e.beginDrag(e.root, 2);
    e.dragTo(e.root, 4);
    e.endDrag();
    expect(e.selectedText()).toBe('2x');
    e.type('5');
    expect(e.text()).toBe('y=5+10');
  });

  it('drags backwards', () => {
    const e = new Editor('y=2x+10');
    e.beginDrag(e.root, 7);
    e.dragTo(e.root, 5);
    expect(e.selectedText()).toBe('10');
    expect(e.cur.i).toBe(5);
  });

  it('takes the whole fraction when a drag leaves it', () => {
    const { e, top, at } = setup();
    e.beginDrag(top, 1);
    e.dragTo(e.root, at + 2);
    expect(e.cur.block).toBe(e.root);
    expect(e.selectedText()).toBe('(x+1)/(x-2)+');
    // And from the left, starting outside.
    e.beginDrag(e.root, 0);
    e.dragTo(top, 2);
    expect(e.selectedText()).toBe('y=(x+1)/(x-2)');
  });

  it('selects the fraction when a drag goes from its top to its bottom', () => {
    const { e, top, bottom } = setup();
    e.beginDrag(top, 0);
    e.dragTo(bottom, 2);
    expect(e.selectedText()).toBe('(x+1)/(x-2)');
    e.type('7');
    expect(e.text()).toBe('y=7+3');
  });

  it('keeps a drag inside a nested box in that box', () => {
    const { e, top } = setup();
    e.beginDrag(top, 0);
    e.dragTo(top, 2);
    expect(e.cur.block).toBe(top);
    expect(e.selectedText()).toBe('x+');
  });

  it('collapses back to a cursor when the drag returns to where it began', () => {
    const e = new Editor('y=2x');
    e.beginDrag(e.root, 2);
    e.dragTo(e.root, 4);
    e.dragTo(e.root, 2);
    expect(e.selection()).toBeNull();
  });

  it('shift-clicks from the cursor into another box', () => {
    const { e, bottom, at } = setup();
    e.moveTo(e.root, at + 1);
    e.moveTo(bottom, 1, true);
    expect(e.selectedText()).toBe('(x+1)/(x-2)');
  });

  it('double-click selects a word, a number, or one box', () => {
    const e = new Editor('y=12sin(x)');
    e.selectWordAt(e.root, 3);
    expect(e.selectedText()).toBe('12');
    e.selectWordAt(e.root, 5);
    expect(e.selectedText()).toBe('sin');
    const { e: f, at } = setup();
    f.selectWordAt(f.root, at);
    expect(f.selectedText()).toBe('(x+1)/(x-2)');
  });

  it('ignores a drag into a box that an edit from elsewhere replaced', () => {
    const { e, top } = setup();
    e.beginDrag(e.root, 0);
    e.setText('y=x');
    e.dragTo(top, 1);
    expect(e.text()).toBe('y=x');
    expect(e.selection()).toBeNull();
  });
});

describe('math field limits', () => {
  it('types a limit: lim makes the box, -> makes the arrow, a fraction after it stays inside', () => {
    const e = new Editor('');
    for (const k of 'limx->0') e.type(k);
    e.type('^');
    e.type('+');
    e.right();
    e.right();
    for (const k of '1/x') e.type(k);
    expect(e.text()).toBe('lim_(x→0^(+))1/x');
    expect(runProgram([{ id: 'a', text: e.text() }])[0].value).toBe('∞');
  });

  it('round-trips limits, one-sided ones too', () => {
    for (const s of ['lim_(x→0^+) 1/x', 'lim_(x→∞) (1+1/x)^x', 'lim_(h→0) ((2+h)^2 - 4)/h']) {
      const back = toText(fromText(s));
      expect(runProgram([{ id: 'a', text: back }])[0].value, `${s} → ${back}`).toBe(runProgram([{ id: 'a', text: s }])[0].value);
      expect(toText(fromText(back))).toBe(back);
    }
  });
});

describe('typed text keeps its meaning in the math field', () => {
  it.each(['3/x^2', '1/(x+1)^2', '1/tan(x)', '1/(x+1)', 'x^2/3^x', '2/sin(x)^2', '1/ln(x)', '1/sqrt(x)^2', 'x/2x', 'pi/6*(x-2)', 'e^x/e^(-x)', '1/|x|', '1/|x|^2', '1/e^x', 'x/log_2(x)', 'sin(x)/x', '(x+1)(x-2)/(x+3)', '36/x^2 + 1', '1/x^2/x', '2^(1/x)', 'e^sin(x)', '1/sin^2(x)', '3-1/x^3*x', '-1/-x^2', '1/x²', '1/floor(x)^2', '6/max(x, 2)', '(x-2)^2/8 + 1', '(x+1)^2/9', 'x^2/16', 'sin(x)^2/4', '3(x-1)^2/(x+5)'])('%s', (s) => {
    const read = (text: string) => runProgram([{ id: 'a', text: `y = ${text}` }])[0];
    const [a, b] = [read(s), read(toText(fromText(s)))];
    expect(a.status, s).toBe('ok');
    expect(b.status, toText(fromText(s))).toBe('ok');
    const [p, q] = [a.plots[0], b.plots[0]];
    for (const v of [0.7, 1.9, 3.3]) expect(q.type === 'fx' ? q.f(v) : NaN, toText(fromText(s))).toBeCloseTo(p.type === 'fx' ? p.f(v) : 0, 9);
  });
});
