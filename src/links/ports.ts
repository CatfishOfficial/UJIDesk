import { SOLVER_TYPES } from '../state/store';
import type { WindowType } from '../state/types';
import { GOES_WITH } from './partners';
import { hasScene } from './scenes';

/**
 * Which windows can link, and what flows each way.
 *
 * - Solvers give their quantities, series and curve, and take quantities.
 * - The graph takes curves and series from solvers, and gives its sliders and fitted values.
 * - The calculator takes quantities (as values to insert) and gives its answer.
 * - The formula engine gives its results and takes quantities as givens.
 * - The scratchpad takes quantities (linked names show up as you type notes)
 *   and gives the values written on it, like "r = 5 cm".
 * - The Periodic table, Atom model and Bonding give the element or compound they
 *   show, and take one to look up.
 * - The Physics Sandbox gives what its probes, photogates and stopwatch read
 *   (sandboxFeed.ts), and takes a solved problem as a scene (scenes.ts).
 * - The Timer gives its times and takes a countdown, the Ruler gives what it
 *   measures and marks lengths, and the Terminal reads linked names in `calc`
 *   and gives its last answer.
 */
type Port = { gives: boolean; takes: boolean };

const SOLVER = new Set<WindowType>(SOLVER_TYPES);
/** Small helpers that only trade numbers. */
const SMALL = new Set<WindowType>(['timer', 'ruler', 'terminal']);
const CHEM = new Set<WindowType>(['periodicTable', 'atomModel', 'bonding']);

export function portOf(type: WindowType): Port | null {
  if (SOLVER.has(type) || CHEM.has(type) || SMALL.has(type)) return { gives: true, takes: true };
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
/** Windows whose work draws on a linked graph. */
export const drawsOnGraph = (type: WindowType) => SOLVER.has(type) || type === 'simulation';

/** True when anything useful can flow between the two, in either direction. */
export function canLink(a: WindowType, b: WindowType): boolean {
  const pa = portOf(a);
  const pb = portOf(b);
  if (!pa || !pb) return false;
  // Graphs draw from solvers and share values with the windows that use them, not with each other.
  if (a === 'graph' && b === 'graph') return false;
  // There's nothing to draw about an element.
  if ((a === 'graph' && CHEM.has(b)) || (b === 'graph' && CHEM.has(a))) return false;
  // Small helpers have nothing for each other, or for an element. Only the Terminal reads a graph's sliders.
  for (const [x, y] of [[a, b], [b, a]]) if (SMALL.has(x) && (SMALL.has(y) || CHEM.has(y) || (y === 'graph' && x !== 'terminal'))) return false;
  // Two calculators have nothing to say to each other.
  if (a === 'calculator' && b === 'calculator') return false;
  return (pa.gives && pb.takes) || (pb.gives && pa.takes);
}

/** Windows with other tools to hand their answer to. */
export const hasPartners = (type: WindowType) => SOLVER.has(type) || CHEM.has(type);

/**
 * The tools a window goes well with, up to four. A graph has its own button.
 * The Physics Sandbox is only one of them when the problem it `solved` has a scene.
 */
export const goesWith = (type: WindowType, solved?: unknown): WindowType[] =>
  (GOES_WITH[type] ?? []).filter((t) => t !== 'graph' && canLink(type, t) && (t !== 'simulation' || hasScene(type, solved))).slice(0, 4);

/** The helpers a window can open already linked, from its chain menu. */
export function partnersToOpen(type: WindowType): WindowType[] {
  if (SOLVER.has(type)) return (['graph', 'calculator', 'formula', 'scratchpad'] as WindowType[]).filter((t) => !goesWith(type).includes(t));
  if (CHEM.has(type)) return ['calculator', 'scratchpad'];
  if (type === 'formula') return ['calculator', 'scratchpad'];
  if (type === 'calculator') return ['formula', 'scratchpad'];
  if (type === 'scratchpad') return ['calculator'];
  if (type === 'graph') return ['calculator', 'scratchpad'];
  if (type === 'simulation') return ['graph', 'calculator', 'scratchpad'];
  return [];
}
