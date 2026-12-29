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
  if (areLinked(a, b, ws)) return true;
  join(a, b);
  if (opts.record !== false) record({ lane: 'desk', about: a, label: 'Linked windows', undo: () => part(a, b), redo: () => join(a, b), ok: both(a, b) });
  return true;
}

export function unlinkWindows(a: string, b: string) {
  if (!areLinked(a, b)) return;
  // Undo puts the cord back the way it was made.
  const from = mountOf(a, b);
  const to = from === a ? b : a;
  part(a, b);
  record({ lane: 'desk', about: a, label: 'Unlinked windows', undo: () => join(from, to), redo: () => part(from, to), ok: both(a, b) });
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
