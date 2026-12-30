import { useWorkspace } from '../state/store';
import type { Win } from '../state/types';
import { useFeed } from './feed';

/**
 * A window's nickname: what it goes by everywhere linked windows name it, so
 * a scratchpad can say {rocket.v/car.v}. Kept in the window's data as `nick`,
 * so it saves, syncs and undoes like the rest.
 */
export const nickOf = (w: Win | undefined): string => (typeof w?.data.nick === 'string' ? w.data.nick : '');

/** What's left of a typed nickname once it can be written before a dot: "my wave!" is "my wave". */
export const cleanNick = (raw: string) =>
  raw
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\d]+/, '')
    .slice(0, 20)
    .trim();

/** The same, but never one another window already goes by: "wave" is "wave 2" then. */
export function freeNick(raw: string, id: string, windows: Record<string, Win>): string {
  const nick = cleanNick(raw);
  if (!nick) return '';
  const taken = new Set(Object.values(windows).filter((w) => w.id !== id).map((w) => nickOf(w).toLowerCase()));
  let free = nick;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${nick} ${n}`;
  return free;
}

export function setNick(id: string, raw: string) {
  const { windows, updateData } = useWorkspace.getState();
  if (windows[id]) updateData(id, { nick: freeNick(raw, id, windows) || undefined }, { merge: false });
}

/** Tells linked windows what everything goes by now. */
function keep(windows: Record<string, Win>) {
  const nicks: Record<string, string> = {};
  for (const w of Object.values(windows)) if (nickOf(w)) nicks[w.id] = nickOf(w);
  useFeed.getState().setNicks(nicks);
}
let last = useWorkspace.getState().windows;
keep(last);
useWorkspace.subscribe((s) => {
  if (s.windows === last) return;
  last = s.windows;
  keep(last);
});
