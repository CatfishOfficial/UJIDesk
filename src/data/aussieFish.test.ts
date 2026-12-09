import { afterEach, describe, expect, it, vi } from 'vitest';
import { FISH_BY_ID } from './fish';
import { fishPool } from '../game/ship';

// A stand-in window whose timers look up the global ones on each call, so fake timers reach them.
(globalThis as { window?: unknown }).window ??= {
  innerWidth: 1280,
  innerHeight: 800,
  setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms),
  clearTimeout: (id?: number) => clearTimeout(id),
};
const { useUI } = await import('../state/ui');

describe('the Australian Fish', () => {
  afterEach(() => vi.useRealTimers());

  it('is a legendary that bites at night, swims upside down, and turns the desk over', () => {
    const f = FISH_BY_ID.aussie;
    expect(f.rarity).toBe('legendary');
    expect(f.secret).toBeUndefined();
    expect(fishPool('night').some((x) => x.id === 'aussie')).toBe(true);
    expect(fishPool('day').some((x) => x.id === 'aussie')).toBe(false);
    expect(f.behavior).toMatchObject({ look: 'upsidedown', click: 'downunder' });
  });

  it('keeps the desk upside down for a while, and a second click restarts the wait', () => {
    vi.useFakeTimers();
    const ui = useUI.getState();
    ui.flipScreen(5000);
    expect(useUI.getState().downUnder).toBe(true);
    vi.advanceTimersByTime(4000);
    ui.flipScreen(5000);
    vi.advanceTimersByTime(4000);
    expect(useUI.getState().downUnder).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(useUI.getState().downUnder).toBe(false);
  });
});
