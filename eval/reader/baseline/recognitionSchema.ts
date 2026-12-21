import type { WindowType } from '../../../src/state/types';
// .js on purpose: api/recognize.ts runs this file as a plain ES module on Vercel (see there).
import { TOOLS } from '../../../src/data/tools.js';

/**
 * Pure data, no React — this is imported by both the browser (RecognitionDialog,
 * for labels/placeholders) and the api/recognize.ts serverless function (to build
 * the model's prompt and response schema, and to validate whatever it comes back
 * with). Keeping it dependency-free is what makes that second import safe.
 */
export type RecognitionKind = 'equation' | 'points' | 'any' | 'nuclear' | 'electron' | 'pointSlope' | 'system' | 'quadratic' | 'factoring' | 'pythag' | 'area' | 'trig' | 'midsegment' | 'isosceles' | 'linearEq' | 'triangleAngles' | 'centroid' | 'list' | 'sequence';

export interface RecognizableField {
  /** Short name for the review step ("Base 1: 4"). */
  label: string;
  /** What goes here and in what format. Sent to the model as this field's schema description. */
  hint: string;
  /** For a choice rather than free text: the only values the tool accepts ('' = left blank). */
  options?: readonly string[];
}

export interface RecognizableTool {
  type: WindowType;
  kind: RecognitionKind;
  /** What this tool's input is called, for the review step's field label. */
  label: string;
  placeholder: string;
  /** One concrete example, shown to the model as a format guide. */
  example: string;
  /** When the model should pick this tool over the others: what the problem asks for, not just what it mentions. */
  when: string;
  /** The exact field names this tool's Inputs use — read from the tool registry, not hand-copied. */
  fields: string[];
  /** A guide to every one of those fields (recognitionSchema.test.ts keeps the two in step). */
  spec: Record<string, RecognizableField>;
}

export interface UncertainSpan {
  /** 0-based [start, end) character indices into the reading. */
  start: number;
  end: number;
  note: string;
}

export interface StructuredGuess {
  type: WindowType;
  inputs: Record<string, string>;
  /** For a word problem: how the reader turned the story into the tool's numbers, shown to the student with the guess. */
  setup?: string;
  /** Fields whose number the reader gave but the check threw away (worked out or made up): the student fills these in. */
  unsure?: string[];
}

function fieldsOf(type: WindowType): string[] {
  const data = TOOLS[type].initialData() as { inputs?: Record<string, string> };
  return Object.keys(data.inputs ?? {});
}

// Hints are for the reader only (the review step shows labels), so they stay short: the
// prompt's general rules cover how to write values (as written, no units, nothing worked out).
const num = (label: string, hint: string): RecognizableField => ({ label, hint });
/** Corners and sides of a lettered triangle, the way midsegment and isosceles number them. */
const ANGLES = "angles at tri's 1st, 2nd, 3rd letters, in degrees (number or x-expression)";
const SIDES = "sides across from those corners: side1 joins tri's 2nd and 3rd letters (ST for RST), side2 1st–3rd, side3 1st–2nd (number or x-expression)";

const BASE: Omit<RecognizableTool, 'fields'>[] = [
  {
    type: 'standardToSlope',
    kind: 'equation',
    label: 'The equation',
    placeholder: '3x + 4y = 12',
    example: '3x + 4y = 12',
    when: 'One linear equation in x and y, to rewrite as y = mx + b or find its slope and intercept.',
    spec: { eq: { label: 'Equation', hint: 'the equation' } },
  },
  {
    type: 'slopeFromPoints',
    kind: 'points',
    label: 'The two points',
    placeholder: '(2, 3) and (4, 7)',
    example: '(2, 3) and (4, 7)',
    when: 'Two points when only the slope is asked; a slope, grade or rate of change in a story, as two points.',
    spec: {
      x1: num('x₁', 'the two points'),
      y1: num('y₁', 'the two points'),
      x2: num('x₂', 'the two points'),
      y2: num('y₂', 'the two points'),
    },
  },
  {
    type: 'pointSlope',
    kind: 'pointSlope',
    label: 'The point and slope',
    placeholder: '(2, 3), slope 4',
    example: '(2, 3), slope 4',
    when: "A line's equation from a point and a slope, or two points; a start amount plus a steady rate.",
    spec: {
      mode: { label: 'Given', hint: 'a point and a slope, or two points', options: ['slope', 'points'] },
      x1: num('x₁', 'the (first) point'),
      y1: num('y₁', 'the (first) point'),
      m: { label: 'Slope', hint: 'mode slope (or "undefined")' },
      x2: num('x₂', 'mode points'),
      y2: num('y₂', 'mode points'),
    },
  },
  {
    type: 'systems',
    kind: 'system',
    label: 'The two equations',
    placeholder: '2x + 3y = 12, x − y = 1',
    example: '2x + 3y = 12, x - y = 1',
    when: 'Two linear equations in x and y solved together; a story with two unknowns, one equation per fact.',
    spec: {
      eq1: { label: 'Equation 1', hint: 'first equation' },
      eq2: { label: 'Equation 2', hint: 'second equation' },
    },
  },
  {
    type: 'quadratic',
    kind: 'quadratic',
    label: 'The equation',
    placeholder: 'x² − 5x + 6 = 0',
    example: 'x^2 - 5x + 6 = 0',
    when: 'A quadratic equation (x² and =) to solve; a story leading to one, written as that equation.',
    spec: { eq: { label: 'Equation', hint: 'with = and ^' } },
  },
  {
    type: 'factoring',
    kind: 'factoring',
    label: 'The expression',
    placeholder: 'x² + 5x + 6',
    example: '2x^2 + 7x + 3',
    when: 'A quadratic expression to factor (no = sign).',
    spec: { expr: { label: 'Expression', hint: 'with ^, no =' } },
  },
  {
    type: 'pythag',
    kind: 'pythag',
    label: 'The sides',
    placeholder: 'legs 3 and 4',
    example: 'legs 5 and 12',
    when: 'A right triangle with only sides: a missing side, or is it right (ladders, a rectangle\'s diagonal); also two right triangles sharing a side, and right trapezoids. Not for its area.',
    spec: {
      mode: { label: 'Shape', hint: 'one triangle; two right triangles sharing a side (a rectangle cut by its diagonal counts); a right trapezoid, x on the slanted side', options: ['one', 'two', 'trap'] },
      form: { label: 'Answer as', hint: 'radical: simplest radical or exact form; tenth: nearest tenth', options: ['', 'radical', 'tenth'] },
      a: num('Leg a', 'a leg (touches the right angle); triangle 1\'s in mode two'),
      b: num('Leg b', 'the other leg'),
      c: num('Hypotenuse c', 'the side not touching the right-angle corner (often the longest); triangle 1\'s in mode two'),
      link: { label: 'Shared side is', hint: 'mode two: what the shared side is in triangle 2 (c: its hypotenuse; a or b: a leg)', options: ['', 'a', 'b', 'c'] },
      a2: num('Triangle 2 leg a', 'mode two: triangle 2'),
      b2: num('Triangle 2 leg b', 'mode two: triangle 2'),
      c2: num('Triangle 2 hypotenuse', 'mode two: triangle 2'),
      h1: num('Left side', 'mode trap: a parallel side'),
      h2: num('Right side', 'mode trap: the other parallel side'),
      w: num('Width', 'mode trap: the side both stand on at right angles'),
      s: num('Slanted side', 'mode trap: the slanted side'),
    },
  },
  {
    type: 'area',
    kind: 'area',
    label: 'The shape and sizes',
    placeholder: 'circle with radius 5 cm',
    example: 'area of a rectangle 6 by 4 cm',
    when: 'Area, perimeter or circumference of a flat shape; stories too (a garden, a pizza).',
    spec: {
      shape: { label: 'Shape', hint: 'the shape', options: ['rectangle', 'square', 'triangle', 'parallelogram', 'trapezoid', 'circle'] },
      unit: { label: 'Units', hint: 'the length unit given', options: ['', 'mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'mi'] },
      l: num('Length', 'rectangle'),
      w: num('Width', 'rectangle'),
      s: num('Side', 'square'),
      b: num('Base', 'triangle or parallelogram'),
      h: num('Height', 'perpendicular height'),
      s1: num('Side', 'optional, for a perimeter: another side'),
      s2: num('Side', 'optional, for a perimeter: another side'),
      b1: num('Base 1', 'trapezoid: a parallel side'),
      b2: num('Base 2', 'trapezoid: the other parallel side'),
      r: num('Radius', 'circle'),
      d: num('Diameter', 'circle, when no radius'),
    },
  },
  {
    type: 'trig',
    kind: 'trig',
    label: 'The angle and side',
    placeholder: 'angle 35°, hypotenuse 10',
    example: 'angle 35 degrees, hypotenuse 10',
    when: 'A right triangle with an acute angle given or asked for (SOH CAH TOA); elevation and depression stories.',
    spec: {
      angle: num('Angle A', "the acute angle given; if it's asked, empty, and A is that angle"),
      opp: num('Opposite', 'across from A'),
      adj: num('Adjacent', 'between A and the right angle'),
      hyp: num('Hypotenuse', 'across from the right angle'),
    },
  },
  {
    type: 'midsegment',
    kind: 'midsegment',
    label: 'The triangle and its midpoints',
    placeholder: 'D and E are midpoints of AB and AC, BC = 18',
    example: 'In triangle ABC, D and E are the midpoints of AB and AC. BC = 18. Find DE.',
    when: 'A triangle with its side midpoints joined (or a labeled point on each side, joined): an angle, a length, x or a perimeter. Wins over trig and area.',
    spec: {
      mode: { label: 'Finding', hint: 'what is asked', options: ['angles', 'lengths'] },
      tri: { label: 'Big triangle', hint: 'its corner letters in the problem\'s order (RST)' },
      mid1: { label: 'Midpoint of side 2–3', hint: 'midpoint letters on side1, side2, side3' },
      mid2: { label: 'Midpoint of side 1–3', hint: 'midpoint letters on side1, side2, side3' },
      mid3: { label: 'Midpoint of side 1–2', hint: 'midpoint letters on side1, side2, side3' },
      ang1: { label: 'Angle at corner 1', hint: ANGLES },
      ang2: { label: 'Angle at corner 2', hint: ANGLES },
      ang3: { label: 'Angle at corner 3', hint: ANGLES },
      side1: { label: 'Side 2–3', hint: SIDES },
      side2: { label: 'Side 1–3', hint: SIDES },
      side3: { label: 'Side 1–2', hint: SIDES },
      seg1: { label: 'Midsegment ∥ side 2–3', hint: 'midsegments parallel to side1, side2, side3' },
      seg2: { label: 'Midsegment ∥ side 1–3', hint: 'midsegments parallel to side1, side2, side3' },
      seg3: { label: 'Midsegment ∥ side 1–2', hint: 'midsegments parallel to side1, side2, side3' },
      find: { label: 'Find', hint: 'an angle\'s 3 letters (RWU), a segment\'s 2, x, or a triangle\'s 3 for its perimeter' },
    },
  },
  {
    type: 'isosceles',
    kind: 'isosceles',
    label: 'The triangle and its marks',
    placeholder: '∠M ≅ ∠O, MN = 23, MO = 32. Find NO.',
    example: 'In triangle MNO, angle M is congruent to angle O. MN = 23, MO = 32. Find NO.',
    when: 'Two angles or two sides of a triangle marked congruent (matching arcs or ticks), or isosceles or equilateral: a side, an angle, x or the perimeter.',
    spec: {
      marked: { label: 'Marked the same', hint: 'two angles, two sides, or all sides (equilateral)', options: ['angles', 'sides', 'all'] },
      tri: { label: 'Triangle', hint: 'corner letters in the problem\'s order (MNO), else alphabetical' },
      same: { label: 'Which two', hint: 'the marked pair: "∠M, ∠O" or "MN, NO"' },
      ang1: { label: 'Angle at corner 1', hint: 'angles, numbered as in midsegment' },
      ang2: { label: 'Angle at corner 2', hint: 'angles, numbered as in midsegment' },
      ang3: { label: 'Angle at corner 3', hint: 'angles, numbered as in midsegment' },
      side1: { label: 'Side 2–3', hint: 'sides, numbered as in midsegment' },
      side2: { label: 'Side 1–3', hint: 'sides, numbered as in midsegment' },
      side3: { label: 'Side 1–2', hint: 'sides, numbered as in midsegment' },
      find: { label: 'Find', hint: 'a side (NO), a corner (M), x, or perimeter' },
    },
  },
  {
    type: 'triangleAngles',
    kind: 'triangleAngles',
    label: 'The angles',
    placeholder: 'angles x, 3x and 2x',
    example: 'The angles of a triangle measure x, 3x and 2x. Find x.',
    when: 'A triangle\'s angles with no marks or right angle: the angle sum (a missing angle, or x in the angles) or an exterior angle.',
    spec: {
      mode: { label: 'Theorem', hint: 'exterior when an angle outside the triangle is used', options: ['sum', 'exterior'] },
      tri: { label: 'Triangle', hint: 'corner letters (exterior mode: the exterior angle\'s corner in the middle)' },
      ang1: { label: 'Angle 1', hint: 'angles inside, in tri\'s order (number or x-expression); exterior: ang2 is beside it' },
      ang2: { label: 'Angle 2', hint: 'angles inside, in tri\'s order (number or x-expression); exterior: ang2 is beside it' },
      ang3: { label: 'Angle 3', hint: 'angles inside, in tri\'s order (number or x-expression); exterior: ang2 is beside it' },
      ext: { label: 'Exterior angle', hint: 'the exterior angle' },
    },
  },
  {
    type: 'centroid',
    kind: 'centroid',
    label: 'The centroid problem',
    placeholder: 'A(1, 2), B(5, 4), C(3, 9): find the centroid',
    example: 'G is the centroid of triangle ABC. AG = 3x + 2 and GD = x + 4. Find x.',
    when: "A triangle's centroid (where the three medians meet): its coordinates from three corners, a missing corner from the centroid and two corners, or lengths along a median, which the centroid splits 2 : 1.",
    spec: {
      mode: { label: 'Given', hint: 'coords: corners or centroid as (x, y) points; median: lengths along one median', options: ['coords', 'median'] },
      tri: { label: 'Triangle', hint: "corner letters in order (ABC); median: start with the median's corner (A for median AD)" },
      cen: { label: 'Centroid letter', hint: "the centroid's letter (often G or P)" },
      mid: { label: 'Midpoint letter', hint: 'median: the midpoint the median runs to (D in AD)' },
      p1x: { label: 'Corner 1 x', hint: "coords: each corner's x and y, in tri's order; leave the missing corner blank" },
      p1y: { label: 'Corner 1 y', hint: "coords: each corner's x and y, in tri's order; leave the missing corner blank" },
      p2x: { label: 'Corner 2 x', hint: "coords: each corner's x and y, in tri's order; leave the missing corner blank" },
      p2y: { label: 'Corner 2 y', hint: "coords: each corner's x and y, in tri's order; leave the missing corner blank" },
      p3x: { label: 'Corner 3 x', hint: "coords: each corner's x and y, in tri's order; leave the missing corner blank" },
      p3y: { label: 'Corner 3 y', hint: "coords: each corner's x and y, in tri's order; leave the missing corner blank" },
      gx: { label: 'Centroid x', hint: "coords: the centroid's x and y when given; blank when it's what to find" },
      gy: { label: 'Centroid y', hint: "coords: the centroid's x and y when given; blank when it's what to find" },
      vg: { label: 'Corner to centroid', hint: 'median: corner to centroid (AG in median AD), a number or x-expression' },
      gm: { label: 'Centroid to midpoint', hint: 'median: centroid to midpoint (GD), a number or x-expression' },
      vm: { label: 'Whole median', hint: 'median: the whole median (AD), a number or x-expression' },
      find: { label: 'Find', hint: "median: what's asked, vg, gm, vm or x; blank if it doesn't say" },
    },
  },
  {
    type: 'linearEq',
    kind: 'linearEq',
    label: 'The equation',
    placeholder: '6x − 2 = 2x + 22',
    example: '6x - 2 = 2x + 22',
    when: 'A linear equation in one letter to solve (x on one or both sides, brackets, fractions).',
    spec: { eq: { label: 'Equation', hint: 'the equation' } },
  },
  {
    type: 'stats',
    kind: 'list',
    label: 'The numbers',
    placeholder: '3, 7, 7, 2, 9',
    example: 'mean of 3, 7, 7, 2, 9',
    when: 'Mean, median, mode or range of a list of numbers, or of data in a story.',
    spec: { list: { label: 'Numbers', hint: 'every value, comma-separated' } },
  },
  {
    type: 'sequences',
    kind: 'sequence',
    label: 'The terms',
    placeholder: '3, 7, 11, 15, …',
    example: '3, 7, 11, 15, …',
    when: 'An arithmetic or geometric sequence: next term, nth term or a sum; a story with a steady step.',
    spec: {
      terms: { label: 'Terms', hint: 'in order, comma-separated' },
      n: { label: 'Find term', hint: 'a term number the problem names; never counted' },
    },
  },
  {
    type: 'nuclearDecay',
    kind: 'nuclear',
    label: 'The nuclide and decay',
    placeholder: 'Po-210 alpha decay',
    example: 'Po-210 alpha decay',
    when: 'Alpha, beta-minus or positron decay of a nuclide.',
    spec: {
      el: { label: 'Element', hint: 'parent symbol (Po)' },
      a: { label: 'Mass number', hint: 'parent mass number (210)' },
      type: { label: 'Decay', hint: 'beta is beta-minus; positron is beta-plus', options: ['alpha', 'beta', 'positron'] },
    },
  },
  {
    type: 'electronConfig',
    kind: 'electron',
    label: 'The atom or ion',
    placeholder: 'electron configuration of Fe3+',
    example: 'electron configuration of Fe3+',
    when: "An atom's or ion's electron configuration (full, noble-gas or orbital).",
    spec: {
      el: { label: 'Atom or ion', hint: 'symbol only (Fe)' },
      charge: { label: 'Charge', hint: 'as written (2+, 3-); empty if neutral' },
      form: { label: 'Form', hint: 'short: noble-gas, shorthand or condensed', options: ['long', 'short'] },
    },
  },
];

export const RECOGNIZABLE_TOOLS: RecognizableTool[] = BASE.map((t) => ({ ...t, fields: fieldsOf(t.type) }));

export const RECOGNIZABLE_BY_KIND: Partial<Record<RecognitionKind, RecognizableTool>> = Object.fromEntries(RECOGNIZABLE_TOOLS.map((t) => [t.kind, t]));

/**
 * Example text UJI itself shows in grey: the import window's placeholder and the
 * backpack's hint. Each strings several problems together, so it never turns up
 * on real homework, only in a screenshot of UJI.
 */
export const UI_EXAMPLES = {
  importAny: '3x + 4y = 12, or (2, 3) and (4, 7)',
  bag: '3x + 4y = 12, x² − 5x + 6 = 0, or mean of 3, 7, 9',
} as const;

const plainForm = (t: string) =>
  t
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/²/g, '^2')
    .replace(/^(like|e\.g\.)\s*/, '')
    .replace(/[\s.]+/g, '');

/** True when a reading is just one of UJI's own grey examples, read off a screenshot of the app. */
export function isOwnExample(reading: string): boolean {
  const t = plainForm(reading);
  return !!t && Object.values(UI_EXAMPLES).some((e) => plainForm(e) === t);
}

const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅛': '1/8' };
const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** The numbers written in some text, so "x²", "½" and "3.0" compare equal to "x^2", "1/2" and "3". */
function numbersIn(text: string): Set<string> {
  const plain = text
    .replace(/[½⅓⅔¼¾⅕⅛]/g, (c) => ` ${VULGAR[c]} `)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => SUPERSCRIPT.indexOf(c)).join('')}`);
  return new Set((plain.match(/\d*\.?\d+/g) ?? []).map((n) => String(Number(n))));
}

const canon = (n: number) => String(Number(n.toFixed(10)));

/** Number words a story uses for a factor: "twice" is 2, "half" is 1/2 (or 0.5). */
const WORD_FACTORS: [RegExp, string[]][] = [
  [/\b(?:twice|doubles?|doubled|doubling)\b/i, ['2']],
  [/\b(?:triples?|tripled|tripling)\b/i, ['3']],
  [/\b(?:half|halves|halved|halving)\b/i, ['2', '0.5']],
  [/\b(?:thirds?)\b/i, ['3']],
  [/\b(?:quarters?)\b/i, ['4', '0.25']],
  [/\b(?:dozens?)\b/i, ['12']],
];

/**
 * The numbers a reader may put in a tool's fields for this reading: every number
 * it states, plus what setting a story up legitimately adds. 0 and 1 (a ladder's
 * foot at (0, 0), x + y with its 1s), a number word's value (twice → 2), and a
 * percent as a decimal (15% → 0.15, and the 100 of 15/100).
 */
function allowedNumbers(reading: string): Set<string> {
  const seen = numbersIn(reading);
  seen.add('0');
  seen.add('1');
  for (const [re, ns] of WORD_FACTORS) if (re.test(reading)) ns.forEach((n) => seen.add(n));
  for (const m of reading.matchAll(/(\d*\.?\d+)\s*(?:%|percent\b)/gi)) {
    seen.add(canon(Number(m[1]) / 100));
    seen.add('100');
  }
  return seen;
}

/** A field's numbers, leaving out exponents: the 2 in x^2 is part of the form, not a value read or made up. */
const fieldNumbers = (v: string) => numbersIn(v.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, '').replace(/\^\s*\d+/g, ''));

/**
 * A sequence's first terms written out from a start and a step the story states
 * ("20 seats in the first row, 2 more in each row" → 20, 22, 24; "5 cells, doubling" →
 * 5, 10, 20; "grows 5% a year"). The one bit of arithmetic a reader may do.
 */
function termsFromStory(v: string, seen: Set<string>): boolean {
  const xs = v.split(/\s*,\s*/).map(Number);
  if (xs.length < 3 || xs.some((x) => !Number.isFinite(x))) return false;
  const has = (n: number) => seen.has(canon(Math.abs(n)));
  if (!has(xs[0])) return false;
  const d = xs[1] - xs[0];
  if (d !== 0 && has(d) && xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] - d) < 1e-9)) return true;
  if (xs[0] === 0) return false;
  const r = xs[1] / xs[0];
  const geometric = xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] * r) < 1e-9 * Math.max(1, Math.abs(x)));
  return geometric && r !== 1 && (has(r) || has(r - 1) || has(1 - r) || has(1 / r));
}

/**
 * Checks a reader's tool guess against the real registry before anything trusts
 * it: a known tool, only that tool's own fields, and every field present, blank
 * if not given. A choice field has to hold one of its choices — a shape the
 * area tool doesn't know would break it, and a made-up default would quietly
 * open the wrong problem — so otherwise the whole guess goes. Given the reading
 * too, a field holding a number the problem never mentions is cleared: that
 * number was worked out or made up, not read (counting to "term 5" for "the
 * next term", a side found by Pythagoras). Null when there's nothing left worth
 * opening a tool for.
 */
export function checkGuess(type: unknown, inputs: unknown, reading?: string): StructuredGuess | null {
  const tool = RECOGNIZABLE_TOOLS.find((t) => t.type === type);
  if (!tool || !inputs || typeof inputs !== 'object') return null;
  const given = inputs as Record<string, unknown>;
  const seen = reading === undefined ? null : allowedNumbers(reading);
  const out: Record<string, string> = {};
  for (const f of tool.fields) {
    const typed = typeof given[f] === 'string' ? (given[f] as string).trim() : '';
    const options = tool.spec[f].options;
    // A choice matches however it's cased or quoted ("One", "'tenth'", "''" for blank).
    const v = options ? options.find((o) => o.toLowerCase() === typed.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').toLowerCase()) ?? typed : typed;
    if (options && !options.includes(v)) return null;
    const madeUp = !options && seen && [...fieldNumbers(v)].some((n) => !seen.has(n)) && !(tool.type === 'sequences' && f === 'terms' && termsFromStory(v, seen));
    out[f] = madeUp ? '' : v;
  }
  if (tool.type === 'pythag' && reading !== undefined) placeHypotenuse(out, reading);
  // A shape or mode with no numbers to go with it isn't a problem yet.
  return tool.fields.some((f) => !tool.spec[f].options && out[f]) ? { type: tool.type, inputs: out } : null;
}

/**
 * The value the reading says is across from the right angle ("12 is across
 * from the right angle", "hypotenuse = 12", "right angle between 8 and x"
 * with 12 the only other number), or null when it doesn't say.
 */
export function hypotenuseIn(reading: string): string | null {
  const s = reading.toLowerCase().replace(/[−–]/g, '-');
  const N = String.raw`(\d*\.?\d+(?:/\d+)?)`;
  const said =
    new RegExp(String.raw`hyp\w*\??\)?\s*(?:is|of|=|:)?\s*${N}`).exec(s) ??
    new RegExp(String.raw`${N}\s+(?:is\s+)?(?:on\s+)?(?:the\s+)?(?:side\s+)?(?:opposite|across\s+from)\s+the\s+right\s+angle`).exec(s) ??
    new RegExp(String.raw`(?:opposite|across\s+from)\s+the\s+right\s+angle\s*(?:is|=|:)?\s*${N}`).exec(s);
  if (said) return said[1];
  // The two legs meet at the right angle; with one of them x, a single other length is the hypotenuse.
  const between = /right\s+angle\s+between\s+(\S+)\s+and\s+([^\s.,;]+)/.exec(s);
  if (!between) return null;
  const legs = [between[1], between[2]];
  if (!legs.some((l) => /^[a-z]$/.test(l))) return null;
  const others = (s.replace(between[0], ' ').match(/\d*\.?\d+(?:\/\d+)?/g) ?? []).filter((n) => !legs.includes(n));
  return new Set(others).size === 1 ? others[0] : null;
}

/**
 * A one-triangle guess with the hypotenuse in a leg's box, when the reading
 * itself says which side is across from the right angle: the fields follow
 * the reading. (A quick reader can see the right angle and still file the
 * long side as a leg.) Only values already in the guess are moved.
 */
function placeHypotenuse(out: Record<string, string>, reading: string) {
  if (out.mode && out.mode !== 'one') return;
  // The other way round: a side that meets the right angle filed as the hypotenuse goes back to the legs.
  const legs = legsIn(reading);
  if (out.c && legs.includes(out.c)) {
    // Whatever else it gave, off the right angle, is the hypotenuse.
    const other = [out.a, out.b].find((v) => v && !legs.includes(v)) ?? '';
    out.a = legs[0];
    out.b = legs[1] ?? '';
    out.c = other;
    return;
  }
  const h = hypotenuseIn(reading);
  if (!h || out.c === h || (out.a !== h && out.b !== h)) return;
  const rest = [out.a, out.b, out.c].filter(Boolean);
  rest.splice(rest.indexOf(h), 1);
  out.c = h;
  out.a = rest[0] ?? '';
  out.b = rest[1] ?? '';
}

/** The numbers the reading puts at the right angle ("right angle between 4 and 7" is both; "between 9 and x" is 9). */
export function legsIn(reading: string): string[] {
  const between = /right\s+angle\s+between\s+(\S+)\s+and\s+([^\s.,;]+)/i.exec(reading.replace(/[−–]/g, '-'));
  return between ? [between[1], between[2]].filter((v) => /^\d*\.?\d+(?:\/\d+)?$/.test(v)) : [];
}

/**
 * The reader's finished guess, as the import window gets it: re-checked against
 * this build's tools, with the reader's setup note, and every field it can't be
 * sure of (a number the reader gave that the check threw away as worked out or
 * made up). `sure` means nothing is in doubt: a guess, no unclear characters in
 * the reading, and no field emptied. Then the tool can open straight away;
 * otherwise the student checks the guess first.
 */
export function settleGuess(raw: unknown, reading: string, unclear: number): { guess: StructuredGuess | null; sure: boolean } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { type?: unknown; inputs?: unknown; setup?: unknown; unsure?: unknown };
  const checked = checkGuess(r.type, r.inputs, reading);
  if (!checked) return { guess: null, sure: false };
  const given = (r.inputs && typeof r.inputs === 'object' ? r.inputs : {}) as Record<string, unknown>;
  const emptied = Object.keys(checked.inputs).filter((f) => !checked.inputs[f] && typeof given[f] === 'string' && (given[f] as string).trim());
  const earlier = Array.isArray(r.unsure) ? r.unsure.filter((f): f is string => typeof f === 'string' && f in checked.inputs) : [];
  const unsure = [...new Set([...earlier, ...emptied])];
  const setup = typeof r.setup === 'string' ? r.setup.trim() : '';
  const guess: StructuredGuess = { ...checked, ...(setup ? { setup } : {}), ...(unsure.length ? { unsure } : {}) };
  return { guess, sure: !unsure.length && unclear === 0 };
}

/**
 * Inputs for a tool the student picked by hand when nothing recognized the
 * problem: the text goes in the tool's one text box if it has exactly one (the
 * tool then says what doesn't fit), otherwise the tool opens blank.
 */
export function handPickedInputs(type: WindowType, text: string): Record<string, string> {
  const blank = { ...((TOOLS[type].initialData() as { inputs?: Record<string, string> }).inputs ?? {}) };
  const tool = RECOGNIZABLE_TOOLS.find((t) => t.type === type);
  const free = tool ? tool.fields.filter((f) => !tool.spec[f].options) : [];
  return free.length === 1 ? { ...blank, [free[0]]: text } : blank;
}

/**
 * How hard the reader looks. "quick" is the low-effort read every photo starts
 * with; "careful" thinks much longer (and costs more), for the student to ask for when the
 * quick read got something wrong. Anything else a client sends counts as quick.
 */
export type RecognitionTier = 'quick' | 'careful';
export const readTier = (t: unknown): RecognitionTier => (t === 'careful' ? 'careful' : 'quick');

/**
 * The whole reading: the problem's words, then what its figure shows ("m∠T =
 * 98°, W is on RT"). Figure values live only in the picture, so without this
 * checkGuess would treat them as made up and clear them. Facts the text
 * already says aren't repeated.
 */
export function withFigure(text: string, figure: string | undefined): string {
  const t = text.trim();
  const facts = (figure ?? '')
    .split(/(?<=[.;])\s+|\s*;\s*|\n+/)
    .map((f) => f.trim().replace(/[.;]+$/, ''))
    .filter((f) => f && !t.includes(f));
  if (!facts.length) return t;
  const tail = `${facts.join('. ')}.`;
  return t ? `${t}${/[.?!:]$/.test(t) ? '' : '.'} ${tail}` : tail;
}

/**
 * A JSON string value that may still be arriving: decodes from just after the
 * opening quote up to the closing one, or to wherever the text stops (an escape
 * cut off midway waits for the rest). `end` is just past the closing quote.
 */
function partialString(json: string, from: number): { value: string; end: number | null } {
  let out = '';
  const ESC: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
  for (let i = from; i < json.length; i++) {
    const c = json[i];
    if (c === '"') return { value: out, end: i + 1 };
    if (c !== '\\') {
      out += c;
      continue;
    }
    const e = json[i + 1];
    if (e === undefined) break;
    if (e === 'u') {
      const hex = json.slice(i + 2, i + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) break;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 5;
    } else {
      out += ESC[e] ?? e;
      i += 1;
    }
  }
  return { value: out, end: null };
}

/**
 * The reading so far, from the reader's reply while it's still being written:
 * its "text" and then its "figure" (they come first, in that order), read out
 * of JSON that may stop anywhere.
 */
export function partialReading(json: string): { text: string; figure: string; end: number | null } {
  const t = /^\s*\{\s*"text"\s*:\s*"/.exec(json);
  if (!t) return { text: '', figure: '', end: null };
  const text = partialString(json, t[0].length);
  if (text.end === null) return { text: text.value, figure: '', end: null };
  const f = /^\s*,\s*"figure"\s*:\s*"/.exec(json.slice(text.end));
  if (!f) return { text: text.value, figure: '', end: null };
  const figure = partialString(json, text.end + f[0].length);
  // `end`: just past the figure's closing quote, once the whole reading is in.
  return { text: text.value, figure: figure.value, end: figure.end };
}

/**
 * The reader names a tool and lists only the fields the problem gives, as
 * { name, value } pairs, so it doesn't write out every blank field of every
 * tool. This turns that back into a guess for checkGuess: field names matched
 * to the tool's own (any case), blanks filled in there. Null for no tool.
 */
export function guessFromFields(tool: unknown, fields: unknown): { type: string; inputs: Record<string, string> } | null {
  const t = RECOGNIZABLE_TOOLS.find((x) => x.type === tool);
  if (!t || !Array.isArray(fields)) return null;
  const inputs: Record<string, string> = {};
  for (const item of fields) {
    const { name, value } = (item ?? {}) as { name?: unknown; value?: unknown };
    if (typeof name !== 'string' || typeof value !== 'string') continue;
    const f = t.fields.find((k) => k.toLowerCase() === name.trim().toLowerCase());
    if (f && !inputs[f]) inputs[f] = value;
  }
  return { type: t.type, inputs };
}

/** From `from` (just inside an opening bracket), the index just past its matching close, skipping strings; null if not there yet. */
function closeOf(json: string, from: number, open: string, close: string): number | null {
  let depth = 1;
  for (let i = from; i < json.length; i++) {
    const c = json[i];
    if (c === '"') {
      const s = partialString(json, i + 1);
      if (s.end === null) return null;
      i = s.end - 1;
    } else if (c === open) depth++;
    else if (c === close && --depth === 0) return i + 1;
  }
  return null;
}

/**
 * The tool and fields from a reply that broke off later (stuck writing its
 * setup or unsure bits, or out of time): there once its "fields" list is
 * closed. Null before then.
 */
export function partialGuess(json: string): { tool: string; fields: unknown[] } | null {
  const t = /"tool"\s*:\s*"/.exec(json);
  if (!t) return null;
  const tool = partialString(json, t.index + t[0].length);
  if (tool.end === null) return null;
  const f = /"fields"\s*:\s*\[/.exec(json.slice(tool.end));
  if (!f) return null;
  const start = tool.end + f.index + f[0].length;
  const end = closeOf(json, start, '[', ']');
  if (end === null) return null;
  try {
    const fields = JSON.parse(json.slice(start - 1, end));
    return Array.isArray(fields) ? { tool: tool.value, fields } : null;
  } catch {
    return null;
  }
}

/**
 * Everything the reader writes after the reading (a setup note, unsure bits and
 * the tool's fields) fits in a couple of thousand characters. Far more than that
 * means the model is stuck repeating itself: stop it and keep the reading.
 */
export const MAX_AFTER_READING = 2500;

/**
 * One short line for "what it's thinking": the model's own heading for the
 * step it's on (summaries open with "**Checking the labels**"), else its
 * latest sentence, trimmed to fit.
 */
export function thinkingLine(summary: string): string {
  const headings = [...summary.matchAll(/\*\*([^*\n]+?)\*\*/g)].map((m) => m[1].trim()).filter(Boolean);
  const raw = headings.length ? headings[headings.length - 1] : (summary.replace(/\*\*/g, '').trim().split(/(?<=[.!?])\s+/).filter(Boolean).pop() ?? '');
  const line = raw.replace(/\s+/g, ' ').trim();
  return line.length > 90 ? `${line.slice(0, 89).replace(/\s+\S*$/, '')}…` : line;
}

const MAX_UNSURE = 8;

/**
 * Turns the reader's unsure bits, quoted back as exact snippets of its own text
 * (models can't count characters reliably, but they can quote), into spans.
 * Searches forward so a repeated snippet lands on the right occurrence; a
 * snippet that isn't in the text is dropped rather than guessed at.
 */
export function locateUncertain(text: string, items: { snippet: string; note: string }[]): UncertainSpan[] {
  const spans: UncertainSpan[] = [];
  let from = 0;
  for (const { snippet, note } of items) {
    // An unsure bit is a character or a short token ("5", "sin"); anything longer is the
    // reader hedging about something else (which problem to read, say), not a misread.
    if (!snippet || snippet.length > MAX_UNSURE) continue;
    let at = text.indexOf(snippet, from);
    if (at < 0) at = text.indexOf(snippet);
    if (at < 0) continue;
    spans.push({ start: at, end: at + snippet.length, note });
    from = at + snippet.length;
  }
  return spans;
}
