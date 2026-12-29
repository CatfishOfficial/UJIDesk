import { useEffect } from 'react';
import { useWorkspace } from '../state/store';
import { useFeed } from './feed';
import { useLinksOf } from './links';
import { isSolver } from './ports';
import type { Feed } from './types';

/**
 * A Formula window linked to a solver follows it: each time the solver works a
 * problem out, its formulas and givens load into the Formula window and run
 * there too, so the student sees the same problem as plain formulas they can
 * change. Editing the sheet stops the following (the student's version stays);
 * "Follow again" brings the solver's back.
 *
 * Later, pinned letters and the physics sandbox can hang off the same sheet.
 */

/** Where a following Formula window's sheet came from. */
export interface Follow {
  /** The solver window. */
  from: string;
  /** The sheet as it was loaded; when the window's sheet no longer matches, the student has changed it. */
  key: string;
}

interface SheetLike {
  lines: string;
  values: Record<string, { value: string; unit: string }>;
  find: string[];
}

/** Only what the solver controls: rounding and the angle mode stay the student's. */
export const followKey = (s: SheetLike) => JSON.stringify([s.lines.trim(), Object.entries(s.values).filter(([, v]) => v.value.trim() || v.unit).sort(([a], [b]) => a.localeCompare(b)), [...s.find].sort()]);

export type FollowState = { from: string; title: string; status: 'following' | 'changed' | 'waiting' } | null;

/** The window data to load a solver's feed into a Formula window: its sheet, or an empty one for "Next problem". */
export function followPatch(from: string, feed: Feed, current: SheetLike): Record<string, unknown> {
  const s = feed.sheet;
  const next: SheetLike & { meanings?: Record<string, string> } = s && !feed.empty ? { lines: s.lines, values: s.values, find: s.find, meanings: s.meanings } : { lines: current.lines, values: {}, find: [] };
  return {
    ...next,
    meanings: next.meanings,
    ran: s && !feed.empty ? next : null,
    formulaId: null,
    assumptions: undefined,
    follow: { from, key: followKey(next) } satisfies Follow,
  };
}

/** Keeps a Formula window in step with the solver it's linked to. */
export function useFollowSheet(
  winId: string,
  sheet: SheetLike & { sigFigs: number | 'auto'; angle: string },
  follow: Follow | null | undefined,
  update: (patch: Record<string, unknown>, opts?: { record?: boolean; merge?: string | false }) => void,
): { state: FollowState; followAgain: () => void } {
  const partners = useLinksOf(winId);
  const giver = useWorkspace((s) => partners.find((p) => s.windows[p] && isSolver(s.windows[p].type)) ?? null);
  const feed = useFeed((s) => (giver ? s.feeds[giver] : undefined));
  const title = feed?.title ?? '';

  const linkedTo = follow && follow.from === giver ? follow : null;
  const changed = !!linkedTo && followKey(sheet) !== linkedTo.key;

  const pull = (record: boolean) => {
    if (!giver || !feed) return;
    const withSettings = { sigFigs: sheet.sigFigs, angle: sheet.angle };
    const patch = followPatch(giver, feed, sheet);
    if (patch.ran) patch.ran = { ...(patch.ran as object), ...withSettings };
    update(patch, record ? { merge: false } : { record: false });
  };

  useEffect(() => {
    if (!giver || !feed) return;
    // A new link: load the solver's sheet, as one undo step (so whatever the student had comes back with undo).
    if (!linkedTo) return pull(true);
    // The student has made it their own: leave it alone until they follow again.
    if (changed) return;
    pull(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giver, feed?.at]);

  const state: FollowState = giver ? { from: giver, title, status: !feed || (feed.empty && !feed.sheet) ? 'waiting' : changed ? 'changed' : 'following' } : null;
  return { state, followAgain: () => pull(true) };
}
