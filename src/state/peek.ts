import type { SolvedView } from '../components/tools/problem/types';
import { isKitType } from '../kits/meta';
import { namePlain } from '../math/formula/format';
import { toPlain } from '../math/markup';
import { plainInputs } from '../math/typed';
import { askedFor, partAsked } from './asked';
import type { WindowType } from './types';

type Inputs = Record<string, string>;
type Solve = (inputs: Inputs) => { ok: boolean; answerPlain?: string; details?: { label: string; value: string }[] };

/** The solvers that aren't kits, each fetched the first time it's wanted. */
const SOLVERS: Partial<Record<WindowType, () => Promise<(i: Inputs) => SolvedView>>> = {
  standardToSlope: () => import('../components/tools/StandardToSlopeTool').then((m) => m.solve),
  slopeFromPoints: () => import('../components/tools/SlopeFromPointsTool').then((m) => m.solve),
  pointSlope: () => import('../components/tools/PointSlopeTool').then((m) => m.solve),
  systems: () => import('../components/tools/SystemsTool').then((m) => m.solve),
  linearEq: () => import('../components/tools/LinearEqTool').then((m) => m.solve),
  quadratic: () => import('../components/tools/QuadraticTool').then((m) => m.solve),
  factoring: () => import('../components/tools/FactoringTool').then((m) => m.solve),
  pythag: () => import('../components/tools/PythagTool').then((m) => m.solve),
  trig: () => import('../components/tools/TrigTool').then((m) => m.solve),
  area: () => import('../components/tools/AreaTool').then((m) => m.solve),
  triangleAngles: () => import('../components/tools/TriangleAnglesTool').then((m) => m.solve),
  isosceles: () => import('../components/tools/IsoscelesTool').then((m) => m.solve),
  midsegment: () => import('../components/tools/MidsegmentTool').then((m) => m.solve),
  centroid: () => import('../components/tools/CentroidTool').then((m) => m.solve),
  stats: () => import('../components/tools/StatsTool').then((m) => m.solve),
  sequences: () => import('../components/tools/SequencesTool').then((m) => m.solve),
  electronConfig: () => import('../science/ElectronConfigTool').then((m) => m.solve),
  bonding: () => import('../science/chem/analyze').then(({ analyze }) => (i) => {
    const a = analyze(i.input ?? '');
    if (a.kind === 'error' || a.kind === 'elements') return { ok: false, error: '' };
    const only = a.kind === 'covalent' && a.geometry.shapes.length === 1 ? a.geometry.shapes[0] : null;
    return {
      ok: true, answer: a.pretty, answerPlain: a.name ? `${a.pretty}, ${a.name}` : a.pretty, steps: [], label: a.pretty, workHeader: '', decisions: () => [],
      details: [
        { label: 'Formula', value: a.pretty }, ...(a.name ? [{ label: 'Name', value: a.name }] : []), { label: 'Bonding', value: a.kind === 'facts' ? a.bond : a.kind },
        ...(a.kind === 'covalent' ? [{ label: 'Shape', value: a.geometry.summary }, { label: 'Polarity', value: a.polarity.polar ? 'polar' : 'nonpolar' }] : []),
        ...(only?.angle ? [{ label: 'Bond angle', value: only.angle.replace(/ \(.*/, '') }] : []),
      ],
    } as unknown as SolvedView;
  }),
  nuclearDecay: () => import('../science/NuclearDecayTool').then((m) => m.solve),
  kinematics: () => import('../components/tools/KinematicsTool').then((m) => m.solve),
};
const MECHANICS = ['forces', 'energy', 'momentum', 'circular', 'rotation', 'oscillations', 'fluids'] as const;
for (const t of MECHANICS) SOLVERS[t] = () => import('../components/tools/PhysicsTopicTool').then((m) => m.topicSolver(t));

async function solverFor(type: WindowType): Promise<Solve | null> {
  if (isKitType(type)) {
    const [{ loadKit }, { isTopicKit, runKit }, { solveTopic }] = await Promise.all([import('../kits/load'), import('../kits/kit'), import('../physics/topic')]);
    const kit = await loadKit(type);
    if (!isTopicKit(kit)) return (i) => runKit(kit, i);
    return (i) => {
      const r = solveTopic(kit.topic, i);
      return r.ok ? { ok: true, answerPlain: r.main.map((a) => `${namePlain(a.name)} = ${a.text}`).join(', ') } : { ok: false };
    };
  }
  const load = SOLVERS[type];
  if (!load) return null;
  const solve = await load();
  return (i) => solve(plainInputs(type, i));
}

/** Whether these inputs are a whole problem, ready to solve. Never throws. */
export async function canSolve(type: WindowType, inputs: Inputs): Promise<boolean> {
  try {
    return !!(await solverFor(type))?.(inputs).ok;
  } catch {
    return false;
  }
}

/** Longer than this and it wouldn't fit under the box; the window shows it properly. */
const FITS = 64;

/**
 * The answer a problem will get, before its window opens, for the line under
 * the "Type a problem" box. Null when the solver can't work it out yet, or the
 * answer is too long for one line. When the question names something the tool
 * shows further down ("vertex of …"), that's what it says. Never throws.
 */
export async function peekAnswer(type: WindowType, inputs: Inputs, question = ''): Promise<string | null> {
  try {
    const solve = await solverFor(type);
    const r = solve?.(inputs);
    const range = r?.ok && /\bdomain\s*(?:and|&)\s*(?:the\s+)?range\b|\brange\s*(?:and|&)\s*(?:the\s+)?domain\b/i.test(question) && r.details?.find((d) => d.label === 'Range');
    const said = range ? `${r!.answerPlain}, and ${toPlain(range.value)}` : r?.ok ? (askedFor(question, r.details) ?? partAsked(question, r.answerPlain) ?? r.answerPlain?.trim()) : '';
    // Six roots don't fit on the line: the real ones do.
    if (said && said.length > FITS && type === 'polynomials' && /\di?\b.*i\b/.test(said)) {
      const all = said.split(/,\s+/);
      const real = all.filter((r1) => !/i\b/.test(r1));
      if (real.length && real.length < all.length) return `${real.join(', ')}, and ${all.length - real.length} complex`;
    }
    return said && said.length <= FITS && !said.includes('\n') ? said : null;
  } catch {
    return null;
  }
}
