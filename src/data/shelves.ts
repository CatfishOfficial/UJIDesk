/**
 * Where every tool sits: subjects, the shelves in each, and what's on a shelf,
 * in the order it's shown. The backpack and the All tools page both read this,
 * so moving an id here moves the tool in both. Math topics (data/mathTopics.ts)
 * are one tile in the backpack ("equations") and one card per mode in All tools
 * ("systems", "quadratic", …), so both kinds of id are listed.
 */
export const SHELVES: { subject: string; shelf: string; ids: string }[] = [
  {
    subject: 'Tools',
    shelf: 'Everyday tools',
    ids: 'calculator sciCalc graph formula scratchpad sticky reference periodicTable sigfigs ruler timer terminal',
  },
  {
    subject: 'Math',
    shelf: 'Algebra',
    ids: 'equations linearEq systems quadratic factoring inequality absValue literal lines standardToSlope slopeFromPoints pointSlope wordProblems numbers percent variation exponents polynomials functions',
  },
  { subject: 'Math', shelf: 'Algebra 2', ids: 'expModels logs radicalEq rational nonlinear transforms piecewise conics sequences complex matrices' },
  {
    subject: 'Math',
    shelf: 'Geometry',
    ids: 'angles triangleBasics triangleAngles isosceles triInequality rightTriangles pythag specialRight similarity similar congruence triangleCenters midsegment centroid distance quads area circles solids',
  },
  { subject: 'Math', shelf: 'Trigonometry', ids: 'rightTrig trig trigRatios sightings triangleLaws anyTriangle lawSines lawCosines triArea unitCircle sinusoid trigEq polar' },
  { subject: 'Math', shelf: 'Statistics', ids: 'data stats spread probability counting distributions sampling confidence hypothesis chiSquare' },
  { subject: 'Calculus', shelf: 'Calculus', ids: 'limits derivatives motionCalc relatedRates optimization integrals riemann areaVolume diffEq series' },
  { subject: 'Physics', shelf: 'Motion & forces', ids: 'simulation kinematics vectors forces energy momentum circular rotation oscillations fluids' },
  { subject: 'Physics', shelf: 'Electricity & magnetism', ids: 'electrostatics capacitors circuits rc magnetism induction' },
  { subject: 'Physics', shelf: 'Waves & light', ids: 'waves sound optics interference' },
  { subject: 'Physics', shelf: 'Heat & modern physics', ids: 'heat expansion thermo modern nuclear relativity' },
  { subject: 'Chemistry', shelf: 'Atoms & bonds', ids: 'atomModel electronConfig bonding nuclearDecay' },
  { subject: 'Chemistry', shelf: 'Moles & mixtures', ids: 'moles composition balance stoich gases solutions beer' },
  { subject: 'Chemistry', shelf: 'Reactions', ids: 'thermochem kinetics equilibrium acids gibbs redox electrochem' },
  { subject: 'Biology', shelf: 'Biology', ids: 'microscope enzymes waterPotential dilution dna punnett hardyWeinberg popGrowth energyPyramid footprint' },
  { subject: 'Earth & space', shelf: 'Earth & space', ids: 'maps weather plates quakes dating sky' },
  { subject: 'Your desk', shelf: 'Your desk', ids: 'customize stickers clock fishbowl' },
];

const PLACE = new Map(SHELVES.flatMap(({ subject, shelf, ids }) => ids.split(' ').map((id) => [id, { subject, shelf }] as const)).map(([id, p], at) => [id, { ...p, at }]));

/** The shelf a tool is on. */
export const shelfOf = (id: string) => PLACE.get(id);

/** Puts tools on their shelves, in order. One that isn't listed goes last (and fails shelves.test.ts). */
export function shelve<T extends { id: string }>(items: T[]): (T & { subject: string; category: string })[] {
  const at = (id: string) => PLACE.get(id)?.at ?? Infinity;
  return items.map((i) => ({ ...i, subject: PLACE.get(i.id)?.subject ?? 'Tools', category: PLACE.get(i.id)?.shelf ?? 'More' })).sort((a, b) => (at(a.id) === at(b.id) ? 0 : at(a.id) - at(b.id)));
}
