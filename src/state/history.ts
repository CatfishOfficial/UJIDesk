import { create } from 'zustand';

/**
 * One undo history for the whole desk.
 *
 * Every entry belongs to a lane:
 *  - `win:<id>`: something inside a window (its data);
 *  - `desk`: windows moving, opening, closing, stickers, tidy up, clearing things;
 *  - `ink`: the drawing on the board itself.
 *
 * Ctrl+Z picks from the lane that fits what has focus (see `pick`): the focused
 * window first (its content and its own moves), then the desk. Entries that
 * no longer apply (their window is gone) are skipped and kept, so they work
 * again if the window comes back.
 */
export type Lane = 'desk' | 'ink' | `win:${string}`;

export interface Entry {
  id: number;
  lane: Lane;
  /** The window this is about, for desk entries (moving, resizing, opening one). */
  about?: string;
  label: string;
  undo: () => void;
  redo: () => void;
  /** Whether it can run now in that direction (e.g. its window still exists). */
  ok?: (dir: 'undo' | 'redo') => boolean;
  /** Entries with the same key in a row fold into one undo step. */
  merge?: string;
  at: number;
}

export interface Selector {
  /** The focused window, if any. */
  win?: string | null;
  /** Drawing mode: only the board's ink. */
  ink?: boolean;
  /** Only this window's content (its toolbar buttons): no moves, no desk fallback. */
  contentOnly?: boolean;
}

const MAX = 200;
const MERGE_MS = 1300;

let seq = 1;
let undoList: Entry[] = [];
let redoList: Entry[] = [];
let suspended = 0;

/** Bumps whenever the history changes, so Undo/Redo buttons can update. */
export const useHistory = create<{ version: number }>(() => ({ version: 0 }));
const bump = () => useHistory.setState((s) => ({ version: s.version + 1 }));

/** True while an undo or redo is being applied: changes made then aren't recorded. */
export const isReplaying = () => suspended > 0;

/** Runs fn without recording anything it changes. */
export function quietly<T>(fn: () => T): T {
  suspended++;
  try {
    return fn();
  } finally {
    suspended--;
  }
}

export type NewEntry = Omit<Entry, 'id' | 'at'>;

/**
 * Adds a step. With a merge key matching the newest step in the same lane
 * (and made moments ago), it folds into that step instead: its undo stays,
 * its redo becomes this one's. Returns the step's id, or null when not recorded.
 */
export function record(e: NewEntry, opts: { mergeMs?: number } = {}): number | null {
  if (suspended) return null;
  const now = Date.now();
  // A new step in a lane makes that lane's redo steps meaningless.
  redoList = redoList.filter((r) => r.lane !== e.lane);
  const top = undoList[undoList.length - 1];
  if (e.merge && top && top.lane === e.lane && top.merge === e.merge && now - top.at < (opts.mergeMs ?? MERGE_MS)) {
    top.redo = e.redo;
    top.at = now;
    top.label = e.label;
    bump();
    return top.id;
  }
  const entry: Entry = { ...e, id: seq++, at: now };
  undoList.push(entry);
  if (undoList.length > MAX) undoList = undoList.slice(-MAX);
  bump();
  return entry.id;
}

/** Stops the newest step from absorbing the next one (e.g. when a gesture ends). */
export function seal(): void {
  const top = undoList[undoList.length - 1];
  if (top) top.merge = undefined;
}

const usable = (e: Entry, dir: 'undo' | 'redo') => !e.ok || e.ok(dir);

function matches(e: Entry, sel: Selector, fallback: boolean): boolean {
  if (sel.ink) return e.lane === 'ink';
  if (sel.win) {
    if (fallback) return e.lane === 'desk' || e.lane === 'ink';
    return e.lane === `win:${sel.win}` || (!sel.contentOnly && e.lane === 'desk' && e.about === sel.win);
  }
  return e.lane === 'desk' || e.lane === 'ink';
}

function pick(list: Entry[], sel: Selector, dir: 'undo' | 'redo'): Entry | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (matches(list[i], sel, false) && usable(list[i], dir)) return list[i];
  if (sel.win && !sel.contentOnly && !sel.ink)
    for (let i = list.length - 1; i >= 0; i--) if (matches(list[i], sel, true) && usable(list[i], dir)) return list[i];
  return undefined;
}

export const peekUndo = (sel: Selector) => pick(undoList, sel, 'undo');
export const peekRedo = (sel: Selector) => pick(redoList, sel, 'redo');

function apply(e: Entry, dir: 'undo' | 'redo') {
  const from = dir === 'undo' ? undoList : redoList;
  const i = from.indexOf(e);
  if (i >= 0) from.splice(i, 1);
  quietly(() => (dir === 'undo' ? e.undo() : e.redo()));
  e.merge = undefined;
  e.at = Date.now();
  (dir === 'undo' ? redoList : undoList).push(e);
  bump();
}

/** Undoes the newest step that fits; returns it, or undefined if there was nothing. */
export function undo(sel: Selector): Entry | undefined {
  const e = pick(undoList, sel, 'undo');
  if (e) apply(e, 'undo');
  return e;
}

export function redo(sel: Selector): Entry | undefined {
  const e = pick(redoList, sel, 'redo');
  if (e) apply(e, 'redo');
  return e;
}

/** Undoes one particular step (an Undo button in a toast). False if it's already undone. */
export function undoEntry(id: number | null | undefined): boolean {
  const e = undoList.find((x) => x.id === id);
  if (!e || !usable(e, 'undo')) return false;
  apply(e, 'undo');
  return true;
}

export function redoEntry(id: number | null | undefined): boolean {
  const e = redoList.find((x) => x.id === id);
  if (!e || !usable(e, 'redo')) return false;
  apply(e, 'redo');
  return true;
}

/** The id of the newest step, e.g. to offer it in a toast right after making it. */
export const lastId = (): number | null => undoList[undoList.length - 1]?.id ?? null;

/** Forgets a window's steps (it's gone for good). */
export function forgetLane(lane: Lane): void {
  undoList = undoList.filter((e) => e.lane !== lane);
  redoList = redoList.filter((e) => e.lane !== lane);
  bump();
}

/** Forgets everything: a different desk was loaded, or another tab's copy arrived. */
export function clearHistory(): void {
  undoList = [];
  redoList = [];
  bump();
}

/** For tests. */
export const sizes = () => ({ undo: undoList.length, redo: redoList.length });
