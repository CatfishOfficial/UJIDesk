import { useWorkspace } from './store';
import type { WindowType } from './types';

/**
 * Puts a problem in its tool and solves it: into the front-most window of that
 * type if one is open (restored if it was minimized), otherwise a new one. With
 * no inputs, just brings the tool up. Shared by the bag's "type a problem" box
 * and the terminal's `solve`. Returns the window's id.
 */
export function launchProblem(type: WindowType, inputs?: Record<string, string>, opts: { near?: string } = {}): string {
  const ws = useWorkspace.getState();
  const existing = Object.values(ws.windows)
    .filter((w) => w.type === type)
    .sort((a, b) => b.z - a.z)[0];
  // Bonding keeps the formula itself, not a set of boxes.
  if (type === 'bonding' && inputs) {
    const data = { input: inputs.input, charge: undefined };
    if (!existing) return ws.openWindow(type, { near: opts.near, data });
    ws.updateData(existing.id, data);
    ws.restore(existing.id);
    return existing.id;
  }
  if (existing) {
    if (inputs) ws.updateData(existing.id, { inputs, autoSolve: true });
    ws.restore(existing.id);
    return existing.id;
  }
  return ws.openWindow(type, { near: opts.near, data: inputs ? { inputs, autoSolve: true } : undefined });
}
