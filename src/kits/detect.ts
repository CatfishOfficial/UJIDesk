import { findElement } from '../science/elements';
import { formulaNamed, readEquation, readFormula } from './science/reaction';
import type { DetectedProblem } from '../math/detect';
import type { KitType } from './meta';
import { dimEq, parseUnit } from '../math/formula/units';
import { wordTable } from '../state/wordTable';

/**
 * Recognizing typed problems that belong to a subject in src/kits, by the
 * words and shapes only that subject uses. Anything unsure returns null, so
 * the older checks in math/detect.ts still get their turn.
 */

type Inputs = Record<string, string>;
const hit = (type: KitType, inputs: Inputs): DetectedProblem => ({ type, inputs });

/** "A z-score of 2 … is what value": the score is known and the value is wanted. */
export const GIVEN_Z = /\bz[- ]?score\s*(?:is|of|=)\s*(-?\d+(?:\.\d+)?)(?=.*\b(?:what|which|find)\b[^.?]*\b(?:value|score|number|x)\b)|\b(?:what|which|find)\b[^.?]*\b(?:value|raw score|number|x)\b[^.?]*\bz[- ]?score\s*(?:is|of|=)\s*(-?\d+(?:\.\d+)?)/;

/** Only the z-score itself is asked for, not a chance or a percent. */
export const wantsZ = (s: string) => /\bz[- ]?(?:score|value)\b/.test(s) && !GIVEN_Z.test(s) && !/probab|chance|percent|%|proportion|fraction|\barea\b|p\s*\(/.test(s);

/** "$1,200" → "1200"; the number that goes with a word, looking after it, then before it. */
const NUMBER = '\\$?(-?\\d[\\d,]*(?:\\.\\d+)?)';
const clean = (n?: string) => (n ?? '').replace(/,/g, '');
export const near = (s: string, after: RegExp | null, before: RegExp | null): string => {
  const a = after && new RegExp(`(?:${after.source})\\s*(?:is|of|=|:|to)?\\s*${NUMBER}`, 'i').exec(s);
  if (a) return clean(a[1]);
  const b = before && new RegExp(`${NUMBER}\\s*(?:${before.source})`, 'i').exec(s);
  return b ? clean(b[1]) : '';
};
const money = (s: string) => [...s.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)/g)].map((m) => clean(m[1]));
const percent = (s: string) => near(s, null, /%|percent/);
/** The variables in it: single letters that aren't part of a word. */
const letters = (s: string) => [...new Set((s.match(/(?<![a-z])[a-z](?![a-z])/gi) ?? []).map((c) => c.toLowerCase()))];

const strip = (t: string) => t.replace(/^\s*(please\s+)?(solve|simplify|expand|multiply|find|graph|evaluate|calculate|compute|work out|what is|what's)\s*(for\s+[a-z]\b)?\s*:?\s*/i, '').replace(/[?.]\s*$/, '').trim();

/** A chemical reaction somewhere in some text: "balance Fe + O2 -> Fe2O3" gives "Fe + O2 -> Fe2O3". */
function reactionIn(raw: string): string | null {
  const F = String.raw`(?:\d+\s*)?(?:(?:[A-Z][a-z]?\d*|[([][A-Za-z0-9]+[)\]]\d*)+(?:\^?\{?\d*[+-]\}?(?![A-Za-z]))?(?:\s*\((?:s|l|g|aq)\))?)`;
  const t = raw.replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).replace(/[−–]/g, '-');
  const side = `${F}(?:\\s*\\+\\s*${F})*`;
  const arrows = /balanc/i.test(raw) ? String.raw`(?:-+>|=+>|→|⟶|⇌|<-+>|=|yields?|produces?)` : String.raw`(?:-+>|=+>|→|⟶|⇌|<-+>)`;
  const m = new RegExp(`${side}\\s*${arrows}\\s*${side}`).exec(t);
  if (!m) return null;
  try { readEquation(m[0]); return m[0]; } catch { return null; }
}
/** The first chemical formula in some text that UJI can read (words like water count too). */
function formulasIn(raw: string): string[] {
  const out: string[] = [];
  for (const m of raw.replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).matchAll(/(?<![A-Za-z\d])(?:[A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d*)+(?:[·.*]\d*H2O)?(?![A-Za-z])/g)) {
    // A lone capital is usually a word or a letter in a formula ("A", "I"), unless it's carrying a number.
    if (/^(?:[A-Z]|In|As|At|He|No|Be|Co|Os|Am|Es|Po|Ho|Ho|Os)$/.test(m[0]) && !/\b(?:of|the)\s*$/.test(raw.slice(0, m.index))) continue;
    try { readFormula(m[0]); out.push(m[0]); } catch { /* not one */ }
  }
  if (out.length) return out;
  const low = raw.toLowerCase();
  for (let len = 3; len >= 1; len--) {
    const words = low.replace(/[^a-z() ]/g, ' ').split(/\s+/);
    for (let j = 0; j + len <= words.length; j++) { const w = words.slice(j, j + len).join(' '); if (!/^(?:in|gold|lead|tin)$/.test(w) && formulaNamed(w)) return [formulaNamed(w)!]; }
  }
  return out;
}

export function detectKit(t: string): DetectedProblem | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-');
  const body = strip(t);
  const vars = letters(body.replace(/\b(and|or)\b/gi, ' '));
  for (const rule of RULES) {
    const got = rule(s, body, vars, t);
    if (got) return got;
  }
  return null;
}

/** Every "number unit" in some text, in order: 3 µC, 20 cm, 2.5 × 10^-6 C. Units keep their capitals (mm isn't Mm). */
const AMOUNT = /(?<![A-Za-z\d.])(-?\d[\d,]*(?:\.\d+)?|-?\.\d+)(?:\s*(?:[x×*·]\s*10\s*\^?\s*\(?(-?\d+)\)?|e(-?\d+)))?\s*-?\s*([a-zA-Zµ°ΩκÅ%][a-zA-Zµ°ΩÅ%]*(?:[·* ]?(?:\^|\*\*)-?\d(?![\d.])|[·* ]?-?[²³](?![\d.])|-?\d(?![\d.]))?(?:\s*\/\s*\(?[a-zA-Zµ°Ω]+(?:\s?[·*]\s?[a-zA-Z°]+)?\)?(?:\^?-?[²³\d](?![\d.]))?)*)?/g;
const WORD_UNITS = wordTable<string>({ microcoulomb: 'µC', nanocoulomb: 'nC', coulomb: 'C', microfarad: 'µF', nanofarad: 'nF', picofarad: 'pF', farad: 'F', volt: 'V', ohm: 'Ω', kiloohm: 'kΩ', kilohm: 'kΩ', amp: 'A', ampere: 'A', milliamp: 'mA', watt: 'W', kilowatt: 'kW', tesla: 'T', hertz: 'Hz', kilohertz: 'kHz', newton: 'N', joule: 'J', kilojoule: 'kJ', meter: 'm', metre: 'm', centimeter: 'cm', centimetre: 'cm', millimeter: 'mm', millimetre: 'mm', kilometer: 'km', kilometre: 'km', nanometer: 'nm', nanometre: 'nm', gram: 'g', kilogram: 'kg', milligram: 'mg', second: 's', sec: 's', minute: 'min', mins: 'min', hour: 'h', hr: 'h', hrs: 'h', liter: 'L', litre: 'L', milliliter: 'mL', millilitre: 'mL', mole: 'mol', kelvin: 'K', celsius: '°C', fahrenheit: '°F', degree: '°', deg: '°', atmosphere: 'atm', pascal: 'Pa', kilopascal: 'kPa', molar: 'M', turn: 'turns', loop: 'turns', year: 'yr', day: 'day', electronvolt: 'eV', percent: '%' });
const unitName = (u: string) => {
  const v = u.replace(/[μ]/g, 'µ').replace(/^u(?=[CFAHTmsLV])/, 'µ').replace(/ohms?$/i, 'Ω').replace(/\s|\*\*|[()]/g, '').replace(/²/g, '^2').replace(/³/g, '^3').replace(/^([a-zA-Z]+)(\d)$/, '$1^$2').replace(/([a-zA-Z])(\d)$/, '$1^$2').replace(/\*/g, '·');
  return WORD_UNITS[v.toLowerCase()] ?? WORD_UNITS[v.toLowerCase().replace(/s$/, '')] ?? v;
};
export const canConvert = (a: string, b: string) => {
  try { return a !== b && dimEq(parseUnit(a).dim, parseUnit(b).dim); } catch { return false; }
};
export interface Amount { v: string; u: string; at: number; end: number }
export function amounts(t: string): Amount[] {
  return [...t.replace(/[−–]/g, '-').replace(/μ/g, 'µ').matchAll(AMOUNT)].map((m) => {
    const e = m[2] ?? m[3];
    return { v: `${clean(m[1])}${e ? `e${e}` : ''}`, u: unitName(m[4] ?? ''), at: m.index!, end: m.index! + m[0].length };
  });
}
/** Fills boxes from the amounts in a problem: each box takes the first amount left whose unit it knows. Missing ones stay empty. */
export function fill(t: string, boxes: Record<string, readonly string[]>): { got: Inputs; missing: string[] } {
  const left = amounts(t);
  const got: Inputs = {};
  const missing: string[] = [];
  for (const [key, units] of Object.entries(boxes)) {
    const j = left.findIndex((a) => units.includes(a.u));
    if (j < 0) { missing.push(key); continue; }
    got[key] = left[j].v;
    got[`${key}U`] = left[j].u;
    left.splice(j, 1);
  }
  return { got, missing };
}
/** The box to find is the one with no number (or the first choice, when they're all missing). */
const finding = (f: { missing: string[] }, order: string[]) => order.find((k) => f.missing.includes(k)) ?? order[0];

type Rule = (s: string, body: string, vars: string[], raw: string) => DetectedProblem | null;

const REL = /<=|>=|≤|≥|<|>/;
const WORDS = /[a-z]{4,}/i;
/** Could be the right-hand side of f(x) = …: has an x, and no words besides the function names. */
const ruleLike = (v: string) => /x/.test(v) && !/\[/.test(v) && !/[a-z]{2,}/i.test(v.replace(/sqrt|cbrt|abs|sin|cos|tan|log|ln/gi, ' '));

const RULES: Rule[] = [
  // Limits, before anything sees the > in "x -> 2".
  (s, _b, _v, raw) => {
    if (!/\blim(?:it)?\b|\blim_/.test(s) || /definition|central limit|limiting|sequence|converge/.test(s)) return null;
    const TO = String.raw`\(?\{?\s*x\s*(?:-+>|→|⟶|approaches|goes to|tends to|to)\s*([-−+]?\s*(?:∞|inf(?:inity)?\b|[\dπ.][\dπ./]*|pi(?:\/\d+)?|e\b))\s*(\^?[+-](?=[\s)}]))?\s*\}?\)?`;
    const t = raw.replace(/negative infinity|minus infinity/gi, '-∞').replace(/(?:positive )?infinity/gi, '∞').replace(/[?.]\s*$/, '').replace(/−/g, '-');
    const sideOf = (mark?: string) => (/from the left|left[- ]hand|from below/.test(s) || mark?.includes('-') ? 'left' : /from the right|right[- ]hand|from above/.test(s) || mark?.includes('+') ? 'right' : 'both');
    const cut = (v: string) => v.replace(/^\s*(?:the\s+)?(?:function\s+)?(?:of\s+|:)?\s*/i, '').replace(/^(?:f\s*\(x\)|y)\s*=\s*/i, '').replace(/[,\s]*(?:from the (?:left|right|both sides)|as)\s*$/i, '').trim();
    const lead = new RegExp(`\\blim(?:it)?\\s*_?\\s*(?:as\\s+)?${TO}\\s*(?:from the (?:left|right)\\s*)?(?:of\\s+)?(.+)$`, 'i').exec(t);
    const tail = new RegExp(`\\blim(?:it)?\\s+(?:of\\s+)?(.+?)[,\\s]+(?:as|when|where)\\s+${TO}`, 'i').exec(t);
    const got = lead ? { a: lead[1], mark: lead[2], f: cut(lead[3]) } : tail ? { a: tail[2], mark: tail[3], f: cut(tail[1]) } : null;
    if (!got || /[a-wyz]{4,}/i.test(got.f.replace(/sqrt|arc|sin|cos|tan|sec|csc|cot|exp|log|ln/gi, ''))) return null;
    return hit('limits', { mode: 'limit', f: got.f, a: got.a.replace(/\s/g, '').replace(/pi/i, 'π').replace(/^\+/, ''), c_side: sideOf(got.mark) });
  },

  // Absolute value: bars around something with a letter.
  (_, body, vars) => (/\|[^|]*[a-z][^|]*\|/i.test(body) && /[=<>≤≥]/.test(body) && vars.length === 1 && !WORDS.test(body) ? hit('absValue', { abs: body }) : null),

  // Inequalities in one letter. Two letters is a region: that goes on a graph.
  (_, body, vars) => {
    if (!REL.test(body) || vars.length !== 1 || body.includes('|') || WORDS.test(body)) return null;
    if (!/[<>≤≥]/.test(body) || /[{}]/.test(body) || !/^[-\d\s.+*/^()²a-z<>=≤≥−·,]+$/i.test(body)) return null;
    // "x > 3" alone is already the answer: nothing to work out, so let it be graphed.
    if (/^[a-z]\s*(<=|>=|[<>≤≥])\s*-?[\d./]+$/i.test(body)) return null;
    return /²|\^2/.test(body) ? hit('inequality', { mode: 'quad', quad: body }) : hit('inequality', { mode: 'linear', ineq: body });
  },

  // Complex numbers: brackets of a + bi, or a power of i.
  (s, body) => {
    const c = body.replace(/\s/g, '').replace(/[−–]/g, '-');
    const pow = /^i\^\(?(\d+)\)?$/.exec(c);
    if (pow) return hit('complex', { mode: 'power', z: 'i', n: pow[1] });
    const Z = '(-?[\\d.]*i?(?:[-+][\\d.]*i?)?)';
    const cube = new RegExp(`^\\(${Z}\\)\\^(\\d+)$`).exec(c);
    if (cube && cube[1].includes('i')) return hit('complex', { mode: 'power', z: cube[1], n: cube[2] });
    const two = new RegExp(`^\\(${Z}\\)([-+*/·×÷]?)\\(${Z}\\)$`).exec(c);
    if (two && (two[1] + two[3]).includes('i')) return hit('complex', { mode: 'arith', z: two[1], w: two[3], c_op: { '': '*', '*': '*', '·': '*', '×': '*', '/': '/', '÷': '/', '+': '+', '-': '-' }[two[2]]! });
    const polar = /polar form of\s+(.+)|(?:modulus|argument) of\s+(.+)/.exec(s);
    const z = polar?.[1] ?? polar?.[2];
    return z && /^[-+\d.\s]*i$|^[-+\d.\s]*i?[-+\d.\s]*i$/.test(z.trim()) ? hit('complex', { mode: 'polar', z: z.trim() }) : null;
  },

  // Exponents and radicals.
  (s, body) => {
    const c = body.replace(/\s/g, '').replace(/sqrt/gi, '√').replace(/cbrt/gi, '∛');
    if (/rationali[sz]e/.test(s)) {
      const m = /(\d+)\/(\d*)√\(?(\d+)\)?/.exec(c);
      if (m) return hit('exponents', { mode: 'clear', top: m[1], q: m[2], r: m[3] });
      const n = /(\d+)\/\((\d+)([-+])(\d*)√\(?(\d+)\)?\)/.exec(c);
      if (n) return hit('exponents', { mode: 'clear', top: n[1], p: n[2], q: `${n[3] === '-' ? '-' : ''}${n[4] || 1}`, r: n[5] });
      const back = /(\d+)\/\((\d*)√\(?(\d+)\)?([-+])(\d+)\)/.exec(c);
      if (back) return hit('exponents', { mode: 'clear', top: back[1], p: `${back[4] === '-' ? '-' : ''}${back[5]}`, q: back[2] || '1', r: back[3] });
    }
    const one = /^([√∛])\(?(\d+(?:[a-z](?:\^\d+)?)*)\)?$/i.exec(c);
    if (one && (/simplify|radical/.test(s) || /[a-z]/i.test(one[2]))) return hit('exponents', { mode: 'root', c_root: one[1] === '√' ? '2' : '3', rad: one[2] });
    if (/^[-+]?\d*√\(?\d+\)?([-+]\d*√\(?\d+\)?)+$/.test(c)) return hit('exponents', { mode: 'sum', sum: body });
    // Only powers, products and quotients of letters: no sums anywhere.
    if (/\^/.test(c) && /[a-z]/i.test(c) && !/\d[x×]10\^|sin|cos|tan|log|ln/i.test(c) && !/^d\/d|^dy/i.test(c) && /[*/·()]/.test(c) && /^[-\da-z^*/·()]+$/i.test(c) && !/[a-z0-9)]-/i.test(c.replace(/\^\(?-/g, '^')) && !WORDS.test(c)) return hit('exponents', { mode: 'rules', mono: body });
    return null;
  },

  // Growth, interest and half-life, from the words.
  (s) => {
    if (/half[- ]?li(fe|ves)/.test(s) && !/kinetic|rate constant|carbon[- ]?14|radiocarbon/.test(s)) {
      const h = clean(/half[- ]?life\s+of\s+[a-z][a-z0-9\s-]*?\s+is\s+(?:about\s+|roughly\s+)?(\d[\d,]*(?:\.\d+)?)/.exec(s)?.[1]) || near(s, /half[- ]?life/, null);
      // "How old is it if 25% is left": out of 100, 25 are left.
      const left = /(\d[\d.]*)\s*(?:%|percent)[^.?]*(?:left|remain|still)|(?:left|remain\w*)[^.?\d]*(\d[\d.]*)\s*(?:%|percent)/.exec(s);
      if (h && left && /how old|how long|when\b|age\b|how many|time/.test(s)) return hit('expModels', { mode: 'half', find: 't', h, N0: '100', N: left[1] ?? left[2] });
      // "Until 1/8 is left": out of 8, 1 is left.
      const part = /\b(\d+)\s*\/\s*(\d+)(?:\s+of\s+(?:it|the \w+))?\s+(?:is\s+)?(?:left|remains?|remaining)\b/.exec(s);
      if (h && part && /how long|how old|when\b|time/.test(s)) return hit('expModels', { mode: 'half', find: 't', h, N0: part[2], N: part[1] });
      const time = /(?:after|in|for)\s+(\d[\d,.]*)\s*(?:s|sec|min|h|hour|day|week|month|year|yr)/.exec(s);
      // Two amounts: how long it took, or the half-life itself.
      const sizes = [...s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(mg|kg|g|grams?|atoms)\b/g)].map((m) => [Number(clean(m[1])), m[2][0]] as const);
      const pair = sizes.length === 2 && sizes[0][1] === sizes[1][1] && sizes[0][0] !== sizes[1][0] ? { N0: String(Math.max(sizes[0][0], sizes[1][0])), N: String(Math.min(sizes[0][0], sizes[1][0])) } : left ? { N0: '100', N: left[1] ?? left[2] } : null;
      const took = clean(/(\d[\d,.]*)\s*(?:s|sec|min|h|hour|day|week|month|year|yr)[a-z]*\b/.exec(s)?.[1]);
      if (pair && h && /how long|how old|\btime\b|how many (?:sec|min|hour|day|week|month|year)|when\b/.test(s)) return hit('expModels', { mode: 'half', find: 't', h, ...pair });
      if (pair && !h && took) return hit('expModels', { mode: 'half', find: 'h', t: took, ...pair });
      const start = near(s, /start(?:s|ed|ing)?(?: (?:with|amount|at))?|initial(?:ly)?|sample|have/, /(?:g|mg|kg|grams?)\b/);
      if (h || time) return hit('expModels', { mode: 'half', find: 'N', h, t: clean(time?.[1]), N0: start });
    }
    if (/doubl(e|ing)( time)?/.test(s) && percent(s)) return hit('expModels', { mode: 'double', find: 'T', r: percent(s) });
    const years = near(s, null, /years?|yrs?/);
    if (/\bcompound(?:ed|ing)\b|compound interest|\binterest\b/.test(s) && percent(s) && !/\bsimple\b/.test(s)) {
      // "How long until $1,000 is $2,000": the time is what's missing.
      const goal = money(s)[1] && /how long|how many years|when will|what year/.test(s) ? { find: 't', A: money(s)[1], P: money(s)[0], r: percent(s) } : null;
      if (/continuous/.test(s)) return hit('expModels', goal ? { mode: 'continuous', ...goal } : { mode: 'continuous', find: 'A', P: money(s)[0] ?? '', r: percent(s), t: years });
      const every = /month/.test(s) ? '12' : /quarter/.test(s) ? '4' : /semi|twice/.test(s) ? '2' : /week/.test(s) ? '52' : /dail|day/.test(s) ? '365' : '1';
      if (goal) return hit('expModels', { mode: 'compound', ...goal, c_n: every });
      return hit('expModels', { mode: 'compound', find: 'A', P: money(s)[0] ?? '', r: percent(s), t: years, c_n: every });
    }
    if (/exponential (growth|decay)|(grow|increase|appreciat|depreciat|decreas|shrink|declin|lose)\w*\b.*(per|a|each|every)\s+(year|month|day|hour|week)/.test(s) && percent(s) && !/logistic|carrying/.test(s)) {
      const start = near(s, /start(?:s|ed|ing)?(?: (?:with|amount|at))?|initial(?:ly)?|worth|population of/, null) || money(s)[0] || '';
      const t = /(?:after|in|for)\s+(\d[\d,.]*)\s*(?:year|yr|month|day|hour|week)/.exec(s);
      return hit('expModels', { mode: 'growth', find: 'y', a: start, r: percent(s), t: clean(t?.[1]), c_dir: /decay|depreciat|decreas|shrink|declin|lose/.test(s) ? 'decay' : 'growth' });
    }
    return null;
  },

  // Logs: anything with log or ln in it, and x up in a power.
  (s, body, vars) => {
    const c = body.replace(/\s+/g, '');
    if (/(^|[^a-z])(log|ln)(?![a-z])/i.test(body)) {
      if (/=/.test(body) && /x/.test(c) && !/^y=|^f\(x\)=/i.test(c) && !WORDS.test(body)) return hit('logs', { mode: 'inlog', leq: body });
      if (/expand/.test(s)) return hit('logs', { mode: 'rules', c_dir: 'expand', ex: body });
      if (/condense|single log/.test(s)) return hit('logs', { mode: 'rules', c_dir: 'condense', ex: body.replace(/^condense\s+/i, '') });
      const one = /^(?:log_?\(?(\d+(?:\.\d+)?)\)?|log|ln)\(?(\d+(?:[./]\d+)?)\)?$/i.exec(/^log_\d+\(|^log\(|^ln\(|^ln\d|^log\d+$/i.test(c) ? c : '');
      if (one && /^log_|^what|evaluate/i.test(s)) return hit('logs', { mode: 'eval', b: /^ln/i.test(c) ? 'e' : one[1] ?? '10', v: one[2] });
      return null;
    }
    // 3·2^x = 48. "y = 2^x" is a graph.
    if (/=/.test(body) && /(\d|e|\))\^\(?[-\d.*/]*[a-z]/i.test(c) && vars.filter((v) => v !== 'e').length === 1 && !/^y=|=y$/i.test(c) && !WORDS.test(body)) return hit('logs', { mode: 'power', eq: body });
    return null;
  },

  // Functions: f(3), f(g(x)), inverse, domain.
  (s, body) => {
    // A function in pieces has its own tool.
    if ((s.match(/\b(?:if|when|for)\s+(?:-?[\d./]+\s*[<>≤≥]=?\s*)?x\s*[<>≤≥]/g) ?? []).length > 1) return null;
    const rule = /(?:f\s*\(\s*x\s*\)|y)\s*=\s*([^,;]+)/i.exec(body);
    const of = (re: RegExp) => re.exec(s)?.[1]?.replace(/^(the\s+)?(function\s+)?/, '').replace(/^(f\s*\(\s*x\s*\)|y)\s*=\s*/, '').trim();
    const inv = of(/inverse\s+(?:function\s+)?of\s+(.+)$/);
    if (inv && ruleLike(inv)) return hit('functions', { mode: 'inverse', f: inv });
    const dom = of(/domain(?:\s+and\s+range)?\s+of\s+(.+)$/);
    if (dom && ruleLike(dom)) return hit('functions', { mode: 'domain', f: dom });
    const g = /g\s*\(\s*x\s*\)\s*=\s*([^,;]+)/i.exec(body);
    const inner = /[fg]\s*\(\s*[fg]\s*\(\s*(-?[\d./]+)\s*\)/i.exec(body)?.[1];
    if (rule && g && /[fg]\s*\(\s*[fg]\s*\(/i.test(body)) return hit('functions', { mode: 'compose', c_order: /g\s*\(\s*f/i.test(body) ? 'gf' : 'fg', f: rule[1].replace(/\band\b.*$/i, '').trim(), g: g[1].replace(/\b(and|find)\b.*$/i, '').trim(), ...(inner ? { a: inner } : {}) });
    const at = /f\s*\(\s*([-\d./]+)\s*\)/i.exec(body);
    if (rule && at) return hit('functions', { mode: 'eval', f: rule[1].replace(/\s*\b(and|find|at)\b.*$/i, '').trim(), a: at[1] });
    const pts = body.match(/\([^()]+,[^()]+\)/g);
    if (pts && pts.length > 1 && /function/.test(s)) return hit('functions', { mode: 'test', pts: pts.join(', ') });
    return null;
  },

  // Matrices typed as [1 2; 3 4], and the unit circle.
  (s) => {
    const ms = [...s.replace(/\[\s*(\[[-\d./\s,]+\](?:\s*,?\s*\[[-\d./\s,]+\])+)\s*\]/g, (_, m: string) => `[${m.replace(/\]\s*,?\s*\[/g, '; ').replace(/[[\]]/g, '')}]`).matchAll(/\[\s*([-\d./\s,;]+)\]/g)].map((m) => m[1].split(';').map((r) => r.trim().split(/[\s,]+/)));
    const size = (m: string[][]) => `${m.length}x${m[0].length}`;
    const str = (m: string[][]) => m.map((r) => r.join(' ')).join('; ');
    if (ms.length && ms[0].length > 1 && ms.every((m) => m.every((r) => r.length === m[0].length))) {
      const [a, b] = ms;
      if (/inverse/.test(s) && size(a).match(/^(2x2|3x3)$/)) return hit('matrices', { mode: 'inv', c_n: size(a), A: str(a) });
      if (/det/.test(s) && size(a).match(/^(2x2|3x3)$/)) return hit('matrices', { mode: 'det', c_n: size(a), A: str(a) });
      if (b) return hit('matrices', { mode: 'ops', c_op: /\]\s*\+/.test(s) ? '+' : /\]\s*-/.test(s) ? '-' : '*', c_a: size(a), c_b: size(b), A: str(a), B: str(b) });
    }
    const many = /how many (degrees|radians) (?:are |is )?(?:in|equal to)?\s*(-?[\dπpi./*\s]+?)\s*(degrees?|°|radians?|rad)$/.exec(s.trim());
    if (many && many[1][0] !== many[3][0]) return hit('unitCircle', { mode: 'conv', c_way: many[1].startsWith('rad') ? 'rad' : 'deg', from: many[2].trim() });
    const conv = /^(?:convert\s+)?(-?[\dπpi./*\s]+?)\s*(°|deg(?:rees?)?|rad(?:ians?)?)?\s*(?:in|to|into)\s+(deg(?:rees?)?|rad(?:ians?)?)$/.exec(s.trim());
    if (conv) return hit('unitCircle', { mode: 'conv', c_way: conv[3].startsWith('rad') ? 'rad' : 'deg', from: conv[1].trim() });
    const eq = /^(?:solve\s+)?(sin|cos|tan)\s*\(?\s*(?:x|θ|theta)\s*\)?\s*=\s*(-?[\d./√()sqrt]+)$/.exec(s.trim());
    if (eq) return hit('unitCircle', { mode: 'solve', c_fn: eq[1], k: eq[2] });
    const ang = /(?:unit circle|reference angle|exact values?)(?:\s+(?:at|of|for))?\s+(?:(?:sin|cos|tan)\s*\(?)?(-?[\dπpi./]+)/.exec(s);
    return ang ? hit('unitCircle', { mode: 'at', ang: ang[1] }) : null;
  },

  // Two curves, a formula to rearrange, and fractions with x underneath.
  (s, body) => {
    const sys = body.split(/\s*(?:,|;|\n|\band\b)\s*/i).filter((e) => e.includes('='));
    const xy = (e: string) => /^[-+\d\s.*/^()²³xy=·−]+$/i.test(e) && /[xy]/i.test(e);
    if (sys.length === 2 && sys.every(xy) && sys.every((e) => e.split('=').length === 2) && sys.some((e) => /[xy]\s*(\^\s*2|²)|xy|yx/i.test(e)) && /x/i.test(body) && /y/i.test(body)) return hit('nonlinear', { p: sys[0].trim(), q: sys[1].trim() });
    const want = /^(?:please\s+)?(?:solve|rearrange|make)\s+(.+?=.+?)\s+(?:for|to get|to find)\s+([a-zθ](?:_?\d)?)$/i.exec(body) ?? /^(?:make|get)\s+([a-zθ](?:_?\d)?)\s+(?:the subject of|on its own in|by itself in|alone in)\s+(.+?=.+)$/i.exec(body) ?? /^(.+?=.+?)[,;]?\s+(?:solve\s+)?for\s+([a-zθ](?:_?\d)?)$/i.exec(body) ?? /^solve\s+for\s+([a-zθ](?:_?\d)?)\s*[:,]?\s*(?:in\s+)?(.+?=.+)$/i.exec(s.trim() === body.toLowerCase() ? body : '');
    if (want) {
      const [eq, v] = want[1].includes('=') ? [want[1], want[2]] : [want[2], want[1]];
      if (!/[a-z]{4,}/i.test(eq.replace(/theta|sqrt/gi, '')) && letters(eq).length > 1 && letters(eq).includes(v[0].toLowerCase())) return hit('literal', { eq: eq.trim(), for: v });
    }
    return null;
  },
  (s, body, vars) => {
    const under = /\/\s*(\([^()]*[a-z][^()]*\)|\d*[a-z](?![a-z]))/i;
    const f = body.replace(/^(all\s+)?(the\s+)?(vertical\s+|horizontal\s+|slant\s+)?(asymptotes?|holes?)\s*(and\s+\w+\s*)?(of|for|in)\s+/i, '').replace(/^(f\s*\(x\)|y)\s*=\s*/i, '');
    if (/asymptote|\bholes?\b/.test(s) && under.test(f) && !WORDS.test(f)) return hit('rational', { mode: 'graph', f });
    if (!under.test(body) || vars.length !== 1 || WORDS.test(body) || REL.test(body)) return null;
    if (!/^[-+\d\s.*/^()²³a-z=·÷−]+$/i.test(body)) return null;
    if (/=/.test(body)) return /^\s*(y|f\s*\(x\))\s*=/i.test(body) ? null : hit('rational', { mode: 'solve', eq: body });
    const many = /\)\s*[-+]|[a-z]\s*[-+]\s*\d*\s*[\d(]*\//i.test(body.replace(/\([^()]*\)/g, '()'));
    return /simplif|reduce|combine|\badd\b|subtract/.test(s) || many ? hit('rational', { mode: 'simp', e: body }) : null;
  },
  // Polynomials: multiplying out, dividing, and roots of a cubic or more.
  (s, body, vars) => {
    if (vars.length !== 1) return null;
    const divided = /^\(([^()]+)\)\s*[/÷]\s*\(([^()]+)\)$/.exec(body) ?? /^divide\s+\(?([^()]+?)\)?\s+by\s+\(?([^()]+?)\)?$/i.exec(body);
    if (divided && /\^|²|³/.test(divided[1])) return hit('polynomials', { mode: 'divide', p: divided[1].trim(), d: divided[2].trim() });
    const product = /^\(([^()]+)\)\s*[*·×]?\s*\(([^()]+)\)$/.exec(body);
    if (product && /expand|multiply|foil/.test(s)) return hit('polynomials', { mode: 'multiply', p: product[1].trim(), q: product[2].trim() });
    const square = /^\(([^()]+)\)\s*(?:\^2|²)$/.exec(body);
    if (square && /[a-z]/i.test(square[1]) && /[-+]/.test(square[1].slice(1)) && !/factor|solve|=/.test(s)) return hit('polynomials', { mode: 'multiply', p: square[1].trim(), q: square[1].trim() });
    const f = body.replace(/^(all\s+)?(the\s+)?(real\s+)?(roots|zeros|zeroes)\s+of\s+/i, '').replace(/^(f|p|g)\(x\)\s*=\s*/i, '');
    if (/(\^[3-9]|³|⁴|⁵)/.test(f) && (/roots?\b|zeroe?s\b/.test(s) || /=\s*0$/.test(f)) && !WORDS.test(f)) return hit('polynomials', { mode: 'roots', f });
    return null;
  },

  // Trig ratios: "sin A = 3/5 in quadrant II, find the other ratios".
  (s) => {
    const m = /\b(sin|cos|tan|csc|sec|cot)\s*\(?\s*(?:a|x|θ|theta|the angle)?\s*\)?\s*(?:=|is)\s*(-?\s*[\d.√/]+)/.exec(s);
    const q = /quadrant\s*(iv|iii|ii|i|[1-4])\b/.exec(s);
    if (!m || !/\d/.test(m[2]) || /\b(?:sin|cos|tan)\s*\(?\s*(?:2|½|half)/.test(s) || !(q || /(?:other|remaining|all)\s+(?:five|six|trig|ratios)/.test(s))) return null;
    const c_quad = q ? ({ i: '1', ii: '2', iii: '3', iv: '4' } as Record<string, string>)[q[1]] ?? q[1] : '1';
    return hit('trigRatios', { mode: 'ratio', c_fn: m[1], c_quad, v: m[2].replace(/\s/g, '') });
  },
  // Angles of elevation and depression, and bearings.
  (s) => {
    if (/angles? of (?:elevation|depression)/.test(s)) {
      const c_look = /depression/.test(s) ? 'down' : 'up';
      const angles = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:°|deg)/g)].map((m) => m[1]);
      const plainAngle = !angles.length && /(?:elevation|depression)\s*(?:of|is|=|:)?\s*(\d+(?:\.\d+)?)(?!\s*(?:ft|feet|m\b|met|yd|km|mi))/.exec(s)?.[1];
      if (plainAngle) angles.push(plainAngle);
      const unit = '(?:feet|foot|ft|meters?|metres?|m|yards?|yd|miles?|mi|km|cm|inches|in)\\b';
      const lengths = [...s.matchAll(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)[\\s-]*${unit}`, 'g'))].map((m) => clean(m[1]));
      if (angles.length === 2 && lengths.length) { const [p, q] = [...angles].sort((a, b) => Number(a) - Number(b)); return hit('sightings', { mode: 'two', c_side: /opposite sides|either side|both sides/.test(s) ? 'both' : 'same', A: p, B: q, d: lengths[0] }); }
      const tall = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)[\\s-]*${unit}[\\s-]*(?:tall|high|cliff|tower|building|lighthouse|tree|above)|(?:height|tall|top of an?)\\D{0,20}?(\\d[\\d,]*(?:\\.\\d+)?)`).exec(s);
      const h = clean(tall?.[1] ?? tall?.[2]);
      const l = clean(new RegExp(`(?:string|cable|wire|ladder|line of sight|kite)\\D{0,20}?(\\d[\\d,]*(?:\\.\\d+)?)|(\\d[\\d,]*(?:\\.\\d+)?)[\\s-]*${unit}[\\s-]*(?:string|cable|wire|ladder)`).exec(s)?.slice(1).find(Boolean));
      const d = lengths.find((v) => v !== h && v !== l) ?? '';
      if ((angles[0] ? 1 : 0) + (h ? 1 : 0) + (l ? 1 : 0) + (d ? 1 : 0) >= 2) return hit('sightings', { mode: 'look', c_look, A: angles[0] ?? '', ...(angles[0] ? (h ? { h } : l ? { l } : { d }) : { h, l, d }) });
    }
    const legs = [...s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(?:km|miles?|mi|m|nautical miles?|nm)\b[^.;]*?((?:n|s)\s*\d+(?:\.\d+)?\s*°?\s*(?:e|w)\b|(?:bearing|heading)(?:\s+of)?\s*\d{1,3}(?:\.\d+)?|due (?:north|south|east|west))/g)];
    if (legs.length === 2 && /bearing|heading|sail|ship|boat|plane|flies|fly|hik|walk|travel/.test(s)) return hit('sightings', { mode: 'trip', d1: clean(legs[0][1]), b1: legs[0][2].replace(/[^\d]*(?=\d+(?:\.\d+)?$)/, (t) => (/^[ns]\s*$/.test(t) ? t : '')).toUpperCase(), d2: clean(legs[1][1]), b2: legs[1][2].replace(/[^\d]*(?=\d+(?:\.\d+)?$)/, (t) => (/^[ns]\s*$/.test(t) ? t : '')).toUpperCase() });
    return null;
  },

  // Triangles: "a = 8, b = 11, C = 37", 30-60-90.
  (s, body) => {
    const parts = [...body.matchAll(/(?<![a-z])(angle\s+)?([abcABC])\s*=\s*(\d+(?:\.\d+)?)\s*(°|deg)?/g)].map((m) => ({ k: m[1] || m[4] ? m[2].toUpperCase() : m[2], v: m[3] }));
    if (parts.length === 3 && new Set(parts.map((p) => p.k)).size === 3 && (parts.some((p) => /[ABC]/.test(p.k)) || /law of|triangle/.test(s)) && parts.some((p) => /[abc]/.test(p.k)) && !/x|y/.test(s.replace(/[a-z]{3,}/g, ''))) {
      const boxes = Object.fromEntries(parts.map((p) => [/[ABC]/.test(p.k) ? `${p.k.toLowerCase()}A` : p.k, p.v]));
      if (/\barea\b|heron/.test(s)) return hit('triArea', { mode: 'area', ...boxes });
      if (/law of sines|sine rule/.test(s)) return hit('lawSines', { mode: parts.filter((p) => /[ABC]/.test(p.k)).length === 2 ? 'side' : 'angle', ...boxes });
      if (/law of cosines|cosine rule/.test(s)) return hit('lawCosines', { mode: parts.some((p) => /[ABC]/.test(p.k)) ? 'side' : 'angle', ...boxes });
      return hit('anyTriangle', boxes);
    }
    const special = /(45-45-90|30-60-90)/.exec(s.replace(/\s*[-–°]\s*/g, '-'));
    if (special) {
      const v = /(?:leg|hypotenuse|side)\s*(?:is|of|=|length)?\s*(\d[\d.]*(?:√\d+)?)|(\d[\d.]*(?:√\d+)?)\s*(?:short|long)?\s*(?:leg|hypotenuse)/.exec(s.replace(/30-60-90|45-45-90|30\s*-\s*60\s*-\s*90|45\s*-\s*45\s*-\s*90/g, ''));
      const hyp = /hypotenuse\s*(?:is|of|=)?\s*\d|\d[\d.√]*\s*hypotenuse/.test(s);
      return special[1].startsWith('45') ? hit('specialRight', { mode: '45', c_45: hyp ? 'hyp' : 'leg', v: v?.[1] ?? v?.[2] ?? '' }) : hit('specialRight', { mode: '30', c_30: hyp ? 'hyp' : /long/.test(s) ? 'long' : 'short', v: v?.[1] ?? v?.[2] ?? '' });
    }
    return null;
  },

  // Points: distance, midpoint, and circles.
  (s, body) => {
    const pts: string[] = body.match(/\(\s*[-−\d./]+\s*,\s*[-−\d./]+\s*\)/g) ?? [];
    if (/circle/.test(s) && pts.length) {
      const r = near(s, /radius/, null);
      if (/diameter|endpoints/.test(s) && pts.length === 2) return hit('circles', { mode: 'eq', c_from: 'dia', p: pts[0], q: pts[1] });
      if (r) return hit('circles', { mode: 'eq', c_from: 'cr', c: pts[0], r });
      if (pts.length === 2 && /cent(er|re)|through/.test(s)) return hit('circles', { mode: 'eq', c_from: 'pt', c: pts[0], q: pts[1] });
    }
    if (pts.length === 2 && /distance|midpoint|how far|halfway/.test(s) && !/charge|coulomb/.test(s)) {
      if (/midpoint\s*(?:is|at|=)?\s*\(/.test(s) && /endpoint|other end|one end/.test(s)) {
        const m = /midpoint\s*(?:is|at|=)?\s*(\([^)]*\))/.exec(s)![1];
        return hit('distance', { mode: 'end', m, p: pts.find((p) => p.replace(/\s/g, '') !== m.replace(/\s/g, '')) ?? '' });
      }
      return hit('distance', { mode: 'both', p: pts[0], q: pts[1] });
    }
    // x² + y² with an x or y term: its centre and radius are hiding.
    const c = body.replace(/\s|\*/g, '').replace(/²/g, '^2').replace(/^.*?(?=-?\d*x\^2)/, '');
    if (/^(\d*)x\^2([-+]\d*\.?\d*x)?\+(\d*)y\^2/.test(c) && /=/.test(c) && !/[a-wz]|[xy][xy]/i.test(c) && (/cent(er|re)|radius/.test(s) || /\dx(?!\^)|\dy(?!\^)/.test(c))) {
      const m = /^(\d*)x\^2([-+]\d*\.?\d*x)?\+(\d*)y\^2/.exec(c)!;
      if (m[1] === m[3]) return hit('circles', { mode: 'eq', c_from: 'eq', eq: c });
    }
    const around = /\b(?:cent(?:er|re)|radius)\b/.test(s) && /(\(\s*x\s*[-+]\s*[\d./]+\s*\)|x)\s*(?:\^\s*2|²)\s*\+\s*(\(\s*y\s*[-+]\s*[\d./]+\s*\)|y)\s*(?:\^\s*2|²)\s*=\s*[\d./]+/.exec(s);
    if (around) return hit('circles', { mode: 'eq', c_from: 'eq', eq: around[0] });
    return null;
  },

  // A conic: x² and y² with something that isn't a circle.
  (s, body) => {
    const c = body.replace(/\s|\*/g, '').replace(/²/g, '^2');
    if (!/=/.test(c) || /xy|yx/.test(c) || /[a-wz]/i.test(c.replace(/^.*?(?=[-\d(xy])/i, ''))) return null;
    // Ready-made ones like x²/9 + y²/4 = 1 are for the graph, unless a part of it is asked for.
    const asks = /ellipse|hyperbola|conic|foci|focus|vertices|standard form|eccentric|complete the square/.test(s) || /(?:^|[-+\d])[xy](?![\^\-+\d]*\)|\^)/.test(c);
    if (asks && /x\^2|x[-+][\d.]+\)\^2/.test(c) && /y\^2|y[-+][\d.]+\)\^2/.test(c)) return hit('conics', { mode: 'eq', eq: body.replace(/^[^-\d(xy]*/i, '') });
    return /focus|foci|directrix/.test(s) && /\^2/.test(c) ? hit('conics', { mode: 'eq', eq: body.replace(/^.*?\bof\s+/i, '') }) : null;
  },

  // Slices of circles, solids and polygons, in words.
  (s) => {
    if (/arc length|length of (?:an|the) arc|\barc\b[^.?]*\blong\b|sector/.test(s) && !/economy|private|public/.test(s)) {
      const r = near(s, /radius/, null) || (near(s, /diameter/, null) && String(Number(near(s, /diameter/, null)) / 2)) || (/\br\s*=\s*(\d+(?:\.\d+)?)/.exec(s)?.[1] ?? '');
      const pi = /(\d*(?:\.\d+)?)\s*\*?\s*(?:π|\bpi\b|(?<=\d)pi\b)\s*(?:\/\s*(\d+))?/.exec(s);
      const rad = /(\d*\.?\d+)\s*rad(?:ian)?s?\b/.exec(s);
      const t = pi ? `${pi[1]}π${pi[2] ? `/${pi[2]}` : ''}` : rad ? `${rad[1]} rad` : near(s, /(?:central )?angle|theta|θ/, /°|deg/);
      if (r && t) return hit('circles', { mode: 'arc', c_find: 'arc', r, t });
    }
    const shape = /\b(cylinder|cone|sphere|ball|pyramid|triangular prism|rectangular prism|box|cube)\b/.exec(s)?.[1];
    if (shape && /volume|surface area/.test(s) && !/^(?:(?:find|what(?:'s| is))\s+)?(?:the\s+)?(?:height|radius)\s+(?:of|for)\s+(?:a\s+|the\s+)?(?:cylinder|cone)\b/.test(s) && !/\b(?:least|smallest|biggest|largest|maxim\w*|minimi\w*|corners?|how fast|rate|expand\w*|melt\w*)\b/.test(s)) {
      const r = near(s, /radius/, null) || (near(s, /diameter/, null) && String(Number(near(s, /diameter/, null)) / 2)) || (/\br\s*=?\s*(\d+(?:\.\d+)?)/.exec(s)?.[1] ?? '');
      const h = near(s, /height|tall|high/, /(?:cm|m|in|ft)?\s*(?:tall|high)/) || (/\bh\s*=?\s*(\d+(?:\.\d+)?)/.exec(s)?.[1] ?? '');
      if (shape === 'cylinder' || shape === 'cone') return hit('solids', { mode: 'vol', c_shape: shape === 'cone' ? 'cone' : 'cyl', r, h });
      if (shape === 'sphere' || shape === 'ball') return hit('solids', { mode: 'vol', c_shape: 'sph', r });
      if (shape === 'cube') { const e = near(s, /side|edge/, null) || (/\d[\d.]*/.exec(s)?.[0] ?? ''); return hit('solids', { mode: 'vol', c_shape: 'box', l: e, w: e, h: e }); }
      const by = /(\d[\d.]*)\s*(?:cm|mm|m|in|ft|inches|feet)?\s*(?:by|x|×)\s*(\d[\d.]*)\s*(?:cm|mm|m|in|ft|inches|feet)?(?:\s*(?:by|x|×)\s*(\d[\d.]*))?/.exec(s) ?? /(?:box|prism)\s+(?:that is |with sides? |of )?(\d[\d.]*)[\s,]+(\d[\d.]*)[\s,]+(?:and\s+)?(\d[\d.]*)\s*(?:cm|mm|m|in|ft)?\s*$/.exec(s);
      const l = by?.[1] ?? near(s, /length|long/, null);
      const w = by?.[2] ?? near(s, /width|wide/, null);
      return hit('solids', { mode: 'vol', c_shape: shape === 'pyramid' ? 'pyr' : shape === 'triangular prism' ? 'tri' : 'box', l, w, h: (by?.[3] as string | undefined) ?? h });
    }
    if (/angle|how many degrees/.test(s)) {
      const name = Object.entries({ triangle: 3, quadrilateral: 4, pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, nonagon: 9, decagon: 10, dodecagon: 12 }).find(([k]) => new RegExp(`\\b${k}`).test(s));
      const N = name && name[1] > 4 ? String(name[1]) : /(\d+)\s*-?\s*(?:gon|sided|sides)/.exec(s)?.[1];
      if (N && /interior|exterior|inside|outside|sum|each|how many degrees/.test(s)) return hit('angles', { mode: 'poly', c_know: 'n', n: N });
      const each = /(?:each|every|one|an?) (interior|exterior|inside|outside) angle\D*(\d+(?:\.\d+)?)|(interior|exterior|inside|outside) angles? (?:that |which )?(?:of|is|are|measures?|each measures?)\D{0,14}(\d+(?:\.\d+)?)/.exec(s);
      if (each && /polygon/.test(s) && /how many sides|number of sides/.test(s) && !/\bsum\b/.test(s)) return hit('angles', { mode: 'poly', c_know: /^in/.test(each[1] ?? each[3]) ? 'in' : 'ex', [/^in/.test(each[1] ?? each[3]) ? 'a' : 'e']: each[2] ?? each[4] });
      const adds = /(?:sum|add up|total)\D*(\d{3,})/.exec(s);
      if (adds && /polygon/.test(s) && /how many sides|number of sides/.test(s)) return hit('angles', { mode: 'poly', c_know: 'sum', s: adds[1] });
      const pair = !/ratio/.test(s) && /(supplement|complement)/.exec(s);
      const v = /(\d[\d.]*)\s*(?:°|deg)?/.exec(s)?.[1];
      if (pair && v) return hit('angles', { mode: 'pair', c_pair: pair[1] === 'supplement' ? 'line' : 'right', p: v });
    }
    return null;
  },

  // Percents, in the usual phrasings.
  (s) => {
    const t = s.replace(/percent/g, '%').replace(/\s+%/g, '%').replace(/(\d),(?=\d{3})/g, '$1');
    const N = '\\$?(-?\\d+(?:\\.\\d+)?)';
    const m = (re: string) => new RegExp(re).exec(t);
    const asked = /^(?:(?:what(?:'s| is)|write|convert|change)\s+)?(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s+(?:as|to|into|in)\s+(?:a\s*)?%(?:age)?\s*\??$/.exec(t);
    if (asked) return hit('percent', { mode: 'of', part: asked[1], whole: asked[2] });
    let g = m(`${N}%\\s+of\\s+${N}\\s*\\??$`);
    if (g && !/ is /.test(t.replace(/^\s*what is /, ''))) return hit('percent', { mode: 'of', pct: g[1], whole: g[2] });
    g = m(`${N}\\s+is\\s+what\\s*%\\s+of\\s+${N}`) ?? m(`what\\s*%\\s+of\\s+${N}\\s+is\\s+${N}`);
    if (g) return hit('percent', /is what/.test(t.replace(/\s+/g, ' ')) ? { mode: 'of', part: g[1], whole: g[2] } : { mode: 'of', part: g[2], whole: g[1] });
    g = m(`${N}\\s+is\\s+${N}%\\s+of\\s+what`);
    if (g) return hit('percent', { mode: 'of', part: g[1], pct: g[2] });
    g = m(`(?:%\\s*)?(?:change|increase|decrease).*?from\\s+${N}\\s+to\\s+${N}`);
    if (g && /%/.test(t)) return hit('percent', { mode: 'chg', old: g[1], new: g[2] });
    if (/%\s*off|discount|sale/.test(t) && money(t)[0]) {
      const off = /(\d+(?:\.\d+)?)%\s*(?:off|discount)|discount (?:of|is) (\d+(?:\.\d+)?)%/.exec(t);
      const tax = /(\d+(?:\.\d+)?)%\s*(?:sales\s*)?tax|tax (?:of|is) (\d+(?:\.\d+)?)%/.exec(t);
      if (off) return hit('percent', { mode: 'price', price: money(t)[0], off: off[1] ?? off[2], tax: tax?.[1] ?? tax?.[2] ?? '' });
    }
    return null;
  },

  // Relativity, Beer's law, enzymes, environmental math, sampling and series.
  (s, _b, _v, raw) => {
    const nums = (t: string) => [...t.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map((m) => clean(m[0]));
    const beta = /(\d*\.\d+)\s*c\b/.exec(raw)?.[1];
    if (beta && /ship|rocket|clock|time|year|length|long|relativ|lorentz|gamma|electron|proton|twin/.test(s)) {
      const t = /(\d*\.?\d+)\s*(years?|days?|hours?)\b/.exec(s), L = /(\d*\.?\d+)\s*(?:-\s*)?(m|meters?|metres?|km|ly|light[- ]years?)\b/.exec(s);
      if (/electron|proton/.test(s) && /energy/.test(s)) return hit('relativity', { mode: 'energy', v: beta, vU: 'c', c_m: s.includes('proton') ? 'proton' : 'electron' });
      if (t) return hit('relativity', { mode: 'time', v: beta, vU: 'c', t: t[1], tU: `${t[2].replace(/s$/, '')}s`, c_time: /(?:on|for|aboard) (?:the )?(?:earth|home)[^.?]*\d|(?:earth|home)(?: time| years?)?[^.?]*\d+[^.?]*(?:pass|go by)/.test(s) && !/on (?:the |board )?(?:ship|rocket)[^.?]*\d/.test(s) ? 'home' : 'ship' });
      if (L) return hit('relativity', { mode: 'len', v: beta, vU: 'c', L: L[1], LU: /^l/.test(L[2]) ? 'ly' : L[2] === 'km' ? 'km' : 'm' });
    }
    if (/absorbance|transmittance|beer[’']?s? law|absorptivity/.test(s)) {
      const A = near(s, /absorbance/, null); const T = near(s, null, /%\s*(?:t\b|trans|of the light)/) || (/transmittance/.test(s) ? near(s, /transmittance/, null) || percent(s) : ''); const e = near(s, /ε|epsilon|absorptivity/, null); const c = /(\d*\.?\d+)\s*(mM|µM|μM|uM|M)\b(?!\s*[-⁻^])/.exec(raw);
      if (e && (A || c)) return hit('beer', { mode: 'law', A, e, ...(c ? { c: c[1], cU: c[2].replace(/^[μu]/, 'µ') } : {}) }); if (T && !A) return hit('beer', { mode: 'trans', T }); if (A && !e && /%|percent|transmittance/.test(s)) return hit('beer', { mode: 'trans', A });
    }
    if (/v_?max|\bkm\b.*substrate|michaelis/.test(s)) { const [V, K, S, v] = [near(s, /v_?max/, null), near(s, /\bkm/, null), near(s, /\[s\]|substrate(?: concentration)?/, null), near(s, /(?:rate|speed|velocity)|\bv(?=\s*=)/, null)]; if ([V, K, S, v].filter(Boolean).length === 3) return hit('enzymes', { mode: 'mm', V, K, S, v }); }
    if (/q_?10|q₁₀/.test(s)) { const d = [...raw.matchAll(/(-?\d+(?:\.\d+)?)\s*°\s*C/g)].map((m) => m[1]); const rest = nums(s.replace(/q_?10|q₁₀/g, ' ').replace(/-?\d+(?:\.\d+)?\s*°\s*c/g, ' ')); if (d.length === 2 && rest.length === 2) return hit('enzymes', { mode: 'q10', c_q: 'q', r1: rest[0], t1: d[0], r2: rest[1], t2: d[1] }); }
    if (/watt|kwh|\b\d+\s*w\b/.test(s) && /hours?/.test(s) && /co2|co₂|carbon|emission|footprint/.test(s)) {
      const P = /(\d[\d,]*(?:\.\d+)?)\s*(kW|kilowatts?|W|watts?)\b/i.exec(raw); const h = near(s, null, /hours?/); const d = near(s, null, /days/) || (/month/.test(s) ? '30' : /year/.test(s) ? '365' : ''); const price = /\$\s*(\d*\.?\d+)/.exec(raw)?.[1] ?? '';
      if (P && h && /hours?\s*(?:a|per|each|every)\s*day|daily|days/.test(s)) return hit('footprint', { mode: 'energy', P: clean(P[1]), PU: /^k/i.test(P[2]) ? 'kW' : 'W', h, d, c: price });
    }
    if (/\bmpg\b|miles (?:per|to the) gallon/.test(s)) { const m = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:mpg|miles (?:per|to the) gallon)/g)].map((x) => x[1]); const d = near(s, null, /miles?(?! (?:per|to the) gallon)|mi\b/); if (m[0] && d && /co2|co₂|carbon|gas|gallons|cost|emi/.test(s)) return hit('footprint', { mode: 'car', d, m: m[0], m2: m[1] ?? '' }); }
    if (/birth rate|births? (?:per|for every)/.test(s) && /death/.test(s)) { const [b, x] = [near(s, /birth rate|births/, /births/), near(s, /death rate|deaths/, /deaths/)]; if (b && x && Number(b) >= 1) return hit('footprint', { mode: 'people', b, x }); }
    if (/converge|diverge|infinite series|maclaurin|taylor/.test(s)) {
      if (/maclaurin|taylor/.test(s)) { const m = /(?:of|for)\s+(?:f\(x\)\s*=\s*)?(.+?)(?:\s+(?:at|about|around|centered|near)\b.*?(-?\d+(?:\.\d+)?|pi|π)?)?[.?]?$/i.exec(raw.replace(/\s+(?:to|of|with|up to)\s+(?:the\s+)?(?:degree|order)\s+\d+/i, '')); if (m && /x/.test(m[1])) return hit('series', { mode: 'taylor', f: m[1].trim(), a: m[2] ?? '0', N: near(s, /degree|order/, /(?:st|nd|rd|th)[- ](?:degree|order)/) }); }
      const m = /(?:sum|series|Σ|∑)\s*(?:of|for)?\s*(?:a_?n\s*=\s*)?([^,?]+?)(?:\s*,?\s*(?:from\s+)?n\s*=\s*(\d+).*)?(?:\s+(?:converges?|diverges?|absolutely).*)?[.?]?$/i.exec(raw); if (m && /n/.test(m[1]) && !/[a-mo-z]{4,}/i.test(m[1].replace(/sqrt/g, ''))) return hit('series', { mode: 'test', a: m[1].trim(), k: m[2] ?? '1' });
    }
    if (/\b(?:flip|toss|throw|roll)(?:ed|ing|s)?\b/.test(s) && /coins?|dic?e/.test(s) && /times|simulat|expect|\bcoins\b|\bdice\b/.test(s)) { const l = nums(s.replace(/six-sided|6-sided|one|fair/g, '')); const k = near(s, null, /(?:fair\s+)?(?:coins?|dice|times|rolls|flips|tosses)/) || (l.length === 1 ? l[0] : ''); if (k && /simulat|expect|how many/.test(s)) return hit('sampling', { mode: 'toss', c_what: /coin/.test(s) ? 'coin' : /six(?:es)?\b|how many/.test(s) ? 'six' : 'dice', n: k }); }
    if (/sampling distribution|standard error of|central limit/.test(s)) { const N = near(s, /(?:sample )?size|\bn\b/, /(?:people|students|voters)/); const [mu, sg] = [near(s, /mean|μ|mu/, null), near(s, /standard deviation|σ|sigma|sd\b/, null)]; if (mu && sg && N) return hit('sampling', { mode: 'mean', mu, sg, n: N }); const p = percent(s) || near(s, /proportion|\bp\b/, null); if (p && N) return hit('sampling', { mode: 'prop', p: Number(p) > 1 ? `${p}%` : p, n: N }); }
    return null;
  },

  // Plates, earthquakes, weather, maps and space.
  (s, _b, _v, raw) => {
    const t = raw.replace(/\bmillion (?:years|yrs)\b|\bMya?\b|\bMyr\b/gi, 'My').replace(/\b(cm|mm)\s*(?:\/|per |a |each )\s*(?:yr|year)\b/gi, '$1/yr').replace(/(\d)\s*°\s*([CF])/g, '$1 °$2').replace(/\bkilomet(?:er|re)s?\b/gi, 'km').replace(/\bmiles?\b/gi, 'mi').replace(/\b(?:feet|foot)\b/gi, 'ft').replace(/(?<=\d\s?)\b(?:meters?|metres?)\b/gi, 'm').replace(/\bseconds?\b/gi, 's');
    const get = (u: string) => [...t.matchAll(new RegExp(`(-?\\d[\\d,]*(?:\\.\\d+)?)\\s*(${u})(?![\\w/])`, 'g'))].map((m) => ({ v: clean(m[1]), u: m[2] }));
    if (/plate|ridge|hot ?spot|sea ?floor|island|tectonic/.test(s) && /million|\bmya?\b|(?:cm|mm)\s*(?:\/|per|a|each)/.test(s) && !/license/.test(s)) {
      const age = get('My'), d = get('km|mi'), v = get('cm/yr|mm/yr');
      const kind = /ridge|spread/.test(s) ? 'ridge' : 'plate';
      if ([age, d, v].filter((x) => x.length).length === 2) return hit('plates', { mode: 'move', c_kind: kind, ...(age[0] ? { t: age[0].v, tU: 'million years' } : {}), ...(d[0] ? { d: d[0].v, dU: d[0].u } : {}), ...(v[0] ? { v: v[0].v, vU: v[0].u } : {}) });
    }
    if (/earthquakes?|quakes?|magnitude \d|seism|\bp[- ]waves?\b.*\bs[- ]waves?\b|s\s*[-−–]\s*p\b/.test(s)) {
      const lag = near(s, /s\s*[-−–]\s*p(?:\s*(?:time|gap|lag|interval|difference|wave))*/, null) || (/later|after|behind/.test(s) ? get('s')[0]?.v ?? '' : '');
      if (lag && !/magnitude/.test(s)) return hit('quakes', { mode: 'gap', lag });
      const m = [...s.matchAll(/(?<![\d.])(\d(?:\.\d)?)(?![\d.]*\d|\s*(?:km|s\b|m\b|times))/g)].map((x) => x[1]);
      if (/magnitude|richter|stronger|energy/.test(s) && m.length === 2) return hit('quakes', { mode: 'mag', a: m[0], b: m[1] });
    }
    const deg = get('°[CF]');
    if (/wind ?chill/.test(s) && deg[0]) { const w = get('mph|km/h|m/s|knots')[0]; if (w) return hit('weather', { mode: 'feels', c_feel: 'cold', T: deg[0].v, TU: deg[0].u, V: w.v, VU: w.u }); }
    if (/heat index/.test(s) && deg[0]) { const h = percent(s); if (h) return hit('weather', { mode: 'feels', c_feel: 'hot', T: deg[0].v, TU: deg[0].u, h }); }
    if (/wet[- ]bulb|wet thermometer|psychrometer/.test(s) && deg.length === 2) { const [a, b] = Number(deg[0].v) >= Number(deg[1].v) ? deg : [deg[1], deg[0]]; return hit('weather', { mode: 'psy', T: a.v, TU: a.u, Tw: b.v, TwU: b.u }); }
    if (/dew ?point|relative humidity/.test(s) && deg[0]) {
      const h = percent(s); const high = get('km|ft|m')[0];
      if (deg.length === 1 && h) return hit('weather', { mode: 'rh', ...(/dew ?point (?:is|of|=)/.test(s) ? { Td: deg[0].v, TdU: deg[0].u } : { T: deg[0].v, TU: deg[0].u }), h });
      if (deg.length === 2) { const [a, b] = Number(deg[0].v) >= Number(deg[1].v) ? deg : [deg[1], deg[0]]; return hit('weather', { mode: high || /cloud|rise|mountain|lift/.test(s) ? 'lift' : 'rh', T: a.v, TU: a.u, Td: b.v, TdU: b.u, ...(high ? { H: high.v, HU: high.u } : {}) }); }
    }
    if (/contour/.test(s)) {
      const k = near(s, null, /(?:\w+\s+)?(?:lines?|contours?)/); const l = [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => clean(m[0]));
      if (/between/.test(s) && l.length === 3 && k) { const rest = l.filter((_x, j) => j !== l.indexOf(k)); if (rest.length === 2) return hit('maps', { mode: 'interval', a: rest[0], b: rest[1], k }); }
      const I = near(s, /interval/, null); const u = get('m|ft').find((x) => x.v !== I);
      if (I && k && u) return hit('maps', { mode: 'contour', e0: u.v, e0U: u.u, I, k, c_way: /down|below|lower/.test(s) ? 'down' : 'up' });
    }
    const R = /\b1\s*:\s*(\d[\d,]{2,})/.exec(raw)?.[1].replace(/,/g, '');
    if (R && /\bmap\b|scale/.test(s)) {
      const m = get('cm|in|mm')[0] ?? (() => { const x = /(\d*\.?\d+)\s*inch/.exec(s); return x ? { v: x[1], u: 'in' } : undefined; })(); const g = get('km|mi|m|ft')[0];
      if (m && !g) return hit('maps', { mode: 'scale', R, m: m.v, mU: m.u, ...(m.u === 'in' ? { gU: 'mi' } : {}) }); if (g && !m) return hit('maps', { mode: 'scale', R, g: g.v, gU: g.u });
    }
    if (/gradient|how steep/.test(s) && /elevation|height|hill|stream|river|trail|slope of the land|topo/.test(s)) { const e = get('m|ft'), d = get('km|mi'); if (e.length === 2 && d[0]) return hit('maps', { mode: 'grad', e1: e[0].v, e1U: e[0].u, e2: e[1].v, e2U: e[1].u, D: d[0].v, DU: d[0].u }); }
    if (/parallax/.test(s)) { const p = near(s, /parallax(?: angle)?/, null) || near(s, null, /arc ?sec\w*|″|"/); if (p) return hit('sky', { mode: 'far', p }); }
    if (/light[- ]?years?|parsecs?/.test(s) && /\bkm\b|kilomet|\bau\b|convert|how (?:far|long)|parsecs?.*light|light.*parsecs?/.test(s) && !/luminos|bright/.test(s)) { const x = /(\d[\d,]*(?:\.\d+)?)\s*(light[- ]?years?|ly\b|parsecs?|pc\b|au\b|km\b)/.exec(s); if (x) return hit('sky', { mode: 'far', d: clean(x[1]), dU: /^l/.test(x[2]) ? 'ly' : /^p/.test(x[2]) ? 'pc' : x[2] === 'au' ? 'AU' : 'km' }); }
    if (/kepler|orbit|planet|asteroid|comet/.test(s) && !/satellite|km\/s|\bkg\b|electron/.test(s)) {
      const a = /(\d*\.?\d+)\s*(?:AU\b|astronomical)/i.exec(raw)?.[1]; const T = /(\d[\d,]*(?:\.\d+)?)\s*(?:earth\s+)?(years?|days?)\b/i.exec(raw);
      if (a && !T) return hit('sky', { mode: 'kepler', a }); if (T && !a && /kepler|\bau\b|how far|distance|orbit/.test(s)) return hit('sky', { mode: 'kepler', T: clean(T[1]), TU: /^d/i.test(T[2]) ? 'days' : 'years' });
    }
    if (/scale model|if the sun (?:were|was)/.test(s)) { const x = get('cm|mm|in|ft|m')[0]; if (x) return hit('sky', { mode: 'model', s: x.v, sU: x.u, c_a: /if (?:the )?earth/.test(s) ? 'earth' : 'sun', c_b: /how far|distance/.test(s) ? 'earthD' : /if (?:the )?earth/.test(s) ? 'moon' : 'earth' }); }
    return null;
  },

  // Microscopes, water in and out of cells, dilutions and food chains.
  (s, _b, _v, raw) => {
    const LEN = ['mm', 'cm', 'µm', 'nm'];
    const t = raw.replace(/μ/g, 'µ').replace(/\bum\b/g, 'µm').replace(/\b(?:micrometers?|micrometres?|microns?)\b/gi, 'µm').replace(/\bmillimet(?:er|re)s?\b/gi, 'mm');
    if (/scale bar/.test(s)) {
      const f = fill(t, { says: ['µm', 'nm'], bar: ['mm'], obj: ['mm'] });
      if (f.got.says && f.got.obj) {
        const first = /bar[^.,;]*?(\d[\d.]*)\s*mm/i.exec(t)?.[1];
        const [bar, obj] = first === f.got.obj ? [f.got.obj, f.got.bar] : [f.got.bar, f.got.obj];
        return hit('microscope', { mode: 'bar', says: f.got.says, saysU: f.got.saysU, bar, obj });
      }
    }
    if (/field of view|\bfov\b|objective|eyepiece/.test(s) && !/telescope|maximi|minimi/.test(s)) {
      const xs = [...t.matchAll(/(\d+(?:\.\d+)?)\s*[x×]/gi)].map((m) => m[1]);
      const f = fill(t, { fov: LEN });
      const eye = /(\d+)\s*[x×]\s*(?:eyepiece|ocular)|(?:eyepiece|ocular)[^\d.]*(\d+)\s*[x×]/i.exec(t);
      const e = eye?.[1] ?? eye?.[2];
      const obj = e ? xs.filter((_x, j) => j !== xs.indexOf(e)) : xs;
      if (f.got.fov && obj.length >= 2) return hit('microscope', { mode: 'view', ...f.got, ...(e ? { eye: e } : {}), lo: obj[0], hi: obj[1], k: near(s, null, /cells/) });
    }
    if (/magnif|actual size|real size/.test(s) && !/lens|mirror|focal|telescope|earthquake|richter/.test(s)) {
      const M = /(\d[\d,]*)\s*(?:[x×]|times)/i.exec(t)?.[1]?.replace(/,/g, '') ?? near(s, /magnification/, null);
      const f = fill(t, { a: LEN, b: LEN });
      if (M && f.got.a && !f.got.b) return hit('microscope', /actual(?:ly)?\s+(?:\w+\s+){0,3}\d|real(?:ly)?\s+(?:\w+\s+){0,2}\d/.test(s) ? { mode: 'real', ac: f.got.a, acU: f.got.aU, M } : { mode: 'real', im: f.got.a, imU: f.got.aU, M });
      if (f.got.a && f.got.b) { const um: Record<string, number> = { mm: 1000, cm: 1e4, 'µm': 1, nm: 0.001 }; const flip = Number(f.got.a) * um[f.got.aU] < Number(f.got.b) * um[f.got.bU]; const [p, q] = flip ? ['b', 'a'] : ['a', 'b']; return hit('microscope', { mode: 'real', im: f.got[p], imU: f.got[`${p}U`], ac: f.got[q], acU: f.got[`${q}U`] }); }
    }
    if (/water potential|solute potential|osmotic potential|\bicrt\b/.test(s)) {
      const c = /(\d*\.?\d+)\s*(?:M\b|molar)/.exec(raw)?.[1];
      const deg = /(-?\d+(?:\.\d+)?)\s*°?\s*C\b/.exec(raw)?.[1] ?? '';
      const p = near(s, /pressure(?: potential)?/, null);
      if (c) return hit('waterPotential', { mode: 'solute', C: c, T: deg, P: p, c_i: /cacl2|calcium chloride/.test(s) ? '3' : /nacl|salt/.test(s) ? '2' : '1' });
      const [so, out] = [near(s.replace(/−/g, '-'), /solute potential/, null), near(s.replace(/−/g, '-'), /(?:outside|solution|beaker|surroundings)[^\d-]*/, null)];
      if (so && out) return hit('waterPotential', { mode: 'flow', s: so, p, o: out, c_c: /animal|blood/.test(s) ? 'animal' : 'plant' });
    }
    if (/colon(?:y|ies)|\bcfu\b/.test(s)) {
      const c = near(s, null, /colon(?:y|ies)/); const V = /(\d*\.?\d+)\s*m[lL]\b/.exec(raw)?.[1];
      const e = /10\s*\^?\s*[-−⁻]\s*([\d⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(raw)?.[1]?.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (d) => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d))) ?? /1\s*:\s*(10+)\b/.exec(raw.replace(/,/g, ''))?.[1].slice(1).length.toString();
      if (c && V && e) return hit('dilution', { mode: 'cfu', c, V, e });
    }
    if (/serial(?:ly)? dilut|dilution factor/.test(s)) {
      const v = [...raw.matchAll(/(\d*\.?\d+)\s*m[lL]\b/g)].map((m) => m[1]);
      const word = /\b(two|three|four|five|six)\b/.exec(s)?.[1];
      const k = near(s, null, /(?:\w+\s+)?(?:tubes?|times|steps)/) || (word ? String(['two', 'three', 'four', 'five', 'six'].indexOf(word) + 2) : '1');
      if (v.length >= 2) return hit('dilution', { mode: 'serial', a: v[0], w: v[1], k });
    }
    if (/hemocytometer|haemocytometer|counting chamber/.test(s)) { const c = near(s, null, /(?:\w+\s+)?cells/); const q = near(s, null, /(?:\w+\s+){0,2}squares?/); if (c) return hit('dilution', { mode: 'chamber', c, c_sq: ['1', '4', '5'].includes(q) ? q : '4', d: near(s, /dilution(?: factor)?/, null) }); }
    if (/\b(?:gpp|npp)\b|(?:gross|net) primary prod/.test(s)) {
      const g = near(s, /gpp|gross primary prod\w*/, null), p = near(s, /npp|net primary prod\w*/, null), r = near(s, /respiration/, null);
      if ([g, p, r].filter(Boolean).length === 2) return hit('energyPyramid', { mode: 'npp', G: g, Np: p, R: r });
    }
    if (/trophic|producers?\b|consumers?\b|food (?:chain|web)|energy pyramid|10% rule/.test(s) && !/surplus|price|demand|supply|gas producers/.test(s)) {
      const levels = ['producer|plant|grass|algae', 'primary consumer|herbivore', 'secondary consumer', 'tertiary consumer', 'quaternary consumer'];
      const E = [...s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(?:kcal|cal|kj|j|kg|g|joules|kilocalories|units)\b/g)].map((m) => clean(m[1]));
      if (/efficien/.test(s) && E.length === 2) return hit('energyPyramid', { mode: 'eff', a: E[0], b: E[1] });
      if (E.length === 1) { const at = levels.map((w) => s.search(new RegExp(w))); const where = s.replace(/,/g, '').indexOf(E[0]); const best = at.map((x, j) => [x < 0 ? 1e9 : Math.abs(x - Math.max(0, where)), j]).sort((x, y) => x[0] - y[0])[0]; return hit('energyPyramid', { mode: 'levels', E: E[0], c_at: String(best[0] < 1e9 ? best[1] : 0), c_n: /quaternary|fifth (?:trophic )?level|5th/.test(s) ? '5' : /\b(?:third|3rd)\s+(?:trophic\s+)?level/.test(s) && !/fourth|4th|tertiary/.test(s) ? '3' : '4' }); }
    }
    return null;
  },

  // Things growing as they warm up, heat through walls, glowing, and nuclear energy.
  (s, _b, _v, raw) => {
    const TT = ['°C', '°F', 'K'];
    const named = (list: Record<string, string>) => Object.entries(list).find(([w]) => new RegExp(`\\b(?:${w})\\b`).test(s))?.[1];
    if (/expan(?:d|ds|sion)|gets? longer|grows? by|grow longer|contract|overflow|spill/.test(s) && !/polynomial|binomial|\(x|gas\b|cardiac/.test(s)) {
      const liquid = named({ 'gasoline|gas tank|petrol': 'gasoline', water: 'water', mercury: 'mercury', 'alcohol|ethanol': 'alcohol' });
      const solid = named({ 'alumini?um': 'aluminum', 'steel|iron': 'steel', copper: 'copper', brass: 'brass', concrete: 'concrete', pyrex: 'pyrex', glass: 'glass', lead: 'lead', gold: 'gold' });
      if (liquid) { const f = fill(raw, { V0: ['L', 'mL', 'm^3', 'gal'], T1: TT, T2: TT }); if (f.got.V0 && f.got.T2) return hit('expansion', { mode: 'vol', find: 'dV', c_liq: liquid, c_in: solid && ['glass', 'steel', 'aluminum'].includes(solid) ? solid : 'none', ...f.got }); }
      if (solid) {
        const f = fill(raw, { L0: ['m', 'cm', 'km', 'ft'], T1: TT, T2: TT });
        if (f.got.L0 && f.got.T2) return hit('expansion', { mode: 'len', find: 'dL', c_solid: solid, ...f.got });
        const g = fill(raw, { dL: ['mm', 'cm'], L0: ['m', 'ft', 'km'], T1: TT });
        if (g.got.dL && g.got.L0 && g.got.T1) return hit('expansion', { mode: 'len', find: 'T2', c_solid: solid, ...g.got });
      }
    }
    if (/(?:heat|energy|power).*\b(?:through|conduct|lost|flows?)\b|conduction|conductivity|insulat/.test(s)) {
      const wall = named({ window: 'glass', glass: 'glass', wood: 'wood', wooden: 'wood', 'brick|concrete': 'brick', 'fiberglass|insulation': 'wool', ice: 'ice', 'steel|iron': 'steel', 'alumini?um': 'aluminum', copper: 'copper' });
      const f = fill(raw, { A: ['m^2', 'cm^2', 'ft^2'], d: ['mm', 'cm', 'm', 'in'], Th: TT, Tc: TT });
      if (wall && f.got.A && f.got.d && f.got.Tc) {
        const k = (v: string, u: string) => (u === 'K' ? Number(v) - 273.15 : u === '°F' ? ((Number(v) - 32) * 5) / 9 : Number(v));
        const flip = k(f.got.Th, f.got.ThU) < k(f.got.Tc, f.got.TcU);
        return hit('expansion', { mode: 'cond', find: 'P', c_wall: wall, ...f.got, ...(flip ? { Th: f.got.Tc, ThU: f.got.TcU, Tc: f.got.Th, TcU: f.got.ThU } : {}) });
      }
    }
    if (/radiat|blackbody|stefan|glow/.test(s) && !/radioact|half-life|isotope/.test(s)) {
      const f = fill(raw, { T: TT, Ts: TT, A: ['m^2', 'cm^2', 'mm^2'] });
      if (f.got.T && f.got.A) return hit('expansion', { mode: 'rad', find: 'P', ...f.got, e: near(s, /emissivity/, null) });
    }
    if (/e\s*=\s*mc\s*(?:\^?2|²)|mass.*(?:turn|convert|into).*energy|energy.*mass.*(?:turn|convert)|mass[- ]energy/.test(s)) {
      const f = fill(raw, { m: ['g', 'kg', 'mg', 'u'], E: ['J', 'kJ', 'MJ', 'MeV', 'kWh'] });
      if (f.got.m || f.got.E) return hit('nuclear', { mode: 'emc', ...f.got });
    }
    const ISO = String.raw`(?:[A-Z][a-z]?-\d{1,3}|\d{1,3}[A-Z][a-z]?|[A-Za-z]{3,}-\d{1,3})`;
    if (/binding energy|mass defect/.test(s)) { const m = new RegExp(ISO).exec(raw); if (m) return hit('nuclear', { mode: 'bind', nu: m[0], ma: near(s, /mass(?: of| is)*/, /u\b/) }); }
    const rx = new RegExp(`((?:\\d+\\s+)?(?:${ISO}|n|p|e[+-]|α|β[+-])(?:\\s*\\+\\s*(?:\\d+\\s*)?(?:${ISO}|n|p|e[+-]|α|β[+-]))*\\s*(?:-+>|→)\\s*(?:\\d+\\s*)?(?:${ISO}|n|p)(?:\\s*\\+\\s*(?:\\d+\\s*)?(?:${ISO}|n|p|e[+-]|α|β[+-]))*)`).exec(raw.replace(/[−–]/g, '-'));
    if (rx && new RegExp(ISO).test(rx[1]) && /-\d/.test(rx[1])) return hit('nuclear', { mode: 'react', rx: rx[1] });
    return null;
  },

  // Reaction rates, redox, batteries and free energy, by the words only they use.
  (s, _b, _v, raw) => {
    const t = raw.replace(/[−–]/g, '-');
    const N = '(-?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*(?:[x×*]\\s*10\\s*\\^?\\s*|e)-?\\d+)?)';
    const val = (...res: string[]) => { for (const r of res) { const m = new RegExp(r, 'i').exec(t); if (m) return m[1].replace(/,/g, '').replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e').trim(); } return ''; };
    const temps = [...t.matchAll(/(-?\d+(?:\.\d+)?)\s*(°\s*C|K|°\s*F|degrees C)\b/g)].map((m) => ({ v: m[1], u: /K/.test(m[2]) ? 'K' : /F/.test(m[2]) ? '°F' : '°C' }));
    const rx = () => reactionIn(raw);
    if (/oxidation (?:number|state)s?/.test(s)) {
      const f = /(?:of|in|for)\s+(?:[a-z]+\s+(?:in|of)\s+)?(?:the\s+)?((?:[A-Z(][A-Za-z0-9₀-₉()]*)(?:\^?\{?\d*[+-]\}?)?)\s*[.?]?\s*$/.exec(t)?.[1];
      if (rx()) return hit('redox', { mode: 'who', rx: rx()! });
      if (f) return hit('redox', { mode: 'ox', f });
    }
    if (/oxidi[sz]ed|reduced|oxidi[sz]ing agent|reducing agent|redox|half-?\s?reaction/.test(s) || /balance.*\b(?:acid|acidic|base|basic)\b/.test(s)) {
      const r = rx();
      if (r) { const ionic = /[+-](?=\s*(?:\+|-+>|→|⟶|=|$))/.test(r.replace(/\s\+\s/g, ' & ')) || /\^/.test(r); const side = /\b(?:base|basic|alkaline)\b/.test(s); return ionic || /half|\bacid|basic/.test(s) ? hit('redox', { mode: 'half', c_in: side ? 'base' : 'acid', eq: r }) : hit('redox', { mode: 'who', rx: r }); }
    }
    // A cell from two metals, plating, and the Nernst equation.
    const metals = [...new Set([...s.matchAll(/\b(zinc|copper|silver|iron|nickel|magnesium|aluminum|aluminium|lead|tin|gold|cadmium|chromium|cobalt|manganese)\b|(?<![a-z])(zn|cu|ag|fe|ni|mg|al|pb|sn|au|cd|cr|co|mn)(?=2\+|3\+|\+|[\s/|,.?-]|$)/g)].map((m) => ({ zinc: 'zn', copper: 'cu', silver: 'ag', iron: 'fe', nickel: 'ni', magnesium: 'mg', aluminum: 'al', aluminium: 'al', lead: 'pb', tin: 'sn', gold: 'au', cadmium: 'cd', chromium: 'cr', cobalt: 'co', manganese: 'mn' } as Record<string, string>)[m[1]] ?? m[2]))];
    if (/\b(?:cell|battery|galvanic|voltaic)\b/.test(s) && /potential|voltage|e°|emf|galvanic|voltaic/.test(s) && metals.length === 2 && !/nernst/.test(s)) return hit('electrochem', { mode: 'cell', c_a: metals[0], c_b: metals[1] });
    if (/electroplat|\bplat(?:e|ed|ing)\b|electrolysis|deposit/.test(s) && metals.length === 1) {
      const { got } = fill(raw, { I: ['A', 'mA'], t: ['s', 'min', 'h'], m: ['g'] });
      const z = { ag: '1', al: '3', au: '3', cr: '3' }[metals[0]] ?? '2';
      if ((got.I ? 1 : 0) + (got.t ? 1 : 0) + (got.m ? 1 : 0) === 2) return hit('electrochem', { mode: 'faraday', f: metals[0].replace(/^./, (c) => c.toUpperCase()), z, I: got.IU === 'mA' ? String(Number(got.I) / 1000) : got.I ?? '', t: got.t ?? '', ...(got.t ? { tU: got.tU } : {}), m: got.m ?? '' });
    }
    if (/nernst/.test(s) || (/\bq\s*=/.test(s) && /e°|e0|e_0|cell/.test(s))) {
      const [E0, ne, Q] = [val(`E\\s*(?:°|0|_0)(?:\\s*cell)?\\s*=\\s*${N}`), val(`\\bn\\s*=\\s*${N}`), val(`\\bQ\\s*=\\s*${N}`)];
      if (E0 && ne) return hit('electrochem', { mode: 'nernst', E0, ne, Q });
    }
    // ΔG.
    const [dH, dS, dG] = [val(`(?:Δ|delta\\s*)H\\s*°?\\s*(?:=|is|of)?\\s*${N}`), val(`(?:Δ|delta\\s*)S\\s*°?\\s*(?:=|is|of)?\\s*${N}`), val(`(?:Δ|delta\\s*)G\\s*°?\\s*(?:=|is|of)?\\s*${N}`)];
    if (dH && dS) {
      const T = temps[0];
      const kJ = /(?:Δ|delta\s*)S[^,;]*kJ/i.test(t);
      return hit('gibbs', { mode: 'gibbs', dH, dS: kJ ? String(Number(dS) * 1000) : dS, ...(T ? { T: T.v, TU: T.u } : /what temperature|which temperature|when/.test(s) ? { dG: '0' } : { T: '25', TU: '°C' }) });
    }
    if (/gibbs|spontaneous|free energy|δg|delta g/.test(s)) {
      const K = val(`\\bK\\s*=\\s*${N}`);
      if (rx() && !dG) return hit('gibbs', { mode: 'table', eq: rx()! });
      if (K && !dG) return hit('gibbs', { mode: 'K', K });
      if (dG && /\bk\b|equilibrium constant/.test(s)) return hit('gibbs', { mode: 'K', G: dG });
    }
    // Rates.
    if (/activation energy|arrhenius/.test(s) && temps.length === 2) {
      const ks = [...t.matchAll(new RegExp(`${N}\\s*(?:/s|s\\^?-1|1/s|M|at\\b)`, 'gi'))].map((m) => m[1].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e')).filter((v) => !temps.some((x) => x.v === v));
      const Ea = val(`${N}\\s*kJ`);
      if (ks.length === 2 || (ks.length === 1 && Ea)) return hit('kinetics', { mode: 'arr', k1: ks[0], T1: temps[0].v, T1U: temps[0].u, k2: ks[1] ?? '', T2: temps[1].v, T2U: temps[1].u, Ea });
    }
    const ord = /\b(zero(?:th)?|first|second|1st|2nd)[- ]order\b/.exec(s)?.[1];
    if (ord && /react|\bk\s*=|rate constant|decompos|half-life/.test(s) && !/differential/.test(s)) {
      const k = val(`\\bk\\s*(?:=|is|of)\\s*${N}`, `rate constant\\s*(?:=|is|of)?\\s*${N}`);
      const h = k ? '' : val(`half-?life\\s*(?:=|is|of)?\\s*${N}`);
      const [a0, a] = [val(`\\[A\\]\\s*(?:_?0|₀)\\s*=\\s*${N}`, `(?:starts?(?: at| with)?|initial(?:ly)?(?: concentration)?(?: is| of)?|from)\\s*${N}`), val(`\\[A\\]\\s*=\\s*${N}`, `(?:falls?|drops?|down)?\\s*to\\s*${N}`)];
      const time = val(`(?:after|in|at t =|t =)\\s*${N}\\s*(?:s|sec|min|h|hours?|minutes?|seconds?|days?)?\\b`);
      if ((k || h) && a0) return hit('kinetics', { mode: 'time', c_ord: /zero/.test(ord) ? '0' : /first|1st/.test(ord) ? '1' : '2', c_know: k ? 'k' : 'half', a0, ...(k ? { k } : { h }), t: a ? '' : time, a });
    }
    return null;
  },

  // Polar and parametric, before anything else with a sine in it.
  (_s, _b, _v, raw) => {
    const t = raw.replace(/[−–]/g, '-').trim().replace(/[.?]\s*$/, '');
    const low = t.toLowerCase();
    if (/i\b/.test(low) && /complex/.test(low)) return null;
    const pair = /\(\s*([^(),]+)\s*,\s*([^(),]+)\s*\)/.exec(t);
    if (/\bpolar\b|rectangular|cartesian/.test(low) && pair) {
      const toXY = /(?:to|in|into)\s+(?:rectangular|cartesian)|from polar|polar (?:point|coordinates?)\s*\(/.test(low);
      return hit('polar', toXY ? { mode: 'pt', c_way: 'rt', r: pair[1].trim(), t: pair[2].trim() } : { mode: 'pt', x: pair[1].trim(), y: pair[2].trim() });
    }
    const r = /(?:^|[\s:])r\s*=\s*([^=,;]*(?:θ|theta|sin|cos)[^=,;]*)$/i.exec(t);
    if (r && !/[a-z]{4,}/i.test(r[1].replace(/theta/gi, ''))) return hit('polar', { mode: 'curve', f: r[1].trim() });
    const xy = /\bx\s*(?:\(\s*t\s*\))?\s*=\s*([^=,;]*\bt\b[^=,;]*|[^=,;]*\dt\b[^=,;]*)\s*(?:,|;|\band\b)\s*(?:and\s+)?y\s*(?:\(\s*t\s*\))?\s*=\s*([^=,;]*?)(?:\s*(?:,|;|\bfor\b).*)?$/i.exec(t);
    // How fast it's moving is a calculus question.
    if (xy && /t/i.test(xy[2]) && !/speed|velocity|slope|dy|accel|arc length|tangent/.test(low)) return hit('polar', { mode: 'param', x: xy[1].trim(), y: xy[2].trim() });
    return null;
  },

  // Word problems, by the story.
  (s) => {
    const all = (re: RegExp) => [...s.matchAll(re)].map((m) => clean(m[1]));
    const N = '(\\d[\\d,]*(?:\\.\\d+)?)';
    const COUNT: Record<string, string> = { two: '2', three: '3', four: '4', five: '5' };
    const row = /\b(two|three|four|five|[2-5])\s+consecutive\s+(?:positive\s+|negative\s+)?(even|odd)?/.exec(s);
    if (row) {
      const S = near(s, /\b(?:sum|add(?:s|ed)?(?: up)?|total)\b(?:\s+of\s+[a-z0-9 ]+?(?=\s+is))?/, null) || clean(new RegExp(`(?:is|to|=)\\s*(-?\\d[\\d,]*)`).exec(s)?.[1]);
      if (S && !/product/.test(s)) return hit('wordProblems', { mode: 'row', c_many: COUNT[row[1]] ?? row[1], c_step: row[2] ?? '1', S });
    }
    const older = new RegExp(`${N}\\s*years?\\s+(older|younger)`).exec(s);
    const times = new RegExp(`(twice|thrice|${N}\\s*times|(?:three|four|five) times)\\s+(?:as old|(?:his|her|their|\\w+[’']s)\\s+age|as)`).exec(s);
    if (older && times) {
      const k = /twice/.test(times[1]) ? '2' : /thrice/.test(times[1]) ? '3' : times[2] ?? COUNT[times[1].split(' ')[0]];
      const then = new RegExp(`in\\s+${N}\\s*years?|${N}\\s*years?\\s+from now`).exec(s);
      const ago = new RegExp(`${N}\\s*years?\\s+ago`).exec(s);
      return hit('wordProblems', { mode: 'ages', d: older[1], k, t: ago ? `-${ago[1]}` : then ? then[1] ?? then[2] : '0' });
    }
    const two = (['pennies', 'nickels', 'dimes', 'quarters'] as const).filter((c) => s.includes(c));
    const c_coin = ({ 'nickels,dimes': '5,10', 'dimes,quarters': '10,25', 'nickels,quarters': '5,25', 'pennies,nickels': '1,5' } as Record<string, string>)[two.join(',')];
    if (c_coin) {
      const [V] = money(s);
      const n = new RegExp(`${N}\\s*coins|(?:total of|has|have)\\s+${N}\\s+(?!cents)`).exec(s);
      if (V && n) return hit('wordProblems', { mode: 'coins', c_coin, N: clean(n[1] ?? n[2]), V });
    }
    if (/ticket|sold|admission/.test(s) && /how many/.test(s) && !/each side/.test(s)) {
      const m = money(s);
      const n = new RegExp(`${N}\\s*(?:tickets|people|were sold|items|seats)`).exec(s);
      if (m.length === 3 && n) { const [a, b, c] = m.map(Number); const V = Math.max(a, b, c); const [p, q] = m.filter((v) => Number(v) !== V); if (p && q) return hit('wordProblems', { mode: 'coins', c_coin: 'own', p, q, N: clean(n[1]), V: String(V) }); }
    }
    const pcts = all(new RegExp(`${N}\\s*(?:%|percent)`, 'g'));
    if (/mix|solution|alloy|acid|saline|antifreeze|alcohol|dilut/.test(s) && !/\bmolar|\bm\b.*\bm\b hcl/.test(s) && (pcts.length === 3 || (pcts.length === 2 && /pure|water/.test(s)))) {
      const goal = new RegExp(`(?:to (?:make|get|create|produce|obtain|form|dilute)|(?:result|end|final)[a-z ]*|that is|so that[a-z ]*|need[s]?)\\s*(?:[^.%]*?\\s)?${N}\\s*(?:%|percent)`).exec(s);
      const w = goal ? clean(goal[1]) : pcts[pcts.length - 1];
      const rest = pcts.filter((v) => v !== w);
      if (rest.length === 1) rest.push(/water/.test(s) ? '0' : '100');
      const amt = [...s.matchAll(new RegExp(`${N}\\s*(?:ml|l|liters?|litres?|gallons?|gal|ounces?|oz|kg|g|grams?|pounds?|lbs?|quarts?|cups?|millil[a-z]+)\\b`, 'g'))];
      if (rest.length === 2 && amt.length === 1) {
        const total = /(?:make|get|create|produce|obtain|form|need[s]?)\s*$/.test(s.slice(0, amt[0].index)) || /(?:make|get|create|produce|obtain|form|need[s]?)\s+(?:a total of\s+)?$/.test(s.slice(0, amt[0].index));
        const own = new RegExp(`^[^%]*?${N}\\s*(?:%|percent)`).exec(s.slice(amt[0].index! + amt[0][0].length));
        const [p, q] = !total && own && clean(own[1]) === rest[1] ? [rest[1], rest[0]] : rest;
        return hit('wordProblems', { mode: 'mix', c_mix: total ? 'total' : 'add', p, q, w, V: clean(amt[0][1]) });
      }
    }
    if (/together/.test(s) && /\b(?:job|paint|mow|fill|clean|build|finish|rake|wash|dig|type|pipe|printer|machine|pump|hose)/.test(s) && !/mph|km\/h/.test(s)) {
      const hrs = all(new RegExp(`${N}\\s*(?:-\\s*)?(?:hours?|hrs?|h|minutes?|min|days?)\\b`, 'g'));
      const tog = new RegExp(`(?:together|both)[^.?]*?\\b(?:in|take[s]?|takes them)\\s+${N}`).exec(s);
      if (hrs.length === 2) return hit('wordProblems', { mode: 'work', ...(tog ? { a: hrs.find((v) => v !== clean(tog[1])) ?? hrs[0], T: clean(tog[1]) } : { a: hrs[0], b: hrs[1] }) });
    }
    const v = all(new RegExp(`${N}\\s*(?:mph|km\\/h|kph|miles? (?:per|an) hour|mi\\/h|kilomet(?:er|re)s? (?:per|an) hour|feet per second|ft\\/s|m\\/s)`, 'g'));
    const miles = all(new RegExp(`${N}\\s*(?:miles?|mi|km|kilomet(?:er|re)s?|feet|m|meters?|metres?)\\b(?!\\s*(?:per|an|\\/)\\b|\\s*\\/)`, 'g'));
    const hrs = all(new RegExp(`${N}\\s*(?:-\\s*)?(?:hours?|hrs?|h)\\b`, 'g'));
    if (v.length === 2) {
      if (/toward|towards|each other|meet/.test(s) && !/opposite|apart after/.test(s) && miles.length === 1) return hit('wordProblems', { mode: 'travel', c_trip: 'toward', a: v[0], b: v[1], D: miles[0] });
      if (/opposite|away from each other/.test(s) && miles.length === 1) return hit('wordProblems', { mode: 'travel', c_trip: 'apart', a: v[0], b: v[1], D: miles[0] });
      if (/catch|overtake|caught/.test(s) && hrs.length === 1) { const [a, b] = v.map(Number).sort((x, y) => x - y); return hit('wordProblems', { mode: 'travel', c_trip: 'catch', a: String(a), b: String(b), h: hrs[0] }); }
      if (/return|back|round trip/.test(s) && hrs.length === 1 && !miles.length) return hit('wordProblems', { mode: 'travel', c_trip: 'round', a: v[0], b: v[1], T: hrs[0] });
    }
    if (!v.length && /upstream|against the|headwind/.test(s) && hrs.length === 2 && (miles.length === 1 || miles.length === 2)) {
      const against = s.search(/upstream|against the|headwind/), along = s.search(/downstream|with the|tailwind/);
      const flip = along < 0 ? Number(hrs[0]) > Number(hrs[1]) : against < along;
      const d = miles.length === 2 ? miles : [miles[0], miles[0]];
      const [x, y] = flip ? [1, 0] : [0, 1];
      return hit('wordProblems', { mode: 'travel', c_trip: 'wind', d1: d[x], t1: hrs[x], d2: d[y], t2: hrs[y] });
    }
    return null;
  },

  // Trig equations and identities, waves, roots in equations, and functions in pieces.
  (_s, _b, _v, raw) => {
    const t = raw.replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/θ/g, 'x').trim();
    const low = t.toLowerCase();
    const N = '(-?\\d+(?:\\.\\d+)?)';
    const got = (...res: string[]) => { for (const r of res) { const m = new RegExp(r).exec(low); if (m) return m[1]; } return ''; };
    if (/ferris|big wheel/.test(low)) {
      const rad = got(`radius(?: of| is)?\\s*(?:of\\s*)?${N}`, `${N}\\s*(?:-\\s*)?(?:m|ft|feet|foot|meters?|metres?)?\\s*radius`);
      const D = rad ? String(Number(rad) * 2) : got(`diameter(?: of| is)?\\s*${N}`, `${N}\\s*(?:-\\s*)?(?:m|ft|feet|foot|meters?|metres?)\\s*(?:in\\s+)?(?:diameter|wide|across|tall)`);
      const T = got(`(?:every|takes|in|once (?:every|in))\\s*${N}\\s*(?:s|sec|min)`, `${N}\\s*(?:seconds?|minutes?|min|s)\\b`);
      if (D && T) return hit('sinusoid', { mode: 'wheel', D, T, low: got(`${N}\\s*(?:m|ft|feet|foot|meters?|metres?)\\s*(?:above|off)`), t: got(`after\\s*${N}`, `\\bt\\s*=\\s*${N}`) });
    }
    const TRIG = /\b(?:sin|cos|tan|sec|csc|cot)\b|(?<![a-wyz])(?:sin|cos|tan|sec|csc|cot)(?=[\^(xθ\s\d²³])/;
    if (TRIG.test(low) && !/deriv|differentia|dy\s*\/\s*dx|d\s*\/\s*dx|\by\s*['′]|integra|∫|\blim/.test(low)) {
      const strip2 = t.replace(/^(?:please\s+)?(?:solve(?: for x)?|verify(?: that)?|prove(?: that)?|show(?: that)?|find(?: all)?(?: solutions?)?(?: (?:to|of))?|is|test)[:\s]+(?:the\s+(?:identity|equation)[:\s]+)?/i, '').replace(/\s*(?:,|\bfor\b|\bon\b|\bfrom\b|\bwhere\b|\bin the interval\b|\bover\b|\ban identity\b|\?).*$/i, '').replace(/\.$/, '').trim();
      const sides = strip2.split('=');
      const eqOk = sides.length === 2 && sides.every((p) => p.trim() && !/[a-wyz]{3,}/i.test(p.replace(/sin|cos|tan|sec|csc|cot|sqrt|pi/gi, ' '))) && !/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*$/i.test(sides[0]);
      if (/amplitude|period\b|phase|midline|sinusoid/.test(low)) {
        const m = /(?:y|f\(x\))\s*=\s*([^,;?]+)|(?:of|for)\s+(?:the\s+(?:graph|function)\s+(?:of\s+)?)?([^,;?]*(?:sin|cos)[^,;?]*)/i.exec(t);
        const eq = (m?.[1] ?? m?.[2])?.replace(/^\s*y\s*=\s*/, '').replace(/\s+(?:and|find|state).*$/i, '').replace(/\.$/, '').trim();
        if (eq) return hit('sinusoid', { mode: 'read', eq });
      }
      if (eqOk && /x|θ|theta/i.test(strip2)) {
        if (/verify|prove|show that|identity/.test(low)) return hit('trigEq', { mode: 'id', eq: strip2 });
        // "sin x = 1/2" on its own belongs to the unit circle.
        const bare = /^\s*(?:sin|cos|tan)\s*\(?\s*(?:x|θ|theta)\s*\)?\s*$/i.test(sides[0]) && !/x|θ|theta/i.test(sides[1]);
        const span = /\b(?:from|on|between|over|interval)\b[^.?]*\d|[[(]\s*0\s*,/.test(low.slice(low.indexOf('=')));
        if (!bare || span) return hit('trigEq', { mode: 'solve', eq: strip2, c_unit: /°|degree/.test(low) ? 'deg' : 'rad' });
      }
      const one = /(sin|cos|tan)\s*(?:x|\(x\)|a)?\s*=\s*(-?\d+\s*\/\s*\d+)/i.exec(t);
      const q = /quadrant\s*(iv|i{1,3}|[1-4])\b/.exec(low)?.[1];
      if (one && q && /(sin|cos|tan)\s*\(?\s*(?:2\s*x|x\s*\/\s*2)|double|half/i.test(t)) return hit('trigEq', { mode: 'double', c_f: one[1].toLowerCase(), v: one[2].replace(/\s/g, ''), c_q: ({ i: '1', ii: '2', iii: '3', iv: '4' } as Record<string, string>)[q] ?? q });
    }
    if (/(?:sinusoid|sine wave|cosine|sinusoidal|\btides?\b)/.test(low)) {
      const [hi, lo, T] = [got(`(?:max(?:imum)?|high(?:est)?(?: tide)?)(?:\\s+(?:value|height|point|temperature))?(?:\\s+(?:is|of|at|was))?\\s*${N}`), got(`(?:min(?:imum)?|low(?:est)?(?: tide)?)(?:\\s+(?:value|height|point|temperature))?(?:\\s+(?:is|of|at|was))?\\s*${N}`), got(`period(?:\\s+(?:is|of))?\\s*${N}`, `every\\s*${N}`)];
      if (hi && lo && T) return hit('sinusoid', { mode: 'build', hi, lo, T });
    }
    if (!/simplify|evaluate|integral|deriv|limit|graph|domain|inverse/.test(low)) {
      const body = t.replace(/^(?:please\s+)?(?:solve(?: for x)?|find x)[:\s]+/i, '').replace(/[.?]\s*$/, '').trim();
      const sides = body.split('=');
      const flat = body.replace(/sqrt|cbrt/gi, '');
      const rooty = /(?:√|∛|sqrt|cbrt)\s*(?:\(?[^()=]*x|\([^=]*x)/i.test(body) || /(?:x|\))\s*\^\s*\(\s*-?\d+\s*\/\s*\d+\s*\)/.test(body);
      if (sides.length === 2 && rooty && !/[a-wyz]/i.test(flat) && sides.every((p) => p.trim())) return hit('radicalEq', { mode: 'solve', eq: body });
    }
    const pw = [...t.matchAll(/([^;,{}\n]*?\S)\s*(?:,\s*)?\b(?:if|when|for)\s+((?:-?[\d./]+\s*(?:<=|>=|<|>|≤|≥)\s*)?x\s*(?:<=|>=|<|>|≤|≥|=)\s*-?[\d./]+)/gi)];
    if (pw.length >= 2 && pw.length <= 4) {
      const clean2 = (f: string) => f.replace(/^.*?(?:f\s*\(\s*x\s*\)|y)\s*=\s*/i, '').replace(/^(?:and|,|;|:)\s*/i, '').trim();
      const boxes = Object.fromEntries(pw.flatMap((m, k) => [[`f${k + 1}`, clean2(m[1])], [`w${k + 1}`, m[2].trim()]]));
      if (Object.values(boxes).every((v) => v && !/[a-wyz]{4,}/i.test(v.replace(/sqrt|abs/gi, '')))) {
        const at0 = /f\(\s*(-?[\d.]+)\s*\)/.exec(t)?.[1];
        return hit('piecewise', { mode: at0 && !/continuous/.test(low) ? 'at' : 'join', c_n: String(pw.length), ...boxes, ...(at0 && !/continuous/.test(low) ? { x: at0 } : {}) });
      }
    }
    return null;
  },
  // Shapes from corners, congruent triangles, which sides fit, and how things vary.
  (_s, _b, _v, raw) => {
    const t = raw.replace(/[−–]/g, '-').trim();
    const low = t.toLowerCase();
    const N = '(-?\\d+(?:\\.\\d+)?)';
    const pts = [...t.matchAll(/\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g)].map((m) => `(${m[1]}, ${m[2]})`);
    const corners = (k: number) => Object.fromEntries(['p', 'q', 'r', 's'].slice(0, k).map((key, j) => [key, pts[j]]));
    if (pts.length === 4 && /quadrilateral|parallelogram|rectangle|rhombus|square|trapezoid|kite|classif|shape|what kind|vertices|area|perimeter/.test(low)) return hit('quads', { mode: 'quad', ...corners(4) });
    if (pts.length === 3 && /parallelogram/.test(low)) return hit('quads', { mode: 'fourth', ...corners(3) });
    if (pts.length === 3 && /triangle/.test(low) && !/reflect|rotat|translat|dilat|centroid|median|circumc|midsegment|orthocent/.test(low)) return hit('quads', { mode: 'tri', ...corners(3) });
    if (/≅|congruent/.test(low)) {
      const st = /\b([A-Z]{3})\s*(?:≅|is congruent to|congruent to|=~)\s*(?:△|∆|triangle)?\s*([A-Z]{3})\b/i.exec(t);
      const eqs = [...t.matchAll(/((?:m?∠|angle\s*)?\b[A-Z]{1,3})\s*=\s*([^,;=]*?)(?=\s*(?:,|;|\band\b|\bfind\b|\.\s|\.?$))/g)].filter((m) => /\d|x/.test(m[2]));
      if (st) return hit('congruence', { mode: 'parts', st: `${st[1].toUpperCase()} ≅ ${st[2].toUpperCase()}`, p: eqs[0] ? `${eqs[0][1]} = ${eqs[0][2].trim()}` : '', q: eqs[1] ? `${eqs[1][1]} = ${eqs[1][2].trim()}` : '' });
    }
    const marks = [...t.matchAll(/(?:∠\s*|angle\s+)?\b([A-C]{1,2})\s*=\s*(?:∠\s*|angle\s+)?([D-F]{1,2})\b/g)];
    if (marks.length > 1) return hit('congruence', { mode: 'rule', s: marks.map((m) => (m[1].length === 1 ? `∠${m[1]} = ∠${m[2]}` : `${m[1]} = ${m[2]}`)).join(', ') });
    if (/third side/.test(low) && /range|possible|could|can|between|how long|what lengths|values/.test(low) && !/right triangle|hypotenuse|\bangle|°/.test(low)) {
      const v = low.match(/\d+(?:\.\d+)?/g) ?? [];
      if (v.length === 2) return hit('triInequality', { mode: 'third', a: v[0], b: v[1] });
    }
    if (/(?:can|could|do|will|does|is it possible).*(?:make|form|be|sides of).*triangle|triangle inequality/.test(low) && !/right triangle/.test(low)) {
      const v = low.match(/\d+(?:\.\d+)?/g) ?? [];
      if (v.length === 3) return hit('triInequality', { mode: 'can', a: v[0], b: v[1], c: v[2] });
      if (v.length === 2 && /inequality/.test(low)) return hit('triInequality', { mode: 'third', a: v[0], b: v[1] });
    }
    const vary = /\b([a-z])\s+(?:varies|is)\s+(directly|inversely|jointly)?\s*(?:proportional\s+)?(?:with|as|to)\s+(?:the\s+)?(square root of|square of|cube of)?\s*([a-z])(²|³|\^2|\^3)?(?:\s*(squared|cubed))?(?:\s+and\s+(inversely)?\s*(?:with|as|to)?\s*(?:the\s+)?(square of)?\s*([a-z])(²|\^2)?(?:\s*(squared))?)?/.exec(low);
    if (vary && (vary[2] || /proportional/.test(vary[0]) || /varies/.test(vary[0]))) {
      const [, z, how, pre, x, sup, post, inv, pre2, y, sup2, post2] = vary;
      const val = (l: string) => [...low.replace(vary[0], ' ').matchAll(new RegExp(`\\b${l}\\s*(?:=|is|equals)\\s*${N}`, 'g'))].map((m) => m[1]);
      const [zs, xs] = [val(z), val(x)];
      if (y) {
        const ys = val(y);
        const sq = !!(pre2 || sup2 || post2);
        return hit('variation', { mode: 'joint', c_form: `${inv ? 'x/y' : 'xy'}${sq ? '2' : ''}`, x1: xs[0] ?? '', y1: ys[0] ?? '', z1: zs[0] ?? '', x2: xs[1] ?? '', y2: ys[1] ?? '', z2: zs[1] ?? '' });
      }
      const c_pow = pre === 'square root of' ? 'r' : pre === 'cube of' || /3|³/.test(sup ?? '') || post === 'cubed' ? '3' : pre || sup || post ? '2' : '1';
      return hit('variation', { mode: how === 'inversely' ? 'inverse' : 'direct', c_pow, x1: xs[0] ?? '', y1: zs[0] ?? '', x2: xs[1] ?? '', y2: zs[1] ?? '' });
    }
    return null;
  },
  // Intervals, tests and chi-square.
  (s, _b, _v, raw) => {
    const t = raw.toLowerCase().replace(/[−–]/g, '-').replace(/,(?=\d{3}\b)/g, '');
    const N = '(\\d+(?:\\.\\d+)?)';
    const got = (...res: string[]) => { for (const r of res) { const m = new RegExp(r).exec(t); if (m) return m[1]; } return ''; };
    if (/chi-?\s?squared?|χ²|goodness of fit/.test(t)) {
      const ratio = /(\d+(?:\s*:\s*\d+){1,5})/.exec(t)?.[1].replace(/\s/g, '') ?? '';
      const lists = [...t.replace(/\d+(?:\s*:\s*\d+)+/g, ' ').matchAll(/(\d+(?:\.\d+)?(?:\s*(?:,|and)+\s*\d+(?:\.\d+)?)+)/g)].map((m) => m[1].replace(/\s*(?:,\s*and|and)\s*/g, ', '));
      if (!lists[0]) return null;
      return hit('chiSquare', { mode: 'fit', o: lists[0], e: ratio || (lists[1] ?? '') });
    }
    const conf = got(`${N}\\s*%\\s*(?:confidence|sure|confident|ci\\b)`, `confidence(?: level)?(?: of)?\\s*${N}\\s*%`);
    const of = /(\d+)\s*(?:out of|of(?: the)?)\s*(\d+)/.exec(t);
    const [m, sd, n] = [got(`(?:mean|average)(?:\\s+(?:is|of|was))?\\s*=?\\s*${N}`, `x̄\\s*=\\s*${N}`), got(`(?:standard deviation|\\bsd|\\bs\\b|sigma|σ)(?:\\s+(?:is|of|was))?\\s*=?\\s*${N}`), got(`\\bn\\s*=\\s*${N}`, `sample(?: size)?(?: of)?\\s*${N}`, `${N}\\s+(?:people|students|samples?|patients|adults|voters|items)`)];
    if (/sample size|how many (?:people|should|do i|do you|need)/.test(t) && /margin|within/.test(t)) {
      const E = /(?:margin of error|margin|within)(?:\s+(?:is|of|to))?\s*(\d+(?:\.\d+)?\s*%?)/.exec(t)?.[1].replace(/\s/g, '') ?? '';
      if (E) return hit('confidence', { mode: 'size', C: conf || '95', E, s: sd, c_for: sd ? 'm' : 'p' });
    }
    if (/confidence interval|\bci\b|confident/.test(t)) {
      if (of && Number(of[1]) <= Number(of[2])) return hit('confidence', { mode: 'prop', x: of[1], n: of[2], C: conf || '95' });
      if (m && sd && n) return hit('confidence', { mode: 'mean', m, s: sd, n, C: conf || '95', c_sd: /σ|sigma|population (?:sd|standard deviation)|known/.test(t) ? 'o' : 's' });
      return null;
    }
    if (/hypothesis|\btest(?:ing)?\s+(?:if|whether|the claim|h0|h₀)|significan(?:t|ce)|p-?value/.test(t)) {
      const c_tail = /more than|greater|higher|increase|over|above|>/.test(t) ? 'gt' : /less than|lower|decrease|fewer|below|</.test(t) ? 'lt' : 'ne';
      const al = got(`(?:α|alpha|significance(?: level)?|level)(?:\\s+(?:is|of))?\\s*=?\\s*(0?\\.\\d+)`);
      const p0 = got(`(?:claims?|claimed|p\\s*=|p0\\s*=|p₀\\s*=|proportion (?:is|of)|against|than)\\s*(?:that\\s*)?(\\d*\\.?\\d+\\s*%?)`).replace(/\s/g, '');
      const m0 = got(`(?:μ|mu|claimed mean|claims? (?:the )?(?:mean|average))(?:\\s+(?:is|of))?\\s*=?\\s*${N}`, `(?:against|than|from)\\s*(?:a mean of\\s*)?${N}`);
      if (of && p0) return hit('hypothesis', { mode: 'prop', x: of[1], n: of[2], p0, c_tail, al });
      const mean = got(`(?:sample mean|x̄)(?:\\s+(?:is|of|was))?\\s*=?\\s*${N}`) || m;
      if (mean && sd && n && m0) return hit('hypothesis', { mode: 'mean', m: mean, s: sd, n, m0, c_tail, al, c_sd: /σ|sigma|population (?:sd|standard deviation)|known/.test(t) ? 'o' : 's' });
    }
    void s;
    return null;
  },
  // Counting, spread and distributions.
  (s, body) => {
    const np1 = /^(?:what is\s+)?(\d+)\s*([pc])\s*(\d+)\??$/.exec(s.trim()) ?? /^(?:what is\s+)?n?([pc])\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)\??$/.exec(s.trim());
    if (np1) {
      const [order, n, r] = /[pc]/.test(np1[1]) ? [np1[1], np1[2], np1[3]] : [np1[2], np1[1], np1[3]];
      return hit('counting', { mode: 'pick', c_order: order === 'p' ? 'yes' : 'no', c_again: 'no', n, r });
    }
    const ch = /(\d+)\s+choose\s+(\d+)(?!\s*(?:times|plus|minus|over|divided|[*×+/÷^·-]|\d))/.exec(s);
    if (ch) return hit('counting', { mode: 'pick', c_order: 'no', c_again: 'no', n: ch[1], r: ch[2] });
    const word = /(?:letters|arrange(?:ments)?)\b.*?\b(?:in|of)\s+(?:the\s+word\s+)?["“']?([A-Z]{3,})["”']?\??$/.exec(body);
    if (word) return hit('counting', { mode: 'word', word: word[1] });
    const bin = /^(?:expand\s+)?\(([^()]+)\)\s*\^\s*([3-9]|1\d)$/i.exec(body);
    if (bin && /expand|binomial/.test(s) && /[a-z]/i.test(bin[1])) return hit('counting', { mode: 'binom', base: bin[1], pow: bin[2] });

    const nums = body.match(/-?\d+(?:\.\d+)?/g) ?? [];
    if (/box (and whisker )?plot|five[- ]number|quartile|\biqr\b|interquartile|outlier/.test(s) && nums.length >= 4) return hit('spread', { mode: 'box', list: nums.join(', ') });
    if (/standard deviation|variance/.test(s) && !/(?:mean|average)\s*(?:is|of|=)?\s*-?\d+(?:\.\d+)?(?!\d|\.\d|\s*,\s*-?\d)|normal|z-?score/.test(s) && nums.length >= 3) return hit('spread', { mode: 'sd', c_sd: /population|\beveryone\b/.test(s) ? 'p' : 's', list: nums.join(', ') });
    const m = near(s, /mean|average|μ/, null);
    const sd = near(s, /standard deviation|std\.? ?dev\.?|\bsd\b|σ/, null);
    // Just the z-score is a one-line formula. How much of the curve is past it is this tool's.
    if (m && sd && !GIVEN_Z.test(s) && !wantsZ(s) && /normal|z-?score|above|below|between|more than|less than|over|under|top|percentile|bell/.test(s)) {
      const rest = s.replace(/(mean|average|μ)[^\d-]*-?[\d.,]+/, '').replace(/(standard deviation|std\.? ?dev\.?|\bsd\b|σ)[^\d-]*[\d.]+/, '');
      const top = /top\s+(\d[\d.]*)\s*(?:%|percent)/.exec(rest);
      if (top) return hit('distributions', { mode: 'inv', c_tail: 'top', m, s: sd, p: top[1] });
      const bt = /between\s+(-?[\d.]+)\s+and\s+(-?[\d.]+)/.exec(rest);
      if (bt) return hit('distributions', { mode: 'area', c_side: 'between', m, s: sd, x: bt[1], y: bt[2] });
      const x = /-?\d+(?:\.\d+)?/.exec(rest)?.[0] ?? '';
      return hit('distributions', { mode: 'area', c_side: /above|more|over|greater|at least/.test(rest) ? 'above' : 'below', m, s: sd, x });
    }
    if (/binomial/.test(s) && !/theorem|expan/.test(s)) {
      const [n, p, k] = [near(s, /\bn/, /trials|tries/), near(s, /\bp/, null), near(s, /exactly|at least|at most|\bk|\bx/, /success/)];
      if (n && p) return hit('distributions', { mode: 'bin', c_how: /at least/.test(s) ? 'ge' : /at most/.test(s) ? 'le' : 'eq', n, p, k });
    }
    const pa = /p\(a\)\s*=\s*([\d./]+%?)/.exec(s);
    const pb = /p\(b\)\s*=\s*([\d./]+%?)/.exec(s);
    if (pa && pb) {
      const both = /p\(a\s*(?:and|∩|&)\s*b\)\s*=\s*([\d./]+%?)/.exec(s);
      return hit('probability', { mode: 'two', c_rel: both ? 'and' : /exclusive|disjoint/.test(s) ? 'ex' : 'ind', a: pa[1], b: pb[1], ...(both ? { ab: both[1] } : {}) });
    }
    return null;
  },

  // Unit conversions, significant figures and scientific notation.
  (s, _b, _v, raw) => {
    const c = /^(?:please\s+)?(?:convert|change|turn)?\s*(-?[\d,]*\.?\d+(?:e-?\d+)?)\s*([a-zµ°][a-zµ°²³^\d·*/ ]*?)\s+(?:to|into|in)\s+([a-zµ°][a-zµ°²³^\d·*/]*)$/i.exec(raw.replace(/[?.]\s*$/, '').trim()) ?? /^how many\s+([a-zµ°²³^\d/]+)\s+(?:are |is )?(?:there )?in\s+(-?[\d,]*\.?\d+)\s*([a-zµ°²³^\d/]+)$/i.exec(raw.replace(/[?.]\s*$/, '').trim());
    if (c) {
      const [v, a, b] = /^how many/i.test(raw) ? [c[2], c[3], c[1]] : [c[1], c[2], c[3]];
      const [from, to] = [unitName(a), unitName(b)].map((u) => (/^[cf]$/i.test(u) && /°|deg|temp|celsius|fahrenheit/.test(s) ? `°${u.toUpperCase()}` : u));
      if (canConvert(from, to)) return hit('sigfigs', { mode: 'conv', v: clean(v), from, to });
    }
    const N = '(-?[\\d,]*\\.?\\d+\\.?(?:\\s*[x×*]\\s*10\\s*\\^\\s*\\(?-?\\d+\\)?)?)';
    if (/sig(?:nificant)?\.?\s*(?:fig|digit)/.test(s)) {
      const round = new RegExp(`round\\s+${N}\\s+to\\s+(\\d+)\\s*sig`).exec(s);
      if (round) return hit('sigfigs', { mode: 'sig', x: round[1], k: round[2] });
      const x = new RegExp(`(?:in|of|does|for)\\s+(?:the number\\s+)?${N}`).exec(s);
      if (x) return hit('sigfigs', { mode: 'sig', x: x[1] });
    }
    const sc = /scientific notation|standard form/.test(s) && new RegExp(`(?:^|\\s)${N}\\s+(?:in|to|into|from|out of)\\s+(?:scientific|standard)`).exec(s);
    // "3.2e5 in standard form", "3.2 x 10^5 as an ordinary number".
    const plainNo = /\b(?:standard form|standard notation|ordinary number|decimal form|regular number)\b/.test(s) && /(-?\d+(?:\.\d+)?(?:e[-+]?\d+|\s*[x×*]\s*10\s*\^\s*\(?-?\d+\)?))/.exec(s);
    if (plainNo) return hit('sigfigs', { mode: 'sci', s: plainNo[1].replace(/e\+?(-?\d+)/, ' x 10^$1') });
    return sc ? hit('sigfigs', { mode: 'sci', s: sc[1].trim() }) : null;
  },

  // Vectors.
  (s, _b, _v, raw) => {
    const V = '([(<⟨][^()<>⟨⟩]*,[^()<>⟨⟩]*[)>⟩])';
    if (/dot product|cross product|angle between/.test(s)) {
      const m = new RegExp(`${V}.*?${V}`).exec(raw);
      if (m) return hit('vectors', { mode: 'dot', a: m[1], b: m[2] });
    }
    if (/component/.test(s)) {
      const m = /(\d[\d.,]*)\s*[a-z/²^\s]*?\s*(?:at|@|directed|pointing|acting)[^\d-]*(-?\d[\d.]*)\s*(?:°|deg)/i.exec(raw);
      if (m) return hit('vectors', { mode: 'parts', c_from: 'polar', m: clean(m[1]), t: m[2] });
    }
    if (/magnitude|direction/.test(s) && /vector|<|⟨|components?/.test(s)) {
      const m = /[(<⟨]\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*[)>⟩]/.exec(raw.replace(/[−–]/g, '-'));
      if (m) return hit('vectors', { mode: 'parts', c_from: 'xy', x: m[1], y: m[2] });
    }
    if (/vector|resultant|displacement|then/.test(s)) {
      const dir = '(?:north|south|east|west)';
      const legs = [...raw.matchAll(new RegExp(`\\d[\\d.]*\\s*[a-z/]*\\s+(?:(?:at\\s+)?\\d[\\d.]*\\s*(?:°|deg(?:rees)?)\\s*${dir} of ${dir}|(?:due\\s+)?${dir}|at\\s+-?\\d[\\d.]*\\s*(?:°|deg(?:rees)?))`, 'gi'))].map((m) => m[0]);
      if (legs.length > 1) return hit('vectors', { mode: 'add', vs: legs.join(', ') });
    }
    return null;
  },

  // Capacitors, then charges.
  (s, _b, _v, raw) => {
    if (!/capacit/.test(s) || /time constant|\brc\b|\d\s*(?:k?Ω|k?ω|k?ohm)/.test(s)) return null;
    const caps = amounts(raw).filter((a) => ['µF', 'nF', 'pF', 'F'].includes(a.u));
    // "Three 6 µF capacitors": the same one, three times.
    const same = /\b(two|2|three|3|four|4)\s+(?:identical\s+|equal\s+)?\d/.exec(s)?.[1];
    if (same && caps.length === 1) while (caps.length < ({ two: 2, three: 3, four: 4 }[same] ?? Number(same))) caps.push(caps[0]);
    if (/series|parallel/.test(s) && !/plate/.test(s) && caps.length > 1) {
      const got: Inputs = {};
      caps.slice(0, 4).forEach((a, j) => { got[`C${j + 1}`] = a.v; got[`C${j + 1}U`] = a.u; });
      return hit('capacitors', { mode: 'join', c_join: /parallel/.test(s) ? 'parallel' : 'series', ...got, ...fill(raw, { V: ['V', 'mV', 'kV'] }).got });
    }
    if (/plate/.test(s)) { const f = fill(raw, { A: ['cm^2', 'm^2', 'mm^2'], d: ['mm', 'µm', 'cm', 'm'], Cp: ['pF', 'nF', 'µF'], V: ['V', 'kV'] }); return hit('capacitors', { mode: 'plates', find: finding(f, ['Cp', 'd', 'A']), ...f.got }); }
    const f = fill(raw, { C: ['µF', 'nF', 'pF', 'F'], V: ['V', 'mV', 'kV'], Q: ['µC', 'nC', 'C', 'mC', 'pC'] });
    // The energy it holds is a formula: this tool leads with the charge.
    if (/\benergy\b/.test(s) && f.got.C && f.got.V && !f.got.Q) return null;
    return Object.keys(f.got).length ? hit('capacitors', { mode: 'charge', find: finding(f, ['Q', 'V', 'C']), ...f.got }) : null;
  },
  (s, _b, _v, raw) => {
    const Q = ['µC', 'nC', 'C', 'mC', 'pC'];
    const charges = amounts(raw).filter((a) => Q.includes(a.u));
    if (!charges.length || /warm|heat|melt|temperature|current|amp|battery|circuit|magnet|tesla|\d\s*t\b/.test(s)) return null;
    if (/potential|voltage/.test(s)) { const f = fill(raw, { Q, r: ['m', 'cm', 'mm'], q: Q, V: ['V', 'kV'] }); return hit('capacitors', { mode: 'pot', find: finding({ missing: f.missing.filter((k) => k !== 'q') }, ['V', 'r']), ...f.got }); }
    if (/field/.test(s)) {
      if (/\d\s*(?:n\/c|v\/m)/.test(s)) { const f = fill(raw, { q: Q, E: ['N/C', 'kV/m', 'V/m'], m: ['g', 'mg', 'kg'] }); return hit('electrostatics', { mode: 'uniform', find: 'F', ...f.got }); }
      if (charges.length === 1) { const f = fill(raw, { Q, r: ['m', 'cm', 'mm'] }); return hit('electrostatics', { mode: 'field', find: 'E', ...f.got }); }
      return null;
    }
    // "3 L of air at 25 C, warmed to 100 C" is about temperature.
    if (!/charge|coulomb|force|electr|repel|attract/.test(s) && /°|temperature|volume|pressure|\bgas\b|\bair\b|heat|water|warm|cool|\batm\b/.test(s)) return null;
    if (charges.length === 1 && /each|both|identical|equal/.test(s)) charges.push(charges[0]);
    if (charges.length === 2 || /coulomb.?s law/.test(s)) { const f = fill(/each|both|identical|equal/.test(s) ? `${raw} ${charges[0].v} ${charges[0].u}` : raw, { q1: Q, q2: Q, r: ['m', 'cm', 'mm'], F: ['N', 'mN', 'µN'] }); return hit('electrostatics', { mode: 'force', find: finding(f, ['F', 'r', 'q1']), ...f.got }); }
    return null;
  },

  // Electricity bills, circuits, then RC.
  (s, _b, _v, raw) => {
    if (/kwh|kilowatt.?hour/.test(s) && /cost|price|bill|pay/.test(s)) {
      const f = fill(raw, { W: ['W', 'kW'] });
      const [h, d] = [/(\d[\d.]*)\s*(?:hours?|hrs?|h)\b/.exec(s)?.[1] ?? '', /(\d+)\s*days/.exec(s)?.[1] ?? (/\b(?:day|daily|week|month|year)/.test(s) ? '' : '1')];
      const cents = /(\d[\d.]*)\s*(?:¢|cents)/.exec(s)?.[1];
      return hit('circuits', { mode: 'bill', ...f.got, h, d, p: cents ? String(Number(cents) / 100) : (/\$\s?(\d*\.?\d+)/.exec(s)?.[1] ?? /(\d*\.\d+)\s*(?:per|a|\/)\s*kwh/.exec(s)?.[1] ?? '') });
    }
    const ohms = amounts(raw).filter((a) => ['Ω', 'kΩ', 'MΩ'].includes(a.u));
    const V = ['V', 'mV', 'kV'];
    if (/capacitor|time constant|\brc\b/.test(s) && (ohms.length === 1 || /time constant/.test(s))) {
      const f = fill(raw, { R: ['Ω', 'kΩ', 'MΩ'], C: ['µF', 'nF', 'pF', 'F'], t: ['s', 'ms', 'min'], V0: V });
      if (/time constant/.test(s) && f.missing.includes('t')) return hit('rc', { mode: 'tau', find: 'tau', ...f.got });
      return f.missing.length < 3 ? hit('rc', { mode: 'time', find: f.missing.includes('t') ? 't' : 'Vc', c_way: /discharg|empt|drain/.test(s) ? 'down' : 'up', ...f.got }) : null;
    }
    const net = /^[\d.\s+()|kKM]+$/.test(raw.replace(/ohms?|Ω/gi, '').trim()) && /\|\|/.test(raw);
    if (net) return hit('circuits', { mode: 'net', net: raw.trim() });
    // "Three 10 ohm resistors in series".
    const alike = /\b(two|three|four|five|six|[2-9])\s+(?:identical\s+|equal\s+)?\d[\d.]*[\s-]*(?:k?ω|k?ohms?|kiloohms?|kilohms?)\s+resistors/.exec(s);
    if (alike && ohms.length === 1 && /series|parallel/.test(s) && !(/series/.test(s) && /parallel/.test(s))) {
      const many = Number(alike[1]) || ['two', 'three', 'four', 'five', 'six'].indexOf(alike[1]) + 2;
      return hit('circuits', { mode: 'net', net: Array(many).fill(`${ohms[0].v}${ohms[0].u === 'kΩ' ? 'k' : ''}`).join(/parallel/.test(s) ? ' || ' : ' + '), ...fill(raw, { Vb: V }).got });
    }
    if (ohms.length > 1 && /series|parallel/.test(s) && !(/series/.test(s) && /parallel/.test(s))) {
      const scale: Record<string, string> = { Ω: '', kΩ: 'k', MΩ: 'M' };
      const vb = fill(raw, { Vb: V });
      return hit('circuits', { mode: 'net', net: ohms.map((o) => `${o.v}${scale[o.u]}`).join(/parallel/.test(s) ? ' || ' : ' + '), ...vb.got });
    }
    if (/magnet|coil|field|flux|transformer|capacit|charge|photo|electron|\bbar\b|\brod\b|turns/.test(s)) return null;
    const f = fill(raw, { V, I: ['A', 'mA'], R: ['Ω', 'kΩ', 'MΩ'], P: ['W', 'mW', 'kW'] });
    // Two electrical amounts, and something that says it's a circuit.
    return f.missing.length === 2 && (ohms.length || /current|voltage|resist|amp|ohm|volt|battery|circuit|bulb|\bpower\b/.test(s)) ? hit('circuits', { mode: 'ohm', ...f.got }) : null;
  },

  // Induction before magnetism: both talk about coils and fields.
  (s, _b, _v, raw) => {
    const T = ['T', 'mT', 'µT'];
    if (/transformer/.test(s)) {
      const turns = [...raw.matchAll(/(\d[\d,]*)\s*(?:turns|loops|windings|on the|in the|primary|secondary)/gi)].map((m) => clean(m[1]));
      const f = fill(raw, { Vp: ['V', 'kV'], Ip: ['A', 'mA'] });
      return hit('induction', { mode: 'trans', find: 'Vs', Np: turns[0] ?? '', Ns: turns[1] ?? '', ...f.got });
    }
    const f = fill(raw, { B1: T, B2: T, Ar: ['cm^2', 'm^2'], t: ['s', 'ms'], R: ['Ω', 'kΩ'] });
    if (/induc|emf|faraday/.test(s) && /chang|increas|decreas|from|drops|falls|rises/.test(s) && !f.missing.includes('Ar')) return hit('induction', { mode: 'faraday', find: 'E', N: /(\d+)[\s-]*(?:turns?|loops?)/.exec(s)?.[1] ?? '', ...f.got, ...(f.missing.includes('B2') && f.got.B1 ? (/(?:to|falls to|drops to)\s*(?:0|zero)/.test(s) ? { B2: '0' } : { B1: '0', B2: f.got.B1, B2U: f.got.B1U }) : {}) });
    if (/\b(bar|rod|wire)\b/.test(s) && /emf|induced|voltage/.test(s) && /\bt\b|tesla/.test(s)) return hit('induction', { mode: 'bar', find: 'Em', ...fill(raw, { B: T, L: ['m', 'cm', 'mm'], v: ['m/s', 'km/h'], R: ['Ω', 'kΩ'] }).got });
    if (/magnetic flux|\bflux\b/.test(s) && f.got.B1) return hit('induction', { mode: 'flux', find: 'Phi', ...fill(raw, { B: T, Ar: ['cm^2', 'm^2'], th: ['°'] }).got });
    return null;
  },
  (s, _b, _v, raw) => {
    const T = ['T', 'mT', 'µT'];
    if (!/magnet|solenoid|tesla|\d\s*[mµ]?t\b/.test(s)) return null;
    const what = /electron/.test(s) ? 'electron' : /proton/.test(s) ? 'proton' : /alpha/.test(s) ? 'alpha' : '';
    if (what && /radius|circle|circular|path|orbit/.test(s)) return hit('magnetism', { mode: 'circle', find: 'r', c_what: what, ...fill(raw, { v: ['m/s', 'km/s'], B: T, r: ['m', 'cm', 'mm'] }).got });
    if (/solenoid/.test(s)) return hit('magnetism', { mode: 'field', find: 'Bm', c_shape: 'solenoid', N: /(\d[\d,]*)[\s-]*(?:turns?|loops?)/.exec(s)?.[1]?.replace(/,/g, '') ?? '', ...fill(raw, { I: ['A', 'mA'], Lc: ['m', 'cm', 'mm'] }).got });
    if (/\d\s*[a-zµ]*c\b/.test(s) && /m\/s/.test(s)) return hit('magnetism', { mode: 'force', find: 'F', ...fill(raw, { qs: ['µC', 'nC', 'C', 'mC', 'pC'], v: ['m/s', 'km/s'], B: T, th: ['°'] }).got });
    if (/wire/.test(s)) {
      const f = fill(raw, { B: T, I: ['A', 'mA', 'µA'], L: ['m', 'cm', 'mm'], th: ['°'], F: ['N', 'mN'] });
      if (/force/.test(s) && !f.missing.includes('B')) return hit('magnetism', { mode: 'wire', find: 'F', ...f.got });
      if (/field/.test(s) && f.missing.includes('B') && f.got.I) return hit('magnetism', { mode: 'field', find: 'Bm', c_shape: 'wire', BmU: 'µT', I: f.got.I, IU: f.got.IU, r: f.got.L ?? '', rU: f.got.LU ?? 'm' });
    }
    return null;
  },

  // Light as a wave, then rays, then waves and sound.
  (s, _b, _v, raw) => {
    const L = ['nm', 'µm'];
    const m = /(\d)(?:st|nd|rd|th)[\s-]*order/.exec(s)?.[1] ?? /\b(first|second|third|fourth)\b/.exec(s)?.[1];
    const ord = m ? ({ first: '1', second: '2', third: '3', fourth: '4' }[m] ?? m) : '';
    const dark = /dark|minim/.test(s) ? 'dark' : 'bright';
    if (/thin film|soap (?:film|bubble)|oil (?:film|slick)|coating/.test(s)) return hit('interference', { mode: 'film', find: 't', c_glow: /dark|no reflect|anti|destructive|minimi[sz]e/.test(s) ? 'dark' : 'bright', c_flip: /coating|glass/.test(s) ? 'same' : 'one', ...fill(raw, { lam: L }).got, n: /(?:n\s*=|index(?: of refraction)?(?: of| is)?)\s*(\d\.\d+)/.exec(s)?.[1] ?? '' });
    if (/grating|lines (?:per|\/)\s*(?:mm|cm)/.test(s)) {
      const cm = /(\d[\d,]*)\s*(?:lines|slits)\s*(?:per|\/)\s*cm/.exec(s);
      return hit('interference', { mode: 'grating', find: 'th', ...fill(raw, { lam: L }).got, N: cm ? String(Number(clean(cm[1])) / 10) : clean(/(\d[\d,]*)\s*(?:lines|slits)/.exec(s)?.[1]), m: ord });
    }
    if (/double[- ]slit|two slits|young.?s|slits/.test(s)) return hit('interference', { mode: 'double', find: 'y', c_dark: dark, ...fill(raw, { lam: L, d: ['mm', 'µm'], L: ['m', 'cm'] }).got, m: dark === 'dark' && ord ? String(Number(ord) - 1) : ord });
    if (/single[- ]slit/.test(s)) return hit('interference', { mode: 'single', find: 'y', ...fill(raw, { lam: L, a: ['mm', 'µm'], L: ['m', 'cm'] }).got, m: ord });
    return null;
  },
  (s, _b, _v, raw) => {
    const MAT = /(air|water|glass|diamond)/g;
    const mats = [...s.matchAll(MAT)].map((m) => m[1]);
    const LEN = ['cm', 'm', 'mm'];
    if (/critical angle|total internal/.test(s) && mats.length) return hit('optics', { mode: 'crit', find: 'tc', c_m1: mats[0], c_m2: mats[1] ?? 'air' });
    if (/refract|snell|bend/.test(s) && /light|ray|laser|snell|refract/.test(s)) {
      const t = fill(raw, { t1: ['°'] }).got.t1;
      const ns = [...s.matchAll(/n_?[₁₂12]?\s*=\s*(\d(?:\.\d+)?)/g)].map((m) => m[1]);
      if (t && mats.length > 1) return hit('optics', { mode: 'bend', find: 't2', t1: t, c_m1: mats[0], c_m2: mats[1] });
      if (t && ns.length > 1) return hit('optics', { mode: 'bend', find: 't2', t1: t, c_m1: 'other', c_m2: 'other', n1: ns[0], n2: ns[1] });
    }
    const kind = /(converging|convex|biconvex|magnifying).{0,12}(lens|glass)/.test(s) ? 'converging' : /(diverging|concave).{0,8}lens/.test(s) ? 'diverging' : /(concave|converging|shaving|makeup).{0,8}mirror/.test(s) ? 'concave' : /(convex|diverging).{0,8}mirror/.test(s) ? 'convex' : /\b(?:lens|mirror)\b/.test(s) && /focal|image/.test(s) && !/plane|flat/.test(s) ? (/mirror/.test(s) ? 'concave' : 'converging') : '';
    if (!kind) return null;
    const len = '(-?\\d[\\d.]*)\\s*(cm|mm|m)\\b';
    const get = (re: string): [string, string] => { const m = new RegExp(re, 'i').exec(raw); return m ? [m[1], m[2]] : ['', 'cm']; };
    const f = get(`(?:focal length|\\bf\\b)\\D{0,14}${len}`)[0] ? get(`(?:focal length|\\bf\\b)\\D{0,14}${len}`) : get(`${len}[\\s-]*focal`);
    const tall = get(`${len}[\\s-]*(?:tall|high)`);
    const rest = amounts(raw).filter((a) => LEN.includes(a.u) && !(a.v === f[0] && a.u === f[1]) && !(a.v === tall[0] && a.u === tall[1]));
    return hit('optics', { mode: 'lens', find: f[0] || rest.length < 2 ? 'di' : 'f', c_kind: kind, f: f[0].replace('-', ''), fU: f[1], do: rest[0]?.v ?? '', doU: rest[0]?.u ?? 'cm', ho: tall[0], hoU: tall[1], ...(!f[0] && rest[1] ? { di: rest[1].v, diU: rest[1].u } : {}) });
  },
  (s, _b, _v, raw) => {
    const F = ['Hz', 'kHz', 'MHz', 'GHz'];
    const hz = amounts(raw).filter((a) => F.includes(a.u));
    if (/beats?\b|beat frequency/.test(s) && hz.length === 2) return hit('sound', { mode: 'beats', f1: hz[0].v, f1U: hz[0].u, f2: hz[1].v, f2U: hz[1].u });
    if (/decibel|\bdb\b|loudness|intensity level/.test(s)) {
      const db = /(-?\d[\d.]*)\s*(?:db|decibels)/.exec(s)?.[1];
      const w = /(\d[\d.]*)\s*(?:[x×*]\s*10\s*\^?\s*\(?([-−⁻]?[\d⁰¹²³⁴⁵⁶⁷⁸⁹]+)\)?|e(-?\d+))?\s*w\/m/i.exec(raw);
      if (db) return hit('sound', { mode: 'loud', find: 'I', β: db });
      if (w) return hit('sound', { mode: 'loud', find: 'β', I: `${w[1]}${w[2] || w[3] ? `e${(w[2] ?? w[3]).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).replace(/[−⁻]/, '-')}` : ''}` });
      const f = fill(raw, { P: ['W', 'mW'], r: ['m', 'cm'] });
      return f.got.P ? hit('sound', { mode: 'loud', find: 'β', ...f.got }) : null;
    }
    if (hz.length && /doppler|siren|horn|ambulance|train|whistle/.test(s) && /toward|away|approach|reced|leav/.test(s)) return hit('sound', { mode: 'doppler', find: 'fo', ...fill(raw, { f0: ['Hz', 'kHz'], vs: ['m/s', 'km/h', 'mph'] }).got, c_src: /away|reced|leav/.test(s) ? 'away' : 'toward' });
    if (/harmonic|fundamental|standing wave|\bpipe\b|lowest note|resonan/.test(s)) {
      const kind = /closed|one end|stopped/.test(s) ? 'closed' : /pipe|tube|organ|flute/.test(s) ? 'open' : 'string';
      const n = /(\d+)(?:st|nd|rd|th)\s+harmonic/.exec(s)?.[1] ?? { second: '2', third: '3', fourth: '4', fifth: '5' }[/(second|third|fourth|fifth)\s+harmonic/.exec(s)?.[1] ?? ''] ?? '';
      const f = fill(raw, { L: ['m', 'cm'], fn: ['Hz', 'kHz'], [kind === 'string' ? 'vs' : 'va']: ['m/s'] });
      // Only the lowest note, and a higher one asked for: no length to find.
      if (f.got.fn && !f.got.L && !f.got.vs && !f.got.va && !/long|length/.test(s)) return null;
      return f.got.L || f.got.fn ? hit('waves', { mode: 'stand', find: f.got.L ? (f.got.fn && kind === 'string' ? 'vs' : 'fn') : 'L', c_in: kind, n, ...f.got }) : null;
    }
    if (/string|rope|wire/.test(s) && /tension/.test(s) && /wave|speed/.test(s) && !/\dk?g\s*\/\s*m\b|\sk?g\s*\/\s*m\b/.test(s)) { const f = fill(raw, { FT: ['N'], m: ['g', 'kg'], L: ['m', 'cm'], v: ['m/s'] }); return hit('waves', { mode: 'string', find: finding(f, ['v', 'FT', 'm']), ...f.got }); }
    if (/wave|frequency|light|radio|sound/.test(s) && !/photon|energy|electron|circuit|period of|pendulum|spring/.test(s)) {
      const f = fill(raw, { f: F, v: ['m/s', 'km/s'], lam: ['nm', 'm', 'cm', 'mm', 'km'] });
      if (f.missing.length > 2 || (!f.got.f && !f.got.lam) || !/wavelength|frequency|speed|wave/.test(s)) return null;
      // Light's speed doesn't have to be given.
      if (f.missing.length === 2 && /light|radio|laser|microwave|x-ray|wifi/.test(s)) return hit('waves', { mode: 'wave', find: f.got.f ? 'lam' : 'f', ...f.got, v: '300000', vU: 'km/s' });
      // Nor does sound's, in ordinary air, unless it's somewhere else.
      if (f.missing.length === 2 && /sound|\bnote\b|tuning fork/.test(s) && !/water|steel|metal|iron|helium|rail|sonar|ultrasound|tissue|°/.test(s)) return hit('waves', { mode: 'wave', find: f.got.f ? 'lam' : 'f', ...f.got, v: '343', vU: 'm/s' });
      return f.missing.length === 1 ? hit('waves', { mode: 'wave', find: finding(f, ['v', 'f', 'lam']), ...f.got }) : null;
    }
    return null;
  },

  // Heat, gases doing work, and quantum basics.
  (s, _b, _v, raw0) => {
    if (!/heat|melt|boil|steam|freez|evaporat|warm|cool|calorimet|entropy|engine|carnot|\bgas|\brms|molecule|internal energy|temperature/.test(s)) return null;
    // "20 C", "20 degrees celsius" and plain "20°" are all temperatures here.
    const raw = raw0.replace(/(\d)\s*(?:°|º|degrees?|deg)?\s*(C|F|celsius|fahrenheit)\b/g, (_m, d: string, u: string) => `${d} °${u[0].toUpperCase()}`).replace(/(\d)\s*(?:°|º|degrees)(?!\s*[CF])/g, '$1 °C');
    const T = ['°C', '°F', 'K'];
    const Q = ['kJ', 'J', 'cal', 'kcal'];
    const M = ['kg', 'g'];
    const temps = amounts(raw).filter((a) => T.includes(a.u));
    const stuff = [...s.matchAll(/\b(water|ice|steam|alumini?um|iron|steel|copper|lead|sand)\b/g)].map((m) => (m[1].startsWith('alum') ? 'aluminium' : m[1] === 'steel' ? 'iron' : m[1]));
    if (/entropy/.test(s)) { const f = fill(raw, { Qe: Q, T, dS: ['J/K', 'kJ/K'] }); return Object.keys(f.got).length ? hit('thermo', { mode: 'entropy', find: finding(f, ['dS', 'Qe', 'T']), ...f.got }) : null; }
    if (/engine|carnot/.test(s) && /heat|efficien|carnot/.test(s)) {
      const f = fill(raw, { Qh: Q, Wo: Q, eff: ['%'], Th: T, Tc: T });
      // "takes in 1200 J and does 360 J of work", or "wastes 840 J".
      return f.got.Qh ? hit('thermo', { mode: 'engine', find: finding({ missing: f.missing.filter((k) => !k.startsWith('T')) }, ['eff', 'Wo']), ...f.got }) : null;
    }
    if (/\brms\b|(?:speed|fast|velocity).*molecule|molecule.*(?:speed|fast)/.test(s)) {
      const gas = /helium/.test(s) ? 'he' : /hydrogen/.test(s) ? 'h2' : /nitrogen/.test(s) ? 'n2' : /oxygen/.test(s) ? 'o2' : /carbon dioxide|co2/.test(s) ? 'co2' : '';
      const f = fill(raw, { T, v: ['m/s', 'km/h'], M: ['g/mol'] });
      return gas || f.got.M ? hit('thermo', { mode: 'speed', find: f.got.v ? 'T' : 'v', c_gas: gas || 'other', ...f.got }) : null;
    }
    if (/\bgas\b/.test(s) && /\bwork\b/.test(s)) {
      const f = fill(raw, { P: ['kPa', 'atm', 'Pa'], V1: ['L', 'm^3', 'mL'], V2: ['L', 'm^3', 'mL'], n: ['mol'], T });
      if (f.got.V1) return hit('thermo', { mode: 'work', find: 'W', c_how: f.got.n || /isotherm|constant temp/.test(s) ? 'iso' : 'iso_p', ...f.got });
      const q = fill(raw, { Q, W: Q });
      return q.got.Q && q.got.W ? hit('thermo', { mode: 'first', find: 'dU', ...q.got, ...(/work (?:is )?(?:done )?on|compress/.test(s) ? { W: `-${q.got.W}` } : {}), ...(/(?:loses|releases|gives off)/.test(s) ? { Q: `-${q.got.Q}` } : {}) }) : null;
    }
    const masses = amounts(raw).filter((a) => M.includes(a.u));
    if (!masses.length) return null;
    if (masses.length === 2 && temps.length === 2 && stuff.length) {
      const [a, b] = stuff.length > 1 ? stuff : [stuff[0], stuff[0]];
      return hit('heat', { mode: 'mix', c_a: a, c_b: b, ma: masses[0].v, maU: masses[0].u, mb: masses[1].v, mbU: masses[1].u, Ta: temps[0].v, TaU: temps[0].u, Tb: temps[1].v, TbU: temps[1].u });
    }
    if (temps.length === 2) {
      const f = fill(raw, { m: M, T1: T, T2: T, Q, c: ['J/(kg K)', 'J/(g K)'] });
      const k = (a: Amount) => (a.u === 'K' ? Number(a.v) - 273.15 : a.u === '°F' ? ((Number(a.v) - 32) * 5) / 9 : Number(a.v));
      const wet = stuff.some((x) => ['water', 'ice', 'steam'].includes(x));
      const [lo, hi] = [Math.min(...temps.map(k)), Math.max(...temps.map(k))];
      if (wet && !f.got.Q && ((lo < 0 && hi > 0) || (lo < 100 && hi > 100) || (/ice/.test(s) && hi > 0) || (/steam/.test(s) && lo < 100))) return hit('heat', { mode: 'curve', m: f.got.m, mU: f.got.mU, T1: f.got.T1, T1U: f.got.T1U, T2: f.got.T2, T2U: f.got.T2U });
      return hit('heat', { mode: 'warm', find: f.got.Q ? 'c' : 'Q', c_of: f.got.Q ? 'other' : (stuff[0] ?? 'other'), ...f.got });
    }
    if (/melt|boil|evaporat|vapori[sz]|freez/.test(s) && !/dissol|solution|(?:freezing|boiling) point/.test(s)) {
      const f = fill(raw, { m: M, Q });
      return hit('heat', { mode: 'phase', find: 'Q', c_ch: /alcohol|ethanol/.test(s) ? 'alcohol' : /lead/.test(s) ? 'lead' : /ice|melt|freez/.test(s) ? 'melt' : 'boil', m: f.got.m, mU: f.got.mU });
    }
    if (temps.length === 1 && /heat|warm|energy/.test(s) && stuff.length) { const f = fill(raw, { m: M, T1: T, Q }); return f.got.Q ? hit('heat', { mode: 'warm', find: 'T2', c_of: stuff[0], ...f.got }) : null; }
    return null;
  },
  (s, _b, _v, raw) => {
    const L = ['nm', 'µm', 'pm'];
    const metal = { sodium: 'na', potassium: 'k', cesium: 'cs', caesium: 'cs', zinc: 'zn', copper: 'cu', platinum: 'pt' }[/\b(sodium|potassium|cesium|caesium|zinc|copper|platinum)\b/.exec(s)?.[1] ?? ''];
    if (/photoelectric|work function|(?:eject|knock|emit).*electron|photoelectron/.test(s)) {
      const f = fill(raw, { lam: L, phi: ['eV', 'J'] });
      return f.got.lam && (metal || f.got.phi) ? hit('modern', { mode: 'photo', find: 'KE', c_metal: metal ?? 'other', ...f.got }) : null;
    }
    const jump = /(?:n\s*=\s*(\d+)\D{1,24}n\s*=\s*(\d+)|level\s*(\d+)\s*(?:to|→)\s*(?:level\s*)?(\d+))/.exec(s);
    if (jump && /hydrogen|electron|level|bohr|photon|balmer|lyman/.test(s)) return hit('modern', { mode: 'bohr', ni: jump[1] ?? jump[3], nf: jump[2] ?? jump[4] });
    if (/de broglie|matter wave|wavelength of (?:an?|the) (?:electron|proton|neutron|\d)/.test(s) && !/photon/.test(s)) {
      const f = fill(raw, { v: ['m/s', 'km/s'], m: ['g', 'kg'] });
      const thing = /\b(electron|proton|neutron)\b/.exec(s)?.[1];
      return f.got.v ? hit('modern', { mode: 'matter', find: 'lam', c_thing: thing ?? 'other', ...f.got, ...(thing ? {} : { lamU: 'm' }) }) : null;
    }
    if (/photon|planck/.test(s)) {
      const f = fill(raw, { lam: L, f: ['THz', 'GHz', 'Hz'], E: ['eV', 'keV', 'J'] });
      const got = Object.keys(f.got).length;
      return got ? hit('modern', { mode: 'photon', find: f.got.E ? 'lam' : 'E', ...f.got }) : null;
    }
    return null;
  },

  // Calculus word problems, areas and volumes, and equations about slopes.
  (_s, _b, _v, raw) => {
    const t = raw.replace(/[−–]/g, '-').replace(/[′’]/g, "'").trim();
    const low = t.toLowerCase();
    // The average height of a curve is part of the area's answer.
    const mean = /average value of\s+(?:the function\s+)?(?:[fgh]\s*\(\s*x\s*\)\s*=\s*|y\s*=\s*)?(.+?)\s*,?\s+(?:from|between|on|over)\s+(?:the interval\s+)?[[(]?\s*(?:x\s*=\s*)?(-?(?:[\d.]*(?:π|pi)(?:\/\d+)?|[\d.]+))\s*(?:to|and|,)\s*(?:x\s*=\s*)?(-?(?:[\d.]*(?:π|pi)(?:\/\d+)?|[\d.]+))\s*[\])]?$/i.exec(t);
    if (mean && /x/i.test(mean[1]) && !/[?;]/.test(mean[1])) return hit('integrals', { mode: 'definite', c_ask: 'mean', f: mean[1], a: mean[2], b: mean[3] });
    const N = '(-?\\d+(?:\\.\\d+)?)';
    const got = (...res: RegExp[]) => { for (const r of res) { const m = r.exec(low); if (m) return m[1]; } return ''; };
    if (/ladder/.test(low) && /slid|slip|pull|push|fast|rate|moving/.test(low)) {
      const L = got(new RegExp(`${N}\\s*-?\\s*(?:foot|feet|ft|m|meters?|metres?)?\\.?\\s*(?:long\\s+)?ladder`), new RegExp(`ladder[^\\d]{0,30}${N}\\s*(?:foot|feet|ft|m|meters?|metres?)\\s*long`), new RegExp(`ladder[^\\d]{0,20}${N}`));
      const dx = got(new RegExp(`(?:\\bat|rate of)\\s+(?:a rate of\\s+)?${N}\\s*(?:foot|feet|ft|m|meters?|metres?|cm)?\\s*(?:\\/|per|a)\\s*(?:s|m|h)`));
      const x = got(new RegExp(`(?:when|if)[^.?]*?(?:base|bottom|foot|it|x)[^\\d.?]{0,20}${N}`), new RegExp(`${N}\\s*(?:foot|feet|ft|m|meters?|metres?)\\s*(?:away\\s*)?from the (?:wall|house|building)`));
      if (L && dx && x) return hit('relatedRates', { mode: 'ladder', L, x, dx });
      return null;
    }
    if (/shadow/.test(low) && /walk|lamp|light|street/.test(low)) {
      const p = got(new RegExp(`${N}\\s*-?\\s*(?:foot|feet|ft|m|meters?|metres?)?\\.?\\s*(?:tall|-tall)?\\s*(?:man|woman|person|girl|boy|kid|student|child)`), new RegExp(`(?:man|woman|person|girl|boy|kid|student|child|someone)[^\\d]{0,12}${N}\\s*(?:foot|feet|ft|m|meters?|metres?)\\s*tall`));
      const lamp = got(new RegExp(`${N}\\s*-?\\s*(?:foot|feet|ft|m|meters?|metres?)?\\.?\\s*(?:tall|high)?\\s*(?:lamp|street|light|pole)`), new RegExp(`(?:lamp|light|pole)[^\\d.]{0,24}${N}\\s*(?:foot|feet|ft|m|meters?|metres?)\\s*(?:tall|high)`));
      const v = got(new RegExp(`(?:\\bat|speed of)\\s+(?:a (?:rate|speed) of\\s+)?${N}\\s*(?:foot|feet|ft|m|meters?|metres?)?\\s*(?:\\/|per|a)\\s*s`));
      if (p && lamp && v) return hit('relatedRates', { mode: 'shadow', lamp, p, v: /toward/.test(low) ? `-${v}` : v });
      return null;
    }
    if (/\bfenc|\bpen\b|enclos/.test(low) && /largest|biggest|maxim|most area|greatest/.test(low)) {
      const P = got(new RegExp(`${N}\\s*(?:foot|feet|ft|m|meters?|metres?|yards?|yd)?\\s*(?:of\\s*)?(?:fenc|wire)`), new RegExp(`${N}`));
      if (P) return hit('optimization', { mode: 'fence', P, c_pen: /river|barn|wall|house|building|one side|three sides/.test(low) ? 'wall' : /two (?:equal |identical |adjacent )?(?:pens|parts|sections|pieces)|divid/.test(low) ? 'two' : 'four' });
    }
    if (/\bbox\b/.test(low) && /corner|cut/.test(low) && /largest|biggest|maxim|greatest|volume/.test(low)) {
      const m = new RegExp(`${N}\\s*(?:in|cm|inch(?:es)?|ft|feet|m)?\\.?\\s*(?:by|x|×)\\s*${N}`).exec(low);
      if (m) return hit('optimization', { mode: 'box', a: m[1], b: m[2] });
    }
    if (/\bcan\b|cylind/.test(low) && /least|minimi|smallest|cheapest/.test(low) && /surface|material|metal|area|cost/.test(low)) {
      const V = got(new RegExp(`(?:hold[s]?|volume(?: of)?|contain[s]?)[^\\d]{0,12}${N}`), new RegExp(`${N}\\s*(?:cm\\^?3|cm³|ml|cubic|in\\^?3)`));
      if (V) return hit('optimization', { mode: 'can', V, c_can: /open|no (?:top|lid)|without a (?:top|lid)/.test(low) ? 'open' : 'lid' });
    }
    const clean = (f: string) => f.replace(/^[a-z]\(\s*x\s*\)\s*=\s*/i, '').replace(/^y\s*=\s*/i, '').replace(/^(?:the\s+)?(?:curves?|graphs?|functions?|lines?|region)\s+(?:of\s+)?/i, '').replace(/^y\s*=\s*/i, '').replace(/[?.,;:]+\s*$/, '').trim();
    const ok = (f: string) => !!f && !/[a-z]{4,}/i.test(f.replace(/sqrt|cbrt|atan|asin|acos/gi, ' ').replace(/abs|sin|cos|tan|log|ln|exp|pi/gi, ' '));
    const span = /(?:from\s+|on\s+|over\s+|between\s+(?=x\s*=)|\[)\s*\[?(?:x\s*=\s*)?(-?[\d./]*(?:π|pi)?(?:\/\d+)?)\s*(?:to|and|,)\s*(?:x\s*=\s*)?(-?[\d./]*(?:π|pi)?(?:\/\d+)?)\]?/i.exec(t);
    const ends: Inputs = span?.[1] && span[2] ? { a: span[1].replace(/pi/i, 'π'), b: span[2].replace(/pi/i, 'π').replace(/\.$/, '') } : {};
    const rest = span?.[1] && span[2] ? t.replace(span[0], ' , ') : t;
    // Differential equations.
    if (/dy\s*\/\s*dx|\by'\s*=|dp\s*\/\s*dt/.test(low) && !/implicit|\by\s*=\s*[^']*dy\/dx/.test(low)) {
      const log = /dp\s*\/\s*dt\s*=\s*(\d*\.?\d+)\s*\*?\s*p\s*\(\s*1\s*-\s*p\s*\/\s*(\d+(?:\.\d+)?)\s*\)/.exec(low);
      if (log) return hit('diffEq', { mode: 'logistic', k: log[1], L: log[2], P0: got(new RegExp(`p\\(0\\)\\s*=\\s*${N}`), new RegExp(`(?:starts? (?:at|with)|initial(?:ly)?(?: population)?(?: of)?)\\s*${N}`)), t: got(new RegExp(`(?:\\bt\\s*=|after)\\s*${N}`)) });
      const m = /(?:dy\s*\/\s*dx|\by')\s*=\s*([^,;?]+?)(?=\s*(?:,|;|\?|$|\b(?:with|where|if|when|at|through|and|given|starting|using|from)\b|\by\s*\())/i.exec(t);
      if (m && ok(m[1]) && /[xy\d]/.test(m[1])) {
        const ic = /y\s*\(\s*(-?[\d./]+)\s*\)\s*=\s*(-?[\d./]+)/.exec(t) ?? /\(\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*\)/.exec(t);
        const p = { f: m[1].trim(), x0: ic?.[1] ?? '', y0: ic?.[2].replace(/\.$/, '') ?? '' };
        if (/euler/.test(low)) return hit('diffEq', { mode: 'euler', ...p, h: got(new RegExp(`(?:\\bh\\s*=|step(?: size)?(?: of)?(?:\\s*=)?)\\s*(\\d*\\.?\\d+)`)), X: got(/y\s*\(\s*(-?[\d.]+)\s*\)(?!\s*=)/, /at\s+x\s*=\s*(-?[\d.]+)/) });
        if (/slope field|direction field/.test(low)) return hit('diffEq', { mode: 'field', ...p });
        // On its own, dy/dx = something means find y. (One with a y in it always does.)
        if (/y/i.test(m[1]) || ic || /^\s*(?:solve\s+)?(?:the\s+)?(?:differential equation\s*:?\s*)?(?:dy\s*\/\s*dx|y')\s*=\s*[^=]*$/i.test(t)) return hit('diffEq', { mode: 'sep', ...p });
      }
      return null;
    }
    // Volumes and areas.
    if (/revol|rotat|spun|spin|solid|cross.?sections?|washer|disk method|shell/.test(low) && /x/.test(low)) {
      const about = /(?:about|around)\s+(?:the\s+)?(?:line\s+)?(x|y)\s*(?:-?\s*axis|=\s*(-?[\d.]+))/i.exec(rest);
      const body = (about ? rest.replace(about[0], ' , ') : rest).replace(/squares?|semicircles?|half circles?|equilateral|isosceles|triangles?|right|cross.?sections?|perpendicular to the x-?axis/gi, ' ');
      const m = /(?:between|bounded by|under|when|if|of|rotat(?:e|ing|ed)|revolv(?:e|ing|ed)|spin(?:ning)?)\s+(?:the\s+)?(?:region\s+)?(?:between\s+|under\s+|bounded by\s+)?((?:y\s*=\s*)?[^,]*?x[^,]*?)\s*(?:(?:,|\band\b)\s*((?:y\s*=\s*)?[^,]*?[x\d][^,]*?))?\s*(?=,|\bis\b|\bare\b|$)/i.exec(body);
      if (m && ok(clean(m[1])) && (!m[2] || ok(clean(m[2])))) {
        const p = { f: clean(m[1]), g: m[2] ? clean(m[2]) : '', ...ends };
        if (/cross.?section/.test(low)) return hit('areaVolume', { mode: 'cross', ...p, c_cut: /semi|half/.test(low) ? 'semi' : /equilateral/.test(low) ? 'tri' : /right|isosceles/.test(low) ? 'leg' : 'square' });
        if (about) { const upright = about[2] === undefined ? about[1].toLowerCase() === 'y' : about[1].toLowerCase() === 'x'; return hit('areaVolume', { mode: upright ? 'spinY' : 'spinX', ...p, k: about[2] ?? '' }); }
      }
      return null;
    }
    const ab = /area (?:of the region )?(?:between|bounded by|enclosed by)\s+(.+?)\s+and\s+([^,?]+)/i.exec(rest);
    if (ab && /x/.test(ab[1] + ab[2]) && ok(clean(ab[1])) && ok(clean(ab[2]))) return hit('areaVolume', { mode: 'between', f: clean(ab[1]), g: clean(ab[2]), ...ends });
    const arc = /(?:arc ?length|length of (?:the )?(?:curve|graph))\s*(?:of|for)?\s*([^,?]*x[^,?]*)/i.exec(rest);
    if (arc && span && ok(clean(arc[1]))) return hit('areaVolume', { mode: 'arc', f: clean(arc[1]), ...ends });
    // Highs, lows and shapes.
    const goal = /^(?:(?:find|what (?:is|are)|give|list)\s+)?(?:the\s+)?(?:(absolute|global)\s+)?(?:(?:local|relative)\s+)?(critical (?:points?|numbers?)|max(?:imum|ima)?(?:\s*(?:and|&|or)\s*min(?:imum|ima)?)?|min(?:imum|ima)?(?:\s*(?:and|&|or)\s*max(?:imum|ima)?)?|extrema|extreme values|inflection points?|points? of inflection|concavity|where (?:is|it is))(?:\s+values?)?\s+(?:of|for)\s+([^,?]+)/i.exec(rest);
    if (goal && /x/.test(goal[3]) && ok(clean(goal[3]))) { const f = clean(goal[3]); return span ? hit('optimization', { mode: 'interval', f, ...ends }) : goal[1] ? null : hit('optimization', { mode: 'shape', f }); }
    return null;
  },
  // Calculus: derivatives, tangent lines, integrals, sums and moving dots.
  (s, _b, _v, raw) => {
    const t = raw.replace(/[−–]/g, '-').replace(/[′’]/g, "'").trim();
    const low = t.toLowerCase();
    const tidy = (f: string) => f.replace(/^[a-z]\(\s*[a-z]\s*\)\s*=\s*/i, '').replace(/^y\s*=\s*/, '').replace(/[?.,;:]+\s*$/, '').replace(/^\s*(?:the function|function|of|for)\s+/i, '').trim();
    const ok = (f: string) => !!f && !/[a-z]{4,}/i.test(f.replace(/sqrt|cbrt|atan|asin|acos/gi, ' ').replace(/abs|sin|cos|tan|log|ln|exp|pi/gi, ' '));
    const atX = /(?:\bat|\bwhen)\s+(?:the point (?:where )?)?(?:x\s*=\s*)?(-?[\d./π]+|-?\(?pi\)?(?:\/\d+)?)(?!\s*,)/i;
    // Moving along a line.
    if (/\bs\(t\)|\bv\(t\)|\bx\(t\)|position (?:function|is)|velocity (?:function|is)/.test(low) && /\bt\b/.test(low) && /particle|object|mov|veloc|accel|distance|displace|rest|position|travel/.test(low)) {
      const f = /\b([sxv])\s*\(t\)\s*=\s*([^,;?]*?)(?=\s*(?:,|;|\?|\.(?:\s|$)|$|\b(?:find|for|from|at|on|what|when|how|where|with|and|over|in|is)\b))/i.exec(t);
      if (f && ok(f[2])) {
        const after = low.slice(f.index + f[0].length);
        const span = /(?:from\s+)?t?\s*=?\s*(\d+(?:\.\d+)?)\s*(?:to|-|and|<=?\s*t\s*<=?|≤\s*t\s*≤)\s*t?\s*=?\s*(\d+(?:\.\d+)?)|\[\s*(\d+)\s*,\s*(\d+)\s*\]/.exec(after);
        const [a, b] = span ? [span[1] ?? span[3], span[2] ?? span[4]] : ['', ''];
        const when = /t\s*=\s*(\d+(?:\.\d+)?)/.exec(after)?.[1] ?? '';
        if (f[1].toLowerCase() === 'v') return b ? hit('motionCalc', { mode: 'vel', v: f[2].trim(), a, b, s0: /(?:s\(0\)|starts? at|initial position)\s*(?:=|of|is)?\s*(-?\d+(?:\.\d+)?)/.exec(low)?.[1] ?? '' }) : null;
        return hit('motionCalc', { mode: 'pos', s: f[2].trim(), t: span ? '' : when, T: a === '0' ? b : '' });
      }
    }
    // Sums.
    const way = /simpson/.test(low) ? 'simp' : /trapez/.test(low) ? 'trap' : /mid-?point (?:sum|rule|riemann|approx)|midpoints/.test(low) ? 'mid' : /right(?:-hand|-endpoint)?\s*(?:riemann|sum|endpoint|rectang)|\br_?\d/.test(low) ? 'right' : /left(?:-hand|-endpoint)?\s*(?:riemann|sum|endpoint|rectang)|riemann/.test(low) ? 'left' : '';
    const ends = /(?:from\s+|on\s+|over\s+|between\s+|\[)\s*(?:x\s*=\s*)?(-?[\d./π]+|-?pi|-?e)\s*(?:to|and|,)\s*(?:x\s*=\s*)?(-?[\d./]*(?:π|pi|e\b)?(?:\/\d+)?)/i.exec(t);
    if (way) {
      const k = /(\d+)\s*(?:equal\s*)?(?:sub-?intervals|rectangles|slices|trapezoids|intervals|strips)|\bn\s*=\s*(\d+)/.exec(low);
      const f = /(?:\bof|\bfor|under|=|\bwith)\s+(?:the (?:curve|function)\s+)?((?:[a-z]\(x\)\s*=\s*|y\s*=\s*)?[^=,]*?x[^=,]*?)(?=\s*(?:,|\bfrom\b|\bon\b|\bover\b|\bbetween\b|\bwith\b|\busing\b|$))/i.exec(t.replace(/riemann sum|(?:trapezoidal|trapezoid|simpson'?s|midpoint) (?:rule|sum)/gi, ' '));
      if (f && ends && k && ok(tidy(f[1]))) return hit('riemann', { mode: 'fn', c_way: way, f: tidy(f[1]), a: ends[1], b: ends[2], n: k[1] ?? k[2] });
      if (/table|x\s*[:=]\s*-?\d+\s*,/.test(low)) { const rows = [...t.matchAll(/(-?\d+(?:\.\d+)?(?:\s*,\s*-?\d+(?:\.\d+)?){2,})/g)].map((m) => m[1]); if (rows.length === 2) return hit('riemann', { mode: 'table', c_tw: way === 'simp' ? 'trap' : way, xs: rows[0], ys: rows[1] }); }
      return null;
    }
    // Integrals.
    const sign = /^(?:(?:find|evaluate|solve|compute|calculate|what is|what's|work out)\s+)?(?:the\s+)?(?:∫|int(?:egral|egrate)?\b|anti-?derivative|area under)/i.exec(t);
    if (sign && !/derivative of (?:the )?integral/.test(low)) {
      let rest = t.slice(sign[0].length).replace(/^\s*(?:the (?:curve|graph|function)\s*)?(?:of|for)?\s*/i, '');
      const sup = /^\s*_?\{?\s*(-?[\d.πe/]+)\s*\}?\s*\^\s*\{?\s*(-?[\d.πe/]+)\s*\}?\s+/.exec(rest) ?? /^\s*_\{?(-?[\d.πe/]+)\}?\^\{?(-?[\d.πe/]+)\}?\s*/.exec(rest);
      if (sup) rest = rest.slice(sup[0].length);
      const lead = /^\s*from\s+(\S+)\s+to\s+(\S+)\s+(?:of\s+)?/i.exec(rest) ?? /^\s*(-?[\d.πe/]+|-?pi)\s+to\s+(-?[\d.πe/]+|-?pi)\s+(?:of\s+)?/i.exec(rest);
      if (lead) rest = rest.slice(lead[0].length);
      const tail = /\s*,?\s*(?:from|between|on|over)\s+(?:x\s*=\s*)?\[?\s*(\S+?)\s*(?:to|and|,)\s*(?:x\s*=\s*)?([^\s\]?]+)\]?\s*\??$/i.exec(rest);
      if (tail) rest = rest.slice(0, tail.index);
      const f = tidy(rest.replace(/\bd\s*x\b\s*$/i, '').replace(/dx\s*$/i, '').replace(/^\s*y\s*=/, ''));
      const [a, b] = sup ? [sup[1], sup[2]] : lead ? [lead[1], lead[2]] : tail ? [tail[1], tail[2].replace(/[.,]$/, '')] : ['', ''];
      if (ok(f) && (/x/.test(f) || /^[\d.]+$/.test(f))) return a ? hit('integrals', { mode: 'definite', f, a, b }) : /area/.test(sign[0]) ? null : hit('integrals', { mode: 'anti', f });
    }
    // Derivatives.
    if (/tangent line|normal line|line tangent|line normal/.test(low)) {
      const f = /(?:\bto|\bof|=)\s+(?:the (?:curve|graph)(?: of)?\s+)?((?:[a-z]\(x\)\s*=\s*|y\s*=\s*)?[^=,]*?x[^=,]*?)\s*(?:,\s*)?(?=\bat\b|\bwhen\b|\bthrough\b|$)/i.exec(t.replace(/(?:tangent|normal) (?:line )?/gi, ' '));
      const x0 = atX.exec(t)?.[1] ?? /at\s*(?:the point\s*)?\(\s*(-?[\d./]+)\s*,/.exec(t)?.[1];
      if (f && x0 && ok(tidy(f[1]))) return hit('derivatives', { mode: 'tangent', c_line: /normal/.test(low) ? 'normal' : 'tangent', f: tidy(f[1]), a: x0.replace(/pi/i, 'π') });
    }
    if (/implicit|dy\s*\/\s*dx/.test(low) && /=/.test(t)) {
      const eq = tidy(t.replace(/^.*?(?:\bof|\bfor|\bif|\bon|\bin|:)\s+(?=[^:]*=)/i, '').replace(/\s*(?:,|\bat\b|\bby\b|\busing\b).*$/i, ''));
      if (/y/i.test(eq) && /x/i.test(eq) && /=/.test(eq) && !/^y\s*=/.test(eq) && ok(eq.replace(/=/g, ' '))) { const p = /\(\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*\)/.exec(t.slice(t.indexOf(eq) + eq.length)); return hit('derivatives', { mode: 'implicit', eq, px: p?.[1] ?? '', py: p?.[2] ?? '' }); }
    }
    const nth: Inputs = /\b(?:second|2nd)\s+derivative|f(?:''|′′|″|")\s*\(|\bd\s*(?:\^\s*2|²)\s*y?\s*\/\s*dx/i.test(t) ? { c_nth: '2' } : /\b(?:third|3rd)\s+derivative|f(?:'''|′′′|‴)\s*\(|\bd\s*(?:\^\s*3|³)\s*y?\s*\/\s*dx/i.test(t) ? { c_nth: '3' } : {};
    const d = /^(?:(?:find|what is|what's|compute|calculate|evaluate|take)\s+)?(?:the\s+)?(?:(?:(?:first|second|third|1st|2nd|3rd)\s+)?derivative\s*(?:of|:)|differentiate|d\s*(?:\^\s*[23]|²|³)?\s*\/\s*dx\s*(?:\^\s*[23]|²|³)?\s*(?:of\s*)?|f(?:'{1,3}|′{1,3}|″|‴|")\s*\(x\)\s*(?:if|for|when|of)|d\s*(?:\^\s*[23]|²|³)\s*y\s*\/\s*dx\s*(?:\^\s*[23]|²|³)\s*(?:if|for|when|of)|dy\s*\/\s*dx\s*(?:if|for|when|of))\s*(.+)$/i.exec(t);
    if (d && !/integral|∫/.test(low)) {
      const def = /(?:using|from|with|by)\s+(?:the\s+)?(?:limit\s+)?(?:definition|first principles|limit)/i.exec(d[1]);
      const x0 = def ? null : atX.exec(d[1]);
      const cut = def ?? x0;
      const f = tidy(cut ? d[1].slice(0, cut.index) : d[1]);
      const bare = f.replace(/^\[(.*)\]$/, '$1');
      if (ok(bare) && (/x/i.test(bare) || /^-?(?:\d+(?:\.\d+)?|pi|π|e)$/i.test(bare))) return hit('derivatives', def ? { mode: 'def', f: bare } : { mode: 'rules', ...nth, f: bare, a: x0?.[1].replace(/pi/i, 'π') ?? '' });
    }
    // "f(x) = 3x² + 1, find f′(2)" and "x³ derivative": the function comes first.
    const after = /^(?:if\s+|given\s+|let\s+)?(?:[fgh]\s*\(\s*x\s*\)|y)\s*=\s*(.+?)\s*[,;.:]?\s+(?:then\s+)?(?:find|what(?:'s| is)|calculate|compute|determine|evaluate)?\s*(?:the\s+)?(?:(?:(?:first|second|third|2nd|3rd)\s+)?derivative|[fgh](?:['′]{1,3}|″|‴)\s*\(\s*(?:x|(-?[\d./]+))\s*\)|y['′]{1,2}|dy\s*\/\s*dx)(?:\s+at\s+x\s*=\s*(-?[\d./π]+))?\s*[.?]?$/i.exec(t) ?? /^(.*x.*?)['’]?s?\s+(?:(?:first|second|third|2nd|3rd)\s+)?derivative\s*\??$/i.exec(t);
    if (after && ok(tidy(after[1])) && /x/i.test(after[1])) return hit('derivatives', { mode: 'rules', ...nth, f: tidy(after[1]), a: after[2] ?? after[3] ?? '' });
    void s;
    return null;
  },
  // Genetics.
  (s, _b, _v, raw) => {
    const blood = [...raw.matchAll(/\btype\s+(AB|A|B|O)\b|\b(AB|A|B|O)\s+(?:blood|and|×|x)\b/g)].map((m) => m[1] ?? m[2]);
    if (/blood/.test(s) && blood.length > 1) return hit('punnett', { mode: 'blood', c_m: blood[0], c_f: blood[1] });
    const gene = String.raw`((?:([A-Za-z])\2)+|[A-Za-z]{2,6})`;
    const m = new RegExp(`(?<![A-Za-z])${gene}\\s*(?:x|×|✕|crossed with|with|and|\\*)\\s*([A-Za-z]{2,6})(?![A-Za-z])`).exec(raw.replace(/crossed with an?|with an?/gi, (w) => w.replace(/\s+an?$/i, '')));
    const paired = (g: string) => g.length % 2 === 0 && (g.match(/../g) ?? []).every((p) => p[0].toLowerCase() === p[1].toLowerCase());
    if (m && paired(m[1]) && paired(m[3]) && m[1].toLowerCase() === m[3].toLowerCase() && /[A-Z]/.test(m[1] + m[3])) {
      const want = /(?:chance|probability|odds|likely|fraction|percent)[^.?]*?(?<![A-Za-z])([A-Za-z_]{2,6})\s*(?:\?|$|offspring|child|genotype|baby|plant)/i.exec(raw.replace(m[0], ' '))?.[1] ?? '';
      return hit('punnett', { mode: 'cross', a: m[1], b: m[3], want: want.length === m[1].length && paired(want.replace(/(.)_/g, '$1$1')) ? want : '', c_how: /incomplete|blend|in between/.test(s) ? 'blend' : /codominan/.test(s) ? 'both' : 'dom' });
    }
    // "Both parents are Aa": the same cross, said once.
    const same = /\b[Bb]oth (?:parents|plants)\s+(?:are|have|carry)?\s*(?:the genotype\s+)?([A-Za-z]{2})\b/.exec(raw);
    if (same && paired(same[1]) && /[A-Z]/.test(same[1])) {
      const kid = /(?:chance|probability|odds|likely|fraction|percent)[^?]*?(?<![A-Za-z])([A-Za-z]{2})\s*\?/i.exec(raw.replace(same[0], ' '))?.[1] ?? '';
      return hit('punnett', { mode: 'cross', a: same[1], b: same[1], want: kid.toLowerCase() === same[1].toLowerCase() ? kid : '', c_how: 'dom' });
    }
    const x = /colou?r.?blind/.test(s) ? 'color' : /h(?:a)?emophilia/.test(s) ? 'hemo' : /white.eyed/.test(s) ? 'eye' : '';
    if (x && /carrier|mother|father|woman|man\b|female|male/.test(s)) {
      const dad = /(?:father|man|male|dad)(?:\s+\w+){0,2}?\s+(?:who\s+)?(?:has|with|is)\s+(?!not|no\b|normal|un)/.test(s.replace(/woman|female/g, 'mum')) || /(?:affected|colou?r.?blind|hemophiliac|white.eyed)\s+(?:father|man|male)/.test(s.replace(/woman|female/g, 'mum'));
      const mum = /carrier/.test(s) ? 'carrier' : /(?:affected|colou?r.?blind|white.eyed)\s+(?:mother|woman|female)/.test(s) ? 'has' : 'none';
      return hit('punnett', { mode: 'sex', c_tr: x, c_mum: mum, c_dad: dad ? 'has' : 'no' });
    }
    if (/hardy|allele frequenc|genotype frequenc/.test(s) || (/recessive (?:trait|disease|disorder|condition|phenotype)|homozygous recessive/.test(s) && /population|people/.test(s))) {
      const c = [...raw.matchAll(/(\d[\d,]*)\s*(AA|Aa|aa)\b/g)];
      const of = (g: string) => clean(c.find((q) => q[2] === g)?.[1]);
      if (c.length === 3) return hit('hardyWeinberg', { mode: 'counts', AA: of('AA'), Aa: of('Aa'), aa: of('aa') });
      const one = /(?:1|one) (?:in|out of(?: every)?) (\d[\d,]*)/.exec(s)?.[1];
      const pq = /\b([pq])\s*(?:=|is)\s*(0?\.\d+)/.exec(s);
      const sq = /\b([pq])\s*(?:\^\s*2|²)\s*(?:=|is)\s*(0?\.\d+)/.exec(s);
      if (sq) return hit('hardyWeinberg', { mode: 'freq', ...(sq[1] === 'q' ? { c_know: 'aff', x: sq[2] } : { c_know: 'p', x: String(Number(Math.sqrt(Number(sq[2])).toPrecision(8))) }) });
      if (pq) return hit('hardyWeinberg', { mode: 'freq', c_know: pq[1], x: pq[2] });
      const share = one ? `1/${clean(one)}` : /(\d[\d.]*)\s*(?:%|percent)/.exec(s)?.[1];
      const N = /population of (\d[\d,]*)|(\d[\d,]*) (?:people|individuals)/.exec(s);
      if (share) return hit('hardyWeinberg', { mode: 'freq', c_know: /allele/.test(s) && !/show|have|\bhas\b|affected|trait|disease|disorder/.test(s) ? (/dominant/.test(s) ? 'p' : 'q') : /dominant/.test(s) && !/recessive/.test(s) ? 'dom' : 'aff', x: one ? share : `${share}%`, N: clean(N?.[1] ?? N?.[2]) });
    }
    return null;
  },
  // DNA: a run of bases, or a percent of one.
  (s, _b, _v, raw) => {
    const runs = (raw.match(/(?<![A-Za-z])[ATGCU]{3,}(?:[\s-]+[ATGCU]{3})*(?:[\s-]+[ATGCU]{1,2}(?![A-Za-z]))?(?![A-Za-z])/g) ?? []).filter((r) => (r.replace(/[^A-Z]/g, '').length >= 6 && (/[\s-]/.test(r) || r.length % 3 === 0)) || (/dna|rna|codon|strand|transl|transcri|amino/.test(s) && r.length >= 3));
    if (runs.length) {
      const kind = /u/i.test(runs[0].replace(/[^U]/g, '')) ? 'mrna' : /coding|non-?template|sense strand|same as the mrna/.test(s) ? 'coding' : 'template';
      if (runs.length > 1 && /mutat|chang|become|instead|original|→|->|\bto\b/.test(s)) return hit('dna', { mode: 'mutate', c_s: kind, s1: runs[0].trim(), s2: runs[1].trim() });
      // Only the copy is asked for, not the protein.
      if (/complement|other strand|opposite strand|transcri|\bmrna\b|replicat/.test(s) && !/amino|protein|transl|codon|polypeptide|anticodon/.test(s) && !(kind === 'mrna' && /mrna/.test(s))) return hit('dna', { mode: 'copy', c_s: kind, c_to: /transcri|\bm?rna\b/.test(s) && kind !== 'mrna' ? 'mrna' : 'dna', s: runs[0].trim() });
      // How much of it is G and C is a count, not a protein.
      if (/\bgc\b/.test(s)) return null;
      return hit('dna', { mode: 'protein', c_s: kind, s: runs[0].trim() });
    }
    const b = /(\d[\d.]*)\s*(?:%|percent)\s*(?:of [^.?]*? )?(?:is |are )?(adenine|thymine|guanine|cytosine)/.exec(s) ?? /(adenine|thymine|guanine|cytosine)\s*(?:is|makes up|:|=)?\s*(\d[\d.]*)\s*(?:%|percent)/.exec(s);
    const one = !b && /dna|base|chargaff|nucleotide/.test(s) && (/(\d[\d.]*)\s*(?:%|percent)\s*(?:of [^.?]*? )?(?:is |are )?([ATGC])\b(?!')/.exec(raw) ?? /\b([ATGC])\s*(?:is|makes up|:|=)\s*(\d[\d.]*)\s*(?:%|percent)/.exec(raw));
    if (one) { const [v, w] = /^\d/.test(one[1]) ? [one[1], one[2]] : [one[2], one[1]]; return hit('dna', { mode: 'pairs', c_b: w, pct: v }); }
    if (b) { const [v, w] = /^\d/.test(b[1]) ? [b[1], b[2]] : [b[2], b[1]]; return hit('dna', { mode: 'pairs', c_b: w[0].toUpperCase(), pct: v }); }
    return null;
  },
  // Populations with a limit, or counted by marking. (Plain percent growth is in Exponential models.)
  (s) => {
    if (/recaptur|(?:mark|tag|band)(?:s|ed)\b/.test(s) && /caught|captur|catch|population|estimate/.test(s)) {
      const M = near(s, /mark(?:s|ed)|tag(?:s|ged)|band(?:s|ed)/, null) || /(\d+)\s+(?:\w+\s+){0,2}?(?:are|were|was)?\s*(?:marked|tagged|banded|caught,? (?:and )?(?:marked|tagged))/.exec(s)?.[1];
      const all = [...s.matchAll(/\d[\d,]*/g)].map((m) => clean(m[0]));
      if (all.length === 3) { const R = String(Math.min(...all.map(Number))); const rest = all.filter((_, j) => j !== all.indexOf(R)); const first = M && rest.includes(M) ? M : rest[0]!; return hit('popGrowth', { mode: 'mark', find: 'N', M: first, C: rest[rest[0] === first ? 1 : 0], R }); }
    }
    if (!/carrying capacity|logistic|\bk\s*=/.test(s) || !/popul|grow|capacity/.test(s)) return null;
    const K = near(s, /carrying capacity|\bk\b/, /carrying capacity/);
    const r = /(\d[\d.]*)\s*(?:%|percent)/.exec(s)?.[1];
    const rd = /(?:\br|rate)\s*(?:=|is|of)\s*(0?\.\d+)/.exec(s)?.[1];
    const N = near(s, /\bn_?0?\b|population|starts? (?:with|at)|initially|currently/, /(?:\w+ )?(?:rabbits|deer|fish|bacteria|people|animals|individuals|wolves|birds|mice)/);
    const t = /(\d[\d.]*)\s*(?:years?|months?|days?|hours?|weeks?)/.exec(s)?.[1];
    if (!K || !(r || rd) || !N) return null;
    const rate = r ? { r, rU: '%' } : { r: rd!, rU: '' };
    return t ? hit('popGrowth', { mode: 'logistic', find: 'N', N0: N, K, t, ...rate }) : hit('popGrowth', { mode: 'now', find: 'G', c_lim: 'k', N, K, ...rate });
  },
  // Radiometric dating.
  (s) => {
    const iso: [RegExp, string][] = [[/carbon.?14|c-14|14c|radiocarbon|carbon dat/, 'c14'], [/potassium.?40|k-40|potassium.argon/, 'k40'], [/uranium.?235|u-235/, 'u235'], [/uranium.?238|u-238/, 'u238'], [/thorium.?232/, 'th232'], [/rubidium.?87/, 'rb87']];
    const which = iso.find(([re]) => re.test(s))?.[1];
    if (!which && !/radiometric|how old (?:is|are|was)|(?:how old|age of).*(?:rock|fossil|bone)|(?:rock|fossil|bone).*how old/.test(s)) return null;
    const t = s.replace(/carbon.?14|c-14|14c|[a-z]+.?(?:40|235|238|232|87)\b/g, ' ');
    const h = /half-?life (?:is |of )?(?:about )?(\d[\d,.]*)\s*(thousand|million|billion)?/.exec(t);
    const clock: Inputs = which ? { c_iso: which } : h ? { c_iso: 'other', h: clean(h[1]).replace(/\.$/, ''), hU: h[2] ?? 'years' } : {};
    if (!clock.c_iso) return null;
    const rest = h ? t.replace(h[0], ' ') : t;
    const pct = /(\d[\d.]*)\s*(?:%|percent)/.exec(rest);
    if (pct) return hit('dating', { mode: 'age', ...clock, c_have: 'pct', pct: /decayed|has turned|gone/.test(rest) ? String(100 - Number(pct[1])) : pct[1] });
    const frac = /(\d+)\s*\/\s*(\d+)/.exec(rest) ?? (/a quarter|one.fourth/.test(rest) ? ['', '1', '4'] : /an eighth|one.eighth/.test(rest) ? ['', '1', '8'] : /\bhalf (?:of|its|the|as)/.test(rest) ? ['', '1', '2'] : null);
    if (frac) return hit('dating', { mode: 'age', ...clock, c_have: 'pct', pct: String((Number(frac[1]) / Number(frac[2])) * 100) });
    const ratio = /(\d[\d.]*)\s*(?::|to)\s*(\d[\d.]*)/.exec(rest);
    if (ratio && /ratio|parent|daughter/.test(rest)) return hit('dating', { mode: 'age', ...clock, c_have: 'ratio', pa: ratio[1], da: ratio[2] });
    const after = /(\d[\d,.]*)\s*(thousand|million|billion)?\s*(?:years|yr)/.exec(rest);
    if (after && /left|remain|how much/.test(rest)) return hit('dating', { mode: 'left', ...clock, t: clean(after[1]), tU: after[2] ?? 'years', was: /(\d[\d.]*)\s*(?:g|grams|mg|kg)\b/.exec(rest)?.[1] ?? '' });
    return null;
  },
  // Reactions with a question about heat or balance points, before plain balancing.
  (s, _b, _v, raw) => {
    const eq = reactionIn(raw.replace(/⇌|⇄|↔/g, '->'));
    if (!eq) return null;
    if (/bond (?:energ|enthalp)/.test(s)) return hit('thermochem', { mode: 'bonds', eq });
    if (/enthalp|δh|delta h|heat of (?:reaction|combustion|formation)|exothermic|endothermic/.test(s) && !/chatelier|shift|equilibrium/.test(s)) return hit('thermochem', { mode: 'formation', eq });
    if (!/equilibrium|\bk_?c\b|\bk_?p\b|\bk\s*=|\bk_?eq|\bq\b|chatelier|shift|\bice\b/.test(s)) return null;
    const K = /\bk(?:_?(?:c|p|eq))?\s*(?:=|is|of)\s*([\d.]+(?:\s*[x×*]\s*10\s*\^?\s*[-−]?\d+|e-?\d+)?)/.exec(s)?.[1].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e').replace('−', '-').replace(/\.$/, '') ?? '';
    if (/chatelier|shift|which (?:way|direction)/.test(s) && !/\d\s*m\b/.test(s)) {
      const push = /catalyst/.test(s) ? 'cat' : /heat(?:ed|ing)? (?:it|is add)|temperature (?:is )?(?:rais|increas|goes up)|(?:rais|increas)\w* the temp|warm|heated/.test(s) ? 'hot' : /cool|temperature (?:is )?(?:lower|decreas)|(?:lower|decreas)\w* the temp/.test(s) ? 'cold' : /(?:increas|rais)\w* (?:the )?pressure|pressure (?:is )?(?:increas|rais)|compress|squeez|(?:decreas|smaller)\w* (?:the )?volume|volume (?:is )?(?:decreas|halv)/.test(s) ? 'squeeze' : /(?:decreas|lower)\w* (?:the )?pressure|pressure (?:is )?(?:decreas|lower)|expand|(?:increas|bigger)\w* (?:the )?volume|volume (?:is )?(?:increas|doubl)/.test(s) ? 'expand' : /remov|tak(?:e|ing|en)/.test(s) ? 'take' : 'add';
      const rest = raw.replace(eq, ' ');
      const one = formulasIn(rest)[0] ?? '';
      return hit('equilibrium', { mode: 'shift', eq, c_push: push, c_one: one, c_dH: /endothermic|absorbs|takes in/.test(s) ? 'endo' : 'exo' });
    }
    const conc = [...raw.replace(eq, ' ').matchAll(/\[?(\(?[A-Z][A-Za-z0-9()]*)\]?\s*(?:=|:|is)?\s*(\d*\.\d+|\d+)\s*(?:M|atm)\b|(\d*\.\d+|\d+)\s*(?:M|atm|mol\/L)\s+(?:of\s+)?(\(?[A-Z][A-Za-z0-9()]*)/g)].map((m) => `${m[1] ?? m[4]} ${m[2] ?? m[3]}`).join(', ');
    if (K && conc && /start|initial|begin|\bice\b|at equilibrium|equilibrium concentration/.test(s)) return hit('equilibrium', { mode: 'ice', eq, x0: conc, K });
    return hit('equilibrium', { mode: 'k', eq, x: conc, K });
  },
  // Acids and bases.
  (s, _b, _v, raw) => {
    if (!/\bp(?:h|oh|ka|kb)\b|\bk[ab]\b|titrat|buffer.*\d|\[h\+?\]|\[oh-?\]|\[h⁺\]|hydronium|hydroxide ion/.test(s)) return null;
    const M = [...raw.matchAll(/(\d*\.?\d+(?:\s*[x×*]\s*10\s*\^?\s*[-−]?\d+|e-?\d+)?)\s*(?:M|mol\/L|molar)\b/g)].map((m) => m[1].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e').replace('−', '-'));
    const mL = [...raw.matchAll(/(\d*\.?\d+)\s*(?:mL|milliliters?|ml)\b/g)].map((m) => m[1]);
    const k = /\bk[ab]\s*(?:=|is|of)?\s*(\d*\.?\d+(?:\s*[x×*]\s*10\s*\^?\s*[-−]?\d+|e-?\d+)?)/.exec(s)?.[1].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e').replace('−', '-');
    const names: [RegExp, string][] = [[/acetic|ch3cooh|hc2h3o2|vinegar/, 'acetic'], [/\bhf\b|hydrofluoric/, 'hf'], [/formic|hcooh/, 'formic'], [/benzoic/, 'benzoic'], [/nitrous|hno2/, 'hno2'], [/hypochlorous|hclo\b|hocl/, 'hclo'], [/\bhcn\b|hydrocyanic/, 'hcn'], [/carbonic|h2co3/, 'carbonic'], [/ammonia|\bnh3\b/, 'nh3'], [/methylamine|ch3nh2/, 'methyl'], [/pyridine/, 'pyridine'], [/ammonium|nh4\+/, 'nh4']];
    const weak = names.find(([re]) => re.test(s))?.[1];
    if (/titrat|equivalence/.test(s) && M.length && mL.length) {
      if (M.length > 1) return hit('acids', { mode: 'titration', c_acid: weak || k ? 'weak' : 'strong', Ca: M[0], Va: mL[0], Cb: M[1], Ve: mL[1] ?? '', Ka: k ?? (weak === 'acetic' ? '1.8e-5' : '') });
      // "25 mL of HCl takes 18.4 mL of 0.150 M NaOH": the strong one goes with the volume next to it.
      return mL.length > 1 ? hit('acids', { mode: 'titration', c_acid: 'strong', Ca: '', Va: mL[0], Cb: M[0], Ve: mL[1] }) : null;
    }
    if (/buffer|henderson/.test(s)) {
      const pKa = /pka\s*(?:=|is|of)?\s*(\d*\.?\d+)/.exec(s)?.[1];
      return hit('acids', { mode: 'buffer', c_buf: pKa || !weak ? 'other' : weak, pKa: pKa ?? '', HA: M[0] ?? '', A: M[1] ?? '', pHw: M.length < 2 ? (/ph\s*(?:=|is|of)?\s*(\d*\.?\d+)/.exec(s)?.[1] ?? '') : '' });
    }
    if (M.length && (weak || k) && !/strong/.test(s)) return hit('acids', { mode: 'weak', c_weak: k ? (/\bkb\b/.test(s) ? 'obase' : 'oacid') : weak!, C: M[0], K: k ?? '' });
    const P = /\bp(o?h)\s*(?:of\s+(?:a|an|the)\s+[a-z ]{2,24}?\s+)?(?:=|is|of)\s*(-?\d*\.?\d+)/.exec(s);
    const alone = !P && !M.length && (s.match(/\bpo?h\b/g)?.length ?? 0) === 1 && /\[?h\+|\[?oh-|hydrogen ion|hydronium|hydroxide|\bconcentration\b/.test(s) && /\bp(o?h)\s*(\d+(?:\.\d+)?)(?![\d.])/.exec(s);
    if (alone) return hit('acids', { mode: 'ph', c_have: alone[1] === 'oh' ? 'pOH' : 'pH', x: alone[2] });
    if (P && !M.length) return hit('acids', { mode: 'ph', c_have: P[1] === 'oh' ? 'pOH' : 'pH', x: P[2] });
    if (!M.length) return null;
    const base = /\b(naoh|koh|lioh|ca\(oh\)2|ba\(oh\)2|sr\(oh\)2|strong base)/.exec(s)?.[1];
    if (base) return hit('acids', { mode: 'ph', c_have: 'base', x: M[0], k: /\)2/.test(base) ? '2' : '' });
    if (/\bhcl\b|hno3|hbr\b|\bhi\b|hclo4|h2so4|strong acid/.test(s)) return hit('acids', { mode: 'ph', c_have: 'acid', x: M[0], k: '' });
    return hit('acids', { mode: 'ph', c_have: /\[oh|hydroxide/.test(s) ? 'OH' : 'H', x: M[0] });
  },
  // Gases, then solutions.
  (s, _b, _v, raw0) => {
    const raw = raw0.replace(/(\d)\s*(?:°|º|degrees?|deg)?\s*(C|F|celsius|fahrenheit)\b/g, (_m, d: string, u: string) => `${d} °${u[0].toUpperCase()}`).replace(/\bliters?\b|\blitres?\b/gi, 'L').replace(/\batmospheres?\b/gi, 'atm');
    const P = ['atm', 'kPa', 'mmHg', 'torr', 'psi'];
    const V = ['L', 'mL', 'cm^3', 'm^3'];
    const T = ['°C', 'K', '°F'];
    const all = amounts(raw);
    const [ps, vs, ts] = [P, V, T].map((us) => all.filter((a) => us.includes(a.u)));
    if (/effus|diffus|graham/.test(s)) { const f = formulasIn(raw0); return f.length > 1 ? hit('gases', { mode: 'graham', fa: f[0], fb: f[1] }) : null; }
    if (/partial pressure|dalton/.test(s)) {
      const parts = [...raw0.matchAll(/(\d*\.?\d+)\s*(mol|moles?|atm|kPa|mmHg|torr|g|grams?)\s+(?:of\s+)?([A-Za-z][a-z]*\d*)/g)].map((m) => [m[3], m[1], m[2]]);
      const ok = parts.filter(([f]) => { try { readFormula(f); return true; } catch { return false; } });
      if (ok.length > 1) { const mol = /^mol/.test(ok[0][2]); const g = /^g/.test(ok[0][2]); return hit('gases', { mode: 'mix', c_is: mol ? 'mol' : g ? 'g' : 'P', x: ok.map(([f, v]) => `${f} ${v}`).join(', '), ...((mol || g) && ps[0] ? { Pt: ps[0].v, PtU: ps[0].u } : {}) }); }
    }
    const water = /molar|solution|dissol|dilut|water|acid/.test(s);
    if ((ps.length || ts.length) && !water && !/density|depth|fluid|piston area|force/.test(s) && (ps.length + vs.length + ts.length > 1)) {
      const f = fill(raw, { n: ['mol'] });
      const g = all.filter((a) => a.u === 'g');
      const gas = formulasIn(raw0)[0];
      if ((f.got.n || (g.length && gas) || /how many moles|number of moles/.test(s)) && ps.length < 2 && vs.length < 2 && ts.length < 2) {
        const got = { ...(ps[0] ? { P: ps[0].v, PU: ps[0].u } : {}), ...(vs[0] ? { V: vs[0].v, VU: vs[0].u } : {}), ...(ts[0] ? { T: ts[0].v, TU: ts[0].u } : {}), ...(f.got.n ? { n: f.got.n, nU: 'mol' } : g.length ? { n: g[0].v, nU: 'g' } : {}) };
        return hit('gases', { mode: 'ideal', f: gas ?? '', ...(got as Inputs) });
      }
      if (ps.length + vs.length + ts.length >= 3 && Math.max(ps.length, vs.length, ts.length) === 2 && !g.length) {
        const two = (list: Amount[], k: string): Inputs => ({ ...(list[0] ? { [`${k}1`]: list[0].v, [`${k}1U`]: list[0].u } : {}), ...(list[1] ? { [`${k}2`]: list[1].v, [`${k}2U`]: list[1].u } : {}) });
        return hit('gases', { mode: 'change', ...two(ps, 'P'), ...two(vs, 'V'), ...two(ts, 'T') });
      }
    }
    if (/dilut/.test(s)) {
      const m = all.filter((a) => a.u === 'M');
      if (m.length && vs.length && m.length + vs.length === 3) return hit('solutions', { mode: 'dilute', C1: m[0].v, ...(m[1] ? { C2: m[1].v } : {}), ...(vs.length === 2 ? { V1: vs[0].v, V1U: vs[0].u, V2: vs[1].v, V2U: vs[1].u } : /to (?:make|prepare|get)/.test(s) ? { V2: vs[0].v, V2U: vs[0].u, V1U: vs[0].u } : { V1: vs[0].v, V1U: vs[0].u }) });
    }
    if (/molarity|\d\s*M\b/.test(raw0) && !/titrat|neutrali|react|ph\b/.test(s)) {
      const f = formulasIn(raw0)[0];
      const x = fill(raw, { C: ['M'], V, n: ['g', 'mol'] });
      if (x.missing.length === 1 && (f || x.got.nU !== 'g')) return hit('solutions', { mode: 'molarity', f: f ?? '', ...x.got });
    }
    if (/freezing point|boiling point/.test(s) && /dissol|solution|added|salt/.test(s)) {
      const f = formulasIn(raw0).find((x) => x !== 'H2O');
      const x = fill(raw, { g: ['g'], w: ['g', 'kg'] });
      if (f && x.got.g && x.got.w) return hit('solutions', { mode: 'colligative', c_in: 'water', f, ...x.got });
    }
    return null;
  },
  // Chemistry: reactions, amounts, and what things are made of.
  (s, _b, _v, raw) => {
    const eq = reactionIn(raw);
    if (eq) {
      const rest = raw.replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).replace(eq, ' ');
      const all = readEquation(eq);
      // The same one as it's written in the reaction, or nothing (then the window picks).
      const inside = (f: string) => [...all.left, ...all.right].find((x) => x.text === f.replace(/\)$/, (c) => (f.includes('(') ? c : '')))?.text ?? '';
      const have = [...rest.matchAll(/(\d[\d,.]*)\s*(g|grams?|mol|moles?|L|liters?)\s+(?:of\s+)?(\(?[A-Z][A-Za-z0-9()]*)/g)].map((m) => ({ v: clean(m[1]).replace(/\.$/, ''), u: /^m/i.test(m[2]) ? 'mol' : /^l/i.test(m[2]) ? 'L' : 'g', f: m[3] }));
      if (have.length >= 2) return hit('stoich', { mode: 'limiting', eq, c_a: inside(have[0].f), va: have[0].v, vaU: have[0].u, c_b2: inside(have[1].f), vb: have[1].v, vbU: have[1].u, act: /(\d[\d.]*)\s*(?:g|grams)\s*(?:is|are|was|were|actually)/.exec(rest)?.[1] ?? '' });
      const want = /(?:how (?:many|much)|mass|grams?|moles?|liters?)\s*(?:(grams?|moles?|liters?)\s*)?(?:of\s+)?(\(?[A-Z][A-Za-z0-9()]*)/.exec(rest.replace(/(\d[\d,.]*)\s*(g|grams?|mol|moles?|L|liters?)\s+(?:of\s+)?(\(?[A-Z][A-Za-z0-9()]*)/g, ' '));
      if (have.length === 1) return hit('stoich', { mode: 'amounts', eq, c_a: inside(have[0].f), amt: have[0].v, amtU: have[0].u, c_b: inside(want?.[2] ?? ''), c_ub: /^mol/.test(want?.[1] ?? '') ? 'mol' : /^lit/.test(want?.[1] ?? '') ? 'L' : 'g' });
      return hit('balance', { mode: 'balance', eq });
    }
    // "Combustion of propane": everything else about it is known.
    const burn = /(?:combustion of|burning|burn)\s+(.+)/i.exec(raw);
    if (burn && /balanc|equation|combustion/.test(s)) { const f = formulasIn(burn[1])[0]; if (f && /C/.test(f)) return hit('balance', { mode: 'balance', eq: `${f} + O2 -> CO2 + H2O` }); }
    if (/molar mass|molecular (?:mass|weight)|formula (?:mass|weight)/.test(s) && !/\d\s*g\b.*\d\s*g\b|empirical|percent|%/.test(s)) { const f = formulasIn(raw)[0]; if (f) return hit('moles', { mode: 'mass', f }); }
    if (/percent (?:composition|by mass)|(?:percent|%) (?:of )?\w+ (?:is )?in/.test(s)) { const f = formulasIn(raw)[0]; if (f) return hit('composition', { mode: 'percent', f }); }
    if (/empirical|molecular formula|simplest formula/.test(s)) {
      const parts = [...raw.matchAll(/(\d[\d.]*)\s*(?:%|g|grams|percent)\s*(?:of\s+)?([A-Za-z]+)|\b([A-Z][a-z]?)\s*[:=]?\s*(\d[\d.]*)\s*%?/g)].map((m) => [m[2] ?? m[3], m[1] ?? m[4]]).filter(([e]) => findElement(e));
      const mm = /(\d[\d.]*)\s*g\s*\/\s*mol/.exec(s)?.[1] ?? /molar mass (?:of |is )?(?:about )?(\d[\d.]*)/.exec(s)?.[1];
      if (parts.length > 1) return hit('composition', { mode: 'empirical', x: parts.map(([e, v]) => `${findElement(e)!.symbol} ${v}`).join(', '), mm: mm ?? '' });
    }
    if (/\bhydrate|anhydrous/.test(s)) { const g = [...s.matchAll(/(\d[\d.]*)\s*(?:g|grams)\b/g)].map((m) => Number(m[1])); const f = formulasIn(raw)[0]?.replace(/[·.*].*$/, ''); if (f && g.length === 2) return hit('composition', { mode: 'hydrate', salt: f, wet: String(Math.max(...g)), dry: String(Math.min(...g)) }); }
    const way = (t: string) => (/mole(?!c)|\bmol\b/.test(t) ? 'mol' : /particle|molecule|atom|formula unit/.test(t) ? 'part' : /lit(?:er|re)|\bl\b|volume/.test(t) ? 'L' : /gram|mass|weigh|\bg\b/.test(t) ? 'g' : '');
    if (/\bmoles?\b|\bmol\b|molecules|\bstp\b|atoms/.test(s) && !/molal|\batm\b|kpa|molar|\bm\b|pressure|gas law|entropy|expand|work/.test(s)) {
      const m = /(\d[\d,.]*(?:\s*(?:[x×*]\s*10\s*\^?\s*|e)\d+)?)\s*(grams?|g|moles?|mol|molecules|atoms|particles|liters?|litres?|l)\b/i.exec(s);
      const f = formulasIn(raw)[0] ?? [...s.matchAll(/\bof ([a-z]+)\b/g)].map((q) => findElement(q[1])).find((e) => e && e.name.length > 2 && !/^[a-z]{1,2}$/.test(e.name))?.symbol;
      const to = m ? way(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\bstp\b/g, '')) : '';
      if (m && f && !/boiling|freezing|melting point/.test(s)) { const from = way(m[2].toLowerCase()); return hit('moles', { mode: 'map', f, amt: clean(m[1].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e')), c_from: from, c_to: to && to !== from ? to : from === 'mol' ? 'g' : 'mol' }); }
    }
    if (/density|dense/.test(s) && !/gas|pressure|float|buoy|fluid|molar|charge|energy/.test(s)) {
      const f = fill(raw, { d: ['g/mL', 'g/cm^3', 'kg/m^3'], m: ['g', 'kg', 'mg'], v: ['mL', 'cm^3', 'L', 'm^3'] });
      if (f.missing.length === 1) return hit('moles', { mode: 'density', ...f.got });
    }
    return null;
  },
];
