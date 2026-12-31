import type { KitType } from './meta';
import { kitSimilar, type Inputs, type KitModule } from './kit';

/**
 * Loading a kit: each one is its own small file, fetched the first time its
 * window opens (and kept offline by the installed app like everything else).
 */
type Loader = () => Promise<{ default: KitModule }>;

const LOADERS: Record<KitType, Loader> = {
  inequality: () => import('./math/inequality'),
  absValue: () => import('./math/absValue'),
  exponents: () => import('./math/exponents'),
  polynomials: () => import('./math/polynomials'),
  expModels: () => import('./math/expModels'),
  complex: () => import('./math/complex'),
  functions: () => import('./math/functions'),
  logs: () => import('./math/logs'),
  transforms: () => import('./math/transforms'),
  matrices: () => import('./math/matrices'),
  unitCircle: () => import('./math/unitCircle'),
  anyTriangle: () => import('./math/anyTriangle'),
  specialRight: () => import('./math/specialRight'),
  similar: () => import('./math/similar'),
  lawSines: () => import('./math/lawSines'),
  lawCosines: () => import('./math/lawCosines'),
  triArea: () => import('./math/triArea'),
  trigRatios: () => import('./math/trigRatios'),
  sightings: () => import('./math/sightings'),
  circles: () => import('./math/circles'),
  solids: () => import('./math/solids'),
  distance: () => import('./math/distance'),
  angles: () => import('./math/angles'),
  numbers: () => import('./math/numbers'),
  percent: () => import('./math/percent'),
  spread: () => import('./math/spread'),
  counting: () => import('./math/counting'),
  probability: () => import('./math/probability'),
  distributions: () => import('./math/distributions'),
  conics: () => import('./math/conics'),
  rational: () => import('./math/rational'),
  literal: () => import('./math/literal'),
  nonlinear: () => import('./math/nonlinear'),
  vectors: () => import('./science/vectors'),
  sigfigs: () => import('./science/sigfigs'),
  electrostatics: () => import('./science/electrostatics'),
  capacitors: () => import('./science/capacitors'),
  circuits: () => import('./science/circuits'),
  rc: () => import('./science/rc'),
  magnetism: () => import('./science/magnetism'),
  induction: () => import('./science/induction'),
  waves: () => import('./science/waves'),
  sound: () => import('./science/sound'),
  optics: () => import('./science/optics'),
  interference: () => import('./science/interference'),
  heat: () => import('./science/heat'),
  thermo: () => import('./science/thermo'),
  modern: () => import('./science/modern'),
  moles: () => import('./science/moles'),
  composition: () => import('./science/composition'),
  balance: () => import('./science/balance'),
  stoich: () => import('./science/stoich'),
  gases: () => import('./science/gases'),
  solutions: () => import('./science/solutions'),
  thermochem: () => import('./science/thermochem'),
  acids: () => import('./science/acids'),
  equilibrium: () => import('./science/equilibrium'),
  punnett: () => import('./science/punnett'),
  hardyWeinberg: () => import('./science/hardyWeinberg'),
  popGrowth: () => import('./science/popGrowth'),
  dna: () => import('./science/dna'),
  dating: () => import('./science/dating'),
  limits: () => import('./calculus/limits'),
  derivatives: () => import('./calculus/derivatives'),
  integrals: () => import('./calculus/integrals'),
  riemann: () => import('./calculus/riemann'),
  motionCalc: () => import('./calculus/motionCalc'),
  relatedRates: () => import('./calculus/relatedRates'),
  optimization: () => import('./calculus/optimization'),
  areaVolume: () => import('./calculus/areaVolume'),
  diffEq: () => import('./calculus/diffEq'),
  confidence: () => import('./math/confidence'),
  hypothesis: () => import('./math/hypothesis'),
  chiSquare: () => import('./math/chiSquare'),
  congruence: () => import('./math/congruence'),
  triInequality: () => import('./math/triInequality'),
  quads: () => import('./math/quads'),
  variation: () => import('./math/variation'),
  radicalEq: () => import('./math/radicalEq'),
  piecewise: () => import('./math/piecewise'),
  sinusoid: () => import('./math/sinusoid'),
  trigEq: () => import('./math/trigEq'),
  polar: () => import('./math/polar'),
  wordProblems: () => import('./math/wordProblems'),
  kinetics: () => import('./science/kinetics'),
  redox: () => import('./science/redox'),
  electrochem: () => import('./science/electrochem'),
  gibbs: () => import('./science/gibbs'),
  expansion: () => import('./science/expansion'),
  nuclear: () => import('./science/nuclear'),
  microscope: () => import('./science/microscope'),
  waterPotential: () => import('./science/waterPotential'),
  dilution: () => import('./science/dilution'),
  energyPyramid: () => import('./science/energyPyramid'),
  plates: () => import('./science/plates'),
  quakes: () => import('./science/quakes'),
  weather: () => import('./science/weather'),
  sky: () => import('./science/sky'),
  maps: () => import('./science/maps'),
  relativity: () => import('./science/relativity'),
  beer: () => import('./science/beer'),
  enzymes: () => import('./science/enzymes'),
  footprint: () => import('./science/footprint'),
  sampling: () => import('./math/sampling'),
  series: () => import('./calculus/series'),
};

const ready = new Map<KitType, KitModule>();

/** The kit, if it has already loaded. */
export const kitNow = (type: KitType): KitModule | undefined => ready.get(type);

export async function loadKit(type: KitType): Promise<KitModule> {
  const hit = ready.get(type);
  if (hit) return hit;
  const { default: kit } = await LOADERS[type]();
  ready.set(type, kit);
  return kit;
}

/** "Another like this" for a kit's window. Null until the kit has loaded, which an open window's always has. */
export function similarInKit(type: string, current: Inputs, seed: number): Inputs | null {
  const kit = ready.get(type as KitType);
  return kit ? kitSimilar(kit, current, seed) : null;
}
