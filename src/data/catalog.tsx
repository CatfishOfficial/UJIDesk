import type { InventoryItem } from '../components/ui/InventoryGrid';
import { TOOL_ICONS } from '../components/ui/icons';
import { PixelIcon, type PixelIconName } from '../components/ui/pixel-icons/PixelIcon';
import { TOOLS } from './tools';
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

/** What a student might type when looking for the bonding tool. */
const BOND_WORDS = ['bond', 'bonding', 'ionic', 'covalent', 'lewis', 'dot diagram', 'lewis structure', 'molecule', 'compound', 'formula', 'polarity', 'polar', 'vsepr', 'shape', 'molar mass', 'ions', 'electron transfer', 'crisscross', 'salt', 'shared electrons', 'molecule shape', 'chemistry'];

export const BACKPACK_ITEMS: BackpackItem[] = [
  tool('standardToSlope', 'Lines', { name: 'Standard → y = mx + b', keywords: ['lineshift', 'standard form', 'slope intercept'] }),
  tool('slopeFromPoints', 'Lines', { name: 'Slope from points', keywords: ['riserun', 'rise over run'] }),
  tool('pointSlope', 'Lines', { keywords: ['point slope', 'equation of a line'] }),
  tool('systems', 'Lines', { name: 'Systems', keywords: ['simultaneous', 'elimination', 'substitution', 'intersection'] }),
  tool('quadratic', 'Algebra', { keywords: ['roots', 'zeros', 'discriminant', 'parabola'] }),
  tool('linearEq', 'Algebra', { keywords: ['solve for x', 'equation', 'variables on both sides', 'multi-step equation', 'linear equation', 'distribute', 'balance'] }),
  tool('factoring', 'Algebra', { keywords: ['trinomial', 'gcf', 'ac method', 'factorise', 'factorize'] }),
  tool('sequences', 'Algebra', { name: 'Sequences', keywords: ['arithmetic', 'geometric', 'series', 'nth term'] }),
  tool('stats', 'Algebra', { name: 'Mean, median, mode', keywords: ['statistics', 'average', 'range', 'data'] }),
  tool('pythag', 'Geometry', { name: 'Pythagorean', keywords: ['hypotenuse', 'right triangle', 'legs'] }),
  tool('area', 'Geometry', { keywords: ['perimeter', 'circumference', 'circle', 'rectangle', 'triangle', 'trapezoid'] }),
  tool('trig', 'Geometry', { name: 'Triangle trig', keywords: ['sohcahtoa', 'sine', 'cosine', 'tangent', 'angle'] }),
  tool('midsegment', 'Geometry', { name: 'Midsegments', keywords: ['midpoint', 'midsegment', 'medial triangle', 'parallel', 'corresponding angles', 'triangle angles'] }),
  tool('triangleAngles', 'Geometry', { keywords: ['triangle angle sum', 'angle sum theorem', '180', 'exterior angle', 'remote interior angles', 'missing angle', 'triangle angles'] }),
  tool('centroid', 'Geometry', { name: 'Centroids', keywords: ['centroid', 'median', 'medians', 'balance point', 'center of mass', 'average of vertices', '2:1', 'two thirds'] }),
  tool('isosceles', 'Geometry', { name: 'Isosceles', keywords: ['isosceles', 'equilateral', 'base angles', 'legs', 'vertex angle', 'congruent sides', 'congruent angles', 'tick marks'] }),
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
  // Physics: every physics solver goes here.
  tool('kinematics', 'Physics', { keywords: ['physics', 'motion', 'velocity', 'acceleration', 'free fall', 'projectile', 'suvat', 'kinematic equations', 'dropped', 'thrown', 'launched', 'river', 'relative velocity'] }),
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

/** The searchable math tool library in the main menu. Planned items are honest about it. */
export interface CatalogItem extends InventoryItem {
  opens?: WindowType;
  /** Initial window data, e.g. a calculator model. */
  data?: Record<string, unknown>;
}

export const MATH_CATALOG: CatalogItem[] = [
  {
    id: 'kinematics',
    name: 'Kinematics',
    description: 'Motion with constant acceleration: the kinematic equations, free fall, projectiles drawn to scale, and river crossings.',
    icon: icon('kinematics'),
    category: 'Physics',
    keywords: ['physics', 'motion', 'velocity', 'acceleration', 'free fall', 'projectile', 'suvat', 'dropped', 'launched', 'relative velocity'],
    opens: 'kinematics',
  },
  {
    id: 'formula',
    name: 'Formula',
    description: 'Any formula with units: give the letters values, pick what to find, and UJI rearranges and works it out step by step.',
    icon: icon('formula'),
    category: 'Formulas',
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
    category: 'Graphing',
    keywords: ['plot', 'function', 'axes', 'coordinate plane', 'graphing calculator', 'desmos', 'circle', 'inequality', 'table', 'slider', 'polar', 'parametric', 'regression', 'trace', 'zoom'],
    opens: 'graph',
  },
  {
    id: 'calculator',
    name: 'Basic calculator',
    description: 'Arithmetic with exact fractions on request and a tape.',
    icon: icon('calculator'),
    category: 'Instruments',
    keywords: ['arithmetic', 'compute'],
    opens: 'calculator',
  },
  {
    id: 'reference',
    name: 'Formula sheet',
    description: 'Slope, lines, geometry and quadratics at a glance.',
    icon: icon('reference'),
    category: 'Instruments',
    keywords: ['formulas', 'reference', 'cheat sheet'],
    opens: 'reference',
  },
  {
    id: 'periodicTable',
    name: 'Periodic table',
    description: 'All 118 elements: masses, categories and electron configurations.',
    icon: icon('periodicTable'),
    category: 'Science',
    keywords: ['chemistry', 'elements', 'atomic number', 'electron configuration'],
    opens: 'periodicTable',
  },
  {
    id: 'nuclearDecay',
    name: 'Nuclear decay',
    description: 'Alpha, beta and positron decay with balanced equations and steps.',
    icon: icon('nuclearDecay'),
    category: 'Science',
    keywords: ['alpha', 'beta', 'positron', 'radioactive', 'isotope', 'physics', 'chemistry'],
    opens: 'nuclearDecay',
  },
  {
    id: 'electronConfig',
    name: 'Electron configuration',
    description: 'Long and short (noble-gas) configurations for atoms and ions, with steps and orbital boxes.',
    icon: icon('electronConfig'),
    category: 'Science',
    keywords: ['electron configuration', 'orbitals', 'aufbau', 'noble gas', 'shorthand', 'ion', 'chemistry'],
    opens: 'electronConfig',
  },
  {
    id: 'bonding',
    name: 'Bonding',
    description: 'Type a formula or pick elements: ionic or covalent, Lewis dot diagrams, a 3D model, shape and polarity, molar mass.',
    icon: icon('bonding'),
    category: 'Science',
    keywords: BOND_WORDS,
    opens: 'bonding',
  },
  {
    id: 'atomModel',
    name: 'Atom model',
    description: 'Any element as a Bohr model, with its electrons circling the nucleus shell by shell.',
    icon: icon('atomModel'),
    category: 'Science',
    keywords: ['atom', 'bohr model', 'electron shells', 'orbit', 'nucleus', 'protons', 'neutrons', 'valence', 'chemistry'],
    opens: 'atomModel',
  },
  {
    id: 'sciCalc',
    name: 'Scientific calculator',
    description: 'Trig in degrees or radians, logs, powers, factorials, ×10ⁿ.',
    icon: X('calcScientific'),
    category: 'Science',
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

/** Calculator models, sharing the same inventory pattern. */
export const CALCULATOR_MODELS: InventoryItem[] = [
  { id: 'basic', name: 'Basic', description: 'Four functions, roots, percent, and a tape.', icon: X('calculator'), category: 'Models' },
  { id: 'scientific', name: 'Scientific', description: 'Trig (degrees or radians), inverses, logs, powers, factorials, ×10ⁿ and Ans.', icon: X('calcScientific'), category: 'Models' },
];
