import { findElement } from '../science/elements';
import { readElectronProblem } from '../science/electrons';
import { molarMass } from '../science/chem/formula';
import { formulaNamed, readFormula } from './science/reaction';
import { parseLinearEquation } from '../math/linear';
import type { DetectedProblem } from '../math/detect';
import { amounts, canConvert, type Amount } from './detect';
import { moreFormula } from './detectMore';
import { scienceFormula } from './detectScience';
import { unitFormula } from './detectUnits';
import type { Inputs } from './kit';
import { easier } from './units';

/**
 * Short questions with hardly any words: "torque of 20 N at 0.5 m", "y intercept
 * of 2x + 3y = 12", "how many seconds in a day". The same rule as everywhere
 * else: every number in the question has to be used, or it's left alone.
 */

const hit = (type: DetectedProblem['type'], inputs: Inputs): DetectedProblem => ({ type, inputs });
const of = (list: Amount[], us: readonly string[]) => list.filter((a) => us.includes(a.u));
const LENGTH = ['m', 'cm', 'mm', 'km', 'ft', 'in'];
const FORCE = ['N', 'kN', 'lbf'];
const AREA = ['m^2', 'cm^2', 'mm^2', 'in^2', 'ft^2'];
const TIME = ['s', 'ms', 'min', 'h'];
const MASS = ['kg', 'g'];
const ENERGY = ['J', 'kJ', 'MJ', 'kWh', 'cal', 'kcal'];
const put = (name: string, a: Amount) => `${name} = ${a.v} ${a.u}`;

const TIMES: Record<string, string> = { second: 's', minute: 'min', hour: 'h', day: 'day', week: 'week', year: 'yr' };

/** Short questions that belong to a tool. */
export function shortTool(t: string): DetectedProblem | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-');

  // "Slope of y = -3x + 7", "x intercept of 2x + 3y = 12".
  if (/\b(?:slope|gradient|intercepts?)\b/.test(s) && !/through|pass|point|tangent|between|equation of/.test(s)) {
    // A curve crosses too: put 0 in for x, or solve for 0.
    const curve = /\b([xy])[- ]?intercepts?\s+(?:of|for)\s+(?:the\s+)?(?:(?:parabola|graph|curve|function|quadratic|equation)\s+(?:of\s+)?)?(?:y|f\s*\(x\))\s*=\s*([^=]*x[^=]*)$/.exec(s);
    if (curve && /[\^²³√(]|sqrt|abs/.test(curve[2])) return curve[1] === 'y' ? hit('functions', { mode: 'eval', f: curve[2].trim(), a: '0' }) : /^(?=.*x\s*(?:\^\s*2(?!\d)|²))[-+\d\s.*/()x^²]+$/.test(curve[2]) && !/x\s*(?:\^\s*[^2\s]|³)/.test(curve[2]) ? hit('quadratic', { eq: `${curve[2].trim()} = 0` }) : null;
    const eq = /(-?[\dxy.][\dxy\s.*/()+-]*=\s*[\dxy\s.*/()+-]*[\dxy)])/.exec(s.replace(/\b(?:x|y)[- ]?intercepts?\b/g, ' '));
    if (eq && /x|y/.test(eq[1]) && /^[\s?.]*$/.test(s.replace(/\b(?:x|y)[- ]?intercepts?\b/g, ' ').slice(eq.index + eq[0].length)) && parseLinearEquation(eq[1]).ok) return hit('standardToSlope', { eq: eq[1].trim() });
  }
  // "Is (2, 5) on the line y = 2x + 1": put the x in and see.
  const on = /^(?:is|does)\s+(?:the\s+)?(?:point\s+)?\(\s*(-?[\d./]+)\s*,\s*-?[\d./]+\s*\)\s+(?:on|a solution (?:to|of)|lie on|satisfy)\s+(?:the\s+)?(?:line|graph|curve|parabola|equation)?\s*(?:of\s+)?y\s*=\s*([^=]*x[^=]*)$/.exec(s);
  if (on) return hit('functions', { mode: 'eval', f: on[2].trim(), a: on[1] });
  const disc = /^(?:what(?:'s| is)|find|calculate|compute)?\s*(?:the\s+)?discriminant\s+(?:of|for)\s+(?:the\s+(?:equation|quadratic)\s+)?(?:y\s*=\s*)?([^=]*[a-z](?:\^\s*2|²)[^=]*?)(=.*)?$/.exec(s);
  if (disc) return hit('quadratic', { eq: disc[2] ? `${disc[1].trim()} ${disc[2].trim()}` : `${disc[1].trim()} = 0` });
  const top = /\bvertex\s+(?:of|for)\s+(?:the\s+(?:parabola|graph|curve)\s+(?:of\s+)?)?((?:y|f\(x\))\s*=\s*[^=]*\(\s*x\s*[-+]\s*[\d./]+\s*\)\s*(?:\^\s*2|²)[^=x]*)$/.exec(s);
  if (top) return hit('conics', { mode: 'eq', eq: top[1].replace('f(x)', 'y').trim() });
  const taken = /\b(permutation|combination)s?\s+(?:of|for)\s+(\d+)\s*(?:\w+\s+)?(?:taken|choosing|choose|picking)\s+(\d+)\b/.exec(s);
  if (taken) return hit('counting', { mode: 'pick', c_order: taken[1] === 'permutation' ? 'yes' : 'no', c_again: 'no', n: taken[2], r: taken[3] });
  const size = /^(?:find\s+|what(?:'s| is)\s+)?\|\s*([-+\d.\s]*i|[-+\d.\s]+[-+][\d.\s]*i)\s*\|$/.exec(s);
  if (size) return hit('complex', { mode: 'polar', z: size[1].trim() });
  // "How many seconds in a day".
  const inOne = /^how many\s+([a-z]+?)\s+(?:are\s+)?(?:there\s+)?in\s+(?:an?|one|1)\s+([a-z]+)$/.exec(s);
  if (inOne) {
    const name = (w: string) => TIMES[w.replace(/s$/, '')] ?? w;
    const [from, to] = [name(inOne[2]), name(inOne[1])];
    if (canConvert(from, to)) return hit('sigfigs', { mode: 'conv', v: '1', from, to });
  }

  // "Convert 5 ft 6 in to cm": all in inches first.
  const tall = /^(?:convert\s+|what(?:'s| is)\s+|how (?:many|much) (?:cm|meters?|m|inches) (?:is|are in)\s+)?(\d+)\s*(?:ft|feet|foot|')\s*(\d+(?:\.\d+)?)\s*(?:in|inch(?:es)?|"|'')?\s*(?:to|in|into|as)\s+(cm|m|mm|centimeters?|meters?|inches|in)$/.exec(s);
  if (tall && Number(tall[2]) < 12) return hit('sigfigs', { mode: 'conv', v: String(Number(tall[1]) * 12 + Number(tall[2])), from: 'in', to: /^c/.test(tall[3]) ? 'cm' : /^mm/.test(tall[3]) ? 'mm' : /^m/.test(tall[3]) ? 'm' : 'in' });
  // "1 + 2 + 3 + … + 50".
  const run = /^(?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?(?:sum of\s+|add\s+)?(-?\d+)\s*\+\s*(-?\d+)\s*\+\s*(-?\d+)\s*\+\s*(?:(-?\d+)\s*\+\s*)?(?:\.{2,}|…)\s*\+\s*(-?\d+)$/.exec(s);
  if (run) {
    const first = [run[1], run[2], run[3], run[4]].filter((x) => x !== undefined).map(Number);
    const d = first[1] - first[0];
    const r = first[1] / first[0];
    const last = Number(run[5]);
    const even = first.every((x, j) => !j || x - first[j - 1] === d);
    const n = even ? (last - first[0]) / d + 1 : first.every((x, j) => !j || Math.abs(x / first[j - 1] - r) < 1e-12) ? Math.log(last / first[0]) / Math.log(r) + 1 : NaN;
    if (d && Math.abs(n - Math.round(n)) < 1e-9 && n > first.length && n < 100000) return hit('sequences', { terms: first.join(', '), n: String(Math.round(n)) });
  }

  // Atoms and ions.
  if (/\b(?:valence|outer(?:most)?)\s+electrons?|how many (?:protons|electrons)|number of (?:protons|electrons)|atomic number/.test(s) && !/decay|move|flow|current|charge|coulomb|transfer|lost|gain|level|-\s?\d{1,3}\b|isotope/.test(s)) {
    const bare = t.replace(/\b(?:how many|number of|what(?:'s| is)|find|valence|outer(?:most)?|protons?|electrons?|atomic number|does|do|are|there|have|has|in|of|an?|the|atoms?|ions?|for)\b/gi, ' ').replace(/\?/g, ' ').replace(/\s+/g, ' ').trim();
    const e = bare && !/\s/.test(bare) ? readElectronProblem(/\bions?\b/.test(s) && !/[+-]\s*$/.test(bare) ? `${bare} ion` : bare) : null;
    if (e) return hit('electronConfig', { ...e });
  }

  const raw = t.replace(/\bseconds?\b/gi, 's');
  const list = amounts(easier(raw));
  const [push, arm] = [of(list, FORCE), of(list, LENGTH)];
  if (/torque|moment (?:of|about)/.test(s) && push.length === 1 && arm.length === 1 && list.length === 2 && !/angle|°|inertia|balance|\bdeg/.test(s)) return hit('rotation', { mode: 'torque', find: 'tau', F: push[0].v, FU: push[0].u, r: arm[0].v, rU: arm[0].u });
  // The gap between the two waves gives the distance to a quake.
  if (/\bp[- ]?waves?\b/.test(s) && /\bs[- ]?waves?\b/.test(s) && list.length === 1 && of(list, ['s', 'min']).length === 1) return hit('quakes', { mode: 'gap', lag: String(Number(list[0].v) * (list[0].u === 'min' ? 60 : 1)) });
  // A lens nobody named: a plain "focal length" is a converging one.
  const cm = of(list, ['cm', 'mm', 'm']);
  if (/focal length/.test(s) && /\bobject\b/.test(s) && /image/.test(s) && !/mirror|lens|telescope|\bimage\s+(?:is|at|forms)\s+\d/.test(s) && cm.length === 2 && list.length === 2) {
    const f = /focal length\D{0,14}(\d+(?:\.\d+)?)/.exec(s)?.[1];
    const [a, b] = cm[0].v === f ? [cm[0], cm[1]] : [cm[1], cm[0]];
    if (f && a.v === f) return hit('optics', { mode: 'lens', find: 'di', c_kind: 'converging', f: a.v, fU: a.u, do: b.v, doU: b.u });
  }
  // Moles of something dissolved: the tab weighs it in grams.
  if (/(?:boiling|freezing) point/.test(s) && /water/.test(s)) {
    const [mol, w] = [of(list, ['mol']), of(list, ['kg', 'g'])];
    const name = [...t.matchAll(/(?<![A-Za-z\d])(?:[A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d*)+(?![A-Za-z])/g)].map((m) => m[0]).find((x) => x !== 'H2O' && ok(x)) ?? (['sugar', 'glucose', 'sucrose', 'salt', 'table salt'].filter((x) => s.includes(x)).map((x) => formulaNamed(x))[0] ?? undefined);
    if (mol.length === 1 && w.length === 1 && list.length === 2 && name) return hit('solutions', { mode: 'colligative', c_in: 'water', f: name, g: String(Number((Number(mol[0].v) * molarMass(readFormula(name))).toPrecision(6))), w: w[0].v, wU: w[0].u });
  }
  return null;
}
const ok = (f: string) => { try { readFormula(f); return true; } catch { return false; } };

/** Mass (kg) and radius (m) of the places people ask about. */
const WORLDS: Record<string, [string, string]> = { earth: ['5.972e24', '6.371e6'], moon: ['7.348e22', '1.737e6'], mars: ['6.417e23', '3.39e6'], venus: ['4.867e24', '6.052e6'], mercury: ['3.301e23', '2.44e6'], jupiter: ['1.898e27', '6.991e7'], saturn: ['5.683e26', '5.823e7'], uranus: ['8.681e25', '2.536e7'], neptune: ['1.024e26', '2.462e7'], sun: ['1.989e30', '6.957e8'] };
const AXES: [RegExp, RegExp][] = [[/\bright\b|\beast\b|\bforwards?\b/, /\bleft\b|\bwest\b|\bbackwards?\b/], [/\bup(?:wards?)?\b|\bnorth\b/, /\bdown(?:wards?)?\b|\bsouth\b/]];

/** Short questions one formula answers, written out as lines for the Formula window. */
export function shortFormula(raw: string): string | null {
  const s = raw.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/[−–]/g, '-').trim();
  const plainly = moreFormula(raw) ?? scienceFormula(raw) ?? unitFormula(raw);
  if (plainly) return plainly;
  const l = amounts(easier(raw));
  const only = (n: number) => l.length === n;
  const [f, len, area, sec, mass, joules] = [of(l, FORCE), of(l, LENGTH), of(l, AREA), of(l, TIME), of(l, MASS), of(l, ENERGY)];

  // Two pushes along a line, or at a right angle.
  if (/\b(?:net|resultant|total)\s+force\b/.test(s) && f.length === 2 && only(2) && !/angle|°|\bdeg/.test(s)) {
    const way = f.map((a, j) => { const after = easier(raw).toLowerCase().slice(a.end, j === 0 ? f[1].at : undefined); return AXES.findIndex(([p, q]) => p.test(after) || q.test(after)) * 2 + (AXES.some(([, q]) => q.test(after)) ? 1 : 0); });
    if (way.every((w) => w >= 0)) {
      const lines = `\nF_1 = ${f[0].v} ${f[0].u}\nF_2 = ${f[1].v} ${f[1].u}`;
      if (way[0] >> 1 !== way[1] >> 1) return `F = sqrt(F_1^2 + F_2^2)${lines}`;
      return way[0] === way[1] ? `F = F_1 + F_2${lines}` : Number(f[0].v) >= Number(f[1].v) ? `F = F_1 - F_2${lines}` : `F = F_2 - F_1${lines}`;
    }
  }
  // Half a circle: the curved edge, and the flat one under it.
  const half = /^(?:what(?:'s| is)\s+|find\s+|calculate\s+)?(?:the\s+)?(area|perimeter)\s+(?:of|for)\s+a\s+semi-?circle\b/.exec(s);
  if (half && l.length === 1 && /radius|diameter/.test(s)) {
    const r = `r = ${/diameter/.test(s) ? Number(l[0].v) / 2 : l[0].v}${l[0].u ? ` ${l[0].u}` : ''}`;
    return half[1] === 'area' ? `A = π r^2 / 2\n${r}` : `P = π r + 2 r\n${r}`;
  }
  const flips = /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?(?:probability|chance|odds)\s+of\s+(?:flipping|getting|tossing)\s+(\d+)\s+(?:heads|tails)(?:\s+in\s+a\s+row)?$/.exec(s);
  if (flips) return `P = (1/2)^n\nn = ${flips[1]}`;
  // "Protons, neutrons and electrons in Na-23".
  const atom = /protons?/.test(s) && /neutrons?/.test(s) && !/mass of|charge of|bind|decay|react|fission/.test(s) && /\b([A-Za-z]{1,13})\s?-\s?(\d{1,3})\b/.exec(raw);
  const el = atom && findElement(atom[1]);
  if (atom && el && Number(atom[2]) >= el.z) return `neutrons = A - protons${/electrons?/.test(s) ? '\nelectrons = protons' : ''}\nprotons = ${el.z}\nA = ${atom[2]}`;
  const mu = /(?:\bmu\b|μ|µ|coefficient(?: of (?:kinetic |static )?friction)?)\s*(?:_?[ks])?\s*(?:=|is|of|:)?\s*(0?\.\d+|1(?:\.\d+)?)(?!\s*[a-z])/.exec(s)?.[1];
  if (/friction/.test(s) && /force|friction on|how much friction/.test(s) && mu && mass.length === 1 && l.filter((x) => x.u).length === 1 && l.length <= 2 && !/ramp|incline|slope|angle|°|accelerat|pull|push/.test(s)) return `F = μ m g\nμ = ${mu}\n${put('m', mass[0])}\ng = 9.8 m/s^2`;
  if (/\bperiod\b/.test(s) && /frequency/.test(s) && only(1) && !/pendulum|spring|orbit/.test(s)) {
    const hz = of(l, ['Hz', 'kHz', 'MHz', 'GHz']);
    if (hz[0]) return `T = 1 / f\n${put('f', hz[0])}`;
    if (sec[0]) return `f = 1 / T\n${put('T', sec[0])}`;
  }
  if (/\bpressure\b/.test(s) && f.length === 1 && area.length === 1 && only(2)) return `P = F / A\n${put('F', f[0])}\n${put('A', area[0])}`;
  const room = of(l, ['m^3', 'cm^3', 'L', 'mL']);
  if (/buoyan(?:t|cy)/.test(s) && /water|\bsea|ocean/.test(s) && room.length === 1 && only(1)) return `F = ρ V g\nρ = ${/\bsea|ocean|salt/.test(s) ? 1025 : 1000} kg/m^3\n${put('V', room[0])}\ng = 9.8 m/s^2`;
  const [farad, volt] = [of(l, ['F', 'mF', 'µF', 'nF', 'pF']), of(l, ['V', 'kV', 'mV'])];
  if (/\benergy\b|\bstored?\b/.test(s) && farad.length === 1 && volt.length === 1 && only(2) && !/charge/.test(s)) return `U = C V^2 / 2\n${put('C', farad[0])}\n${put('V', volt[0])}`;
  if (/\bcharge\b/.test(s) && farad.length === 1 && volt.length === 1 && only(2) && !/energy|time|after/.test(s)) return `Q = C V\n${put('C', farad[0])}\n${put('V', volt[0])}`;
  // How many electrons make up some charge, or go by in a current.
  if (/(?:how many|number of) electrons|electrons (?:that )?(?:flow|pass|move)/.test(s) && !/\bmol|energy|volt/.test(s)) {
    const [q, amp] = [of(l, ['C', 'mC', 'µC', 'nC']), of(l, ['A', 'mA'])];
    if (q.length === 1 && only(1)) return `N = q / e\n${put('q', q[0])}\ne = 1.602e-19 C`;
    if (amp.length === 1 && sec.length === 1 && only(2)) return `N = I t / e\n${put('I', amp[0])}\n${put('t', sec[0])}\ne = 1.602e-19 C`;
  }
  const world = /escape (?:velocity|speed)/.test(s) && !/twice|half|double|triple|times|planet/.test(s) && only(0) && Object.keys(WORLDS).filter((w) => new RegExp(`\\b${w}\\b`).test(s));
  if (world && world.length === 1) return `v = sqrt(2 G M / r)\nG = 6.674e-11 N*m^2/kg^2\nM = ${WORLDS[world[0]][0]} kg\nr = ${WORLDS[world[0]][1]} m`;
  // Useful out, over what went in.
  if (/efficien/.test(s) && !/engine|carnot/.test(s) && only(2)) {
    const two = joules.length === 2 ? joules : of(l, ['W', 'kW']);
    if (two.length === 2 && two[0].u === two[1].u && /input|put in|\d\s*k?[jw]\s+in\b|uses?|used|supplied|takes?|given|total/.test(s) && /output|out\b|useful|work|gives?|lifts?|delivers?/.test(s)) {
      const [a, b] = two.map((x) => Number(x.v));
      return `e = W_out / W_in * 100\nW_out = ${Math.min(a, b)} ${two[0].u}\nW_in = ${Math.max(a, b)} ${two[0].u}`;
    }
  }
  if (/mechanical advantage/.test(s) && only(2)) {
    const two = len.length === 2 ? len : f.length === 2 ? f : [];
    if (two.length === 2 && two[0].u === two[1].u) { const [a, b] = two.map((x) => Number(x.v)); return `MA = ${len.length ? 'd_in / d_out' : 'F_out / F_in'}\n${len.length ? 'd_in' : 'F_out'} = ${Math.max(a, b)} ${two[0].u}\n${len.length ? 'd_out' : 'F_in'} = ${Math.min(a, b)} ${two[0].u}`; }
  }
  const crowd = /\bcharge\s+(?:of|on|in)\s+(\d+(?:\.\d+)?(?:\s*[x×*]\s*10\s*\^?\s*\d+|e\d+)?)\s+(?:extra\s+|excess\s+)?(electron|proton)s?\s*$/.exec(s.replace(/\?/g, ''));
  if (crowd) return `q = N e\nN = ${crowd[1].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e')}\ne = ${crowd[2] === 'electron' ? '-' : ''}1.602e-19 C`;
  const [loops, webers] = [of(l, ['turns']), of(l, ['Wb', 'mWb'])];
  if (/\bemf\b|induced voltage/.test(s) && webers.length === 1 && sec.length === 1 && loops.length < 2 && only(2 + loops.length) && !/from|to\s+\d/.test(s)) return `V = N Φ / t\nN = ${loops[0]?.v ?? 1}\n${put('Φ', webers[0])}\n${put('t', sec[0])}`;
  if (/percent yield|% yield|yield percent/.test(s) && only(2)) {
    const t = (/(?:theoretical|expected|maximum)(?:\s+yield)?\s*(?:is|was|of|=|:)?\s*(\d+(?:\.\d+)?)/.exec(s) ?? /(\d+(?:\.\d+)?)\s*\w*\s*(?:theoretical|expected)/.exec(s))?.[1];
    const a = (/(?:actual|really|got|made|collected|obtained|recovered|produced)(?:\s+yield)?\s*(?:is|was|of|=|:)?\s*(?:only\s+)?(\d+(?:\.\d+)?)/.exec(s) ?? /(\d+(?:\.\d+)?)\s*\w*\s*(?:actual)/.exec(s))?.[1];
    if (t && a && t !== a && l[0].u === l[1].u && l.some((x) => x.v === t) && l.some((x) => x.v === a)) return `Y = A / T * 100\nA = ${a} ${l[0].u}\nT = ${t} ${l[0].u}`;
  }
  // "By 10 °C" is a change, so it isn't a temperature to convert.
  const by = /\b(?:by|up)\s+(\d+(?:\.\d+)?)\s*(?:°\s*c?|c\b|degrees?(?:\s*c(?:elsius)?)?|k\b)/.exec(s)?.[1];
  if (/specific heat/.test(s) && by && joules.length === 1 && mass.length === 1 && l.length <= 3) return `c = Q / (m T)\n${put('Q', joules[0])}\n${put('m', mass[0])}\nT = ${by} K`;
  const lenses = /magnif/.test(s) && !/telescope|field/.test(s) && [...s.matchAll(/(\d+(?:\.\d+)?)\s*[x×]\s*(eyepiece|ocular|objective)|(eyepiece|ocular|objective)(?:\s+lens)?\s*(?:is|of|=)?\s*(\d+(?:\.\d+)?)\s*[x×]?/g)];
  const powers = /magnif/.test(s) && /eyepiece|ocular|objective/.test(s) && !/telescope|field/.test(s) ? [...s.matchAll(/(\d+(?:\.\d+)?)\s*[x×]/g)].map((m) => m[1]) : [];
  if (powers.length === 2 && (!lenses || lenses.length < 2)) return `M = a b\na = ${powers[0]}\nb = ${powers[1]}`;
  if (lenses && lenses.length === 2) return `M = e o\ne = ${lenses[0][1] ?? lenses[0][4]}\no = ${lenses[1][1] ?? lenses[1][4]}`;
  return null;
}
