import type { DetectedProblem } from '../math/detect';
import { findElement } from '../science/elements';
import { parseFormula } from '../science/chem/formula';
import type { Inputs } from './kit';
import { look, netIonic, readMix } from './science/netIonic';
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
/** Two elements with one well-known product. */
const MAKES: [string, string, string][] = [['H2', 'O2', 'H2O'], ['N2', 'H2', 'NH3'], ['H2', 'Cl2', 'HCl'], ['Na', 'Cl2', 'NaCl'], ['Mg', 'O2', 'MgO'], ['Al', 'O2', 'Al2O3'], ['Fe', 'O2', 'Fe2O3'], ['K', 'Cl2', 'KCl'], ['Al', 'Cl2', 'AlCl3'], ['Ca', 'O2', 'CaO'], ['Li', 'O2', 'Li2O'], ['Mg', 'N2', 'Mg3N2'], ['Zn', 'S', 'ZnS'], ['Fe', 'S', 'FeS'], ['Na', 'O2', 'Na2O'], ['S', 'O2', 'SO2']];
const PARENT = String.raw`(?:(hetero|homo)zygous(?:\s+(dominant|recessive))?|(short|white|recessive|wrinkled|blue)|(pure(?:bred)?|true[- ]breeding))(?:[- ][a-z]+){0,2}?(?:\s+(?:plant|pea|parent|flower|mouse|dog|cat|rabbit|individual)s?)?`;
const CROSS = new RegExp(String.raw`^(?:do\s+a\s+|make\s+a\s+)?(?:cross|punnett(?: square)?|mate|breed)(?:\s+(?:between|for|of|a|an|two))*\s+${PARENT}(?:\s+(?:with|and|x|×|by)\s+(?:an?\s+)?${PARENT})?$`);
const ISOTOPE: Record<string, string> = { He: '4', Li: '7', Be: '9', C: '12', N: '14', O: '16', Fe: '56', U: '238' };

const MIX_WORDS = /\bnet\s+ionic\b|^mix(?:ing)?\s|\b(?:(?:net|complete|total|full|overall)\s+)?ionic\s+equations?\b|\bspectator\s+ions?\b|\bprecipitates?\b|\b(?:predict|what(?:'s| are| is)?)\s+(?:the\s+)?products?\b|^products?\s+of\b|\bhappens\s+(?:when|if)\b/;
/** The two things being mixed (or the whole reaction, or one salt to look up), or null. */
function mixture(t: string, s: string): string | null {
  if (/\d\s*(?:g|grams?|ml|l|m|mol|moles?|%|°)\b|ksp|electroly|combust|burn/.test(s)) return null;
  const one = /^(?:is|does|will)\s+(.+?)\s+(?:soluble|insoluble|dissolve|a precipitate)(?:\s+in\s+water)?$|^(?:solubility\s+of|soluble\s+or\s+insoluble:?)\s+(.+?)(?:\s+in\s+water)?$|^(.+?)\s+(?:soluble|soluble or insoluble)$/i.exec(t.replace(/\?+$/, ''));
  const salt = one && compound(one[1] ?? one[2] ?? one[3]);
  if (salt) return works(salt) ? salt : null;
  const bare = /^[A-Z][A-Za-z\d()]*\s*\+\s*[A-Z][A-Za-z\d()]*$|^[a-z]{4,}(?:\([iv]+\))? [a-z]{4,}\s*\+\s*[a-z]{4,}(?:\([iv]+\))? [a-z]{4,}$/i.test(t) && /[A-Z].*\+.*[A-Z]|[a-z]{4,} [a-z]{4,}/.test(t);
  if (!bare && !MIX_WORDS.test(s) && !/\b(?:do|does|will)\b.*\breact\b/.test(s)) return null;
  const body = t.replace(/[?.]+$/, '').replace(/\s+(?:make|form|produce)s?\s+a\s+precipitate$/i, '')
    .replace(/^.*?\b(?:net\s+ionic(?:\s+equations?)?|ionic\s+equations?|spectator\s+ions?|products?|precipitates?(?:\s+(?:forms?|is formed|will form))?|happens)\b\s*(?:are\s+|is\s+)?(?:for|of|in|from|when|if|:)?\s*(?:the\s+)?(?:reaction\s+)?(?:(?:of|between)\s+)?(?:you\s+)?(?:mix(?:ing)?\s+|add\s+|combine\s+)?/i, '')
    .replace(/^(?:do|does|will|mix|mixing)\s+/i, '')
    .replace(/\s+(?:(?:are|is)\s+)?(?:mix(?:ed)?|combined?|added(?: together)?|reacts?|(?:make|form)s?\s+a\s+precipitate|net ionic(?: equation)?|(?:solutions?\s+)?(?:react|are mixed))\s*$/i, '');
  const [before, after] = body.split(/\s*(?:-+>|→|=+>)\s*/);
  const parts = before.split(/\s*\+\s*|\s+(?:and|with|mixed with|added to|reacts? with|plus)\s+/i).map((x) => x.replace(/^(?:aqueous\s+|solid\s+|solutions?\s+of\s+)/i, '').replace(/\s+solution$/i, '').trim());
  if (parts.length !== 2 || !parts.every(Boolean)) return null;
  const mix = `${parts.join(' + ')}${after ? ` -> ${after}` : ''}`;
  return works(mix) ? mix : null;
}
const works = (mix: string): boolean => {
  try { const { left, right } = readMix(mix); if (left.length === 1) { look(left[0]); return true; } netIonic(left, right); return true; } catch { return false; }
};

export function scienceShort(raw: string): DetectedProblem | null {
  const t = raw.trim().replace(/[−–]/g, '-');
  const s = t.toLowerCase();
  if (s.length > 160) return null;

  // What two solutions really do: "net ionic equation for AgNO3 + NaCl", "does PbI2 dissolve in water".
  const mixed = mixture(t, s);
  if (mixed) return hit('balance', { mode: 'net', mix: mixed });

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

  // Parents in words: "heterozygous tall with short".
  const pair = !/blood|x-?linked|sex|dihybrid|carrier/.test(s) && CROSS.exec(s);
  if (pair) {
    const letter = (/\b(tall|short|purple|white|round|wrinkled|green|yellow|brown|blue|black)\b/.exec(s)?.[1] ?? 'a')[0];
    const L = ({ s: 't', w: /purple/.test(s) ? 'p' : /round|wrinkled/.test(s) ? 'r' : 'p' } as Record<string, string>)[letter] ?? letter;
    const as = (k: number) => (pair[k] === 'hetero' ? L.toUpperCase() + L : pair[k + 1] === 'recessive' || pair[k + 2] ? L + L : pair[k + 1] === 'dominant' ? L.toUpperCase().repeat(2) : null);
    const second = pair[5] || pair[7] || pair[8] ? as(5) : /\btwo\b/.test(s) ? as(1) : null;
    if (as(1) && second && !pair[4] && !pair[8]) return hit('punnett', { mode: 'cross', a: as(1)!, b: second, c_how: 'dom' });
  }

  const weigh = /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?(?:average\s+)?atomic (?:mass|weight) (?:of|for) (?:an?\s+)?([a-z]+)(?:\s+atom)?$/.exec(s);
  const alone = weigh && findElement(weigh[1]);
  if (alone) return hit('moles', { mode: 'mass', f: alone.symbol });

  // Two elements that make one thing: the reaction goes without saying.
  const made = MAKES.filter(([a, b]) => [a, b].every((f) => new RegExp(String.raw`(?<![A-Za-z])${f}(?![A-Za-z\d])`).test(t)));
  if (!/->|→|=/.test(t) && !/\bmolar|percent|empirical/.test(s)) {
    const got = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(g|grams?|mol|moles?)\s+(?:of\s+)?([A-Z][A-Za-z\d]*)/g)].map((m) => ({ v: m[1], u: /^m/.test(m[2]) ? 'mol' : 'g', f: m[3] }));
    if (made.length === 1 && got.length === 2 && got.every((g) => made[0].slice(0, 2).includes(g.f)) && /limit|excess|runs? out|how (?:much|many)|yield|left/.test(s)) return hit('stoich', { mode: 'limiting', eq: `${made[0][0]} + ${made[0][1]} -> ${made[0][2]}`, c_a: got[0].f, va: got[0].v, vaU: got[0].u, c_b2: got[1].f, vb: got[1].v, vbU: got[1].u });
    const named = /(?:grams?|mass|moles?|how much)\s+(?:of\s+)?([A-Za-z\d ]+?)\s+(?:is\s+|are\s+|can be\s+)?(?:made\s+|formed\s+|produced\s+)?(?:from|by|with|using)\s/.exec(t)?.[1];
    const goal = named && compound(named);
    const from = MAKES.filter(([a, b, c]) => c === goal && got.length === 1 && [a, b].includes(got[0].f));
    if (goal && from.length === 1) return hit('stoich', { mode: 'amounts', eq: `${from[0][0]} + ${from[0][1]} -> ${goal}`, c_a: got[0].f, amt: got[0].v, amtU: got[0].u, c_b: goal, c_ub: /\bmoles? of|how many moles/.test(s) ? 'mol' : 'g' });
  }

  const trap = /critical angle/.test(s) && new RegExp(String.raw`(?:\bn\s*=\s*|index\s*(?:of refraction\s*)?(?:of|is|=)?\s*)${N}`).exec(s)?.[1];
  if (trap && (s.match(/\d+(?:\.\d+)?/g) ?? []).length === 1 && Number(trap) > 1) return hit('optics', { mode: 'crit', find: 'tc', c_m1: 'other', n1: trap, c_m2: 'air' });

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
  // One line each: everything in the question goes in.
  const alone = (re: string) => new RegExp(String.raw`^(?:what(?:'s| is)\s+|find\s+|calculate\s+)?(?:the\s+)?${re}$`).exec(s);
  const P = String.raw`(\d+(?:\.\d+)?)`;
  let m = alone(String.raw`tension\s+(?:in|on|of)\s+(?:a\s+|the\s+)?(?:rope|string|cable|wire)\s+(?:that(?:'s| is)?\s+)?(?:holding|supporting|with|lifting)\s+(?:up\s+)?(?:an?\s+)?${P}\s*(kg|g)(?:\s+\w+)?(?:\s+(?:at rest|hanging|mass))?`);
  if (m && !/accelerat/.test(s)) return `T = m g\nm = ${m[1]} ${m[2]}\ng = 9.8 m/s^2`;
  m = alone(String.raw`mass\s+of\s+${P}\s*(ml|l|cm\^?3|cm³|m\^?3|m³)\s+(?:of\s+\w+\s+)?(?:with|if|when|at)\s+(?:a\s+|the\s+)?density\s*(?:of|is|=)?\s*${P}\s*(g\s*/\s*(?:ml|cm\^?3|cm³)|kg\s*/\s*(?:m\^?3|m³))?`);
  if (m) {
    const big = /^m\^?3|^m³/.test(m[2]);
    const cube = (u: string) => u.replace(/³/g, '^3').replace(/(?<=c?m)3/g, '^3').replace(/\^\^/g, '^').replace(/\bml\b/, 'mL').replace(/\bl\b/, 'L').replace(/\s/g, '');
    if (m[4] || !big) return `m = ρ V\nρ = ${m[3]} ${m[4] ? cube(m[4]) : 'g/mL'}\nV = ${m[1]} ${cube(m[2])}`;
  }
  m = alone(String.raw`(?:water\s+)?pressure\s+(?:at\s+(?:a\s+depth\s+of\s+)?)?${P}\s*(m|ft|km|meters?|feet)\s+(?:underwater|under\s+water|deep(?:\s+in\s+(?:the\s+)?(?:water|ocean|sea))?|below\s+the\s+surface|down)`);
  if (m) return `P = ρ g h\nρ = ${/ocean|\bsea\b/.test(s) ? 1025 : 1000} kg/m^3\ng = 9.8 m/s^2\nh = ${m[1]} ${m[2][0] === 'f' ? 'ft' : m[2] === 'km' ? 'km' : 'm'}`;
  if (alone(String.raw`(?:force\s+of\s+)?gravit(?:y|ational\s+(?:force|pull|attraction))\s+between\s+(?:the\s+)?(?:earth\s+and\s+(?:the\s+)?moon|moon\s+and\s+(?:the\s+)?earth)`)) return 'F = G M m / r^2\nG = 6.674e-11 N*m^2/kg^2\nM = 5.972e24 kg\nm = 7.348e22 kg\nr = 3.844e8 m';
  m = alone(String.raw`population\s+density\s*(?:of|if|with|for|when|:)?\s*(?:there\s+are\s+)?${P}\s*(?:people|animals|deer|fish|birds|plants|trees|\w+s)?\s*(?:in|on|per|over|and|/|,)?\s*(?:an?\s+area\s+of\s+)?${P}\s*(?:km\s*\^?2|km²|square\s+(?:km|kilometers?|miles?|mi|meters?|m)|m\s*\^?2|m²|acres|hectares)`);
  if (m) return `D = N / A\nN = ${m[1]}\nA = ${m[2]}`;
  m = alone(String.raw`relative\s+humidity\s*(?:of|if|with|for|when|:)?\s*(?:air\s+)?(?:holds?\s+|holding\s+|has\s+)?${P}\s*g\s*(?:/\s*(?:m\^?3|m³|kg))?\s*(?:of\s+(?:water\s+)?(?:out\s+of\s+)?|out\s+of\s+|/\s*|and\s+can\s+hold\s+|capacity\s+)(?:a\s+possible\s+|a\s+max(?:imum)?\s+of\s+)?${P}\s*g(?:\s*/\s*(?:m\^?3|m³|kg))?`);
  if (m && Number(m[2]) > 0) return `RH = w / c * 100\nw = ${m[1]}\nc = ${m[2]}`;
  const pull = /\bspring\b/.test(s) && /force/.test(s) && !/energy|kg|\bmass\b/.test(s) && new RegExp(String.raw`\bk\s*=\s*${N}`).exec(s)?.[1];
  const far = /(\d*\.?\d+)\s*(cm|mm|m)\b/.exec(s);
  if (pull && far && (s.match(/\d*\.?\d+/g) ?? []).length === 2) return `F = k x\nk = ${pull} N/m\nx = ${far[1]} ${far[2]}`;
  // Shapes with one formula of their own.
  m = alone(String.raw`area\s+of\s+(?:a\s+)?(?:rhombus|kite)\s+(?:with\s+)?diagonals?\s*(?:of|are|=)?\s*${P}\s*(?:and|,|by|x)\s*${P}`);
  if (m) return `A = p q / 2\np = ${m[1]}\nq = ${m[2]}`;
  m = alone(String.raw`area\s+of\s+(?:a\s+)?(?:regular\s+)?(hexagon|pentagon|octagon|equilateral\s+triangle)\s+(?:with\s+|whose\s+)?(?:a\s+)?(?:side(?:s|\s+lengths?)?)\s*(?:of|is|are|=)?\s*${P}`);
  if (m) { const k = { hexagon: 6, pentagon: 5, octagon: 8 }[m[1]]; return k ? `A = n s^2 / (4 tan(π / n))\nn = ${k}\ns = ${m[2]}` : `A = sqrt(3) / 4 * s^2\ns = ${m[2]}`; }
  m = alone(String.raw`(?:length\s+of\s+(?:the\s+)?)?(?:space\s+|body\s+)?diagonal\s+of\s+a\s+cube\s+(?:with\s+|whose\s+)?(?:a\s+)?(?:side(?:s|\s+lengths?)?|edge(?:s|\s+lengths?)?)\s*(?:of|is|are|=)?\s*${P}`);
  if (m) return `d = s * sqrt(3)\ns = ${m[1]}`;
  m = /^(?:split|divide|share)?\s*(?:in\s+the\s+|the\s+|a\s+)?ratio\s+(?:of\s+|is\s+)?(\d+)\s*:\s*(\d+)\s*,?\s*(?:with\s+|and\s+)?(?:a\s+|the\s+)?total\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)$/.exec(s);
  if (m) return `x = ${m[3]} / (${m[1]} + ${m[2]})\nA = ${m[1]} x\nB = ${m[2]} x`;
  // Doubling, with the two times in whatever units they came in.
  const twice = /doubl\w+\s+(?:in\s+\w+\s+)?every\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|h(?:ou)?rs?|h|days?|weeks?|years?)/.exec(s);
  const later = /(?:after|in|for|at the end of)\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|h(?:ou)?rs?|h|days?|weeks?|years?)\b/.exec(twice ? s.replace(twice[0], ' ') : '');
  const begin = /(\d+(?:\.\d+)?)\s+(?:\w+\s+)?(?:bacteria|cells|people|rabbits|yeast|microbes|insects|fish|mice)/.exec(s);
  if (twice && later && begin && (s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).length === 3 && twice[2][0] !== later[2][0]) {
    const u = (w: string) => ({ m: 'min', h: 'h', d: 'day', w: 'week', y: 'yr' })[w[0]]!;
    return `N = N_0 * 2^(t / T)\nN_0 = ${begin[1]}\nt = ${later[1]} ${u(later[2])}\nT = ${twice[1]} ${u(twice[2])}`;
  }
  const [o, i] = ['o', 'i'].map((c) => new RegExp(String.raw`\bd_?${c}\s*=\s*${N}`).exec(s)?.[1]);
  if (o && i && /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?magnification\b/.test(s)) return `M = -d_i / d_o\nd_i = ${i}\nd_o = ${o}`;
  return null;
}
