import type { InventoryItem } from '../components/ui/InventoryGrid';
import { TOOL_ICONS } from '../components/ui/icons';
import { PixelIcon, type PixelIconName } from '../components/ui/pixel-icons/PixelIcon';
import { TOOLS } from './tools';
import { MATH_TOPICS } from './mathTopics';
import { KITS, type KitShelf } from '../kits/meta';
import type { WindowType } from '../state/types';

const icon = (t: WindowType, size = 32) => {
  const I = TOOL_ICONS[t];
  return <I size={size} />;
};

const X = (name: PixelIconName, size = 32) => <PixelIcon name={name} size={size} />;

/** Backpack contents. Launchers are never consumed. */
export interface BackpackItem extends InventoryItem {
  action: { kind: 'open'; type: WindowType; data?: Record<string, unknown> } | { kind: 'draw' } | { kind: 'stickers' };
}

const tool = (type: WindowType, category: string, extra: Partial<BackpackItem> = {}): BackpackItem => ({
  id: type,
  name: TOOLS[type].title,
  description: TOOLS[type].description,
  tip: TOOLS[type].tip,
  icon: icon(type, 34),
  category,
  action: { kind: 'open', type },
  ...extra,
});

/** A math topic (data/mathTopics.ts) in the backpack: opens on its first mode. */
const topic = (id: string, first: WindowType, description: string, tip: string, keywords: string[]): BackpackItem => ({
  id,
  name: MATH_TOPICS.find((t) => t.id === id)!.title,
  description,
  tip,
  icon: icon(first, 34),
  category: 'Math',
  keywords,
  action: { kind: 'open', type: first },
});

/** What a student might type when looking for the bonding tool. */
const BOND_WORDS = ['bond', 'bonding', 'ionic', 'covalent', 'lewis', 'dot diagram', 'lewis structure', 'molecule', 'compound', 'formula', 'polarity', 'polar', 'vsepr', 'shape', 'molar mass', 'ions', 'electron transfer', 'crisscross', 'salt', 'shared electrons', 'molecule shape', 'chemistry'];

/** What a student might type when looking for the simulation. */
const SIM_WORDS = ['physics', 'sandbox', 'simulation', 'sim', 'lab', 'experiment', 'projectile', 'ramp', 'incline', 'spring', 'pendulum', 'air resistance', 'drag', 'measure', 'friction', 'energy', 'magnet', 'fan', 'motor', 'balloon', 'conveyor'];

/** Search words of the subjects in src/kits that live inside a math topic. */
function kitWords(id: string) {
  return KITS.filter((k) => k.topic === id).flatMap((k) => k.keywords);
}

/** The subjects in src/kits on one shelf. Ones that share a math topic's window are inside that topic instead. */
const kitsOn = (shelf: KitShelf) => KITS.filter((k) => k.category === shelf && !k.topic).map((k) => tool(k.type, k.category, { keywords: k.keywords }));

export const BACKPACK_ITEMS: BackpackItem[] = [
  // Math: one window per topic (data/mathTopics.ts); each opens on its first mode and switches inside.
  topic('lines', 'standardToSlope', 'Slope, slope-intercept and point-slope form: from standard form, two points, or a point and a slope.', 'Every line has a story. Usually it’s y = mx + b.', ['lineshift', 'standard form', 'slope intercept', 'riserun', 'rise over run', 'slope', 'point slope', 'equation of a line', 'y=mx+b', 'intercept']),
  topic('equations', 'linearEq', 'Solve for x, systems, quadratics, factoring, inequalities and absolute value, step by step.', 'Whatever you do to one side, do to the other.', ['solve for x', 'equation', 'variables on both sides', 'multi-step equation', 'linear equation', 'distribute', 'balance', 'simultaneous', 'elimination', 'substitution', 'intersection', 'systems', 'roots', 'zeros', 'discriminant', 'parabola', 'quadratic', 'trinomial', 'gcf', 'ac method', 'factorise', 'factorize', 'factoring', ...kitWords('equations')]),
  topic('triangles', 'pythag', 'Pythagorean theorem, right-triangle trig, angle sums, isosceles triangles, midsegments and centroids.', 'Three sides, three corners, endless homework.', ['hypotenuse', 'right triangle', 'legs', 'pythagorean', 'sohcahtoa', 'sine', 'cosine', 'tangent', 'angle', 'trig', 'midpoint', 'midsegment', 'medial triangle', 'parallel', 'triangle angle sum', 'angle sum theorem', '180', 'exterior angle', 'remote interior angles', 'missing angle', 'triangle angles', 'centroid', 'median', 'medians', 'balance point', '2:1', 'isosceles', 'equilateral', 'base angles', 'vertex angle', 'congruent sides', 'tick marks']),
  topic('area', 'area', TOOLS.area.description, TOOLS.area.tip, ['perimeter', 'circumference', 'circle', 'rectangle', 'triangle', 'trapezoid', 'area']),
  topic('data', 'stats', 'Mean, median, mode and range for a list, and arithmetic and geometric sequences and series.', 'Spot the pattern before it spots you.', ['statistics', 'average', 'range', 'data', 'mean', 'median', 'mode', 'arithmetic', 'geometric', 'series', 'nth term', 'sequences']),
  ...kitsOn('Math'),
  ...kitsOn('Calculus'),
  tool('calculator', 'Instruments'),
  tool('formula', 'Instruments', { name: 'Formula', keywords: ['formula', 'plug in', 'solve for', 'units', 'physics', 'variables', 'rearrange', 'equation', 'kinematics', 'sig figs'] }),
  tool('graph', 'Instruments', { name: 'Graph paper', keywords: ['graphing calculator', 'desmos', 'plot', 'circle', 'inequality', 'table', 'slider', 'polar', 'parametric'] }),
  tool('ruler', 'Instruments'),
  tool('timer', 'Instruments'),
  tool('customize', 'Instruments', { keywords: ['theme', 'themes', 'look', 'style', 'skin', 'colour', 'color', 'dark mode', 'font', 'background', 'wallpaper', 'text size', 'motion', 'personalize', 'customise'] }),
  tool('terminal', 'Instruments', { keywords: ['console', 'command line', 'shell', 'cli', 'uji core', 'python', 'code'] }),
  tool('periodicTable', 'Science', { keywords: ['chemistry', 'elements', 'electron configuration'] }),
  tool('nuclearDecay', 'Science', { keywords: ['alpha', 'beta', 'positron', 'radioactive', 'physics', 'chemistry'] }),
  tool('atomModel', 'Science', { keywords: ['atom', 'bohr', 'bohr model', 'electron shells', 'orbit', 'nucleus', 'protons', 'neutrons', 'chemistry', 'periodic table'] }),
  tool('electronConfig', 'Science', { name: 'Electron config', keywords: ['electron configuration', 'orbitals', 'aufbau', 'noble gas', 'shorthand', 'ions', 'chemistry'] }),
  tool('bonding', 'Science', { keywords: BOND_WORDS }),
  {
    id: 'sciCalc',
    name: 'Scientific calculator',
    description: 'Trig, logs, powers and factorials.',
    tip: 'The calculator, with its sleeves rolled up.',
    icon: X('calcScientific', 34),
    category: 'Science',
    keywords: ['sin', 'cos', 'tan', 'log', 'trig'],
    action: { kind: 'open', type: 'calculator', data: { model: 'scientific' } },
  },
  ...kitsOn('Chemistry'),
  ...kitsOn('Biology & Earth'),
  // Physics: the sandbox, then every physics solver.
  tool('simulation', 'Physics', { keywords: SIM_WORDS }),
  tool('kinematics', 'Physics', { keywords: ['physics', 'motion', 'velocity', 'acceleration', 'free fall', 'projectile', 'suvat', 'kinematic equations', 'dropped', 'thrown', 'launched', 'river', 'relative velocity'] }),
  tool('forces', 'Physics', { keywords: ['physics', 'force', 'newton\'s laws', 'f=ma', 'net force', 'friction', 'incline', 'ramp', 'atwood', 'pulley', 'elevator', 'normal force', 'free body'] }),
  tool('energy', 'Physics', { keywords: ['physics', 'energy', 'kinetic energy', 'potential energy', 'work', 'power', 'joules', 'conservation of energy', 'spring energy', 'watts'] }),
  tool('momentum', 'Physics', { keywords: ['physics', 'momentum', 'impulse', 'collision', 'elastic', 'inelastic', 'explosion', 'centre of mass', 'center of mass', 'conservation of momentum'] }),
  tool('circular', 'Physics', { keywords: ['physics', 'circular motion', 'centripetal', 'banked curve', 'loop', 'gravity', 'gravitation', 'orbit', 'satellite', 'period'] }),
  tool('rotation', 'Physics', { keywords: ['physics', 'rotation', 'torque', 'seesaw', 'lever', 'moment of inertia', 'angular velocity', 'angular acceleration', 'rolling', 'rpm'] }),
  tool('oscillations', 'Physics', { keywords: ['physics', 'oscillation', 'spring', 'pendulum', 'period', 'frequency', 'simple harmonic motion', 'shm', 'amplitude', 'hooke'] }),
  tool('fluids', 'Physics', { keywords: ['physics', 'fluids', 'density', 'pressure', 'buoyancy', 'archimedes', 'float', 'sink', 'bernoulli', 'flow', 'continuity'] }),
  ...kitsOn('Physics'),
  tool('scratchpad', 'Paper'),
  tool('sticky', 'Paper', { badge: '×∞' }),
  tool('reference', 'Paper'),
  {
    id: 'stickers',
    name: 'Stickers',
    description: 'Decorate the board a little.',
    tip: 'Personalization, in moderation.',
    icon: X('stickers', 34),
    category: 'Pockets',
    action: { kind: 'stickers' },
  },
  tool('fishbowl', 'Items'),
  tool('clock', 'Items'),
];

/** The searchable tool library in the main menu. Planned items are honest about it. */
export interface CatalogItem extends InventoryItem {
  opens?: WindowType;
  /** Initial window data, e.g. a calculator model. */
  data?: Record<string, unknown>;
}

const ALL_TOOLS: CatalogItem[] = [
  ...KITS.map((k) => ({ id: k.type, name: k.title, description: k.description, icon: icon(k.type), category: k.shelf ?? k.category, keywords: k.keywords, opens: k.type })),
  {
    id: 'kinematics',
    name: 'Kinematics',
    description: 'Motion with constant acceleration: the kinematic equations, free fall, projectiles drawn to scale, and river crossings.',
    icon: icon('kinematics'),
    category: 'Motion & forces',
    keywords: ['physics', 'motion', 'velocity', 'acceleration', 'free fall', 'projectile', 'suvat', 'dropped', 'launched', 'relative velocity'],
    opens: 'kinematics',
  },
  {
    id: 'forces',
    name: 'Forces',
    description: 'Newton’s laws with free-body arrows: net force, friction, ramps you can tilt, pulleys and elevators.',
    icon: icon('forces'),
    category: 'Motion & forces',
    keywords: ['physics', 'force', 'newton\'s laws', 'f=ma', 'net force', 'friction', 'incline', 'ramp', 'atwood', 'pulley', 'elevator', 'normal force', 'free body'],
    opens: 'forces',
  },
  {
    id: 'energy',
    name: 'Energy',
    description: 'Kinetic and potential energy, work, drops with live energy bars, springs and power.',
    icon: icon('energy'),
    category: 'Motion & forces',
    keywords: ['physics', 'energy', 'kinetic energy', 'potential energy', 'work', 'power', 'joules', 'conservation of energy', 'spring energy', 'watts'],
    opens: 'energy',
  },
  {
    id: 'momentum',
    name: 'Momentum',
    description: 'Momentum and impulse; carts that collide (sticky or bouncy) or fly apart, with the totals checked.',
    icon: icon('momentum'),
    category: 'Motion & forces',
    keywords: ['physics', 'momentum', 'impulse', 'collision', 'elastic', 'inelastic', 'explosion', 'centre of mass', 'center of mass', 'conservation of momentum'],
    opens: 'momentum',
  },
  {
    id: 'circular',
    name: 'Circular motion',
    description: 'Centripetal force, banked curves, loop-the-loops, Newton’s gravity and orbits.',
    icon: icon('circular'),
    category: 'Motion & forces',
    keywords: ['physics', 'circular motion', 'centripetal', 'banked curve', 'loop', 'gravity', 'gravitation', 'orbit', 'satellite', 'period'],
    opens: 'circular',
  },
  {
    id: 'rotation',
    name: 'Rotation',
    description: 'Torque, a seesaw you can balance by dragging, moments of inertia, spinning, and rolling races.',
    icon: icon('rotation'),
    category: 'Motion & forces',
    keywords: ['physics', 'rotation', 'torque', 'seesaw', 'lever', 'moment of inertia', 'angular velocity', 'angular acceleration', 'rolling', 'rpm'],
    opens: 'rotation',
  },
  {
    id: 'oscillations',
    name: 'Oscillations',
    description: 'Springs and pendulums: period, frequency, top speed and energy, bouncing in real time.',
    icon: icon('oscillations'),
    category: 'Motion & forces',
    keywords: ['physics', 'oscillation', 'spring', 'pendulum', 'period', 'frequency', 'simple harmonic motion', 'shm', 'amplitude', 'hooke'],
    opens: 'oscillations',
  },
  {
    id: 'fluids',
    name: 'Fluids',
    description: 'Density, pressure under water, does it float (and how much is under), and flow through pipes.',
    icon: icon('fluids'),
    category: 'Motion & forces',
    keywords: ['physics', 'fluids', 'density', 'pressure', 'buoyancy', 'archimedes', 'float', 'sink', 'bernoulli', 'flow', 'continuity'],
    opens: 'fluids',
  },
  {
    id: 'simulation',
    name: 'Physics Sandbox',
    description: 'Drop in balls, blocks, springs, fans and magnets and play with them while time runs. Freeze it, slow it down, and measure anything.',
    icon: icon('simulation'),
    category: 'Motion & forces',
    keywords: SIM_WORDS,
    opens: 'simulation',
  },
  {
    id: 'formula',
    name: 'Formula',
    description: 'Any formula with units: give the letters values, pick what to find, and UJI rearranges and works it out step by step.',
    icon: icon('formula'),
    category: 'Tools',
    keywords: ['plug in', 'solve for', 'units', 'physics', 'rearrange', 'substitute', 'sig figs', 'kinematics', 'energy', 'force'],
    opens: 'formula',
  },
  {
    id: 'standardToSlope',
    name: 'Standard form → slope-intercept',
    description: 'Ax + By = C becomes y = mx + b, with exact fractions and steps.',
    icon: icon('standardToSlope'),
    category: 'Lines',
    keywords: ['linear', 'equation', 'rearrange', 'lineshift', 'y=mx+b', 'intercept'],
    opens: 'standardToSlope',
  },
  {
    id: 'slopeFromPoints',
    name: 'Slope from two points',
    description: 'Rise over run from two coordinates, including vertical and horizontal lines.',
    icon: icon('slopeFromPoints'),
    category: 'Lines',
    keywords: ['riserun', 'coordinates', 'gradient', 'rise', 'run'],
    opens: 'slopeFromPoints',
  },
  {
    id: 'graph',
    name: 'Graph paper',
    description: 'Graph anything: curves, circles, inequalities, sliders, tables and regressions.',
    icon: icon('graph'),
    category: 'Tools',
    keywords: ['plot', 'function', 'axes', 'coordinate plane', 'graphing calculator', 'desmos', 'circle', 'inequality', 'table', 'slider', 'polar', 'parametric', 'regression', 'trace', 'zoom'],
    opens: 'graph',
  },
  {
    id: 'calculator',
    name: 'Basic calculator',
    description: 'Arithmetic with exact fractions on request and a tape.',
    icon: icon('calculator'),
    category: 'Tools',
    keywords: ['arithmetic', 'compute'],
    opens: 'calculator',
  },
  {
    id: 'reference',
    name: 'Formula sheet',
    description: 'Slope, lines, geometry and quadratics at a glance.',
    icon: icon('reference'),
    category: 'Tools',
    keywords: ['formulas', 'reference', 'cheat sheet'],
    opens: 'reference',
  },
  {
    id: 'periodicTable',
    name: 'Periodic table',
    description: 'All 118 elements: masses, categories and electron configurations.',
    icon: icon('periodicTable'),
    category: 'Atoms & bonds',
    keywords: ['chemistry', 'elements', 'atomic number', 'electron configuration'],
    opens: 'periodicTable',
  },
  {
    id: 'nuclearDecay',
    name: 'Nuclear decay',
    description: 'Alpha, beta and positron decay with balanced equations and steps.',
    icon: icon('nuclearDecay'),
    category: 'Atoms & bonds',
    keywords: ['alpha', 'beta', 'positron', 'radioactive', 'isotope', 'physics', 'chemistry'],
    opens: 'nuclearDecay',
  },
  {
    id: 'electronConfig',
    name: 'Electron configuration',
    description: 'Long and short (noble-gas) configurations for atoms and ions, with steps and orbital boxes.',
    icon: icon('electronConfig'),
    category: 'Atoms & bonds',
    keywords: ['electron configuration', 'orbitals', 'aufbau', 'noble gas', 'shorthand', 'ion', 'chemistry'],
    opens: 'electronConfig',
  },
  {
    id: 'bonding',
    name: 'Bonding',
    description: 'Type a formula or pick elements: ionic or covalent, Lewis dot diagrams, a 3D model, shape and polarity, molar mass.',
    icon: icon('bonding'),
    category: 'Atoms & bonds',
    keywords: BOND_WORDS,
    opens: 'bonding',
  },
  {
    id: 'atomModel',
    name: 'Atom model',
    description: 'Any element as a Bohr model, with its electrons circling the nucleus shell by shell.',
    icon: icon('atomModel'),
    category: 'Atoms & bonds',
    keywords: ['atom', 'bohr model', 'electron shells', 'orbit', 'nucleus', 'protons', 'neutrons', 'valence', 'chemistry'],
    opens: 'atomModel',
  },
  {
    id: 'sciCalc',
    name: 'Scientific calculator',
    description: 'Trig in degrees or radians, logs, powers, factorials, ×10ⁿ.',
    icon: X('calcScientific'),
    category: 'Tools',
    keywords: ['sin', 'cos', 'tan', 'log', 'ln', 'trig'],
    opens: 'calculator',
    data: { model: 'scientific' },
  },
  {
    id: 'pointSlope',
    name: 'Point-slope form',
    description: 'y − y₁ = m(x − x₁) from a point and a slope, or from two points. Also gives y = mx + b and standard form.',
    icon: icon('pointSlope'),
    category: 'Lines',
    keywords: ['equation of a line', 'point slope'],
    opens: 'pointSlope',
  },
  {
    id: 'systems',
    name: 'Systems of equations',
    description: 'Two lines, one intersection (usually). Elimination or substitution, plus parallel and same-line cases.',
    icon: icon('systems'),
    category: 'Systems',
    keywords: ['simultaneous', 'elimination', 'substitution', 'intersection'],
    opens: 'systems',
  },
  {
    id: 'quadratic',
    name: 'Quadratic formula',
    description: 'Roots of ax² + bx + c = 0 as simplified radicals, the discriminant, and the vertex.',
    icon: icon('quadratic'),
    category: 'Quadratics',
    keywords: ['roots', 'zeros', 'discriminant', 'parabola', 'solve'],
    opens: 'quadratic',
  },
  {
    id: 'factoring',
    name: 'Factoring trinomials',
    description: 'ax² + bx + c into two friendly brackets: GCF first, then the AC method, step by step.',
    icon: icon('factoring'),
    category: 'Quadratics',
    keywords: ['trinomial', 'gcf', 'ac method', 'difference of squares', 'perfect square'],
    opens: 'factoring',
  },
  {
    id: 'linearEq',
    name: 'Solve for x',
    description: 'Equations in one unknown, x on both sides, brackets and fractions: each move on both sides, then a check.',
    icon: icon('linearEq'),
    category: 'Algebra',
    keywords: ['solve for x', 'linear equation', 'variables on both sides', 'multi-step', 'distribute', 'combine like terms', 'no solution', 'infinitely many'],
    opens: 'linearEq',
  },
  {
    id: 'triangleAngles',
    name: 'Triangle angles',
    description: 'The angle sum (180°) and exterior angles: a missing angle, or x in the angles, then every angle.',
    icon: icon('triangleAngles'),
    category: 'Geometry',
    keywords: ['triangle angle sum', 'angle sum theorem', 'exterior angle theorem', 'remote interior angles', 'missing angle', '180 degrees'],
    opens: 'triangleAngles',
  },
  {
    id: 'centroid',
    name: 'Centroids',
    description: 'Where a triangle’s medians cross: the average of its corners on a grid, a missing corner, and the 2 : 1 split along a median, with x.',
    icon: icon('centroid'),
    category: 'Geometry',
    keywords: ['centroid', 'median', 'medians of a triangle', 'balance point', 'center of gravity', 'average of the vertices', '2:1 ratio', 'two thirds'],
    opens: 'centroid',
  },
  {
    id: 'pythag',
    name: 'Pythagorean theorem',
    description: 'Missing sides of right triangles, exact roots and decimals, or check if three sides make one.',
    icon: icon('pythag'),
    category: 'Geometry',
    keywords: ['hypotenuse', 'legs', 'right triangle'],
    opens: 'pythag',
  },
  {
    id: 'area',
    name: 'Area & perimeter',
    description: 'Rectangles, squares, triangles, parallelograms, trapezoids and circles, with units.',
    icon: icon('area'),
    category: 'Geometry',
    keywords: ['perimeter', 'circumference', 'circle', 'shapes', 'units'],
    opens: 'area',
  },
  {
    id: 'trig',
    name: 'Right-triangle trig',
    description: 'SOH CAH TOA, with a diagram: missing sides from an angle, or angles from two sides.',
    icon: icon('trig'),
    category: 'Trigonometry',
    keywords: ['sohcahtoa', 'sine', 'cosine', 'tangent', 'inverse'],
    opens: 'trig',
  },
  {
    id: 'midsegment',
    name: 'Triangle midsegments',
    description: 'Midpoints of a triangle’s sides, joined: half the parallel side, solving for x, perimeters, and every angle at a midpoint.',
    icon: icon('midsegment'),
    category: 'Geometry',
    keywords: ['midpoint', 'midsegment', 'medial triangle', 'parallel', 'corresponding angles', 'half'],
    opens: 'midsegment',
  },
  {
    id: 'isosceles',
    name: 'Isosceles & equilateral',
    description: 'Two sides or two angles marked the same: the matching side or angle, the rest from the 180° sum, x in their expressions, and the perimeter.',
    icon: icon('isosceles'),
    category: 'Geometry',
    keywords: ['isosceles', 'equilateral', 'base angles theorem', 'legs', 'vertex angle', 'congruent', 'tick marks', 'arcs'],
    opens: 'isosceles',
  },
  {
    id: 'stats',
    name: 'Mean, median, mode',
    description: 'Summary statistics for a list, with a dot plot.',
    icon: icon('stats'),
    category: 'Statistics',
    keywords: ['average', 'range', 'data'],
    opens: 'stats',
  },
  {
    id: 'sequences',
    name: 'Sequences & series',
    description: 'Arithmetic and geometric patterns: the rule, the nth term, and sums.',
    icon: icon('sequences'),
    category: 'Algebra',
    keywords: ['arithmetic', 'geometric', 'nth term', 'common difference', 'common ratio'],
    opens: 'sequences',
  },
];

/** The library's subjects, and the shelves in each, in the order they're shown. */
export const SUBJECTS: Record<string, string[]> = {
  Math: ['Algebra', 'Lines', 'Quadratics', 'Systems', 'Algebra 2', 'Geometry', 'Trigonometry', 'Statistics'],
  Calculus: ['Derivatives', 'Integrals'],
  Physics: ['Motion & forces', 'Vectors & units', 'Electricity & magnetism', 'Waves & light', 'Heat & quantum'],
  Chemistry: ['Atoms & bonds', 'Amounts & reactions', 'States & solutions', 'Energy & balance', 'Electrons'],
  Biology: ['Cells', 'Genetics', 'Ecology'],
  'Earth & space': ['Earth', 'Space'],
  Tools: ['Tools'],
};
const SHELF_ORDER = Object.values(SUBJECTS).flat();
const subjectOf = (shelf: string) => Object.keys(SUBJECTS).find((s) => SUBJECTS[s].includes(shelf));

export const MATH_CATALOG: CatalogItem[] = ALL_TOOLS.map((c) => ({ ...c, subject: subjectOf(c.category ?? '') })).sort(
  (a, b) => SHELF_ORDER.indexOf(a.category ?? '') - SHELF_ORDER.indexOf(b.category ?? ''),
);

/** Calculator models, sharing the same inventory pattern. */
export const CALCULATOR_MODELS: InventoryItem[] = [
  { id: 'basic', name: 'Basic', description: 'Four functions, roots, percent, and a tape.', icon: X('calculator'), category: 'Models' },
  { id: 'scientific', name: 'Scientific', description: 'Trig (degrees or radians), inverses, logs, powers, factorials, ×10ⁿ and Ans.', icon: X('calcScientific'), category: 'Models' },
];
