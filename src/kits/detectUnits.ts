import { dimEq, parseUnit } from '../math/formula/units';
import { findElement } from '../science/elements';
import { molarMass, parseFormula } from '../science/chem/formula';
import { amounts } from './detect';
import { easier } from './units';

/**
 * Questions one formula answers, told apart by their units. "Gravity between
 * 1000 kg and 2000 kg 5 m apart" is two masses and a length: a row fires when its
 * words are there and the numbers are exactly the kinds it needs. One number more
 * or a twist in the wording, and it's left for something that can really read it.
 */

const KINDS: [string, string][] = [['len', 'm'], ['mass', 'kg'], ['time', 's'], ['speed', 'm/s'], ['acc', 'm/s^2'], ['force', 'N'], ['energy', 'J'], ['watt', 'W'], ['freq', 'Hz'], ['amp', 'A'], ['volt', 'V'], ['ohm', 'Ω'], ['vol', 'm^3'], ['mol', 'mol'], ['charge', 'C']];
function kindOf(u: string): string {
  if (/^(?:rad\/s|rpm)$/.test(u)) return 'spin';
  try { const d = parseUnit(u).dim; return u ? KINDS.find(([, x]) => dimEq(d, parseUnit(x).dim))?.[0] ?? '' : ''; } catch { return ''; }
}
interface Measured { v: string; k: string; u: string; q: string }
function measured(raw: string): Measured[] {
  const out = amounts(easier(raw)).map((a) => { const k = kindOf(a.u); return { v: a.v, k, u: k ? a.u : '', q: k ? `${a.v} ${a.u}` : a.v }; });
  // "At 40 and 60 km/h": the first one means km/h too.
  return out.map((a, j) => { const b = out[j + 1]; return !a.k && b && /^(?:speed|len|mass|force)$/.test(b.k) ? { ...b, v: a.v, q: `${a.v} ${b.u}` } : a; });
}

const G = 'g = 9.8 m/s^2';
/** In g/mL at room temperature. */
const DENSITY: Record<string, number> = { water: 1, gold: 19.3, silver: 10.5, iron: 7.87, aluminum: 2.7, aluminium: 2.7, copper: 8.96, lead: 11.3, mercury: 13.6, ice: 0.917, platinum: 21.5, zinc: 7.14 };
const INERTIA: [RegExp, string, string][] = [
  [/hoop|\bring\b|thin[- ](?:walled )?(?:cylinder|cylindrical)|hollow cylinder/, '1', 'r'],
  [/(?:hollow|thin)[- ](?:\w+ )?sphere|spherical shell/, '2/3', 'r'],
  [/\bsphere\b|\bball\b/, '2/5', 'r'],
  [/\bdis[ck]\b|\bcylinder\b/, '1/2', 'r'],
  [/\brod\b.*\bend\b|\bend\b.*\brod\b/, '1/3', 'L'],
  [/\brod\b/, '1/12', 'L'],
];
/** Words that change the sum, so one plain formula would be wrong. */
const TWIST = /\b(?:twice|half|double|triple|friction|air resistance|drag|percent|%|efficien\w*|lost|loses|loss|if (?:the|it|its) .* (?:is|were) (?:doubled|halved|tripled)|ratio|compare|then|other|another|bounce\w*|angle|degrees|incline|ramp|initial\w*|thrown|throws|launched|upward|moon|mars|jupiter)\b/;

type Row = [needs: string, words: RegExp, make: (q: Measured[], s: string) => string | null];
const ROWS: Row[] = [
  ['len', /(?=.*\b(?:how long|time|when)\b)(?=.*\b(?:fall|falls|falling|dropped|drop|drops|hit the ground)\b)/, ([h]) => `t = sqrt(2 h / g)\nh = ${h.q}\n${G}`],
  ['len', /(?=.*\b(?:speed|fast|velocity)\b)(?=.*(?:\bbottom\b|\b(?:hits?|hitting|reach\w*) the ground\b|\b(?:falling|dropped|falls|dropping)\b))/, ([h]) => `v = sqrt(2 g h)\n${G}\nh = ${h.q}`],
  ['mass mass len', /\bgravit\w*\b.*\b(?:between|apart)\b/, ([a, b, r]) => `F = G M m / r^2\nG = 6.674e-11 N*m^2/kg^2\nM = ${a.q}\nm = ${b.q}\nr = ${r.q}`],
  ['speed speed', /(?=.*\b(?:river|current|stream|crosswind|perpendicular|right angles?|across|north)\b)(?=.*\b(?:resultant|speed|velocity|how fast)\b)(?=.*\b(?:across|crosswind|perpendicular|right angles?|north\b.*\b(?:east|west))\b)/, ([a, b], s) => (/upstream|downstream|against|how (?:far|long)/.test(s) ? null : `v = sqrt(a^2 + b^2)\na = ${a.q}\nb = ${b.q}`)],
  ['len speed speed', /(?=.*\b(?:toward|towards)\s+each\s+other)(?=.*\b(?:when|how long|time)\b)/, ([d, a, b]) => `t = d / (v_1 + v_2)\nd = ${d.q}\nv_1 = ${a.q}\nv_2 = ${b.q}`],
  ['len speed speed', /(?=.*\b(?:catch(?:es)? up|catch|overtakes?)\b)(?=.*\b(?:when|how long|time)\b)(?=.*\bahead\b)/, ([d, a, b]) => (a.u !== b.u || Number(a.v) === Number(b.v) ? null : `t = d / (v_1 - v_2)\nd = ${d.q}\nv_1 = ${Number(a.v) > Number(b.v) ? a.q : b.q}\nv_2 = ${Number(a.v) > Number(b.v) ? b.q : a.q}`)],
  ['spin len', /\b(?:speed|linear|tangential|velocity)\b/, ([w, r], s) => (/accel|diameter/.test(s) ? null : `v = ω r\nω = ${w.q}\nr = ${r.q}`)],
  ['mass len', /\bmoment\s+of\s+inertia\b/, ([m, r], s) => { const k = INERTIA.find(([re]) => re.test(s)); return k && !/diameter/.test(s) ? `I = ${k[1]} * m * ${k[2]}^2\nm = ${m.q}\n${k[2]} = ${r.q}` : null; }],
  ['mass speed speed', /\bchange\s+(?:in|of)\s+(?:its\s+|the\s+)?momentum\b|\bimpulse\b/, ([m, a, b], s) => (/\bfrom\b.*\bto\b/.test(s) && !/opposite|back|rebound|reverse/.test(s) ? `Δp = m (v - v_0)\nm = ${m.q}\nv_0 = ${a.q}\nv = ${b.q}` : null)],
  ['time speed', /\becho\b/, ([t, v]) => `d = v t / 2\nv = ${v.q}\nt = ${t.q}`],
  ['time', /\becho\b/, ([t]) => `d = v t / 2\nv = 343 m/s\nt = ${t.q}`],
  ['freq', /(?=.*\bwavelength\b)(?=.*\b(?:sound|in air|note|tone)\b)/, ([f]) => `λ = v / f\nv = 343 m/s\nf = ${f.q}`],
  ['len', /(?=.*\bfrequency\b)(?=.*\b(?:sound|in air|note|tone)\b)/, ([l]) => `f = v / λ\nv = 343 m/s\nλ = ${l.q}`],
  // Megahertz and up is radio or light, unless it says otherwise.
  ['freq', /^(?!.*\b(?:sound|ultrasound|water|string|rope|tone|speed)\b).*\bwavelength\b/, ([f]) => (/^[MGTP]Hz$/.test(f.u) ? `λ = c / f\nc = 299792458 m/s\nf = ${f.q}` : null)],
  ['force len', /^(?:what(?:'s| is)\s+|find\s+|calculate\s+)?(?:the\s+)?work\b(?!.*\b(?:spring|stretch\w*|compress\w*)\b)/, ([F, d]) => `W = F d\nF = ${F.q}\nd = ${d.q}`],
  ['charge time', /\bcurrent\b/, ([q, t]) => `I = Q / t\nQ = ${q.q}\nt = ${t.q}`],
  ['speed acc', /\b(?:stopping|braking)\s+distance\b|\bhow far\b.*\bstop\b/, ([v, a]) => `d = v^2 / (2 a)\nv = ${v.q}\na = ${a.q}`],
  ['force', /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?mass\s+of\b/, ([W]) => `m = W / g\nW = ${W.q}\n${G}`],
  ['amp time', /\bcharge\b/, ([i, t]) => `Q = I t\nI = ${i.q}\nt = ${t.q}`],
  ['len', /\b(?:electric |electrostatic |coulomb )?(?:force|repulsion|attraction)\b.*\bbetween\s+(?:two\s+)?(?:electrons|protons|an?\s+(?:electron|proton)\s+and\s+an?\s+(?:electron|proton))/, ([r]) => `F = k e^2 / r^2\nk = 8.988e9 N*m^2/C^2\ne = 1.602e-19 C\nr = ${r.q}`],
  ['mass', /\bvolume\b.*\bof\b/, ([m], s) => { const d = stuff(s); return d ? `V = m / ρ\nm = ${m.q}\nρ = ${d} g/mL\nV in ${/^k|^lb/.test(m.u) ? 'L' : 'mL'}` : null; }],
  ['vol', /\b(?:mass|weight|weigh|heavy|how many (?:grams|kg|kilograms))\b/, ([V], s) => { const d = stuff(s); return d ? `m = ρ V\nρ = ${d} g/mL\nV = ${V.q}\nm in ${/^(?:mL|cm)/.test(V.u) ? 'g' : 'kg'}` : null; }],
  ['vol', /(?=.*\b(?:how many moles|moles)\b)(?=.*\bstp\b)/, ([V]) => `n = V / V_m\nV = ${V.q}\nV_m = 22.4 L/mol`],
  ['mol', /(?=.*\b(?:volume|how many (?:liters|litres|l)|liters)\b)(?=.*\bstp\b)/, ([n]) => `V = n V_m\nn = ${n.q}\nV_m = 22.4 L/mol`],
  ['mol mass', /\bmolality\b/, ([n, m], s) => (/\bsolution\b/.test(s) ? null : `b = n / m\nn = ${n.q}\nm = ${m.q}`)],
  ['len mass', /\b(?:bmi|body mass index)\b/, ([h, m]) => `BMI = m / h^2\nm = ${m.q}\nh = ${h.q}`],
  ['len len', /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?(?:stream |topographic |map |average )?gradient\b/, ([a, b]) => (a.u === b.u ? null : `G = Δh / d\nΔh = ${a.q}\nd = ${b.q}`)],
  ['speed time', /(?=.*\b(?:0|zero|rest)\b)(?=.*\bhow far\b)/, ([v, t]) => `d = v t / 2\nv = ${v.q}\nt = ${t.q}`],
  ['freq', /\bperiod\b/, ([f]) => `T = 1 / f\nf = ${f.q}`],
  ['len speed', /(?=.*\b(?:period|how long|time)\b)(?=.*\b(?:circle|circular|orbit|around|track)\b)(?=.*\bradius\b)/, ([r, v]) => `T = 2 π r / v\nr = ${r.q}\nv = ${v.q}`],
];
function stuff(s: string): number | null {
  const names = Object.keys(DENSITY).filter((x) => new RegExp(String.raw`\b${x}\b`).test(s));
  return names.length === 1 && !/density|displace|vapou?r|evaporat|boil|melt|heat|ore|\bin (?:the )?water/.test(s) ? DENSITY[names[0]] : null;
}

export function unitFormula(raw: string): string | null {
  const t = raw.trim().replace(/[−–]/g, '-').replace(/\?+$|(?<![.\s])\.$/, '');
  const s = t.toLowerCase();
  if (s.length > 170) return null;
  const got = measured(t);
  if (got.length && got.length < 4 && !TWIST.test(s.replace(/each other/g, 'together'))) {
    // "From 0" and "from rest" say the same.
    const q = got.filter((a) => !(Number(a.v) === 0 && /\b(?:0|zero)\s+to\b/.test(s)));
    for (const [needs, words, make] of ROWS) {
      if (!words.test(s)) continue;
      const want = needs.split(' ');
      if (want.length !== q.length) continue;
      const left = [...q];
      const args = want.map((k) => { const j = left.findIndex((a) => a.k === k); return j < 0 ? null : left.splice(j, 1)[0]; });
      const f = args.every(Boolean) ? make(args as Measured[], s) : null;
      if (f) return f;
    }
  }

  // Pushed one way, rubbed the other: friction is named, so it's clear which is which.
  const rub = /\bfriction\s*(?:force\s*)?(?:of|is|=)?\s*(\d+(?:\.\d+)?)\s*n\b/.exec(s) ?? /(\d+(?:\.\d+)?)\s*n(?:ewtons?)?\s+(?:of\s+)?friction/.exec(s);
  if (rub && /\baccelerat/.test(s) && got.length === 3 && !/coefficient|incline|ramp|angle|μ/.test(s)) {
    const f = rub[1];
    const m = got.find((a) => a.k === 'mass');
    const push = got.find((a) => a.k === 'force' && a.v !== f);
    if (m && push && got.filter((a) => a.k === 'force').length === 2) return `a = (F - f) / m\nF = ${push.q}\nf = ${f} N\nm = ${m.q}`;
  }

  // A wave on a string, by how heavy each meter is.
  const thin = /(\d*\.?\d+(?:e-?\d+)?)\s*(k?g)\s*\/\s*m\b/.exec(s);
  const pulled = got.find((a) => a.k === 'force');
  if (thin && pulled && /\bwaves?\b/.test(s) && /\b(?:speed|velocity|how fast)\b/.test(s) && got.length === 2) return `v = sqrt(F / μ)\nF = ${pulled.q}\nμ = ${thin[1]} ${thin[2]}/m`;

  let m: RegExpExecArray | null;
  const LEAD = String.raw`^(?:what(?:'s| is| are)\s+|find\s+|calculate\s+)?(?:the\s+)?(?:how\s+many\s+)?(?:number\s+of\s+)?`;
  // Percents, backwards: how much came out, or had to go in.
  const share = /(\d+(?:\.\d+)?)\s*%/.exec(s)?.[1];
  const near = (words: string) => new RegExp(String.raw`\b(?:${words})\b(?:\s+(?:yield|work|energy|is|was|of|=))*\s*(\d+(?:\.\d+)?)\s*(k?j|k?w|g|kg|mol|grams?)?\b|(\d+(?:\.\d+)?)\s*(k?j|k?w|g|kg|mol|grams?)\s+(?:of\s+)?(?:${words})\b`).exec(s);
  const read = (x: RegExpExecArray | null) => x && { v: x[1] ?? x[3], u: { j: ' J', kj: ' kJ', w: ' W', kw: ' kW', g: ' g', gram: ' g', grams: ' g', kg: ' kg', mol: ' mol' }[x[2] ?? x[4] ?? ''] ?? '' };
  if (/\befficien/.test(s) && !/engine|carnot/.test(s)) {
    const [came, went, lost] = [read(near('output|puts out|useful|out')), read(near('input|puts? in|uses?|used|supplied|in')), read(near('wastes?|wasted|loses|lost'))];
    if (share && got.length === 2 && went && !came) return `W_out = e / 100 * W_in\ne = ${share}\nW_in = ${went.v}${went.u}`;
    if (share && got.length === 2 && came && !went) return `W_in = W_out * 100 / e\ne = ${share}\nW_out = ${came.v}${came.u}`;
    if (!share && got.length === 2 && came && lost && !went) return `e = W_out / (W_out + W_lost) * 100\nW_out = ${came.v}${came.u}\nW_lost = ${lost.v}${lost.u}`;
  }
  if (share && /\bpercent yield|% yield|yield (?:is|was|of)\b/.test(s) && got.length === 2) {
    const [real, most] = [read(near('actual')), read(near('theoretical|expected|maximum'))];
    if (most && !real) return `A = Y / 100 * T\nY = ${share}\nT = ${most.v}${most.u}`;
    if (real && !most) return `T = A * 100 / Y\nY = ${share}\nA = ${real.v}${real.u}`;
  }
  if ((m = /\bmechanical advantage\b.*?\b(\d+|two|three|four|five|six)\s+(?:supporting\s+)?(?:ropes?|strands?|rope segments|cables|strings)\b/.exec(s)) && got.length <= 1) return `MA = n\nn = ${{ two: 2, three: 3, four: 4, five: 5, six: 6 }[m[1]] ?? m[1]}`;
  // A first-order reaction only has one half-life.
  if (/\bfirst[- ]order\b/.test(s) && /\bhalf[- ]life\b/.test(s) && got.length === 1) {
    if (got[0].k === 'time' && /\brate constant\b|\bk\b/.test(s)) return `k = ln(2) / T\nT = ${got[0].q}`;
    const k = /\bk\s*(?:=|is|of)\s*(\d*\.?\d+(?:e-?\d+)?)\s*(?:\/\s*s|s\^?-1|1\/s)?/.exec(s)?.[1] ?? /rate constant\s*(?:=|is|of)?\s*(\d*\.?\d+(?:e-?\d+)?)/.exec(s)?.[1];
    if (k) return `T = ln(2) / k\nk = ${k}`;
  }
  // Counting what's in an atom.
  if ((m = new RegExp(String.raw`${LEAD}neutrons\s+(?:are\s+(?:there\s+)?)?(?:in|does|of)\s+(?:an?\s+(?:atom\s+of\s+)?)?([a-z]+)[- ]?(\d{1,3})(?:\s+(?:have|atom))?$`).exec(s))) {
    const el = findElement(m[1]);
    if (el && Number(m[2]) >= el.z) return `N = A - Z\nA = ${m[2]}\nZ = ${el.z}`;
  }
  if ((m = new RegExp(String.raw`${LEAD}(?:protons|electrons)\s+(?:are\s+(?:there\s+)?)?(?:in|does|of)\s+(?:an?\s+(?:atom\s+of\s+)?)?([a-z]+)(?:[- ]?\d{1,3})?(?:\s+(?:have|atom))?$`).exec(s))) {
    const el = findElement(m[1]);
    if (el) return `${/protons/.test(s) ? 'protons' : 'electrons'} = Z\nZ = ${el.z}`;
  }
  // Sunlight's trip: how far, at the speed of light.
  if (/\blight\b/.test(s) && /\bsun\b/.test(s) && /\b(?:how long|time)\b/.test(s) && !got.length && !/year/.test(s)) return 't = d / c\nd = 1.496e11 m\nc = 2.998e8 m/s\nt in min';
  if ((m = /\b(\d+(?:\.\d+)?|two|three|four|five)\s+half[- ]li(?:ves|fe)/.exec(s)) && /\b(?:how (?:old|long)|age|rock)\b/.test(s) && !/%|percent|left|remain/.test(s)) {
    const T = got.find((a) => a.k === 'time') ?? null;
    const big = /(\d+(?:\.\d+)?)\s+(million|billion|thousand)\s+years/.exec(s);
    const each = big ? `${Number(big[1]) * { thousand: 1e3, million: 1e6, billion: 1e9 }[big[2]]!} yr` : T?.q;
    if (each) return `t = n T\nn = ${{ two: 2, three: 3, four: 4, five: 5 }[m[1]] ?? m[1]}\nT = ${each}`;
  }
  // Strong acid, strong base, one H⁺ for one OH⁻: the moles have to match.
  const [acid, base] = [/\b(HCl|HNO3|HBr|HI|HClO4)\b/i, /\b(NaOH|KOH|LiOH)\b/i].map((r) => r.exec(t));
  if (acid && base && /neutrali[sz]e|titrat|equivalence/.test(s) && !/\bph\b/.test(s)) {
    const pairs = [...t.matchAll(/(?:(\d+(?:\.\d+)?)\s*(mL|L)\s*(?:of\s+)?)?(\d*\.?\d+)\s*M\s*(?:of\s+)?(\w+)/g)];
    const [a, b] = pairs.sort((p, q) => (q[1] ? 1 : 0) - (p[1] ? 1 : 0));
    if (pairs.length === 2 && a[1] && !b[1] && a[4].toLowerCase() !== b[4].toLowerCase() && got.length === 3) return `V_2 = M_1 V_1 / M_2\nM_1 = ${a[3]} mol/L\nV_1 = ${a[1]} ${a[2]}\nM_2 = ${b[3]} mol/L\nV_2 in ${a[2]}`;
  }
  // Two or three isotopes: each mass by its share.
  if (/\b(?:average|atomic)\s+(?:atomic\s+)?mass\b/.test(s) && /%/.test(s) && !/\bfind the (?:percent|abundance)/.test(s)) {
    const pct = [...s.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((x) => x[1]);
    const rest = s.replace(/\d+(?:\.\d+)?\s*%/g, ' ').match(/(?<![a-z-])\d+(?:\.\d+)?/g) ?? [];
    if (pct.length > 1 && pct.length < 4 && rest.length === pct.length && Math.abs(pct.reduce((a, b) => a + Number(b), 0) - 100) < 0.05) return `M = (${pct.map((_, j) => `p_${j + 1} * m_${j + 1}`).join(' + ')}) / 100\n${pct.map((p, j) => `p_${j + 1} = ${p}\nm_${j + 1} = ${rest[j]}`).join('\n')}`;
  }
  if ((m = /^(?:what(?:'s| is)\s+|find\s+|calculate\s+)?(?:the\s+)?density\s+of\s+([a-z\d ]+?)(?:\s+gas)?\s+at\s+stp$/i.exec(t))) {
    const gas = { oxygen: 'O2', hydrogen: 'H2', nitrogen: 'N2', chlorine: 'Cl2', helium: 'He', argon: 'Ar', neon: 'Ne', methane: 'CH4', 'carbon dioxide': 'CO2', ammonia: 'NH3' }[m[1].toLowerCase()] ?? m[1];
    const f = parseFormula(gas);
    if (f.ok) return `d = M / V_m\nM = ${Number(molarMass(f.formula).toPrecision(5))} g/mol\nV_m = 22.4 L/mol`;
  }
  // Doubling, backwards: how long until there's this much.
  if ((m = /doubl\w+\s+every\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|h(?:ou)?rs?|days?|weeks?|years?)\b.*?\b(?:from\s+)?(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)$/.exec(s.replace(/(\d),(?=\d{3})/g, '$1'))) && Number(m[4]) > Number(m[3])) return `t = T * log(N / N_0) / log(2)\nT = ${m[1]} ${{ m: 'min', h: 'h', d: 'day', w: 'week', y: 'yr' }[m[2][0]]}\nN = ${m[4]}\nN_0 = ${m[3]}`;
  if (/\bcardiac output\b/.test(s)) {
    const hr = /(?:heart rate|hr|pulse)\s*(?:of|is|=)?\s*(\d+)/.exec(s)?.[1];
    const sv = /(?:stroke volume|sv)\s*(?:of|is|=)?\s*(\d+)/.exec(s)?.[1];
    if (hr && sv && got.length === 2) return `CO = HR * SV\nHR = ${hr}\nSV = ${sv}`;
  }
  const g = [String.raw`(?:d(?:elta\s*)?|δ|Δ)\s*h\s*(?:=|is|of)?\s*(-?\d+(?:\.\d+)?)\s*(k?j)?`, String.raw`(?:d(?:elta\s*)?|δ|Δ)\s*s\s*(?:=|is|of)?\s*(-?\d+(?:\.\d+)?)\s*(k?j)?`].map((r) => new RegExp(String.raw`(?<![a-z])${r}`).exec(s));
  const T = /\b(?:t|temperature|at)\s*(?:=|is|of)?\s*(\d+(?:\.\d+)?)\s*(k|°?\s*c)?\b/.exec(s);
  if (/gibbs|free energy|(?:d(?:elta\s*)?|δ)\s*g\b/.test(s) && g[0] && g[1] && T && got.length === 3) return `ΔG = H - T S\nH = ${g[0][1]} ${g[0][2] === 'j' ? 'J' : 'kJ'}\nT = ${/c/.test(T[2] ?? '') ? Number(T[1]) + 273.15 : T[1]} K\nS = ${g[1][1]} ${g[1][2] === 'kj' ? 'kJ' : 'J'}/K`;
  if ((m = /^(?:what(?:'s| is)\s+|find\s+)?(?:the\s+)?rotational\s+(?:kinetic\s+)?energy\b.*?\bi\s*=\s*(\d*\.?\d+)[^\d=]*?(?:w|ω|omega)\s*=\s*(\d*\.?\d+)/.exec(s)) && got.length === 2) return `KE = I ω^2 / 2\nI = ${m[1]} kg*m^2\nω = ${m[2]} rad/s`;
  return null;
}
