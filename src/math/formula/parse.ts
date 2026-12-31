/**
 * The formula engine's language: a small, fixed grammar parsed by hand into a
 * syntax tree. Nothing is ever run as code (no eval, no Function): the tree is
 * all the engine works with, and it only knows the operations listed here.
 *
 * It reads formulas the way students and textbooks write them, following the
 * graph's conventions: implicit multiplication ("2ad", "½mv²"), subscripts
 * (v_0, v₀, v0 when v0 is a name in the procedure), superscripts (x²), Greek
 * letters by name or symbol (theta, θ), √ and π. A run of letters is split
 * into the longest names the procedure uses, so "KE" stays one name when it's
 * defined, and "ad" is a·d.
 */
import { plainMath } from '../rational';
import { wordTable } from '../../state/wordTable';

export type Fn = 'sqrt' | 'cbrt' | 'abs' | 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'ln' | 'log' | 'exp';

export type Node =
  | { t: 'num'; v: number; raw: string }
  | { t: 'var'; name: string }
  | { t: 'const'; name: 'π' | 'e' }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fn'; name: Fn; a: Node };

export class FormulaSyntaxError extends Error {}

/** Hard limits: a formula past these is refused, so nothing can run away. */
export const LIMITS = { chars: 4000, lines: 60, nodes: 800, depth: 40 } as const;

const FUNCTIONS: Record<string, Fn> = {
  sqrt: 'sqrt', cbrt: 'cbrt', abs: 'abs', sin: 'sin', cos: 'cos', tan: 'tan',
  asin: 'asin', acos: 'acos', atan: 'atan', arcsin: 'asin', arccos: 'acos', arctan: 'atan',
  ln: 'ln', log: 'log', exp: 'exp',
};
const GREEK = wordTable<string>({
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω', Omega: 'Ω',
});
const SUPERS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const SUBS: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₓ': 'x', 'ᵢ': 'i', 'ₙ': 'n', 'ₖ': 'k' };
const LETTER = /[A-Za-zα-ωΑ-Ω]/;

/** Unicode and typing variants folded to one spelling. */
export function normalize(src: string): string {
  return src
    .replace(/[−–—]/g, '-')
    .replace(/[×·∙⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/(sqrt|cbrt)(?=\d)/gi, '$1 ')
    .replace(/½/g, '(1/2)')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^(${[...m].map((c) => SUPERS[c]).join('')})`)
    .replace(/[₀₁₂₃₄₅₆₇₈₉ₓᵢₙₖ]+/g, (m) => `_${[...m].map((c) => SUBS[c]).join('')}`)
    .replace(/≥|=>/g, '>=')
    .replace(/≤|=</g, '<=');
}

/**
 * A variable's name in one spelling: v0, v_0, v_{0} and v₀ are all "v_0";
 * Greek words become their letters. Returns null for something that isn't a name.
 */
export function canonicalName(raw: string): string | null {
  const s = normalize(raw.trim()).replace(/[{}]/g, '');
  const m = /^([A-Za-zα-ωΑ-Ω]+?)(?:_?([0-9]+)|_([A-Za-z0-9]+))?$/.exec(s);
  if (!m) return null;
  const base = GREEK[m[1]] ?? m[1];
  if (FUNCTIONS[base]) return null;
  const sub = m[2] ?? m[3];
  return sub ? `${base}_${sub}` : base;
}

type Tok = ({ k: 'num'; v: number; raw: string } | { k: 'name'; v: string } | { k: 'fn'; v: Fn } | { k: 'op'; v: string }) & {
  /** There was a space before it: sin θ t is sin(θ) times t, sin ωt is sin(ωt). */
  gap?: boolean;
};
const INVERSE: Partial<Record<Fn, Fn>> = { sin: 'asin', cos: 'acos', tan: 'atan' };
/** Letters that are a whole angle by themselves, so v cosθt is v cos(θ) times t. */
const ANGLE = /^[θφαβγδ](?:_|$)/;

/**
 * Splits text into tokens. `names` are the variables the procedure knows
 * (canonical), used to split runs of letters: longest first.
 */
function lex(src: string, names: ReadonlySet<string>): { toks: Tok[]; notes: string[] } {
  const s = normalize(plainMath(src));
  const toks: Tok[] = [];
  const notes: string[] = [];
  // Every spelling of every known name, longest first: "v_0", "v0", "KE", "π"…
  const spellings: [string, string][] = [];
  for (const n of names) {
    spellings.push([n, n]);
    const plain = n.replace('_', '');
    if (plain !== n && /_[0-9]+$/.test(n)) spellings.push([plain, n]);
  }
  for (const [g, l] of Object.entries(GREEK)) spellings.push([g, l]);
  for (const f of Object.keys(FUNCTIONS)) spellings.push([f, `fn:${f}`]);
  spellings.push(['pi', 'π']);
  spellings.sort((a, b) => b[0].length - a[0].length);

  let i = 0;
  let space = false;
  const gaps = new Set<number>();
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      space = true;
      continue;
    }
    if (space) {
      gaps.add(toks.length);
      space = false;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] ?? ''))) {
      let j = i;
      while (j < s.length && /[0-9]/.test(s[j])) j++;
      if (s[j] === '.') {
        j++;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
      }
      // 1.2e-5, but not 2e (2·e) or 2ex
      const exp = /^[eE][+-]?[0-9]+/.exec(s.slice(j));
      if (exp && !LETTER.test(s[j + exp[0].length] ?? '')) j += exp[0].length;
      const raw = s.slice(i, j);
      const v = Number(raw);
      if (!Number.isFinite(v)) throw new FormulaSyntaxError(`"${raw}" is too big a number.`);
      toks.push({ k: 'num', v, raw });
      i = j;
      continue;
    }
    if (c === '√' || c === '∛') {
      toks.push({ k: 'fn', v: c === '√' ? 'sqrt' : 'cbrt' });
      i++;
      continue;
    }
    if (c === 'π') {
      toks.push({ k: 'name', v: 'π' });
      i++;
      continue;
    }
    if (LETTER.test(c)) {
      // A word: letters, then a subscript that belongs to its last letter (v0, v_0, v_{max}).
      const m = /^([A-Za-zα-ωΑ-Ω]+)(?:_\{([A-Za-z0-9]+)\}|_([A-Za-z0-9]+)|([0-9]+))?/.exec(s.slice(i))!;
      i += m[0].length;
      const letters = m[1];
      const sub = m[2] ?? m[3] ?? m[4];
      const whole = sub ? `${GREEK[letters] ?? letters}_${sub}` : null;
      if (whole && names.has(whole)) {
        toks.push({ k: 'name', v: whole });
        continue;
      }
      // Split the letters into the longest known spellings; any other letter is a variable of its own.
      const pieces: Tok[] = [];
      let p = 0;
      while (p < letters.length) {
        const rest = letters.slice(p);
        const hit = spellings.find(([sp]) => !sp.includes('_') && rest.startsWith(sp));
        if (hit) {
          p += hit[0].length;
          pieces.push(hit[1].startsWith('fn:') ? { k: 'fn', v: FUNCTIONS[hit[1].slice(3)] } : { k: 'name', v: hit[1] });
        } else {
          pieces.push({ k: 'name', v: rest[0] });
          p++;
        }
      }
      // The subscript goes with the last piece: "mv_0" is m·v₀.
      if (sub) {
        const last = pieces[pieces.length - 1];
        if (last.k !== 'name') throw new FormulaSyntaxError(`I can't read "${m[0]}".`);
        last.v = `${last.v}_${sub}`;
      }
      const shown = pieces.filter((x): x is { k: 'name'; v: string } => x.k === 'name');
      if (shown.length > 1) notes.push(`Read "${m[0]}" as ${shown.map((x) => x.v).join(' · ')}.`);
      toks.push(...pieces);
      continue;
    }
    if (s.startsWith('<=', i) || s.startsWith('>=', i)) {
      toks.push({ k: 'op', v: s.slice(i, i + 2) });
      i += 2;
      continue;
    }
    if ('+-*/^()=<>[],'.includes(c)) {
      toks.push({ k: 'op', v: c === '[' ? '(' : c === ']' ? ')' : c });
      i++;
      continue;
    }
    throw new FormulaSyntaxError(`I can't read "${c}".`);
  }
  for (const g of gaps) if (toks[g]) toks[g].gap = true;
  return { toks, notes };
}

class Parser {
  i = 0;
  nodes = 0;
  constructor(private toks: Tok[]) {}
  peek() {
    return this.toks[this.i];
  }
  isOp(v: string) {
    const t = this.peek();
    return !!t && t.k === 'op' && t.v === v;
  }
  count(depth: number) {
    if (++this.nodes > LIMITS.nodes) throw new FormulaSyntaxError('That formula is too long for UJI to work through.');
    if (depth > LIMITS.depth) throw new FormulaSyntaxError('That formula has too many brackets inside brackets.');
  }
  expr(d = 0): Node {
    this.count(d);
    let a = this.term(d + 1);
    while (this.isOp('+') || this.isOp('-')) {
      const op = (this.toks[this.i++] as { v: '+' | '-' }).v;
      a = { t: 'bin', op, a, b: this.term(d + 1) };
    }
    return a;
  }
  term(d: number): Node {
    this.count(d);
    let a = this.unary(d + 1);
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = (this.toks[this.i++] as { v: '*' | '/' }).v;
        a = { t: 'bin', op, a, b: this.unary(d + 1) };
        continue;
      }
      // Implicit multiplication: 2a, 2(a + b), (a)(b), a sin θ.
      const t = this.peek();
      if (t && (t.k === 'name' || t.k === 'num' || t.k === 'fn' || (t.k === 'op' && t.v === '('))) {
        a = { t: 'bin', op: '*', a, b: this.power(d + 1) };
        continue;
      }
      return a;
    }
  }
  unary(d: number): Node {
    this.count(d);
    if (this.isOp('-')) {
      this.i++;
      return { t: 'neg', a: this.unary(d + 1) };
    }
    if (this.isOp('+')) {
      this.i++;
      return this.unary(d + 1);
    }
    return this.power(d);
  }
  power(d: number): Node {
    this.count(d);
    const base = this.primary(d + 1);
    if (this.isOp('^')) {
      this.i++;
      const b = this.unary(d + 1);
      // e to a power with a letter in it is the number 2.718…; e² on its own could be an eccentricity.
      const number = (n: Node): boolean => n.t === 'num' || (n.t === 'neg' && number(n.a));
      return { t: 'bin', op: '^', a: base.t === 'var' && base.name === 'e' && !number(b) ? { t: 'const', name: 'e' } : base, b };
    }
    return base;
  }
  /**
   * What a function is taken of. With no brackets: a number and the letters after it (sin 2θ, sin 2πft), or letters
   * written together (sin ωt). √ and ∛ only take one thing.
   */
  taken(fn: Fn, d: number): Node {
    if (this.isOp('(')) return this.primary(d + 1);
    if (fn === 'sqrt' || fn === 'cbrt') return this.power(d + 1);
    if (this.isOp('-')) {
      this.i++;
      return { t: 'neg', a: this.taken(fn, d + 1) };
    }
    const name = () => {
      const t = this.toks[this.i - 1];
      return t?.k === 'name' ? t.v : '';
    };
    const isNum = (n: Node) => n.t === 'num' || (n.t === 'const' && n.name === 'π');
    let a = this.power(d + 1);
    let numbers = isNum(a);
    let phase = /^(?:π|ω)/.test(name());
    for (;;) {
      const t = this.peek();
      if (t?.k !== 'name' || ANGLE.test(name()) || (t.gap && (t.v === 'e' || !(numbers || phase)))) return a;
      const b = this.power(d + 1);
      numbers &&= isNum(b);
      phase ||= /^(?:π|ω)/.test(t.v);
      a = { t: 'bin', op: '*', a, b };
    }
  }
  primary(d: number): Node {
    this.count(d);
    const t = this.peek();
    if (!t) throw new FormulaSyntaxError('Something is missing at the end.');
    this.i++;
    if (t.k === 'num') return { t: 'num', v: t.v, raw: t.raw };
    if (t.k === 'name') {
      if (t.v === 'π') return { t: 'const', name: 'π' };
      return { t: 'var', name: t.v };
    }
    if (t.k === 'fn') {
      // sin²θ is (sin θ)², and sin⁻¹x is the angle whose sine is x.
      if (this.isOp('^')) {
        this.i++;
        const up = this.unary(d + 1);
        const back = up.t === 'neg' && up.a.t === 'num' && up.a.v === 1 ? INVERSE[t.v] : undefined;
        const a = this.taken(t.v, d);
        return back ? { t: 'fn', name: back, a } : { t: 'bin', op: '^', a: { t: 'fn', name: t.v, a }, b: up };
      }
      return { t: 'fn', name: t.v, a: this.taken(t.v, d) };
    }
    if (t.v === '(') {
      const inner = this.expr(d + 1);
      if (!this.isOp(')')) throw new FormulaSyntaxError('A bracket is never closed.');
      this.i++;
      return inner;
    }
    if (t.v === ')') throw new FormulaSyntaxError('There\'s a ")" with no "(" before it.');
    if (t.v === '=') throw new FormulaSyntaxError('Something is missing next to "=".');
    throw new FormulaSyntaxError(`Didn't expect "${t.v}" there.`);
  }
}

/** One expression, with the names the procedure knows. */
export function parseExpr(src: string, names: ReadonlySet<string> = new Set()): { node: Node; notes: string[] } {
  if (src.length > LIMITS.chars) throw new FormulaSyntaxError('That formula is too long.');
  const { toks, notes } = lex(src, names);
  if (!toks.length) throw new FormulaSyntaxError('Empty formula.');
  const p = new Parser(toks);
  const node = p.expr();
  if (p.i < toks.length) {
    const t = toks[p.i];
    throw new FormulaSyntaxError(t.k === 'op' && t.v === ')' ? 'There\'s a ")" with no "(" before it.' : t.k === 'op' && t.v === '=' ? 'Only one "=" per line.' : 'Something extra is at the end.');
  }
  return { node, notes: [...new Set(notes)] };
}

/** Every variable an expression uses. */
export function varsOf(n: Node, out = new Set<string>()): Set<string> {
  switch (n.t) {
    case 'var':
      out.add(n.name);
      break;
    case 'neg':
    case 'fn':
      varsOf(n.a, out);
      break;
    case 'bin':
      varsOf(n.a, out);
      varsOf(n.b, out);
      break;
  }
  return out;
}

/** How many times a variable appears. */
export function countVar(n: Node, name: string): number {
  switch (n.t) {
    case 'var':
      return n.name === name ? 1 : 0;
    case 'neg':
    case 'fn':
      return countVar(n.a, name);
    case 'bin':
      return countVar(n.a, name) + countVar(n.b, name);
    default:
      return 0;
  }
}
