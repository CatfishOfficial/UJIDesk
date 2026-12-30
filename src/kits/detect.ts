import type { DetectedProblem } from '../math/detect';
import type { KitType } from './meta';

/**
 * Recognizing typed problems that belong to a subject in src/kits, by the
 * words and shapes only that subject uses. Anything unsure returns null, so
 * the older checks in math/detect.ts still get their turn.
 */

type Inputs = Record<string, string>;
const hit = (type: KitType, inputs: Inputs): DetectedProblem => ({ type, inputs });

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

export function detectKit(t: string): DetectedProblem | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-');
  const body = strip(t);
  const vars = letters(body.replace(/\b(and|or)\b/gi, ' '));
  for (const rule of RULES) {
    const got = rule(s, body, vars);
    if (got) return got;
  }
  return null;
}

type Rule = (s: string, body: string, vars: string[]) => DetectedProblem | null;

const REL = /<=|>=|≤|≥|<|>/;
const WORDS = /[a-z]{4,}/i;
/** Could be the right-hand side of f(x) = …: has an x, and no words besides the function names. */
const ruleLike = (v: string) => /x/.test(v) && !/\[/.test(v) && !/[a-z]{2,}/i.test(v.replace(/sqrt|cbrt|abs|sin|cos|tan|log|ln/gi, ' '));

const RULES: Rule[] = [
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
    }
    const one = /^([√∛])\(?(\d+(?:[a-z](?:\^\d+)?)*)\)?$/i.exec(c);
    if (one && (/simplify|radical/.test(s) || /[a-z]/i.test(one[2]))) return hit('exponents', { mode: 'root', c_root: one[1] === '√' ? '2' : '3', rad: one[2] });
    if (/^[-+]?\d*√\(?\d+\)?([-+]\d*√\(?\d+\)?)+$/.test(c)) return hit('exponents', { mode: 'sum', sum: body });
    // Only powers, products and quotients of letters: no sums anywhere.
    if (/\^/.test(c) && /[a-z]/i.test(c) && /[*/·()]/.test(c) && /^[-\da-z^*/·()]+$/i.test(c) && !/[a-z0-9)]-/i.test(c.replace(/\^\(?-/g, '^')) && !WORDS.test(c)) return hit('exponents', { mode: 'rules', mono: body });
    return null;
  },

  // Growth, interest and half-life, from the words.
  (s) => {
    if (/half[- ]?li(fe|ves)/.test(s) && !/kinetic|rate constant|carbon[- ]?14|radiocarbon/.test(s)) {
      const h = near(s, /half[- ]?life/, null);
      const time = /(?:after|in|for)\s+(\d[\d,.]*)\s*(?:s|sec|min|h|hour|day|week|month|year|yr)/.exec(s);
      const start = near(s, /start(?:s|ed|ing)?(?: (?:with|amount|at))?|initial(?:ly)?|sample|have/, /(?:g|mg|kg|grams?)\b/);
      if (h || time) return hit('expModels', { mode: 'half', find: 'N', h, t: clean(time?.[1]), N0: start });
    }
    if (/doubl(e|ing)( time)?/.test(s) && percent(s)) return hit('expModels', { mode: 'double', find: 'T', r: percent(s) });
    const years = near(s, null, /years?|yrs?/);
    if (/compound|interest/.test(s) && percent(s)) {
      if (/continuous/.test(s)) return hit('expModels', { mode: 'continuous', find: 'A', P: money(s)[0] ?? '', r: percent(s), t: years });
      const every = /month/.test(s) ? '12' : /quarter/.test(s) ? '4' : /semi|twice/.test(s) ? '2' : /week/.test(s) ? '52' : /dail|day/.test(s) ? '365' : '1';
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
    const rule = /(?:f\s*\(\s*x\s*\)|y)\s*=\s*([^,;]+)/i.exec(body);
    const of = (re: RegExp) => re.exec(s)?.[1]?.replace(/^(the\s+)?(function\s+)?/, '').replace(/^(f\s*\(\s*x\s*\)|y)\s*=\s*/, '').trim();
    const inv = of(/inverse\s+(?:function\s+)?of\s+(.+)$/);
    if (inv && ruleLike(inv)) return hit('functions', { mode: 'inverse', f: inv });
    const dom = of(/domain(?:\s+and\s+range)?\s+of\s+(.+)$/);
    if (dom && ruleLike(dom)) return hit('functions', { mode: 'domain', f: dom });
    const g = /g\s*\(\s*x\s*\)\s*=\s*([^,;]+)/i.exec(body);
    if (rule && g && /[fg]\s*\(\s*[fg]\s*\(/i.test(body)) return hit('functions', { mode: 'compose', c_order: /g\s*\(\s*f/i.test(body) ? 'gf' : 'fg', f: rule[1].replace(/\band\b.*$/i, '').trim(), g: g[1].replace(/\b(and|find)\b.*$/i, '').trim() });
    const at = /f\s*\(\s*([-\d./]+)\s*\)/i.exec(body);
    if (rule && at) return hit('functions', { mode: 'eval', f: rule[1].replace(/\s*\b(and|find|at)\b.*$/i, '').trim(), a: at[1] });
    const pts = body.match(/\([^()]+,[^()]+\)/g);
    if (pts && pts.length > 1 && /function/.test(s)) return hit('functions', { mode: 'test', pts: pts.join(', ') });
    return null;
  },

  // Matrices typed as [1 2; 3 4], and the unit circle.
  (s) => {
    const ms = [...s.matchAll(/\[\s*([-\d./\s,;]+)\]/g)].map((m) => m[1].split(';').map((r) => r.trim().split(/[\s,]+/)));
    const size = (m: string[][]) => `${m.length}x${m[0].length}`;
    const str = (m: string[][]) => m.map((r) => r.join(' ')).join('; ');
    if (ms.length && ms[0].length > 1 && ms.every((m) => m.every((r) => r.length === m[0].length))) {
      const [a, b] = ms;
      if (/inverse/.test(s) && size(a).match(/^(2x2|3x3)$/)) return hit('matrices', { mode: 'inv', c_n: size(a), A: str(a) });
      if (/det/.test(s) && size(a).match(/^(2x2|3x3)$/)) return hit('matrices', { mode: 'det', c_n: size(a), A: str(a) });
      if (b) return hit('matrices', { mode: 'ops', c_op: /\]\s*\+/.test(s) ? '+' : /\]\s*-/.test(s) ? '-' : '*', c_a: size(a), c_b: size(b), A: str(a), B: str(b) });
    }
    const conv = /^(?:convert\s+)?(-?[\dπpi./*\s]+?)\s*(°|deg(?:rees?)?|rad(?:ians?)?)?\s*(?:in|to|into)\s+(deg(?:rees?)?|rad(?:ians?)?)$/.exec(s.trim());
    if (conv) return hit('unitCircle', { mode: 'conv', c_way: conv[3].startsWith('rad') ? 'rad' : 'deg', from: conv[1].trim() });
    const eq = /^(?:solve\s+)?(sin|cos|tan)\s*\(?\s*(?:x|θ|theta)\s*\)?\s*=\s*(-?[\d./√()sqrt]+)$/.exec(s.trim());
    if (eq) return hit('unitCircle', { mode: 'solve', c_fn: eq[1], k: eq[2] });
    const ang = /(?:unit circle|reference angle|exact values?)(?:\s+(?:at|of|for))?\s+(?:(?:sin|cos|tan)\s*\(?)?(-?[\dπpi./]+)/.exec(s);
    return ang ? hit('unitCircle', { mode: 'at', ang: ang[1] }) : null;
  },

  // Polynomials: multiplying out, dividing, and roots of a cubic or more.
  (s, body, vars) => {
    if (vars.length !== 1) return null;
    const divided = /^\(([^()]+)\)\s*[/÷]\s*\(([^()]+)\)$/.exec(body) ?? /^divide\s+\(?([^()]+?)\)?\s+by\s+\(?([^()]+?)\)?$/i.exec(body);
    if (divided && /\^|²|³/.test(divided[1])) return hit('polynomials', { mode: 'divide', p: divided[1].trim(), d: divided[2].trim() });
    const product = /^\(([^()]+)\)\s*[*·×]?\s*\(([^()]+)\)$/.exec(body);
    if (product && /expand|multiply|foil/.test(s)) return hit('polynomials', { mode: 'multiply', p: product[1].trim(), q: product[2].trim() });
    const square = /^\(([^()]+)\)\s*(?:\^2|²)$/.exec(body);
    if (square && /expand|multiply|foil/.test(s)) return hit('polynomials', { mode: 'multiply', p: square[1].trim(), q: square[1].trim() });
    const f = body.replace(/^(all\s+)?(the\s+)?(real\s+)?(roots|zeros|zeroes)\s+of\s+/i, '').replace(/^(f|p|g)\(x\)\s*=\s*/i, '');
    if (/(\^[3-9]|³|⁴|⁵)/.test(f) && (/roots?\b|zeroe?s\b/.test(s) || /=\s*0$/.test(f)) && !WORDS.test(f)) return hit('polynomials', { mode: 'roots', f });
    return null;
  },

  // Triangles: "a = 8, b = 11, C = 37", 30-60-90.
  (s, body) => {
    const parts = [...body.matchAll(/(?<![a-z])(angle\s+)?([abcABC])\s*=\s*(\d+(?:\.\d+)?)\s*(°|deg)?/g)].map((m) => ({ k: m[1] || m[4] ? m[2].toUpperCase() : m[2], v: m[3] }));
    if (parts.length === 3 && new Set(parts.map((p) => p.k)).size === 3 && (parts.some((p) => /[ABC]/.test(p.k)) || /law of|triangle/.test(s)) && parts.some((p) => /[abc]/.test(p.k)) && !/x|y/.test(s.replace(/[a-z]{3,}/g, ''))) return hit('anyTriangle', Object.fromEntries(parts.map((p) => [/[ABC]/.test(p.k) ? `${p.k.toLowerCase()}A` : p.k, p.v])));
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
    return null;
  },

  // Slices of circles, solids and polygons, in words.
  (s) => {
    if (/arc length|sector/.test(s) && !/economy|private|public/.test(s)) {
      const r = near(s, /radius/, null) || (near(s, /diameter/, null) && String(Number(near(s, /diameter/, null)) / 2));
      const t = near(s, /(?:central )?angle/, /°|deg/);
      if (r && t) return hit('circles', { mode: 'arc', c_find: 'arc', r, t });
    }
    const shape = /\b(cylinder|cone|sphere|ball|pyramid|triangular prism|rectangular prism|box|cube)\b/.exec(s)?.[1];
    if (shape && /volume|surface area/.test(s)) {
      const r = near(s, /radius/, null) || (near(s, /diameter/, null) && String(Number(near(s, /diameter/, null)) / 2));
      const h = near(s, /height|tall|high/, /(?:cm|m|in|ft)?\s*(?:tall|high)/);
      if (shape === 'cylinder' || shape === 'cone') return hit('solids', { mode: 'vol', c_shape: shape === 'cone' ? 'cone' : 'cyl', r, h });
      if (shape === 'sphere' || shape === 'ball') return hit('solids', { mode: 'vol', c_shape: 'sph', r });
      if (shape === 'cube') { const e = near(s, /side|edge/, null) || (/\d[\d.]*/.exec(s)?.[0] ?? ''); return hit('solids', { mode: 'vol', c_shape: 'box', l: e, w: e, h: e }); }
      const by = /(\d[\d.]*)\s*(?:by|x|×)\s*(\d[\d.]*)(?:\s*(?:by|x|×)\s*(\d[\d.]*))?/.exec(s);
      const l = by?.[1] ?? near(s, /length|long/, null);
      const w = by?.[2] ?? near(s, /width|wide/, null);
      return hit('solids', { mode: 'vol', c_shape: shape === 'pyramid' ? 'pyr' : shape === 'triangular prism' ? 'tri' : 'box', l, w, h: (by?.[3] as string | undefined) ?? h });
    }
    if (/angle/.test(s)) {
      const name = Object.entries({ triangle: 3, quadrilateral: 4, pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, nonagon: 9, decagon: 10, dodecagon: 12 }).find(([k]) => new RegExp(`\\b${k}`).test(s));
      const N = name && name[1] > 4 ? String(name[1]) : /(\d+)\s*-?\s*(?:gon|sided|sides)/.exec(s)?.[1];
      if (N && /interior|exterior|inside|outside|sum|each/.test(s)) return hit('angles', { mode: 'poly', c_know: 'n', n: N });
      const pair = /(supplement|complement)/.exec(s);
      const v = /(\d[\d.]*)\s*(?:°|deg)?/.exec(s)?.[1];
      if (pair && v) return hit('angles', { mode: 'pair', c_pair: pair[1] === 'supplement' ? 'line' : 'right', p: v });
    }
    return null;
  },
];
