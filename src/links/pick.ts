import { create } from 'zustand';

/**
 * Choosing a window from a list ("Graph it" with graphs already open): every
 * window on the list wears a ring and its number, and the one pointed at in
 * the list lights up and comes forward so it can be seen.
 */
interface PickState {
  from: string | null;
  list: string[];
  over: string | null;
  pick: ((id: string) => void) | null;
  set: (p: Partial<Omit<PickState, 'set'>>) => void;
}

export const useWindowPick = create<PickState>()((set) => ({ from: null, list: [], over: null, pick: null, set: (p) => set(p) }));

export const endPick = () => useWindowPick.getState().set({ from: null, list: [], over: null, pick: null });

/** The number a window wears while it can be picked, or 0. */
export const usePickNumber = (id: string) => useWindowPick((s) => s.list.indexOf(id) + 1);

/** Whether this window is the one pointed at, so it's drawn in front of the rest. */
export const usePickLift = (id: string) => useWindowPick((s) => !!s.from && s.over === id);
