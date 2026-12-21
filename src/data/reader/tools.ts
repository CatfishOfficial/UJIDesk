import type { WindowType } from '../../state/types';
// .js on purpose: api/recognize.ts runs this file as a plain ES module on Vercel,
// where Node won't guess extensions (TypeScript and Vite both map .js back to .ts).
import { TOOLS } from '../tools.js';

/**
 * The tools a photo can open, as plain data: what each one's fields are called
 * and which choices they take. The browser uses it for labels, and the reader's
 * prompt uses it for the tools the model names itself. No React and no math
 * imports, so the serverless function can load it.
 *
 * Two kinds of tool. The seven shape tools (pythag, trig, area, midsegment,
 * isosceles, triangle angles, centroid) are never named by the model: it lists
 * what the figure shows, and route.ts picks the tool and fills it in. The other
 * eleven are named by the model, with their fields, since there's no figure to
 * go on (`named` below).
 */
export type RecognitionKind = 'equation' | 'points' | 'any' | 'nuclear' | 'electron' | 'pointSlope' | 'system' | 'quadratic' | 'factoring' | 'pythag' | 'area' | 'trig' | 'midsegment' | 'isosceles' | 'linearEq' | 'triangleAngles' | 'centroid' | 'list' | 'sequence';

export interface RecognizableField {
  /** Short name for the review step ("Base 1: 4"). */
  label: string;
  /** For the tools the model names: what goes here and in what format (the prompt's tool guide). */
  hint?: string;
  /** For a choice rather than free text: the only values the tool accepts ('' = left blank). */
  options?: readonly string[];
}

export interface RecognizableTool {
  type: WindowType;
  kind: RecognitionKind;
  /** What this tool's input is called, for the import window's field label. */
  label: string;
  placeholder: string;
  /** One concrete example: a format guide for the model, and a test that the typed-problem router agrees. */
  example: string;
  /** When to pick this tool: what the problem asks for, not just what it mentions. */
  when: string;
  /** True for the tools the model names itself; false for the shape tools, which route.ts picks from the figure. */
  named: boolean;
  /** The exact field names this tool's inputs use, read from the tool registry, not hand-copied. */
  fields: string[];
  /** Every one of those fields (tools.test.ts keeps the two in step). */
  spec: Record<string, RecognizableField>;
}

function fieldsOf(type: WindowType): string[] {
  const data = TOOLS[type].initialData() as { inputs?: Record<string, string> };
  return Object.keys(data.inputs ?? {});
}

const f = (label: string, hint?: string, options?: readonly string[]): RecognizableField => ({ label, ...(hint ? { hint } : {}), ...(options ? { options } : {}) });

/** The area tool's units, in its own order. */
export const UNIT_OPTIONS = ['', 'mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'mi'] as const;
export const SHAPE_OPTIONS = ['rectangle', 'square', 'triangle', 'parallelogram', 'trapezoid', 'circle'] as const;

const BASE: Omit<RecognizableTool, 'fields'>[] = [
  {
    type: 'standardToSlope',
    kind: 'equation',
    named: true,
    label: 'The equation',
    placeholder: '3x + 4y = 12',
    example: '3x + 4y = 12',
    when: 'One linear equation in x and y, to rewrite as y = mx + b or find its slope and intercept.',
    spec: { eq: f('Equation', 'the equation') },
  },
  {
    type: 'slopeFromPoints',
    kind: 'points',
    named: true,
    label: 'The two points',
    placeholder: '(2, 3) and (4, 7)',
    example: '(2, 3) and (4, 7)',
    when: 'The slope through two points; a slope, grade or rate of change in a story, as two points.',
    spec: { x1: f('x₁', 'the first point'), y1: f('y₁', 'the first point'), x2: f('x₂', 'the second point'), y2: f('y₂', 'the second point') },
  },
  {
    type: 'pointSlope',
    kind: 'pointSlope',
    named: true,
    label: 'The point and slope',
    placeholder: '(2, 3), slope 4',
    example: '(2, 3), slope 4',
    when: "A line's equation from a point and a slope, or from two points; a start amount plus a steady rate.",
    spec: {
      mode: f('Given', 'slope: a point and a slope; points: two points', ['slope', 'points']),
      x1: f('x₁', 'the (first) point'),
      y1: f('y₁', 'the (first) point'),
      m: f('Slope', 'mode slope: the slope (or "undefined")'),
      x2: f('x₂', 'mode points: the second point'),
      y2: f('y₂', 'mode points: the second point'),
    },
  },
  {
    type: 'systems',
    kind: 'system',
    named: true,
    label: 'The two equations',
    placeholder: '2x + 3y = 12, x − y = 1',
    example: '2x + 3y = 12, x - y = 1',
    when: 'Two linear equations in x and y solved together; a story with two unknowns, one equation per fact.',
    spec: { eq1: f('Equation 1', 'the first equation'), eq2: f('Equation 2', 'the second equation') },
  },
  {
    type: 'quadratic',
    kind: 'quadratic',
    named: true,
    label: 'The equation',
    placeholder: 'x² − 5x + 6 = 0',
    example: 'x^2 - 5x + 6 = 0',
    when: 'A quadratic equation (x² and =) to solve; a story that leads to one, written as that equation.',
    spec: { eq: f('Equation', 'with = and ^') },
  },
  {
    type: 'factoring',
    kind: 'factoring',
    named: true,
    label: 'The expression',
    placeholder: 'x² + 5x + 6',
    example: '2x^2 + 7x + 3',
    when: 'A quadratic expression to factor (no = sign).',
    spec: { expr: f('Expression', 'with ^, no =') },
  },
  {
    type: 'linearEq',
    kind: 'linearEq',
    named: true,
    label: 'The equation',
    placeholder: '6x − 2 = 2x + 22',
    example: '6x - 2 = 2x + 22',
    when: 'A linear equation in one letter to solve (x on one or both sides, brackets, fractions).',
    spec: { eq: f('Equation', 'the equation') },
  },
  {
    type: 'stats',
    kind: 'list',
    named: true,
    label: 'The numbers',
    placeholder: '3, 7, 7, 2, 9',
    example: 'mean of 3, 7, 7, 2, 9',
    when: 'Mean, median, mode or range of a list of numbers, or of data in a story.',
    spec: { list: f('Numbers', 'every value, comma-separated') },
  },
  {
    type: 'sequences',
    kind: 'sequence',
    named: true,
    label: 'The terms',
    placeholder: '3, 7, 11, 15, …',
    example: '3, 7, 11, 15, …',
    when: 'An arithmetic or geometric sequence: the next term, the nth term or a sum; a story with a steady step.',
    spec: { terms: f('Terms', 'in order, comma-separated'), n: f('Find term', 'a term number the problem names; never counted') },
  },
  {
    type: 'nuclearDecay',
    kind: 'nuclear',
    named: true,
    label: 'The nuclide and decay',
    placeholder: 'Po-210 alpha decay',
    example: 'Po-210 alpha decay',
    when: 'Alpha, beta-minus or positron decay of a nuclide.',
    spec: { el: f('Element', 'the parent symbol (Po)'), a: f('Mass number', 'the parent mass number (210)'), type: f('Decay', 'beta is beta-minus; positron is beta-plus', ['alpha', 'beta', 'positron']) },
  },
  {
    type: 'electronConfig',
    kind: 'electron',
    named: true,
    label: 'The atom or ion',
    placeholder: 'electron configuration of Fe3+',
    example: 'electron configuration of Fe3+',
    when: "An atom's or ion's electron configuration (full, noble-gas or orbital).",
    spec: { el: f('Atom or ion', 'the symbol only (Fe)'), charge: f('Charge', 'as written (2+, 3-); empty if neutral'), form: f('Form', 'short: noble-gas, shorthand or condensed', ['long', 'short']) },
  },
  // ── Shape tools: picked and filled in by route.ts from the figure's facts ──
  {
    type: 'pythag',
    kind: 'pythag',
    named: false,
    label: 'The sides',
    placeholder: 'legs 3 and 4',
    example: 'legs 5 and 12',
    when: 'A right triangle with only sides; two right triangles sharing a side; a right trapezoid.',
    spec: {
      mode: f('Shape', undefined, ['one', 'two', 'trap']),
      form: f('Answer as', undefined, ['', 'radical', 'tenth']),
      a: f('Leg a'),
      b: f('Leg b'),
      c: f('Hypotenuse c'),
      link: f('Shared side is', undefined, ['', 'a', 'b', 'c']),
      a2: f('Triangle 2 leg a'),
      b2: f('Triangle 2 leg b'),
      c2: f('Triangle 2 hypotenuse'),
      h1: f('Left side'),
      h2: f('Right side'),
      w: f('Width'),
      s: f('Slanted side'),
    },
  },
  {
    type: 'area',
    kind: 'area',
    named: false,
    label: 'The shape and sizes',
    placeholder: 'circle with radius 5 cm',
    example: 'area of a rectangle 6 by 4 cm',
    when: 'Area, perimeter or circumference of a flat shape.',
    spec: {
      shape: f('Shape', undefined, SHAPE_OPTIONS),
      unit: f('Units', undefined, UNIT_OPTIONS),
      l: f('Length'),
      w: f('Width'),
      s: f('Side'),
      b: f('Base'),
      h: f('Height'),
      s1: f('Side'),
      s2: f('Side'),
      b1: f('Base 1'),
      b2: f('Base 2'),
      r: f('Radius'),
      d: f('Diameter'),
    },
  },
  {
    type: 'trig',
    kind: 'trig',
    named: false,
    label: 'The angle and side',
    placeholder: 'angle 35°, hypotenuse 10',
    example: 'angle 35 degrees, hypotenuse 10',
    when: 'A right triangle with an acute angle given or asked for.',
    spec: { angle: f('Angle A'), opp: f('Opposite'), adj: f('Adjacent'), hyp: f('Hypotenuse') },
  },
  {
    type: 'midsegment',
    kind: 'midsegment',
    named: false,
    label: 'The triangle and its midpoints',
    placeholder: 'D and E are midpoints of AB and AC, BC = 18',
    example: 'In triangle ABC, D and E are the midpoints of AB and AC. BC = 18. Find DE.',
    when: 'A triangle with its side midpoints joined.',
    spec: {
      mode: f('Finding', undefined, ['angles', 'lengths']),
      tri: f('Big triangle'),
      mid1: f('Midpoint of side 2–3'),
      mid2: f('Midpoint of side 1–3'),
      mid3: f('Midpoint of side 1–2'),
      ang1: f('Angle at corner 1'),
      ang2: f('Angle at corner 2'),
      ang3: f('Angle at corner 3'),
      side1: f('Side 2–3'),
      side2: f('Side 1–3'),
      side3: f('Side 1–2'),
      seg1: f('Midsegment ∥ side 2–3'),
      seg2: f('Midsegment ∥ side 1–3'),
      seg3: f('Midsegment ∥ side 1–2'),
      find: f('Find'),
    },
  },
  {
    type: 'isosceles',
    kind: 'isosceles',
    named: false,
    label: 'The triangle and its marks',
    placeholder: '∠M ≅ ∠O, MN = 23, MO = 32. Find NO.',
    example: 'In triangle MNO, angle M is congruent to angle O. MN = 23, MO = 32. Find NO.',
    when: 'Two angles or two sides of a triangle marked the same, or an isosceles or equilateral triangle.',
    spec: {
      marked: f('Marked the same', undefined, ['angles', 'sides', 'all']),
      tri: f('Triangle'),
      same: f('Which two'),
      ang1: f('Angle at corner 1'),
      ang2: f('Angle at corner 2'),
      ang3: f('Angle at corner 3'),
      side1: f('Side 2–3'),
      side2: f('Side 1–3'),
      side3: f('Side 1–2'),
      find: f('Find'),
    },
  },
  {
    type: 'triangleAngles',
    kind: 'triangleAngles',
    named: false,
    label: 'The angles',
    placeholder: 'angles x, 3x and 2x',
    example: 'The angles of a triangle measure x, 3x and 2x. Find x.',
    when: "A triangle's angles with no marks: the angle sum or an exterior angle.",
    spec: { mode: f('Theorem', undefined, ['sum', 'exterior']), tri: f('Triangle'), ang1: f('Angle 1'), ang2: f('Angle 2'), ang3: f('Angle 3'), ext: f('Exterior angle') },
  },
  {
    type: 'centroid',
    kind: 'centroid',
    named: false,
    label: 'The centroid problem',
    placeholder: 'A(1, 2), B(5, 4), C(3, 9): find the centroid',
    example: 'G is the centroid of triangle ABC. AG = 3x + 2 and GD = x + 4. Find x.',
    when: "A triangle's centroid: from corners on a grid, or lengths along a median.",
    spec: {
      mode: f('Given', undefined, ['coords', 'median']),
      tri: f('Triangle'),
      cen: f('Centroid letter'),
      mid: f('Midpoint letter'),
      p1x: f('Corner 1 x'),
      p1y: f('Corner 1 y'),
      p2x: f('Corner 2 x'),
      p2y: f('Corner 2 y'),
      p3x: f('Corner 3 x'),
      p3y: f('Corner 3 y'),
      gx: f('Centroid x'),
      gy: f('Centroid y'),
      vg: f('Corner to centroid'),
      gm: f('Centroid to midpoint'),
      vm: f('Whole median'),
      find: f('Find'),
    },
  },
];

export const RECOGNIZABLE_TOOLS: RecognizableTool[] = BASE.map((t) => ({ ...t, fields: fieldsOf(t.type) }));

export const RECOGNIZABLE_BY_KIND: Partial<Record<RecognitionKind, RecognizableTool>> = Object.fromEntries(RECOGNIZABLE_TOOLS.map((t) => [t.kind, t]));

/** The tools the model may name itself, in the order its guide lists them. */
export const MODEL_TOOLS = RECOGNIZABLE_TOOLS.filter((t) => t.named);
export const MODEL_TOOL_TYPES = MODEL_TOOLS.map((t) => t.type) as [WindowType, ...WindowType[]];

export const toolFor = (type: unknown) => RECOGNIZABLE_TOOLS.find((t) => t.type === type);

/**
 * Example text UJI itself shows in grey: the import window's placeholder and the
 * backpack's hint. Each strings several problems together, so it never turns up
 * on real homework, only in a screenshot of UJI.
 */
export const UI_EXAMPLES = {
  importAny: '3x + 4y = 12, or (2, 3) and (4, 7)',
  bag: '3x + 4y = 12, x² − 5x + 6 = 0, or mean of 3, 7, 9',
} as const;
