import { describe, expect, it } from 'vitest';
import { quickRoute } from '../state/quickAnswer';
import { peekAnswer } from '../state/peek';

/** What the line under the type box says. */
async function says(q: string): Promise<string> {
  const r = quickRoute(q);
  if (!r) return 'nothing';
  if (r.kind === 'calc') return r.calc.exact ?? r.calc.value;
  if (r.kind === 'formula') return r.formula.answer ?? '';
  if (r.kind === 'tool') return (await peekAnswer(r.detected.type, r.detected.inputs, q)) ?? `${r.detected.type}?`;
  return r.kind;
}

describe('science in one line, told apart by its units', () => {
  it.each([
    // These used to get a wrong answer.
    ['change in momentum 2 kg from 3 m/s to 8 m/s', /Δp = 10 kg/],
    ['molality 0.5 mol in 2 kg water', /b = 0\.250 mol\/kg/],
    ['acceleration of 10 kg pushed with 50 N friction 10 N', /a = 4 m/],
    ['50 N push with 10 N of friction on 10 kg acceleration', /a = 4 m/],
    ['two 10 uF capacitors in series', /C = 5 µF/],
    // The rest got nothing.
    ['how long does it take a ball to fall 20 m', /t = 2\.02 s/],
    ['speed at bottom of 20 m hill', /v = 19\.8 m\/s/],
    ['gravity between 1000 kg and 2000 kg 5 m apart', /5\.34 × 10⁻⁶ N/],
    ['boat 5 m/s across river current 3 m/s resultant speed', /5\.83 m\/s/],
    ['two cars 100 km apart drive toward each other at 40 and 60 km/h when do they meet', /t = 1 h/],
    ['a car 60 m ahead at 20 m/s, police at 30 m/s, when do they catch up', /t = 6 s/],
    ['wheel 300 rpm radius 0.3 m linear speed', /9\.42 m\/s/],
    ['moment of inertia of a solid disk 2 kg 0.3 m', /0\.0900/],
    ['moment of inertia of a rod about its end 3 kg 2 m', /I = 4 /],
    ['rotational kinetic energy I = 0.5 w = 10', /25 J/],
    ['sound travels 340 m/s echo returns in 2 s how far', /d = 340 m/],
    ['wavelength of 440 Hz in air', /0\.780 m/],
    ['charge 5 A for 10 s', /Q = 50 C/],
    ['force between two electrons 1e-10 m apart', /2\.31 × 10⁻⁸ N/],
    ['volume of 100 g of water', /V = 100 mL/],
    ['mass of 10 cm^3 of gold', /m = 193 g/],
    ['how much does 2 L of water weigh', /m = 2 kg/],
    ['density of oxygen at STP', /1\.43 kg/],
    ['moles of gas in 11.2 L at STP', /0\.500 mol/],
    ['bmi 70 kg 1.75 m', /22\.9/],
    ['0 to 60 mph in 3 s how far', /0\.0250 mi/],
    ['how many protons in carbon-14', /protons = 6/],
    ['number of neutrons in U-235', /N = 143/],
    ['isotope average mass 75% 35 25% 37', /M = 35\.5/],
    ['population doubles every 3 years 100 to 800', /t = 9 yr/],
    ['heart rate 70 stroke volume 70 cardiac output', /CO = 4900/],
    ['gibbs free energy dH -100 kJ dS -200 J/K T 298', /−40\.4 kJ/],
    ['wave speed on string tension 50 N mass per length 0.01 kg/m', /70\.7 m\/s/],
    ['how many mL of 0.2 M NaOH to neutralize 25 mL of 0.1 M HCl', /V₂ = 12\.5 mL/],
    ['half life rock 700 million years 3 half lives', /2\.10 × 10⁹ yr/],
    ['how long does light take to get from the sun to earth', /8\.32 min/],
    ['combined gas law P1=1 V1=2 T1=300 P2=2 T2=400', /V₂ ≈ 1\.333 L/],
    ['P1 = 2 atm, V1 = 3 L, P2 = 4 atm find V2', /V₂ = 1\.5 L/],
    ['frequency of heterozygotes if p = 0.6', /q = 0\.4/],
    // And some math.
    ['sin of 30 plus cos of 60', /^1$/],
    ['quadratic formula a=1 b=-3 c=2', /x = 1 or x = 2/],
    ['discriminant a=1 b=2 c=3', /−8/],
    ['probability of rolling two 6s in a row', /0\.0278/],
    ['expected value of a die roll', /3\.5/],
    ['row 5 of pascals triangle', /10x³/],
    ['is (3,1) a solution to x + 2y = 5', /left = 5/],
    ['efficiency 80% input 200 J what is the output', /160 J/],
    ['efficiency 80% output 200 J what is the input', /250 J/],
    ['efficiency of a machine that puts out 150 J and wastes 50 J', /75/],
    ['percent yield 80% theoretical 25 g what is the actual', /20 g/],
    ['mechanical advantage of a pulley with 4 ropes', /MA = 4/],
    ['rate constant first order half life 10 s', /0\.0693/],
    ['sex linked XHXh x XHY', /half of the sons, none of the daughters/],
    ['XHXH x XhY', /none of the sons|nobody|none/],
    ['end behavior of -2x^3 + x', /left end up, right end down/],
    ['end behavior of x^4 - 3x^2', /both ends up/],
    ['carrying capacity 1000 r 0.5 N 100', /G = 45/],
    ['population growth 100 r = 0.1 for 5 years', /164\.9/],
    ['next number 2 4 8 16', /Next term: 32/],
    ['sum of 1 to 100', /5050/],
    ['sum of first 20 terms of 3 7 11', /820/],
    ['scientific notation 0.00032', /3\.2 × 10⁻⁴/],
    ['tip 18% on 45.60', /\$53\.81/],
    ['intersection of y = 2x + 1 and y = -x + 4', /\(1, 3\)/],
    ['factor out the gcf of 12x^3 + 18x^2', /6x²\(2x \+ 3\)/],
    ['factor 3x^2y + 6xy^2', /3xy\(x \+ 2y\)/],
    ['x^6 = 64', /x = −2, x = 2, and 4 complex/],
  ])('%s', async (q, out) => expect(await says(q)).toMatch(out));

  // A twist or a number too many, and it's left for the AI (or a tool that can read it).
  it.each(['a ball is thrown up at 5 m/s from 20 m, how long until it lands', 'gravity between 1000 kg and 2000 kg if the distance of 5 m is doubled', 'speed at bottom of 20 m hill with friction', 'volume of 100 g of oil'])('%s: not answered by a plain formula', (q) => {
    const r = quickRoute(q);
    expect(r?.kind).not.toBe('formula');
  });
});

describe('the unit to answer in', () => {
  it.each([
    ['KE = 1/2 m v^2, m = 2 kg, v = 30 m/s, KE in kJ', 'KE = 0.900 kJ'],
    ['E = m g h, m = 5 kg, g = 9.8 m/s^2, h = 10 m, find E in cal', 'E = 117 cal'],
    ['P = F / A, F = 100 N, A = 2 m^2, P in kPa', 'P = 0.0500 kPa'],
  ])('%s', async (q, out) => expect(await says(q)).toBe(out));
});

describe('mixing things', () => {
  it.each([
    ['net ionic equation for AgNO3 and NaCl', 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s)'],
    ['write the net ionic equation: Pb(NO3)2(aq) + 2KI(aq) -> PbI2(s) + 2KNO3(aq)', 'Pb²⁺(aq) + 2 I⁻(aq) → PbI₂(s)'],
    ['net ionic equation for copper sulfate and sodium hydroxide', 'Cu²⁺(aq) + 2 OH⁻(aq) → Cu(OH)₂(s)'],
    ['spectator ions in Na2CO3 + CaCl2', 'Spectator ions: Na⁺, Cl⁻'],
    ['what precipitate forms when AgNO3 and NaCl are mixed', 'Precipitate: AgCl(s)'],
    ['does AgNO3 + NaCl form a precipitate', 'Precipitate: AgCl(s)'],
    ['what happens when you mix KNO3 and NaCl', 'No reaction'],
    ['is PbI2 soluble in water', 'PbI₂ doesn’t dissolve'],
    ['balance AgNO3 + NaCl -> AgCl + NaNO3', 'AgNO₃ + NaCl → AgCl + NaNO₃'],
  ])('%s', async (q, out) => expect(await says(q)).toBe(out));
});
