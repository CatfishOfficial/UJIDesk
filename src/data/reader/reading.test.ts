import { describe, expect, it } from 'vitest';
import { zodTextFormat } from 'openai/helpers/zod';
import { ReadingSchema } from './schema';
import { EMPTY_READING, cleanValue, describe as say, factText, lettersOf, toReading, type Fact, type Reading } from './reading';
import { buildFigure, checkFigure, rightTriangles } from './figure';

const F = (kind: Fact['kind'], name: string, value = '', of = ''): Fact => ({ kind, name, of, value });
const read = (facts: Fact[], find: Reading['find'] = { what: '', name: '' }): Reading => ({ ...EMPTY_READING, facts, find });

describe('the reply’s schema', () => {
  it('fits OpenAI’s strict structured outputs: every property required, no unions, no number bounds', () => {
    const schema = zodTextFormat(ReadingSchema, 'reading').schema as Record<string, unknown>;
    const walk = (node: unknown, path: string) => {
      if (!node || typeof node !== 'object') return;
      const n = node as Record<string, unknown>;
      for (const bad of ['oneOf', 'anyOf', 'allOf', 'minimum', 'maximum', 'default']) expect(n[bad], `${path}.${bad}`).toBeUndefined();
      if (n.type === 'object') {
        expect(n.additionalProperties, path).toBe(false);
        expect([...(n.required as string[])].sort(), path).toEqual(Object.keys(n.properties as object).sort());
      }
      for (const [k, v] of Object.entries(n)) walk(v, `${path}.${k}`);
    };
    walk(schema, 'reading');
  });

  it('streams the words first', () => {
    expect(Object.keys(ReadingSchema.shape)[0]).toBe('problem');
  });
});

describe('toReading', () => {
  it('takes anything and never throws', () => {
    expect(toReading(null)).toEqual(EMPTY_READING);
    expect(toReading('junk')).toEqual(EMPTY_READING);
    expect(toReading({ problem: ' Find x. ', facts: [{ kind: 'side', name: 'AB', value: '5' }, { kind: 'bogus', name: 'Q' }, 7], others: 2.4, tool: 'notATool', find: { what: 'side', name: 'AB' } })).toEqual({
      ...EMPTY_READING,
      problem: 'Find x.',
      facts: [{ kind: 'side', name: 'AB', of: '', value: '5' }],
      others: 2,
      find: { what: 'side', name: 'AB' },
    });
  });
});

describe('names and values', () => {
  it('reads the letters out of however a part is named', () => {
    expect(lettersOf('m∠RWU')).toBe('RWU');
    expect(lettersOf('angle RWU')).toBe('RWU');
    expect(lettersOf('△RST')).toBe('RST');
    expect(lettersOf('segment B C')).toBe('BC');
  });

  it('cleans values the way the tools take them', () => {
    expect(cleanValue('98°')).toBe('98');
    expect(cleanValue('12 cm')).toBe('12');
    expect(cleanValue('2x + 3')).toBe('2x + 3');
    expect(cleanValue('−4.5')).toBe('-4.5');
    expect(cleanValue('?')).toBe('');
    expect(cleanValue('x')).toBe('x');
  });

  it('writes each fact as a short sentence', () => {
    expect(factText(F('shape', 'RST', 'triangle'))).toBe('Triangle RST.');
    expect(factText(F('angle', 'T', '98'))).toBe('m∠T = 98°.');
    expect(factText(F('angle', 'RWU', '2x + 5'))).toBe('m∠RWU = 2x + 5.');
    expect(factText(F('right', 'ADB'))).toBe('Right angle at D.');
    expect(factText(F('on', 'W', 'midpoint', 'RT'))).toBe('W is the midpoint of RT.');
    expect(factText(F('equal', 'MN, NO'))).toBe('MN ≅ NO.');
    expect(factText(F('equal', '∠M, ∠O'))).toBe('∠M ≅ ∠O.');
    expect(factText(F('point', 'A', '(1, -2)'))).toBe('A(1, -2).');
    expect(factText(F('exterior', 'ACD', '115', 'ABC'))).toBe('exterior angle at C = 115°.');
    expect(factText(F('side', 'BC', ''))).toBe('');
  });

  it('doesn’t repeat what the words already say', () => {
    const r = { ...read([F('side', 'BC', '18'), F('on', 'D', 'midpoint', 'AB')], { what: 'side', name: 'DE' }), problem: 'In triangle ABC, BC = 18. Find DE.' };
    expect(say(r)).toBe('In triangle ABC, BC = 18. Find DE. D is the midpoint of AB.');
    expect(say({ ...r, problem: '' })).toBe('BC = 18. D is the midpoint of AB. Find DE.');
    expect(say({ ...EMPTY_READING, problem: 'Find the area of the circle.', facts: [F('radius', '', '5')], find: { what: 'area', name: '' }, unit: 'cm' })).toBe('Find the area of the circle. radius = 5. Units: cm.');
  });
});

describe('the figure', () => {
  it('finds the right triangles a height makes', () => {
    const fig = buildFigure([F('shape', 'ABC', 'triangle'), F('on', 'D', '', 'BC'), F('right', 'D'), F('side', 'AD', '4')]);
    expect(rightTriangles(fig).map((t) => [...t].sort().join('')).sort()).toEqual(['ABD', 'ACD']);
  });

  it('a rectangle’s corners are square', () => {
    const fig = buildFigure([F('shape', 'ABCD', 'rectangle'), F('side', 'AC', '13')]);
    expect(rightTriangles(fig).map((t) => t[1]).sort()).toEqual(['B', 'D']);
  });
});

describe('checkFigure: what doesn’t add up', () => {
  const doubts = (facts: Fact[], find?: Reading['find']) => checkFigure(read(facts, find));

  it('angles that don’t make 180°', () => {
    expect(doubts([F('shape', 'ABC', 'triangle'), F('angle', 'A', '50'), F('angle', 'B', '60'), F('angle', 'C', '80')])).toEqual(['The angles of △ABC add up to 190°, not 180°.']);
    expect(doubts([F('shape', 'ABC', 'triangle'), F('angle', 'A', '100'), F('angle', 'B', '90')])).toEqual(['Two angles of △ABC already add up to 190°.']);
    expect(doubts([F('shape', 'ABC', 'triangle'), F('angle', 'A', '50'), F('angle', 'B', '60'), F('angle', 'C', '70')])).toEqual([]);
  });

  it('a hypotenuse that isn’t the longest side', () => {
    expect(doubts([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'AB', '5'), F('side', 'AC', '13')])[0]).toMatch(/across from the right angle, AB = 5, should be longer than AC = 13/);
  });

  it('a midpoint with unequal halves', () => {
    expect(doubts([F('on', 'D', 'midpoint', 'BC'), F('side', 'BD', '5'), F('side', 'DC', '7')])).toEqual(['D is the midpoint of BC, but its halves were read as 5 and 7.']);
  });

  it('an exterior angle no bigger than a remote one', () => {
    expect(doubts([F('shape', 'ABC', 'triangle'), F('exterior', 'ACD', '40', 'ABC'), F('angle', 'A', '50')])).toEqual(['The exterior angle at C (40°) should be bigger than ∠A (50°).']);
  });

  it('the part asked for, also read as given', () => {
    expect(doubts([F('side', 'DE', '9')], { what: 'side', name: 'ED' })).toEqual(["ED is what's asked, but it was also read as 9."]);
  });

  it('one segment read two ways', () => {
    expect(doubts([F('side', 'BC', '18'), F('side', 'CB', '16')])).toEqual(['BC is read as both 18 and 16.']);
  });
});
