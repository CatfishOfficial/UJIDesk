import { describe, expect, it } from 'vitest';
import { RECOGNIZABLE_TOOLS, checkGuess, handPickedInputs, isOwnExample, locateUncertain } from './recognitionSchema';
import { TOOLS } from './tools';
import { SHAPES, UNITS } from '../math/geometry';
import { DECAY } from '../science/decay';
import { detectProblem } from '../math/detect';
import { MID_MODES } from '../math/midsegment';

const tool = (type: string) => RECOGNIZABLE_TOOLS.find((t) => t.type === type)!;

describe('the photo reader’s field guide', () => {
  it('describes exactly the fields each tool has, no more and no fewer', () => {
    for (const t of RECOGNIZABLE_TOOLS) {
      expect(Object.keys(t.spec).sort(), t.type).toEqual([...t.fields].sort());
      expect(t.fields.length, t.type).toBeGreaterThan(0);
      expect(t.when.length, `${t.type} says when to pick it`).toBeGreaterThan(20);
    }
  });

  it('offers exactly the choices the tools accept', () => {
    expect(tool('area').spec.shape.options).toEqual(SHAPES.map((s) => s.id));
    expect(tool('area').spec.unit.options).toEqual([...UNITS]);
    expect(tool('nuclearDecay').spec.type.options).toEqual(Object.keys(DECAY));
    expect(tool('pointSlope').spec.mode.options).toEqual(['slope', 'points']);
    expect(tool('midsegment').spec.mode.options).toEqual([...MID_MODES]);
  });

  it('takes a midsegment guess read off a figure, letters and all', () => {
    const reading = 'Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. Find the measure of ∠RWU. m∠T = 98°, m∠S = 41°, m∠R = 41°. W is the midpoint of RT, U is the midpoint of RS, V is the midpoint of ST.';
    const g = checkGuess('midsegment', { mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' }, reading);
    expect(g?.inputs).toMatchObject({ tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang3: '98', find: 'RWU', side1: '', seg1: '' });
    // An angle the reader worked out instead of reading goes; a mode it made up sinks the guess.
    expect(checkGuess('midsegment', { mode: 'angles', tri: 'RST', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' }, 'm∠R = 41°, m∠S = 41°. Find ∠RWU')?.inputs.ang3).toBe('');
    expect(checkGuess('midsegment', { mode: 'both', tri: 'RST', ang1: '41' })).toBeNull();
  });

  it('starts each tool on one of its own choices (or blank)', () => {
    for (const t of RECOGNIZABLE_TOOLS) {
      const start = (TOOLS[t.type].initialData() as { inputs: Record<string, string> }).inputs;
      for (const f of t.fields) {
        const options = t.spec[f].options;
        if (options && start[f]) expect(options, `${t.type}.${f}`).toContain(start[f]);
      }
    }
  });

  it('gives the model examples that the typed-problem router sends to the same tool', () => {
    for (const t of RECOGNIZABLE_TOOLS) expect(detectProblem(t.example)?.type, t.example).toBe(t.type);
  });
});

describe('checkGuess', () => {
  it('passes a good guess through with every field present', () => {
    expect(checkGuess('slopeFromPoints', { x1: '2', y1: '3', x2: '4', y2: '7' })).toEqual({ type: 'slopeFromPoints', inputs: { x1: '2', y1: '3', x2: '4', y2: '7' } });
    expect(checkGuess('area', { shape: 'circle', unit: 'cm', r: '5' })?.inputs).toMatchObject({ shape: 'circle', unit: 'cm', r: '5', l: '', b1: '' });
  });

  it('drops invented fields, trims, and treats non-strings as blank', () => {
    expect(checkGuess('pythag', { a: ' 3 ', b: 4, c: '', z: '9' })).toEqual({ type: 'pythag', inputs: { a: '3', b: '', c: '' } });
  });

  it('refuses unknown tools, impossible choices and missing choices', () => {
    expect(checkGuess('calculator', { expr: '2+2' })).toBeNull();
    expect(checkGuess('notATool', { eq: 'x = 1' })).toBeNull();
    expect(checkGuess('area', { shape: 'rhombus', s: '4' })).toBeNull();
    expect(checkGuess('area', { s: '4' })).toBeNull();
    expect(checkGuess('nuclearDecay', { el: 'Po', a: '210', type: 'gamma' })).toBeNull();
    expect(checkGuess('pointSlope', { x1: '1', y1: '2', m: '3' })).toBeNull();
  });

  it('clears numbers the problem never mentions, given the reading', () => {
    // "The next term" isn't term 5: the reader counted that out itself.
    expect(checkGuess('sequences', { terms: '3, 7, 11, 15', n: '5' }, 'Find the next term: 3, 7, 11, 15, ...')?.inputs).toEqual({ terms: '3, 7, 11, 15', n: '' });
    expect(checkGuess('sequences', { terms: '3, 7, 11, 15', n: '10' }, 'Find the 10th term of 3, 7, 11, 15')?.inputs.n).toBe('10');
    // A side worked out by Pythagoras goes; the read ones stay.
    expect(checkGuess('trig', { angle: '42', opp: '', adj: '12', hyp: '16.15' }, 'right angle at F, EF = 12, ∠E = 42°')?.inputs).toEqual({ angle: '42', opp: '', adj: '12', hyp: '' });
    // Written differently is still the same number.
    expect(checkGuess('quadratic', { eq: 'x^2 - 5x + 6 = 0' }, 'Solve x² − 5x + 6 = 0')?.inputs.eq).toBe('x^2 - 5x + 6 = 0');
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '-2', y1: '3', m: '1/2', x2: '', y2: '' }, 'slope ½ through (−2, 3.0)')?.inputs).toMatchObject({ x1: '-2', y1: '3', m: '1/2' });
    // Nothing read at all: no guess.
    expect(checkGuess('pythag', { a: '3', b: '4', c: '' }, 'a right triangle')).toBeNull();
  });

  it('refuses a guess with nothing to solve', () => {
    expect(checkGuess('area', { shape: 'circle', unit: 'cm' })).toBeNull();
    expect(checkGuess('stats', { list: '   ' })).toBeNull();
    expect(checkGuess('stats', null)).toBeNull();
  });
});

describe('handPickedInputs', () => {
  it('puts the text in a tool’s one text box, and opens anything else blank', () => {
    expect(handPickedInputs('standardToSlope', 'y = 2x + 1')).toEqual({ eq: 'y = 2x + 1' });
    expect(handPickedInputs('stats', '1, 2, 3')).toEqual({ list: '1, 2, 3' });
    expect(handPickedInputs('trig', 'In triangle EFD…')).toEqual({ angle: '', opp: '', adj: '', hyp: '' });
    expect(handPickedInputs('area', 'a shape')).toMatchObject({ shape: 'rectangle', l: '', r: '' });
  });
});

describe('isOwnExample', () => {
  it('spots UJI’s own grey examples read off a screenshot, however they’re spaced or punctuated', () => {
    expect(isOwnExample('3x + 4y = 12, or (2, 3) and (4, 7)')).toBe(true);
    expect(isOwnExample('3x+4y=12, or (2,3) and (4,7).')).toBe(true);
    expect(isOwnExample('Like 3x + 4y = 12, x^2 - 5x + 6 = 0, or mean of 3, 7, 9.')).toBe(true);
  });

  it('leaves real problems alone, even ones that match a single example', () => {
    expect(isOwnExample('3x + 4y = 12')).toBe(false);
    expect(isOwnExample('(2, 3) and (4, 7)')).toBe(false);
    expect(isOwnExample('')).toBe(false);
  });
});

describe('locateUncertain', () => {
  it('finds each quoted bit in the reading', () => {
    expect(locateUncertain('x^2 - 5x + 6 = 0', [{ snippet: '5x', note: 'could be Sx' }])).toEqual([{ start: 6, end: 8, note: 'could be Sx' }]);
  });

  it('lands a repeated bit on the next occurrence', () => {
    const spans = locateUncertain('3x + 3y = 3', [
      { snippet: '3', note: 'first' },
      { snippet: '3', note: 'second' },
    ]);
    expect(spans.map((s) => s.start)).toEqual([0, 5]);
  });

  it('drops long stretches, which are hedging rather than a misread character', () => {
    expect(locateUncertain('3x + 4y = 12, or (2, 3) and (4, 7)', [{ snippet: '3x + 4y = 12', note: 'could be more than one problem' }])).toEqual([]);
    expect(locateUncertain('y = sin(x)', [{ snippet: 'sin', note: 'could be sim' }])).toHaveLength(1);
  });

  it('still finds bits listed out of order, and drops ones that aren’t there', () => {
    const spans = locateUncertain('ab', [
      { snippet: 'b', note: '' },
      { snippet: 'a', note: '' },
      { snippet: 'q', note: '' },
      { snippet: '', note: '' },
    ]);
    expect(spans.map((s) => [s.start, s.end])).toEqual([
      [1, 2],
      [0, 1],
    ]);
  });
});
