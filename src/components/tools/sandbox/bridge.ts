/**
 * How the backpack talks to the sandbox while it has the screen: the sandbox
 * registers what it can do (bring a thing in, drop one at a point, load an
 * experiment), and the backpack's sandbox views call it.
 */
import type { Kind } from '../../../physics/sandbox/model';
import type { StarterId } from '../../../physics/sandbox/presets';

export interface SandboxActions {
  /** As if picked from the hotbar: dropped in, or placing starts. */
  pick: (k: Kind) => void;
  /** Dropped at a point on the screen (viewport pixels). */
  dropAt: (k: Kind, at: { x: number; y: number }) => void;
  /** Loads a starter, or clears the stage (asking first if it was built by hand). */
  experiment: (id: StarterId | 'empty') => void;
  /** The starter loaded now, if it's untouched. */
  current: StarterId | null;
}

let actions: SandboxActions | null = null;
export const setSandboxActions = (a: SandboxActions | null) => void (actions = a);
export const sandboxActions = () => actions;
