import { create } from 'zustand';
import { useWorkspace } from '../state/store';
import { withLaw } from '../physics/sandbox/laws';
import { setupFromData } from '../physics/sandbox/presets';
import { linkFlow } from './fx';

/**
 * A Formula window working with a linked Physics Sandbox's formulas
 * (Feed.laws): the card being pointed at lights its element up on the stage,
 * and a rewritten law goes into the sandbox's setup (`setup.laws`), as one
 * undo step in the sandbox.
 */

interface LawHover {
  /** The sandbox window and the element to light up. */
  at: { win: string; el: string } | null;
  set: (at: { win: string; el: string } | null) => void;
}

export const useLawHover = create<LawHover>()((set) => ({
  at: null,
  set: (at) => set((s) => (s.at?.win === at?.win && s.at?.el === at?.el ? s : { at })),
}));

/** Rewrites one of a sandbox's laws (null puts the usual one back). The run starts over with it. */
export function rewriteLaw(from: string, sandbox: string, key: string, text: string | null) {
  const ws = useWorkspace.getState();
  const win = ws.windows[sandbox];
  if (!win || win.type !== 'simulation') return;
  ws.updateData(sandbox, (d: Record<string, unknown>) => ({ setup: withLaw(setupFromData(d), key, text), scene: undefined, params: undefined }), { merge: false });
  linkFlow(from, sandbox);
}
