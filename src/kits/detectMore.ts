import type { DetectedProblem } from '../math/detect';
import type { Inputs } from './kit';
import { Rational } from '../math/rational';
import { readParts } from './math/like';

/**
 * Algebra 2, precalculus, calculus and statistics asked in one short line:
 * "remainder when x^3 - 2x + 1 is divided by x - 2", "95% confidence interval
 * mean 50 sd 10 n 25". Like detectMath, each has to match the whole line.
 */

const hit = (type: DetectedProblem['type'], inputs: Inputs): DetectedProblem => ({ type, inputs });
const N = String.raw`(-?\d*\.?\d+(?:\/\d+)?)`;
const LEAD = String.raw`(?:(?:what(?:'s|’s|s| is| are)?|find|calculate|compute|give|determine|state)\s+)?(?:the\s+)?`;
const line = (body: string) => new RegExp(`^${LEAD}${body}$`);
/** Something with an x in it and no "=". */
const F = String.raw`((?:(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*)?[^=<>?]*x[^=<>?]*)`;
const POLY = String.raw`([-+\d\s.()^²³*]*x[-+\d\s.()x^²³*]*)`;
const bare = (f: string) => f.replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*/i, '').trim();
/** No words left in it. */
const math = (f: string) => !/[a-wyz]{2,}/i.test(f.replace(/sqrt|abs|sin|cos|tan|sec|csc|cot|log|ln|exp|cbrt|pi/gi, ''));
const high = (f: string) => /x\s*\^\s*(?:[3-9]|\d\d)|x\s*[³⁴⁵]|\).*x.*\).*x/.test(f);
const labelled = (s: string, name: string) => new RegExp(String.raw`(?:^|[^a-z])(?:${name})\s*(?:is|of|=|:)?\s*${N}(?![\d.])`).exec(s)?.[1];

export function moreMath(raw: string): DetectedProblem | null {
  const t = raw.trim().replace(/[−–]/g, '-');
  const s = t.toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  if (s.length > 160) return null;
  let m: RegExpExecArray | null;

  // Factoring with more than one letter in it.
  if ((m = /^factor(?:i[sz]e)?\s+(?:completely\s*:?\s+|fully\s+)?(.+?)(?:\s+(?:completely|fully))?$/i.exec(t)) && !/[=<>,|]/.test(m[1])) {
    const e = m[1];
    if (new Set(e.match(/[a-z]/gi)).size > 1 && !/[a-z]{5,}|\d\s+[a-z]{2,}|[a-z]{2,}\s+[a-z]{2,}|sin|cos|tan|log|sqrt/i.test(e)) try { if (readParts(e).flatMap((p) => p.list).length > 1) return hit('polynomials', { mode: 'factor', f: e.trim() }); } catch { /* not this kind */ }
  }

  if ((m = line(String.raw`end\s+behaviou?r\s+(?:of|for)\s+(?:the\s+(?:function|polynomial|graph(?:\s+of)?)\s+)?${F}`).exec(s)) && new RegExp(`^${POLY}$`).test(bare(m[1]))) return hit('polynomials', { mode: 'roots', f: bare(m[1]) });
  if ((m = line(String.raw`(?:(?:find|do)\s+(?:the\s+)?)?(?:partial\s+fractions?(?:\s+(?:decomposition|expansion))?)\s*(?:of|for|:)?\s*(.+)`).exec(s)) && /\/.*x/.test(m[1]) && !/[a-z]{2,}/.test(m[1])) return hit('rational', { mode: 'split', e: m[1].trim() });
  if ((m = /^(?:split|decompose|write)\s+(.+?)\s+(?:up\s+)?(?:into|as|using|with)\s+(?:a\s+sum\s+of\s+)?partial\s+fractions$/.exec(s)) && /\/.*x/.test(m[1])) return hit('rational', { mode: 'split', e: m[1].trim() });
  // Binary, octal and hex.
  const BASE = String.raw`(binary|bin|base[- ]?2|octal|oct|base[- ]?8|decimal|dec|denary|base[- ]?10|hexadecimal|hex|base[- ]?16)`;
  const baseOf = (w: string) => (/^b(?:in|.*2$)/.test(w) ? '2' : /^o|8$/.test(w) ? '8' : /^h|16$/.test(w) ? '16' : '10');
  if ((m = new RegExp(String.raw`^${LEAD}(?:convert\s+|change\s+|write\s+|turn\s+)?(?:the\s+)?(?:${BASE}\s+(?:number\s+)?)?(0x|0b|#)?([\da-f]+)\s*(?:(?:from\s+|in\s+|_)?${BASE}(?:\s+number)?)?\s+(?:to|in|into|as|=)\s+(?:an?\s+)?${BASE}(?:\s+number)?$`).exec(s)) && /\d/.test(m[3] + (/^[a-f]+$/.test(m[3]) ? '0' : ''))) {
    const to = baseOf(m[5]);
    const said = m[1] ?? m[4];
    const from = said ? baseOf(said) : m[2] ? (m[2] === '0b' ? '2' : '16') : /[a-f]/.test(m[3]) ? '16' : to !== '10' ? '10' : /^[01]{3,}$/.test(m[3]) ? '2' : '';
    if (from && from !== to) return hit('numbers', { mode: 'bases', v: m[3].toUpperCase(), c_in: from, c_out: to });
  }
  // The corner of a graph with bars in it.
  if ((m = line(String.raw`(?:vertex|corner)\s+(?:of|for)\s+(?:the\s+(?:graph|function)\s+(?:of\s+)?)?(?:(?:y|f\s*\(x\))\s*=\s*)?(-?\d*(?:\.\d+)?|-?\d+\/\d+)\s*\*?\s*(?:\|\s*x\s*(?:([-+])\s*(\d+(?:\.\d+)?)\s*)?\||abs\(\s*x\s*(?:([-+])\s*(\d+(?:\.\d+)?)\s*)?\))\s*(?:([-+])\s*(\d+(?:\.\d+)?))?`).exec(s))) {
    const [sign, h] = [m[2] ?? m[4], m[3] ?? m[5]];
    return hit('transforms', { mode: 'graph', c_parent: 'abs', a: m[1] === '' ? '1' : m[1] === '-' ? '-1' : m[1], h: h ? `${sign === '+' ? '-' : ''}${h}` : '0', k: m[7] ? `${m[6] === '-' ? '-' : ''}${m[7]}` : '0', b: '' });
  }
  // The line that cuts a segment in half, square to it.
  if (/\bperpendicular bisector\b/.test(s)) {
    const p = [...s.matchAll(/\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g)].map((q) => [Rational.parse(q[1])!, Rational.parse(q[2])!]);
    if (p.length !== 2) return null;
    const [dx, dy] = [p[1][0].sub(p[0][0]), p[1][1].sub(p[0][1])];
    const [mx, my] = [0, 1].map((k) => p[0][k].add(p[1][k]).div(Rational.of(2)));
    if (!dy.isZero()) return hit('pointSlope', { mode: 'slope', x1: mx.toString(), y1: my.toString(), m: dx.div(dy).neg().toString(), x2: '', y2: '' });
    return dx.isZero() ? null : hit('distance', { x1: p[0][0].toString(), y1: p[0][1].toString(), x2: p[1][0].toString(), y2: p[1][1].toString() });
  }
  if ((m = line(String.raw`(\d+(?:\.\d+)?)\s*(?:%|percent)\s+(?:off|discount\s+on)\s+(?:of\s+)?\$?(\d+(?:\.\d+)?)`).exec(s))) return hit('percent', { mode: 'price', price: m[2], off: m[1], tax: '' });
  // A planet goes around the sun, so that's what's in the middle, not the planet.
  if ((m = /\b(?:orbital\s+)?period\s+of\s+(?:the\s+)?(?:planet\s+)?(?:mercury|venus|earth|mars|jupiter|saturn|uranus|neptune|pluto)\b(?!'s)/.exec(s)) && !/satellite|moon|altitude|above|rotat|\bkg\b/.test(s)) {
    const far = /(\d*\.?\d+(?:e\d+|\s*(?:x|×|\*)\s*10\s*\^\s*\d+)?)\s*(km|m|au|million km)\b/.exec(s.slice(m.index + m[0].length));
    if (far) {
      const v = Number(far[1].replace(/\s*(?:x|×|\*)\s*10\s*\^\s*/, 'e'));
      const a = v / { au: 1, m: 1.495978707e11, km: 1.495978707e8, 'million km': 149.5978707 }[far[2]]!;
      if (a > 0.01) return hit('sky', { mode: 'kepler', a: String(Number(a.toPrecision(4))) });
    }
  }
  if ((m = /^solve\s+(?:the\s+|a\s+)?triangle\s*:?\s*(?:with\s+)?(?:sides?\s*(?:of\s+)?)?(\d+(?:\.\d+)?)\s*,?\s*(?:and\s+)?(\d+(?:\.\d+)?)\s*,?\s*(?:and\s+)?(\d+(?:\.\d+)?)$/.exec(s))) return hit('lawCosines', { mode: 'angle', a: m[1], b: m[2], c: m[3] });
  if ((m = line(String.raw`sum\s+of\s+(?:the\s+|an?\s+)?(?:first\s+(\d+)\s+terms\s+of\s+)?(?:the\s+|an?\s+)?(?:arithmetic|geometric)\s+(?:series|sequence|progression)\s*:?\s*(-?[\d.]*\d(?:\s*[,+\s]\s*-?[\d.]*\d){2,}?)\s*[,+]?\s*(?:\.{2,}|…)?\s*(?:,|for|to|with)?\s*(?:the\s+)?(?:first\s+)?(?:(\d+)\s+terms)?`).exec(s)) && (m[1] ?? m[3])) return hit('sequences', { terms: m[2].split(/[,+\s]+/).join(', '), n: m[1] ?? m[3] });
  // A sum on two dice, or a number one die can't show.
  if ((m = line(String.raw`(?:probability|chances?|odds)\s+of\s+(?:rolling|getting)\s+(?:an?\s+)?(?:(sum|total)\s+of\s+)?(\d{1,2})(?:\s+(?:with|on|using)\s+(?:two|2|a pair of)\s+(dice))?`).exec(s)) && (m[1] || (m[3] && Number(m[2]) > 6)) && Number(m[2]) > 1 && Number(m[2]) < 13) return hit('probability', { mode: 'one', k: String(6 - Math.abs(7 - Number(m[2]))), n: '36' });
  if ((m = line(String.raw`(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+what\s+(?:number\s+)?is\s+(\d+(?:\.\d+)?)`).exec(s))) return hit('percent', { mode: 'of', part: m[2], pct: m[1] });
  if ((m = line(String.raw`(?:what\s+)?(?:fraction|part)\s+(?:is\s+)?(\d+)\s+(?:out\s+)?of\s+(\d+)`).exec(s))) return hit('numbers', { mode: 'fractions', e: `${m[1]}/${m[2]}` });
  if ((m = line(String.raw`(\d)(?:th|rd|nd)\s+root\s+of\s+(\d+(?:\.\d+)?)`).exec(s)) && Number(m[1]) > 3) return hit('exponents', { mode: 'power', base: m[2], exp: `1/${m[1]}` });
  if ((m = line(String.raw`(?:5|five)[- ]number\s+summary\s*(?:of|for|:)?\s*(-?[\d.]+(?:[\s,]+-?[\d.]+){3,})`).exec(s))) return hit('spread', { mode: 'box', list: m[1].split(/[\s,]+/).join(', ') });
  if ((m = line(String.raw`(?:(sales\s+tax|tax)|(discount))\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)\s+(?:on|of)\s+(?:a\s+)?\$?(\d+(?:\.\d+)?)`).exec(s))) return hit('percent', { mode: 'price', price: m[4], ...(m[1] ? { tax: m[3] } : { off: m[3] }) });
  // Genes on the X, written out: XHXh × XHY.
  if ((m = /\bX\^?\{?([A-Za-z])\}?X\^?\{?([A-Za-z])\}?\s*(?:x|×|and|with|crossed with)\s*X\^?\{?([A-Za-z])\}?Y\b/.exec(t)) && new Set([m[1], m[2], m[3]].map((l) => l.toLowerCase())).size === 1) {
    const small = [m[1], m[2]].filter((l) => l === l.toLowerCase()).length;
    return hit('punnett', { mode: 'sex', c_tr: { b: 'color', h: 'hemo', r: 'eye' }[m[1].toLowerCase()] ?? 'color', c_mum: small === 2 ? 'has' : small ? 'carrier' : 'none', c_dad: m[3] === m[3].toLowerCase() ? 'has' : 'no' });
  }
  if (/\bcarrying capacity\b/.test(s) && (s.match(/\d*\.?\d+/g) ?? []).length === 3) {
    const [K, r, N] = [labelled(s, 'carrying capacity|k'), labelled(s, 'r|growth rate|rate'), labelled(s, 'n|population|n0')];
    if (K && r && N) return hit('popGrowth', { mode: 'now', find: 'G', c_lim: 'k', N, K, r, rU: '' });
  }
  if (/\b(?:population|exponential) growth\b/.test(s) && !/carrying|limit|logistic|doubl/.test(s) && (m = /\br\s*=\s*(\d*\.?\d+)/.exec(s)) && (s.match(/\d*\.?\d+/g) ?? []).length === 3) {
    const time = /(\d+(?:\.\d+)?)\s*(?:years?|days?|hours?|weeks?|months?|generations)\b|\bt\s*=\s*(\d+(?:\.\d+)?)/.exec(s);
    const start = s.replace(m[0], ' ').replace(time?.[0] ?? '#', ' ').match(/\d+(?:\.\d+)?/)?.[0];
    if (time && start) return hit('popGrowth', { mode: 'exp', find: 'N', N0: start, r: m[1], rU: '', t: time[1] ?? time[2] });
  }

  // Polynomials: zeros, remainders, and building one from its zeros.
  if ((m = line(String.raw`(?:all\s+)?(?:the\s+)?(?:real\s+|rational\s+)?(?:zeroe?s|roots|x[- ]intercepts)\s+(?:of|for)\s+(?:the\s+(?:function|polynomial|equation)\s+)?${F}`).exec(s)) && math(m[1])) {
    const f = bare(m[1]);
    if (new RegExp(`^${POLY}$`).test(f)) return high(f) ? hit('polynomials', { mode: 'roots', f }) : /\^\s*2|²|\(/.test(f) ? hit('quadratic', { eq: `${f} = 0` }) : null;
  }
  if ((m = line(String.raw`remainder\s+(?:when|if|of)\s+${POLY}\s+(?:is\s+)?(?:divided\s+by|÷)\s+${POLY}`).exec(s))) return hit('polynomials', { mode: 'divide', p: m[1].trim(), d: m[2].trim() });
  if ((m = new RegExp(String.raw`^is\s+${POLY}\s+a\s+factor\s+of\s+${POLY}$`).exec(s))) return hit('polynomials', { mode: 'divide', p: m[2].trim(), d: m[1].trim() });
  if ((m = /^(?:find\s+|write\s+)?(?:an?\s+|the\s+)?(?:quadratic|polynomial|cubic|equation|parabola)(?:\s+(?:equation|function))?\s+(?:with|whose|that has|having)\s+(?:zeroe?s|roots|solutions)\s*(?:of|are|at|=|:)?\s*(-?[\d./]+(?:\s*(?:,\s*and|,|and)\s*-?[\d./]+)+)$/.exec(s))) {
    const roots = m[1].split(/\s*(?:,\s*and|,|and)\s*/).filter(Boolean);
    if (roots.length < 6) return hit('polynomials', { mode: 'tidy', e: roots.map((r) => (Number(r) === 0 ? 'x' : `(x ${r.startsWith('-') ? '+' : '-'} ${r.replace('-', '')})`)).join('') });
  }
  if ((m = /^(?:solve\s+)?(?:(?:by|using)\s+)?(?:completing the square|the quadratic formula|quadratic formula|factoring)\s*:?\s+(.*x.*=.*)$/.exec(s) ?? /^solve\s+(.*x.*=.*?)\s+(?:by|using|with)\s+(?:completing the square|the quadratic formula|quadratic formula|factoring)$/.exec(s)) && /x\s*(?:\^\s*2|²)/.test(m[1]) && !high(m[1]) && math(m[1])) return hit('quadratic', { eq: m[1].trim() });
  if ((m = /^how many (?:real\s+)?(?:solutions|roots|answers)\s+(?:does|do|are there (?:to|for)|are in)\s+(.*x.*=.*?)(?:\s+have)?$/.exec(s)) && /x\s*(?:\^\s*2|²)/.test(m[1]) && !high(m[1]) && math(m[1])) return hit('quadratic', { eq: m[1].trim() });
  // Brackets opened: "standard form of y = 3(x − 1)^2 + 4".
  if ((m = /^(?:write|convert|put|change|rewrite)?\s*(?:to|in|into)?\s*(?:standard form)\s*(?:of|for|:)?\s*(?:y|f\s*\(x\))\s*=\s*([^=]*\([^=]*\)\s*(?:\^\s*2|²)?[^=]*)$/.exec(s) ?? /^(?:write|convert|put|change|rewrite)\s+(?:y|f\s*\(x\))\s*=\s*([^=]*\([^=]*\)\s*(?:\^\s*2|²)?[^=]*?)\s+(?:in|to|into)\s+standard form$/.exec(s)) && math(m[1])) return hit('polynomials', { mode: 'tidy', e: m[1].trim() });
  if ((m = /^(?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?(?:equation of\s+)?(?:a\s+|the\s+)?line\s+(?:with|that has|having)\s+(?:a\s+)?(?:slope|gradient)\s*(?:of|=|is)?\s*(-?[\d./]+)\s*(?:,|and)?\s*(?:and\s+)?(?:a\s+|the\s+)?y[- ]?int(?:ercept)?\s*(?:of|=|is)?\s*(-?[\d./]+)$/.exec(s))) return hit('pointSlope', { x1: '0', y1: m[2], m: m[1] });

  // (a + b)ⁿ.
  if ((m = /^(?:find\s+(?:the\s+)?|use the binomial theorem (?:to|on)\s+)?(?:expand|binomial\s+(?:expansion|theorem)|expansion)\s*(?:of|for|:)?\s*\(\s*([^()]+[-+][^()]+)\)\s*\^\s*(\d+)$/.exec(s)) && Number(m[2]) > 2) return hit('counting', { mode: 'binom', base: m[1].trim(), pow: m[2] });
  if ((m = line(String.raw`coefficient\s+of\s+(?:the\s+)?x(?:\s*\^\s*(\d+)|(²)|(³))?(?:\s+term)?\s+(?:in|of)\s+(?:the\s+expansion\s+of\s+)?\(\s*([^()]+)\)\s*\^\s*(\d+)`).exec(s))) {
    const k = Number(m[1] ?? (m[2] ? 2 : m[3] ? 3 : 1));
    const n = Number(m[5]);
    const parts = /^(-?\d*\.?\d*\s*x)\s*[-+]\s*\d+(?:\.\d+)?$/.test(m[4].trim()) ? 'first' : /^-?\d+(?:\.\d+)?\s*[-+]\s*\d*\.?\d*\s*x$/.test(m[4].trim()) ? 'last' : '';
    if (parts && k <= n) return hit('counting', { mode: 'binom', base: m[4].trim(), pow: m[5], k: String(parts === 'last' ? k + 1 : n - k + 1) });
  }

  // Sequences told by their first term and their step.
  if ((m = /^(?:an?\s+|the\s+)?(arithmetic|geometric)\s+(?:sequence|series|progression)\s*(?:with|where|has|:|,)?\s*(?:first term|a_?1|a)\s*(?:of|=|is)?\s*(-?[\d./]+)\s*(?:,|and)?\s*(?:and\s+)?(?:common (?:difference|ratio)|[dr])\s*(?:of|=|is)?\s*(-?[\d./]+)\s*[,.]?\s*(?:find|what(?:'s| is))?\s*(?:the\s+)?(?:a_?\(?(\d+)\)?|(\d+)(?:st|nd|rd|th)\s+term|sum of (?:the )?(?:first )?(\d+)(?:\s+terms)?|s_?(\d+))$/.exec(s))) {
    const [a, d] = [m[2], m[3]].map((v) => { const [p, q] = v.split('/').map(Number); return q ? p / q : p; });
    const terms = Array.from({ length: 4 }, (_, j) => (m![1] === 'arithmetic' ? a + j * d : a * d ** j));
    const n = m.slice(4).find(Boolean)!;
    if (d && terms.every((v) => Number.isFinite(v) && Number(v.toPrecision(10)) === v)) return hit('sequences', { terms: terms.join(', '), n });
  }

  // Functions put together or undone.
  const [f, g] = ['f', 'g'].map((k) => new RegExp(String.raw`\b${k}\s*\(\s*x\s*\)\s*=\s*(.+?)(?=\s*(?:,|;|\band\b|\bfind\b|\bwhat\b|$|\b[fg]\s*\(\s*x\s*\)\s*=))`).exec(s.replace(/\(\s*[fg]\s*[o∘]\s*[fg]\s*\)\s*\([^)]*\)/g, ' '))?.[1]?.trim());
  if (f && g && math(f) && math(g) && (m = /\(\s*([fg])\s*[o∘]\s*([fg])\s*\)\s*\(\s*(x|-?[\d./]+)\s*\)/.exec(s)) && m[1] !== m[2]) return hit('functions', { mode: 'compose', f, g, c_order: `${m[1]}${m[2]}`, a: m[3] === 'x' ? '' : m[3] });
  if (f && (m = /\bf\s*(?:\^\s*\(?\s*-\s*1\s*\)?|⁻¹)\s*\(\s*(x|-?[\d./]+)\s*\)\s*$/.exec(s)) && math(f)) return m[1] !== 'x' && /^[-+\d\s./*]*x[-+\d\s./*]*$/.test(f) ? hit('linearEq', { eq: `${f} = ${m[1]}` }) : hit('functions', { mode: 'inverse', f });

  // Calculus.
  const at = String.raw`\s*,?\s*(?:at|when|where|near|about|around)\s+(?:x\s*=\s*|a\s*=\s*)?(-?[\d./π]+|-?pi)`;
  if ((m = line(String.raw`(?:slope|gradient)\s+(?:of|for)\s+(?:the\s+)?(?:tangent(?:\s+line)?\s+(?:to|of)\s+)?(?:the\s+)?(?:curve\s+|graph\s+(?:of\s+)?)?${F}${at}`).exec(s)) && math(m[1])) return hit('derivatives', { mode: 'rules', f: bare(m[1]), a: m[2] });
  if ((m = line(String.raw`(?:linear(?:ization| approximation)|tangent line approximation)\s+(?:of|for|to)\s+${F}${at}`).exec(s)) && math(m[1])) return hit('derivatives', { mode: 'tangent', c_line: 'tangent', f: bare(m[1]), a: m[2] });
  if ((m = line(String.raw`(?:(?:intervals?\s+(?:where|of|on which|when)\s+)?(?:increas\w+|decreas\w+|concav\w+(?:\s+(?:up|down))?)(?:\s+and\s+decreas\w+)?(?:\s+intervals?)?|intervals?\s+of\s+(?:increase|decrease|concavity)(?:\s+and\s+decrease)?)\s+(?:of|for)\s+${F}`).exec(s) ?? new RegExp(String.raw`^(?:where|when)\s+is\s+${F}\s+(?:increasing|decreasing|concave\s+(?:up|down))$`).exec(s)) && math(m[1])) return hit('optimization', { mode: 'shape', f: bare(m[1]) });
  if ((m = /^(?:does|do)\s+(?:the\s+)?(?:series\s+|sum\s+(?:of\s+)?|sequence\s+)?(.*\bn\b.*|.*\dn.*|.*n[\^!].*)\s+(?:converge|diverge)(?:\s+or\s+(?:converge|diverge))?$/.exec(s)) && !/[a-mo-z]{3,}/.test(m[1].replace(/sqrt|sin|cos|ln|log/g, '')) && !/sequence/.test(s)) return hit('series', { mode: 'test', a: m[1].trim() });
  if ((m = /^(?:use\s+)?(?:l['’]?h[oô]s?pital(?:['’]?s)?(?:\s+rule)?)\s*(?:on|for|to|:)?\s*(?:lim(?:it)?\s*)?(.*x.*?)\s+(?:as|when)\s+x\s*(?:->|→|to|approaches|goes to)\s*(-?[\d./]+|-?∞|-?inf(?:inity)?|0)$/.exec(s)) && math(m[1])) return hit('limits', { mode: 'limit', f: m[1].trim(), a: m[2].replace(/inf(?:inity)?/, '∞') });

  // Vectors in ⟨ ⟩.
  if ((m = /^(?:add\s+|subtract\s+|find\s+|what(?:'s| is)\s+)?<\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*>\s*(\+|-|plus|minus|and)\s*<\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*>$/.exec(s)) && (m[3] !== 'and' || /^add/.test(s))) return hit('vectors', { mode: 'add', c_op: /^(?:-|minus)$/.test(m[3]) ? '-' : '+', vs: `(${m[1]}, ${m[2]}), (${m[4]}, ${m[5]})` });
  if ((m = line(String.raw`unit\s+vector\s+(?:of|for|in\s+the\s+direction\s+of)\s+[<(]\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*[>)]`).exec(s))) return hit('vectors', { mode: 'parts', c_from: 'xy', x: m[1], y: m[2] });

  // One die: every side, one chance in six each.
  if (/^(?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?expected value\s+(?:of|for|when)\s+(?:rolling\s+)?(?:a|one)\s+(?:fair\s+)?(?:(?:six|6)[- ]sided\s+)?(?:die|dice)(?:\s+roll)?$/.test(s)) return hit('distributions', { mode: 'ev', xs: '1, 2, 3, 4, 5, 6', ps: '1/6, 1/6, 1/6, 1/6, 1/6, 1/6' });
  // Pascal's row n is what (x + 1)ⁿ opens into.
  if ((m = /^(?:what(?:'s| is)\s+|find\s+|write\s+)?(?:the\s+)?(?:row\s+(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s+row)\s+(?:of|in)\s+pascal'?s?'?\s+triangle$/.exec(s)) && Number(m[1] ?? m[2]) > 1 && Number(m[1] ?? m[2]) < 13) return hit('counting', { mode: 'binom', base: 'x+1', pow: m[1] ?? m[2] });
  // Boyle, Charles and the combined law by their letters.
  if (/\bp_?1\b|\bv_?1\b/.test(s) && !/[mc]_?1\s*(?:=|v)/.test(s)) {
    const letters = ['p1', 'v1', 't1', 'p2', 'v2', 't2'].map((k) => [k, new RegExp(String.raw`\b${k[0]}_?${k[1]}\s*=\s*(\d*\.?\d+)\s*(atm|kpa|mmhg|torr|bar|ml|l|k|°?c)?(?![a-z\d])`).exec(s)] as const).filter(([, v]) => v);
    const U: Record<string, string> = { atm: 'atm', kpa: 'kPa', mmhg: 'mmHg', torr: 'torr', bar: 'bar', ml: 'mL', l: 'L', k: 'K', c: '°C', '°c': '°C' };
    const has = (k: string) => letters.some(([n]) => n === k);
    if ((letters.length === 3 || letters.length === 5) && ['p', 'v', 't'].filter((k) => has(`${k}1`) !== has(`${k}2`)).length === 1 && (s.replace(/[pvt]_?[12]/g, ' ').match(/\d*\.?\d+/g) ?? []).length === letters.length) return hit('gases', { mode: 'change', ...Object.fromEntries(letters.flatMap(([k, v]) => [[k.toUpperCase(), v![1]], [`${k.toUpperCase()}U`, U[v![2]] ?? { p: 'atm', v: 'L', t: 'K' }[k[0]]!]])) });
  }

  // Statistics by its letters.
  const [mean, sd, size] = [labelled(s, 'mean|x̄|xbar|x-bar|average'), labelled(s, 'sd|s\\.d\\.|standard deviation|st\\.? ?dev|stdev|s|σ|sigma'), labelled(s, 'n|sample size|sample of|sample')];
  const known = /σ|sigma|population (?:sd|standard)|\bz[- ]?(?:test|interval)/.test(s) ? 'o' : 's';
  const level = /(\d+(?:\.\d+)?)\s*%/.exec(s)?.[1] ?? '95';
  const count = (s.match(/\d*\.?\d+/g) ?? []).length;
  if (/confidence interval|\b[tz][- ]?interval/.test(s) && mean && sd && size && count === (/%/.test(s) ? 4 : 3)) return hit('confidence', { mode: 'mean', c_sd: known, m: mean, s: sd, n: size, C: level });
  const claim = labelled(s, 'mu_?0?|μ_?0?|µ_?0?|h_?0|claim(?:ed)?(?: mean)?|null(?: mean)?|hypothesi[sz]ed mean|population mean');
  if (/\b[tz][- ]?test|hypothesis test/.test(s) && claim && sd && size && count === 4 + (/alpha|α/.test(s) ? 1 : 0)) {
    const got = labelled(s.replace(/population mean|claimed mean|null mean/g, ' '), 'mean|x̄|xbar|x-bar|average|sample mean');
    if (got) return hit('hypothesis', { mode: 'mean', c_sd: known, c_tail: /greater|more than|right[- ]tail|upper/.test(s) ? 'gt' : /less than|left[- ]tail|lower/.test(s) ? 'lt' : 'ne', m0: claim, m: got, s: sd, n: size, al: labelled(s, 'alpha|α') ?? '' });
  }
  if (/margin of error/.test(s) && size && (m = /\bp(?:-?hat|̂)?\s*=\s*(0?\.\d+)/.exec(s)) && count <= 3) {
    const yes = Number(m[1]) * Number(size);
    if (Math.abs(yes - Math.round(yes)) < 1e-9) return hit('confidence', { mode: 'prop', x: String(Math.round(yes)), n: size, C: level });
  }
  if ((m = line(String.raw`p[- ]?value\s+(?:for|of|when|if|with|from)\s+(?:a\s+)?z\s*(?:=|of|is|score of)?\s*(-?\d+(?:\.\d+)?)(\s*,?\s*(?:one|1|two|2)[- ]?(?:tailed|sided|tail))?`).exec(s))) { const z = m[1].replace('-', ''); return /one|1/.test(m[2] ?? '') ? hit('distributions', { mode: 'area', c_side: m[1].startsWith('-') ? 'below' : 'above', m: '0', s: '1', x: m[1] }) : hit('distributions', { mode: 'area', c_side: 'out', m: '0', s: '1', x: `-${z}`, y: z }); }
  if ((m = line(String.raw`z[- ]?(?:score|value)?\s+(?:for|of|at)\s+(?:the\s+)?(?:(top|bottom|middle)\s+)?(\d+(?:\.\d+)?)\s*(?:st|nd|rd|th|%)?\s*(?:percentile|percent)?`).exec(s)) && (m[1] || /percentile/.test(s)) && Number(m[2]) > 0 && Number(m[2]) < 100) return hit('distributions', { mode: 'inv', c_tail: m[1] === 'top' ? 'top' : m[1] === 'middle' ? 'mid' : 'low', m: '0', s: '1', p: m[2] });
  if ((m = /^(?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?expected value\s+(?:of|for)\s+(?:values\s+)?(-?[\d.]+(?:\s*,\s*(?:and\s+)?-?[\d.]+)+)\s*,?\s*(?:with|and)\s+(?:the\s+)?(?:probabilit(?:ies|y)|chances)\s*(?:of\s+|:\s*)?([\d./]+(?:\s*,\s*(?:and\s+)?[\d./]+)+)$/.exec(s))) return hit('distributions', { mode: 'ev', xs: m[1].replace(/and\s+/g, ''), ps: m[2].replace(/and\s+/g, '') });
  if ((m = /^(?:how many (?:ways|different ways)?\s*(?:to|can you|are there to)?\s*)?(?:choose|pick|select|make|form)?\s*(?:an?\s+)?(?:committees?|teams?|groups?)\s+of\s+(\d+)\s+(?:people\s+|students\s+)?(?:can be (?:chosen|made|formed|picked)\s+)?(?:from|out of)\s+(?:a (?:group|class) of\s+)?(\d+)(?:\s+(?:people|students|members|players|kids|candidates|employees))?$/.exec(s))) return hit('counting', { mode: 'pick', c_order: 'no', c_again: 'no', n: m[2], r: m[1] });

  // Triangles and circles.
  if ((m = line(String.raw`(?:length\s+of\s+(?:a\s+|the\s+)?tangent|tangent(?:\s+(?:length|segment))?)\s+(?:from\s+|to a circle from\s+)?(?:a\s+)?(?:point\s+)?(\d+(?:\.\d+)?)\s*(?:units?\s+)?(?:away|from\s+(?:the\s+)?cent(?:er|re))(?:\s+from\s+(?:the\s+)?cent(?:er|re))?\s*,?\s*(?:of\s+a\s+circle\s+(?:with\s+|of\s+)?)?(?:and\s+|with\s+)?(?:a\s+)?radius\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)`).exec(s)) && Number(m[1]) > Number(m[2])) return hit('pythag', { a: m[2], b: '', c: m[1] });
  const three = String.raw`(\d+(?:\.\d+)?)\s*,?\s*(?:and\s+)?(\d+(?:\.\d+)?)\s*,?\s*(?:and\s+)?(\d+(?:\.\d+)?)`;
  if ((m = new RegExp(String.raw`^(?:is\s+a\s+triangle\s+(?:with\s+)?(?:sides?\s+)?(?:of\s+|lengths\s+)?${three}\s+possible|can\s+(?:sides?\s+(?:of\s+)?(?:lengths?\s+)?)?${three}\s+(?:make|form|be(?:\s+the)?\s+sides\s+of)\s+a\s+triangle|(?:do|does|will)\s+${three}\s+(?:make|form)\s+a\s+triangle)$`).exec(s))) { const v = m.slice(1).filter(Boolean); return hit('triInequality', { mode: 'can', a: v[0], b: v[1], c: v[2] }); }
  if ((m = line(String.raw`inscribed\s+angle\s+(?:of|for|with|on|that intercepts)\s+(?:an?\s+)?(?:arc\s*(?:of|=|is|measuring)?\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:°|degrees?)?\s*arc)\s*(?:°|degrees?)?`).exec(s))) return hit('circles', { mode: 'ang', c_at: 'on', p: m[1] ?? m[2] });
  if ((m = line(String.raw`(?:length\s+of\s+(?:a\s+|the\s+)?chord|chord(?:\s+length)?)\s*(?:with|if|when|for|in a circle(?:\s+(?:of|with))?)?\s*(?:a\s+|the\s+)?(?:radius\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)\s*(?:,|and)?\s*(?:and\s+)?(?:distance\s*(?:of|=|is)?\s*)?(\d+(?:\.\d+)?)\s*(?:away\s+)?from\s+(?:the\s+)?cent(?:er|re))`).exec(s))) return hit('circles', { mode: 'len', c_len: 'chord', w: m[1], y: m[2] });
  return null;
}

/** The same, for questions one formula answers. A triangle's perimeter is here because its three sides look like an area to everything else. */
export function moreFormula(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/[−–]/g, '-').replace(/\?+$|(?<![.\s])\.$/, '');
  const P = String.raw`(\d+(?:\.\d+)?)`;
  const one = (re: string) => line(re).exec(s);
  let m: RegExpExecArray | null;
  // Is this point on that line? Both sides, with the point put in.
  m = /^is\s+\(?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?\s+(?:a\s+solution\s+(?:to|of)|on\s+the\s+line)\s+([-+\d\s.xy*/]+)=([-+\d\s.xy*/]+)$/.exec(s);
  if (m && /x/.test(s) && /y/.test(s)) return `left = ${m[3].trim()}\nright = ${m[4].trim()}\nx = ${m[1]}\ny = ${m[2]}`;
  m = one(String.raw`(?:probability|chance)s?\s+of\s+(?:rolling|getting)\s+(two|three|2|3|4|four)\s+([1-6]|sixes|ones|fives|fours|threes|twos)(?:'?s)?\s+(?:in\s+a\s+row|with\s+(?:two|three|2|3|4|four)\s+dice)`);
  if (m) return `P = (1/6)^n\nn = ${{ two: 2, three: 3, four: 4 }[m[1]] ?? m[1]}`;
  m = one(String.raw`perimeter\s+of\s+(?:a\s+|the\s+)?triangle\s+(?:with\s+)?(?:sides?\s+)?(?:of\s+|lengths\s+)?${P}\s*,?\s*(?:and\s+)?${P}\s*,?\s*(?:and\s+)?${P}`);
  if (m) return `P = a + b + c\na = ${m[1]}\nb = ${m[2]}\nc = ${m[3]}`;
  m = one(String.raw`(?:net\s+)?force\s+(?:of|on|for|if|when|with|needed\s+for)?\s*(?:a\s+)?mass\s*(?:of|=|is)?\s*${P}\s*(k?g)?\s*,?\s*(?:and\s+)?accel(?:eration)?\s*(?:of|=|is)?\s*${P}\s*(?:m\/s(?:\^2|²|\/s))?`);
  if (m) return `F = m a\nm = ${m[1]} ${m[2] ?? 'kg'}\na = ${m[3]} m/s^2`;
  m = one(String.raw`(height|radius)\s+(?:of|for)\s+(?:a\s+|the\s+)?(cylinder|cone)\s+(?:with\s+|if\s+(?:the\s+)?|whose\s+)?(?:a\s+)?(?:volume\s*(?:of|=|is)?\s*${P}\s*,?\s*(?:and\s+)?(?:a\s+)?(radius|height)\s*(?:of|=|is)?\s*${P}|(radius|height)\s*(?:of|=|is)?\s*${P}\s*,?\s*(?:and\s+)?(?:a\s+)?volume\s*(?:of|=|is)?\s*${P})`);
  if (m && m[1] !== (m[4] ?? m[6])) {
    const [V, other, k] = [m[3] ?? m[8], m[5] ?? m[7], m[2] === 'cone' ? '3 ' : ''];
    return m[1] === 'height' ? `h = ${k}V / (π r^2)\nV = ${V}\nr = ${other}` : `r = sqrt(${k}V / (π h))\nV = ${V}\nh = ${other}`;
  }
  m = one(String.raw`(?:force\s+(?:to|needed\s+to|required\s+to)\s+(?:stretch|compress)\s+(?:a\s+|the\s+)?spring)\s*,?\s*(?:with\s+|of\s+)?(?:a\s+)?(?:k|spring constant|constant)\s*(?:=|of|is)?\s*${P}\s*(?:n\/m)?\s*,?\s*(?:by\s+)?${P}\s*(m|cm|mm)`);
  if (m) return `F = k x\nk = ${m[1]} N/m\nx = ${m[2]} ${m[3]}`;
  // Paying a loan back, the same amount each month.
  const pay = /\bmonthly\s+payments?\b/.test(s) && !/down payment|\bdown\b|how (?:long|many)|total|extra|balloon|fee/.test(s) && [/(\d+(?:\.\d+)?)\s*(?:%|percent)/.exec(s), /(\d+(?:\.\d+)?)[- ]*(years?|yrs?|months?|mos?)\b/.exec(s)];
  if (pay && pay[0] && pay[1]) {
    const left = s.replace(pay[0][0], ' ').replace(pay[1][0], ' ').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?k?/g);
    if (left?.length === 1) return `M = P r / (1 - (1 + r)^(-n))\nP = ${left[0].endsWith('k') ? Number(left[0].slice(0, -1)) * 1000 : left[0]}\nr = ${Number((Number(pay[0][1]) / 1200).toPrecision(12))}\nn = ${/^y/.test(pay[1][2]) ? Number(pay[1][1]) * 12 : pay[1][1]}`;
  }
  m = one(String.raw`(?:poisson)\s+(?:distribution\s+)?(?:with\s+)?(?:lambda|λ|mean)\s*(?:=|is|of)?\s*${P}\s*,?\s*(?:and\s+)?(?:find\s+)?(?:p\s*\(\s*)?[xk]\s*(?:=|is)?\s*(\d{1,2})\s*\)?`);
  if (m && Number(m[2]) < 19) return `P = λ^k * e^(-λ) / f\nλ = ${m[1]}\nk = ${m[2]}\nf = ${Array.from({ length: Number(m[2]) }, (_, j) => j + 1).reduce((a, b) => a * b, 1)}`;
  m = one(String.raw`(?:probability\s+(?:of|if|from|for)\s+)?odds\s+(?:of\s+|are\s+|in favou?r\s+(?:of\s+|are\s+)?)?(\d+)\s*(?:to|:)\s*(\d+)\s*(?:as\s+(?:a\s+)?probability|to\s+probability|probability)?`);
  if (m && /probab/.test(s)) return `P = a / (a + b)\na = ${m[1]}\nb = ${m[2]}`;
  if (/^(?:find\s+|what(?:'s| is)\s+)?p\s*\(\s*a\s*(?:\||given)\s*b\s*\)/.test(s)) {
    const both = new RegExp(String.raw`p\s*\(\s*(?:a\s*(?:and|∩|&|n)\s*b|b\s*(?:and|∩|&|n)\s*a)\s*\)\s*(?:=|is)\s*${P}`).exec(s)?.[1];
    const b = new RegExp(String.raw`p\s*\(\s*b\s*\)\s*(?:=|is)\s*${P}`).exec(s)?.[1];
    if (both && b && Number(both) <= Number(b) && (s.match(/\d*\.?\d+/g) ?? []).length === 2) return `P = J / B\nJ = ${both}\nB = ${b}`;
  }
  m = one(String.raw`(?:sum\s+of\s+)?(?:an?\s+|the\s+)?(?:infinite\s+)?geometric\s+series\s*(?:with|where|:)?\s*(?:first term|a_?1?)\s*(?:of|=|is)?\s*(-?[\d./]+)\s*(?:,|and)?\s*(?:and\s+)?(?:common ratio|r)\s*(?:of|=|is)?\s*(-?[\d./]+)`);
  const share = (v: string) => { const [p, q] = v.split('/').map(Number); return q ? p / q : p; };
  if (m && /infinite|sum/.test(s) && Math.abs(share(m[2])) < 1) return `S = a / (1 - r)\na = ${m[1]}\nr = ${m[2]}`;
  const run = /^(?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?(?:sum\s+of\s+)?(?:the\s+)?(?:infinite\s+)?(?:geometric\s+)?(?:series\s+)?(-?[\d./]+(?:\s*\+\s*-?[\d./]+){2,})\s*\+\s*(?:\.{2,}|…)$/.exec(s);
  if (run) {
    const v = run[1].split('+').map((x) => share(x.trim()));
    const r = v[1] / v[0];
    if (Math.abs(r) < 1 && v.slice(1).every((x, j) => Math.abs(x / v[j] - r) < 1e-9)) return `S = a / (1 - r)\na = ${run[1].split('+')[0].trim()}\nr = (${run[1].split('+')[1].trim()}) / (${run[1].split('+')[0].trim()})`;
  }
  m = one(String.raw`period\s+(?:of|for)\s+(?:y\s*=\s*)?(-?\d*\.?\d*\s*)tan\s*\(?\s*${P}\s*x\s*\)?`);
  if (m) return `P = π / b\nb = ${m[2]}`;
  m = one(String.raw`sum\s+and\s+(?:the\s+)?product\s+of\s+(?:the\s+)?(?:roots|solutions|zeroe?s)\s+(?:of|for)\s+(-?\d*)\s*x\s*(?:\^\s*2|²)\s*([-+]\s*\d*)\s*x\s*([-+]\s*\d+)\s*(?:=\s*0)?`);
  if (m) { const k = (v: string) => { const x = v.replace(/\s/g, ''); return x === '' || x === '+' ? '1' : x === '-' ? '-1' : x.replace('+', ''); }; return `S = -b / a\nP = c / a\na = ${k(m[1])}\nb = ${k(m[2])}\nc = ${k(m[3])}`; }
  return null;
}
