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

/** Lights up one window, to show which one something means. Null puts it back. */
export const lightWindow = (from: string, id: string | null) => {
  const s = useWindowPick.getState();
  // A list of windows to pick from is somebody else's.
  if (s.list.length || (s.from ? s.over : null) === id) return;
  s.set({ from: id ? from : null, over: id });
};

export const endPick = () => useWindowPick.getState().set({ from: null, list: [], over: null, pick: null });

/** The number a window wears while it can be picked, or 0. */
export const usePickNumber = (id: string) => useWindowPick((s) => s.list.indexOf(id) + 1);

/** Whether this window is the one pointed at, so it's drawn in front of the rest. */
export const usePickLift = (id: string) => useWindowPick((s) => !!s.from && s.over === id);
