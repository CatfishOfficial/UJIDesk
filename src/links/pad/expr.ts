import type { Fn } from '../../math/formula/parse';
import { parseUnit } from '../../math/formula/units';
import { wordTable } from '../../state/wordTable';

/**
 * The scratchpad's own little language: what goes between [ ] and { }.
 *
 *   {v - start -> mph : 2}
 *   {if(v > 20 m/s, "Fast", "Slow")}
 *   <start = [v]>      a name for this note (readDef, below)
 *
 * It's a fixed grammar read by hand into a tree. Only the functions listed
 * here exist, and nothing typed is ever run as code. The numbers and units are
 * worked out in work.ts.
 */

export type About = 'unit' | 'symbol' | 'source' | 'formula';

export type PadNode =
  | { t: 'num'; v: number; unit?: string }
  | { t: 'const'; name: 'π' | 'e' }
  /** `key` is how it was written ("Waves.v"), which is what a link is remembered by. `at` and `end` are where. */
  | { t: 'name'; key: string; name: string; from?: string; at: number; end: number }
  | { t: 'neg'; a: PadNode }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: PadNode; b: PadNode }
  | { t: 'fn'; name: Fn; a: PadNode }
  | { t: 'round'; a: PadNode; places: number }
  | { t: 'about'; what: About; a: Extract<PadNode, { t: 'name' }> }
  /** [b] inside a live expression: worked out once, and kept. */
  | { t: 'snap'; src: string; a: PadNode; at: number; end: number }
  /** One of the note's own functions: kinetic(2 kg, 3 m/s). */
  | { t: 'call'; f: PadName; args: PadNode[] }
  | { t: 'text'; s: string }
  | { t: 'truth'; is: boolean }
  /** `also` makes it a range: 0 < a < 100 compares a on both sides. */
  | { t: 'cmp'; op: Compare; a: PadNode; b: PadNode; also?: { op: Compare; c: PadNode } }
  | { t: 'near'; a: PadNode; b: PadNode; by: PadNode }
  | { t: 'logic'; op: 'and' | 'or'; a: PadNode; b: PadNode }
  | { t: 'not'; a: PadNode }
  | { t: 'if'; c: PadNode; a: PadNode; b: PadNode };
export type PadName = Extract<PadNode, { t: 'name' }>;

export type Compare = '>' | '<' | '>=' | '<=' | '==' | '!=' | '~';

export interface Format {
  kind: 'places' | 'sig' | 'sci' | 'frac' | 'percent';
  n?: number;
}

export interface PadExpr {
  body: PadNode;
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
  /** Whether it's one of the note's own functions. */
  isFn?: (word: string) => boolean;
}

const FUNCTIONS = wordTable<Fn>({
  sqrt: 'sqrt', cbrt: 'cbrt', abs: 'abs', sin: 'sin', cos: 'cos', tan: 'tan',
  asin: 'asin', acos: 'acos', atan: 'atan', arcsin: 'asin', arccos: 'acos', arctan: 'atan',
  ln: 'ln', log: 'log', exp: 'exp',
});
const ABOUT = new Set<string>(['unit', 'symbol', 'source', 'formula']);
const CONSTANTS = wordTable<'π' | 'e'>({ π: 'π', pi: 'π', e: 'e' });
/** Words a note can't use for a name of its own. */
export const RESERVED = new Set([...Object.keys(FUNCTIONS), ...ABOUT, ...Object.keys(CONSTANTS), 'round', 'ans', 'if', 'and', 'or', 'not', 'near', 'true', 'false']);
/** "and" is a word in the language only where math could go on. */
const JOIN = /^(and|or)(?![A-Za-z0-9_])/;

export const NAME = /^∠?[A-Za-zΑ-Ωα-ω][A-Za-z0-9Α-Ωα-ω_₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜᵢᵣ′']*/u;
const SUPERS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const LIMIT = { chars: 300, depth: 30 };

/** The unit written after a number: "20 m/s" gives "m/s", "5 m/t" only "m". J*s is J·s, unless s is a name here. */
function unitAt(typed: string, isName: (n: string) => boolean): { unit: string; len: number } | null {
  const rest = typed.replace(/(?<=[A-Za-zµμΩ\d⁰¹²³⁴-⁹])\*(?=([A-Za-zµμΩ]+))/gu, (star, next: string) => (isName(next) ? star : '·'));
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
export function readExpr(src: string, known: Known, opts: { inside?: boolean; def?: DefMarks } = {}): PadExpr {
  const { inside, def } = opts;
  if (src.length > LIMIT.chars) throw new PadError('That’s too long to work out in one go.', true);
  let i = 0;
  let depth = 0;
  /** Inside an if(), "High" is words. Anywhere else, "Wave speed" is a name. */
  let words = def ? 1 : 0;
  /** Inside a { } or [ ] of a definition. */
  let wrapped = 0;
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

  const nameNode = (): PadName => {
    skip();
    const start = i;
    const from = source();
    const quoted = /^"([^"]+)"/.exec(rest());
    const name = quoted ? quoted[1] : word();
    if (!name) return fail('A name goes here, like v.');
    i += quoted ? quoted[0].length : name.length;
    if (def && !wrapped && !def.params?.includes(name)) def.loose = true;
    return { t: 'name', key: src.slice(start, i), name, ...(from ? { from } : {}), at: start, end: i };
  };
  /** Comma-separated values, after "(". */
  const args = (): PadNode[] => {
    const out: PadNode[] = [];
    if (eat(')')) return out;
    for (;;) {
      out.push(either());
      if (eat(')')) return out;
      if (!eat(',')) fail('A ( is never closed.');
    }
  };

  const primary = (): PadNode => {
    skip();
    const c = src[i];
    if (c === undefined) return fail('Something’s missing at the end.');
    if (++depth > LIMIT.depth) return fail('That has too many brackets to read.');
    try {
      if (c === '(') {
        i++;
        const a = either();
        if (!eat(')')) fail('A ( is never closed.');
        return a;
      }
      if (c === '[') {
        if (inside) fail('Square brackets only go one deep.');
        const at = i;
        const end = src.indexOf(']', i);
        if (end < 0) fail('A [ is never closed.');
        const inner = src.slice(i + 1, end).trim();
        const read = readExpr(inner, known, { inside: true });
        if (isTest(read.body) || read.unit || read.format) fail(`Only a value goes in [ ] here, like [${inner.match(NAME)?.[0] ?? 'v'}].`);
        i = end + 1;
        return { t: 'snap', src: inner.replace(/\s+/g, ''), a: moved(read.body, src.indexOf(inner, at + 1)), at, end: i };
      }
      if (c === '{') {
        // Only a definition has { } inside it: <a = {v} * 2>.
        if (!def || wrapped) return fail('Curly braces don’t go inside other brackets. Use round ones.');
        i++;
        wrapped++;
        def.follows = true;
        const a = either();
        wrapped--;
        if (!eat('}')) fail('A { is never closed.');
        return a;
      }
      if (c === '√') {
        i++;
        return { t: 'fn', name: 'sqrt', a: primary() };
      }
      const num = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+(?![A-Za-z]))?/i.exec(rest());
      if (num) {
        i += num[0].length;
        // 6.626 × 10⁻³⁴ is one number, the way answers are written, so a unit can come after it.
        const power = /^\s*[×*·]\s*10(?:\^([-−]?\d+)|([⁻⁰¹²³⁴-⁹]+))(?![\d.^])/u.exec(rest());
        const joins = power && (power[0].includes('×') || unitAt(rest().slice(power[0].length), known.isName));
        if (joins) i += power[0].length;
        const e = joins && (power[1]?.replace('−', '-') ?? [...power[2]].map((c) => SUPERS[c]).join(''));
        const v = e ? Number(`${Number(num[0])}e${e}`) : Number(num[0]);
        // "2m" is 2 · m when m is linked. "2 m" is two meters, always.
        const glued = NAME.exec(rest())?.[0];
        const u = glued && known.isName(glued) ? null : unitAt(rest(), known.isName);
        if (!u) return { t: 'num', v };
        i += u.len;
        return { t: 'num', v, unit: u.unit };
      }
      if (c === '"') {
        const text = /^"([^"]*)"/.exec(rest());
        if (!text) return fail('A " is never closed.');
        if (!words) return nameNode();
        i += text[0].length;
        return { t: 'text', s: text[1] };
      }
      const w = word();
      if (!w) return fail(`I can’t read “${c}” here.`);
      const called = /^\s*\(/.test(src.slice(i + w.length));
      const low = w.toLowerCase();
      if (known.isFn?.(w)) {
        if (!called) return fail(`${w} is a function, so it needs values: ${w}(…).`);
        const f = nameNode();
        eat('(');
        return { t: 'call', f, args: args() };
      }
      if (called && !known.isName(w) && (low === 'if' || low === 'near' || low === 'not')) {
        i += w.length;
        eat('(');
        if (low === 'if') words++;
        const got = args();
        if (low === 'if') words--;
        if (low === 'not') return got.length === 1 ? { t: 'not', a: got[0] } : fail('not() takes one thing, like not(a == b).');
        if (got.length !== 3) return fail(low === 'if' ? 'if() takes three things: if(a > 10, "High", "Low").' : 'near() takes three things: two values and how close, like near(a, b, 0.01).');
        return low === 'if' ? { t: 'if', c: got[0], a: got[1], b: got[2] } : { t: 'near', a: got[0], b: got[1], by: got[2] };
      }
      if ((low === 'true' || low === 'false') && !known.isName(w)) {
        i += w.length;
        return { t: 'truth', is: low === 'true' };
      }
      if (called && (FUNCTIONS[low] || ABOUT.has(low) || low === 'round') && !(known.isName(w) && !FUNCTIONS[low])) {
        i += w.length;
        eat('(');
        if (ABOUT.has(low)) {
          const a = nameNode();
          if (!eat(')')) fail(`${low}() takes one name, like ${low}(v).`);
          return { t: 'about', what: low as About, a };
        }
        const a = either();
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
          if (def && !wrapped && parts.some((n) => !CONSTANTS[n] && !def.params?.includes(n))) def.loose = true;
          return parts
            .map((name): PadNode => {
              const at = i;
              i += name.length;
              return CONSTANTS[name] ? { t: 'const', name: CONSTANTS[name] } : { t: 'name', key: name, name, at, end: i };
            })
            .reduce((a, b) => ({ t: 'bin', op: '*', a, b }));
        }
      }
      if (called && !known.isName(w)) return fail(`Nothing here is called ${w}().`);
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
      else if (/^\s*[([√]/.test(rest()) || (/[)\]}]/.test(src[i - 1]) && NAME.test(rest()) && !JOIN.test(rest()))) a = { t: 'bin', op: '*', a, b: power() };
      else if (a.t === 'num' && !a.unit && NAME.test(rest().trimStart()) && !JOIN.test(rest().trimStart())) {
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

  const op = (): Compare | undefined => {
    skip();
    const m = /^(>=|<=|==|!=|≥|≤|≠|≈|>|<|~)/.exec(rest())?.[1];
    if (!m) return undefined;
    i += m.length;
    if (m !== '==' && at('=')) fail('Use >, <, >=, <=, == or !=.');
    return ({ '≥': '>=', '≤': '<=', '≠': '!=', '≈': '~' } as Record<string, Compare>)[m] ?? (m as Compare);
  };
  const test = (): PadNode => {
    const a = sum();
    const first = op();
    if (!first) return a;
    const b = sum();
    const then = op();
    if (!then) return { t: 'cmp', op: first, a, b };
    if (!/^[<>]/.test(first) || then[0] !== first[0]) return fail('Compare two things at a time, or a range like 0 < a < 100.');
    const c = sum();
    if (op()) fail('Compare two things at a time, or a range like 0 < a < 100.');
    return { t: 'cmp', op: first, a, b, also: { op: then, c } };
  };
  const join = (word: 'and' | 'or', next: () => PadNode) => (): PadNode => {
    let a = next();
    for (;;) {
      skip();
      if (JOIN.exec(rest())?.[1] !== word) return a;
      i += word.length;
      a = { t: 'logic', op: word, a, b: next() };
    }
  };
  const either: () => PadNode = join('or', join('and', test));

  skip();
  if (i >= src.length) fail('Nothing’s in the brackets yet.', true);
  const out = { body: either() } as PadExpr;
  skip();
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
  if (i < src.length) fail(/^=/.test(rest()) ? 'To compare, use ==. To name something, use < >, like <start=[v]>.' : `I can’t read “${rest().slice(0, 12)}” here.`);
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

/** What a definition's reader notices along the way. */
interface DefMarks {
  params?: string[];
  /** A name outside any [ ] or { }: is it to be taken once, or followed? */
  loose?: boolean;
  /** Something in it is in { }. */
  follows?: boolean;
}

/** <name = …>, read. */
export interface PadDef {
  name: string;
  /**
   * slot: <x>, waiting for a value. set: a value typed in. once: taken from [ ].
   * live: follows. loose: uses a name without saying which of the two. fn: a
   * function. slider: a value with a range.
   */
  kind: 'slot' | 'set' | 'once' | 'live' | 'loose' | 'fn' | 'slider';
  /** What's after the =. */
  rhs: string;
  expr?: PadExpr;
  params?: string[];
  range?: { min: PadExpr; max: PadExpr; step?: PadExpr };
}

const HEAD = /^\s*([^\s=(){}[\]<>,"]+)\s*(?:\(([^()]*)\))?\s*(?:=|$)/u;
/** Where the bracket opened at `i` closes, or -1. Quotes are skipped over. */
export function closes(src: string, i: number): number {
  const pair: Record<string, string> = { '[': ']', '{': '}', '(': ')' };
  const stack: string[] = [];
  let quoted = false;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (pair[c]) stack.push(pair[c]);
    else if (c === stack[stack.length - 1]) {
      stack.pop();
      if (!stack.length) return j;
    }
  }
  return -1;
}
/** Splits at commas that aren't inside brackets or quotes. */
export function commas(src: string): string[] {
  const out: string[] = [];
  let from = 0;
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '"') quoted = !quoted;
    else if (!quoted && /[[{(]/.test(src[i])) i = Math.max(i, closes(src, i));
    else if (!quoted && src[i] === ',') {
      out.push(src.slice(from, i));
      from = i + 1;
    }
  }
  return [...out, src.slice(from)];
}

/** Checks a name a note wants to use. */
function goodName(name: string): string {
  if (NAME.exec(name)?.[0] !== name) throw new PadError(`“${name}” can’t be a name. Start with a letter, like start.`);
  if (RESERVED.has(name)) throw new PadError(`${name} already means something. Pick another name.`);
  return name;
}

/** Reads what's between < and >. Positions in the result are places in `src`. */
export function readDef(src: string, known: Known): PadDef {
  const head = HEAD.exec(src);
  if (!head) throw new PadError('A definition starts with a name, like <start=[v]>.', true);
  const name = goodName(head[1]);
  const from = head[0].length;
  const rhs = src.slice(from).trim();
  const at = src.indexOf(rhs, from);
  if (!/=\s*$/.test(head[0]) || !rhs || rhs === '?') {
    if (head[2] !== undefined) throw new PadError(`What does ${name}() work out? Put it after the =.`);
    return { name, kind: 'slot', rhs: '' };
  }
  const shift = (e: PadExpr, by: number): PadExpr => ({ ...e, body: moved(e.body, by) });
  if (head[2] !== undefined) {
    const params = head[2].split(',').map((p) => p.trim()).filter(Boolean).map(goodName);
    if (!params.length) throw new PadError(`${name}() needs something to work on, like ${name}(x).`);
    if (new Set(params).size < params.length) throw new PadError('Each of a function’s letters needs its own name.');
    const marks: DefMarks = { params };
    const expr = readExpr(rhs, { ...known, isName: (w) => params.includes(w) || known.isName(w), isFn: (w) => !params.includes(w) && (!!known.isFn?.(w) || (w === name && !known.isName(name))) }, { def: marks });
    if (namesIn(expr).some((n) => n.key === name && !params.includes(name) && !known.isName(name))) throw new PadError(`${name} would go round in circles: it’s made from itself.`);
    if (marks.loose) {
      const n = namesIn(expr).find((x) => !params.includes(x.key));
      throw new PadError(`${n?.key ?? 'A name'} isn’t one of ${name}’s letters. Put it in { } to follow it, or [ ] to keep it as it is.`);
    }
    return { name, kind: 'fn', rhs, params, expr: shift(expr, at) };
  }
  const parts = commas(rhs);
  if (parts.length > 1 && /\.\./.test(parts[1])) {
    if (parts.length > 3) throw new PadError('A slider is a start, a range and a step, like <a=5,0..10,0.5>.');
    const [min, max] = parts[1].split(/\.\.+/);
    const read = (t: string | undefined, what: string) => {
      if (!t?.trim()) throw new PadError(`This slider needs ${what}, like <a=5,0..10,0.5>.`);
      const e = readExpr(t.trim(), { isName: () => false, sources: [] }, { def: {} });
      if (namesIn(e).length) throw new PadError('A slider’s numbers are plain ones, like <a=5,0..10,0.5>.');
      return e;
    };
    return { name, kind: 'slider', rhs, expr: read(parts[0], 'a start'), range: { min: read(min, 'a lowest value'), max: read(max, 'a highest value'), ...(parts[2] ? { step: read(parts[2], 'a step') } : {}) } };
  }
  // The whole thing in one pair of brackets works like it would anywhere on the page.
  if (/^[[{]/.test(rhs) && closes(rhs, 0) === rhs.length - 1) {
    const inner = rhs.slice(1, -1);
    const start = inner.length - inner.trimStart().length;
    return { name, kind: rhs[0] === '{' ? 'live' : 'once', rhs, expr: shift(readExpr(inner.trim(), known), at + 1 + start) };
  }
  const marks: DefMarks = {};
  const expr = shift(readExpr(rhs, known, { def: marks }), at);
  return { name, kind: marks.loose ? 'loose' : marks.follows ? 'live' : namesIn(expr).length ? 'once' : 'set', rhs, expr };
}

/** The parts right under a node. */
export function partsOf(n: PadNode): PadNode[] {
  switch (n.t) {
    case 'bin':
    case 'logic': return [n.a, n.b];
    case 'near': return [n.a, n.b, n.by];
    case 'if': return [n.c, n.a, n.b];
    case 'cmp': return [n.a, n.b, ...(n.also ? [n.also.c] : [])];
    case 'call': return [n.f, ...n.args];
    default: return 'a' in n ? [n.a] : [];
  }
}
/** Where names are is counted from the start of what was read; this counts from further back. Changes it in place. */
function moved(n: PadNode, by: number): PadNode {
  if ('at' in n) {
    n.at += by;
    n.end += by;
  }
  partsOf(n).forEach((p) => moved(p, by));
  return n;
}
/** True or false, not a value. */
export const isTest = (n: PadNode) => n.t === 'cmp' || n.t === 'near' || n.t === 'logic' || n.t === 'not' || n.t === 'truth';

/** Every name in an expression, the ones inside snapshots too (or only those outside them). */
export function namesIn(e: PadExpr, snaps = true): PadName[] {
  const out: PadName[] = [];
  const walk = (n: PadNode) => {
    if (n.t === 'name') out.push(n);
    else if (n.t !== 'snap' || snaps) partsOf(n).forEach(walk);
  };
  walk(e.body);
  return out;
}
/** Every [ ] in an expression. */
export function snapsIn(e: PadExpr): Extract<PadNode, { t: 'snap' }>[] {
  const out: Extract<PadNode, { t: 'snap' }>[] = [];
  const walk = (n: PadNode) => (n.t === 'snap' ? void out.push(n) : partsOf(n).forEach(walk));
  walk(e.body);
  return out;
}

/** Whether it's only a number with nothing done to it, like a footnote's [3]. */
export const justNumber = (e: PadExpr) => (e.body.t === 'num' || (e.body.t === 'neg' && e.body.a.t === 'num')) && !e.unit && !e.format;
