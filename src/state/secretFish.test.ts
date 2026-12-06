import { describe, expect, it } from 'vitest';
import { FISH, visibleFish } from '../data/fish';
import { CATCHABLE, fishPool, isInsomniacHour } from '../game/ship';
import { findsPerfectSetFish, type SetResult } from '../math/challenge';

// The store places windows in a viewport; a plain object is enough here.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { initialProgress, useWorkspace } = await import('./store');

describe('the Squished Fish (the backpack easter egg)', () => {
  it('never bites on da Ship', () => {
    expect(CATCHABLE.some((f) => f.secret)).toBe(false);
    expect([...fishPool('day'), ...fishPool('night')].some((f) => f.id === 'squished')).toBe(false);
  });

  it('stays out of the lists until it’s found', () => {
    expect(visibleFish([]).some((f) => f.id === 'squished')).toBe(false);
    expect(visibleFish([]).length).toBe(FISH.filter((f) => !f.secret).length);
    expect(visibleFish(['squished']).some((f) => f.id === 'squished')).toBe(true);
  });

  it('is found, not caught: no catch, no tokens, and only secret fish', () => {
    useWorkspace.setState({ progress: initialProgress });
    const ws = useWorkspace.getState();
    expect(ws.findSecretFish('performative')).toBe(false);
    expect(ws.findSecretFish('squished')).toBe(true);
    expect(ws.findSecretFish('squished')).toBe(false);
    const p = useWorkspace.getState().progress;
    expect(p.fishOwned).toEqual(['squished']);
    expect(p.catches.squished).toBeUndefined();
    expect(p.tokens).toBe(initialProgress.tokens);
    expect(p.fishSelected).toBe('squished');
  });
});

describe('the Perfect Set and Insomniac Fish (found, not caught)', () => {
  const right: SetResult = { attempts: 1, topic: 'slope' };
  const ten = Array.from({ length: 10 }, () => right);

  it('are secret, and never bite on da Ship', () => {
    for (const id of ['perfectset', 'insomniac']) {
      expect(FISH.find((f) => f.id === id)?.secret).toBe(true);
      expect([...fishPool('day'), ...fishPool('night')].some((f) => f.id === id)).toBe(false);
    }
  });

  it('finds the Perfect Set Fish only for ten first tries out of ten, from generated practice', () => {
    expect(findsPerfectSetFish(ten, false, 10)).toBe(true);
    expect(findsPerfectSetFish(ten.slice(0, 5), false, 5)).toBe(false);
    expect(findsPerfectSetFish(ten, true, 10)).toBe(false);
    expect(findsPerfectSetFish(ten.slice(0, 9), false, 10)).toBe(false);
    expect(findsPerfectSetFish([...ten.slice(0, 9), { ...right, attempts: 2 }], false, 10)).toBe(false);
    expect(findsPerfectSetFish([...ten.slice(0, 9), { ...right, revealed: true }], false, 10)).toBe(false);
    expect(findsPerfectSetFish([...ten.slice(0, 9), { skipped: true, topic: 'slope' }], false, 10)).toBe(false);
  });

  it('finds the Insomniac Fish from 2:00 to 3:59 AM only', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 6, h, m);
    expect(isInsomniacHour(at(1, 59))).toBe(false);
    expect(isInsomniacHour(at(2))).toBe(true);
    expect(isInsomniacHour(at(3, 59))).toBe(true);
    expect(isInsomniacHour(at(4))).toBe(false);
    expect(isInsomniacHour(at(14, 30))).toBe(false);
  });
});
