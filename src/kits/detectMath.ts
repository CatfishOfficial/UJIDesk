import type { DetectedProblem } from '../math/detect';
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
const SQUARE = line(String.raw`(?:length\s+of\s+(?:the\s+)?)?diagonal\s+(?:of|for)\s+a\s+square\s+(?:with|of|whose)\s+(?:a\s+)?(?:side(?:s| lengths?)?\s*(?:of|is|are|=)?\s*)?${N}`);
const ACROSS = line(String.raw`(?:side(?:\s+length)?|length\s+of\s+(?:a|the|each)\s+side)\s+(?:of|for)\s+a\s+square\s+(?:with|whose)\s+(?:a\s+)?diagonal\s*(?:of|is|=)?\s*${N}`);
const OUT_OF = line(String.raw`percent(?:age)?\s+(?:of\s+|is\s+)?${N}\s+(?:out\s+)?of\s+${N}`);
const NEXT = /^(?:what(?:'s|’s|s| is| comes)?\s+)?(?:the\s+)?next\s+(?:number|term|one)?\s*(?:in|of|after|is|:)?\s*(?:the\s+)?(?:sequence|pattern|series|list)?\s*:?\s*(-?[\d./]+(?:\s*,\s*-?[\d./]+){2,})\s*(?:,\s*)?(?:_+|\?|\.{3}|…)?$/;
const FOR = [/^(?:please\s+)?(?:solve|rearrange|make|change)\s+([^=]+=[^=]+?)\s+(?:for|to\s+get|to\s+find)\s+([a-z])$/i, /^(?:please\s+)?(?:solve|rearrange)\s+for\s+([a-z])\s*(?::|,|in|when|if|given)?\s+([^=]+=[^=]+)$/i];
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
  // Three equations in x, y and z: the numbers go in a grid.
  const three = s.replace(/^(?:solve\s+)?(?:the\s+)?(?:system\s*)?(?:of\s+equations\s*)?:?\s*/, '').split(/\s*(?:[,;\n]|\band\b)\s*/).filter(Boolean);
  if (three.length === 3 && three.every((e) => /^(?:[-+]?\s*\d*\s*\*?\s*[xyz]\s*)+=\s*-?\d+(?:\.\d+)?$/.test(e)) && /z/.test(s) && /x/.test(s) && /y/.test(s)) {
    const of = (e: string, v: string) => [...e.replace(/\s|\*/g, '').matchAll(new RegExp(`([-+]?)(\\d*)${v}`, 'g'))].reduce((n, k) => n + (k[1] === '-' ? -1 : 1) * Number(k[2] || 1), 0);
    return hit('matrices', { mode: 'solve', c_n: '3x3', A: three.map((e) => ['x', 'y', 'z'].map((v) => of(e, v)).join(' ')).join('; '), V: three.map((e) => e.split('=')[1].trim()).join('; ') });
  }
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
