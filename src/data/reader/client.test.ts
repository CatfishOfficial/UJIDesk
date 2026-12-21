import { describe, expect, it } from 'vitest';
import { EMPTY_READING, type Fact, type Reading } from './reading';
import { NO_FIT, asksWhichOne, better, doubtsFor, guessOf, needsSecondLook, opensStraightAway, readingFrom, resultFrom, resultFromWords } from './client';

const F = (kind: Fact['kind'], name: string, value = '', of = ''): Fact => ({ kind, name, of, value });
const read = (facts: Fact[], find: Reading['find'], problem = '', extra: Partial<Reading> = {}): Reading => ({ ...EMPTY_READING, problem, facts, find, ...extra });

// A right triangle read right (a leg of 8, the hypotenuse 12), and one whose hypotenuse is shorter than a leg.
const right = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'AC', '8'), F('side', 'BC', 'x'), F('side', 'AB', '12')], { what: 'value', name: 'x' }, 'Solve for x.');
const impossible = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'AC', '13'), F('side', 'BC', 'x'), F('side', 'AB', '5')], { what: 'value', name: 'x' }, 'Solve for x.');
// Facts that fit no shape tool: two points and nothing asked.
const stray = read([F('point', 'A', '(1, 2)')], { what: '', name: '' });

describe('the import window’s side of a read', () => {
  it('a finished reply becomes a routed reading', () => {
    const r = resultFrom({ type: 'done', reading: right, model: 'gpt-6.1-terra' }, 'quick', 'pythag');
    expect(r).toMatchObject({ tier: 'quick', model: 'gpt-6.1-terra', stopped: false, route: { type: 'pythag', sure: true } });
    expect(opensStraightAway(r!)).toBe(true);
    expect(guessOf(r!.route!)).toEqual({ type: 'pythag', inputs: r!.route!.inputs });
  });

  it('a reply cut short is never opened straight away', () => {
    const r = resultFrom({ type: 'done', reading: right, partial: true }, 'quick')!;
    expect(r.route?.sure).toBe(true);
    expect(r.stopped).toBe(true);
    expect(opensStraightAway(r)).toBe(false);
  });

  it('a reply from before readings still has its words', () => {
    expect(readingFrom({ type: 'done', text: ' Solve 2x + 3 = 7 ', structured: null })).toEqual({ ...EMPTY_READING, problem: 'Solve 2x + 3 = 7' });
    expect(readingFrom({ type: 'done', text: '', notMath: true })).toEqual({ ...EMPTY_READING, notMath: true });
    expect(readingFrom({ type: 'done' })).toBeNull();
    // Junk in the reading is dropped, not trusted.
    expect(readingFrom({ reading: { problem: 'x', facts: [{ kind: 'nonsense' }], others: -3 } })).toMatchObject({ problem: 'x', facts: [], others: 0 });
  });

  it('words that streamed in before a read broke off are kept', () => {
    expect(resultFromWords('  Solve 2x + 3 = 7', 'careful')).toMatchObject({ reading: { problem: 'Solve 2x + 3 = 7' }, tier: 'careful', stopped: true, route: { type: 'linearEq' } });
    expect(resultFromWords('   ', 'quick')).toBeNull();
  });

  it('a quick read with doubts gets a second look, told what was off', () => {
    const r = resultFrom({ reading: impossible }, 'quick')!;
    expect(r.route?.doubts.length).toBeGreaterThan(0);
    expect(needsSecondLook(r)).toBe(true);
    expect(doubtsFor(r)).toEqual(r.route!.doubts);
    // The careful reader's own doubts end it there.
    expect(needsSecondLook({ ...r, tier: 'careful' })).toBe(false);
  });

  it('so does a figure that fits no tool, but not plain words', () => {
    const r = resultFrom({ reading: stray }, 'quick')!;
    expect(r.route).toBeNull();
    expect(needsSecondLook(r)).toBe(true);
    expect(doubtsFor(r)).toEqual([NO_FIT]);
    const words = resultFrom({ reading: read([], { what: '', name: '' }, 'Tell me a joke') }, 'quick')!;
    expect(words.route).toBeNull();
    expect(needsSecondLook(words)).toBe(false);
    expect(needsSecondLook(resultFrom({ reading: right }, 'quick')!)).toBe(false);
  });

  it('a worksheet asks which problem, unless one is circled', () => {
    expect(asksWhichOne(resultFrom({ reading: { ...right, others: 3 } }, 'quick')!)).toBe(true);
    expect(asksWhichOne(resultFrom({ reading: { ...right, others: 3, marked: true } }, 'quick')!)).toBe(false);
    expect(asksWhichOne(resultFrom({ reading: right }, 'quick')!)).toBe(false);
  });

  it('after a second look, the careful reading shows unless only the quick one fits a tool', () => {
    const quick = resultFrom({ reading: impossible }, 'quick')!;
    const fits = resultFrom({ reading: right }, 'careful')!;
    const lost = resultFrom({ reading: stray }, 'careful')!;
    expect(better(quick, fits)).toBe(fits);
    expect(better(quick, lost)).toBe(quick);
    const nowhere = resultFrom({ reading: stray }, 'quick')!;
    expect(better(nowhere, lost)).toBe(lost);
  });

  it('a guess carries the setup and the fields to fill in by hand', () => {
    const route = { type: 'linearEq' as const, inputs: { equation: '2x + 3 = 7' }, from: 'tool' as const, doubts: [], emptied: ['equation'], setup: 'x is the number of tickets', sure: false };
    expect(guessOf(route)).toEqual({ type: 'linearEq', inputs: { equation: '2x + 3 = 7' }, setup: 'x is the number of tickets', unsure: ['equation'] });
  });
});
