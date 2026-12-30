import { create } from 'zustand';
import type { Feed } from './types';

/**
 * The live outputs of every open window, by window id. Not saved: a window
 * publishes again as soon as it shows its answer.
 */
interface FeedState {
  /** Each `title` is the window's nickname when it has one (nick.ts). */
  feeds: Record<string, Feed>;
  /** Nicknames, by window id. */
  nicks: Record<string, string>;
  setNicks: (nicks: Record<string, string>) => void;
  /** Where a playing or scrubbed animation is, in seconds, by window id. */
  cursor: Record<string, number | null>;
  publish: (id: string, feed: Omit<Feed, 'at'>) => void;
  clear: (id: string) => void;
  setCursor: (id: string, t: number | null) => void;
}

let seq = 0;
/** What a window calls itself, for when its nickname is taken off again. */
const titles = new Map<string, string>();

export const useFeed = create<FeedState>()((set) => ({
  feeds: {},
  cursor: {},
  nicks: {},
  setNicks: (nicks) =>
    set((s) => {
      const ids = [...new Set([...Object.keys(nicks), ...Object.keys(s.nicks)])].filter((id) => nicks[id] !== s.nicks[id]);
      if (!ids.length) return s;
      const feeds = { ...s.feeds };
      for (const id of ids) if (feeds[id]) feeds[id] = { ...feeds[id], title: nicks[id] ?? titles.get(id) ?? feeds[id].title };
      return { nicks, feeds };
    }),
  publish: (id, feed) => {
    titles.set(id, feed.title);
    set((s) => ({ feeds: { ...s.feeds, [id]: { ...feed, title: s.nicks[id] ?? feed.title, at: ++seq } } }));
  },
  clear: (id) =>
    set((s) => {
      if (!(id in s.feeds) && !(id in s.cursor)) return s;
      const feeds = { ...s.feeds };
      const cursor = { ...s.cursor };
      delete feeds[id];
      delete cursor[id];
      return { feeds, cursor };
    }),
  setCursor: (id, t) =>
    set((s) => {
      if ((s.cursor[id] ?? null) === t) return s;
      const cursor = { ...s.cursor, [id]: t };
      // Nothing playing any more (or the window closed): nothing to keep.
      if (t === null) delete cursor[id];
      return { cursor };
    }),
}));

/** Same feed, ignoring when it was made: saves redrawing a graph for an identical solve. */
export function sameFeed(a: Omit<Feed, 'at'> | undefined, b: Omit<Feed, 'at'> | undefined): boolean {
  if (!a || !b) return a === b;
  const strip = (f: Omit<Feed, 'at'>) => JSON.stringify({ ...f, at: 0 });
  return strip(a) === strip(b);
}
