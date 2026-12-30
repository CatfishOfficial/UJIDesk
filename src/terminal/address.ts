import type { Openable, WinInfo } from './env';
import type { WindowType } from '../state/types';
import { KITS } from '../kits/meta';

/**
 * Naming tools and windows in commands. A tool is found by any of its names
 * ("graph", "quadratic formula", "quad", "scientific"); a window by its number
 * in `ls` (#3 or 3), a tool name (the front-most one of that kind), a title in
 * quotes, or this / last / top / all.
 */

/** Short names students will reach for, beyond each tool's own name and keywords. */
const SHORT: Record<string, WindowType> = {
  ...Object.fromEntries(KITS.flatMap((k) => k.names.map((n) => [n, k.type]))),
  calc: 'calculator',
  scratch: 'scratchpad',
  pad: 'scratchpad',
  paper: 'scratchpad',
  note: 'sticky',
  sticky: 'sticky',
  quad: 'quadratic',
  factor: 'factoring',
  slope: 'slopeFromPoints',
  standard: 'standardToSlope',
  pointslope: 'pointSlope',
  ps: 'pointSlope',
  pythag: 'pythag',
  trig: 'trig',
  stats: 'stats',
  seq: 'sequences',
  mid: 'midsegment',
  iso: 'isosceles',
  equation: 'linearEq',
  eq: 'linearEq',
  angles: 'triangleAngles',
  tri: 'triangleAngles',
  centroid: 'centroid',
  centroids: 'centroid',
  medians: 'centroid',
  formulas: 'reference',
  formula: 'formula',
  engine: 'formula',
  kinematics: 'kinematics',
  kin: 'kinematics',
  motion: 'kinematics',
  projectile: 'kinematics',
  freefall: 'kinematics',
  forces: 'forces',
  force: 'forces',
  newton: 'forces',
  friction: 'forces',
  incline: 'forces',
  energy: 'energy',
  work: 'energy',
  power: 'energy',
  momentum: 'momentum',
  impulse: 'momentum',
  collision: 'momentum',
  circular: 'circular',
  circle: 'circles',
  orbit: 'circular',
  gravity: 'circular',
  rotation: 'rotation',
  torque: 'rotation',
  seesaw: 'rotation',
  oscillations: 'oscillations',
  spring: 'oscillations',
  pendulum: 'oscillations',
  shm: 'oscillations',
  fluids: 'fluids',
  fluid: 'fluids',
  buoyancy: 'fluids',
  pressure: 'fluids',
  density: 'fluids',
  plug: 'formula',
  ref: 'reference',
  periodic: 'periodicTable',
  table: 'periodicTable',
  elements: 'periodicTable',
  decay: 'nuclearDecay',
  electron: 'electronConfig',
  electrons: 'electronConfig',
  atom: 'atomModel',
  bohr: 'atomModel',
  bond: 'bonding',
  lewis: 'bonding',
  molecule: 'bonding',
  compound: 'bonding',
  bowl: 'fishbowl',
  fish: 'fishbowl',
  ship: 'tripOnDaShip',
  trip: 'tripOnDaShip',
  practice: 'challenge',
  challenge: 'challenge',
  terminal: 'terminal',
  console: 'terminal',
  graph: 'graph',
  sim: 'simulation',
  simulation: 'simulation',
  sandbox: 'simulation',
  timer: 'timer',
  clock: 'clock',
  ruler: 'ruler',
  feedback: 'feedback',
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export type ToolMatch = { ok: true; tool: Openable } | { ok: false; error: string; options?: string[] };

/** Which tool a name means: an exact name or keyword first, then a unique start of one. */
export function resolveTool(query: string, openables: Openable[]): ToolMatch {
  const q = norm(query);
  if (!q) return { ok: false, error: 'Which tool? Try "tools" for the list.' };
  const word = q.replace(/ /g, '');
  const short = Object.hasOwn(SHORT, word) ? SHORT[word] : undefined;
  if (short) {
    const exact = openables.find((o) => o.type === short && !o.data);
    if (exact) return { ok: true, tool: exact };
    const any = openables.find((o) => o.type === short);
    return { ok: true, tool: any ?? { type: short, label: short, names: [q] } };
  }
  const exact = openables.filter((o) => o.names.some((n) => norm(n) === q));
  if (exact.length) return { ok: true, tool: exact[0] };
  const starts = openables.filter((o) => o.names.some((n) => norm(n).startsWith(q)));
  const kinds = [...new Map(starts.map((o) => [o.label, o])).values()];
  if (kinds.length === 1) return { ok: true, tool: kinds[0] };
  if (kinds.length > 1) return { ok: false, error: `"${query}" could be ${kinds.length} tools:`, options: kinds.map((k) => k.label) };
  return { ok: false, error: `No tool called "${query}". Try "tools" for the list.` };
}

/** A word that names exactly one tool: "moles" on its own opens it. Not a guess, so a typo is still a typo. */
export function namesTool(word: string, openables: Openable[]): boolean {
  const q = norm(word);
  return !!q && (Object.hasOwn(SHORT, q.replace(/ /g, '')) || openables.some((o) => norm(o.label) === q));
}

export type WindowMatch = { ok: true; ids: string[] } | { ok: false; error: string; options?: string[] };

/**
 * Which windows a reference means. Numbers count from 1 in `ls` order. A tool
 * name picks the front-most window of that kind. "all" needs `allowAll`.
 */
export function resolveWindows(
  ref: string,
  wins: WinInfo[],
  ctx: { selfId: string | null; thisId: string | null; openables: Openable[]; allowAll?: boolean },
): WindowMatch {
  const r = ref.trim();
  const others = wins.filter((w) => w.id !== ctx.selfId);
  if (!r) return { ok: false, error: 'Which window? Use its number from "ls", a tool name, or "this".' };
  const lower = r.toLowerCase();
  if (lower === 'all') {
    if (!ctx.allowAll) return { ok: false, error: '"all" only works with close, min and restore.' };
    return others.length ? { ok: true, ids: others.map((w) => w.id) } : { ok: false, error: 'No other windows are open.' };
  }
  if (lower === 'this') {
    const id = ctx.thisId && wins.some((w) => w.id === ctx.thisId) ? ctx.thisId : null;
    return id ? { ok: true, ids: [id] } : { ok: false, error: '"this" is the last window you clicked in, and there isn’t one yet.' };
  }
  if (lower === 'last') {
    const w = others[others.length - 1];
    return w ? { ok: true, ids: [w.id] } : { ok: false, error: 'No other windows are open.' };
  }
  if (lower === 'top') {
    const w = [...others].sort((a, b) => b.z - a.z)[0];
    return w ? { ok: true, ids: [w.id] } : { ok: false, error: 'No other windows are open.' };
  }
  const num = /^#?(\d+)$/.exec(r);
  if (num) {
    const w = wins[Number(num[1]) - 1];
    return w ? { ok: true, ids: [w.id] } : { ok: false, error: `There's no window #${num[1]}. "ls" lists them.` };
  }
  // A title or label in quotes (or one that matches as typed).
  const byTitle = (q: string) => wins.filter((w) => norm(w.label).startsWith(norm(q)) || norm(w.title).startsWith(norm(q)));
  const tool = resolveTool(r, ctx.openables);
  if (tool.ok) {
    const kind = wins.filter((w) => w.type === tool.tool.type).sort((a, b) => b.z - a.z);
    if (kind.length) return { ok: true, ids: [kind[0].id] };
  }
  const titled = byTitle(r);
  if (titled.length === 1) return { ok: true, ids: [titled[0].id] };
  if (titled.length > 1) return { ok: false, error: `"${r}" matches ${titled.length} windows. Use a number from "ls":`, options: titled.map((w) => `#${wins.indexOf(w) + 1} ${w.label}`) };
  if (tool.ok) return { ok: false, error: `No ${tool.tool.label} is open. "open ${r}" opens one.` };
  return { ok: false, error: `No window matches "${r}". "ls" lists them.` };
}
