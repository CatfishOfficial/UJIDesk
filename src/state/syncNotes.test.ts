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

  it('keeps parts of a page it doesn’t know about, so re-saving never drops them', () => {
    const n = toNote(row({ text: '', strokes: [], size: { w: 400, h: 300 }, tables: [1, 2], code: 'x', lang: 'lua' }));
    expect(n.extra).toEqual({ tables: [1, 2], code: 'x', lang: 'lua' });
    expect(n.code).toBeUndefined();
    const back = toNoteRow('u1', { ...n, text: 'edited here' }).body;
    expect(back).toEqual({ tables: [1, 2], code: 'x', lang: 'lua', text: 'edited here', strokes: [], size: { w: 400, h: 300 } });
  });

  it('round-trips a Python script', () => {
    const n = toNote(row({ text: '', strokes: [], size: { w: 400, h: 300 }, code: 'print("hi")', lang: 'python' }));
    expect(n).toMatchObject({ code: 'print("hi")', lang: 'python' });
    expect(n.extra).toBeUndefined();
    expect(toNoteRow('u1', n).body).toEqual({ text: '', strokes: [], size: { w: 400, h: 300 }, code: 'print("hi")', lang: 'python' });
  });

  it('fills in an empty body', () => {
    expect(toNote(row(null))).toMatchObject({ text: '', strokes: [], size: { w: 380, h: 300 } });
  });

  it('round-trips what [v] and {v} stand for', () => {
    const links = [{ at: 0, text: '980 m/s', name: 'v', mode: 'link', link: { src: 'v', live: true, say: '980 m/s', at: 1, refs: {} } }];
    const body = { text: '980 m/s', strokes: [], size: { w: 400, h: 300 }, links };
    const n = toNote(row(body));
    expect(n.links).toEqual(links);
    expect(n.extra).toBeUndefined();
    expect(toNoteRow('u1', n).body).toEqual(body);
  });
});
