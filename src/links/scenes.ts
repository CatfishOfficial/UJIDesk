import type { WindowType } from '../state/types';

/**
 * The solver tabs the Physics Sandbox can act out. The same list as starterFor
 * (physics/sandbox/presets.ts), kept here so a menu can ask without loading any
 * physics; scene.test.ts checks they agree.
 */
export const SCENES: Partial<Record<WindowType, string[]>> = {
  kinematics: ['fall', 'projectile'],
  forces: ['incline', 'atwood'],
  oscillations: ['spring', 'pendulum'],
  momentum: ['collision'],
};

export const hasScene = (type: WindowType, solved: unknown) => !!SCENES[type]?.includes((solved as Record<string, string> | null | undefined)?.mode ?? '');
