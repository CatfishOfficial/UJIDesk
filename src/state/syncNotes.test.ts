import { describe, expect, it } from 'vitest';

// sync.ts pulls in the store, which places windows in a viewport.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };

const { toNote, toNoteRow } = await import('./sync');

const row = (body: Record<string, unknown> | null) => ({ id: 'n1', name: 'Hello', body: body as never, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-02T00:00:00.000Z' });

describe('notes going to and from the account', () => {
  it('round-trips a plain page', () => {
    const n = toNote(row({ text: 'x = 2', strokes: [], size: { w: 400, h: 300 } }));
    expect(n).toMatchObject({ text: 'x = 2', strokes: [], size: { w: 400, h: 300 } });
    expect(n.extra).toBeUndefined();
    expect(toNoteRow('u1', n).body).toEqual({ text: 'x = 2', strokes: [], size: { w: 400, h: 300 } });
  });

  it('keeps parts of a page it doesn’t know about (a newer UJI’s code), so re-saving never drops them', () => {
    const n = toNote(row({ text: '', strokes: [], size: { w: 400, h: 300 }, code: 'print("hi")', lang: 'python' }));
    expect(n.extra).toEqual({ code: 'print("hi")', lang: 'python' });
    const back = toNoteRow('u1', { ...n, text: 'edited here' }).body;
    expect(back).toEqual({ code: 'print("hi")', lang: 'python', text: 'edited here', strokes: [], size: { w: 400, h: 300 } });
  });

  it('fills in an empty body', () => {
    expect(toNote(row(null))).toMatchObject({ text: '', strokes: [], size: { w: 380, h: 300 } });
  });
});
