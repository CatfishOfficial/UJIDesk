import { SOLVER_TYPES } from '../state/store';
import type { WindowType } from '../state/types';

/**
 * Which windows can link, and what flows each way.
 *
 * - Solvers give their quantities, series and curve, and take quantities.
 * - The graph takes curves and series.
 * - The calculator takes quantities (as values to insert) and gives its answer.
 * - The formula engine gives its results and takes quantities as givens.
 * - The scratchpad takes quantities: linked names show up as you type notes.
 */
type Port = { gives: boolean; takes: boolean };

const SOLVER = new Set<WindowType>(SOLVER_TYPES);

export function portOf(type: WindowType): Port | null {
  if (SOLVER.has(type)) return { gives: true, takes: true };
  switch (type) {
    case 'graph':
    case 'scratchpad':
      return { gives: false, takes: true };
    case 'calculator':
    case 'formula':
      return { gives: true, takes: true };
    default:
      return null;
  }
}

export const linkable = (type: WindowType) => portOf(type) !== null;
export const isSolver = (type: WindowType) => SOLVER.has(type);

/** True when anything useful can flow between the two, in either direction. */
export function canLink(a: WindowType, b: WindowType): boolean {
  const pa = portOf(a);
  const pb = portOf(b);
  if (!pa || !pb) return false;
  // A graph only has something to draw from a solver.
  if (a === 'graph' || b === 'graph') return SOLVER.has(a === 'graph' ? b : a);
  // Two calculators have nothing to say to each other.
  if (a === 'calculator' && b === 'calculator') return false;
  return (pa.gives && pb.takes) || (pb.gives && pa.takes);
}

/** The helpers a window can open already linked, from its chain menu. */
export function partnersToOpen(type: WindowType): WindowType[] {
  if (SOLVER.has(type)) return ['graph', 'calculator', 'formula', 'scratchpad'];
  if (type === 'formula') return ['calculator', 'scratchpad'];
  if (type === 'calculator') return ['formula', 'scratchpad'];
  if (type === 'graph') return [];
  return [];
}
