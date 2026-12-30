import { genSlope, genStandard, rng, type ChallengeTopic } from './challenge';
import { TOPICS } from './challengeTopics';
import type { ProblemType } from './detect';
import { solveKinematics } from '../physics/kinematics';
import { solveTopic, modeOf, findOf } from '../physics/topic';
import { TOPIC_DEFS, isTopicType } from '../physics/topics';
import { PYTHAG_EMPTY, pyMode } from './pythagMulti';
import { isKitType } from '../kits/meta';
import { similarInKit } from '../kits/load';

/** Right triangles with whole sides, for multi-step practice where the first step comes out even. */
const TRIPLES: [number, number, number][] = [
  [3, 4, 5],
  [6, 8, 10],
  [5, 12, 13],
  [8, 6, 10],
  [9, 12, 15],
  [8, 15, 17],
  [12, 5, 13],
  [7, 24, 25],
];

/**
 * "Another one like this": a fresh problem of the same kind, for practising
 * the method again right after a lesson. Built from the practice generators,
 * so every one is solvable.
 */
type Inputs = Record<string, string>;

const AREA_EMPTY: Inputs = { shape: 'rectangle', unit: '', l: '', w: '', s: '', b: '', h: '', s1: '', s2: '', b1: '', b2: '', r: '', d: '' };

const DECAYS: Record<string, [string, string][]> = {
  alpha: [['U', '238'], ['Ra', '226'], ['Po', '210'], ['Th', '232'], ['Am', '241'], ['Rn', '222'], ['Pu', '239'], ['Po', '218']],
  beta: [['C', '14'], ['I', '131'], ['Sr', '90'], ['Co', '60'], ['Cs', '137'], ['H', '3'], ['P', '32'], ['Th', '234']],
  positron: [['Na', '22'], ['F', '18'], ['C', '11'], ['O', '15'], ['N', '13'], ['Cu', '64'], ['Ne', '19'], ['Mg', '23']],
};

// Everyday homework atoms and ions (no exceptions, so "another like this" practises the plain method).
const ATOMS = ['N', 'O', 'F', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'K', 'Ca', 'Sc', 'Ti', 'V', 'Mn', 'Fe', 'Co', 'Ni', 'Zn', 'Ga', 'As', 'Se', 'Br', 'Rb', 'Sr', 'Zr', 'Sn', 'I', 'Ba'];
const IONS: [string, string][] = [['Na', '1+'], ['Mg', '2+'], ['Al', '3+'], ['K', '1+'], ['Ca', '2+'], ['O', '2-'], ['F', '1-'], ['Cl', '1-'], ['S', '2-'], ['N', '3-'], ['Br', '1-'], ['Fe', '2+'], ['Fe', '3+'], ['Co', '2+'], ['Ni', '2+'], ['Zn', '2+'], ['Mn', '2+'], ['Sn', '2+']];

/** Which practice topic a tool's problems belong to. */
export const PRACTICE_TOPIC: Partial<Record<ProblemType, ChallengeTopic>> = {
  standardToSlope: 'standard',
  slopeFromPoints: 'slope',
  pointSlope: 'pointSlope',
  systems: 'systems',
  quadratic: 'quadratic',
  factoring: 'factoring',
  pythag: 'pythag',
  area: 'area',
  trig: 'trig',
  midsegment: 'midsegment',
  isosceles: 'isosceles',
  linearEq: 'linearEq',
  triangleAngles: 'triangleAngles',
  stats: 'stats',
  centroid: 'centroid',
  sequences: 'sequences',
};

export function similarProblem(type: ProblemType, current: Inputs, seed = Math.floor(Math.random() * 1e9)): Inputs | null {
  if (isKitType(type)) return similarInKit(type, current, seed);
  const r = rng(seed);
  /** Generate until the problem has the same shape as the current one. */
  const until = <T,>(make: () => T, ok: (t: T) => boolean): T => {
    let t = make();
    for (let i = 0; i < 60 && !ok(t); i++) t = make();
    return t;
  };
  const differs = (next: Inputs) => Object.keys(next).some((k) => (next[k] ?? '') !== (current[k] ?? ''));
  const fresh = (make: () => Inputs) => until(make, differs);

  switch (type) {
    case 'slopeFromPoints':
      return fresh(() => {
        const p = genSlope(r, 'regular', 's') as { x1: string; y1: string; x2: string; y2: string };
        return { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 };
      });
    case 'standardToSlope':
      return fresh(() => ({ eq: (genStandard(r, 'regular', 's') as { equation: string }).equation }));
    case 'pointSlope':
      if (current.mode === 'points') {
        return fresh(() => {
          const p = genSlope(r, 'regular', 's') as { x1: string; y1: string; x2: string; y2: string };
          return { mode: 'points', x1: p.x1, y1: p.y1, m: '', x2: p.x2, y2: p.y2 };
        });
      }
      return fresh(() => ({ mode: 'slope', ...TOPICS.pointSlope.generate(r, 'regular'), x2: '', y2: '' }));
    case 'systems':
      return fresh(() => TOPICS.systems.generate(r, 'regular'));
    case 'quadratic':
      return fresh(() => TOPICS.quadratic.generate(r, 'regular'));
    case 'factoring':
      return fresh(() => TOPICS.factoring.generate(r, 'regular'));
    case 'pythag': {
      // Same shape as the one just solved, and the answer asked for the same way.
      const mode = pyMode(current);
      const base = { ...PYTHAG_EMPTY, form: current.form ?? '' };
      const inX = (k: string) => /[a-z]/i.test(current[k] ?? '');
      if (mode === 'one' && ['a', 'b', 'c'].some(inX)) {
        // Sides in x that come from a triple: x, x + 2 and 10 is 6, 8, 10.
        return fresh(() => {
          const [p, q, h] = TRIPLES[Math.floor(r() * TRIPLES.length)];
          const e = (v: number) => (v === p ? 'x' : `x + ${v - p}`);
          return { ...base, a: 'x', b: e(q), c: r() < 0.5 ? String(h) : e(h) };
        });
      }
      const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
      const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
      if (mode === 'two') {
        return fresh(() => {
          // Triangle 1 is a triple, so s is whole; triangle 2 then takes s as a leg,
          // with either its other leg or its hypotenuse given.
          const [p, q, h] = pick(TRIPLES);
          return r() < 0.5 ? { ...base, mode: 'two', a: String(p), b: String(q), link: 'a', b2: String(int(2, 15)) } : { ...base, mode: 'two', a: String(p), b: String(q), link: 'a', c2: String(h + int(1, 12)) };
        });
      }
      if (mode === 'trap') {
        return fresh(() => {
          const [w, gap] = pick(TRIPLES);
          const low = int(2, 9);
          return { ...base, mode: 'trap', h1: String(low + gap), h2: String(low), w: String(w) };
        });
      }
      return fresh(() => ({ ...base, ...TOPICS.pythag.generate(r, r() < 0.5 ? 'gentle' : 'regular') }));
    }
    case 'area': {
      const shape = current.shape || 'rectangle';
      const spec = until(
        () => TOPICS.area.generate(r, shape === 'circle' ? 'spicy' : ['triangle', 'parallelogram', 'trapezoid'].includes(shape) ? 'regular' : 'gentle'),
        (s) => s.shape === shape,
      );
      return { ...AREA_EMPTY, ...spec, unit: current.unit || spec.unit };
    }
    case 'trig': {
      if (['angle', 'opp', 'adj', 'hyp'].some((k) => /[a-z]/i.test(current[k] ?? '')))
        return fresh(() => {
          const [m, c] = [2 + Math.floor(r() * 2), 1 + Math.floor(r() * 9)];
          const sides = [['opp', 'hyp'], ['adj', 'hyp'], ['opp', 'adj']][Math.floor(r() * 3)];
          // A steep enough ratio always has an x that works: x + c over m·x.
          return { angle: String(sides[0] === 'adj' ? 25 + Math.floor(r() * 30) : 35 + Math.floor(r() * 20)), opp: '', adj: '', hyp: '', [sides[0]]: `x + ${c}`, [sides[1]]: `${m}x` };
        });
      const byAngle = !!(current.angle ?? '').trim();
      const spec = until(
        () => TOPICS.trig.generate(r, byAngle ? 'regular' : 'spicy'),
        (s) => (byAngle ? !!s.angle : s.want === 'A'),
      );
      return { angle: spec.angle ?? '', opp: spec.opp ?? '', adj: spec.adj ?? '', hyp: spec.hyp ?? '' };
    }
    case 'midsegment': {
      const mode = current.mode === 'lengths' ? 'lengths' : 'angles';
      return until(
        () => TOPICS.midsegment.generate(r, 'regular'),
        (s) => s.mode === mode && differs(s),
      );
    }
    case 'isosceles': {
      const marked = current.marked === 'sides' || current.marked === 'all' ? current.marked : 'angles';
      return until(
        () => TOPICS.isosceles.generate(r, marked === 'all' ? 'spicy' : 'regular'),
        (s) => s.marked === marked && differs(s),
      );
    }
    case 'linearEq': {
      // The same kind: brackets stay brackets, x on both sides stays on both sides.
      const eq = current.eq ?? '';
      const level = /\(/.test(eq) ? 'spicy' : (eq.split('=')[1] ?? '').includes('x') ? 'regular' : 'gentle';
      return until(
        () => TOPICS.linearEq.generate(r, level),
        (s) => differs(s) && (level !== 'spicy' || s.eq.includes('(')),
      );
    }
    case 'centroid': {
      // Same kind: the centroid, a missing corner, a length along a median, or x.
      const shape = (s: Inputs) => (s.mode === 'median' ? (/[a-z]/i.test((s.vg ?? '') + (s.gm ?? '') + (s.vm ?? '')) ? 'x' : 'len') : s.gx || s.gy ? 'corner' : 'centroid');
      const want = shape(current);
      const level = want === 'centroid' ? 'gentle' : want === 'x' ? 'spicy' : 'regular';
      return until(
        () => TOPICS.centroid.generate(r, level),
        (s) => shape(s) === want && differs(s),
      );
    }
    case 'triangleAngles': {
      const mode = current.mode === 'exterior' ? 'exterior' : 'sum';
      const withX = ['ang1', 'ang2', 'ang3', 'ext'].some((k) => /[a-z]/i.test(current[k] ?? ''));
      return until(
        () => TOPICS.triangleAngles.generate(r, mode === 'exterior' ? 'spicy' : withX ? 'regular' : 'gentle'),
        (s) => s.mode === mode && differs(s),
      );
    }
    case 'stats':
      return fresh(() => TOPICS.stats.generate(r, 'regular'));
    case 'kinematics': {
      // The same kind of motion with the same boxes filled, new whole numbers, and only ones that work out.
      const RANGE: Record<string, [number, number]> = { v0: [2, 30], v: [0, 40], a: [-6, 6], t: [1, 10], d: [5, 120], h: [2, 80], angle: [15, 75], y0: [0, 30], vb: [2, 8], vc: [1, 5], w: [20, 200] };
      const filled = Object.keys(RANGE).filter((k) => (current[k] ?? '').trim() && k !== current.find);
      const pick = ([lo, hi]: [number, number]) => String(Math.round(lo + r() * (hi - lo)) || 1);
      const make = () => ({ ...current, ...Object.fromEntries(filled.map((k) => [k, pick(RANGE[k])])) });
      return fresh(() => until(make, (next) => solveKinematics(next).ok));
    }
    case 'sequences': {
      const withN = !!(current.n ?? '').trim();
      return fresh(() => {
        const s = TOPICS.sequences.generate(r, withN ? 'spicy' : 'regular');
        return { terms: s.terms, n: withN ? s.n || String(8 + Math.floor(r() * 10)) : '' };
      });
    }
    case 'electronConfig': {
      const form = current.form || 'long';
      const ion = !!(current.charge ?? '').trim();
      return fresh(() => {
        if (ion) {
          const [el, charge] = IONS[Math.floor(r() * IONS.length)];
          return { el, charge, form };
        }
        return { el: ATOMS[Math.floor(r() * ATOMS.length)], charge: '', form };
      });
    }
    case 'nuclearDecay': {
      const kind = current.type || 'alpha';
      const list = DECAYS[kind] ?? DECAYS.alpha;
      return fresh(() => {
        const [el, a] = list[Math.floor(r() * list.length)];
        return { el, a, type: kind };
      });
    }
    default: {
      if (!isTopicType(type)) return null;
      // A mechanics topic: the same situation and boxes, each number nudged to a nearby tidy one (same sign, same rough size).
      const def = TOPIC_DEFS[type];
      const mode = modeOf(def, current);
      const find = findOf(mode, current);
      const filled = mode.fields.filter((f) => f.key !== find && Number.isFinite(Number(current[f.key])) && (current[f.key] ?? '').trim());
      const nudge = (raw: string) => {
        const n = Number(raw);
        if (n === 0) return '0';
        const v = n * (0.5 + r() * 1.5);
        const mag = 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1);
        return String(Number((Math.round(v / mag) * mag).toPrecision(2)));
      };
      const make = () => ({ ...current, ...Object.fromEntries(filled.map((f) => [f.key, nudge(current[f.key])])) });
      return fresh(() => until(make, (next) => solveTopic(def, next).ok));
    }
  }
}
