import { useEffect, useRef } from 'react';
import { useWorkspace } from '../state/store';
import { useFeed } from './feed';
import { useSourcesOf } from './links';
import { isSolver } from './ports';
import { linkFlow } from './fx';
import type { Feed, FeedSheet } from './types';
import { dimEq, fromSI, parseUnit } from '../math/formula/units';

/**
 * A Formula window linked to a solver works with it, both ways.
 *
 * Solver → Formula: each time the solver works a problem out, its formulas and
 * givens load into the Formula window and run there too.
 *
 * Formula → solver: change a value in the Formula window (even one the solver
 * only offers from a menu, like g) and it goes into the solver's box, which
 * works the problem out again; its new answer comes back here.
 *
 * Changing the formulas themselves (or what to find) makes them the student's
 * own: the following stops until "Use … again". Later, pinned letters and the
 * physics sandbox can hang off the same sheet.
 */

/** Where a following Formula window's sheet came from. */
export interface Follow {
  /** The solver window. */
  from: string;
  /** The formulas and finds as they were loaded; when the window's no longer match, the student has changed them. */
  key: string;
  /** The values as they were loaded, so the ones the student changes can be sent back. */
  values?: Record<string, { value: string; unit: string }>;
  /** The solver's boxes for those values (kept from its last answer, so a fix can go back even while it shows an error). */
  boxes?: FeedSheet['boxes'];
}

interface SheetLike {
  lines: string;
  values: Record<string, { value: string; unit: string }>;
  find: string[];
}

/** The part the student makes their own by changing: the formulas and what to find. Values go back to the solver instead. */
export const followKey = (s: Pick<SheetLike, 'lines' | 'find'>) => JSON.stringify([s.lines.trim(), [...s.find].sort()]);

export type FollowState = { from: string; title: string; status: 'following' | 'changed' | 'waiting' | 'none'; /** Values changed here go back to the solver. */ both: boolean } | null;

/**
 * The window data to load a solver's feed into a Formula window: its sheet, or
 * (after "Next problem") the formulas with the numbers cleared. Null when there's
 * nothing to load: the solver couldn't work it out, so the student's values stay.
 */
export function followPatch(from: string, feed: Feed, current: SheetLike): Record<string, unknown> | null {
  const s = feed.sheet;
  if (!s && !feed.empty) return null;
  const next: SheetLike & { meanings?: Record<string, string> } = s && !feed.empty ? { lines: s.lines, values: s.values, find: s.find, meanings: s.meanings } : { lines: current.lines, values: {}, find: [] };
  // A rearranged formula comes with no numbers: it waits for the student's.
  const ready = Object.entries(next.values).every(([k, v]) => next.find.includes(k) || v.value.trim());
  return {
    ...next,
    meanings: next.meanings,
    ran: s && !feed.empty && ready ? next : null,
    formulaId: null,
    assumptions: undefined,
    follow: { from, key: followKey(next), values: next.values, boxes: s?.boxes } satisfies Follow,
  };
}

const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const same = (a?: { value: string; unit: string }, b?: { value: string; unit: string }) => (a?.value ?? '').trim() === (b?.value ?? '').trim() && (a?.unit ?? '') === (b?.unit ?? '');
const tidy = (n: number) => String(Number(n.toPrecision(6)));

/** One value, in a box's units: kept as typed when the box offers that unit, else converted (null if it can't be). */
function intoBox(value: string, unit: string, units: string[], current: string | undefined): { value: string; unit: string } | null {
  if (units.includes(unit)) return { value, unit };
  // A plain number for a box without units (μ), or with no unit typed: the box's own unit.
  if (!unit) return { value, unit: current && units.includes(current) ? current : units[0] };
  const target = current && units.includes(current) ? current : units[0];
  try {
    const from = parseUnit(unit);
    const to = parseUnit(target);
    if (!dimEq(from.dim, to.dim)) return null;
    const si = Number(value) * from.factor + (from.offset ?? 0);
    return { value: tidy(fromSI({ v: si, dim: from.dim }, to)), unit: target };
  } catch {
    return null;
  }
}

/**
 * The solver inputs for the values the student changed in the Formula window:
 * only finished numbers (not "-" mid-typing), in units the box can take.
 */
export function pushPatch(values: SheetLike['values'], pulled: SheetLike['values'], boxes: FeedSheet['boxes'], inputs: Record<string, string>): Record<string, string> | null {
  if (!boxes) return null;
  const patch: Record<string, string> = {};
  for (const [name, box] of Object.entries(boxes)) {
    const now = values[name];
    if (!now || same(now, pulled[name])) continue;
    const raw = now.value.trim().replace(/[−–]/g, '-');
    if (!NUMBER.test(raw)) continue;
    const put = intoBox(raw, now.unit, box.units, inputs[`${box.key}U`]);
    if (!put) continue;
    // g's box is a menu in m/s²: any positive value goes in as a custom choice.
    if (box.key === 'g') {
      if (!(Number(put.value) > 0)) continue;
      patch.g = put.value;
      continue;
    }
    patch[box.key] = put.value;
    if (box.units.length > 1 || box.units[0]) patch[`${box.key}U`] = put.unit;
  }
  return Object.keys(patch).length ? patch : null;
}

type Update = (patch: Record<string, unknown>, opts?: { record?: boolean; merge?: string | false }) => void;

/** Keeps a Formula window and the solver it's linked to in step. */
export function useFollowSheet(winId: string, sheet: SheetLike & { sigFigs: number | 'auto'; angle: string }, follow: Follow | null | undefined, update: Update): { state: FollowState; followAgain: () => void } {
  const partners = useSourcesOf(winId);
  const giver = useWorkspace((s) => partners.find((p) => s.windows[p] && isSolver(s.windows[p].type)) ?? null);
  const feed = useFeed((s) => (giver ? s.feeds[giver] : undefined));
  const title = feed?.title ?? '';

  const linkedTo = follow && follow.from === giver ? follow : null;
  const changed = !!linkedTo && followKey(sheet) !== linkedTo.key;
  const settings = { sigFigs: sheet.sigFigs, angle: sheet.angle };

  // A push makes the solver solve again, which comes back here as a pull: that echo isn't news.
  const pushedAt = useRef(0);
  const pull = (record: boolean) => {
    if (!giver || !feed) return;
    const patch = followPatch(giver, feed, sheet);
    if (!patch) return;
    if (patch.ran) patch.ran = { ...(patch.ran as object), ...settings };
    update(patch, record ? { merge: false } : { record: false });
    if (performance.now() - pushedAt.current > 900) linkFlow(giver, winId);
  };

  // Solver → Formula.
  useEffect(() => {
    if (!giver || !feed) return;
    // A new link: load the solver's sheet, as one undo step (so whatever the student had comes back with undo).
    if (!linkedTo) return pull(true);
    // The student has made the formulas their own: leave them alone until they follow again.
    if (changed) return;
    pull(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giver, feed?.at]);

  // Formula → solver: a changed value goes into the solver's box a moment after typing stops.
  const valuesKey = JSON.stringify(sheet.values);
  const latest = useRef(sheet);
  latest.current = sheet;
  useEffect(() => {
    const boxes = feed?.sheet?.boxes ?? linkedTo?.boxes;
    if (!giver || !linkedTo || changed || !boxes) return;
    const t = window.setTimeout(() => {
      const ws = useWorkspace.getState();
      const solver = ws.windows[giver];
      if (!solver) return;
      const d = solver.data as { inputs?: Record<string, string>; solved?: Record<string, string> | null };
      const patch = pushPatch(latest.current.values, linkedTo.values ?? {}, boxes, d.inputs ?? {});
      if (!patch) return;
      // Work it out here too straight away, so a value the solver can't use still shows its result.
      update({ ran: { ...latest.current, ...settings } }, { record: false });
      ws.updateData(giver, (s: typeof d) => ({ inputs: { ...(s.inputs ?? {}), ...patch }, solved: { ...(s.solved ?? s.inputs ?? {}), ...patch } }), { merge: `formula-push:${winId}` });
      pushedAt.current = performance.now();
      linkFlow(winId, giver);
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valuesKey, giver, changed]);

  const state: FollowState = giver ? { from: giver, title, status: !feed || (feed.empty && !feed.sheet) ? 'waiting' : feed.noSheet ? 'none' : changed ? 'changed' : 'following', both: !!feed?.sheet?.boxes } : null;
  return { state, followAgain: () => pull(true) };
}
