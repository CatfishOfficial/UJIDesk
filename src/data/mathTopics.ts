import type { WindowType } from '../state/types';

/**
 * The math solvers, one window per topic. Each mode is still its own solver
 * (and window type, so saved desks keep working); a window shows its topic's
 * name and a bar of the topic's modes, and switching keeps each mode's work
 * (store.switchMode). Import-free apart from types, like data/tools.ts.
 */
export interface MathTopic {
  id: string;
  title: string;
  modes: { type: WindowType; label: string; title: string }[];
}

export const MATH_TOPICS: MathTopic[] = [
  {
    id: 'lines',
    title: 'Lines',
    modes: [
      { type: 'standardToSlope', label: 'Standard form', title: 'Ax + By = C to y = mx + b' },
      { type: 'slopeFromPoints', label: 'Two points', title: 'The slope (and line) through two points' },
      { type: 'pointSlope', label: 'Point-slope', title: 'A line from a point and a slope' },
    ],
  },
  {
    id: 'equations',
    title: 'Equations',
    modes: [
      { type: 'linearEq', label: 'Linear', title: 'Solve for x: one-variable equations, step by step' },
      { type: 'systems', label: 'Systems', title: 'Two equations, two unknowns' },
      { type: 'quadratic', label: 'Quadratics', title: 'ax² + bx + c = 0: roots, vertex and discriminant' },
      { type: 'factoring', label: 'Factoring', title: 'Factor a polynomial' },
      { type: 'inequality', label: 'Inequalities', title: 'Linear, compound and quadratic inequalities' },
      { type: 'absValue', label: '|x|', title: 'Absolute value: equations and inequalities with |bars|' },
      { type: 'rational', label: 'Fractions', title: 'Rational expressions: x on the bottom' },
      { type: 'nonlinear', label: 'Curves', title: 'Where a line, parabola, circle or other curve meet' },
      { type: 'literal', label: 'Rearrange', title: 'Get any letter of a formula on its own' },
    ],
  },
  {
    id: 'rightTriangles',
    title: 'Right triangles',
    modes: [
      { type: 'pythag', label: 'Pythagorean', title: 'a² + b² = c²' },
      { type: 'specialRight', label: 'Special right', title: '45-45-90 and 30-60-90' },
    ],
  },
  {
    id: 'triangleBasics',
    title: 'Triangle basics',
    modes: [
      { type: 'triangleAngles', label: 'Angles', title: 'Angles that add to 180°, and exterior angles' },
      { type: 'isosceles', label: 'Isosceles', title: 'Equal sides, equal base angles' },
      { type: 'triInequality', label: 'Inequality', title: 'Which lengths make a triangle' },
    ],
  },
  {
    id: 'similarity',
    title: 'Similar & congruent',
    modes: [
      { type: 'similar', label: 'Similar', title: 'Scale factor and matching sides' },
      { type: 'congruence', label: 'Congruent', title: 'Which rule proves it, and matching parts' },
    ],
  },
  {
    id: 'triangleCenters',
    title: 'Midpoints & medians',
    modes: [
      { type: 'midsegment', label: 'Midsegments', title: 'Half the third side, and parallel to it' },
      { type: 'centroid', label: 'Centroids', title: 'Where the medians cross' },
    ],
  },
  {
    id: 'rightTrig',
    title: 'Right-triangle trig',
    modes: [
      { type: 'trig', label: 'SOH CAH TOA', title: 'Missing sides and angles of a right triangle' },
      { type: 'trigRatios', label: 'Six ratios', title: 'sin, cos, tan, csc, sec and cot, exact' },
      { type: 'sightings', label: 'Heights & bearings', title: 'Angles of elevation and depression, and trips' },
    ],
  },
  {
    id: 'triangleLaws',
    title: 'Triangle laws',
    modes: [
      { type: 'anyTriangle', label: 'Any triangle', title: 'Any three parts in, the rest out' },
      { type: 'lawSines', label: 'Law of sines', title: 'Sides and the angles across from them' },
      { type: 'lawCosines', label: 'Law of cosines', title: 'Two sides and the angle between, or three sides' },
      { type: 'triArea', label: 'Area', title: '½ab sin C, and Heron’s formula' },
    ],
  },
  {
    id: 'area',
    title: 'Area',
    modes: [{ type: 'area', label: 'Area', title: 'Area and perimeter of common shapes' }],
  },
  {
    id: 'data',
    title: 'Data',
    modes: [
      { type: 'stats', label: 'Averages', title: 'Mean, median, mode and range of a list' },
      { type: 'spread', label: 'Spread', title: 'Box plots, standard deviation and the line of best fit' },
      { type: 'sequences', label: 'Sequences', title: 'Arithmetic and geometric sequences and series' },
    ],
  },
];

const BY_TYPE = new Map<WindowType, MathTopic>(MATH_TOPICS.flatMap((t) => t.modes.map((m) => [m.type, t] as const)));

/** The topic a solver belongs to, if it has siblings to switch between (Area alone has none). */
export const topicOfType = (type: WindowType): MathTopic | undefined => BY_TYPE.get(type);
