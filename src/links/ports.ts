import { SOLVER_TYPES } from '../state/store';
import type { WindowType } from '../state/types';

/**
 * Which windows can link, and what flows each way.
 *
 * - Solvers give their quantities, series and curve, and take quantities.
 * - The graph takes curves and series from solvers, and gives its sliders and fitted values.
 * - The calculator takes quantities (as values to insert) and gives its answer.
 * - The formula engine gives its results and takes quantities as givens.
 * - The scratchpad takes quantities (linked names show up as you type notes)
 *   and gives the values written on it, like "r = 5 cm".
 * - The simulation takes a physics solver's numbers (and acts its problem
 *   out), and gives what it measured and its recordings over time, and the
 *   formulas it runs on: a linked formula window lists them and can rewrite
 *   some (links/sandboxLaws.ts).
 */
type Port = { gives: boolean; takes: boolean };

const SOLVER = new Set<WindowType>(SOLVER_TYPES);

export function portOf(type: WindowType): Port | null {
  if (SOLVER.has(type)) return { gives: true, takes: true };
  switch (type) {
    case 'graph':
    case 'scratchpad':
    case 'calculator':
    case 'formula':
    case 'simulation':
      return { gives: true, takes: true };
    default:
      return null;
  }
}

export const linkable = (type: WindowType) => portOf(type) !== null;
export const isSolver = (type: WindowType) => SOLVER.has(type);
/** Windows whose work draws on a linked graph: solvers, and the simulation's recordings. */
export const drawsOnGraph = (type: WindowType) => SOLVER.has(type) || type === 'simulation';
/** The solvers the Physics Sandbox can act out (physics/sandbox/presets.ts starterFor). */
const ACTED_OUT = new Set<WindowType>(['kinematics', 'forces', 'oscillations', 'momentum']);

/** True when anything useful can flow between the two, in either direction. */
export function canLink(a: WindowType, b: WindowType): boolean {
  const pa = portOf(a);
  const pb = portOf(b);
  if (!pa || !pb) return false;
  // Graphs draw from solvers and share values with the windows that use them, not with each other.
  if (a === 'graph' && b === 'graph') return false;
  // Two calculators (or simulations) have nothing to say to each other.
  if (a === b && (a === 'calculator' || a === 'simulation')) return false;
  return (pa.gives && pb.takes) || (pb.gives && pa.takes);
}

/** The helpers a window can open already linked, from its chain menu. */
export function partnersToOpen(type: WindowType): WindowType[] {
  if (ACTED_OUT.has(type)) return ['graph', 'simulation', 'calculator', 'formula', 'scratchpad'];
  if (SOLVER.has(type)) return ['graph', 'calculator', 'formula', 'scratchpad'];
  if (type === 'simulation') return ['graph', 'formula', 'calculator', 'scratchpad'];
  if (type === 'formula') return ['calculator', 'scratchpad'];
  if (type === 'calculator') return ['formula', 'scratchpad'];
  if (type === 'scratchpad') return ['calculator'];
  if (type === 'graph') return ['calculator', 'scratchpad'];
  return [];
}
