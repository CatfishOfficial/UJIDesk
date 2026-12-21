import { describe, expect, it } from 'vitest';
import { MODEL_TOOLS, RECOGNIZABLE_TOOLS, SHAPE_OPTIONS, UNIT_OPTIONS } from './tools';
import { checkGuess, guessFromFields, handPickedInputs, isOwnExample, locateUncertain } from './check';
import { TOOLS } from '../tools';
import { SHAPES, UNITS } from '../../math/geometry';
import { DECAY } from '../../science/decay';
import { detectProblem } from '../../math/detect';
import { MID_MODES } from '../../math/midsegment';
import { ISO_MARKS } from '../../math/isosceles';
import { PYTHAG_EMPTY, PY_FORMS, PY_LINKS, PY_MODES } from '../../math/pythagMulti';

const tool = (type: string) => RECOGNIZABLE_TOOLS.find((t) => t.type === type)!;

describe('the tools a photo can open', () => {
  it('describe exactly the fields each tool has, no more and no fewer', () => {
    for (const t of RECOGNIZABLE_TOOLS) {
      expect(Object.keys(t.spec).sort(), t.type).toEqual([...t.fields].sort());
      expect(t.fields.length, t.type).toBeGreaterThan(0);
    }
  });

  it('offer exactly the choices the tools accept', () => {
    expect(tool('area').spec.shape.options).toEqual(SHAPES.map((s) => s.id));
    expect([...SHAPE_OPTIONS]).toEqual(SHAPES.map((s) => s.id));
    expect([...UNIT_OPTIONS]).toEqual([...UNITS]);
    expect(tool('nuclearDecay').spec.type.options).toEqual(Object.keys(DECAY));
    expect(tool('midsegment').spec.mode.options).toEqual([...MID_MODES]);
    expect(tool('isosceles').spec.marked.options).toEqual([...ISO_MARKS]);
    expect(tool('pythag').spec.mode.options).toEqual([...PY_MODES]);
    expect(tool('pythag').spec.link.options).toEqual([...PY_LINKS]);
    expect(tool('pythag').spec.form.options).toEqual([...PY_FORMS]);
    expect([...tool('pythag').fields].sort()).toEqual(Object.keys(PYTHAG_EMPTY).sort());
  });

  it('start each tool on one of its own choices (or blank)', () => {
    for (const t of RECOGNIZABLE_TOOLS) {
      const start = (TOOLS[t.type].initialData() as { inputs: Record<string, string> }).inputs;
      for (const f of t.fields) {
        const options = t.spec[f].options;
        if (options && start[f]) expect(options, `${t.type}.${f}`).toContain(start[f]);
      }
    }
  });

  it('let the model name only the eleven tools with no figure, each with a guide to every field', () => {
    expect(MODEL_TOOLS.map((t) => t.type).sort()).toEqual(['electronConfig', 'factoring', 'linearEq', 'nuclearDecay', 'pointSlope', 'quadratic', 'sequences', 'slopeFromPoints', 'standardToSlope', 'stats', 'systems']);
    for (const t of MODEL_TOOLS) for (const f of t.fields) expect(t.spec[f].hint, `${t.type}.${f}`).toBeTruthy();
  });

  it('give examples that the typed-problem router sends to the same tool', () => {
    for (const t of RECOGNIZABLE_TOOLS) expect(detectProblem(t.example)?.type, t.example).toBe(t.type);
  });
});

describe('checkGuess', () => {
  it('passes a good guess through with every field present', () => {
    expect(checkGuess('slopeFromPoints', { x1: '2', y1: '3', x2: '4', y2: '7' })).toEqual({ type: 'slopeFromPoints', inputs: { x1: '2', y1: '3', x2: '4', y2: '7' }, emptied: [] });
    expect(checkGuess('area', { shape: 'circle', unit: 'cm', r: '5' })?.inputs).toMatchObject({ shape: 'circle', unit: 'cm', r: '5', l: '', b1: '' });
  });

  it('drops invented fields, trims, and treats non-strings as blank', () => {
    expect(checkGuess('pythag', { mode: 'one', a: ' 3 ', b: 4, c: '', z: '9' })?.inputs).toEqual({ ...PYTHAG_EMPTY, a: '3' });
  });

  it('refuses unknown tools, impossible choices and missing choices', () => {
    expect(checkGuess('calculator', { expr: '2+2' })).toBeNull();
    expect(checkGuess('notATool', { eq: 'x = 1' })).toBeNull();
    expect(checkGuess('area', { shape: 'rhombus', s: '4' })).toBeNull();
    expect(checkGuess('area', { s: '4' })).toBeNull();
    expect(checkGuess('nuclearDecay', { el: 'Po', a: '210', type: 'gamma' })).toBeNull();
    expect(checkGuess('pointSlope', { x1: '1', y1: '2', m: '3' })).toBeNull();
  });

  it('clears numbers the problem never mentions, and lists them', () => {
    // "The next term" isn't term 5: the reader counted that out itself.
    expect(checkGuess('sequences', { terms: '3, 7, 11, 15', n: '5' }, 'Find the next term: 3, 7, 11, 15, ...')).toEqual({ type: 'sequences', inputs: { terms: '3, 7, 11, 15', n: '' }, emptied: ['n'] });
    expect(checkGuess('sequences', { terms: '3, 7, 11, 15', n: '10' }, 'Find the 10th term of 3, 7, 11, 15')?.inputs.n).toBe('10');
    // Written differently is still the same number.
    expect(checkGuess('quadratic', { eq: 'x^2 - 5x + 6 = 0' }, 'Solve x² − 5x + 6 = 0')?.inputs.eq).toBe('x^2 - 5x + 6 = 0');
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '-2', y1: '3', m: '1/2', x2: '', y2: '' }, 'slope ½ through (−2, 3.0)')?.inputs).toMatchObject({ x1: '-2', y1: '3', m: '1/2' });
  });

  it('lets a word problem be set up, but still not solved', () => {
    const ladder = 'A ladder is placed against a wall. The foot of the ladder is 3 feet away from the wall and the top of the ladder touches the wall at a point 15 feet off the ground. What is the slope of the ladder?';
    expect(checkGuess('slopeFromPoints', { x1: '0', y1: '0', x2: '3', y2: '15' }, ladder)?.inputs).toEqual({ x1: '0', y1: '0', x2: '3', y2: '15' });
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '0', y1: '0', m: '5', x2: '', y2: '' }, ladder)?.inputs.m).toBe('');
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '0', y1: '25', m: '0.15', x2: '', y2: '' }, 'A taxi charges $25 plus $0.15 per mile. Write an equation for the cost.')?.inputs).toMatchObject({ x1: '0', y1: '25', m: '0.15' });
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '0', y1: '200', m: '0.08', x2: '', y2: '' }, 'You start with $200 and earn 8% interest each year as a simple rate.')?.inputs.m).toBe('0.08');
    expect(checkGuess('systems', { eq1: 'x + y = 30', eq2: 'x = 2y' }, 'Two numbers add to 30. One is twice the other. Find them.')?.inputs).toEqual({ eq1: 'x + y = 30', eq2: 'x = 2y' });
    expect(checkGuess('quadratic', { eq: 'x^2 + 3x = 40' }, 'A rectangle is 3 cm longer than it is wide. Its area is 40 cm². Find the width.')?.inputs.eq).toBe('x^2 + 3x = 40');
    const seats = 'A theater has 20 seats in the first row and 2 more seats in each row after that. How many seats are in row 15?';
    expect(checkGuess('sequences', { terms: '20, 22, 24', n: '15' }, seats)?.inputs).toEqual({ terms: '20, 22, 24', n: '15' });
    expect(checkGuess('sequences', { terms: '20, 23, 26', n: '15' }, seats)?.inputs.terms).toBe('');
    expect(checkGuess('sequences', { terms: '5, 10, 20', n: '6' }, 'A culture starts with 5 cells and doubles every hour. How many after the 6th hour?')?.inputs.terms).toBe('5, 10, 20');
    expect(checkGuess('sequences', { terms: '1000, 1050, 1102.5', n: '' }, 'A town of 1000 people grows 5% each year.')?.inputs.terms).toBe('1000, 1050, 1102.5');
  });

  it('refuses a guess with nothing to solve', () => {
    expect(checkGuess('area', { shape: 'circle', unit: 'cm' })).toBeNull();
    expect(checkGuess('stats', { list: '   ' })).toBeNull();
    expect(checkGuess('stats', null)).toBeNull();
  });
});

describe('guessFromFields', () => {
  it('matches field names in any case, first value wins', () => {
    expect(guessFromFields('pointSlope', [{ name: 'MODE', value: 'slope' }, { name: 'x1', value: '2' }, { name: 'x1', value: '9' }, { name: 'zz', value: '1' }, 'junk'])).toEqual({ type: 'pointSlope', inputs: { mode: 'slope', x1: '2' } });
  });

  it('only for the tools the model may name', () => {
    expect(guessFromFields('pythag', [{ name: 'a', value: '3' }])).toBeNull();
    expect(guessFromFields('', [])).toBeNull();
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
  it('finds each quoted bit, a repeated bit on the next occurrence', () => {
    expect(locateUncertain('x^2 - 5x + 6 = 0', [{ snippet: '5x', note: 'could be Sx' }])).toEqual([{ start: 6, end: 8, note: 'could be Sx' }]);
    const spans = locateUncertain('3x + 3y = 3', [
      { snippet: '3', note: 'first' },
      { snippet: '3', note: 'second' },
    ]);
    expect(spans.map((s) => s.start)).toEqual([0, 5]);
  });

  it('drops long stretches and bits that aren’t there', () => {
    expect(locateUncertain('3x + 4y = 12, or (2, 3) and (4, 7)', [{ snippet: '3x + 4y = 12', note: 'more than one problem' }])).toEqual([]);
    expect(locateUncertain('ab', [{ snippet: 'q', note: '' }, { snippet: '', note: '' }])).toEqual([]);
  });
});
