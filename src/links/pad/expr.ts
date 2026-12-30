import type { Fn } from '../../math/formula/parse';
import { parseUnit } from '../../math/formula/units';

/**
 * The scratchpad's own little language: what goes between [ ] and { }.
 *
 *   [speed0 := v]      a name for this note
 *   {v - start -> mph : 2}
 *
 * It's a fixed grammar read by hand into a tree. Only the functions listed
 * here exist, and nothing typed is ever run as code. The numbers and units are
 * worked out in work.ts.
 */

export type About = 'unit' | 'symbol' | 'source' | 'formula';

export type PadNode =
  | { t: 'num'; v: number; unit?: string }
  | { t: 'const'; name: 'π' | 'e' }
  /** `key` is how it was written ("Waves.v"), which is what a link is remembered by. */
  | { t: 'name'; key: string; name: string; from?: string }
  | { t: 'neg'; a: PadNode }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: PadNode; b: PadNode }
  | { t: 'fn'; name: Fn; a: PadNode }
  | { t: 'round'; a: PadNode; places: number }
  | { t: 'about'; what: About; a: Extract<PadNode, { t: 'name' }> }
  /** [b] inside a live expression: worked out once, and kept. */
  | { t: 'snap'; src: string; a: PadNode };

export type Compare = '>' | '<' | '>=' | '<=';

export interface Format {
  kind: 'places' | 'sig' | 'sci' | 'frac' | 'percent';
  n?: number;
}

export interface PadExpr {
  /** A name for the result, for the rest of the note. */
  name?: string;
  body: PadNode;
  compare?: { op: Compare; to: PadNode };
  /** The unit to show it in. */
  unit?: string;
  format?: Format;
}

/** Can't be read. `prose` when it's most likely just writing in brackets. */
export class PadError extends Error {
  constructor(message: string, public prose = false) {
    super(message);
  }
}

export interface Known {
  /** Whether a word is a name something linked (or this note) has. */
  isName: (word: string) => boolean;
  /** Titles of the linked windows, for "Waves.v". */
  sources: string[];
}

const FUNCTIONS: Record<string, Fn> = {
  sqrt: 'sqrt', cbrt: 'cbrt', abs: 'abs', sin: 'sin', cos: 'cos', tan: 'tan',
  asin: 'asin', acos: 'acos', atan: 'atan', arcsin: 'asin', arccos: 'acos', arctan: 'atan',
  ln: 'ln', log: 'log', exp: 'exp',
};
const ABOUT = new Set<string>(['unit', 'symbol', 'source', 'formula']);
const CONSTANTS: Record<string, 'π' | 'e'> = { π: 'π', pi: 'π', e: 'e' };
/** Words a note can't use for a name of its own. */
export const RESERVED = new Set([...Object.keys(FUNCTIONS), ...ABOUT, ...Object.keys(CONSTANTS), 'round', 'ans']);

export const NAME = /^∠?[A-Za-zΑ-Ωα-ω][A-Za-z0-9Α-Ωα-ω_₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜᵢᵣ′']*/u;
const SUPERS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const LIMIT = { chars: 300, depth: 30 };

/** The unit written after a number: "20 m/s" gives "m/s", "5 m/t" only "m". */
function unitAt(rest: string): { unit: string; len: number } | null {
  const m = /^\s*((?:[A-Za-zµμΩ°%]+(?:\^-?\d+|[⁰¹²³⁴-⁹⁻]+)?)(?:[·/](?:[A-Za-zµμΩ°]+(?:\^-?\d+|[⁰¹²³⁴-⁹⁻]+)?|\([A-Za-zµμΩ·^0-9²³]+\)))*)/u.exec(rest);
  if (!m) return null;
  const lead = m[0].length - m[1].length;
  for (let text = m[1]; text; text = text.slice(0, Math.max(text.lastIndexOf('/'), text.lastIndexOf('·'), 0))) {
    // "2 mv" isn't in millivolts of anything unless that's the whole word, so only whole words count.
    try {
      parseUnit(text);
      return { unit: text, len: lead + text.length };
    } catch {
      /* try it without its last part */
    }
  }
  return null;
}

/** Reads what's between the brackets. Throws a PadError with a sentence a student can act on. */
export function readExpr(src: string, known: Known, inside = false): PadExpr {
  if (src.length > LIMIT.chars) throw new PadError('That’s too long to work out in one go.', true);
  let i = 0;
  let depth = 0;
  const skip = () => {
    while (/\s/.test(src[i] ?? '')) i++;
  };
  const rest = () => src.slice(i);
  const at = (s: string) => {
    skip();
    return src.startsWith(s, i);
  };
  const eat = (s: string) => at(s) && ((i += s.length), true);
  const fail = (message: string, prose = false): never => {
    throw new PadError(message, prose);
  };
  const word = () => NAME.exec(rest())?.[0];

  /** "Waves." or "RC circuits." before a name. */
  const source = (): string | undefined => {
    const low = rest().toLowerCase();
    const title = known.sources.filter((t) => low.startsWith(`${t.toLowerCase()}.`)).sort((a, b) => b.length - a.length)[0];
    if (title) {
      i += title.length + 1;
      return title;
    }
    const m = /^([A-Za-z][A-Za-z0-9]*)\.(?=["∠A-Za-zΑ-Ωα-ω])/u.exec(rest());
    if (!m) return undefined;
    i += m[0].length;
    return m[1];
  };

  const nameNode = (): Extract<PadNode, { t: 'name' }> => {
    skip();
    const start = i;
    const from = source();
    const quoted = /^"([^"]+)"/.exec(rest());
    const name = quoted ? quoted[1] : word();
    if (!name) return fail('A name goes here, like v.');
    i += quoted ? quoted[0].length : name.length;
    return { t: 'name', key: src.slice(start, i), name, ...(from ? { from } : {}) };
  };

  const primary = (): PadNode => {
    skip();
    const c = src[i];
    if (c === undefined) return fail('Something’s missing at the end.');
    if (++depth > LIMIT.depth) return fail('That has too many brackets to read.');
    try {
      if (c === '(') {
        i++;
        const a = sum();
        if (!eat(')')) fail('A ( is never closed.');
        return a;
      }
      if (c === '[') {
        if (inside) fail('Square brackets only go one deep.');
        const end = src.indexOf(']', i);
        if (end < 0) fail('A [ is never closed.');
        const inner = src.slice(i + 1, end).trim();
        const read = readExpr(inner, known, true);
        if (read.name || read.compare || read.unit || read.format) fail(`Only a value goes in [ ] here, like [${inner.match(NAME)?.[0] ?? 'v'}].`);
        i = end + 1;
        return { t: 'snap', src: inner.replace(/\s+/g, ''), a: read.body };
      }
      if (c === '{') return fail('Curly braces don’t go inside other brackets. Use round ones.');
      if (c === '√') {
        i++;
        return { t: 'fn', name: 'sqrt', a: primary() };
      }
      const num = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+(?![A-Za-z]))?/i.exec(rest());
      if (num) {
        i += num[0].length;
        const v = Number(num[0]);
        // "2m" is 2 · m when m is linked. "2 m" is two meters, always.
        const glued = NAME.exec(rest())?.[0];
        const u = glued && known.isName(glued) ? null : unitAt(rest());
        if (!u) return { t: 'num', v };
        i += u.len;
        return { t: 'num', v, unit: u.unit };
      }
      if (c === '"') return nameNode();
      const w = word();
      if (!w) return fail(`I can’t read “${c}” here.`);
      const called = /^\s*\(/.test(src.slice(i + w.length));
      const low = w.toLowerCase();
      if (called && (FUNCTIONS[low] || ABOUT.has(low) || low === 'round') && !(known.isName(w) && !FUNCTIONS[low])) {
        i += w.length;
        eat('(');
        if (ABOUT.has(low)) {
          const a = nameNode();
          if (!eat(')')) fail(`${low}() takes one name, like ${low}(v).`);
          return { t: 'about', what: low as About, a };
        }
        const a = sum();
        if (low === 'round') {
          let places = 0;
          if (eat(',')) {
            skip();
            const d = /^-?\d+/.exec(rest());
            if (!d || Math.abs(Number(d[0])) > 12) return fail('round() takes a value and how many decimals, like round(v, 2).');
            places = Number(d[0]);
            i += d[0].length;
          }
          if (!eat(')')) fail(at(',') || rest() ? 'round() takes a value and how many decimals, like round(v, 2).' : 'A ( is never closed.');
          return { t: 'round', a, places };
        }
        if (at(',')) fail(`${w}() takes one value.`);
        if (!eat(')')) fail('A ( is never closed.');
        return { t: 'fn', name: FUNCTIONS[low], a };
      }
      if (FUNCTIONS[low] && !known.isName(w)) return fail(`Put brackets after ${w}: ${w}(…).`);
      if (CONSTANTS[w] && src[i + w.length] !== '.') {
        i += w.length;
        const c: PadNode = { t: 'const', name: CONSTANTS[w] };
        // "π rad" and "2π rad"
        const angle = /^\s*(rad|deg|°)(?![A-Za-z])/.exec(rest());
        if (!angle) return c;
        i += angle[0].length;
        return { t: 'bin', op: '*', a: c, b: { t: 'num', v: 1, unit: angle[1] } };
      }
      // "fλ" is f · λ, when both are linked and "fλ" isn't.
      if (!known.isName(w) && src[i + w.length] !== '.') {
        const parts = splitKnown(w, known.isName);
        if (parts) {
          i += w.length;
          return parts.map((name): PadNode => (CONSTANTS[name] ? { t: 'const', name: CONSTANTS[name] } : { t: 'name', key: name, name })).reduce((a, b) => ({ t: 'bin', op: '*', a, b }));
        }
      }
      return nameNode();
    } finally {
      depth--;
    }
  };

  const power = (): PadNode => {
    const a = primary();
    skip();
    const sup = /^[⁰¹²³⁴-⁹⁻]+/u.exec(rest());
    if (sup) {
      i += sup[0].length;
      return { t: 'bin', op: '^', a, b: { t: 'num', v: Number([...sup[0]].map((c) => SUPERS[c]).join('')) } };
    }
    if (!eat('^')) return a;
    const minus = eat('-') || eat('−');
    const b = power();
    return { t: 'bin', op: '^', a, b: minus ? { t: 'neg', a: b } : b };
  };
  const unary = (): PadNode => (eat('-') || eat('−') ? { t: 'neg', a: unary() } : eat('+') ? unary() : power());
  const product = (): PadNode => {
    let a = unary();
    for (;;) {
      if (eat('*') || eat('·') || eat('×')) a = { t: 'bin', op: '*', a, b: unary() };
      else if (eat('/') || eat('÷')) a = { t: 'bin', op: '/', a, b: unary() };
      // Side by side: 2a, 2(a + b), (a)b. Two words with a space are writing, not math.
      else if (/^\s*[([√]/.test(rest()) || (src[i - 1] === ')' && NAME.test(rest()))) a = { t: 'bin', op: '*', a, b: power() };
      else if (a.t === 'num' && !a.unit && NAME.test(rest().trimStart())) {
        skip();
        a = { t: 'bin', op: '*', a, b: power() };
      } else return a;
    }
  };
  const sum = (): PadNode => {
    let a = product();
    for (;;) {
      skip();
      if (src.startsWith('->', i)) return a;
      if (eat('+')) a = { t: 'bin', op: '+', a, b: product() };
      else if (eat('-') || eat('−')) a = { t: 'bin', op: '-', a, b: product() };
      else return a;
    }
  };

  const out = {} as PadExpr;
  const def = /^\s*([^\s:=[\](){}]+)\s*:=/u.exec(src);
  if (def) {
    const name = NAME.exec(def[1])?.[0];
    if (name !== def[1]) fail(`“${def[1]}” can’t be a name. Start with a letter, like start.`);
    if (RESERVED.has(def[1])) fail(`${def[1]} already means something. Pick another name.`);
    out.name = def[1];
    i = def[0].length;
  }
  skip();
  if (i >= src.length) fail(def ? `What is ${def[1]}? Put a value after :=` : 'Nothing’s in the brackets yet.', !def);
  out.body = sum();
  skip();
  const op = /^(>=|<=|≥|≤|>|<)/.exec(rest())?.[1];
  if (op) {
    i += op.length;
    if (at('=')) fail('Use >, <, >= or <=.');
    out.compare = { op: op === '≥' ? '>=' : op === '≤' ? '<=' : (op as Compare), to: sum() };
    skip();
    if (/^[<>≥≤]/.test(rest())) fail('Compare two things at a time.');
  }
  if (eat('->') || eat('→')) {
    skip();
    const m = /^[^:]+/.exec(rest());
    const unit = m?.[0].trim() ?? '';
    try {
      parseUnit(unit);
    } catch {
      fail(unit ? `“${unit}” isn’t a unit I know.` : 'Which unit? Like v->mph.');
    }
    out.unit = unit;
    i += m![0].length;
  }
  if (eat(':')) {
    skip();
    out.format = readFormat(rest().trim()) ?? fail('After the : put decimals (2), sig(3), sci, frac or percent.');
    i = src.length;
  }
  skip();
  if (i < src.length) fail(/^=/.test(rest()) ? 'Use >, <, >= or <=. To name something, use :=.' : `I can’t read “${rest().slice(0, 12)}” here.`);
  return out;
}

function readFormat(text: string): Format | undefined {
  const m = /^(?:(\d{1,2})|(sig|sci|frac|percent)(?:\(\s*(\d{1,2})\s*\))?)$/.exec(text);
  if (!m) return undefined;
  if (m[1]) return Number(m[1]) <= 12 ? { kind: 'places', n: Number(m[1]) } : undefined;
  const n = m[3] === undefined ? undefined : Number(m[3]);
  if (m[2] === 'sig') return n && n <= 12 ? { kind: 'sig', n } : undefined;
  return (n ?? 0) <= 12 ? { kind: m[2] as Format['kind'], ...(n !== undefined ? { n } : {}) } : undefined;
}

/** A run of letters as names one after another, only when every part is known. */
function splitKnown(run: string, isName: (w: string) => boolean): string[] | null {
  if (run.length < 2) return null;
  const go = (s: string): string[] | null => {
    if (!s) return [];
    for (let n = s.length; n > 0; n--) {
      const head = s.slice(0, n);
      if (!isName(head) && head !== 'π') continue;
      const tail = go(s.slice(n));
      if (tail) return [head, ...tail];
    }
    return null;
  };
  const parts = go(run);
  return parts && parts.length > 1 ? parts : null;
}

/** Every name in an expression, the ones inside snapshots too (or only those outside them). */
export function namesIn(e: PadExpr, snaps = true): Extract<PadNode, { t: 'name' }>[] {
  const out: Extract<PadNode, { t: 'name' }>[] = [];
  const walk = (n: PadNode) => {
    if (n.t === 'name') out.push(n);
    else if (n.t === 'bin') (walk(n.a), walk(n.b));
    else if (n.t === 'snap') snaps && walk(n.a);
    else if ('a' in n) walk(n.a);
  };
  walk(e.body);
  if (e.compare) walk(e.compare.to);
  return out;
}

/** Whether it's only a number with nothing done to it, like a footnote's [3]. */
export const justNumber = (e: PadExpr) => (e.body.t === 'num' || (e.body.t === 'neg' && e.body.a.t === 'num')) && !e.compare && !e.unit && !e.format && !e.name;
