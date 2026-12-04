import type { WindowType } from '../state/types';
// .js on purpose: api/recognize.ts runs this file as a plain ES module on Vercel (see there).
import { TOOLS } from './tools.js';

/**
 * Pure data, no React — this is imported by both the browser (RecognitionDialog,
 * for labels/placeholders) and the api/recognize.ts serverless function (to build
 * the model's prompt and response schema, and to validate whatever it comes back
 * with). Keeping it dependency-free is what makes that second import safe.
 */
export type RecognitionKind = 'equation' | 'points' | 'any' | 'nuclear' | 'electron' | 'pointSlope' | 'system' | 'quadratic' | 'factoring' | 'pythag' | 'area' | 'trig' | 'midsegment' | 'isosceles' | 'list' | 'sequence';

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

const NUM = 'A plain number as written: whole, decimal or fraction (4, -2.5, 3/4), no units.';
const num = (label: string, what: string): RecognizableField => ({ label, hint: `${what} ${NUM}` });

const BASE: Omit<RecognizableTool, 'fields'>[] = [
  {
    type: 'standardToSlope',
    kind: 'equation',
    label: 'The equation',
    placeholder: '3x + 4y = 12',
    example: '3x + 4y = 12',
    when: 'One linear equation in x and y to rewrite as y = mx + b, or to find its slope and y-intercept.',
    spec: { eq: { label: 'Equation', hint: 'The linear equation as written, with x and y (e.g. 3x + 4y = 12).' } },
  },
  {
    type: 'slopeFromPoints',
    kind: 'points',
    label: 'The two points',
    placeholder: '(2, 3) and (4, 7)',
    example: '(2, 3) and (4, 7)',
    when: 'Two points, when the question asks only for the slope, not for the line\'s equation. Also a slope, steepness, grade or rate of change in a story (a ladder, ramp, roof or hill; a value at two times), set up as two points.',
    spec: {
      x1: num('x₁', 'x of the first point.'),
      y1: num('y₁', 'y of the first point.'),
      x2: num('x₂', 'x of the second point.'),
      y2: num('y₂', 'y of the second point.'),
    },
  },
  {
    type: 'pointSlope',
    kind: 'pointSlope',
    label: 'The point and slope',
    placeholder: '(2, 3), slope 4',
    example: '(2, 3), slope 4',
    when: 'Writing the equation of a line: through a point with a given slope (mode "slope"), or through two points (mode "points", e.g. "write the equation of the line through (1, 2) and (3, 8)"). Also a story with a starting amount and a steady rate (a fee plus a cost per mile), as the point (0, start) with the rate as the slope, and a story giving two moments, as two points.',
    spec: {
      mode: { label: 'Given', hint: '"slope" when the problem gives one point and a slope; "points" when it gives two points (the line through them).', options: ['slope', 'points'] },
      x1: num('x₁', 'x of the (first) point.'),
      y1: num('y₁', 'y of the (first) point.'),
      m: { label: 'Slope', hint: 'The slope when mode is "slope": a number or fraction (2, -3/4), or "undefined" for a vertical line. Empty when mode is "points".' },
      x2: num('x₂', 'x of the second point when mode is "points"; empty otherwise.'),
      y2: num('y₂', 'y of the second point when mode is "points"; empty otherwise.'),
    },
  },
  {
    type: 'systems',
    kind: 'system',
    label: 'The two equations',
    placeholder: '2x + 3y = 12, x − y = 1',
    example: '2x + 3y = 12, x - y = 1',
    when: 'Two linear equations in x and y to solve together. Also a story with two unknowns and two facts about them (tickets, coins, ages, two numbers), written as two equations.',
    spec: {
      eq1: { label: 'Equation 1', hint: 'The first equation in x and y (e.g. 2x + 3y = 12).' },
      eq2: { label: 'Equation 2', hint: 'The second equation in x and y (e.g. x - y = 1).' },
    },
  },
  {
    type: 'quadratic',
    kind: 'quadratic',
    label: 'The equation',
    placeholder: 'x² − 5x + 6 = 0',
    example: 'x^2 - 5x + 6 = 0',
    when: 'A quadratic equation (an x² term and an = sign) to solve: its roots, zeros or solutions. Also a story that leads to one (a rectangle with x in both sides and a given area, a height formula set to a value), written as that equation.',
    spec: { eq: { label: 'Equation', hint: 'The quadratic equation to solve, with an = sign and ^ for powers (e.g. x^2 - 5x + 6 = 0).' } },
  },
  {
    type: 'factoring',
    kind: 'factoring',
    label: 'The expression',
    placeholder: 'x² + 5x + 6',
    example: '2x^2 + 7x + 3',
    when: 'A quadratic expression to factor (no = sign, or it says to factor).',
    spec: { expr: { label: 'Expression', hint: 'The polynomial to factor, with no = sign and ^ for powers (e.g. 2x^2 + 7x + 3).' } },
  },
  {
    type: 'pythag',
    kind: 'pythag',
    label: 'The sides',
    placeholder: 'legs 3 and 4',
    example: 'legs 5 and 12',
    when: 'A right triangle where only sides matter: a missing side, or whether three lengths make a right triangle. No angle besides the right angle is given or asked for. Stories too: a ladder against a wall, a rectangle\'s diagonal, walking north then east. Also multi-step figures (mode "two"): two right triangles that share a side, or a rectangle with a right triangle on one side and its diagonal drawn; and a right trapezoid (mode "trap"): a four-sided shape with right angles at both ends of one side, x on the slanted side. It wins over "area" for these unless the area or perimeter is asked for.',
    spec: {
      mode: {
        label: 'Shape',
        hint: '"one" for a single right triangle. "two" for two right triangles sharing a side (a rectangle cut by a diagonal counts as a right triangle: its sides are the legs and the diagonal is the hypotenuse). "trap" for a right trapezoid: two parallel sides standing on right angles at the ends of a third side, and a slanted fourth side.',
        options: ['one', 'two', 'trap'],
      },
      form: { label: 'Answer as', hint: '"radical" when the problem asks for simplest radical form (or exact form); "tenth" when it asks to round to the nearest tenth; empty otherwise.', options: ['', 'radical', 'tenth'] },
      a: num('Leg a', 'Mode "one": one leg, a side touching the right angle. Mode "two": a leg of triangle 1, the triangle with two sides given. Empty if it is the side to find, or (mode "two") the side shared with triangle 2.'),
      b: num('Leg b', 'The other leg (of triangle 1 in mode "two"). Empty if it is the side to find or the shared side.'),
      c: num('Hypotenuse c', 'The hypotenuse (of triangle 1 in mode "two"): the side across from the right angle, not touching it. Empty if it is the side to find or the shared side.'),
      link: {
        label: 'Shared side is',
        hint: 'Mode "two" only: which side of triangle 2 (the triangle with x) the shared side is. "c" when it sits across from triangle 2\'s right angle (its hypotenuse); "a" or "b" when it touches that right angle (a leg: "a" unless a2 is already used by the other given leg). Empty for modes "one" and "trap".',
        options: ['', 'a', 'b', 'c'],
      },
      a2: num('Triangle 2 leg a', 'Mode "two" only: triangle 2\'s leg a. Empty when link is "a" (it is the shared side) or it is x.'),
      b2: num('Triangle 2 leg b', 'Mode "two" only: triangle 2\'s leg b. Empty when link is "b" or it is x.'),
      c2: num('Triangle 2 hypotenuse', 'Mode "two" only: triangle 2\'s hypotenuse, across from its right angle. Empty when link is "c" or it is x.'),
      h1: num('Left side', 'Mode "trap" only: one of the two parallel sides (the left one as drawn).'),
      h2: num('Right side', 'Mode "trap" only: the other parallel side.'),
      w: num('Width', 'Mode "trap" only: the side both parallel sides stand on at right angles. Empty if it is x.'),
      s: num('Slanted side', 'Mode "trap" only: the fourth, slanted side. Empty if it is x.'),
    },
  },
  {
    type: 'area',
    kind: 'area',
    label: 'The shape and sizes',
    placeholder: 'circle with radius 5 cm',
    example: 'area of a rectangle 6 by 4 cm',
    when: 'The area, perimeter or circumference of a rectangle, square, triangle, parallelogram, trapezoid or circle, including a right triangle\'s area, and in stories (a garden, room, pool or pizza).',
    spec: {
      shape: { label: 'Shape', hint: 'Which shape the problem is about.', options: ['rectangle', 'square', 'triangle', 'parallelogram', 'trapezoid', 'circle'] },
      unit: { label: 'Units', hint: 'The length unit given, or empty if none is.', options: ['', 'mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'mi'] },
      l: num('Length', 'Rectangle only: the length.'),
      w: num('Width', 'Rectangle only: the width.'),
      s: num('Side', 'Square only: the side.'),
      b: num('Base', 'Triangle or parallelogram: the base.'),
      h: num('Height', 'Triangle, parallelogram or trapezoid: the perpendicular height.'),
      s1: num('Side', 'Optional, for the perimeter: a triangle\'s second side, a parallelogram\'s slanted side, or a trapezoid\'s first leg.'),
      s2: num('Side', 'Optional, for the perimeter: a triangle\'s third side or a trapezoid\'s second leg.'),
      b1: num('Base 1', 'Trapezoid only: one of the parallel sides.'),
      b2: num('Base 2', 'Trapezoid only: the other parallel side.'),
      r: num('Radius', 'Circle only: the radius.'),
      d: num('Diameter', 'Circle only: the diameter, when no radius is given.'),
    },
  },
  {
    type: 'trig',
    kind: 'trig',
    label: 'The angle and side',
    placeholder: 'angle 35°, hypotenuse 10',
    example: 'angle 35 degrees, hypotenuse 10',
    when: 'A right triangle with an acute angle given or asked for: a side from an angle and a side, or an angle from two sides (SOH CAH TOA). Stories too: angles of elevation and depression, ramps, ladders and shadows.',
    spec: {
      angle: num('Angle A', 'Angle A: the acute angle the problem gives, in degrees, no ° sign. Empty when the problem asks for the angle; then A is the angle it asks for. opp and adj are named from A.'),
      opp: num('Opposite', 'The side across from angle A: with lettered corners, the side that touches the right angle but not A. Empty if not given.'),
      adj: num('Adjacent', 'The side between angle A and the right angle: with lettered corners, the side joining those two corners. Empty if not given.'),
      hyp: num('Hypotenuse', 'The side across from the right angle: with lettered corners, the side that doesn\'t touch it. Empty if not given.'),
    },
  },
  {
    type: 'midsegment',
    kind: 'midsegment',
    label: 'The triangle and its midpoints',
    placeholder: 'D and E are midpoints of AB and AC, BC = 18',
    example: 'In triangle ABC, D and E are the midpoints of AB and AC. BC = 18. Find DE.',
    when: 'A triangle with the midpoints of its sides joined (a midsegment, or an inner triangle "formed by connecting the midpoints"): an angle at a midpoint or in the inner triangle, a midsegment or side (half or double, or x in their expressions), or a perimeter. It wins over "trig" and "area" whenever midpoints are joined.',
    spec: {
      mode: { label: 'Finding', hint: '"angles" when the question asks for an angle measure; "lengths" when it asks for a length, x in a length expression, or a perimeter.', options: ['angles', 'lengths'] },
      tri: { label: 'Big triangle', hint: 'The three corner letters of the big triangle (the one whose sides have the midpoints), in the order the problem names it, e.g. RST. Empty if its corners are unlabeled.' },
      mid1: { label: 'Midpoint of side 2–3', hint: 'The letter at the midpoint of the side joining the 2nd and 3rd letters of tri (for RST: the midpoint of ST). Read it from the problem or the figure. Empty if unlabeled.' },
      mid2: { label: 'Midpoint of side 1–3', hint: 'The letter at the midpoint of the side joining the 1st and 3rd letters of tri (for RST: the midpoint of RT). Empty if unlabeled.' },
      mid3: { label: 'Midpoint of side 1–2', hint: 'The letter at the midpoint of the side joining the 1st and 2nd letters of tri (for RST: the midpoint of RS). Empty if unlabeled.' },
      ang1: { label: 'Angle at corner 1', hint: 'The big triangle\'s angle at the 1st letter of tri (∠R for RST), in degrees with no ° sign: a number, or an expression in x exactly as written (2x + 5). Empty if not given.' },
      ang2: { label: 'Angle at corner 2', hint: 'The big triangle\'s angle at the 2nd letter of tri (∠S for RST), in degrees with no ° sign: a number, or an expression in x exactly as written. Empty if not given.' },
      ang3: { label: 'Angle at corner 3', hint: 'The big triangle\'s angle at the 3rd letter of tri (∠T for RST), in degrees with no ° sign: a number, or an expression in x exactly as written. Empty if not given.' },
      side1: { label: 'Side 2–3', hint: 'Length of the big triangle\'s side joining the 2nd and 3rd letters of tri (ST for RST): a number, or an expression in x exactly as written (3x - 1). Empty if not given.' },
      side2: { label: 'Side 1–3', hint: 'Length of the side joining the 1st and 3rd letters of tri (RT for RST): a number or an expression in x as written. Empty if not given.' },
      side3: { label: 'Side 1–2', hint: 'Length of the side joining the 1st and 2nd letters of tri (RS for RST): a number or an expression in x as written. Empty if not given.' },
      seg1: { label: 'Midsegment ∥ side 2–3', hint: 'Length of the midsegment parallel to side 2–3, the one joining mid2 and mid3: a number or an expression in x as written. Empty if not given.' },
      seg2: { label: 'Midsegment ∥ side 1–3', hint: 'Length of the midsegment parallel to side 1–3, the one joining mid1 and mid3: a number or an expression in x as written. Empty if not given.' },
      seg3: { label: 'Midsegment ∥ side 1–2', hint: 'Length of the midsegment parallel to side 1–2, the one joining mid1 and mid2: a number or an expression in x as written. Empty if not given.' },
      find: { label: 'Find', hint: 'What the question asks for, in the problem\'s own letters: an angle\'s three letters without ∠ (RWU), a segment\'s two letters (DE), x, or a triangle\'s three letters for its perimeter (UVW). Empty if it doesn\'t say.' },
    },
  },
  {
    type: 'isosceles',
    kind: 'isosceles',
    label: 'The triangle and its marks',
    placeholder: '∠M ≅ ∠O, MN = 23, MO = 32. Find NO.',
    example: 'In triangle MNO, angle M is congruent to angle O. MN = 23, MO = 32. Find NO.',
    when: 'A triangle with two angles or two sides marked congruent (the same arcs drawn in two angles with no measure on them, or the same tick marks across two sides), or called isosceles or equilateral, asking for a side, an angle, x in their expressions, or the perimeter. It wins over "trig" when no right angle is marked, and over "area" unless the area is asked for.',
    spec: {
      marked: {
        label: 'Marked the same',
        hint: '"angles" when two angles are marked congruent (matching arcs, or ∠M ≅ ∠O); "sides" when two sides are (matching tick marks, MN ≅ NO, or "isosceles with AB = AC"); "all" for an equilateral triangle (all three sides marked, or called equilateral).',
        options: ['angles', 'sides', 'all'],
      },
      tri: { label: 'Triangle', hint: 'The three corner letters, in the order the problem names the triangle (MNO); with no name, in alphabetical order. Empty if the corners are unlabeled.' },
      same: {
        label: 'Which two',
        hint: 'The two that are marked the same: for "angles", their corner letters like "∠M, ∠O"; for "sides", the two sides like "MN, NO". Empty for "all", or when it only says isosceles without saying which sides.',
      },
      ang1: { label: 'Angle at corner 1', hint: 'The angle at the 1st letter of tri (∠M for MNO), in degrees with no ° sign: a number, or an expression in x exactly as written (2x + 10). Empty if not given.' },
      ang2: { label: 'Angle at corner 2', hint: 'The angle at the 2nd letter of tri (∠N for MNO), in degrees with no ° sign: a number or an expression in x as written. Empty if not given.' },
      ang3: { label: 'Angle at corner 3', hint: 'The angle at the 3rd letter of tri (∠O for MNO), in degrees with no ° sign: a number or an expression in x as written. Empty if not given.' },
      side1: { label: 'Side 2–3', hint: 'Length of the side joining the 2nd and 3rd letters of tri (NO for MNO), the side across from corner 1: a number, or an expression in x as written. Empty if not given.' },
      side2: { label: 'Side 1–3', hint: 'Length of the side joining the 1st and 3rd letters of tri (MO for MNO), across from corner 2: a number or an expression in x as written. Empty if not given.' },
      side3: { label: 'Side 1–2', hint: 'Length of the side joining the 1st and 2nd letters of tri (MN for MNO), across from corner 3: a number or an expression in x as written. Empty if not given.' },
      find: { label: 'Find', hint: 'What the question asks for, in the problem\'s own letters: a side\'s two letters (NO), an angle\'s corner letter (M) or three letters without ∠, x, or "perimeter". Empty if it doesn\'t say.' },
    },
  },
  {
    type: 'stats',
    kind: 'list',
    label: 'The numbers',
    placeholder: '3, 7, 7, 2, 9',
    example: 'mean of 3, 7, 7, 2, 9',
    when: 'The mean, median, mode or range of a list of numbers, including data given in a story.',
    spec: { list: { label: 'Numbers', hint: 'All the data values, comma-separated (e.g. 3, 7, 7, 2, 9).' } },
  },
  {
    type: 'sequences',
    kind: 'sequence',
    label: 'The terms',
    placeholder: '3, 7, 11, 15, …',
    example: '3, 7, 11, 15, …',
    when: 'An arithmetic or geometric sequence: the next term, the nth term, or a sum. Also a story that starts at a value and adds or multiplies by the same amount each step (2 more seats each row, doubling every hour), written as its first terms.',
    spec: {
      terms: { label: 'Terms', hint: 'The given terms in order, comma-separated (e.g. 3, 7, 11, 15). For a story, the first three written out from its start and step (20 seats, 2 more each row: 20, 22, 24).' },
      n: { label: 'Find term', hint: 'Only a term number the problem names, as a whole number (10 for "the 10th term", 12 for "a12"). Empty for "the next term", a sum, or anything else — never count terms to work one out.' },
    },
  },
  {
    type: 'nuclearDecay',
    kind: 'nuclear',
    label: 'The nuclide and decay',
    placeholder: 'Po-210 alpha decay',
    example: 'Po-210 alpha decay',
    when: 'Alpha, beta-minus or positron decay of a given nuclide.',
    spec: {
      el: { label: 'Element', hint: 'The parent element\'s symbol (e.g. Po).' },
      a: { label: 'Mass number', hint: 'The parent\'s mass number, a whole number (e.g. 210).' },
      type: { label: 'Decay', hint: '"alpha"; "beta" for beta-minus (electron) emission; "positron" for beta-plus (positron) emission.', options: ['alpha', 'beta', 'positron'] },
    },
  },
  {
    type: 'electronConfig',
    kind: 'electron',
    label: 'The atom or ion',
    placeholder: 'electron configuration of Fe3+',
    example: 'electron configuration of Fe3+',
    when: 'Writing the electron configuration (full, noble-gas shorthand, or orbital notation) of an atom or ion.',
    spec: {
      el: { label: 'Atom or ion', hint: 'The element\'s symbol only (e.g. Fe), without the charge.' },
      charge: { label: 'Charge', hint: 'The ion\'s charge as written, like 2+ or 3- (1+ for a single plus). Empty for a neutral atom.' },
      form: { label: 'Form', hint: '"short" when the problem asks for noble-gas, shorthand, abbreviated or condensed notation; otherwise "long".', options: ['long', 'short'] },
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
    const v = typeof given[f] === 'string' ? (given[f] as string).trim() : '';
    const options = tool.spec[f].options;
    if (options && !options.includes(v)) return null;
    const madeUp = !options && seen && [...fieldNumbers(v)].some((n) => !seen.has(n)) && !(tool.type === 'sequences' && f === 'terms' && termsFromStory(v, seen));
    out[f] = madeUp ? '' : v;
  }
  // A shape or mode with no numbers to go with it isn't a problem yet.
  return tool.fields.some((f) => !tool.spec[f].options && out[f]) ? { type: tool.type, inputs: out } : null;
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
 * Everything the reader writes after the reading (a setup note, unsure bits and
 * the tool's fields) fits in a couple of thousand characters. Far more than that
 * means the model is stuck repeating itself: stop it and keep the reading.
 */
export const MAX_AFTER_READING = 5000;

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
