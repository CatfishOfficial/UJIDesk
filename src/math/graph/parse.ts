import { mixedNumbers } from '../rational';
import { wordTable } from '../../state/wordTable';
/**
 * The graph's language: one line of the expression list in, a syntax tree out.
 *
 * Plain text is the stored form (the math field writes it, tools send it), so
 * this reads what a student would type: implicit multiplication ("2x", "3(x+1)",
 * "xsin x"), superscript digits ("x²"), "√", "π", "θ", and the bigger pieces a
 * grapher needs: user functions f(x), lists [1, 2, 3] and ranges [1...10],
 * points (a, b), piecewise {x < 0: −x, x}, restrictions {x > 0}, inequalities,
 * regressions with ~, d/dx, f′(x), sums, products and integrals.
 *
 * No eval, no Function constructor: everything is parsed by hand.
 */

export type Cmp = '<' | '<=' | '>' | '>=' | '=';
export type Rel = Cmp | '~';

export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'call'; name: string; args: Node[]; prime?: number; inv?: boolean }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fact'; a: Node }
  | { t: 'list'; items: Node[] }
  | { t: 'range'; start: Node; next?: Node; end: Node }
  | { t: 'tuple'; items: Node[] }
  | { t: 'piece'; cases: { cond: Node; val: Node }[]; other?: Node; restrict?: boolean }
  | { t: 'cmp'; ops: Cmp[]; args: Node[] }
  | { t: 'deriv'; v: string; a: Node }
  | { t: 'bigop'; op: 'sum' | 'prod'; v: string; from: Node; to: Node; body: Node }
  | { t: 'int'; v: string; from: Node; to: Node; body: Node }
  /** lim_(v→to) body; side +1 is from above (to⁺), −1 from below (to⁻), 0 both. */
  | { t: 'lim'; v: string; to: Node; side: -1 | 0 | 1; body: Node }
  | { t: 'index'; a: Node; i: Node }
  | { t: 'member'; a: Node; m: 'x' | 'y' };

/** One line: `lhs rel rhs`, a chain like `1 < y < 3`, or a bare expression (`rels` empty). */
export interface Statement {
  parts: Node[];
  rels: Rel[];
}

export class GraphSyntaxError extends Error {}

/** Built-in functions, by the name they're typed as. */
export const BUILTINS = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot',
  'arcsin', 'arccos', 'arctan', 'arcsec', 'arccsc', 'arccot',
  'sinh', 'cosh', 'tanh', 'sech', 'csch', 'coth',
  'arcsinh', 'arccosh', 'arctanh',
  'sqrt', 'cbrt', 'nthroot', 'abs', 'exp', 'ln', 'log',
  'floor', 'ceil', 'round', 'sign', 'mod', 'min', 'max', 'gcd', 'lcm',
  'ncr', 'npr', 'mean', 'median', 'total', 'length', 'stdev',
  'distance', 'midpoint',
  'segment', 'polygon', 'vector',
]);

/** The ones that draw a figure from points, instead of working out a number. */
export const FIGURES = new Set(['segment', 'polygon', 'vector']);

/** Other spellings students and other tools use. */
const ALIASES = wordTable<string>({
  asin: 'arcsin', acos: 'arccos', atan: 'arctan', asec: 'arcsec', acsc: 'arccsc', acot: 'arccot',
  asinh: 'arcsinh', acosh: 'arccosh', atanh: 'arctanh',
  sgn: 'sign', stddev: 'stdev', avg: 'mean', ceiling: 'ceil',
});

const GREEK = wordTable<string>({ theta: 'θ', phi: 'φ', alpha: 'α', beta: 'β', tau: 'τ', pi: 'π' });

/** Words recognized inside a run of letters, longest first, so "cosh" beats "cos" and "pix" is π·x. */
const INFINITY_WORDS = ['infinity', 'infty', 'inf'];
const WORDS = [...BUILTINS, ...Object.keys(ALIASES), ...Object.keys(GREEK), ...INFINITY_WORDS, 'prod', 'int', 'sum', 'lim'].sort((a, b) => b.length - a.length);

const LETTER = /[A-Za-zα-ωΑ-Ω]/;
const SUPER: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

type Tok =
  | { k: 'num'; v: number }
  | { k: 'id'; v: string; prime?: number }
  | { k: 'fn'; v: string }
  | { k: 'bigop'; v: 'sum' | 'prod' | 'int' | 'lim' }
  | { k: 'deriv'; v: string }
  | { k: 'op'; v: string };

/** Unicode and typing variants, folded to one spelling. */
export function normalizeGraphText(src: string): string {
  return mixedNumbers(src)
    .replace(/[−–—]/g, '-')
    .replace(/[×·∙⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤|=<|⩽/g, '<=')
    .replace(/≥|=>|⩾/g, '>=')
    .replace(/[∑Σ]/g, 'sum')
    .replace(/∏/g, 'prod')
    .replace(/∫/g, 'int')
    .replace(/->/g, '→')
    .replace(/…/g, '...')
    .replace(/′/g, "'")
    .replace(/½/g, '(1/2)')
    .replace(/⅓/g, '(1/3)')
    .replace(/¼/g, '(1/4)')
    .replace(/¾/g, '(3/4)')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^(${[...m].map((c) => SUPER[c]).join('')})`);
}

function lex(src: string): Tok[] {
  const s = normalizeGraphText(src);
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] ?? '') && s[i - 1] !== '.')) {
      let j = i;
      while (j < s.length && /[0-9]/.test(s[j])) j++;
      if (s[j] === '.' && s[j + 1] !== '.') {
        j++;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
      }
      // 1.2e-5, but not 2e (2·e) or 2ex
      if (s[j] === 'e' && /[0-9]/.test(s[j + 1] ?? '')) {
        j++;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
      } else if (s[j] === 'e' && /[+-]/.test(s[j + 1] ?? '') && /[0-9]/.test(s[j + 2] ?? '')) {
        j += 2;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
      }
      const raw = s.slice(i, j);
      const v = Number(raw);
      if (!Number.isFinite(v)) throw new GraphSyntaxError(`"${raw}" isn't a number.`);
      out.push({ k: 'num', v });
      i = j;
      continue;
    }
    if (c === 'π' || c === '∞') {
      out.push({ k: 'id', v: c });
      i++;
      continue;
    }
    if (c === '√') {
      out.push({ k: 'fn', v: 'sqrt' });
      i++;
      continue;
    }
    if (c === '∛') {
      out.push({ k: 'fn', v: 'cbrt' });
      i++;
      continue;
    }
    if (LETTER.test(c)) {
      // d/dx: a derivative, written as one unit.
      const d = /^d\/d([A-Za-zα-ω](?:_\{?[A-Za-z0-9]+\}?)?)/.exec(s.slice(i));
      if (d) {
        out.push({ k: 'deriv', v: d[1].replace(/[{}]/g, '') });
        i += d[0].length;
        continue;
      }
      let j = i;
      while (j < s.length && LETTER.test(s[j])) j++;
      const word = s.slice(i, j);
      let p = 0;
      while (p < word.length) {
        const lower = word.slice(p).toLowerCase();
        const w = WORDS.find((n) => lower.startsWith(n));
        if (w) {
          p += w.length;
          if (w === 'sum' || w === 'prod' || w === 'int' || w === 'lim') out.push({ k: 'bigop', v: w });
          else if (INFINITY_WORDS.includes(w)) out.push({ k: 'id', v: '∞' });
          else if (GREEK[w]) out.push({ k: 'id', v: GREEK[w] });
          else out.push({ k: 'fn', v: ALIASES[w] ?? w });
          continue;
        }
        out.push({ k: 'id', v: word[p] });
        p++;
      }
      i = j;
      // A subscript belongs to the single letter just before it: x_1, a_{12}.
      const last = out[out.length - 1];
      if (last.k === 'id' && s[i] === '_') {
        const sub = /^_(?:\{([A-Za-z0-9]+)\}|([A-Za-z0-9]+))/.exec(s.slice(i));
        if (sub) {
          last.v += `_${sub[1] ?? sub[2]}`;
          i += sub[0].length;
        }
      }
      // f'(x), f''(x)
      if (last.k === 'id') {
        let primes = 0;
        while (s[i] === "'") {
          primes++;
          i++;
        }
        if (primes) last.prime = primes;
      }
      continue;
    }
    if (s.startsWith('...', i)) {
      out.push({ k: 'op', v: '...' });
      i += 3;
      continue;
    }
    if (s.startsWith('<=', i) || s.startsWith('>=', i)) {
      out.push({ k: 'op', v: s.slice(i, i + 2) });
      i += 2;
      continue;
    }
    if ('+-*/^()[]{},:!|.=<>~_→'.includes(c)) {
      out.push({ k: 'op', v: c });
      i++;
      continue;
    }
    throw new GraphSyntaxError(`I can't read "${c}".`);
  }
  return out;
}

const REL_OPS = new Set(['=', '<', '<=', '>', '>=', '~']);

class Parser {
  i = 0;
  /** Inside an integral body, "d x" ends the body. */
  stopAtD = 0;
  /** Inside |…|, a bar closes rather than opens. */
  absDepth = 0;

  constructor(
    private toks: Tok[],
    private fnNames: Set<string>,
  ) {}

  peek(o = 0): Tok | undefined {
    return this.toks[this.i + o];
  }
  isOp(v: string, o = 0) {
    const t = this.peek(o);
    return !!t && t.k === 'op' && t.v === v;
  }
  expectOp(v: string, what: string) {
    if (!this.isOp(v)) throw new GraphSyntaxError(what);
    this.i++;
  }

  statement(): Statement {
    const parts = [this.expr()];
    const rels: Rel[] = [];
    for (;;) {
      const t = this.peek();
      if (!t || t.k !== 'op' || !REL_OPS.has(t.v)) break;
      this.i++;
      rels.push(t.v as Rel);
      if (!this.peek()) throw new GraphSyntaxError(`Something is missing after "${t.v}".`);
      parts.push(this.expr());
    }
    if (this.i < this.toks.length) {
      const t = this.toks[this.i];
      if (t.k === 'op' && t.v === ')') throw new GraphSyntaxError('There\'s a ")" without a "(" to match.');
      if (t.k === 'op' && t.v === ',') throw new GraphSyntaxError('A comma needs brackets around it, like (1, 2) or [1, 2].');
      throw new GraphSyntaxError(`Didn't expect "${t.k === 'num' ? t.v : t.v}" there.`);
    }
    if (rels.length > 2) throw new GraphSyntaxError('That has too many = or < signs for one line.');
    if (rels.length === 2 && rels.some((r) => r === '=' || r === '~')) throw new GraphSyntaxError('Only inequalities can be chained, like 1 < y < 3.');
    return { parts, rels };
  }

  expr(): Node {
    let a = this.term();
    while (this.isOp('+') || this.isOp('-')) {
      const op = (this.toks[this.i++] as { v: '+' | '-' }).v;
      if (!this.peek()) throw new GraphSyntaxError(`Something is missing after "${op}".`);
      a = { t: 'bin', op, a, b: this.term() };
    }
    return a;
  }

  /** Could the next token start a factor in an implicit product like 2x or 3(x + 1)? */
  startsOperand(): boolean {
    const t = this.peek();
    if (!t) return false;
    if (this.stopAtD && t.k === 'id' && t.v === 'd' && this.peek(1)?.k === 'id') return false;
    if (t.k === 'num' || t.k === 'id' || t.k === 'fn' || t.k === 'bigop' || t.k === 'deriv') return true;
    if (t.k === 'op') return t.v === '(' || t.v === '[' || t.v === '{' || (t.v === '|' && this.absDepth === 0);
    return false;
  }

  term(): Node {
    let a = this.unary();
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = (this.toks[this.i++] as { v: '*' | '/' }).v;
        if (!this.peek()) throw new GraphSyntaxError(`Something is missing after "${op === '*' ? '×' : '÷'}".`);
        a = { t: 'bin', op, a, b: this.unary() };
        continue;
      }
      if (this.startsOperand()) {
        a = { t: 'bin', op: '*', a, b: this.power() };
        continue;
      }
      return a;
    }
  }

  unary(): Node {
    if (this.isOp('-')) {
      this.i++;
      return { t: 'neg', a: this.unary() };
    }
    if (this.isOp('+')) {
      this.i++;
      return this.unary();
    }
    return this.power();
  }

  power(): Node {
    const base = this.postfix();
    if (this.isOp('^')) {
      this.i++;
      if (!this.peek()) throw new GraphSyntaxError('An exponent is missing after "^".');
      // x^{n-1}: braces after ^ group, the way they do in typeset math.
      if (this.isOp('{')) return { t: 'bin', op: '^', a: base, b: this.atom() };
      return { t: 'bin', op: '^', a: base, b: this.unary() };
    }
    return base;
  }

  postfix(): Node {
    let n = this.primary();
    for (;;) {
      if (this.isOp('!')) {
        this.i++;
        n = { t: 'fact', a: n };
        continue;
      }
      // L[2]: indexing, when the bracket hugs a list name or a closing bracket.
      if (this.isOp('[') && (n.t === 'var' || n.t === 'list')) {
        this.i++;
        const idx = this.expr();
        this.expectOp(']', 'A "[" is never closed.');
        n = { t: 'index', a: n, i: idx };
        continue;
      }
      if (this.isOp('.') && this.peek(1)?.k === 'id' && ['x', 'y'].includes((this.peek(1) as { v: string }).v)) {
        this.i++;
        const m = (this.toks[this.i++] as { v: 'x' | 'y' }).v;
        n = { t: 'member', a: n, m };
        continue;
      }
      return n;
    }
  }

  /** Arguments in brackets: (a) or (a, b, …). */
  args(name: string): Node[] {
    this.expectOp('(', `${name} needs brackets.`);
    if (this.isOp(')')) throw new GraphSyntaxError(`${name}( ) needs something inside.`);
    const out = [this.expr()];
    while (this.isOp(',')) {
      this.i++;
      out.push(this.expr());
    }
    this.closeParen();
    return out;
  }

  /** A missing ")" at the very end is forgiven, like most calculators do. */
  closeParen() {
    if (this.isOp(')')) {
      this.i++;
      return;
    }
    if (this.i >= this.toks.length) return;
    throw new GraphSyntaxError('A "(" is never closed.');
  }

  /** A small operand: a number, a letter, or a bracketed group (for log bases and bigop limits). */
  atom(): Node {
    if (this.isOp('(') || this.isOp('{')) {
      const close = this.isOp('(') ? ')' : '}';
      this.i++;
      const e = this.expr();
      this.expectOp(close, `A "${close === ')' ? '(' : '{'}" is never closed.`);
      return e;
    }
    const t = this.peek();
    if (t && t.k === 'op' && t.v === '-') {
      this.i++;
      return { t: 'neg', a: this.atom() };
    }
    if (t && (t.k === 'num' || t.k === 'id')) {
      this.i++;
      return t.k === 'num' ? { t: 'num', v: t.v } : { t: 'var', name: t.v };
    }
    throw new GraphSyntaxError('Something is missing there.');
  }

  /** lim_(x→2) body, lim_(x→0^+) body, lim_(x→∞) body. */
  limit(): Node {
    this.expectOp('_', 'A limit needs to say where the letter goes, like lim_(x→2) (type -> for the arrow).');
    const close = this.isOp('(') ? ')' : this.isOp('{') ? '}' : null;
    if (!close) throw new GraphSyntaxError('Put where the letter goes in brackets, like lim_(x→2).');
    this.i++;
    const id = this.peek();
    if (!id || id.k !== 'id') throw new GraphSyntaxError('A limit needs a letter that moves, like x→2.');
    this.i++;
    this.expectOp('→', 'Put an arrow between the letter and where it goes, like x→2 (type -> for the arrow).');
    // Find the closing bracket, to spot a one-sided ^+ or ^- just before it.
    let depth = 0;
    let j = this.i;
    for (; j < this.toks.length; j++) {
      const t = this.toks[j];
      if (t.k !== 'op') continue;
      if ('([{'.includes(t.v)) depth++;
      else if (')]}'.includes(t.v)) {
        if (!depth) break;
        depth--;
      }
    }
    if (j >= this.toks.length) throw new GraphSyntaxError('A bracket is never closed.');
    let end = j;
    let side: -1 | 0 | 1 = 0;
    const sign = (k: number) => {
      const t = this.toks[k];
      return t?.k === 'op' && (t.v === '+' || t.v === '-') ? t.v : null;
    };
    const opAt = (k: number, v: string) => this.toks[k]?.k === 'op' && (this.toks[k] as { v: string }).v === v;
    if (j - this.i >= 2 && sign(j - 1) && opAt(j - 2, '^')) {
      side = sign(j - 1) === '+' ? 1 : -1;
      end = j - 2;
    } else if (j - this.i >= 4 && sign(j - 2) && opAt(j - 4, '^') && ((opAt(j - 3, '(') && opAt(j - 1, ')')) || (opAt(j - 3, '{') && opAt(j - 1, '}')))) {
      // 0^(+), the way the math field writes it.
      side = sign(j - 2) === '+' ? 1 : -1;
      end = j - 4;
    }
    if (end <= this.i) throw new GraphSyntaxError('Say where the letter goes, like x→2.');
    const sub = new Parser(this.toks.slice(this.i, end), this.fnNames);
    const to = sub.expr();
    if (sub.i < end - this.i) throw new GraphSyntaxError("Didn't expect that in where the limit goes.");
    this.i = j + 1;
    if (!this.peek()) throw new GraphSyntaxError('A limit needs something after it, like lim_(x→0) sin(x)/x.');
    return { t: 'lim', v: id.v, to, side, body: this.term() };
  }

  /** The limits of a sum, product or integral: _(n=1)^(10) or _(0)^(1). */
  limits(withVar: boolean, name: string): { v: string; from: Node; to: Node } {
    this.expectOp('_', `${name} needs limits, like ${withVar ? 'sum_(n=1)^(10)' : 'int_(0)^(1)'}.`);
    let v = '';
    let from: Node;
    const open = this.isOp('(') ? ')' : this.isOp('{') ? '}' : null;
    if (withVar) {
      if (!open) throw new GraphSyntaxError(`${name} needs a counter, like sum_(n=1)^(10).`);
      this.i++;
      const id = this.peek();
      if (!id || id.k !== 'id') throw new GraphSyntaxError(`${name} needs a counter letter, like n = 1.`);
      this.i++;
      v = id.v;
      this.expectOp('=', `Give the counter a start, like ${v} = 1.`);
      from = this.expr();
      this.expectOp(open, 'A bracket is never closed.');
    } else from = this.atom();
    this.expectOp('^', `${name} needs an upper limit after "^".`);
    const to = this.atom();
    return { v, from, to };
  }

  primary(): Node {
    const t = this.peek();
    if (!t) throw new GraphSyntaxError('Something is missing at the end.');
    this.i++;
    switch (t.k) {
      case 'num':
        return { t: 'num', v: t.v };
      case 'deriv':
        return { t: 'deriv', v: t.v, a: this.term() };
      case 'bigop': {
        if (t.v === 'lim') return this.limit();
        if (t.v === 'int') {
          const { from, to } = this.limits(false, 'An integral');
          this.stopAtD++;
          const body = this.expr();
          this.stopAtD--;
          const d = this.peek();
          const v = this.peek(1);
          if (!d || d.k !== 'id' || d.v !== 'd' || !v || v.k !== 'id') throw new GraphSyntaxError('End the integral with what it\'s over, like dx.');
          this.i += 2;
          return { t: 'int', v: v.v, from, to, body };
        }
        const name = t.v === 'sum' ? 'A sum' : 'A product';
        const { v, from, to } = this.limits(true, name);
        return { t: 'bigop', op: t.v, v, from, to, body: this.term() };
      }
      case 'fn':
        return this.fnCall(t.v);
      case 'id': {
        // f^(-1)(x), f^-1(x): the inverse of a function you've defined.
        if (this.fnNames.has(t.v) && !t.prime && this.isOp('^')) {
          const at = this.i;
          this.i++;
          const exp = this.atom();
          if (exp.t === 'neg' && exp.a.t === 'num' && exp.a.v === 1 && this.isOp('(')) return { t: 'call', name: t.v, args: this.args(t.v), inv: true };
          this.i = at;
        }
        if (this.fnNames.has(t.v) && (this.isOp('(') || t.prime)) {
          const args = this.args(t.v);
          return { t: 'call', name: t.v, args, prime: t.prime };
        }
        if (t.prime) throw new GraphSyntaxError(`${t.v}′ only works on a function you've defined, like f(x) = x².`);
        return { t: 'var', name: t.v };
      }
      case 'op':
        break;
    }
    switch (t.v) {
      case '(': {
        if (this.isOp(')')) throw new GraphSyntaxError('Something is missing: fill in the empty box or brackets.');
        const first = this.expr();
        if (this.isOp(',')) {
          const items = [first];
          while (this.isOp(',')) {
            this.i++;
            items.push(this.expr());
          }
          this.closeParen();
          if (items.length > 2) throw new GraphSyntaxError('Points have two coordinates, like (1, 2).');
          return { t: 'tuple', items };
        }
        this.closeParen();
        return first;
      }
      case '[': {
        if (this.isOp(']')) {
          this.i++;
          return { t: 'list', items: [] };
        }
        const items = [this.expr()];
        while (this.isOp(',')) {
          this.i++;
          items.push(this.expr());
        }
        if (this.isOp('...')) {
          this.i++;
          if (items.length > 2) throw new GraphSyntaxError('A range looks like [1...10] or [1, 3...11].');
          const end = this.expr();
          this.expectOp(']', 'A "[" is never closed.');
          return { t: 'range', start: items[0], next: items[1], end };
        }
        this.expectOp(']', 'A "[" is never closed.');
        return { t: 'list', items };
      }
      case '{':
        return this.piece();
      case '|': {
        this.absDepth++;
        const inner = this.expr();
        this.absDepth--;
        this.expectOp('|', 'An absolute value bar | is never closed.');
        return { t: 'call', name: 'abs', args: [inner] };
      }
    }
    throw new GraphSyntaxError(`Didn't expect "${t.v}" there.`);
  }

  /** A comparison chain like x < 0 or −2 < x ≤ 3, or just an expression. */
  condOrExpr(): Node {
    const first = this.expr();
    const ops: Cmp[] = [];
    const args = [first];
    for (;;) {
      const t = this.peek();
      if (!t || t.k !== 'op' || !['<', '<=', '>', '>=', '='].includes(t.v)) break;
      this.i++;
      ops.push(t.v as Cmp);
      args.push(this.expr());
    }
    return ops.length ? { t: 'cmp', ops, args } : first;
  }

  /** {x < 0: −x, x} (piecewise) or {x > 0} (a restriction: 1 where true, undefined where not). */
  piece(): Node {
    const cases: { cond: Node; val: Node }[] = [];
    let other: Node | undefined;
    let colons = 0;
    for (;;) {
      const c = this.condOrExpr();
      if (this.isOp(':')) {
        this.i++;
        if (c.t !== 'cmp') throw new GraphSyntaxError('Before ":" goes a condition, like x < 0.');
        cases.push({ cond: c, val: this.expr() });
        colons++;
      } else if (c.t === 'cmp') cases.push({ cond: c, val: { t: 'num', v: 1 } });
      else {
        if (other) throw new GraphSyntaxError('A piecewise list can only have one "otherwise" value, at the end.');
        other = c;
      }
      if (this.isOp(',')) {
        this.i++;
        continue;
      }
      break;
    }
    this.expectOp('}', 'A "{" is never closed.');
    if (!cases.length) throw new GraphSyntaxError('Inside { } goes a condition, like {x > 0}.');
    return { t: 'piece', cases, other, restrict: colons === 0 && !other };
  }

  fnCall(name: string): Node {
    // log_2(x), log_{10} x
    let base: Node | undefined;
    if (name === 'log' && this.isOp('_')) {
      this.i++;
      base = this.atom();
    }
    // sin²(x) means (sin x)²; sin⁻¹ means arcsin.
    let exp: Node | undefined;
    if (this.isOp('^')) {
      this.i++;
      exp = this.atom();
      if (exp.t === 'neg' && exp.a.t === 'num' && exp.a.v === 1 && /^(sin|cos|tan|sec|csc|cot|sinh|cosh|tanh)$/.test(name)) {
        name = `arc${name}`;
        exp = undefined;
      }
    }
    let args: Node[];
    if (this.isOp('(')) args = this.args(name);
    else {
      if (!this.peek()) throw new GraphSyntaxError(`${name} needs something to work on, like ${name}(x).`);
      // sin x, sin 2x, √x: the argument runs through plain numbers and letters.
      let arg = this.power();
      while (this.peek() && (this.peek()!.k === 'num' || this.peek()!.k === 'id') && !(this.stopAtD && (this.peek() as { v: unknown }).v === 'd')) arg = { t: 'bin', op: '*', a: arg, b: this.power() };
      args = [arg];
    }
    if (base) args = [args[0], base];
    let call: Node = { t: 'call', name, args };
    if (exp) call = { t: 'bin', op: '^', a: call, b: exp };
    return call;
  }
}

/** Names that are defined as functions somewhere in the list: "f(x) = …" heads. */
export function findFunctionNames(lines: string[]): Set<string> {
  const out = new Set<string>();
  const head = /^\s*([A-Za-zα-ω](?:_\{?[A-Za-z0-9]+\}?)?)\s*\(\s*[A-Za-zα-ω](?:_\{?[A-Za-z0-9]+\}?)?\s*(?:,\s*[A-Za-zα-ω](?:_\{?[A-Za-z0-9]+\}?)?\s*)*\)\s*=/;
  for (const l of lines) {
    const m = head.exec(normalizeGraphText(l));
    if (m && !['x', 'y'].includes(m[1])) out.add(m[1].replace(/[{}]/g, ''));
  }
  return out;
}

export function parseStatement(src: string, fnNames: Set<string> = new Set()): Statement {
  const toks = lex(src);
  if (!toks.length) throw new GraphSyntaxError('Empty.');
  return new Parser(toks, fnNames).statement();
}

/** Parses just an expression (no = or <), for table cells and slider limits. */
export function parseExpr(src: string, fnNames: Set<string> = new Set()): Node {
  const st = parseStatement(src, fnNames);
  if (st.rels.length) throw new GraphSyntaxError('Just a value here, no = or <.');
  return st.parts[0];
}

/** Every variable name a tree reads, with bound counters (sum, integral, d/dx) left out. */
export function freeVars(n: Node, out = new Set<string>(), bound: Set<string> = new Set()): Set<string> {
  const go = (m: Node, b = bound) => freeVars(m, out, b);
  switch (n.t) {
    case 'num':
      break;
    case 'var':
      if (!bound.has(n.name)) out.add(n.name);
      break;
    case 'call':
      n.args.forEach((a) => go(a));
      break;
    case 'neg':
    case 'fact':
      go(n.a);
      break;
    case 'bin':
      go(n.a);
      go(n.b);
      break;
    case 'list':
    case 'tuple':
      n.items.forEach((a) => go(a));
      break;
    case 'range':
      go(n.start);
      if (n.next) go(n.next);
      go(n.end);
      break;
    case 'piece':
      n.cases.forEach((c) => {
        go(c.cond);
        go(c.val);
      });
      if (n.other) go(n.other);
      break;
    case 'cmp':
      n.args.forEach((a) => go(a));
      break;
    case 'deriv':
      go(n.a);
      break;
    case 'bigop':
    case 'int': {
      go(n.from);
      go(n.to);
      go(n.body, new Set([...bound, n.v]));
      break;
    }
    case 'lim':
      go(n.to);
      go(n.body, new Set([...bound, n.v]));
      break;
    case 'index':
      go(n.a);
      go(n.i);
      break;
    case 'member':
      go(n.a);
      break;
  }
  return out;
}

/** Calls to user functions anywhere in a tree. */
export function calledFunctions(n: Node, out = new Set<string>()): Set<string> {
  walk(n, (m) => {
    if (m.t === 'call' && !BUILTINS.has(m.name) && m.name !== 'abs') out.add(m.name);
  });
  return out;
}

export function walk(n: Node, fn: (m: Node) => void) {
  fn(n);
  switch (n.t) {
    case 'call':
      n.args.forEach((a) => walk(a, fn));
      break;
    case 'neg':
    case 'fact':
    case 'deriv':
    case 'member':
      walk(n.a, fn);
      break;
    case 'bin':
      walk(n.a, fn);
      walk(n.b, fn);
      break;
    case 'list':
    case 'tuple':
      n.items.forEach((a) => walk(a, fn));
      break;
    case 'range':
      walk(n.start, fn);
      if (n.next) walk(n.next, fn);
      walk(n.end, fn);
      break;
    case 'piece':
      n.cases.forEach((c) => {
        walk(c.cond, fn);
        walk(c.val, fn);
      });
      if (n.other) walk(n.other, fn);
      break;
    case 'cmp':
      n.args.forEach((a) => walk(a, fn));
      break;
    case 'bigop':
    case 'int':
      walk(n.from, fn);
      walk(n.to, fn);
      walk(n.body, fn);
      break;
    case 'lim':
      walk(n.to, fn);
      walk(n.body, fn);
      break;
    case 'index':
      walk(n.a, fn);
      walk(n.i, fn);
      break;
  }
}

const PREC: Partial<Record<Node['t'], number>> = { num: 5, var: 5, call: 5, list: 5, tuple: 5, range: 5, piece: 5, index: 5, member: 5, fact: 5 };
const BIN_PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 } as const;
const precOf = (n: Node) => (n.t === 'bin' ? BIN_PREC[n.op] : n.t === 'neg' ? 3 : (PREC[n.t] ?? 0));

/** A tree back as text the parser reads the same way, with brackets only where they're needed. */
export function nodeText(n: Node): string {
  const wrap = (m: Node, min: number) => (precOf(m) >= min ? nodeText(m) : `(${nodeText(m)})`);
  switch (n.t) {
    case 'num':
      return String(+n.v.toPrecision(12));
    case 'var':
      return n.name;
    case 'call': {
      const args = n.args.map(nodeText);
      if (n.name === 'log' && args.length === 2) return `log_(${args[1]})(${args[0]})`;
      return `${n.name}${n.inv ? '^(-1)' : ''}${"'".repeat(n.prime ?? 0)}(${args.join(', ')})`;
    }
    case 'neg':
      return `-${wrap(n.a, 4)}`;
    case 'fact':
      return `${wrap(n.a, 5)}!`;
    case 'bin': {
      if (n.op === '^') return `${wrap(n.a, 5)}^${precOf(n.b) >= 5 && nodeText(n.b).length === 1 ? nodeText(n.b) : `(${nodeText(n.b)})`}`;
      // A fraction's top and bottom are bracketed unless they're one thing.
      if (n.op === '/') return `${wrap(n.a, 5)}/${wrap(n.b, 5)}`;
      if (n.op === '*') {
        const a = wrap(n.a, 2);
        const b = wrap(n.b, 3);
        // 2x, 3sin(x), 2(x + 1): a number in front reads best without a dot.
        return n.a.t === 'num' && (n.b.t === 'var' || n.b.t === 'call' || b.startsWith('(')) ? `${a}${b}` : `${a}*${b}`;
      }
      return `${wrap(n.a, 1)} ${n.op} ${wrap(n.b, n.op === '-' ? 2 : 1)}`;
    }
    case 'list':
      return `[${n.items.map(nodeText).join(', ')}]`;
    case 'tuple':
      return `(${n.items.map(nodeText).join(', ')})`;
    case 'range':
      return `[${nodeText(n.start)}${n.next ? `, ${nodeText(n.next)}` : ''}...${nodeText(n.end)}]`;
    case 'piece': {
      const cases = n.cases.map((c) => (n.restrict ? nodeText(c.cond) : `${nodeText(c.cond)}: ${nodeText(c.val)}`));
      return `{${[...cases, ...(n.other ? [nodeText(n.other)] : [])].join(', ')}}`;
    }
    case 'cmp':
      return n.args.map((a, i) => (i ? ` ${n.ops[i - 1]} ` : '') + nodeText(a)).join('');
    case 'deriv':
      return `d/d${n.v}(${nodeText(n.a)})`;
    case 'bigop':
      return `${n.op}_(${n.v}=${nodeText(n.from)})^(${nodeText(n.to)}) ${wrap(n.body, 2)}`;
    case 'int':
      return `int_(${nodeText(n.from)})^(${nodeText(n.to)}) ${wrap(n.body, 2)} d${n.v}`;
    case 'lim':
      return `lim_(${n.v}→${nodeText(n.to)}${n.side ? `^${n.side > 0 ? '+' : '-'}` : ''}) ${wrap(n.body, 2)}`;
    case 'index':
      return `${wrap(n.a, 5)}[${nodeText(n.i)}]`;
    case 'member':
      return `${wrap(n.a, 5)}.${n.m}`;
  }
}

/** The same tree with every restriction {…} taken out, for describing the curve underneath. */
export function stripRestrictions(n: Node): Node {
  const s = stripRestrictions;
  switch (n.t) {
    case 'bin': {
      if (n.op === '*' && n.b.t === 'piece' && n.b.restrict) return s(n.a);
      if (n.op === '*' && n.a.t === 'piece' && n.a.restrict) return s(n.b);
      return { ...n, a: s(n.a), b: s(n.b) };
    }
    case 'neg':
    case 'fact':
      return { ...n, a: s(n.a) };
    case 'call':
      return { ...n, args: n.args.map(s) };
    default:
      return n;
  }
}
