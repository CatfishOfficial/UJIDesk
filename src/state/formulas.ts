import { create } from 'zustand';
import { uid } from './store';
import { useUI } from './ui';
import type { FormulaSheet } from '../math/formula/sheet';

/**
 * Formulas a student saved from the Formula window, kept by name so they can be
 * used again (and on other devices, once signed in). Same shape of store as
 * saved notes (state/notes.ts): the browser copy is the working copy, and
 * account sync mirrors it to the `formulas` table.
 */
export interface SavedFormula extends FormulaSheet {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Parts a newer UJI saved that this one doesn't know about, kept so saving here never drops them. */
  extra?: Record<string, unknown>;
}

const KEY = 'uji.formulas';

export const localFormulaStorage = {
  read(): SavedFormula[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { version: number; formulas: SavedFormula[] } | null;
      return Array.isArray(parsed?.formulas) ? parsed!.formulas : [];
    } catch {
      return [];
    }
  },
  write(formulas: SavedFormula[]) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, formulas }));
    } catch {
      useUI.getState().toast("Couldn't save formulas: browser storage is full. Delete an old note or desk to make room.");
    }
  },
};

export const useFormulas = create<{ formulas: SavedFormula[] }>()(() => ({ formulas: typeof localStorage === 'undefined' ? [] : localFormulaStorage.read() }));

// Formulas saved in another tab show up here too, rather than this tab writing its old list over them.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) useFormulas.setState({ formulas: localFormulaStorage.read() });
  });
}

const commit = (formulas: SavedFormula[]) => {
  useFormulas.setState({ formulas });
  localFormulaStorage.write(formulas);
};

/** Swaps the whole list at once: account sync, after merging this device's formulas with the account's. */
export function replaceFormulas(formulas: SavedFormula[]) {
  commit(formulas);
}

const clip = (s: string) => (s.length > 40 ? `${s.slice(0, 39).trimEnd()}…` : s);

/** A new formula's name: its first formula line, or "Formula 3" (the first free number). */
export function formulaNameFor(sheet: Pick<FormulaSheet, 'lines'>, formulas: SavedFormula[] = useFormulas.getState().formulas): string {
  const first = sheet.lines
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#'));
  if (first) return clip(first);
  const taken = new Set(formulas.map((f) => f.name));
  for (let i = 1; ; i++) if (!taken.has(`Formula ${i}`)) return `Formula ${i}`;
}

/** Saves a sheet into the formula it came from, or as a new one. Newest first. */
export function saveFormula(sheet: FormulaSheet, id?: string, name?: string): SavedFormula {
  const formulas = useFormulas.getState().formulas;
  const now = Date.now();
  const existing = id ? formulas.find((f) => f.id === id) : undefined;
  const body: FormulaSheet = { lines: sheet.lines, values: sheet.values, find: sheet.find, sigFigs: sheet.sigFigs, angle: sheet.angle };
  const saved: SavedFormula = existing
    ? { ...existing, ...body, ...(name?.trim() ? { name: clip(name.trim()) } : {}), updatedAt: now }
    : { id: uid('formula'), name: name?.trim() ? clip(name.trim()) : formulaNameFor(sheet, formulas), createdAt: now, updatedAt: now, ...body };
  commit([saved, ...formulas.filter((f) => f.id !== saved.id)]);
  return saved;
}

export function renameFormula(id: string, name: string) {
  const n = name.trim();
  if (!n) return;
  commit(useFormulas.getState().formulas.map((f) => (f.id === id ? { ...f, name: n.slice(0, 60), updatedAt: Date.now() } : f)));
}

/** Deletes a saved formula, with Undo. */
export function deleteFormula(id: string) {
  const formulas = useFormulas.getState().formulas;
  const f = formulas.find((x) => x.id === id);
  if (!f) return;
  commit(formulas.filter((x) => x.id !== id));
  useUI.getState().toast(`Deleted ${f.name}.`, {
    label: 'Undo',
    run: () => commit([f, ...useFormulas.getState().formulas.filter((x) => x.id !== f.id)].sort((a, b) => b.updatedAt - a.updatedAt)),
  });
}
