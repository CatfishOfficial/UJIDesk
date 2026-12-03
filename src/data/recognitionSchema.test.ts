import { describe, expect, it } from 'vitest';
import { RECOGNIZABLE_TOOLS, checkGuess, handPickedInputs, isOwnExample, locateUncertain, settleGuess } from './recognitionSchema';
import { TOOLS } from './tools';
import { SHAPES, UNITS } from '../math/geometry';
import { DECAY } from '../science/decay';
import { detectProblem } from '../math/detect';
import { MID_MODES } from '../math/midsegment';
import { PYTHAG_EMPTY, PY_FORMS, PY_LINKS, PY_MODES } from '../math/pythagMulti';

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
    expect(tool('pythag').spec.mode.options).toEqual([...PY_MODES]);
    expect(tool('pythag').spec.link.options).toEqual([...PY_LINKS]);
    expect(tool('pythag').spec.form.options).toEqual([...PY_FORMS]);
    expect([...tool('pythag').fields].sort()).toEqual(Object.keys(PYTHAG_EMPTY).sort());
  });

  it('takes a multi-step Pythagorean guess, leaving the shared side for the tool', () => {
    // Lesson 5.4, Try It 3: legs 8 and 6, then that hypotenuse and 9 are legs of the next triangle.
    const reading = 'Solve for x to the nearest tenth. Right angle between 8 and 6. Right angle between 9 and the shared side.';
    const g = checkGuess('pythag', { mode: 'two', form: 'tenth', a: '8', b: '6', c: '', link: 'a', a2: '', b2: '9', c2: '' }, reading);
    expect(g?.inputs).toMatchObject({ mode: 'two', form: 'tenth', a: '8', b: '6', c: '', link: 'a', b2: '9', h1: '' });
    // The shared side worked out (10) isn't in the problem, so it goes.
    expect(checkGuess('pythag', { mode: 'two', form: 'tenth', a: '8', b: '6', c: '10', link: 'a', b2: '9' }, reading)?.inputs.c).toBe('');
    // A right trapezoid: 11 and 5 standing on 8.
    expect(checkGuess('pythag', { mode: 'trap', form: '', h1: '11', h2: '5', w: '8', s: '', link: '' }, 'Solve for x. 11. 5. 8. Right angle between 11 and 8. Right angle between 5 and 8.')?.inputs).toMatchObject({ mode: 'trap', h1: '11', h2: '5', w: '8' });
    // No shape picked: no guess.
    expect(checkGuess('pythag', { a: '3', b: '4' })).toBeNull();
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
    expect(checkGuess('pythag', { mode: 'one', a: ' 3 ', b: 4, c: '', z: '9' })).toEqual({ type: 'pythag', inputs: { ...PYTHAG_EMPTY, a: '3' } });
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
    expect(checkGuess('pythag', { mode: 'one', a: '3', b: '4', c: '' }, 'a right triangle')).toBeNull();
  });

  it('lets a word problem be set up, but still not solved', () => {
    const ladder = 'A ladder is placed against a wall. The foot of the ladder is 3 feet away from the wall and the top of the ladder touches the wall at a point 15 feet off the ground. What is the slope of the ladder?';
    // Its foot at (0, 0): a 0 the story implies, not one the reader made up.
    expect(checkGuess('slopeFromPoints', { x1: '0', y1: '0', x2: '3', y2: '15' }, ladder)?.inputs).toEqual({ x1: '0', y1: '0', x2: '3', y2: '15' });
    // But a slope it worked out (5) is still thrown away.
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '0', y1: '0', m: '5', x2: '', y2: '' }, ladder)?.inputs.m).toBe('');
    // A fee plus a rate per mile, a percent and "twice": the story's own numbers, in the tool's form.
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '0', y1: '25', m: '0.15', x2: '', y2: '' }, 'A taxi charges $25 plus $0.15 per mile. Write an equation for the cost.')?.inputs).toMatchObject({ x1: '0', y1: '25', m: '0.15' });
    expect(checkGuess('pointSlope', { mode: 'slope', x1: '0', y1: '200', m: '0.08', x2: '', y2: '' }, 'You start with $200 and earn 8% interest each year as a simple rate.')?.inputs.m).toBe('0.08');
    expect(checkGuess('systems', { eq1: 'x + y = 30', eq2: 'x = 2y' }, 'Two numbers add to 30. One is twice the other. Find them.')?.inputs).toEqual({ eq1: 'x + y = 30', eq2: 'x = 2y' });
    // The 2 in x^2 is the form, not a value.
    expect(checkGuess('quadratic', { eq: 'x^2 + 3x = 40' }, 'A rectangle is 3 cm longer than it is wide. Its area is 40 cm². Find the width.')?.inputs.eq).toBe('x^2 + 3x = 40');
    expect(checkGuess('quadratic', { eq: 'x(x + 3) = 40' }, 'A rectangle is 3 m longer than it is wide, with area 40 square meters.')?.inputs.eq).toBe('x(x + 3) = 40');
    // A sequence written out from its start and step; one that doesn't follow the story goes.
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

describe('settleGuess: open the tool straight away, or check first', () => {
  const ladder = 'A ladder is placed against a wall. The foot of the ladder is 3 feet away from the wall and the top touches it 15 feet up. What is the slope of the ladder?';
  const guess = { type: 'slopeFromPoints', inputs: { x1: '0', y1: '0', x2: '3', y2: '15' }, setup: ' The ladder runs from (0, 0) to (3, 15). ' };

  it('is sure when every number checks out and nothing in the reading is unclear', () => {
    const s = settleGuess(guess, ladder, 0);
    expect(s.sure).toBe(true);
    expect(s.guess).toEqual({ type: 'slopeFromPoints', inputs: { x1: '0', y1: '0', x2: '3', y2: '15' }, setup: 'The ladder runs from (0, 0) to (3, 15).' });
  });

  it('asks first when a character in the reading is unclear', () => {
    expect(settleGuess(guess, ladder, 1).sure).toBe(false);
  });

  it('asks first, naming the field, when a number had to be thrown away', () => {
    const s = settleGuess({ ...guess, inputs: { ...guess.inputs, y2: '16' } }, ladder, 0);
    expect(s.sure).toBe(false);
    expect(s.guess?.inputs.y2).toBe('');
    expect(s.guess?.unsure).toEqual(['y2']);
    // The browser re-settles what the server sent: the server's doubts carry over, even though the field already reads blank.
    expect(settleGuess(s.guess, ladder, 0)).toMatchObject({ sure: false, guess: { unsure: ['y2'] } });
  });

  it('a field the reader left blank on purpose (the unknown) is no doubt', () => {
    const s = settleGuess({ type: 'pythag', inputs: { mode: 'one', a: '6', b: '', c: '10' } }, 'A 10 ft ladder leans on a wall with its foot 6 ft out. How high does it reach?', 0);
    expect(s).toEqual({ sure: true, guess: { type: 'pythag', inputs: { ...PYTHAG_EMPTY, a: '6', c: '10' } } });
  });

  it('no guess, or nothing worth opening, is never sure', () => {
    expect(settleGuess(null, ladder, 0)).toEqual({ guess: null, sure: false });
    expect(settleGuess({ type: 'notATool', inputs: {} }, ladder, 0)).toEqual({ guess: null, sure: false });
    // Doubts about fields the tool doesn't have are ignored.
    expect(settleGuess({ ...guess, unsure: ['zz', 7] }, ladder, 0).sure).toBe(true);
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
