/**
 * Puts the brackets in that people leave out when they write functions by hand:
 *   2sin2x → 2sin(2x)      cos²x → (cos(x))^2       ln 3x → ln(3x)       log_2 x → (ln(x)/ln(2))
 *   sec x → (1/cos(x))     sin⁻¹x → asin(x)         2 sin x cos x → 2 sin(x) cos(x)     sinh x → ((e^(x)-e^(-(x)))/2)
 * Without brackets a function takes the number, π and letter right after it, the way a textbook means it:
 * sin 2πx is sin(2πx), but sin x/2 is half of sin x.
 */

const FN = /(?:arc(?:sin|cos|tan)|a(?:sin|cos|tan)|cosec|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log|exp)/iy;
const ROOT = /(?:sqrt|cbrt|√|∛)/iy;
/** Words to step over whole, so the letters in them aren't taken for something else. */
const WHOLE = /(?:abs|theta|pi)/iy;
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const DOWN = '₀₁₂₃₄₅₆₇₈₉';
const RECIP: Record<string, string> = { sec: 'cos', csc: 'sin', cosec: 'sin', cot: 'tan' };
const INVERSE: Record<string, string> = { sin: 'asin', cos: 'acos', tan: 'atan' };

const hit = (re: RegExp, s: string, i: number): string | null => {
  re.lastIndex = i;
  return re.exec(s)?.[0] ?? null;
};
const skip = (s: string, i: number) => {
  while (/\s/.test(s[i] ?? '')) i++;
  return i;
};
/** Where the bracket that opens at i closes, or −1. */
function closes(s: string, i: number): number {
  let deep = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '(') deep++;
    else if (s[j] === ')' && !--deep) return j;
  }
  return -1;
}

export function bracketFns(src: string): string {
  const s = src.replace(/[−–]/g, '-');
  let out = '';
  for (let i = 0; i < s.length; ) {
    const f = readFn(s, i) ?? readRoot(s, i);
    if (f) {
      out += f.text;
      i = f.end;
      continue;
    }
    const w = hit(WHOLE, s, i) ?? hit(FN, s, i) ?? hit(ROOT, s, i);
    out += w ? w.toLowerCase() : s[i];
    i += w?.length ?? 1;
  }
  return out;
}

interface Piece {
  text: string;
  end: number;
}

/** √3 typed as sqrt3. Roots only ever take one thing: √3x is √3 times x. */
function readRoot(s: string, i: number): Piece | null {
  const name = hit(ROOT, s, i);
  if (!name) return null;
  const j = skip(s, i + name.length);
  const root = name === '√' ? 'sqrt' : name === '∛' ? 'cbrt' : name.toLowerCase();
  if (s[j] === '(') {
    const z = closes(s, j);
    return z < 0 ? null : { text: `${root}(${bracketFns(s.slice(j + 1, z))})`, end: z + 1 };
  }
  const n = hit(/\d+(?:\.\d+)?/y, s, j);
  return n ? { text: `${root}(${n})`, end: j + n.length } : null;
}

function readFn(s: string, i: number): Piece | null {
  const typed = hit(FN, s, i);
  if (!typed) return null;
  let name = typed.toLowerCase().replace(/^arc/, 'a');
  let j = i + typed.length;
  let base = '';
  if (name === 'log') {
    const under = hit(/\s*_\s*(?:\d+(?:\.\d+)?|\{[^{}]*\}|\([^()]*\)|e)/iy, s, j) ?? hit(/[₀-₉]+/y, s, j) ?? hit(/\d+(?=\s*\(|\s+[a-z])/iy, s, j);
    if (under) {
      j += under.length;
      base = under.replace(/[\s_{}()]/g, '').replace(/[₀-₉]/g, (c) => String(DOWN.indexOf(c)));
    }
  }

  let power = '';
  const up = hit(/\s*\^\s*(?:-?\d+|\(\s*-?\d+\s*\)|\{\s*-?\d+\s*\})/y, s, j) ?? hit(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/y, s, j);
  if (up) {
    j += up.length;
    power = up.replace(/[\s^(){}]/g, '').replace('⁻', '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String(UP.indexOf(c)));
  }

  const arg = readArg(s, skip(s, j));
  if (!arg) return null;
  if (power === '-1' && INVERSE[name]) [name, power] = [INVERSE[name], ''];
  const inside = `(${arg.text})`;
  const call = /h$/.test(name) ? hyper(name, arg.text) : RECIP[name] ? `(1/${RECIP[name]}${inside})` : base === 'e' ? `ln${inside}` : base && base !== '10' ? `(ln${inside}/ln(${base}))` : `${name}${inside}`;
  return { text: power ? `(${call})^${power.startsWith('-') ? `(${power})` : power}` : call, end: arg.end };
}

/** sinh, cosh and tanh, written with the e they're made of. */
const hyper = (name: string, u: string) => (name === 'tanh' ? `((e^(${u})-e^(-(${u})))/(e^(${u})+e^(-(${u}))))` : `((e^(${u})${name === 'sinh' ? '-' : '+'}e^(-(${u})))/2)`);

/** What a function is taken of, from i on. */
function readArg(s: string, i: number): Piece | null {
  if (s[i] === '(') {
    const z = closes(s, i);
    return z < 0 ? null : { text: bracketFns(s.slice(i + 1, z)), end: z + 1 };
  }
  if (s[i] === '|') {
    const z = s.indexOf('|', i + 1);
    return z < 0 ? null : { text: `abs(${bracketFns(s.slice(i + 1, z))})`, end: z + 1 };
  }
  let j = i;
  let text = '';
  if (s[j] === '-') {
    text = '-';
    j = skip(s, j + 1);
  }
  const n = hit(/\d+\s*\/\s*\d+(?=\s*(?:[a-zθπ]|\())|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+(?![a-z]))?/iy, s, j);
  if (n) {
    text += n.includes('/') ? `(${n})` : n;
    j += n.length;
  }
  if (n && /[!%°]/.test(s[j] ?? '')) return { text: text + s[j], end: j + 1 };
  const inner = (k: number): Piece | null => readFn(s, k) ?? readRoot(s, k);
  let k = skip(s, j);
  if (!n) {
    const f = inner(k);
    if (f) return { text: text + f.text, end: f.end };
    // √x: the parser knows that one, it just has to stay in here.
    const root = hit(ROOT, s, k);
    if (root) {
      const x = skip(s, k + root.length);
      if (/[a-zθπ]/i.test(s[x] ?? '')) return { text: `${text}sqrt(${s[x]})`.replace('sqrt', /c|∛/i.test(root) ? 'cbrt' : 'sqrt'), end: x + 1 };
      return null;
    }
  } else if (s[k] === '(' && k === j) {
    const z = closes(s, k);
    return z < 0 ? null : { text: `${text}(${bracketFns(s.slice(k + 1, z))})`, end: z + 1 };
  }
  const pi = hit(/π|pi/iy, s, k);
  if (pi) {
    text += 'π';
    j = k + pi.length;
    k = skip(s, j);
  }
  const letter = hit(FN, s, k) || hit(ROOT, s, k) || hit(/abs/iy, s, k) ? null : hit(/theta|[a-zθ]/iy, s, k);
  // "ln 2 e^x" and "sin 2 x": a letter after a space still belongs, unless it starts e^….
  if (letter && !(letter === 'e' && (n || pi))) {
    text += letter;
    j = k + letter.length;
  } else if (!n && !pi) return null;
  const up = hit(/\s*\^\s*(?:-?\d+(?:\.\d+)?|-?[a-z](?![a-z])|(?=\())|[⁰¹²³⁴⁵⁶⁷⁸⁹]+/iy, s, j);
  if (up !== null && up.trim()) {
    j += up.length;
    if (up.trim() === '^') {
      const z = closes(s, j);
      if (z < 0) return null;
      text += `^(${bracketFns(s.slice(j + 1, z))})`;
      j = z + 1;
    } else text += up.trim();
  }
  return { text, end: j };
}
