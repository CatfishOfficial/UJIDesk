import { Rational } from './rational';

/**
 * A tiny math markup used by the engine so that steps stay UI-agnostic.
 *
 *   {num/den}   stacked fraction (nestable)
 *   x_1, v_{bot} subscript (one character, or a {group} of plain letters)
 *   x^2, r^{n-1} superscript (one character, a run of digits, or a {group})
 *   √{50}       square root with a bar over the group
 *   ±           plus-or-minus
 *   "cm²"       upright text (units, words)
 *   single letters render italic; longer words render upright
 *   -           rendered as a true minus sign
 *
 * `toPlain` turns the same markup into copy-friendly text.
 */
export type Markup = string;

export function fmtR(r: Rational): Markup {
  if (r.isInteger()) return r.n.toString();
  const n = r.n < 0n ? -r.n : r.n;
  return `${r.isNegative() ? '-' : ''}{${n}/${r.d}}`;
}

/** Wraps negative values in parentheses, for substitution steps. */
export function fmtRParen(r: Rational): Markup {
  return r.isNegative() ? `(${fmtR(r)})` : fmtR(r);
}

export interface Term {
  coef: Rational;
  v?: string;
}

/** Formats a sum of terms with proper signs, hiding 1-coefficients and zero terms. */
export function fmtTerms(terms: Term[], { keepZero = false } = {}): Markup {
  const shown = terms.filter((t) => keepZero || !t.coef.isZero());
  if (shown.length === 0) return '0';
  return shown
    .map((t, i) => {
      const neg = t.coef.isNegative();
      const mag = t.coef.abs();
      let body: string;
      if (t.v) body = mag.isOne() ? t.v : `${fmtR(mag)}${t.v}`;
      else body = fmtR(mag);
      if (i === 0) return neg ? `-${body}` : body;
      return `${neg ? ' - ' : ' + '}${body}`;
    })
    .join('');
}

/** y = mx + b, collapsing zero and unit cases. */
export function fmtSlopeIntercept(m: Rational, b: Rational): Markup {
  return `y = ${fmtTerms([{ coef: m, v: 'x' }, { coef: b }])}`;
}

const SUB_DIGITS: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  n: 'ₙ', i: 'ᵢ', k: 'ₖ', x: 'ₓ',
};

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺' };
const SUP_TEXT: Record<string, string> = { ...SUP, n: 'ⁿ', '(': '⁽', ')': '⁾', ' ': '' , i: 'ⁱ' };

/** Reads a `{…}` group starting at s[i] === '{'; returns its inside and the index after it. */
function readBraces(s: string, i: number): { inner: string; end: number } {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}') {
      depth--;
      if (depth === 0) return { inner: s.slice(i + 1, j), end: j + 1 };
    }
  }
  return { inner: s.slice(i + 1), end: s.length };
}

/** Superscript text: real superscript characters when they all exist, else ^(…). */
function supPlain(raw: string): string {
  const plain = toPlain(raw);
  const chars = [...plain.replace(/−/g, '-')];
  return chars.every((c) => SUP_TEXT[c] != null) ? chars.map((c) => SUP_TEXT[c]).join('') : `^(${plain})`;
}
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '-': '₋', '+': '₊' };
const NUCLIDE = /\[([^|\]]*)\|([^|\]]*)\|([^\]]*)\]/g;

/** Where the first bracket of s closes. */
function closing(s: string): number {
  let deep = 0;
  for (let i = 0; i < s.length; i++) if (s[i] === '(') deep++;
  else if (s[i] === ')' && !--deep) return i;
  return -1;
}

/** Already one bracketed piece, maybe with a power: (x − 1)². */
const bracketed = (s: string) => /^\([^()]*\)[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*$/.test(s);

export function toPlain(m: Markup): string {
  // Nuclides [A|Z|Sym] become ²¹⁰₈₄Po; positrons get an explicit +.
  m = m.replace(NUCLIDE, (_, a: string, z: string, sym: string) => {
    const zz = sym === 'e' && /^\d/.test(z) && z !== '0' ? `+${z}` : z;
    return [...a].map((c) => SUP[c] ?? c).join('') + [...zz].map((c) => SUB[c] ?? c).join('') + sym;
  });
  let out = '';
  let i = 0;
  const readGroup = (): string => {
    // assumes m[i] === '{'
    let depth = 0;
    let num = '';
    let den = '';
    let inDen = false;
    i++;
    for (; i < m.length; i++) {
      const c = m[i];
      // Quoted text ("m/s") is text: its slash isn't the fraction's.
      if (c === '"') {
        const close = m.indexOf('"', i + 1);
        if (close > i) {
          const piece = m.slice(i, close + 1);
          if (inDen) den += piece;
          else num += piece;
          i = close;
          continue;
        }
      }
      if (c === '{') depth++;
      if (c === '}') {
        if (depth === 0) break;
        depth--;
      }
      if (c === '/' && depth === 0 && !inDen) {
        inDen = true;
        continue;
      }
      if (inDen) den += c;
      else num += c;
    }
    i++;
    const pn = toPlain(num);
    const pd = toPlain(den);
    const wrap = (s: string) => (/[\s+\-]/.test(s.replace(/^-/, '')) && !bracketed(s) ? `(${s})` : s);
    // A fraction under a fraction: tan(x)/(1/cos(x)).
    // 1 over 2√5 is 1/(2√5): without the brackets it reads as half of √5.
    const many = /^-?\d+(?:\.\d+)?\s*[√∛πθa-zα-ω(]/i.test(pd) || /^(?:π|e|√(?:\d+|\([^()]*\)))[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]*(?:√|π|e|\(|\d)/.test(pd);
    const under = many && !/^[^/]*°$/.test(pd) ? `(${pd})` : wrap(pd);
    return `${wrap(pn)}/${under === pd && pd.includes('/') && !bracketed(pd) && !/^[^/]*\([^()]*\)$/.test(pd) ? `(${pd})` : under}`;
  };
  while (i < m.length) {
    const c = m[i];
    if (c === '"') {
      const close = m.indexOf('"', i + 1);
      if (close > i) {
        out += m.slice(i + 1, close);
        i = close + 1;
        continue;
      }
    }
    if (c === '^' && i + 1 < m.length) {
      if (m[i + 1] === '{') {
        const g = readBraces(m, i + 1);
        out += supPlain(g.inner);
        i = g.end;
      } else {
        let j = i + 1;
        if (/\d/.test(m[j])) while (j < m.length && /\d/.test(m[j])) j++;
        else j++;
        out += supPlain(m.slice(i + 1, j));
        i = j;
      }
      continue;
    }
    if (c === '√' && m[i + 1] === '{') {
      const g = readBraces(m, i + 1);
      const inner = toPlain(g.inner);
      // √(2x) keeps its brackets: √2x could be √2 times x.
      out += /^(?:\d+(?:\.\d+)?|[a-zπθ])$/i.test(inner) ? `√${inner}` : `√(${inner})`;
      i = g.end;
      continue;
    }
    if (c === '{') {
      const g = readGroup();
      // ½ of something, or a function of a fraction, has to say so on one line: (1/2)(3 + 4), ln (2/5).
      const clash = /^[\wπθλ√∫([^]/.test(m.slice(i)) || /(?:sin|cos|tan|log|ln)(?:[⁻¹₀-₉]|_\w)*\s*$/.test(out);
      out += clash && !(g[0] === '(' && closing(g) === g.length - 1) ? `(${g})` : g;
      continue;
    }
    if (c === '_' && m[i + 1] === '{' && m.indexOf('}', i) > 0) {
      // A word as a subscript, like v_{bot}: plain text keeps the underscore. Digits have their own: log₁₀.
      const end = m.indexOf('}', i);
      const word = m.slice(i + 2, end);
      out += /^\d+$/.test(word) ? [...word].map((d) => SUB[d]).join('') : `_${word}`;
      i = end + 1;
      continue;
    }
    if (c === '_' && i + 1 < m.length) {
      out += SUB_DIGITS[m[i + 1]] ?? m[i + 1];
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

const UPRIGHT = new Set([
  'sin', 'cos', 'tan', 'log', 'ln', 'is', 'or', 'and', 'of', 'to', 'in', 'the', 'opp', 'adj', 'hyp', 'run', 'max', 'min', 'lim',
  'sum', 'no', 'all', 'any', 'one', 'two', 'cm', 'mm', 'km', 'ft', 'yd', 'mi', 'deg', 'not', 'odd', 'so', 'by', 'mod',
]);

export type MathNode =
  /** `raw`: digits in quotes, like binary 11001, which never get a comma. */
  | { k: 'text'; s: string; raw?: boolean }
  | { k: 'var'; s: string }
  | { k: 'op'; s: string }
  | { k: 'sub'; base: MathNode; sub: string }
  | { k: 'sup'; base: MathNode; sup: MathNode[] }
  | { k: 'sqrt'; inner: MathNode[] }
  | { k: 'frac'; num: MathNode[]; den: MathNode[] }
  | { k: 'nuc'; a: string; z: string; sym: string };

/** Parses markup into nodes for rendering. Never throws; unmatched braces become text. */
export function parseMarkup(m: Markup): MathNode[] {
  let i = 0;
  const parseSeq = (stopAtSlash: boolean): MathNode[] => {
    const nodes: MathNode[] = [];
    while (i < m.length) {
      const c = m[i];
      if (c === '}') return nodes;
      if (c === '/' && stopAtSlash) return nodes;
      if (c === '[') {
        const close = m.indexOf(']', i);
        const parts = close > i ? m.slice(i + 1, close).split('|') : [];
        if (parts.length === 3) {
          const [a, z, sym] = parts;
          nodes.push({ k: 'nuc', a, z: sym === 'e' && /^\d/.test(z) && z !== '0' ? `+${z}` : z, sym });
          i = close + 1;
          continue;
        }
      }
      if (c === '"') {
        const close = m.indexOf('"', i + 1);
        if (close > i) {
          const s = m.slice(i + 1, close);
          nodes.push(/^\d+$/.test(s) ? { k: 'text', s, raw: true } : { k: 'text', s });
          i = close + 1;
          continue;
        }
      }
      if (c === '√' && m[i + 1] === '{') {
        i += 2;
        const inner = parseSeq(false);
        if (m[i] === '}') i++;
        nodes.push({ k: 'sqrt', inner });
        continue;
      }
      if (c === '^' && i + 1 < m.length) {
        const base: MathNode = nodes.pop() ?? { k: 'text', s: '' };
        let sup: MathNode[];
        if (m[i + 1] === '{') {
          i += 2;
          sup = parseSeq(false);
          if (m[i] === '}') i++;
        } else {
          let j = i + 1;
          if (/\d/.test(m[j])) while (j < m.length && /\d/.test(m[j])) j++;
          else j++;
          sup = parseMarkup(m.slice(i + 1, j));
          i = j;
        }
        nodes.push({ k: 'sup', base, sup });
        continue;
      }
      if (c === '{') {
        const start = i;
        i++;
        const num = parseSeq(true);
        if (m[i] !== '/') {
          i = start + 1;
          nodes.push({ k: 'text', s: '{' });
          continue;
        }
        i++;
        const den = parseSeq(false);
        if (m[i] === '}') i++;
        nodes.push({ k: 'frac', num, den });
        continue;
      }
      if (c === '_' && m[i + 1] === '{' && m.indexOf('}', i) > 0 && nodes.length) {
        const end = m.indexOf('}', i);
        nodes.push({ k: 'sub', base: nodes.pop()!, sub: m.slice(i + 2, end) });
        i = end + 1;
        continue;
      }
      if (c === '_' && i + 1 < m.length && nodes.length) {
        const base = nodes.pop()!;
        nodes.push({ k: 'sub', base, sub: m[i + 1] });
        i += 2;
        continue;
      }
      if (/[A-Za-z]/.test(c)) {
        let j = i;
        while (j < m.length && /[A-Za-z]/.test(m[j])) j++;
        const word = m.slice(i, j);
        // Short unknown words are products of variables (ab, bh); real words stay upright.
        // "by" in ax + by is b times y; in "3 by 4" it has something on both sides and no sign.
        const product = word === 'by' && (/(?:^|[-+=(·×*/]\s*|\d)$/.test(m.slice(0, i)) || /^\s*(?:$|[-+=)·×*/^])/.test(m.slice(j)));
        const isVar = word.length === 1 || product || (word.length <= 3 && !UPRIGHT.has(word));
        nodes.push(isVar ? { k: 'var', s: word } : { k: 'text', s: word });
        i = j;
        continue;
      }
      if (c === '-' || c === '±') {
        // Unary minus or ± (start, after "(", "=", another operator, an opening bar, or "or") hugs its number.
        let j = i - 1;
        while (j >= 0 && m[j] === ' ') j--;
        const before = m.slice(0, j + 1);
        const unary = j < 0 || '(=+-·×÷±≈≠≤≥<>→[,:;{/^'.includes(m[j]) || (m[j] === '|' && (before.match(/\|/g)!.length % 2 === 1)) || /(\b(and|or|at|by|to|is|of|from|min|max)\s*|[{[(:,;=→]\s*)"?$/.test(before);
        const sign = c === '-' ? '−' : c;
        nodes.push(unary ? { k: 'text', s: sign } : { k: 'op', s: sign });
        i++;
        if (!unary || c === '±') while (m[i] === ' ') i++;
        continue;
      }
      if (c === '=' || c === '+' || c === '·' || c === '×' || c === '÷' || c === '≈' || c === '≠' || c === '≤' || c === '≥' || c === '<' || c === '>') {
        // Operators bring their own space, so the one typed after them goes.
        nodes.push({ k: 'op', s: c });
        i++;
        while (m[i] === ' ') i++;
        continue;
      }
      let j = i;
      while (j < m.length && !/[{}_^√"A-Za-z\-=+·×÷±≈≠≤≥<>/[]/.test(m[j])) j++;
      if (j === i) j = i + 1;
      nodes.push({ k: 'text', s: m.slice(i, j) });
      i = j;
    }
    return nodes;
  };
  const out: MathNode[] = [];
  while (i < m.length) {
    out.push(...parseSeq(false));
    if (i < m.length) {
      out.push({ k: 'text', s: m[i] });
      i++;
    }
  }
  return out;
}

/**
 * Splits a list written in markup ("opp ≈ 10.8,  hyp ≈ 16.15", "x = 2  or  x = 3",
 * a check's two sides joined by "and") into pieces that can wrap onto separate
 * lines, so a narrow window shows every value instead of hiding some behind a
 * sideways scroll. It only splits at the solvers' list separators (a comma and
 * two spaces, "  or  ", '  "and"  '), and never inside {…}, (…) or "…", so a
 * single value or equation always stays whole.
 */
export function splitMarkupList(m: Markup): Markup[] {
  const out: Markup[] = [];
  let depth = 0;
  let quoted = false;
  let start = 0;
  for (let i = 0; i < m.length; i++) {
    const c = m[i];
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth = Math.max(0, depth - 1);
    if (depth) continue;
    if (m.startsWith(',  ', i) || m.startsWith(';  ', i)) {
      out.push(m.slice(start, i + 1));
      start = i + 3;
      i += 2;
    } else if (m.startsWith('  or  ', i) || m.startsWith('  "and"  ', i)) {
      out.push(m.slice(start, i));
      // The joining word starts the next piece: "x = 2" / "or x = 3".
      start = i + 2;
      i += m.startsWith('  or  ', i) ? 5 : 8;
    }
  }
  out.push(m.slice(start));
  // "A = 25π cm² ≈ 78.54 cm²" may also break before its ≈, but "opp ≈ 10.8" never does.
  return out
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => {
      const at = topLevelIndex(p, ' ≈ ');
      return at > 0 && topLevelIndex(p.slice(0, at), ' = ') > 0 ? [p.slice(0, at), p.slice(at + 1)] : [p];
    });
}

/** Where sep first appears outside {…}, (…), […] and "…", or -1. */
function topLevelIndex(m: Markup, sep: string): number {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < m.length; i++) {
    const c = m[i];
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (!depth && m.startsWith(sep, i)) return i;
  }
  return -1;
}
