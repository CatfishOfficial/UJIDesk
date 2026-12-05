import { describe, expect, it } from 'vitest';
import { FISH, visibleFish } from '../data/fish';
import { CATCHABLE, fishPool } from '../game/ship';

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
    expect(visibleFish([]).length).toBe(FISH.length - 1);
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
