import type { DetectedProblem } from '../math/detect';
import { Rational } from '../math/rational';
import { exact, read } from './math/expr';
import type { Inputs } from './kit';

/**
 * Plain math questions with their own exact shape: "is 5, 6, 7 a right
 * triangle", "3/4 / 1/2", "solve d = rt for t". These run before everything
 * else, so each one has to match the whole line.
 */

const hit = (type: DetectedProblem['type'], inputs: Inputs): DetectedProblem => ({ type, inputs });
const N = String.raw`(\d+(?:\.\d+)?)`;
const ASK = String.raw`(?:(?:what(?:'s|’s|s| is| are)?|find|calculate|compute|work out|give)\s+)?(?:the\s+)?`;
const line = (body: string) => new RegExp(`^${ASK}${body}$`);
const RIGHT = new RegExp(String.raw`^(?:is|are|do|does|can|could|would|will)\s+(?:a\s+triangle\s+with\s+)?(?:the\s+)?(?:side(?:s| lengths)?\s+(?:of\s+)?)?${N}\s*(?:,|\s)\s*(?:and\s+)?${N}\s*(?:,\s*(?:and\s+)?|\s+(?:and\s+)?)${N}\s+(?:(?:form|make|be|sides of)\s+)?(?:a\s+)?right(?:[- ]angled)?\s+triangle$`);
const LEGS = line(String.raw`hypotenuse\s+(?:of|for|with|when|if)\s+(?:a\s+(?:right\s+)?triangle\s+(?:with\s+)?)?(?:the\s+)?(?:legs?\s+|sides?\s+)?(?:are\s+|of\s+)?${N}\s*(?:and|,|&)\s*${N}`);
const BOX = line(String.raw`(?:length\s+of\s+(?:the\s+)?)?diagonal\s+(?:of|for)\s+(?:a\s+)?(?:rectangle|door|tv|screen|field)\s+(?:that(?:'s| is)\s+|with\s+(?:sides|dimensions)\s+|measuring\s+)?${N}\s*(?:by|x|×|and)\s*${N}`);
const SQUARE = line(String.raw`(?:length\s+of\s+(?:the\s+)?)?diagonal\s+(?:of|for)\s+(?:a\s+|the\s+)?square\s+(?:if\s+|when\s+)?(?:with\s+|of\s+|whose\s+)?(?:a\s+|the\s+|each\s+)?(?:sides?(?: lengths?)?\s*(?:of|is|are|=)?\s*)?${N}\s*(?:mm|cm|km|m|in|ft|yd|units?|inches|feet|meters?)?`);
const ACROSS = line(String.raw`(?:side(?:\s+length)?|length\s+of\s+(?:a|the|each)\s+side)\s+(?:of|for)\s+(?:a\s+|the\s+)?square\s+(?:if\s+|when\s+)?(?:with\s+|whose\s+)?(?:a\s+|the\s+)?diagonal\s*(?:of|is|=)?\s*${N}\s*(?:mm|cm|km|m|in|ft|yd|units?|inches|feet|meters?)?`);
const OUT_OF = line(String.raw`percent(?:age)?\s+(?:of\s+|is\s+)?${N}\s+(?:out\s+)?of\s+${N}`);
const NEXT = /^(?:what(?:'s|’s|s| is| comes)?\s+)?(?:the\s+)?next\s+(?:number|term|one)?\s*(?:in|of|after|is|:)?\s*(?:the\s+)?(?:sequence|pattern|series|list)?\s*:?\s*(-?[\d./]+(?:\s*,\s*-?[\d./]+){2,})\s*(?:,\s*)?(?:_+|\?|\.{3}|…)?$/;
const FOR = [/^(?:please\s+)?(?:solve|rearrange|make|change)\s+([^=]+=[^=]+?)\s+(?:for|to\s+get|to\s+find)\s+([a-z])$/i, /^(?:please\s+)?(?:solve|rearrange)\s+for\s+([a-z])\s*(?::|,|in|when|if|given)?\s+([^=]+=[^=]+)$/i];
const SHOW = String.raw`(?:(?:write|convert|change|turn|express)\s+)?`;
/** The terms of a sum, when they go up by an even pattern the Sequences tool knows: 1, 4, 9… for n². */
function termsOf(rule: string, from: number, to: number): string | null {
  try {
    const f = read(rule.replace(/[nikj](?![a-z])/gi, 'x'), 'f');
    const t = Array.from({ length: Math.min(8, to - from + 1) }, (_, j) => exact(f, Rational.of(from + j)));
    if (t.length < 5 || t.some((v) => !v)) return null;
    const v = t as Rational[];
    const gaps = v.slice(1).map((x, j) => x.sub(v[j]));
    const even = gaps.slice(1).every((g, j) => g.sub(gaps[j]).equals(gaps[1].sub(gaps[0])));
    const times = v.every((x) => !x.isZero()) && v.slice(1).every((x, j) => x.div(v[j]).equals(v[1].div(v[0])));
    return even || times ? v.slice(0, 5).map(String).join(', ') : null;
  } catch {
    return null;
  }
}
/** Letters in a formula, run together or not: "rt" is r and t. Null when there's a word in it. */
function lettersIn(eq: string): string[] | null {
  const bare = eq.replace(/sqrt|theta|\bpi\b|(?<=[\d(\s])pi/gi, ' ');
  return /[a-z]{4,}/i.test(bare) ? null : [...new Set(bare.match(/[a-z]/gi) ?? [])];
}

export function mathShort(t: string): DetectedProblem | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-').trim();
  let m = RIGHT.exec(s);
  // All three sides in, and the tool checks them.
  if (m) { const [a, b, c] = m.slice(1, 4).sort((x, y) => Number(x) - Number(y)); return hit('pythag', { a, b, c }); }
  if ((m = LEGS.exec(s) ?? BOX.exec(s))) return hit('pythag', { a: m[1], b: m[2], c: '' });
  if ((m = SQUARE.exec(s))) return hit('specialRight', { mode: '45', c_45: 'leg', v: m[1] });
  if ((m = ACROSS.exec(s))) return hit('specialRight', { mode: '45', c_45: 'hyp', v: m[1] });
  if ((m = OUT_OF.exec(s))) return hit('percent', { mode: 'of', part: m[1], whole: m[2] });
  // "y = 2x + 1 x = 3": put the 3 in.
  if ((m = /^y\s*=\s*([^=,]*x[^=,]*?)(?:\s*,)?\s+(?:(?:and|when|if|at|where|for)\s+)?x\s*=\s*(-?\d+(?:\.\d+)?(?:\/\d+)?)$/.exec(s)) && !/[a-wz]/.test(m[1].replace(/sqrt|abs|sin|cos|tan|log|ln/g, ''))) return hit('functions', { mode: 'eval', f: m[1].trim(), a: m[2] });
  // "3/4 / 1/2": the tight ones are the fractions, the loose one divides them.
  if ((m = /^(?:what(?:'s| is)\s+)?(-?\d+\/\d+)\s+\/\s+(-?\d+\/\d+)$/.exec(s))) return hit('numbers', { mode: 'fractions', e: `${m[1]} ÷ ${m[2]}` });
  if ((m = /^(?:write\s+|convert\s+|change\s+|what(?:'s| is)\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)\s+(?:as|to|into|in)\s+a\s+(?:simplified\s+)?fraction(?:\s+in\s+(?:simplest|lowest)\s+\w+)?$/.exec(s))) {
    const places = m[1].split('.')[1]?.length ?? 0;
    return hit('numbers', { mode: 'fractions', e: `${m[1].replace('.', '')}/1${'0'.repeat(2 + places)}` });
  }
  if ((m = /^(?:simplify\s+)?(?:the\s+)?(?:ratio\s+)?(?:of\s+)?(\d+)\s*:\s*(\d+)(?:\s+(?:simplified|in\s+(?:simplest|lowest)\s+\w+))?$/.exec(s)) && /[a-z]/.test(s)) return hit('numbers', { mode: 'fractions', e: `${m[1]}/${m[2]}` });
  // "0.333… as a fraction": a block over as many 9s.
  if ((m = /^(?:write\s+|convert\s+|change\s+|what(?:'s| is)\s+)?0?\.(\d{1,4}?)\1+\d*\s*(?:\.{2,}|…|repeating|recurring)\s*(?:as|to|into|in)\s+a\s+fraction$/.exec(s))) return hit('numbers', { mode: 'fractions', e: `${Number(m[1])}/${'9'.repeat(m[1].length)}` });
  // "0.1666…": the part that doesn't repeat comes off first.
  if ((m = /^(?:write\s+|convert\s+|change\s+|what(?:'s| is)\s+)?0?\.(\d{1,3}?)(\d{1,3}?)\2{2,}\s*(?:\.{2,}|…|repeating|recurring)\s*(?:as|to|into|in)\s+a\s+fraction$/.exec(s))) return hit('numbers', { mode: 'fractions', e: `${Number(m[1] + m[2]) - Number(m[1])}/${'9'.repeat(m[2].length)}${'0'.repeat(m[1].length)}` });
  // Three equations in x, y and z: the numbers go in a grid.
  const three = s.replace(/^(?:solve\s+)?(?:the\s+)?(?:system\s*)?(?:of\s+equations\s*)?:?\s*/, '').split(/\s*(?:[,;\n]|\band\b)\s*/).filter(Boolean);
  if (three.length === 3 && three.every((e) => /^(?:[-+]?\s*\d*\s*\*?\s*[xyz]\s*)+=\s*-?\d+(?:\.\d+)?$/.test(e)) && /z/.test(s) && /x/.test(s) && /y/.test(s)) {
    const of = (e: string, v: string) => [...e.replace(/\s|\*/g, '').matchAll(new RegExp(`([-+]?)(\\d*)${v}`, 'g'))].reduce((n, k) => n + (k[1] === '-' ? -1 : 1) * Number(k[2] || 1), 0);
    return hit('matrices', { mode: 'solve', c_n: '3x3', A: three.map((e) => ['x', 'y', 'z'].map((v) => of(e, v)).join(' ')).join('; '), V: three.map((e) => e.split('=')[1].trim()).join('; ') });
  }
  // Points with a line to fit through them: "line of best fit (1,2) (2,4) (3,5)".
  if (/best[- ]fit|regression|trend ?line|correlation|least squares/.test(s) && !/quadratic|exponential|cubic|logistic|power reg|r\s*=|correlation of 0|cause/.test(s)) {
    const pts = [...s.matchAll(/\(\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*\)/g)].map((p) => `(${p[1]}, ${p[2]})`);
    const rows = /\bx\s*[:=]\s*((?:-?[\d.]+[\s,]+)+-?[\d.]+)[\s,;]*(?:and\s+)?y\s*[:=]\s*((?:-?[\d.]+[\s,]+)+-?[\d.]+)/.exec(s);
    const at = /(?:when|at|for|if)\s+x\s*(?:=|is|equals)\s*(-?\d+(?:\.\d+)?)/.exec(s)?.[1] ?? '';
    if (pts.length > 2) return hit('spread', { mode: 'line', pts: pts.join(', '), at });
    if (rows) return hit('spread', { mode: 'line', pts: `${rows[1].trim()}; ${rows[2].trim()}`, at });
  }
  // Moving points around a grid.
  const spots = [...s.matchAll(/\(\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*\)/g)].map((p) => [p[1], p[2]]);
  if (spots.length && !/[=^]/.test(s.replace(/y\s*=\s*-?\s*x\b/, ' ')) && !/sin|cos|graph|parabola|function/.test(s)) {
    const all = (list: string[][]) => list.map((p) => `(${p[0]}, ${p[1]})`).join(', ');
    if (/\breflect/.test(s) && !/\b[xy]\s*=\s*-?\d/.test(s)) {
      const over = /y\s*=\s*-\s*x\b/.test(s) ? 'n' : /y\s*=\s*x\b/.test(s) ? 'd' : /\bx[- ]?axis|horizontal axis/.test(s) ? 'x' : /\by[- ]?axis|vertical axis/.test(s) ? 'y' : '';
      if (over) return hit('transforms', { mode: 'grid', c_move: 'reflect', c_line: over, pts: all(spots) });
    }
    const turn = /\brotat/.test(s) && !/about\s+(?:the\s+point\s+)?\(|around\s+(?:the\s+point\s+)?\(/.test(s.replace(/\(\s*0\s*,\s*0\s*\)/, '')) && /\b(90|180|270)\b/.exec(s.replace(/\([^)]*\)/g, ' '))?.[1];
    if (turn) {
      const back = /(?<!counter[- ]?|anti[- ]?)clockwise/.test(s);
      return hit('transforms', { mode: 'grid', c_move: 'rotate', c_turn: back && turn !== '180' ? String(360 - Number(turn)) : turn, pts: all(spots.filter((p) => !(p[0] === '0' && p[1] === '0' && /about|around/.test(s) && spots.length > 1))) });
    }
    const size = /\b(?:dilat|enlarg|scale)/.test(s) && /(?:by|factor(?:\s+of)?|k\s*=)\s*(?:a\s+)?(?:scale\s+)?(?:factor\s+(?:of\s+)?)?(\d*\.?\d+(?:\/\d+)?)\b/.exec(s.replace(/\([^)]*\)/g, ' '))?.[1];
    if (size) return hit('transforms', { mode: 'grid', c_move: 'dilate', s: size, pts: all(spots.filter((p, j) => !(j && p[0] === '0' && p[1] === '0'))) });
    if (/\b(?:translat|shift|slide|move)/.test(s)) {
      const by = /(?:by|vector|along)\s*(?:the\s+vector\s*)?(?:<|\()\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*(?:>|\))/.exec(s);
      const way = (a: RegExp, b: RegExp) => a.exec(s)?.[1] ?? (b.exec(s) ? `-${b.exec(s)![1]}` : '');
      const [dx, dy] = by ? [by[1], by[2]] : [way(/(\d+(?:\.\d+)?)\s*(?:units?\s*)?(?:to\s+the\s+)?right|right\s+(?:by\s+)?(\d+)/, /(\d+(?:\.\d+)?)\s*(?:units?\s*)?(?:to\s+the\s+)?left/), way(/(\d+(?:\.\d+)?)\s*(?:units?\s*)?up/, /(\d+(?:\.\d+)?)\s*(?:units?\s*)?down/)];
      const from = by ? spots.slice(0, /\(/.test(by[0]) ? -1 : undefined) : spots;
      if ((dx || dy) && from.length) return hit('transforms', { mode: 'grid', c_move: 'slide', pts: all(from), dx: dx || '0', dy: dy || '0' });
    }
  }
  // 2 1/2 x 1 1/3: that x is "times".
  if ((m = /^(?:what(?:'s| is)\s+)?((?:\d+\s+)?\d+\/\d+|\d+)\s*x\s*((?:\d+\s+)?\d+\/\d+|\d+)$/.exec(s)) && /\//.test(m[1] + m[2])) return hit('numbers', { mode: 'fractions', e: `${m[1]} × ${m[2]}` });
  if ((m = /^(?:write\s+|convert\s+|change\s+|what(?:'s| is)\s+)?(\d+)(?:\.(\d+))?\s*(?:%|percent)\s+(?:as|to|into|in)\s+a\s+decimal$/.exec(s))) return hit('numbers', { mode: 'fractions', e: `${Number(m[1] + (m[2] ?? ''))}/1${'0'.repeat(2 + (m[2]?.length ?? 0))}` });
  if ((m = /^(?:divide\s+)?\(?([-+\d\sx^²³.]*x[-+\d\sx^²³.]*)\)?\s*(?:divided by|÷)\s*\(?([-+\d\s]*x[-+\d\sx^²³]*)\)?$/.exec(s))) return hit('polynomials', { mode: 'divide', p: m[1].trim(), d: m[2].trim() });
  // Ratios with one number missing, or a total to share out.
  if ((m = /^(?:solve\s+|find\s+[a-z]\s*:?\s*)?(\d+(?:\.\d+)?|[a-z])\s*:\s*(\d+(?:\.\d+)?|[a-z])\s*(?:=|::|and|as)\s*(\d+(?:\.\d+)?|[a-z])\s*:\s*(\d+(?:\.\d+)?|[a-z])$/.exec(s)) && m.slice(1).filter((x) => /[a-z]/.test(x)).length === 1) { const [a, b, c, d] = m.slice(1).map((x) => (/[a-z]/.test(x) ? '' : x)); return hit('percent', { mode: 'prop', a, b, c, d }); }
  if ((m = /^(?:if\s+)?(\d+)\s+([a-z]+)\s+(?:cost|costs|are|sell for)\s+\$?(\d+(?:\.\d+)?)\s*(?:dollars)?\s*,?\s*(?:then\s+)?(?:how much (?:do|does|would|will|are|is)|what (?:do|does|would|will|is the cost of)|find the cost of)\s+(\d+)\s*([a-z]+)?(?:\s+cost)?$/.exec(s)) && (!m[5] || m[5] === 'cost' || m[5].replace(/s$/, '') === m[2].replace(/s$/, ''))) return hit('percent', { mode: 'prop', a: m[1], b: m[3], c: m[4], d: '' });
  // "sin A = 3/5, find cos A": an angle in a right triangle.
  if ((m = /^(?:if\s+|given\s+(?:that\s+)?)?(sin|cos|tan)\s*\(?\s*(?:a|b|x|θ|theta)\s*\)?\s*=\s*(\d+(?:\s*\/\s*\d+|\.\d+))\s*,?\s*(?:then\s+)?(?:find|what(?:'s| is)|solve for)\s+(?:the\s+value\s+of\s+)?(sin|cos|tan|sec|csc|cot)\s*\(?\s*(?:a|b|x|θ|theta)\s*\)?$/.exec(s)) && m[1] !== m[3]) return hit('trigRatios', { mode: 'ratio', c_fn: m[1], c_quad: '1', v: m[2].replace(/\s/g, '') });
  // Dividing with something left over.
  if ((m = new RegExp(String.raw`^${ASK}(\d+)\s*(?:÷|/|divided by)\s*(\d+)\s*,?\s*(?:with|and)?\s*(?:the\s+|a\s+)?(?:remainder|left ?overs?)$`).exec(s) ?? /^(?:what(?:'s| is)\s+)?(\d+)\s*(?:mod|modulo)\s*(\d+)$/.exec(s) ?? new RegExp(String.raw`^${ASK}remainder\s+(?:when|of|if)\s+(\d+)\s*(?:is\s+)?(?:divided by|÷|/)\s*(\d+)$`).exec(s)) && Number(m[2]) > 1 && Number(m[1]) > Number(m[2])) return hit('numbers', { mode: 'fractions', e: `${m[1]}/${m[2]}` });
  if ((m = new RegExp(String.raw`^(?:${ASK})${SHOW}(\d+)\s*(?:/|÷|divided by|over)\s*(\d+)\s+(?:as|to|into|in)\s+(?:a\s+)?mixed\s+(?:number|fraction)$`).exec(s))) return hit('numbers', { mode: 'fractions', e: `${m[1]}/${m[2]}` });
  if ((m = new RegExp(String.raw`^(?:${ASK})${SHOW}(\d+)\s+(?:and\s+)?(\d+\s*/\s*\d+)\s+(?:as|to|into)\s+an?\s+improper\s+fraction$`).exec(s))) return hit('numbers', { mode: 'fractions', e: `${m[1]} ${m[2]}` });
  // A sum with a rule: "sum from n = 1 to 10 of n^2".
  if ((m = /^(?:find\s+|evaluate\s+|what(?:'s| is)\s+)?(?:the\s+)?(?:sum|sigma|∑|Σ|summation)\s*(?:notation\s*)?(?:from\s+|as\s+|for\s+)?([nikj])\s*=\s*(\d+)\s*(?:to|until|\.{2,})\s*(\d+)\s*(?:of|for|,|:)?\s*(.+)$/i.exec(s)) || (m = /^(?:find\s+|evaluate\s+|what(?:'s| is)\s+)?(?:the\s+)?(?:sum|sigma|∑|Σ|summation)\s*(?:of|for)\s*(.+?)\s*,?\s*(?:from|for|as)\s+([nikj])\s*=\s*(\d+)\s*(?:to|until|\.{2,})\s*(\d+)$/i.exec(s))) {
    const [rule, a, b] = /^[nikj]$/.test(m[1]) && /^\d+$/.test(m[2]) ? [m[4], m[2], m[3]] : [m[1], m[3], m[4]];
    const terms = Number(b) - Number(a) < 100000 && termsOf(rule, Number(a), Number(b));
    if (terms) return hit('sequences', { terms, n: String(Number(b) - Number(a) + 1) });
  }
  // Angle pairs with no "angle" in them.
  if ((m = new RegExp(String.raw`^${ASK}(complement|supplement)(?:ary\s+angle)?\s+(?:of|to|for)\s+(?:an?\s+)?(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?(?:\s+angle)?$`).exec(s))) return hit('angles', { mode: 'pair', c_pair: m[1] === 'supplement' ? 'line' : 'right', p: m[2] });
  if ((m = new RegExp(String.raw`^${ASK}(?:third|last|missing|other|3rd)\s+angle\s+(?:of|in)\s+(?:a\s+)?triangle\s+(?:with|if|when|whose)?\s*(?:angles?\s+)?(?:the\s+other\s+(?:two\s+)?(?:are\s+)?)?(?:of\s+|are\s+)?(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?\s*(?:and|,|&)\s*(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?$`).exec(s))) return hit('triangleAngles', { mode: 'sum', ang1: m[1], ang2: m[2], ang3: '' });
  // "Range of x^2 + 1". A range of plain numbers is a statistic.
  if ((m = new RegExp(String.raw`^${ASK}(?:domain|range|domain\s*(?:and|&)\s*(?:the\s+)?range|range\s*(?:and|&)\s*(?:the\s+)?domain)\s+(?:of|for)\s+(?:the\s+)?(?:function\s+)?(?:(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*)?([^=<>]*x[^=<>]*)$`).exec(s)) && !/[a-df-wyz]{2,}/.test(m[1].replace(/sqrt|abs|sin|cos|tan|log|ln|exp|cbrt/g, ''))) return hit('functions', { mode: 'domain', f: m[1].trim() });
  // A chance of at least one, over and over.
  if ((m = new RegExp(String.raw`^${ASK}(?:probability|chance|odds)\s+of\s+(?:getting\s+|rolling\s+|flipping\s+)?(at least|exactly|at most)\s+(one|two|three|\d+)\s+(heads?|tails?|[1-6]s?|sixe?s?|fives?|fours?)\s+(?:in|with|on|from|after)\s+(\d+)\s+(?:(?:coin|dice|die)\s+)?(?:rolls?|flips?|tosses|throws?|coins?|dice)(?:\s+of\s+a\s+(?:die|dice|coin))?$`).exec(s))) {
    const coin = /head|tail/.test(m[3]);
    if (coin === !/roll|dice|die/.test(s)) return hit('distributions', { mode: 'bin', c_how: m[1] === 'exactly' ? 'eq' : m[1] === 'at least' ? 'ge' : 'le', n: m[4], p: coin ? '0.5' : '1/6', k: { one: '1', two: '2', three: '3' }[m[2]] ?? m[2] });
  }
  if ((m = new RegExp(String.raw`^${ASK}(?:percent(?:age)?|proportion|fraction|how much)\s+of\s+(?:the\s+|normal\s+)?(?:data|values|scores|distribution)\s+(?:is|are|falls?|lies?)?\s*within\s+(\d(?:\.\d+)?|one|two|three)\s+(?:standard deviations?|sds?)(?:\s+of\s+the\s+mean)?$`).exec(s))) { const z = { one: '1', two: '2', three: '3' }[m[1]] ?? m[1]; return hit('distributions', { mode: 'area', c_side: 'between', m: '0', s: '1', x: `-${z}`, y: z }); }
  // √ of a negative needs i.
  if ((m = /^(?:simplify\s+|what(?:'s| is)\s+|find\s+)?(?:the\s+)?(?:sqrt|√|square root(?:\s+of)?)\s*\(?\s*(?:-|negative\s+)(\d+)\s*\)?$/.exec(s))) return hit('complex', { mode: 'roots', z: `-${m[1]}`, k: '2' });
  if ((m = NEXT.exec(s))) return hit('sequences', { terms: m[1], n: '' });
  for (const [j, re] of FOR.entries()) {
    const f = re.exec(t.trim());
    if (!f) continue;
    const [eq, v] = j ? [f[2], f[1]] : [f[1], f[2]];
    const all = lettersIn(eq);
    // x and y alone are a line, which has its own tool.
    if (all && all.length > 1 && all.includes(v) && !all.every((l) => /[xy]/i.test(l))) return hit('literal', { eq: eq.trim(), for: v });
  }
  return null;
}
