import { useMemo } from 'react';
import { useWorkspace } from '../state/store';
import { record } from '../state/history';
import type { Win } from '../state/types';
import { canLink } from './ports';

/**
 * Links live in both windows' data as `links: string[]` (the partner ids), so
 * they save, sync and come back with desks like everything else in a window.
 * A link to a window that's gone is ignored, and returns if the window does.
 * The window a link was made from also lists it in `linksMade`: its cord
 * comes out of that window's chain (the comet leaves from there), and when the
 * link breaks that end falls loose while the other stays plugged in.
 *
 * Linking one value (Shift and drag, or a box's Link chip) needs its two
 * windows linked, but nobody asked for everything in them. So the window it
 * comes from lists the other in `linksOut`: it gives to it and sees nothing
 * back, and the link goes once nothing uses it (tidyLinks). Linking the two
 * windows by hand makes it an ordinary link.
 */

const raw = (w: Win | undefined): string[] => (Array.isArray(w?.data.links) ? (w!.data.links as string[]) : []);

/** The windows this one is linked to that are open now. */
export function linksOf(id: string, windows: Record<string, Win> = useWorkspace.getState().windows): string[] {
  return raw(windows[id]).filter((p) => p !== id && windows[p] && raw(windows[p]).includes(id));
}

export function areLinked(a: string, b: string, windows: Record<string, Win> = useWorkspace.getState().windows): boolean {
  return linksOf(a, windows).includes(b);
}

const made = (w: Win | undefined): string[] => (Array.isArray(w?.data.linksMade) ? (w!.data.linksMade as string[]) : []);

const out = (w: Win | undefined): string[] => (Array.isArray(w?.data.linksOut) ? (w!.data.linksOut as string[]) : []);

/** The linked windows whose values this one gets: not the ones it only gives a value to. */
export function sourcesOf(id: string, windows: Record<string, Win> = useWorkspace.getState().windows): string[] {
  return linksOf(id, windows).filter((p) => !out(windows[id]).includes(p) || out(windows[p]).includes(id));
}

/** Linked only because one value is. */
export const isForOneValue = (a: string, b: string, windows: Record<string, Win> = useWorkspace.getState().windows) => out(windows[a]).includes(b) || out(windows[b]).includes(a);

/** Says a only gives to b (or takes that back). */
function setOut(a: string, b: string, on: boolean) {
  const w = useWorkspace.getState().windows[a];
  if (!w || out(w).includes(b) === on) return;
  useWorkspace.getState().updateData(a, { linksOut: on ? [...out(w), b] : out(w).filter((x) => x !== b) }, { record: false });
}

function setLinks(id: string, links: string[], linksMade?: string[]) {
  const patch: Record<string, unknown> = linksMade ? { links, linksMade } : { links };
  useWorkspace.getState().updateData(id, patch, { record: false });
}

/** Links a to b, made from a. */
function join(a: string, b: string) {
  const ws = useWorkspace.getState().windows;
  if (!ws[a] || !ws[b]) return;
  setLinks(a, [...raw(ws[a]).filter((x) => x !== b), b], [...made(ws[a]).filter((x) => x !== b), b]);
  setLinks(b, [...raw(ws[b]).filter((x) => x !== a), a], made(ws[b]).filter((x) => x !== a));
}

function part(a: string, b: string) {
  const ws = useWorkspace.getState().windows;
  setOut(a, b, false);
  setOut(b, a, false);
  if (ws[a]) setLinks(a, raw(ws[a]).filter((x) => x !== b), made(ws[a]).filter((x) => x !== b));
  if (ws[b]) setLinks(b, raw(ws[b]).filter((x) => x !== a), made(ws[b]).filter((x) => x !== a));
}

/** The window a link was made from (its cord was pulled out of there). Older links don't know: either end. */
export function mountOf(a: string, b: string, windows: Record<string, Win> = useWorkspace.getState().windows): string {
  if (made(windows[a]).includes(b)) return a;
  if (made(windows[b]).includes(a)) return b;
  return windows[b] && !windows[a] ? b : a;
}

const both = (a: string, b: string) => () => {
  const ws = useWorkspace.getState().windows;
  return !!ws[a] && !!ws[b];
};

/** Links two windows (one undo step), made from a. Returns false when they can't link. */
export function linkWindows(a: string, b: string, opts: { record?: boolean } = {}): boolean {
  const ws = useWorkspace.getState().windows;
  if (a === b || !ws[a] || !ws[b] || !canLink(ws[a].type, ws[b].type)) return false;
  if (areLinked(a, b, ws)) {
    const marks = [[a, b], [b, a]].filter(([x, y]) => out(ws[x]).includes(y));
    if (!marks.length) return true;
    // It was there for one value. Now they're linked for everything.
    const open = () => marks.forEach(([x, y]) => setOut(x, y, false));
    open();
    if (opts.record !== false) record({ lane: 'desk', about: a, label: 'Linked windows', undo: () => marks.forEach(([x, y]) => setOut(x, y, true)), redo: open, ok: both(a, b) });
    return true;
  }
  join(a, b);
  if (opts.record !== false) record({ lane: 'desk', about: a, label: 'Linked windows', undo: () => part(a, b), redo: () => join(a, b), ok: both(a, b) });
  return true;
}

/** Links them for one value, going from a to b. Windows that are already linked stay as they are. */
export function linkForValue(a: string, b: string): boolean {
  const ws = useWorkspace.getState().windows;
  if (a === b || !ws[a] || !ws[b] || !canLink(ws[a].type, ws[b].type)) return false;
  if (areLinked(a, b, ws) && !isForOneValue(a, b, ws)) return true;
  if (!areLinked(a, b, ws)) join(a, b);
  setOut(a, b, true);
  return true;
}

export function unlinkWindows(a: string, b: string) {
  if (!areLinked(a, b)) return;
  const marks = [[a, b], [b, a]].filter(([x, y]) => out(useWorkspace.getState().windows[x]).includes(y));
  // Undo puts the cord back the way it was made.
  const from = mountOf(a, b);
  const to = from === a ? b : a;
  part(a, b);
  record({ lane: 'desk', about: a, label: 'Unlinked windows', undo: () => (join(from, to), marks.forEach(([x, y]) => setOut(x, y, true))), redo: () => part(from, to), ok: both(a, b) });
}

/** Whether anything in `to` follows (or was taken from) a value in `from`. */
export function usesValuesOf(from: string, to: Win | undefined): boolean {
  const fills = Object.values((to?.data.fills as Record<string, { from?: string; live?: boolean }> | undefined) ?? {});
  if (fills.some((f) => f?.live && f.from === from)) return true;
  const tokens = Array.isArray(to?.data.tokens) ? (to!.data.tokens as { link?: { refs?: Record<string, { from?: string }> } }[]) : [];
  return tokens.some((t) => Object.values(t.link?.refs ?? {}).some((r) => r.from === from));
}

const DONE_MS = 400;
/**
 * A link made for one value goes when that value does, and comes back with it
 * (Ctrl+Z after clearing a page). It waits a moment first: a value that's being
 * dropped links its windows just before it lands.
 */
export function tidyLinks(): () => void {
  const gone = new Set<string>();
  let timer = 0;
  const tidy = () => {
    const ws = useWorkspace.getState().windows;
    for (const a of Object.keys(ws))
      for (const b of out(ws[a])) {
        if (!ws[b] || usesValuesOf(a, ws[b])) continue;
        gone.add(`${a}>${b}`);
        if (out(ws[b]).includes(a)) setOut(a, b, false);
        else part(a, b);
      }
  };
  const off = useWorkspace.subscribe((s, was) => {
    if (s.windows === was.windows) return;
    for (const key of gone) {
      const [a, b] = key.split('>');
      if (!s.windows[a] || !s.windows[b] || !usesValuesOf(a, s.windows[b])) continue;
      gone.delete(key);
      linkForValue(a, b);
    }
    if (!Object.values(s.windows).some((w) => out(w).length)) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(tidy, DONE_MS);
  });
  timer = window.setTimeout(tidy, DONE_MS);
  return () => {
    off();
    window.clearTimeout(timer);
  };
}

export interface LinkPair {
  key: string;
  a: string;
  b: string;
}

/** Every open link once, for drawing cords. */
export function pairsOf(windows: Record<string, Win>): LinkPair[] {
  const out: LinkPair[] = [];
  for (const w of Object.values(windows)) {
    for (const p of linksOf(w.id, windows)) {
      if (w.id < p) out.push({ key: `${w.id}~${p}`, a: w.id, b: p });
    }
  }
  return out;
}

/** The links on the desk, recomputed only when a window's links change. */
export function useLinkPairs(): LinkPair[] {
  const sig = useWorkspace((s) =>
    Object.values(s.windows)
      .filter((w) => raw(w).length)
      .map((w) => `${w.id}:${raw(w).join(',')}`)
      .sort()
      .join('|'),
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => pairsOf(useWorkspace.getState().windows), [sig]);
}

/** The partner ids of one window, re-rendering only when they change. */
export function useLinksOf(id: string): string[] {
  const sig = useWorkspace((s) => linksOf(id, s.windows).join(','));
  return useMemo(() => (sig ? sig.split(',') : []), [sig]);
}

/** Like useLinksOf, but only the windows this one gets values from. */
export function useSourcesOf(id: string): string[] {
  const sig = useWorkspace((s) => sourcesOf(id, s.windows).join(','));
  return useMemo(() => (sig ? sig.split(',') : []), [sig]);
}
