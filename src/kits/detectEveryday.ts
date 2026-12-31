import type { DetectedProblem } from '../math/detect';
import { findElement } from '../science/elements';
import { shortFormula } from './detectShort';
import { parseLinearEquation, toStandard, type LinearEquation } from '../math/linear';
import { amounts, GIVEN_Z, near, wantsZ, type Amount } from './detect';
import { algebraStory } from './algebraStory';
import { shapeBack } from './shapesBack';
import { easier } from './units';
import type { KitType } from './meta';

/**
 * The plain, short problems homework is full of: "momentum of a 3 kg ball at
 * 4 m/s", "gcf of 24 and 36", "increase 80 by 15%". These run last, after every
 * other check has passed on the text, so they never take a problem from a more
 * exact rule. Anything that isn't clearly one of these stays null.
 */

type Inputs = Record<string, string>;
type Rule = (s: string, raw: string) => DetectedProblem | null;
const hit = (type: KitType | DetectedProblem['type'], inputs: Inputs): DetectedProblem => ({ type: type as DetectedProblem['type'], inputs });

const MASS = ['kg', 'g', 'lb', 'mg'];
const SPEED = ['m/s', 'km/h', 'mph', 'ft/s', 'km/s'];
const ACCEL = ['m/s^2', 'ft/s^2'];
const FORCE = ['N', 'kN', 'lbf'];
const LENGTH = ['m', 'cm', 'km', 'ft', 'mm', 'mi', 'in'];
const TIME = ['s', 'min', 'h', 'ms'];
const ENERGY = ['J', 'kJ', 'kWh'];

/** The amounts measured in some units, in order. */
const of = (list: Amount[], units: string[]) => list.filter((a) => units.includes(a.u));
const box = (key: string, a?: Amount): Inputs => (a ? { [key]: a.v, [`${key}U`]: a.u } : {});
const count = (o: Inputs) => Object.keys(o).filter((k) => !k.endsWith('U')).length;
/** Plain numbers in some text, thousands commas taken out. */
const numbers = (s: string) => [...s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').matchAll(/(?<![\w.])-?\d+(?:\.\d+)?(?:\/\d+)?/g)].map((m) => m[0]);
/** Several things at once (two carts, two people): the one-object rules leave these alone. */
const TWO = /\bcollid|\bcollision|\bstick|\bexplo|\brecoil|\btwo\b|\bboth\b|\beach other\b/;

const MECHANICS: Rule = (s, raw) => {
  const list = amounts(easier(raw));
  const [m, v, a, F, d, t, E] = [MASS, SPEED, ACCEL, FORCE, LENGTH, TIME, ENERGY].map((u) => of(list, u));
  if (TWO.test(s) || m.length > 1) return null;
  if (/momentum/.test(s) && v.length < 2) {
    const p = list.filter((x) => /^kg·?m\/s$/.test(x.u.replace(/\s/g, '')));
    const got = { ...box('m', m[0]), ...box('v', v[0]), ...(p[0] ? { p: p[0].v } : {}) };
    return count(got) === 2 ? hit('momentum', { mode: 'p', find: !got.p ? 'p' : 'm' in got ? 'v' : 'm', ...got }) : null;
  }
  if (/kinetic energy/.test(s) && !/potential|total|lost|conserv/.test(s) && v.length < 2) {
    const got = { ...box('KE', E[0]), ...box('m', m[0]), ...box('v', v[0]) };
    return count(got) === 2 ? hit('energy', { mode: 'ke', find: !('KE' in got) ? 'KE' : 'm' in got ? 'v' : 'm', ...got }) : null;
  }
  if (/potential energy/.test(s) && !/kinetic|spring|elastic|electric|charge|total/.test(s) && !v.length) {
    const got = { ...box('PE', E[0]), ...box('m', m[0]), ...box('h', d[0]) };
    return count(got) === 2 ? hit('energy', { mode: 'pe', find: !('PE' in got) ? 'PE' : 'm' in got ? 'h' : 'm', ...got }) : null;
  }
  if (/\bpower\b/.test(s) && E[0] && t[0]) return hit('energy', { mode: 'power', find: 'P', ...box('W', E[0]), ...box('t', t[0]) });
  const deg = /(\d+(?:\.\d+)?)\s*(?:°|deg)/.exec(s)?.[1];
  if (/\bwork\b/.test(s) && F.length === 1 && d.length === 1 && !m.length) return hit('energy', { mode: 'work', find: 'W', ...box('F', F[0]), ...box('d', d[0]), ...(deg ? { angle: deg } : {}) });
  if (deg || /friction|incline|ramp|pulley|elevator|lift\b|tension|circular|radius|spring|orbit|satellite/.test(s)) return null;
  // Weight: the force gravity puts on a mass.
  if (/\bweight\b|\bweighs\s*$|(?:how much|what) (?:does|do|would|will)\b.*\bweigh|\bforce\b.*\bbetween (?:the )?earth and\b/.test(s) && m[0] && !F.length && !a.length && !/planet|percent|grams? of|apparent|water|buoy/.test(s)) return hit('forces', { mode: 'newton', find: 'F', ...box('m', m[0]), a: '9.8' });
  if ((F.length === 1 || /\bforce\b/.test(s)) && !d.length && !t.length && !v.length) {
    const got = { ...box('F', F[0]), ...box('m', m[0]), ...box('a', a[0]) };
    if (count(got) === 2) return hit('forces', { mode: 'newton', find: !('F' in got) ? 'F' : 'm' in got ? 'a' : 'm', ...got });
  }
  if (/\bforce\b/.test(s) && m.length) return null;
  // Speeding up or slowing down in a straight line: any three of v₀, v, a, t and d.
  if (F.length || E.length || !/accelerat|speeds? up|slows?|brak|\bstops?\b|from rest|to rest|decelerat|skid/.test(s)) return null;
  const rest0 = /from rest|starts? (?:at|from) rest|initially at rest|from a stop|\brunway\b|(?:needs? to|must) reach/.test(s);
  const rest1 = /to rest|to a (?:complete )?stop|\bstops?\b|until it stops/.test(s) && !rest0;
  const got: Inputs = {};
  if (rest0) { got.v0 = '0'; got.v0U = 'm/s'; Object.assign(got, box('v', v[0])); }
  else if (rest1) { Object.assign(got, box('v0', v[0])); got.v = '0'; got.vU = 'm/s'; }
  else Object.assign(got, box('v0', v[0]), box('v', v[1]));
  if (a[0]) Object.assign(got, box('a', a[0]));
  if (a[0] && !a[0].v.startsWith('-') && /slow|brak|decelerat|skid/.test(s)) got.a = `-${a[0].v}`;
  Object.assign(got, box('t', t[0]), box('d', d[0]));
  if (count(got) !== 3 || v.length > 2 || a.length > 1 || t.length > 1 || d.length > 1) return null;
  const free = ['a', 'd', 't', 'v', 'v0'].filter((k) => !(k in got));
  const asked = /how far|distance|displacement|how long (?:an? |is|must|should|does)[^.?]*(?:runway|track|road|driveway|ramp)/.test(s) ? 'd' : /how long|(?:what|find|how much)[^.?]*\btime\b|when/.test(s) ? 't' : /how fast|(?:final|its|the) (?:speed|velocity)/.test(s) ? 'v' : /(?:find|what|calculate|determine)[^.?]*accelerat/.test(s) ? 'a' : '';
  return hit('kinematics', { mode: 'suvat', find: free.includes(asked) ? asked : free[0], ...got });
};

const PERCENT: Rule = (s) => {
  const t = s.replace(/\s*percent\b/g, '%').replace(/\s+%/g, '%').replace(/(\d),(?=\d{3})/g, '$1');
  const N = '\\$?(\\d+(?:\\.\\d+)?)';
  let m = new RegExp(`\\b(increase|raise|grow|decrease|reduce|lower|drop)[sd]?\\s+${N}\\s+by\\s+${N}%`).exec(t);
  if (m) return hit('percent', { mode: 'chg', old: m[2], chg: `${/^(?:inc|rai|gro)/.test(m[1]) ? '' : '-'}${m[3]}` });
  m = new RegExp(`${N}\\s+(increased|decreased|reduced|raised)\\s+by\\s+${N}%`).exec(t);
  if (m) return hit('percent', { mode: 'chg', old: m[1], chg: `${/^(?:inc|rai)/.test(m[2]) ? '' : '-'}${m[3]}` });
  m = new RegExp(`mark(?:s|ed)?\\s+up\\s+(?:an?\\s+|the\\s+)?(?:\\w+\\s+){0,3}?${N}\\D*?\\bby\\s+${N}%`).exec(t) ?? new RegExp(`${N}\\D*?\\bmarked\\s+up\\s+(?:by\\s+)?${N}%`).exec(t);
  if (m) return hit('percent', { mode: 'price', price: m[1], up: m[2] });
  const [cost, tip, tax] = [/\$\s?(\d+(?:\.\d+)?)/.exec(t)?.[1], /(\d+(?:\.\d+)?)%\s*(?:tip|gratuity)|(?:tip|gratuity)[^.?\d$]*(\d+(?:\.\d+)?)%/.exec(t), /(\d+(?:\.\d+)?)%\s*(?:sales\s*)?tax|tax[^.?\d$]*(\d+(?:\.\d+)?)%/.exec(t)];
  if (cost && (tip || tax) && [...t.matchAll(/\$/g)].length === 1) return hit('percent', { mode: 'price', price: cost, tip: tip?.[1] ?? tip?.[2] ?? '', tax: tax?.[1] ?? tax?.[2] ?? '' });
  // "3 apples cost $2.40, how much do 5 apples cost": the same thing twice, one price.
  const buy = /(\d+(?:\.\d+)?)\s+([a-z]+?)s?\s+(?:costs?|are|is|for)\s+\$\s?(\d+(?:\.\d+)?)\D+?(\d+(?:\.\d+)?)\s+([a-z]+?)s?\b/.exec(t);
  if (buy && buy[2] === buy[5] && numbers(t.replace(/\$/g, ' ')).length === 3) return hit('percent', { mode: 'prop', a: buy[3], b: buy[1], d: buy[4] });
  return null;
};

const gcdOf = (a: number, b: number): number => (b ? gcdOf(b, a % b) : a);
const NUMBERS: Rule = (s, raw) => {
  if (/\b(?:gcf|gcd|hcf|lcm|lcd)\b|(?:greatest|highest|largest) common (?:factor|divisor)|(?:least|lowest|smallest) common (?:multiple|denominator)/.test(s)) {
    const list = numbers(s).map((n) => n.replace(/^\d+\//, '')).filter((n) => /^\d+$/.test(n));
    return list.length >= 2 && !/[a-z]\s*\^|\dx\b/.test(s) ? hit('numbers', { mode: 'factors', list: list.join(', ') }) : null;
  }
  if (/prime factor|factor tree|prime decomposition|\bis \d+ (?:a )?prime|(?:list|all|find)[^.]*\bfactors of \d/.test(s)) {
    const n = numbers(s).filter((x) => /^\d+$/.test(x));
    return n.length ? hit('numbers', { mode: 'factors', list: n.join(', ') }) : null;
  }
  const round = /round\s+(-?[\d,]*\.?\d+)\s+to\s+(?:the\s+)?(?:nearest\s+)?(.+?)[?.]?$/.exec(s);
  if (round) {
    const to = /thousandth|3 decimal|three decimal/.test(round[2]) ? '-3' : /hundredth|2 decimal|two decimal|cent\b/.test(round[2]) ? '-2' : /tenth|1 decimal|one decimal/.test(round[2]) ? '-1' : /whole|ones?\b|integer|unit|dollar/.test(round[2]) ? '0' : /thousands?\b/.test(round[2]) ? '3' : /hundreds?\b/.test(round[2]) ? '2' : /tens?\b/.test(round[2]) ? '1' : '';
    if (to) return hit('numbers', { mode: 'round', v: round[1].replace(/,/g, ''), c_to: to });
  }
  // Fractions with something done to them, or one to simplify. Whole-number sums stay with the calculator.
  const body = raw.trim().replace(/^(?:please\s+)?(?:simplify|reduce|add|subtract|multiply|divide|evaluate|calculate|compute|work out|solve|what\s+is|what's|find)\s*:?\s+/i, '').replace(/\s*(?:=\s*)?\??\s*$/, '').replace(/\s+(?:plus|and)\s+/gi, ' + ').replace(/\s+minus\s+/gi, ' - ').replace(/\s+(?:times|of)\s+/gi, ' × ').replace(/\s+(?:divided by|over)\s+/gi, ' ÷ ').replace(/\s+(?:to|in|into)\s+(?:simplest form|lowest terms)$/i, '');
  const F = String.raw`[-−]?(?:\d+\s+)?\d+\s*/\s*\d+|[-−]?\d+`;
  // 3/4 by itself has nothing to work out: the calculator gives the decimal.
  const alone = /^(\d+)\s*\/\s*(\d+)$/.exec(body);
  if (alone && !/simplif|reduce|lowest|simplest/.test(s) && gcdOf(Number(alone[1]), Number(alone[2])) === 1) return null;
  if (new RegExp(`^\\(?(?:${F})\\)?(?:\\s*[-+−×÷*·]\\s*\\(?(?:${F})\\)?)*$`).test(body) && /\d\s*\/\s*\d/.test(body)) return hit('numbers', { mode: 'fractions', e: body });
  const mixed = /^(?:write|convert|change|turn)?\s*([-−]?\d*\.\d+|[-−]?(?:\d+\s+)?\d+\/\d+)\s+(?:as|to|into|in)\s+(?:an?\s+)?(?:improper |mixed )?(?:fraction|mixed number|decimal|percent)/i.exec(raw.trim());
  return mixed ? hit('numbers', { mode: 'fractions', e: mixed[1] }) : null;
};

const ALGEBRA: Rule = (s, raw) => {
  const body = raw.trim().replace(/[?.]\s*$/, '');
  // "log base 3 of 81", "simplify log_2(32)"
  const log = /log\s*(?:_|base\s*)\(?(\d+(?:\.\d+)?)\)?\s*(?:of\s*)?\(?\s*(\d+(?:[./]\d+)?)\s*\)?$/.exec(s.replace(/[?.]\s*$/, ''));
  if (log && !/[=+*]/.test(s)) return hit('logs', { mode: 'eval', b: log[1], v: log[2] });
  // A line through a point, parallel or at right angles to another line.
  const pt = /\(\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*\)/.exec(s.replace(/[−–]/g, '-'));
  if (/parallel|perpendicular/.test(s) && pt) {
    const eq = /(?:y\s*=\s*[-−\d./x\s+*]+|[-−\d./]*\s*x\s*[-−+]\s*[\d./]*\s*y\s*=\s*[-−\d./]+)/i.exec(raw);
    const line = eq && parseLinearEquation(eq[0].trim());
    const k = line && line.ok ? slopeOf(line.value) : null;
    if (k) {
      const [p, q] = /parallel/.test(s) ? k : [-k[1], k[0]];
      const m = q === 0 ? 'undefined' : q < 0 ? `${-p}/${-q}` : `${p}/${q}`;
      return hit('pointSlope', { mode: 'slope', x1: pt[1], y1: pt[2], m: m.replace(/\/1$/, ''), x2: '', y2: '' });
    }
  }
  // "write 2x + 3y = 12 in slope-intercept form"
  const std = /^(?:write|put|convert|change|rewrite)?\s*(.+?=.+?)\s+(?:in|to|into)\s+(slope[- ]?intercept|y\s*=\s*mx\s*\+\s*b|vertex)(?:\s+form)?$/i.exec(body);
  if (std && !/vertex/i.test(std[2]) && parseLinearEquation(std[1]).ok) return hit('standardToSlope', { eq: std[1] });
  // Vertex form, completing the square, and "the vertex of …".
  if (/vertex|complet\w* the square|axis of symmetry/.test(s) && /x\s*(?:\^\s*2|²)/i.test(raw) && !/y\s*(?:\^\s*2|²)/i.test(raw)) {
    const q = /(?:(?:y|f\s*\(\s*x\s*\))\s*=\s*)?([-−\d.\s]*x\s*(?:\^\s*2|²)[-−+\d.\sx]*?)(?=\s*(?:=\s*0|by|in|to|using|$|[?.,]))/i.exec(raw);
    if (q) return hit('conics', { mode: 'eq', eq: `y = ${q[1].trim()}` });
  }
  // One polynomial added to or taken from another.
  const sum = /^\(([^()]*[a-z][^()]*)\)\s*([-+−])\s*\(([^()]+)\)$/i.exec(body.replace(/^(?:simplify|add|subtract|combine|find|what is)\s*:?\s+/i, ''));
  if (sum && !/[=<>|]/.test(body)) return hit('polynomials', { mode: 'combine', p: sum[1], q: sum[3], c_op: sum[2] === '+' ? '+' : '-' });
  return null;
};
/** The slope as a whole-number fraction: −A/B for Ax + By = C. */
function slopeOf(eq: LinearEquation): [number, number] | null {
  const { A, B } = toStandard(eq);
  if (B.isZero()) return A.isZero() ? null : [1, 0];
  const m = A.div(B).neg();
  return [Number(m.n), Number(m.d)];
}

const CHANCE: Rule = (s) => {
  if (/how many (?:different )?ways|\barranged?\b/.test(s)) {
    const words: Record<string, string> = { two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
    const list = numbers(s.replace(/\b(two|three|four|five|six|seven|eight|nine|ten)\b/g, (w) => words[w]));
    const row = /arrange|order|line up|\bin a (?:line|row)\b|sit|stand|finish|1st|first/.test(s);
    if (list.length === 1 && row && /people|students|books|kids|friends|children|cars|photos|songs|runners|players/.test(s)) return hit('counting', { mode: 'pick', c_order: 'yes', c_again: 'no', n: list[0], r: list[0] });
    if (list.length === 2 && /choose|chosen|pick|select|committee|team|group|president/.test(s)) {
      const [n, r] = [...list].map(Number).sort((a, b) => b - a);
      return hit('counting', { mode: 'pick', c_order: /president|order|arrange|1st|first|rank/.test(s) ? 'yes' : 'no', c_again: 'no', n: String(n), r: String(r) });
    }
    return null;
  }
  if (!/probab|chance|likely|odds/.test(s) || /\band\b[^.?]*\bthen\b|without replac|with replac|\btwo\b|both|given|at least|\bor\b|twice|in a row/.test(s)) return null;
  // One die.
  if (/\b(?:roll\w*|die|dice)\b/.test(s) && !/\d+\s+(?:dice|times)/.test(s)) {
    const k = /\beven\b|\bodd\b|\bprime\b/.test(s) ? 3 : /(?:greater|more|higher|bigger) than (\d)/.test(s) ? 6 - Number(/than (\d)/.exec(s)![1]) : /(?:less|lower|smaller) than (\d)/.test(s) ? Number(/than (\d)/.exec(s)![1]) - 1 : /\b(?:a|an|the number)\s+(?:[1-6]|one|three|four|five|six)\b/.test(s) ? 1 : 0;
    return k > 0 && k < 6 ? hit('probability', { mode: 'one', k: String(/\bnot\b|n't\b/.test(s) ? 6 - k : k), n: '6' }) : null;
  }
  // "3 red and 5 blue marbles … picking a red one"
  const kinds = [...s.matchAll(/(\d+)\s+([a-z]+)(?=\s*(?:,|and\b|marbles?|balls?|socks?|cand\w+|tiles?|cards?|pens?|beads?|chips?|counters?|sweets?|girls?|boys?|[.?]))/g)].map((m) => [Number(m[1]), m[2].replace(/s$/, '')] as const);
  if (kinds.length < 2) return null;
  const ask = s.slice(Math.max(s.search(/probab|chance|likely|odds/), 0));
  const want = kinds.filter(([, c]) => new RegExp(`\\b${c}`).test(ask));
  if (want.length !== 1 || kinds.some(([, c], i) => kinds.findIndex(([, o]) => o === c) !== i)) return null;
  const all = kinds.reduce((n, [k]) => n + k, 0);
  return hit('probability', { mode: 'one', k: String(/\bnot\b/.test(ask) ? all - want[0][0] : want[0][0]), n: String(all) });
};

const SHAPES: Rule = (s, raw) => {
  // A ladder on a wall, with nothing moving: a right triangle.
  if (/ladder/.test(s) && /wall|building|house/.test(s) && !/slid|slip|rate|per second|°|deg|angle|pull/.test(s)) {
    const l = of(amounts(easier(raw)), LENGTH);
    if (l.length === 2 && l[0].u === l[1].u) {
      const long = /(\d+(?:\.\d+)?)[\s-]*(?:ft|feet|foot|m|meters?|metres?)?[\s-]*ladder|ladder[^.?]*?(\d+(?:\.\d+)?)\s*(?:ft|feet|m\b|meters?|metres?)[^.?]*long|ladder\s+(?:of\s+|is\s+)?(\d+(?:\.\d+)?)/.exec(s);
      const c = long?.[1] ?? long?.[2] ?? long?.[3];
      const other = l.find((x) => x.v !== c)?.v;
      return c && other ? hit('pythag', { mode: 'one', a: other, b: '', c }) : null;
    }
  }
  if (/triangle/.test(s) && /\bangles?\b/.test(s) && !/right|isosceles|equilateral|similar|exterior|polygon/.test(s)) {
    const deg = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:°|deg)/g)].map((m) => m[1]);
    if (deg.length === 2 && numbers(s.replace(/°/g, ' ')).length === 2) return hit('triangleAngles', { mode: 'sum', ang1: deg[0], ang2: deg[1], ang3: '' });
  }
  if (/triangle/.test(s) && /\bsides?\b/.test(s) && !/right|area|similar|isosceles|midsegment|perimeter|possible|can |form|make/.test(s)) {
    const l = numbers(s.replace(/(\d)\s*(?:cm|mm|ft|in|m)\b/g, '$1'));
    if (l.length === 3) return hit('anyTriangle', { mode: 'any', a: l[0], b: l[1], c: l[2] });
  }
  return null;
};

const SCIENCE: Rule = (s, raw) => {
  // 100 F to C
  const T = /(-?\d+(?:\.\d+)?)\s*(?:°\s*|degrees?\s+)?(f|c|k|fahrenheit|celsius|kelvin)\s+(?:to|in|into)\s+(?:°\s*|degrees?\s+)?(f|c|k|fahrenheit|celsius|kelvin)[?.]?$/.exec(s);
  if (T) { const u = (w: string) => ({ f: '°F', c: '°C', k: 'K' })[w[0]]!; return hit('sigfigs', { mode: 'conv', v: T[1], from: u(T[2]), to: u(T[3]) }); }
  // How acidic, from a concentration of H⁺ or OH⁻.
  const ion = /\[?\s*(h\+?|h3o\+?|oh-?|h⁺|oh⁻|hydronium|hydroxide|hydrogen)\s*\]?\s*(?:ion)?\s*(?:concentration)?\s*(?:=|is|of|:)\s*(\d[\d.]*(?:\s*(?:[x×*·]\s*10\s*\^?\s*\(?-?\s*\d+\)?|e-?\d+))?)/.exec(s.replace(/[−–]/g, '-'));
  if (ion && /\bpo?h\b|acid|bas/.test(s)) return hit('acids', { mode: 'ph', c_have: /^(?:oh|hydroxide)/.test(ion[1]) ? 'OH' : 'H', x: ion[2].replace(/\s*[x×*·]\s*10\s*\^?\s*\(?\s*/, 'e').replace(/[)\s]/g, '') });
  // Molarity from moles and litres.
  if (/molarity|concentration/.test(s) && !/dilut|\bph\b/.test(s)) {
    const l = amounts(raw);
    const [n, V] = [of(l, ['mol', 'mmol'])[0], of(l, ['L', 'mL'])[0]];
    if (n && V && n.u === 'mol') return hit('solutions', { mode: 'molarity', n: n.v, nU: 'mol', V: V.v, VU: V.u });
  }
  return null;
};

export function detectEveryday(raw: string): DetectedProblem | null {
  const s = raw.toLowerCase().replace(/[−–]/g, '-');
  for (const rule of [NUMBERS, PERCENT, MECHANICS, ALGEBRA, CHANCE, SHAPES, SCIENCE]) {
    const got = rule(s, raw);
    if (got) return got;
  }
  return null;
}

const UNIT_WORD = /^(?:mm|cm|km|in|ft|yd|mi|m)$/;

/** Everyday problems with no tool of their own, as lines for the Formula window. */
export function everydayFormula(raw: string): string | null {
  const s = raw.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1');
  if (/\bsimple\b/.test(s) && /interest|loan|borrow|invest|deposit/.test(s)) {
    const P = /\$\s?(\d+(?:\.\d+)?)/.exec(s)?.[1];
    const r = near(s, null, /%|percent/);
    const months = near(s, null, /months?/);
    const t = near(s, null, /years?|yrs?/) || (months && String(Number((Number(months) / 12).toPrecision(10))));
    const all = /\btotal\b|\bowe|pay back|repay|\bbalance\b|altogether|in the account|\bworth\b/.test(s) && !/total interest|interest in total/.test(s);
    return P && r && t ? `${all ? 'A = P + P r t' : 'I = P r t'}\nP = ${P}\nr = ${Number((Number(r) / 100).toPrecision(10))}\nt = ${t}` : null;
  }
  // "Evaluate 2a + 3b when a = 4 and b = -1": the letters are all given.
  const plug = /^\s*(?:(?:please\s+)?(?:evaluate|simplify|find|calculate|compute|what(?:'s| is))\s+)?(?:the\s+value\s+of\s+)?([^=]+?)\s*,?\s+(?:when|if|for|at|where|given(?:\s+that)?)\s+((?:[a-z]\s*=\s*-?\d+(?:\.\d+)?(?:\/\d+)?\s*(?:,\s*(?:and\s+)?|and\s+)?)+)\s*[?.]?\s*$/i.exec(raw.replace(/[−–]/g, '-'));
  if (plug && !/[a-z]{4,}/i.test(plug[1]) && /[a-z]/i.test(plug[1])) {
    const given = [...plug[2].matchAll(/([a-z])\s*=\s*(-?[\d./]+)/gi)].map((m) => [m[1], m[2]]);
    const used = new Set(plug[1].match(/[a-z]/gi));
    if ([...used].every((l) => given.some(([k]) => k === l)) && !used.has('e')) return [`result = ${plug[1].replace(/([a-z])(?=[a-z(])/gi, '$1 ').replace(/(\d|\))(?=[a-z(])/gi, '$1 ')}`, ...given.filter(([k]) => used.has(k)).map(([k, v]) => `${k} = ${v}`)].join('\n');
  }
  // "Heat to raise 50 g of water 20 degrees": water’s own number is known.
  const warm = /\b(?:heat|energy|joules?)\b/.test(s) && /\b(?:raise|heat|warm)\b/.test(s) && /water/.test(s) && !/[=]|°\s*[cf]?\s*(?:to|and)|from/.test(s) && /(\d+(?:\.\d+)?)\s*(kg|g|grams?|kilograms?|ml|l|liters?)\b(?:\s+of)?\s+(?:liquid\s+)?water\s+(?:by\s+|up\s+)?(\d+(?:\.\d+)?)\s*(?:°\s*c?|degrees?(?:\s*c(?:elsius)?)?|c|k)?\s*\??$/.exec(s);
  if (warm) return `Q = m c ΔT\nm = ${warm[1]} ${/^(?:kg|kilo|l)/.test(warm[2]) ? 'kg' : 'g'}\nc = 4.184 J/(g*K)\nΔT = ${warm[3]} K`;
  // "How many neutrons are in carbon-14": the mass number, less the protons.
  const iso = /how many neutrons/.test(s) && /\b([A-Za-z]{1,13})\s?-\s?(\d{1,3})\b/.exec(raw);
  const el = iso && findElement(iso[1]);
  if (iso && el && Number(iso[2]) >= el.z && !/fission|releas|react|decay|→|->/.test(s)) return `N = A - Z\nA = ${iso[2]}\nZ = ${el.z}`;
  const back = shortFormula(raw) ?? shapeBack(s) ?? algebraStory(raw);
  if (back) return back;
  // Two or three angles that share 90° or 180° in a ratio.
  const parts = /\bratio\s*(?:of\s+)?(\d+)\s*(?::|to)\s*(\d+)(?:\s*(?::|to)\s*(\d+))?/.exec(s);
  const total = /complementary/.test(s) ? 90 : /supplementary|angles of a triangle|triangle[^.?]*angles/.test(s) ? 180 : 0;
  if (parts && total && /angle/.test(s) && (total === 90 || /supplementary/.test(s)) === !parts[3]) return `x = ${total} / (${parts.slice(1).filter(Boolean).join(' + ')})\nA = ${parts[1]} x\nB = ${parts[2]} x${parts[3] ? `\nC = ${parts[3]} x` : ''}`;
  // Around the outside of a triangle with three known sides.
  const sides = /triangle[^.?]*\bsides\b[^\d]*(\d+(?:\.\d+)?)\s*([a-z]+)?\s*(?:,\s*(?:and\s+)?|\s+and\s+)(\d+(?:\.\d+)?)\s*([a-z]+)?\s*(?:,\s*(?:and\s+)?|\s+and\s+)(\d+(?:\.\d+)?)\s*([a-z]+)?/.exec(s);
  if (/perimeter/.test(s) && !/\barea\b|find the (?:third|missing)/.test(s) && sides) {
    const u = UNIT_WORD.exec(sides[6] ?? '') ? ` ${sides[6]}` : '';
    return `P = a + b + c\na = ${sides[1]}${u}\nb = ${sides[3]}${u}\nc = ${sides[5]}${u}`;
  }
  const even = /\barea\b/.test(s) && /equilateral triangle/.test(s) && !/perimeter|height/.test(s) && /\bsides?\D{0,18}?(\d+(?:\.\d+)?)\s*(mm|cm|km|in|ft|yd|mi|m)?\b/.exec(s);
  if (even) return `A = sqrt(3) / 4 * s^2\ns = ${even[1]}${even[2] ? ` ${even[2]}` : ''}`;
  const across = /\barea\b/.test(s) && /square/.test(s) && /diagonals?\D{0,12}?(\d+(?:\.\d+)?)\s*(mm|cm|km|in|ft|yd|mi|m)?\b/.exec(s);
  if (across && !/rectangle|rhombus|perimeter/.test(s)) return `A = d^2 / 2\nd = ${across[1]}${across[2] ? ` ${across[2]}` : ''}`;
  // A z-score turned back into a value.
  const z = GIVEN_Z.exec(s);
  const [mid, spread] = [near(s, /mean|average/, null), near(s, /standard deviation|std\.? ?dev\.?|\bsd\b/, null)];
  if (wantsZ(s) && mid && spread) {
    const left = s.replace(/(?:mean|average)[^\d-]*-?[\d.,]*\d/, ' ').replace(/(?:standard deviation|std\.? ?dev\.?|\bsd\b)[^\d-]*[\d.]*\d/, ' ').match(/-?\d+(?:\.\d+)?/g);
    if (left?.length === 1) return `z = (x - m) / s\nx = ${left[0]}\nm = ${mid}\ns = ${spread}`;
  }
  if (z && mid && spread) return `x = m + z s\nm = ${mid}\nz = ${z[1] ?? z[2]}\ns = ${spread}`;
  const l = amounts(easier(raw));
  // The notes above the lowest one are whole multiples of it.
  const nth = /(\d+)(?:st|nd|rd|th)\s+harmonic/.exec(s)?.[1] ?? { second: '2', third: '3', fourth: '4', fifth: '5' }[/(second|third|fourth|fifth)\s+harmonic/.exec(s)?.[1] ?? ''];
  if (nth && /fundamental|first harmonic/.test(s) && /string|open/.test(s) && l.length === 1 && l[0].u === 'Hz') return `f_n = n f_1\nn = ${nth}\nf_1 = ${l[0].v} Hz`;
  // Light slows down in glass and water.
  const slow = /speed of light in/.test(s) && !/angle|°|wavelength|\bhz\b/.test(s) && /(?:\bn\s*(?:=|is|of)|index of refraction\D{0,8}|refractive index\D{0,8})\s*(\d\.\d+|\d)/.exec(s);
  if (slow) return `v = c / n\nc = 299792458 m/s\nn = ${slow[1]}`;
  const [bend, about] = [of(l, SPEED), of(l, LENGTH)];
  const [mass, sec] = [of(l, MASS), of(l, TIME)];
  // Climbing stairs: the work against gravity, over the time it took.
  if (/\bpower\b/.test(s) && /climb|stairs|lift|rais|hoist|run(?:s|ning)? up/.test(s) && l.length === 3 && mass[0] && about[0] && sec[0]) return `P = m g h / t\nm = ${mass[0].v} ${mass[0].u}\ng = 9.8 m/s^2\nh = ${about[0].v} ${about[0].u}\nt = ${sec[0].v} ${sec[0].u}`;
  if (/efficien/.test(s) && /engine|carnot/.test(s) && l.length === 2 && l.every((x) => x.u === 'K')) { const [a, b] = l.map((x) => Number(x.v)); return `e = 1 - T_c / T_h\nT_h = ${Math.max(a, b)} K\nT_c = ${Math.min(a, b)} K`; }
  // A heater, a bulb, a kettle: energy is power times time.
  // Pulled along the floor by a rope at an angle: only the level part of the pull counts.
  const tug = of(l, ['N', 'kN']);
  const lean = /(\d+(?:\.\d+)?)\s*(?:°|-?\s*deg)/.exec(s)?.[1];
  if (lean && tug.length === 1 && mass.length === 1 && /accelerat/.test(s) && /pull|drag|push|rope/.test(s) && /frictionless|no friction|without friction/.test(s) && !/ramp|incline|slope|hill/.test(s) && !about.length && !sec.length) return `a = F cos(θ) / m\nF = ${tug[0].v} ${tug[0].u}\nm = ${mass[0].v} ${mass[0].u}\nθ = ${lean} deg`;
  // The force that stops something in so many meters: its motion energy, over the distance.
  if (/\bforce\b/.test(s) && /\bstop|to rest|\bbrak/.test(s) && l.length === 3 && mass[0] && bend[0] && about[0] && !/friction|spring|coefficient/.test(s)) return `F = m v^2 / (2 d)\nm = ${mass[0].v} ${mass[0].u}\nv = ${bend[0].v} ${bend[0].u}\nd = ${about[0].v} ${about[0].u}`;
  const [farad, volt] = [of(l, ['F', 'mF', 'µF', 'nF', 'pF']), of(l, ['V', 'kV', 'mV'])];
  if (/energy/.test(s) && /capacitor/.test(s) && l.length === 2 && farad[0] && volt[0]) return `U = C V^2 / 2\nC = ${farad[0].v} ${farad[0].u}\nV = ${volt[0].v} ${volt[0].u}`;
  // Hanging under water, it feels lighter by the weight of the water it pushes aside.
  const room = of(l, ['m^3', 'cm^3', 'L', 'mL']);
  if (/apparent weight|weigh[^.?]*(?:under ?water|in (?:the )?water|submerged)/.test(s) && /water|submerged/.test(s) && l.length === 2 && mass[0] && room[0]) return `W = m g - ρ V g\nm = ${mass[0].v} ${mass[0].u}\nV = ${room[0].v} ${room[0].u}\nρ = 1000 kg/m^3\ng = 9.8 m/s^2`;
  // Heat going into something, and how much warmer it gets.
  const c = /\bc\s*(?:=|is)\s*(\d*\.?\d+)\s*j\s*\/\s*\(?\s*g\b/.exec(s)?.[1] ?? /(\d*\.?\d+)\s*j\s*\/\s*\(?\s*g\b/.exec(s)?.[1];
  const heat = l.filter((x) => x.u === 'J' || x.u === 'kJ');
  if (c && heat.length === 1 && mass.length === 1 && /temperature\s+(?:rise|change|increase|go)|how much (?:hotter|warmer)|(?:rise|change|increase) in temperature/.test(s) && !/final temp|\bfrom\b/.test(s) && !/(\d)\s*°\s*c\b/.test(s)) return `T = Q / (m c)\nQ = ${heat[0].v} ${heat[0].u}\nm = ${mass[0].v} ${mass[0].u}\nc = ${c} J/(g K)`;
  const kwh = /kwh|kilowatt.?hour/.test(s);
  const watts = of(l, ['W', 'kW']);
  if (/energy|kwh|joules/.test(s) && l.length === 2 && watts[0] && sec[0]) return `E = P t${kwh ? ' / k' : ''}\nP = ${watts[0].v} ${watts[0].u}\nt = ${sec[0].v} ${sec[0].u}${kwh ? '\nk = 1 kWh' : ''}`;
  // The strong acid and base that cancel out: C₁V₁ = C₂V₂.
  const [conc, vols] = [of(l, ['M']), of(l, ['mL', 'L'])];
  if (/neutrali[sz]|titrat/.test(s) && l.length === 3 && conc.length === 1 && vols.length === 2 && !/h2so4|\(oh\)2|ca\(|acetic|weak/.test(s)) {
    const [a, b] = Math.abs(vols[0].end - conc[0].at) + Math.abs(vols[0].at - conc[0].end) < Math.abs(vols[1].end - conc[0].at) + Math.abs(vols[1].at - conc[0].end) ? vols : [vols[1], vols[0]];
    return `C_2 = C_1 V_1 / V_2\nC_1 = ${conc[0].v} mol/L\nV_1 = ${a.v} ${a.u}\nV_2 = ${b.v} ${b.u}`;
  }
  // Doubling (or tripling) every so often.
  const dbl = /(doubl|tripl)\w*\s+(?:in (?:size|number)\s+)?every\s+(\d+(?:\.\d+)?)?\s*(second|minute|hour|day|week|month|year)s?/.exec(s);
  if (dbl) {
    const t = new RegExp(`(?:after|in|for)\\s+(\\d+(?:\\.\\d+)?)\\s*${dbl[3]}`).exec(s.replace(dbl[0], ' '))?.[1];
    const n0 = /(?:there (?:are|is|were)|start\w*(?: (?:with|at|out with))?|initial\w*(?: (?:is|of|population(?: of)?))?|begin\w*(?: with)?|have|has)\s+(\d+(?:\.\d+)?)/.exec(s)?.[1];
    if (t && n0) return `N = N_0 * ${dbl[1] === 'doubl' ? 2 : 3}^(t / T)\nN_0 = ${n0}\nt = ${t}\nT = ${dbl[2] ?? '1'}`;
  }
  if (/centripetal acceleration|acceleration[^.?]*(?:circle|curve|circular)|(?:circle|curve|circular)[^.?]*acceleration/.test(s) && l.length === 2 && bend[0] && about[0]) return `a = v^2 / r\nv = ${bend[0].v} ${bend[0].u}\nr = ${/diameter/.test(s) ? Number(about[0].v) / 2 : about[0].v} ${about[0].u}`;
  const [pull, stretch, k] = [of(l, FORCE), of(l, LENGTH), l.filter((x) => x.u === 'N/m')];
  if (/spring/.test(s) && l.length === 2 && !/energy|work|period|oscill/.test(s)) {
    if (k[0] && stretch[0]) return `F = k x\nk = ${k[0].v} N/m\nx = ${stretch[0].v} ${stretch[0].u}`;
    if (pull[0] && stretch[0]) return `k = F / x\nF = ${pull[0].v} ${pull[0].u}\nx = ${stretch[0].v} ${stretch[0].u}`;
    if (pull[0] && k[0]) return `x = F / k\nF = ${pull[0].v} ${pull[0].u}\nk = ${k[0].v} N/m`;
  }
  if (/impulse/.test(s) && l.length === 2 && of(l, FORCE)[0] && of(l, TIME)[0]) return `J = F t\nF = ${of(l, FORCE)[0].v} ${of(l, FORCE)[0].u}\nt = ${of(l, TIME)[0].v} ${of(l, TIME)[0].u}`;
  // Distance, speed and time, with two of the three.
  const [d, t, v] = [of(l, LENGTH), of(l, TIME), of(l, SPEED)];
  if (l.length !== 2 || /accelerat|rest|momentum|energy|force|drop|fall|thrown|throw|jump|wave|sound|light|river|current|radius|°/.test(s) || !/\b(speed|fast|far|long|distance|time|travel|goes|drive|walk|run|ride|fl(?:y|ies))/.test(s)) return null;
  if (d[0] && t[0]) return `v = d / t\nd = ${d[0].v} ${d[0].u}\nt = ${t[0].v} ${t[0].u}`;
  if (v[0] && t[0]) return `d = v t\nv = ${v[0].v} ${v[0].u}\nt = ${t[0].v} ${t[0].u}`;
  if (d[0] && v[0]) return `t = d / v\nd = ${d[0].v} ${d[0].u}\nv = ${v[0].v} ${v[0].u}`;
  return null;
}
