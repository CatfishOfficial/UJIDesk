import { describe, expect, it } from 'vitest';
import { ALL_TOPICS, findsPerfectSetFish, generateSet, subjectStickersFor, unlimitedTotal, UNLIMITED_MIN, type SetResult } from './challenge';

describe('unlimited practice sets', () => {
  it('grow without changing the questions already dealt (the same seed deals the same order)', () => {
    for (const topic of ALL_TOPICS) {
      const short = generateSet(topic, 'regular', 3, 42);
      const long = generateSet(topic, 'regular', 12, 42);
      expect(long.slice(0, 3), topic).toEqual(short);
    }
  });

  const right: SetResult = { attempts: 1, topic: 'slope' };
  const perfect = (n: number) => Array.from({ length: n }, () => right);
  const earns = (n: number) => subjectStickersFor(perfect(n), false, unlimitedTotal(n));
  const findsFish = (n: number) => findsPerfectSetFish(perfect(n), false, unlimitedTotal(n));

  it(`earn stickers for a perfect run only once it's at least ${UNLIMITED_MIN} long`, () => {
    expect(earns(1)).toEqual([]);
    expect(earns(UNLIMITED_MIN - 1)).toEqual([]);
    expect(earns(UNLIMITED_MIN)).toEqual(['slope']);
    expect(earns(23)).toEqual(['slope']);
  });

  it('find the Perfect Set Fish for a perfect run of ten or more', () => {
    expect(findsFish(9)).toBe(false);
    expect(findsFish(10)).toBe(true);
    expect(findsFish(31)).toBe(true);
    expect(findsPerfectSetFish([...perfect(14), { ...right, attempts: 2 }], false, unlimitedTotal(15))).toBe(false);
  });
});
