import { describe, expect, it } from 'vitest';

// The store places windows in a viewport; a plain object is enough here.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { isPartyTime } = await import('./StickyNoteTool');

describe('the "party time!!" sticky note', () => {
  it('starts the party for "party time!!" anywhere in the note, any case, any spacing', () => {
    expect(isPartyTime('party time!!')).toBe(true);
    expect(isPartyTime('PARTY TIME!!!')).toBe(true);
    expect(isPartyTime('Party Time!!')).toBe(true);
    expect(isPartyTime("it's party   time !! yay")).toBe(true);
    expect(isPartyTime('partytime!!')).toBe(true);
  });

  it('needs both exclamation marks', () => {
    expect(isPartyTime('party time!')).toBe(false);
    expect(isPartyTime('party time')).toBe(false);
    expect(isPartyTime('')).toBe(false);
    expect(isPartyTime(undefined)).toBe(false);
  });
});
