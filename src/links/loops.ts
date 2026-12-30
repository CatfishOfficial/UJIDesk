import type { Win } from '../state/types';
import type { Feed, Fills } from './types';
import type { PadToken } from './padTokens';

/**
 * Circles between windows. A scratchpad's speed goes into Motion's box, and
 * Motion's answer goes into the scratchpad's speed: each would wait for the
 * other. This is asked before a value is tied to another window, so a circle
 * is never made. Numbers copied or taken once don't count: they don't move.
 */

/** One value: a window's number, or a name a scratchpad defines (`key` is its id). */
export interface Place {
  win: string;
  key: string;
}
export interface Desk {
  windows: Record<string, Win>;
  feeds: Record<string, Feed>;
}

/** What a value follows right now. */
function follows({ win, key }: Place, windows: Desk['windows']): Place[] {
  const w = windows[win];
  if (!w) return [];
  if (w.type === 'scratchpad') {
    const l = ((w.data.tokens as PadToken[] | undefined) ?? []).find((t) => t.link?.def?.id === key)?.link;
    return l?.live ? Object.values(l.refs).map((r) => ({ win: r.from === 'note' ? win : r.from, key: r.key })) : [];
  }
  // Any box can change any of a solver's answers.
  const fills = Object.values((w.data.fills as Fills | undefined) ?? {}).filter((f) => f.live);
  const from = (w.data.follow as { from?: string } | null | undefined)?.from;
  return [...fills.map((f) => ({ win: f.from, key: f.key })), ...(from && from !== win ? [{ win: from, key: '' }] : [])];
}

/** "Scratchpad.speed", the way it's typed. */
function called({ win, key }: Place, { windows, feeds }: Desk): string {
  const title = feeds[win]?.title ?? 'a window';
  const def = ((windows[win]?.data.tokens as PadToken[] | undefined) ?? []).find((t) => t.link?.def?.id === key)?.link?.def?.name;
  const q = feeds[win]?.quantities.find((x) => x.key === key);
  const name = def ?? q?.symbol ?? q?.label;
  return name ? `${title}.${name}` : title;
}

/**
 * The way round, if tying `to` to `from` would make a circle, like
 * "Scratchpad.speed → Motion.x → Scratchpad.speed". `to` with no key is any
 * box in that window.
 */
export function loopBy(from: Place, to: { win: string; key?: string }, desk: Desk): string | null {
  const seen = new Set<string>();
  const walk = (p: Place): Place[] | null => {
    if (p.win === to.win && (to.key === undefined || p.key === to.key)) return [p];
    const id = `${p.win}:${p.key}`;
    if (seen.has(id)) return null;
    seen.add(id);
    for (const next of follows(p, desk.windows)) {
      const way = walk(next);
      if (way) return [...way, p];
    }
    return null;
  };
  const way = walk(from);
  if (!way) return null;
  const names = way.map((p) => called(p, desk));
  return [...names, names[0]].join(' → ');
}
