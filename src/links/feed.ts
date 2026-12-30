import { create } from 'zustand';
import type { Feed } from './types';

/**
 * The live outputs of every open window, by window id. Not saved: a window
 * publishes again as soon as it shows its answer.
 */
interface FeedState {
  feeds: Record<string, Feed>;
  /** Where a playing or scrubbed animation is, in seconds, by window id. */
  cursor: Record<string, number | null>;
  publish: (id: string, feed: Omit<Feed, 'at'>) => void;
  clear: (id: string) => void;
  setCursor: (id: string, t: number | null) => void;
}

let seq = 0;

export const useFeed = create<FeedState>()((set) => ({
  feeds: {},
  cursor: {},
  publish: (id, feed) => set((s) => ({ feeds: { ...s.feeds, [id]: { ...feed, at: ++seq } } })),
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
