import type { DetectedProblem } from '../math/detect';
import { parseLinearEquation, toStandard, type LinearEquation } from '../math/linear';
import { amounts, near, type Amount } from './detect';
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

/** Words the unit reader doesn't fold on its own ("m/s/s", "kg*m/s", "meters per second", "feet"). */
const easier = (raw: string) =>
  raw
    .replace(/\bmet(?:er|re)s? per second (?:squared|per second)\b|\bm\/s\/s\b|\bm\/s²|\bm\/s\s?\^\s?2/gi, 'm/s^2')
    .replace(/\bmet(?:er|re)s? per second\b/gi, 'm/s')
    .replace(/\bkilomet(?:er|re)s? per hour\b|\bkph\b|\bkmh\b|\bkm\/hr\b/gi, 'km/h')
    .replace(/\bmiles? per hour\b|\bmi\/hr?\b/gi, 'mph')
    .replace(/\bfeet\b|\bfoot\b/gi, 'ft')
    .replace(/\bmiles?\b/gi, 'mi')
    .replace(/\binch(?:es)?\b/gi, 'in')
    .replace(/(\d)-(?=(?:kg|g|m|cm|km|ft|N|J|s|lb)\b)/g, '$1 ');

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
  if (/momentum/.test(s)) {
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
  if (/\bweight\b|how much (?:does|do|would)\b.*\bweigh/.test(s) && m[0] && !F.length && !a.length && !/moon|mars|jupiter|planet|percent|grams? of/.test(s)) return hit('forces', { mode: 'newton', find: 'F', ...box('m', m[0]), a: '9.8' });
  if ((F.length === 1 || /\bforce\b/.test(s)) && !d.length && !t.length && !v.length) {
    const got = { ...box('F', F[0]), ...box('m', m[0]), ...box('a', a[0]) };
    if (count(got) === 2) return hit('forces', { mode: 'newton', find: !('F' in got) ? 'F' : 'm' in got ? 'a' : 'm', ...got });
  }
  // Speeding up or slowing down in a straight line: any three of v₀, v, a, t and d.
  if (F.length || E.length || !/accelerat|speeds? up|slows?|brak|\bstops?\b|from rest|to rest|decelerat|skid/.test(s)) return null;
  const rest0 = /from rest|starts? (?:at|from) rest|initially at rest|from a stop/.test(s);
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
  const asked = /how far|distance|displacement/.test(s) ? 'd' : /how long|(?:what|find|how much)[^.?]*\btime\b|when/.test(s) ? 't' : /how fast|(?:final|its|the) (?:speed|velocity)/.test(s) ? 'v' : /(?:find|what|calculate|determine)[^.?]*accelerat/.test(s) ? 'a' : '';
  return hit('kinematics', { mode: 'suvat', find: free.includes(asked) ? asked : free[0], ...got });
};

const PERCENT: Rule = (s) => {
  const t = s.replace(/\s*percent\b/g, '%').replace(/\s+%/g, '%').replace(/(\d),(?=\d{3})/g, '$1');
  const N = '\\$?(\\d+(?:\\.\\d+)?)';
  let m = new RegExp(`\\b(increase|raise|grow|decrease|reduce|lower|drop)[sd]?\\s+${N}\\s+by\\s+${N}%`).exec(t);
  if (m) return hit('percent', { mode: 'chg', old: m[2], chg: `${/^(?:inc|rai|gro)/.test(m[1]) ? '' : '-'}${m[3]}` });
  m = new RegExp(`${N}\\s+(increased|decreased|reduced|raised)\\s+by\\s+${N}%`).exec(t);
  if (m) return hit('percent', { mode: 'chg', old: m[1], chg: `${/^(?:inc|rai)/.test(m[2]) ? '' : '-'}${m[3]}` });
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
    return k > 0 ? hit('probability', { mode: 'one', k: String(k), n: '6' }) : null;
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
      const long = /(\d+(?:\.\d+)?)[\s-]*(?:ft|feet|foot|m|meters?|metres?)?[\s-]*ladder|ladder[^.?]*?(\d+(?:\.\d+)?)\s*(?:ft|feet|m\b|meters?|metres?)[^.?]*long/.exec(s);
      const c = long?.[1] ?? long?.[2];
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

/** Everyday problems with no tool of their own, as lines for the Formula window. */
export function everydayFormula(raw: string): string | null {
  const s = raw.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1');
  if (/simple interest/.test(s)) {
    const P = /\$\s?(\d+(?:\.\d+)?)/.exec(s)?.[1];
    const r = near(s, null, /%|percent/);
    const months = near(s, null, /months?/);
    const t = near(s, null, /years?|yrs?/) || (months && String(Number((Number(months) / 12).toPrecision(10))));
    return P && r && t ? `I = P r t\nP = ${P}\nr = ${Number((Number(r) / 100).toPrecision(10))}\nt = ${t}` : null;
  }
  const l = amounts(easier(raw));
  if (/impulse/.test(s) && l.length === 2 && of(l, FORCE)[0] && of(l, TIME)[0]) return `J = F t\nF = ${of(l, FORCE)[0].v} ${of(l, FORCE)[0].u}\nt = ${of(l, TIME)[0].v} ${of(l, TIME)[0].u}`;
  // Distance, speed and time, with two of the three.
  const [d, t, v] = [of(l, LENGTH), of(l, TIME), of(l, SPEED)];
  if (l.length !== 2 || /accelerat|rest|momentum|energy|force|drop|fall|wave|sound|light|river|current|radius|°/.test(s) || !/\b(speed|fast|far|long|distance|time|travel|goes|drive|walk|run|ride|fl(?:y|ies))/.test(s)) return null;
  if (d[0] && t[0]) return `v = d / t\nd = ${d[0].v} ${d[0].u}\nt = ${t[0].v} ${t[0].u}`;
  if (v[0] && t[0]) return `d = v t\nv = ${v[0].v} ${v[0].u}\nt = ${t[0].v} ${t[0].u}`;
  if (d[0] && v[0]) return `t = d / v\nd = ${d[0].v} ${d[0].u}\nv = ${v[0].v} ${v[0].u}`;
  return null;
}
