import { createContext, useContext } from 'react';
import type { Inputs } from './types';

/**
 * What a figure inside a solver can reach: which window it's in (to share
 * where an animation is with linked windows), the inputs it was solved from,
 * and a way to change them and solve again at once (dragging a handle).
 */
export interface SolverCtx {
  winId: string;
  solved: Inputs | null;
  /** Changes some inputs and solves again straight away; a drag folds into one undo step. */
  resolve: (patch: Inputs) => void;
  /** Goes up each time Solve is pressed again on the same problem: animations play again. */
  replay: number;
}

export const SolverContext = createContext<SolverCtx | null>(null);
export const useSolver = () => useContext(SolverContext);
