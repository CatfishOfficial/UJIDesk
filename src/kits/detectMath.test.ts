import { describe, expect, it } from 'vitest';
import { quickRoute } from '../state/quickAnswer';
import { peekAnswer } from '../state/peek';
import { solvePattern } from '../math/sequencePatterns';

/** What the line under the type box says. */
async function says(q: string): Promise<string> {
  const r = quickRoute(q);
  if (!r) return 'nothing';
  if (r.kind === 'calc') return r.calc.exact ?? r.calc.value;
  if (r.kind === 'formula') return r.formula.answer ?? '';
  if (r.kind === 'tool') return (await peekAnswer(r.detected.type, r.detected.inputs, q)) ?? `${r.detected.type}?`;
  return r.kind;
}

describe('questions that used to get a wrong answer', () => {
  it.each([
    ['interest on 1000 at 5% simple for 3 years', /^I = 150$/],
    ['how much do I owe in total if I borrow $500 at 4% simple interest for 3 years', /^A = 560$/],
    ['y intercept of y = x^2 - 4x + 3', /^f\(0\) = 3$/],
    ['x intercepts of y = x^2 - 4x + 3', /^x = 1 or x = 3$/],
    ['y intercept of the line through (1,2) and (3,8)', /\(0, −1\)$/],
    ['how many electrons in a sodium ion', /10$/],
    ['number of electrons in a chloride ion', /18$/],
    ['electron configuration of an aluminum ion', /2p6$/],
    ['pH of 1e-9 M HCl', /^pH [=≈] 7$/],
    ['pH of 1e-8 M NaOH', /^pH ≈ 7\.02$/],
    ['pH of 0.01 M HCl', /^pH = 2$/],
    ['6 x 10^8 / 2 x 10^3', /^300000$/],
    ['simplify 6x^2/2x', /^3x$/],
    ['simplify 2x/4x', /^1\/2$/],
    ['simplify 12x^3y/4xy', /^3x²$/],
    ['solve x^4 = 16', /x = −2,\s+x = 2/],
    ['tan^-1(1)', /^45$/],
    ['ln(e^3)', /^3$/],
    ['e^2', /^7\.38/],
    ['is 5, 6, 7 a right triangle', /^No/],
    ['is 3 4 5 a right triangle', /^Yes/],
    ['hypotenuse of 3 and 4', /^c = 5$/],
    ['area of a semicircle with diameter 6 m', /^A = 14\.1 m²$/],
    ['diagonal of a square with side 5', /5√2$/],
    ['side of a square with diagonal 10', /5√2$/],
    ['3/4 / 1/2', /^3\/2/],
  ])('%s', async (q, want) => { expect(await says(q)).toMatch(want); });

  it('doesn’t guess the charge of an ion that has more than one', () => {
    expect(quickRoute('how many electrons in an iron ion')?.kind).not.toBe('tool');
    expect(quickRoute('escape velocity of a planet twice the mass of earth')?.kind).not.toBe('formula');
    expect(quickRoute('What is the probability of getting 2 heads in a row then a tail?')?.kind).toBe('ask');
    expect(quickRoute('pressure of 100 N on a circle with radius 0.5 m')?.kind).toBe('ask');
  });
});

describe('everyday questions that weren’t recognised', () => {
  it.each([
    ['solve d = rt for t', /^t = d\/r$/],
    ['solve for h: V = pi r^2 h', /^h = V\/πr²$/],
    ['make r the subject of C = 2 pi r', /^r = C\/\(2π\)$/],
    ['45% as a fraction', /^9\/20$/],
    ['12.5% as a fraction', /^1\/8$/],
    ['0.333... as a fraction', /^1\/3$/],
    ['0.1818... as a fraction', /^2\/11$/],
    ['simplify the ratio 12:18', /^2\/3$/],
    ['percent of 40 out of 50', /^80%$/],
    ['diagonal of a rectangle 6 by 8', /^c = 10$/],
    ['derivative of 5', /= 0$/],
    ['derivative of 3t^2 + 2t', /6x \+ 2$/],
    ['what is the derivative of x^2 + 3x with respect to x', /2x \+ 3$/],
    ['integral of x^2 with respect to x', /^x³\/3 \+ C$/],
    ['factor 24x + 36', /^12\(2x \+ 3\)$/],
    ['factors of 12', /1,\s+2,\s+3,\s+4,\s+6,\s+12$/],
    ['atomic number of iron', /26$/],
    ['|3 - 4i|', /= 5$/],
    ['inflection point of x^3 - 3x^2', /\(1, −2\)$/],
    ['slope of a line perpendicular to y = 4x - 1', /−1\/4$/],
    ['slope of a line parallel to 2x + 3y = 6', /−2\/3$/],
    ['how many minutes in a week', /^10080 min$/],
    ['how many cups in 2 gallons', /^32 cups$/],
    ['how many ounces in a pound', /^16 ounces$/],
    ['charge stored in 10 uF at 12 V', /^Q = 1\.20 × 10⁻⁴ C$/],
    ['number of electrons in 5 C', /3\.12 × 10¹⁹$/],
    ['center of (x-2)^2 + (y+1)^2 = 9', /center \(2, −1\), r = 3$/],
    ['2x + 3y - z = 1, x - y + z = 4, x + y + z = 6', /^x = 1, y = 1, z = 4$/],
    ['next number 2, 6, 18, 54', /Next term: 162/],
    ['next term 1, 4, 9, 16', /Next term: 25/],
    ['10th term of 1, 4, 9, 16', /a10 = 100/],
    ['next number 1, 1, 2, 3, 5, 8', /Next term: 13/],
    ['y = 2x + 1 x = 3', /= 7$/],
    ['probability of flipping 3 heads in a row', /^P = 0\.125$/],
  ])('%s', async (q, want) => { expect(await says(q)).toMatch(want); });
});

describe('science questions that weren’t recognised', () => {
  it.each([
    ['name CuSO4', /copper\(II\) sulfate$/], ['what is the name of (NH4)2SO4', /ammonium sulfate$/], ['formula for aluminum oxide', /Al₂O₃$/], ['what is the chemical formula of calcium phosphate', /Ca₃\(PO₄\)₂$/],
    ['shape of CH4', /tetrahedral$/], ['molecular geometry of NH3', /trigonal pyramidal$/], ['is water polar or nonpolar', /: polar$/], ['is NaCl ionic or covalent', /ionic$/], ['bond angle of H2O', /104\.5°$/], ['lewis structure of co2', /^CO₂/],
    ['molar mass of ammonium sulfate', /^132\.1/], ['moles in 50 g of potassium dichromate', /^0\.17 mol$/], ['molecular formula CH2O molar mass 180', /^C₆H₁₂O₆$/],
    ['blood type AO x BO', /type AB/], ['M1V1 = M2V2 6 M 100 mL to 300 mL', /^M₂ = 2 M$/], ['gc content of ATGCGC', /^GC = 66\.7/],
    ['average speed 100 km in 2 h then 50 km in 1 h', /^v = 50 km\/h$/], ['average speed of 30 miles in 1 hour and 60 miles in 1.5 hours', /^v = 36 mi\/h$/], ['mass of an object weighing 98 N', /^m = 10 kg$/],
    ['energy in a spring k = 200 x = 0.1', /^PE = 1 J$/], ['period of a mass 0.5 kg on spring k = 200', /^T = 0\.314 s$/], ['image distance f = 10 cm do = 15 cm', /= 30 cm$/], ['magnification do = 30 di = 15', /^M = −0\.5/],
    ['snells law n1 = 1 n2 = 1.33 angle 45', /32\.1°$/], ['pKa of 1.8e-5', /4\.74$/], ['binding energy of helium', /^28\.3 MeV$/], ['gibbs free energy dH = -100 kJ dS = 50 J/K T = 298', /−114\.9 kJ$/],
    ['beat frequency of 440 and 444 Hz', /= 4 Hz$/], ['F = ma m = 5 a = 3', /^F = 15$/], ['average of 3 and 5', /4/],
  ])('%s', async (q, want) => { expect(await says(q)).toMatch(want); });
  it.each(['shape of a parabola', 'name three planets', 'geometry', 'what shape is this', 'formula of a line', 'is math polar'])('%s isn’t a compound', (q) => {
    const r = quickRoute(q);
    expect(r?.kind === 'tool' && r.detected.type === 'bonding').toBe(false);
  });
});

describe('patterns past arithmetic and geometric', () => {
  it('fits any quadratic rule exactly', () => {
    for (let a = -3; a <= 3; a++) for (const b of [-5, 0, 2]) for (const c of [-1, 0, 7]) {
      if (!a) continue;
      const at = (n: number) => a * n * n + b * n + c;
      const r = solvePattern([1, 2, 3, 4, 5].map(at).join(', '), '12');
      expect(r?.kind).toBe('quadratic');
      expect(r!.next.toNumber()).toBe(at(6));
      expect(r!.an.toNumber()).toBe(at(12));
      expect(r!.sum.toNumber()).toBe(Array.from({ length: 12 }, (_, k) => at(k + 1)).reduce((x, y) => x + y));
      for (const q of r!.asks) expect(q.check(q.answer).ok).toBe(true);
    }
  });
  it('needs four terms, and leaves everything else alone', () => {
    expect(solvePattern('1, 4, 9', '')).toBeNull();
    expect(solvePattern('3, 7, 11, 15', '')).toBeNull();
    expect(solvePattern('12, 15, 11, 19, 14', '')).toBeNull();
    expect(solvePattern('0, 0, 0, 0', '')).toBeNull();
  });
});
