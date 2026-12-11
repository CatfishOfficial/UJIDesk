import { describe, expect, it } from 'vitest';
import { LATEST_UPDATE, UPDATES, launchNotice, unseenUpdates, updateDate } from './updates';

describe('the update log', () => {
  it('has unique ids and real dates, newest first', () => {
    expect(new Set(UPDATES.map((u) => u.id)).size).toBe(UPDATES.length);
    for (const u of UPDATES) {
      expect(u.date, u.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(u.date)), u.id).toBe(false);
      expect(u.id.startsWith(u.date), u.id).toBe(true);
    }
    for (let i = 1; i < UPDATES.length; i++) expect(UPDATES[i - 1].id > UPDATES[i].id, UPDATES[i].id).toBe(true);
    expect(LATEST_UPDATE).toBe(UPDATES[0].id);
  });

  it('keeps entries short enough to read in the backpack', () => {
    for (const u of UPDATES) {
      expect(u.title.length, u.title).toBeLessThanOrEqual(32);
      expect(u.items.length, u.title).toBeGreaterThanOrEqual(1);
      expect(u.items.length, u.title).toBeLessThanOrEqual(6);
      for (const t of u.items) expect(t.length, t).toBeLessThanOrEqual(160);
    }
  });

  it('knows what is new since the last one seen', () => {
    expect(unseenUpdates(null)).toEqual([UPDATES[0]]);
    expect(unseenUpdates(undefined)).toEqual([UPDATES[0]]);
    expect(unseenUpdates(LATEST_UPDATE)).toEqual([]);
    expect(unseenUpdates(UPDATES[2].id)).toEqual(UPDATES.slice(0, 2));
    // An id from a newer build (another device ahead of this one) means nothing is new.
    expect(unseenUpdates('9999-12-31')).toEqual([]);
  });

  it('shows one notice as UJI opens: nothing on the first visit, then the card after an update, else a tip', () => {
    expect(launchNotice({ seenWelcome: false, lastSeenUpdate: null })).toBe('none');
    expect(launchNotice({ seenWelcome: true, lastSeenUpdate: null })).toBe('whatsNew');
    expect(launchNotice({ seenWelcome: true })).toBe('whatsNew');
    expect(launchNotice({ seenWelcome: true, lastSeenUpdate: UPDATES[1].id })).toBe('whatsNew');
    expect(launchNotice({ seenWelcome: true, lastSeenUpdate: LATEST_UPDATE })).toBe('tip');
  });

  it('writes dates short, with the year only when it isn’t this year', () => {
    const now = new Date(2026, 11, 11);
    expect(updateDate('2026-12-10', now)).toBe('Dec 10');
    expect(updateDate('2026-01-02', now)).toBe('Jan 2');
    expect(updateDate('2025-10-15', now)).toBe('Oct 15, 2025');
  });
});
