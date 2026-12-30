/**
 * How the backpack talks to the sandbox while it has the screen: the sandbox
 * registers what it can do, and the bag (SandboxBag.tsx) calls it.
 */
import type { Kind } from '../../../physics/sandbox/model';

export interface SandboxActions {
  /**
   * Takes a thing out of the bag. With `at` (viewport pixels) it's being
   * dragged, and goes down where the pointer lets go; without, it follows the
   * pointer until a click. Things that join or go on bodies pick up their tool.
   */
  take: (k: Kind, at?: { x: number; y: number }) => void;
}

let actions: SandboxActions | null = null;
export const setSandboxActions = (a: SandboxActions | null) => void (actions = a);
export const sandboxActions = () => actions;
