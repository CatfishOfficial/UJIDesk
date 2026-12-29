import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * A whole sync against a pretend Supabase project that starts without the notes
 * table (0002_notes.sql not run yet), to check notes wait on this device, the
 * student is told, and adding the table later starts notes syncing.
 */

// sync.ts pulls in the store, which places windows in a viewport and saves to localStorage.
const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
};
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };

const db = vi.hoisted(() => ({
  notesTable: false,
  notes: [] as { id: string; body: unknown }[],
  state: null as Record<string, unknown> | null,
  noteReads: 0,
  formulasTable: false,
  formulas: [] as { id: string; body: unknown }[],
  formulaReads: 0,
}));

vi.mock('./supabase', () => {
  const missing = { data: null, error: { code: 'PGRST205', message: 'Could not find the table public.notes' } };
  const query = (table: string) => {
    let op = 'select';
    let payload: any;
    const run = () => {
      if (table === 'user_state') {
        if (op === 'insert') db.state = { ...payload };
        if (op === 'update') db.state = { ...db.state, ...payload };
        return { data: op === 'update' ? [{ rev: db.state!.rev }] : db.state, error: null };
      }
      if (table === 'desks') return { data: [], error: null };
      if (table === 'formulas') {
        if (!db.formulasTable) return missing;
        if (op === 'select') {
          db.formulaReads++;
          return { data: db.formulas, error: null };
        }
        if (op === 'upsert') for (const row of payload) db.formulas = [...db.formulas.filter((n) => n.id !== row.id), row];
        return { data: null, error: null };
      }
      if (!db.notesTable) return missing;
      if (op === 'select') {
        db.noteReads++;
        return { data: db.notes, error: null };
      }
      if (op === 'upsert') for (const row of payload) db.notes = [...db.notes.filter((n) => n.id !== row.id), row];
      return { data: null, error: null };
    };
    const b: any = {
      select: () => b,
      eq: () => b,
      in: () => b,
      maybeSingle: () => b,
      insert: (p: unknown) => ((op = 'insert'), (payload = p), b),
      update: (p: unknown) => ((op = 'update'), (payload = p), b),
      upsert: (p: unknown) => ((op = 'upsert'), (payload = p), b),
      delete: () => ((op = 'delete'), b),
      then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
    };
    return b;
  };
  return { supabase: { from: query }, arrivedVia: null };
});

const { syncNow, NOTES_RECHECK_MS } = await import('./sync');
const { useAccount } = await import('./account');
const { useNotes } = await import('./notes');
const { useFormulas } = await import('./formulas');

const formula = { id: 'f1', name: 'Falling', lines: 'h = 1/2 g t^2', values: { g: { value: '9.8', unit: 'm/s^2' } }, find: ['t'], sigFigs: 3 as const, angle: 'deg' as const, createdAt: 1, updatedAt: 2 };
const note = { id: 'n1', name: 'Homework', text: 'x = 2', strokes: [], size: { w: 380, h: 300 }, createdAt: 1, updatedAt: 2 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
  useAccount.setState({ userId: 'u1', status: 'signedIn', notesBackedUp: true, formulasBackedUp: true });
  localStorage.setItem('uji.notes', JSON.stringify({ version: 1, notes: [note] }));
  useNotes.setState({ notes: [note] });
  localStorage.setItem('uji.formulas', JSON.stringify({ version: 1, formulas: [formula] }));
  useFormulas.setState({ formulas: [formula] });
});
afterEach(() => vi.useRealTimers());

describe('syncing notes when the notes table is missing', () => {
  it('keeps notes on the device, tells the student, and starts syncing them once the table is added', async () => {
    await syncNow();
    expect(useAccount.getState().sync).toBe('saved');
    expect(useAccount.getState().notesBackedUp).toBe(false);
    expect(useNotes.getState().notes.map((n) => n.id)).toEqual(['n1']);

    // The owner runs 0002_notes.sql. Within the recheck window, nobody asks yet.
    db.notesTable = true;
    vi.advanceTimersByTime(NOTES_RECHECK_MS / 2);
    await syncNow();
    expect(db.noteReads).toBe(0);
    expect(useAccount.getState().notesBackedUp).toBe(false);

    // After it, the next sync finds the table and uploads the note.
    vi.advanceTimersByTime(NOTES_RECHECK_MS);
    await syncNow();
    expect(db.noteReads).toBe(1);
    expect(useAccount.getState().notesBackedUp).toBe(true);
    expect(db.notes.map((n) => n.id)).toEqual(['n1']);
    expect(db.notes[0].body).toMatchObject({ text: 'x = 2' });

    // From then on, every sync reads notes again.
    await syncNow();
    expect(db.noteReads).toBe(2);
  });
});

describe('syncing saved formulas when their table is missing', () => {
  it('keeps them on the device while notes sync, then uploads them once 0005_formulas.sql is run', async () => {
    db.notesTable = true;
    vi.advanceTimersByTime(NOTES_RECHECK_MS * 3);
    await syncNow();
    expect(useAccount.getState().notesBackedUp).toBe(true);
    expect(useAccount.getState().formulasBackedUp).toBe(false);
    expect(useFormulas.getState().formulas.map((f) => f.id)).toEqual(['f1']);

    db.formulasTable = true;
    vi.advanceTimersByTime(NOTES_RECHECK_MS * 2);
    await syncNow();
    expect(db.formulaReads).toBe(1);
    expect(useAccount.getState().formulasBackedUp).toBe(true);
    expect(db.formulas.map((f) => f.id)).toEqual(['f1']);
    expect(db.formulas[0].body).toMatchObject({ lines: 'h = 1/2 g t^2', find: ['t'] });
  });
});
