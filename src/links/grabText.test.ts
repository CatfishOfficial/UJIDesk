import { describe, expect, it } from 'vitest';
import { besideWord } from './grab';
import { canGrab, readGrab, splitAnswer } from './grabText';

describe('picking up a value', () => {
  it('reads the number, its unit and its name', () => {
    expect(readGrab('v = 980 m/s')).toEqual({ name: 'v', say: '980 m/s', value: 980, unit: 'm/s' });
    expect(readGrab('S = 9π ≈ 28.27')).toEqual({ name: 'S', say: '28.27', value: 28.27 });
    expect(readGrab('[A] ≈ 0.2943')).toMatchObject({ name: '[A]', value: 0.2943 });
    expect(readGrab('log₅(40) ≈ 2.292')).toMatchObject({ value: 2.292 });
    expect(readGrab('36.9°')).toMatchObject({ value: 36.9, unit: '°' });
    expect(readGrab('1/2 + 1/3 = 5/6')).toMatchObject({ say: '5/6', value: 5 / 6 });
  });
  it('keeps an equation or a range whole', () => {
    for (const t of ['y = 2x + 3', 'x²/9 + y²/4 = 1', '3x = 12', '−2 < x ≤ 3', "f'(x) = 2x"]) expect(readGrab(t), t).toEqual({ say: t });
  });
  it('gives each of several answers on its own', () => {
    expect(splitAnswer('x = -7  "or"  x = {4/3}').map((p) => [p.read.say, p.read.name, p.sep])).toEqual([['-7', 'x', 'or'], ['4/3', 'x', '']]);
    expect(splitAnswer('x = -2  or  x = 3').map((p) => [p.m, p.read.say, p.read.name, p.sep])).toEqual([['x = -2', '-2', 'x', 'or'], ['x = 3', '3', 'x', '']]);
    expect(splitAnswer('x = 2  "and"  y = 3').map((p) => [p.read.say, p.read.name, p.sep])).toEqual([['2', 'x', 'and'], ['3', 'y', '']]);
    expect(splitAnswer('C = 30°  "or"  150°').map((p) => p.read.name)).toEqual(['C', 'C']);
    expect(splitAnswer('v_x = 12 m/s,  v_y = 5 m/s').map((p) => [p.read.say, p.sep])).toEqual([['12 m/s', ','], ['5 m/s', '']]);
  });
  it('never splits a word it is dropped on', () => {
    expect(besideWord('We went fast', 4)).toBe(3);
    expect(besideWord('We went fast', 6)).toBe(7);
    expect(besideWord('We went fast', 7)).toBe(7);
    expect(besideWord('', 0)).toBe(0);
  });
  it('leaves sentences alone', () => {
    expect(canGrab(readGrab('Not enough to say'))).toBe(false);
    expect(canGrab(readGrab('y = 2x + 3'))).toBe(true);
    expect(canGrab(readGrab('(x + y)(a + b)'))).toBe(true);
    expect(canGrab(readGrab('Yes (it does)'))).toBe(false);
  });
});
