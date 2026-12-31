import { plainInputs } from '../math/typed';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import type { Inputs, SolvedView } from '../components/tools/problem/types';
import type { WindowType } from '../state/types';

/** Shared by the link tests: every solver's worked examples, solved. */
export interface Solved {
  type: WindowType;
  mode: string;
  inputs: Inputs;
  view: Extract<SolvedView, { ok: true }>;
}
interface Shell {
  type: string;
  solve: (i: Inputs) => SolvedView;
  emptyInputs: Inputs;
  examples: Inputs[];
}

let shell: Shell | null = null;
/** For vi.mock('../components/tools/problem/ProblemShell'): keeps what an older tool hands the shell. */
export const catchShell = async (real: () => Promise<unknown>) => ({
  ...((await real()) as object),
  ProblemShell: (p: Shell) => {
    shell = { ...p, solve: (i) => p.solve(plainInputs(p.type, i)) };
    return null;
  },
});

const OLD: [WindowType, () => Promise<Record<string, unknown>>][] = [
  ['stats', () => import('../components/tools/StatsTool')],
  ['systems', () => import('../components/tools/SystemsTool')],
  ['trig', () => import('../components/tools/TrigTool')],
  ['factoring', () => import('../components/tools/FactoringTool')],
  ['linearEq', () => import('../components/tools/LinearEqTool')],
  ['quadratic', () => import('../components/tools/QuadraticTool')],
  ['centroid', () => import('../components/tools/CentroidTool')],
  ['midsegment', () => import('../components/tools/MidsegmentTool')],
  ['triangleAngles', () => import('../components/tools/TriangleAnglesTool')],
  ['kinematics', () => import('../components/tools/KinematicsTool')],
  ['pythag', () => import('../components/tools/PythagTool')],
  ['pointSlope', () => import('../components/tools/PointSlopeTool')],
  ['sequences', () => import('../components/tools/SequencesTool')],
  ['slopeFromPoints', () => import('../components/tools/SlopeFromPointsTool')],
  ['isosceles', () => import('../components/tools/IsoscelesTool')],
  ['area', () => import('../components/tools/AreaTool')],
  ['standardToSlope', () => import('../components/tools/StandardToSlopeTool')],
  ['nuclearDecay', () => import('../science/NuclearDecayTool')],
  ['electronConfig', () => import('../science/ElectronConfigTool')],
];

type Solvers = Partial<Record<WindowType, { solve: (i: Inputs) => SolvedView; empty: Inputs }>>;
const solvers: Solvers = {};
/** Every solver, for trying inputs in. */
export async function everySolver(): Promise<Solvers> {
  if (!Object.keys(solvers).length) await everyExample();
  return solvers;
}

/** Every example of every solver, worked out. */
export async function everyExample(): Promise<Solved[]> {
  const { KITS } = await import('../kits/meta');
  const { loadKit } = await import('../kits/load');
  const { kitView } = await import('../kits/KitTool');
  const { isTopicKit, kitEmpty } = await import('../kits/kit');
  const { solverOf, topicSolver } = await import('../components/tools/PhysicsTopicTool');
  const { topicEmpty } = await import('../physics/topic');
  const { TOPIC_DEFS, TOPIC_EMPTY, topicExamples } = await import('../physics/topics');
  const out: Solved[] = [];
  const add = (type: WindowType, inputs: Inputs, solve: (i: Inputs) => SolvedView) => {
    const view = solve(inputs);
    if (view.ok) out.push({ type, mode: inputs.mode ?? '', inputs, view });
  };
  for (const { type } of KITS) {
    const kit = await loadKit(type);
    if (isTopicKit(kit)) {
      const empty = topicEmpty(kit.topic);
      const solve = solverOf({ def: kit.topic, empty, examples: [], figure: kit.figure, series: kit.series, things: kit.things });
      solvers[type] = { solve, empty };
      for (const e of kit.examples) add(type, { ...empty, ...e }, solve);
      continue;
    }
    solvers[type] = { solve: (i) => kitView(kit, i), empty: kitEmpty(kit) };
    for (const m of kit.modes) for (const e of m.examples) add(type, { ...kitEmpty(kit), mode: m.id, ...e }, (i) => kitView(kit, i));
  }
  for (const t of Object.keys(TOPIC_DEFS) as (keyof typeof TOPIC_DEFS)[]) {
    solvers[t] = { solve: topicSolver(t), empty: TOPIC_EMPTY[t] };
    for (const e of topicExamples(t)) add(t, { ...TOPIC_EMPTY[t], ...e }, topicSolver(t));
  }
  for (const [type, load] of OLD) {
    const Tool = Object.entries(await load()).find(([k]) => k.endsWith('Tool'))![1] as () => null;
    shell = null;
    renderToString(createElement(Tool as never, { winId: 'w1' }));
    const s = shell as Shell | null;
    if (!s) throw new Error(`${type} didn't reach the shell`);
    solvers[type] = { solve: s.solve, empty: s.emptyInputs };
    for (const e of s.examples) add(type, { ...s.emptyInputs, ...e }, s.solve);
  }
  return out;
}
