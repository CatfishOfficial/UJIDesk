/**
 * Every subject in src/kits: its window's name, where it sits in the backpack
 * and the words that find it. Import-free, because the photo reader's server
 * code reads it too (through data/tools.ts). To add a kit: a line here, its
 * loader (load.ts), its icon (ui/pixel-icons/kitIcons.ts), the way it's typed
 * (detect.ts), and its file.
 */
export type KitType =
  | 'inequality'
  | 'absValue'
  | 'exponents'
  | 'polynomials'
  | 'expModels'
  | 'complex';

export type KitShelf = 'Math' | 'Calculus' | 'Physics' | 'Chemistry' | 'Biology & Earth';

export interface KitMeta {
  type: KitType;
  title: string;
  description: string;
  tip: string;
  category: KitShelf;
  /** Its shelf in the solver library, when that's narrower than the backpack's. */
  shelf?: string;
  /** What it's called in the terminal: the first is its command. */
  names: string[];
  keywords: string[];
  /** The math topic (data/mathTopics.ts) it's a mode of, if it shares a window. */
  topic?: string;
  size?: { w: number; h: number };
}

const kit = (type: KitType, category: KitShelf, shelf: string, title: string, description: string, tip: string, names: string, keywords: string, more: Partial<KitMeta> = {}): KitMeta => ({
  type,
  category,
  shelf,
  title,
  description,
  tip,
  names: names.split(' '),
  keywords: keywords.split(',').map((k) => k.trim()),
  ...more,
});

export const KITS: KitMeta[] = [
  // Algebra
  kit('inequality', 'Math', 'Algebra', 'Inequalities', 'Linear, compound and quadratic inequalities on a number line.', 'Divide by a negative and the sign flips out.', 'inequality ineq inequalities', 'inequality, inequalities, greater than, less than, compound inequality, number line, interval notation, sign chart', { topic: 'equations' }),
  kit('absValue', 'Math', 'Algebra', 'Absolute value', 'Absolute value equations and inequalities, split into their two cases.', 'Always looks on the positive side.', 'absvalue abs absolute', 'absolute value, modulus, bars, distance from zero, two cases', { topic: 'equations' }),
  kit('exponents', 'Math', 'Algebra', 'Exponents & radicals', 'Exponent rules, simplifying roots, adding radicals and clearing them from the bottom.', 'Small numbers up top doing all the heavy lifting.', 'exponents radicals surds', 'exponent, power, exponent rules, laws of exponents, radical, square root, cube root, simplify radicals, rationalize, denominator, surd, index laws, negative exponent, fraction exponent'),
  kit('polynomials', 'Math', 'Algebra', 'Polynomials', 'Add, multiply with the box method, long and synthetic division, and every root.', 'Many terms, one happy family.', 'polynomials poly polynomial', 'polynomial, foil, box method, area model, long division, synthetic division, remainder, rational root theorem, zeros, roots, cubic, expand, combine like terms'),
  kit('expModels', 'Math', 'Algebra', 'Exponential models', 'Growth and decay, compound interest, half-life and doubling time.', 'Starts slow. Then it really doesn’t.', 'growth interest halflife expmodels', 'exponential growth, exponential decay, compound interest, continuous compounding, half-life, doubling time, bank, savings, depreciation, percent growth, population, e'),
  kit('complex', 'Math', 'Algebra 2', 'Complex numbers', 'Arithmetic with i, powers, polar form and all the roots, drawn as arrows.', 'Imaginary, but still on the test.', 'complex imaginary', 'complex numbers, imaginary, i, conjugate, modulus, argument, polar form, argand, de moivre, roots of unity'),
];

const TYPES = new Set<string>(KITS.map((k) => k.type));
export const isKitType = (t: string): t is KitType => TYPES.has(t);
