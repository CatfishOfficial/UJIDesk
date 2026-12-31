import type { DetectedProblem } from '../math/detect';
import { findElement } from '../science/elements';
import { parseFormula } from '../science/chem/formula';
import type { Inputs } from './kit';
import { formulaNamed } from './science/reaction';

/**
 * Science questions with their own exact shape: "name CuSO4", "shape of CH4",
 * "blood type AO x BO". Like detectMath, each has to match the whole line.
 */

const hit = (type: DetectedProblem['type'], inputs: Inputs): DetectedProblem => ({ type, inputs });
const N = String.raw`(-?\d*\.?\d+(?:e-?\d+)?)`;
const LEAD = String.raw`^(?:(?:what(?:'s|’s|s| is| are)?|find|give|write|draw|show|state|determine|predict)\s+)?(?:me\s+)?(?:the\s+)?`;

/** "CuSO4", "co2" or "calcium phosphate", as a formula with more than one atom in it. */
function compound(raw: string): string | null {
  const s = raw.trim().replace(/^(?:the\s+)?(?:compound|molecule)\s+/i, '').replace(/^(?:a|an|the)\s+/i, '').replace(/\s+(?:molecule|compound)$/i, '');
  if (!s) return null;
  const named = formulaNamed(s);
  if (named) return /\d|[A-Z].*[A-Z]/.test(named) ? named : null;
  if (/\s/.test(s)) return null;
  const f = parseFormula(s);
  if (f.ok && (f.formula.parts.length > 1 || f.formula.parts[0].n > 1)) return f.formula.text;
  // "co2", "nh3": small letters, but only when there's one way to read them.
  if (/^(?:h2o|co2|nh3|ch4|o2|n2|h2|cl2|so2|so3|no2|n2o|h2s|hcl|hf|hbr|bf3|pcl3|pcl5|sf6|sf4|ccl4|nacl|kcl|mgo|cao|mgcl2|cacl2|al2o3|fe2o3|cuso4|h2so4|hno3|naoh|koh|caco3|c2h4|c2h2|c2h6|hcn|o3|xef4|xef2)$/i.test(s)) {
    const up = s.toLowerCase().replace(/cl|na|mg|ca|al|fe|cu|br|xe|[a-z]/g, (x) => x[0].toUpperCase() + x.slice(1));
    return parseFormula(up).ok ? up : null;
  }
  return null;
}

const ABOUT = String.raw`(?:(?:chemical|iupac|systematic)\s+)?(?:name|formula|shape|(?:molecular|electron)?\s*geometry|vsepr(?:\s+(?:shape|structure))?|lewis(?:\s+dot)?\s+(?:structure|diagram)|polarity|bond\s+angles?|bond(?:ing)?\s+type|type\s+of\s+bond(?:ing|s)?)`;
const NAMING = [
  new RegExp(String.raw`${LEAD}${ABOUT}\s+(?:(?:of|for|in|is|does)\s+)?(.+?)(?:\s+(?:have|has|form))?$`, 'i'),
  new RegExp(String.raw`^(.+?)\s+(?:lewis(?:\s+dot)?\s+(?:structure|diagram)|(?:molecular\s+)?geometry|shape|bond\s+angles?|polarity|name)$`, 'i'),
  /^is\s+(.+?)\s+(?:a\s+)?(?:polar|non-?polar|ionic|covalent|molecular)(?:\s+or\s+(?:a\s+)?(?:polar|non-?polar|ionic|covalent|molecular))?(?:\s+(?:molecule|compound|bond))?$/i,
];
const ISOTOPE: Record<string, string> = { He: '4', Li: '7', Be: '9', C: '12', N: '14', O: '16', Fe: '56', U: '238' };

export function scienceShort(raw: string): DetectedProblem | null {
  const t = raw.trim().replace(/[−–]/g, '-');
  const s = t.toLowerCase();
  if (s.length > 160) return null;

  if (!/empirical|molar mass|\d\s*%|percent/.test(s)) for (const re of NAMING) {
    const m = re.exec(t);
    const f = m && compound(m[1]);
    if (f) return hit('bonding', { input: f });
  }

  // "Molecular formula with empirical formula CH2O and molar mass 180": its atoms, weighed, are all the tab needs.
  if (/molecular formula|empirical formula/.test(s)) {
    const M = /(?:molar mass|molecular (?:mass|weight)|mm)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)/.exec(s)?.[1] ?? /(\d+(?:\.\d+)?)\s*g\s*\/\s*mol/.exec(s)?.[1];
    const f = [...t.matchAll(/(?<![A-Za-z\d])(?:[A-Z][a-z]?\d*){2,}(?![A-Za-z])/g)].map((m) => m[0]).filter((x) => parseFormula(x).ok);
    const p = f.length === 1 && parseFormula(f[0]);
    if (M && p && p.ok) return hit('composition', { mode: 'empirical', x: p.formula.parts.map((a) => `${a.el.symbol} ${Number((a.n * a.el.mass).toPrecision(6))}`).join(', '), mm: M });
  }

  const blood = /\bblood\b/.test(s) && /\b(AA|AO|BB|BO|AB|OO|A|B|O)\s*(?:x|×|and|with|crossed with)\s*(AA|AO|BB|BO|AB|OO|A|B|O)\b/.exec(t);
  if (blood) return hit('punnett', { mode: 'blood', c_m: blood[1] === 'OO' ? 'O' : blood[1], c_f: blood[2] === 'OO' ? 'O' : blood[2] });

  // The dilution rule by name, then the numbers.
  const mix = /^(?:use\s+)?m_?1\s*v_?1\s*=\s*m_?2\s*v_?2\s*[,:]?\s*(.+)$/.exec(s)?.[1];
  const steps = mix && new RegExp(String.raw`^${N}\s*m\s+(?:and\s+|with\s+)?${N}\s*(ml|l)\s+(?:diluted\s+)?(?:to|into)\s+${N}\s*(ml|l)$`).exec(mix);
  const vol = (u: string) => (u === 'ml' ? 'mL' : 'L');
  if (steps) return hit('solutions', { mode: 'dilute', C1: steps[1], V1: steps[2], V1U: vol(steps[3]), V2: steps[4], V2U: vol(steps[5]) });

  // A spring by its letters: k, then a stretch or a mass.
  if (/\bspring\b/.test(s)) {
    const k = new RegExp(String.raw`\bk\s*=\s*${N}`).exec(s)?.[1];
    const x = new RegExp(String.raw`\bx\s*=\s*${N}\s*(m|cm|mm)?(?![a-z\d])`).exec(s);
    const m = new RegExp(String.raw`${N}\s*(kg|g)\b`).exec(s);
    if (k && x && !m && /energy/.test(s)) return hit('energy', { mode: 'spring', find: 'PE', k, x: x[1], ...(x[2] ? { xU: x[2] } : {}) });
    if (k && m && !x && /\bperiod\b/.test(s)) return hit('oscillations', { mode: 'spring', find: 'T', m: m[1], mU: m[2], k });
  }

  // Lenses and bending light by their letters.
  const f = new RegExp(String.raw`\bf\s*=\s*${N}\s*(cm|mm|m)?\b`).exec(s);
  const away = new RegExp(String.raw`\bd_?o\s*=\s*${N}\s*(cm|mm|m)?\b`).exec(s);
  if (f && away && !/\bd_?i\s*=/.test(s) && !/diverg|concave|convex|mirror/.test(s) && !f[1].startsWith('-') && /image|lens|\bdi\b|magnif/.test(s)) return hit('optics', { mode: 'lens', find: 'di', c_kind: 'converging', f: f[1], fU: f[2] ?? 'cm', do: away[1], doU: away[2] ?? f[2] ?? 'cm' });
  const [n1, n2] = [1, 2].map((j) => new RegExp(String.raw`\bn_?${j}\s*=\s*${N}`).exec(s)?.[1]);
  const lean = /(?:angle|θ_?1?|theta_?1?)\s*(?:of|is|=)?\s*(?:incidence\s*(?:of|is|=)?\s*)?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:°|deg)/.exec(s);
  if (n1 && n2 && lean) return hit('optics', { mode: 'bend', find: 't2', t1: lean[1] ?? lean[2], c_m1: 'other', c_m2: 'other', n1, n2 });

  const bound = /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?(?:nuclear\s+)?binding energy (?:of|for|in) (?:an?\s+)?([a-z]+)(?:\s+(?:nucleus|atom))?$/.exec(s);
  const el = bound && findElement(bound[1]);
  if (el && ISOTOPE[el.symbol]) return hit('nuclear', { mode: 'bind', nu: `${el.symbol}-${ISOTOPE[el.symbol]}` });
  return null;
}

/** The same, for questions one formula answers. */
export function scienceFormula(raw: string): string | null {
  const t = raw.trim().replace(/[−–]/g, '-').replace(/[?.]+$/, '');
  const s = t.toLowerCase();
  const gc = /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?gc[ -]?(?:content|percent(?:age)?|%)\s+(?:of|in|for)\s+([acgtu]{4,})$/.exec(s)?.[1];
  if (gc) return `GC = (G + C) / n * 100\nG = ${gc.split('g').length - 1}\nC = ${gc.split('c').length - 1}\nn = ${gc.length}`;
  // Two parts of a trip: all the distance over all the time, not the middle of the speeds.
  if (/average speed/.test(s)) {
    const legs = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(km|mi|miles|m|meters)\s+in\s+(\d+(?:\.\d+)?)\s*(hours?|hr|h|min(?:utes)?|s|sec(?:onds)?)\b/g)];
    const d = (u: string) => (/^mi/.test(u) ? 'mi' : u === 'km' ? 'km' : 'm');
    const h = (u: string) => (u[0] === 'h' ? 'h' : u[0] === 'm' ? 'min' : 's');
    if (legs.length === 2 && (s.match(/\d+(?:\.\d+)?/g) ?? []).length === 4) return `v = (d_1 + d_2) / (t_1 + t_2)\nd_1 = ${legs[0][1]} ${d(legs[0][2])}\nd_2 = ${legs[1][1]} ${d(legs[1][2])}\nt_1 = ${legs[0][3]} ${h(legs[0][4])}\nt_2 = ${legs[1][3]} ${h(legs[1][4])}`;
  }
  const W = /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?mass of (?:an?\s+|the\s+)?\w+ (?:that\s+)?(?:weighing|weighs|with a weight of) (\d+(?:\.\d+)?)\s*n(?:ewtons?)?(?:\s+on earth)?$/.exec(s);
  if (W) return `m = W / g\nW = ${W[1]} N\ng = 9.8 m/s^2`;
  const pk = new RegExp(String.raw`^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?pk([ab])\s+(?:of|for|if|when)\s+(?:k[ab]\s*(?:is|=|of)\s*)?(\d*\.?\d+(?:\s*[x×*]\s*10\s*\^\s*\(?-?\d+\)?|e-?\d+))$`).exec(s);
  if (pk) return `pK${pk[1]} = -log(K)\nK = ${pk[2].replace(/\s*[x×*]\s*10\s*\^\s*\(?(-?\d+)\)?/, 'e$1')}`;
  const [o, i] = ['o', 'i'].map((c) => new RegExp(String.raw`\bd_?${c}\s*=\s*${N}`).exec(s)?.[1]);
  if (o && i && /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?magnification\b/.test(s)) return `M = -d_i / d_o\nd_i = ${i}\nd_o = ${o}`;
  return null;
}
