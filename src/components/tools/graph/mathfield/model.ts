/**
 * The math field's document: a tree of blocks (rows of items) where some items
 * hold blocks of their own (a fraction's top and bottom, an exponent, a root).
 *
 * The stored form is plain text (see toText/fromText), so everything else in
 * UJI keeps reading equations as strings; the tree exists only while editing.
 */

export class Block {
  items: Item[] = [];
  constructor(public parent: Item | null = null) {}
}

export type ItemKind = 'ch' | 'frac' | 'sup' | 'sub' | 'sqrt' | 'nroot' | 'abs' | 'big';

export class Item {
  /** Child blocks, in reading order (fraction: top, bottom; nth root: index, radicand; big: lower, upper). */
  blocks: Block[] = [];
  owner: Block | null = null;
  constructor(
    public k: ItemKind,
    public c = '',
    nBlocks = 0,
  ) {
    for (let i = 0; i < nBlocks; i++) this.blocks.push(new Block(this));
  }
}

export interface Cursor {
  block: Block;
  i: number;
}

const ch = (c: string) => new Item('ch', c);
const item = (k: ItemKind, n: number, c = '') => new Item(k, c, n);

function setItems(b: Block, items: Item[]) {
  b.items = items;
  for (const it of items) it.owner = b;
}

// ─── Text → tree ────────────────────────────────────────────────────

const GREEK: Record<string, string> = { theta: 'θ', pi: 'π', tau: 'τ', phi: 'φ', alpha: 'α', beta: 'β' };
const OPERATOR_STOP = new Set(['+', '-', '−', '*', '·', '=', '<', '>', '≤', '≥', ',', ':', '(', '~', '[', '{']);

/** Matching close bracket for s[i], or -1. */
function matchClose(s: string, i: number): number {
  const open = s[i];
  const close = open === '(' ? ')' : open === '{' ? '}' : ']';
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === open) depth++;
    else if (s[j] === close && --depth === 0) return j;
  }
  return -1;
}

/** Splits at top-level commas. */
/**
 * What goes under a fraction bar in typed text: one factor with its power, so
 * 3/x^2 is 3 over x², and 1/(x+1)^2 keeps the square on the bottom.
 */
function readBottom(s: string, i: number): { text: string; end: number } {
  if (s[i] === '-') {
    const r = readBottom(s, i + 1);
    return { text: `-${r.text}`, end: r.end };
  }
  const bar = s[i] === '|' ? s.indexOf('|', i + 1) : -1;
  const op = bar > i ? { text: s.slice(i, bar + 1), end: bar + 1 } : readOperand(s, i);
  let end = op.end;
  for (;;) {
    if (s[end] === '^' && end > i) {
      const e = readOperand(s, end + 1);
      if (e.end <= end + 1) break;
      end = e.end;
    } else if (end > i && /[!⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/.test(s[end] ?? '')) end++;
    else break;
  }
  return end > op.end ? { text: s.slice(i, end), end } : op;
}

function splitArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if ('([{'.includes(s[i])) depth++;
    else if (')]}'.includes(s[i])) depth--;
    else if (s[i] === ',' && depth === 0) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out;
}

/** Reads an exponent or subscript or denominator operand: a group, a number, a letter, or a minus and one of those. */
function readOperand(s: string, i: number): { text: string; end: number; grouped: boolean } {
  if (s[i] === '(' || s[i] === '{') {
    const j = matchClose(s, i);
    if (j > 0) return { text: s.slice(i + 1, j), end: j + 1, grouped: true };
  }
  if (s[i] === '-' || s[i] === '−') {
    const r = readOperand(s, i + 1);
    return { text: `-${r.text}`, end: r.end, grouped: false };
  }
  const num = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
  if (num) return { text: num[0], end: i + num[0].length, grouped: false };
  // A function takes its brackets with it: 1/tan(x), e^sin(x), x/log_2(x).
  const word = /^((?:sqrt|cbrt|abs|(?:arc|a)?(?:sin|cos|tan|sec|csc|cot)h?|ln|exp|floor|ceil|round|sign|mod|min|max|gcd|lcm|ncr|npr|nthroot|mean|median|total|length|stdev|segment|polygon|vector|[fgh]|log(?:_\{?[0-9A-Za-z.]+\}?)?)(?:\^(?:-?\d+|\(-?\d+\)))?)\(/.exec(s.slice(i));
  if (word) {
    const j = matchClose(s, i + word[1].length);
    if (j > 0) return { text: s.slice(i, j + 1), end: j + 1, grouped: false };
  }
  if (s[i] === 'π' || s[i] === '√') return { text: s.slice(i, i + 1), end: i + 1, grouped: false };
  if (/[A-Za-zα-ωθ]/.test(s[i] ?? '')) {
    const sub = /^_(\{[A-Za-z0-9]+\}|[A-Za-z0-9]+)/.exec(s.slice(i + 1));
    return { text: s.slice(i, i + 1 + (sub ? sub[0].length : 0)), end: i + 1 + (sub ? sub[0].length : 0), grouped: false };
  }
  return { text: '', end: i, grouped: false };
}

/** The items just before position `end` that a fraction bar would take as its top. */
export function operandStart(items: Item[], end: number): number {
  let i = end;
  // A bracketed group (with any function name right before it).
  if (i > 0 && items[i - 1].k === 'ch' && items[i - 1].c === ')') {
    let depth = 0;
    for (let j = i - 1; j >= 0; j--) {
      const it = items[j];
      if (it.k === 'ch' && it.c === ')') depth++;
      if (it.k === 'ch' && it.c === '(' && --depth === 0) {
        i = j;
        while (i > 0 && items[i - 1].k === 'ch' && /[A-Za-z]/.test(items[i - 1].c)) i--;
        return i;
      }
    }
    return end;
  }
  while (i > 0) {
    const it = items[i - 1];
    // (x − 2)²/8: the brackets under that exponent come along.
    if (it.k === 'ch' && it.c === ')' && items[i]?.k === 'sup' && i < end) return operandStart(items, i);
    if (it.k === 'ch' && (OPERATOR_STOP.has(it.c) || it.c === ' ' || it.c === ')')) break;
    // lim_(x→0) 1/x is the limit of 1/x: a big operator stays out of the fraction.
    if (it.k === 'big') break;
    i--;
  }
  return i;
}

function parseInto(s: string, b: Block) {
  setItems(b, parseItems(s));
}

export function parseItems(src: string): Item[] {
  const s = src
    .replace(/[−–—]/g, '-')
    .replace(/<=|=<|⩽/g, '≤')
    .replace(/>=|=>|⩾/g, '≥')
    .replace(/[×∙⋅]/g, '·')
    .replace(/\s+/g, '');
  const out: Item[] = [];
  let i = 0;
  const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
  while (i < s.length) {
    const c = s[i];
    const rest = s.slice(i);
    // Superscript digits from other tools (x², x¹⁰).
    if (SUP[c]) {
      let j = i;
      let t = '';
      while (j < s.length && SUP[s[j]]) t += SUP[s[j++]];
      const it = item('sup', 1);
      parseInto(t, it.blocks[0]);
      out.push(it);
      i = j;
      continue;
    }
    const der = /^d\/d([A-Za-zθ])/.exec(rest);
    if (der) {
      const it = item('frac', 2);
      parseInto('d', it.blocks[0]);
      parseInto(`d${der[1]}`, it.blocks[1]);
      out.push(it);
      i += der[0].length;
      continue;
    }
    const big = /^(sum|prod|int|lim)_/.exec(rest);
    if (big) {
      // A limit has only the box underneath: lim_(x→0).
      const it = item('big', big[1] === 'lim' ? 1 : 2, big[1]);
      const lo = readOperand(s, i + big[0].length);
      parseInto(lo.text, it.blocks[0]);
      let j = lo.end;
      if (big[1] !== 'lim' && s[j] === '^') {
        const hi = readOperand(s, j + 1);
        parseInto(hi.text, it.blocks[1]);
        j = hi.end;
      }
      out.push(it);
      i = j;
      continue;
    }
    const fn = /^(sqrt|cbrt|nthroot|abs)\(/.exec(rest);
    if (fn) {
      const open = i + fn[1].length;
      const close = matchClose(s, open);
      const inner = close > 0 ? s.slice(open + 1, close) : s.slice(open + 1);
      let it: Item;
      if (fn[1] === 'sqrt' || fn[1] === 'abs') {
        it = item(fn[1], 1);
        parseInto(inner, it.blocks[0]);
      } else {
        it = item('nroot', 2);
        const [rad, idx] = fn[1] === 'cbrt' ? [inner, '3'] : splitArgs(inner);
        parseInto(idx ?? '', it.blocks[0]);
        parseInto(rad ?? '', it.blocks[1]);
      }
      out.push(it);
      i = close > 0 ? close + 1 : s.length;
      continue;
    }
    const greek = /^(theta|pi|tau|phi|alpha|beta)(?![a-z])/.exec(rest);
    if (greek && !/[A-Za-z]/.test(s[i - 1] ?? '')) {
      out.push(ch(GREEK[greek[1]]));
      i += greek[1].length;
      continue;
    }
    if (c === '√') {
      const op = readOperand(s, i + 1);
      const it = item('sqrt', 1);
      parseInto(op.text, it.blocks[0]);
      out.push(it);
      i = op.end;
      continue;
    }
    if (c === '|') {
      // The next bar closes it (bars don't nest in typed text).
      const j = s.indexOf('|', i + 1);
      const it = item('abs', 1);
      parseInto(j > 0 ? s.slice(i + 1, j) : s.slice(i + 1), it.blocks[0]);
      out.push(it);
      i = j > 0 ? j + 1 : s.length;
      continue;
    }
    // A limit's side: 0^+ and 0^- at the end of its box.
    if (c === '^' && (s[i + 1] === '+' || s[i + 1] === '-') && (i + 2 === s.length || s[i + 2] === ')')) {
      const it = item('sup', 1);
      setItems(it.blocks[0], [ch(s[i + 1])]);
      out.push(it);
      i += 2;
      continue;
    }
    if (c === '^' || c === '_') {
      const op = readOperand(s, i + 1);
      const it = item(c === '^' ? 'sup' : 'sub', 1);
      parseInto(op.text, it.blocks[0]);
      out.push(it);
      i = Math.max(op.end, i + 1);
      continue;
    }
    if (c === '/') {
      const start = operandStart(out, out.length);
      let top = out.splice(start);
      // (a + b)/c: the brackets were only there to group.
      if (top.length >= 2 && top[0].k === 'ch' && top[0].c === '(' && top[top.length - 1].k === 'ch' && top[top.length - 1].c === ')') top = top.slice(1, -1);
      const op = readBottom(s, i + 1);
      const it = item('frac', 2);
      setItems(it.blocks[0], top);
      parseInto(op.text, it.blocks[1]);
      out.push(it);
      i = Math.max(op.end, i + 1);
      continue;
    }
    out.push(ch(c));
    i++;
  }
  return out;
}

export function fromText(s: string): Block {
  const b = new Block();
  parseInto(s, b);
  return b;
}

// ─── Tree → text ────────────────────────────────────────────────────

const ATOM = /^(?:[0-9]*\.?[0-9]+|[A-Za-zα-ωθπ](?:_\{?[A-Za-z0-9]+\}?)?)$/;

export function toText(b: Block | Item[]): string {
  const items = Array.isArray(b) ? b : b.items;
  let out = '';
  for (let n = 0; n < items.length; n++) {
    const it = items[n];
    const next = items[n + 1];
    let piece: string;
    switch (it.k) {
      case 'ch':
        piece = it.c === '·' ? '*' : it.c === '≤' ? '<=' : it.c === '≥' ? '>=' : it.c;
        break;
      case 'frac': {
        const top = toText(it.blocks[0]);
        const bot = toText(it.blocks[1]);
        if (top === 'd' && /^d[A-Za-zθ]$/.test(bot)) {
          piece = `d/${bot}`;
          break;
        }
        const t = ATOM.test(top) ? top : `(${top})`;
        const d = ATOM.test(bot) ? bot : `(${bot})`;
        piece = `${t}/${d}`;
        // Keep it in one piece before an exponent, or after a digit (3½ is 3·½).
        if (next?.k === 'sup' || /[0-9.]$/.test(out)) piece = `(${piece})`;
        break;
      }
      case 'sup': {
        const t = toText(it.blocks[0]);
        piece = /^(?:[0-9]+|[A-Za-zθπ])$/.test(t) ? `^${t}` : `^(${t})`;
        break;
      }
      case 'sub': {
        const t = toText(it.blocks[0]).replace(/[^A-Za-z0-9]/g, '');
        piece = next?.k === 'ch' && /[A-Za-z0-9]/.test(next.c) ? `_{${t}}` : `_${t}`;
        break;
      }
      case 'sqrt':
        piece = `sqrt(${toText(it.blocks[0])})`;
        break;
      case 'nroot':
        piece = `nthroot(${toText(it.blocks[1])}, ${toText(it.blocks[0])})`;
        break;
      case 'abs':
        piece = `abs(${toText(it.blocks[0])})`;
        break;
      case 'big':
        piece = it.c === 'lim' ? `lim_(${toText(it.blocks[0])})` : `${it.c}_(${toText(it.blocks[0])})^(${toText(it.blocks[1])})`;
        break;
    }
    out += piece;
  }
  return out;
}

// ─── Editing ────────────────────────────────────────────────────────

/** The letters that turn into something as you finish typing them. */
const COMMANDS: { word: string; make: () => { item: Item; into: number } | string; wordStart?: boolean }[] = [
  { word: 'nthroot', make: () => ({ item: item('nroot', 2), into: 0 }) },
  { word: 'sqrt', make: () => ({ item: item('sqrt', 1), into: 0 }) },
  { word: 'cbrt', make: () => {
      const it = item('nroot', 2);
      setItems(it.blocks[0], [ch('3')]);
      return { item: it, into: 1 };
    } },
  { word: 'theta', make: () => 'θ' },
  { word: 'alpha', make: () => 'α' },
  { word: 'beta', make: () => 'β' },
  { word: 'phi', make: () => 'φ' },
  { word: 'tau', make: () => 'τ', wordStart: true },
  { word: 'pi', make: () => 'π' },
  { word: 'sum', make: () => ({ item: item('big', 2, 'sum'), into: 0 }), wordStart: true },
  { word: 'prod', make: () => ({ item: item('big', 2, 'prod'), into: 0 }), wordStart: true },
  { word: 'int', make: () => ({ item: item('big', 2, 'int'), into: 0 }), wordStart: true },
  { word: 'lim', make: () => ({ item: item('big', 1, 'lim'), into: 0 }), wordStart: true },
];

/** Typed at the end of an exponent or subscript, these leave it. */
const BREAKS_OUT = new Set(['+', '-', '=', '<', '>', '≤', '≥', '·', '~', ',', ':']);

/** How many ( or [ are still open before position i. */
function openBrackets(items: Item[], i: number): number {
  let depth = 0;
  for (let j = 0; j < i; j++) {
    const it = items[j];
    if (it.k !== 'ch') continue;
    if (it.c === '(' || it.c === '[') depth++;
    else if ((it.c === ')' || it.c === ']') && depth > 0) depth--;
  }
  return depth;
}

/** A gap index kept inside its block. */
function clampGap(block: Block, i: number): number {
  return Math.max(0, Math.min(i, block.items.length));
}

export class Editor {
  root: Block;
  cur: Cursor;
  /** Selection anchor, in the cursor's block. */
  anchor: number | null = null;
  /** The radical just made by typing sqrt: a ( typed next is its bracket, not a new one. */
  private pendingParen: Block | null = null;

  constructor(text = '') {
    this.root = fromText(text);
    this.cur = { block: this.root, i: this.root.items.length };
  }

  text() {
    return toText(this.root);
  }

  setText(text: string) {
    this.root = fromText(text);
    this.cur = { block: this.root, i: this.root.items.length };
    this.anchor = null;
  }

  selection(): [number, number] | null {
    if (this.anchor === null || this.anchor === this.cur.i) return null;
    return [Math.min(this.anchor, this.cur.i), Math.max(this.anchor, this.cur.i)];
  }

  /** Takes the selected items out, leaving the cursor where they were. */
  private cutSelection(): Item[] {
    const sel = this.selection();
    this.anchor = null;
    if (!sel) return [];
    const taken = this.cur.block.items.splice(sel[0], sel[1] - sel[0]);
    this.cur.i = sel[0];
    return taken;
  }

  private insertItems(items: Item[]) {
    const { block } = this.cur;
    block.items.splice(this.cur.i, 0, ...items);
    for (const it of items) it.owner = block;
    this.cur.i += items.length;
  }

  private place(it: Item, into: number, content?: Item[]) {
    this.insertItems([it]);
    if (content?.length) setItems(it.blocks[into], content);
    this.cur = { block: it.blocks[into], i: content?.length ? it.blocks[into].items.length : 0 };
  }

  /** Types one character, with the math-field shortcuts. */
  type(c: string) {
    if (c === '/') return this.fraction();
    if (c === '^') return this.wrap('sup');
    if (c === '_') return this.wrap('sub');
    if (c === '|') {
      // Typing | at the end of an absolute value steps out of it.
      const p = this.cur.block.parent;
      if (p?.k === 'abs' && this.cur.i === this.cur.block.items.length && !this.selection()) return this.exitRight();
      return this.wrap('abs');
    }
    if (c === '*') c = '·';
    const pending = this.pendingParen;
    this.pendingParen = null;
    if (!this.selection()) {
      const { block, i } = this.cur;
      const p = block.parent;
      const atEnd = i === block.items.length;
      const open = openBrackets(block.items, i);
      // x^2+ leaves the exponent, like Desmos (2^-x still works: the box is empty then; x^(2+y) too: a bracket is open).
      if ((p?.k === 'sup' || p?.k === 'sub') && atEnd && block.items.length && !open && BREAKS_OUT.has(c)) this.exitRight();
      else if (p && (p.k === 'sqrt' || p.k === 'abs' || (p.k === 'nroot' && p.blocks[1] === block))) {
        // sqrt( is already a bracket, so the ( is dropped, and the matching ) steps out.
        if (c === '(' && pending === block && !block.items.length) return;
        if (c === ')' && atEnd && !open) return this.exitRight();
      }
    }
    const sel = this.cutSelection();
    if (sel.length && (c === '(' || c === '[')) {
      this.insertItems([ch(c), ...sel, ch(c === '(' ? ')' : ']')]);
      return;
    }
    // <= and >= become ≤ and ≥, and -> an arrow (for limits).
    const prev = this.cur.block.items[this.cur.i - 1];
    if (c === '=' && prev?.k === 'ch' && (prev.c === '<' || prev.c === '>')) {
      prev.c = prev.c === '<' ? '≤' : '≥';
      return;
    }
    if (c === '>' && prev?.k === 'ch' && prev.c === '-') {
      prev.c = '→';
      return;
    }
    this.insertItems([ch(c)]);
    if (/[a-z]/i.test(c)) this.command();
  }

  /** Swaps the whole word just before the cursor for some text. False when that isn't the word there. */
  swapWord(word: string, text: string, typing = ''): boolean {
    const { block, i } = this.cur;
    const letter = (it?: Item) => it?.k === 'ch' && /[a-z]/i.test(it.c);
    const start = i - word.length;
    if (start < 0 || this.selection() || letter(block.items[start - 1]) || letter(block.items[i])) return false;
    if (block.items.slice(start, i).map((it) => (it.k === 'ch' ? it.c : ' ')).join('').toLowerCase() !== word) return false;
    block.items.splice(start, word.length);
    this.cur.i = start;
    const before = block.items[start - 1];
    const wrap = (before?.k === 'ch' && /[\d.)]/.test(before.c)) || (/^-|\*/.test(text) && (start > 0 || typing === '^'));
    this.insertItems(fromText(wrap ? `(${text})` : text).items);
    return true;
  }

  /** After a letter: did that finish a command word like sqrt or pi? */
  private command() {
    const items = this.cur.block.items;
    let word = '';
    for (let j = this.cur.i - 1; j >= 0 && items[j].k === 'ch' && /[a-z]/i.test(items[j].c); j--) word = items[j].c + word;
    for (const cmd of COMMANDS) {
      if (!word.endsWith(cmd.word)) continue;
      if (cmd.wordStart && word.length !== cmd.word.length) continue;
      const start = this.cur.i - cmd.word.length;
      items.splice(start, cmd.word.length);
      this.cur.i = start;
      const made = cmd.make();
      if (typeof made === 'string') this.insertItems([ch(made)]);
      else {
        this.place(made.item, made.into);
        if (made.item.k === 'sqrt' || made.item.k === 'nroot') this.pendingParen = this.cur.block;
      }
      return;
    }
  }

  fraction() {
    const sel = this.cutSelection();
    const it = item('frac', 2);
    if (sel.length) {
      this.place(it, 1);
      setItems(it.blocks[0], sel);
      return;
    }
    const items = this.cur.block.items;
    const start = operandStart(items, this.cur.i);
    let top = items.splice(start, this.cur.i - start);
    this.cur.i = start;
    if (top.length >= 2 && top[0].k === 'ch' && top[0].c === '(' && top[top.length - 1].k === 'ch' && top[top.length - 1].c === ')') top = top.slice(1, -1);
    if (top.length) {
      this.insertItems([it]);
      setItems(it.blocks[0], top);
      this.cur = { block: it.blocks[1], i: 0 };
    } else this.place(it, 0);
  }

  /** An exponent, subscript, root or absolute value: wraps the selection, or opens empty. */
  wrap(k: 'sup' | 'sub' | 'sqrt' | 'abs' | 'nroot') {
    const sel = this.cutSelection();
    const it = item(k, k === 'nroot' ? 2 : 1);
    if (k === 'nroot') {
      this.place(it, sel.length ? 1 : 0, sel);
      return;
    }
    this.place(it, 0, sel);
    if (sel.length) this.exitRight();
  }

  big(op: 'sum' | 'prod' | 'int' | 'lim') {
    this.cutSelection();
    this.place(item('big', op === 'lim' ? 1 : 2, op), 0);
  }

  /** Backspace: deletes, steps into a box from the right, or unwraps an empty box. */
  backspace() {
    if (this.selection()) {
      this.cutSelection();
      return;
    }
    this.anchor = null;
    const { block, i } = this.cur;
    if (i > 0) {
      const prev = block.items[i - 1];
      if (prev.k === 'ch') {
        block.items.splice(i - 1, 1);
        this.cur.i--;
      } else {
        const last = prev.blocks[prev.blocks.length - 1];
        this.cur = { block: last, i: last.items.length };
      }
      return;
    }
    this.unwrap();
  }

  /** Delete: the mirror of backspace. */
  del() {
    if (this.selection()) {
      this.cutSelection();
      return;
    }
    const { block, i } = this.cur;
    if (i < block.items.length) {
      const next = block.items[i];
      if (next.k === 'ch') block.items.splice(i, 1);
      else this.cur = { block: next.blocks[0], i: 0 };
      return;
    }
    if (block.parent) this.unwrap();
  }

  /** Replaces the box around the cursor with its contents. */
  private unwrap() {
    const p = this.cur.block.parent;
    if (!p || !p.owner) return;
    const outer = p.owner;
    const at = outer.items.indexOf(p);
    const k = p.blocks.indexOf(this.cur.block);
    let contents: Item[];
    let pos = 0;
    if (p.k === 'frac') {
      // A fraction comes apart as top then bottom.
      contents = [...p.blocks[0].items, ...p.blocks[1].items];
      pos = k === 0 ? 0 : p.blocks[0].items.length;
    } else if (p.k === 'nroot') contents = [...p.blocks[1].items];
    else if (p.k === 'big') {
      // Limits aren't worth keeping on their own; only an empty one goes quietly.
      if (p.blocks.some((b) => b.items.length)) {
        this.cur = { block: outer, i: at };
        return;
      }
      contents = [];
    } else contents = [...this.cur.block.items];
    outer.items.splice(at, 1, ...contents);
    for (const it of contents) it.owner = outer;
    this.cur = { block: outer, i: at + pos };
  }

  left(select = false) {
    this.startSelect(select);
    const { block, i } = this.cur;
    if (select) {
      if (i > 0) this.cur.i--;
      return;
    }
    if (i > 0) {
      const prev = block.items[i - 1];
      if (prev.k === 'ch') this.cur.i--;
      else {
        const last = prev.blocks[prev.blocks.length - 1];
        this.cur = { block: last, i: last.items.length };
      }
      return;
    }
    this.exitLeft();
  }

  right(select = false) {
    this.startSelect(select);
    const { block, i } = this.cur;
    if (select) {
      if (i < block.items.length) this.cur.i++;
      return;
    }
    if (i < block.items.length) {
      const next = block.items[i];
      if (next.k === 'ch') this.cur.i++;
      else this.cur = { block: next.blocks[0], i: 0 };
      return;
    }
    this.exitRight();
  }

  private startSelect(select: boolean) {
    if (select && this.anchor === null) this.anchor = this.cur.i;
    if (!select) {
      const sel = this.selection();
      this.anchor = null;
      if (sel) this.cur.i = sel[0];
    }
  }

  /** From the start of a box: to the previous box of the same item, or out to its left. */
  private exitLeft() {
    const p = this.cur.block.parent;
    if (!p || !p.owner) return;
    const k = p.blocks.indexOf(this.cur.block);
    if (k > 0) {
      const b = p.blocks[k - 1];
      this.cur = { block: b, i: b.items.length };
      return;
    }
    this.cur = { block: p.owner, i: p.owner.items.indexOf(p) };
  }

  exitRight() {
    const p = this.cur.block.parent;
    if (!p || !p.owner) return;
    const k = p.blocks.indexOf(this.cur.block);
    if (k < p.blocks.length - 1) {
      this.cur = { block: p.blocks[k + 1], i: 0 };
      return;
    }
    this.cur = { block: p.owner, i: p.owner.items.indexOf(p) + 1 };
  }

  /** Up and down move between a fraction's top and bottom. Returns false when there's nowhere to go. */
  vertical(dir: 'up' | 'down'): boolean {
    this.anchor = null;
    for (let b: Block | null = this.cur.block; b?.parent; b = b.parent.owner) {
      const p = b.parent;
      const k = p.blocks.indexOf(b);
      const want = p.k === 'frac' ? (dir === 'up' ? 0 : 1) : p.k === 'big' && p.blocks.length === 2 ? (dir === 'up' ? 1 : 0) : p.k === 'nroot' ? (dir === 'up' ? 0 : 1) : -1;
      if (want >= 0 && want !== k) {
        const target = p.blocks[want];
        this.cur = { block: target, i: Math.min(this.cur.block === b ? this.cur.i : target.items.length, target.items.length) };
        return true;
      }
    }
    return false;
  }

  home(select = false) {
    if (select) {
      this.startSelect(true);
      this.cur.i = 0;
      return;
    }
    this.anchor = null;
    this.cur = { block: this.root, i: 0 };
  }

  end(select = false) {
    if (select) {
      this.startSelect(true);
      this.cur.i = this.cur.block.items.length;
      return;
    }
    this.anchor = null;
    this.cur = { block: this.root, i: this.root.items.length };
  }

  selectAll() {
    this.cur = { block: this.root, i: this.root.items.length };
    this.anchor = 0;
  }

  selectedText(): string {
    const sel = this.selection();
    return sel ? toText(this.cur.block.items.slice(sel[0], sel[1])) : '';
  }

  cut(): string {
    const t = this.selectedText();
    this.cutSelection();
    return t;
  }

  paste(text: string) {
    this.cutSelection();
    this.insertItems(parseItems(text));
  }

  /** Puts the cursor at a spot (from a click). Shift-click selects from where the cursor was, even into another box. */
  moveTo(block: Block, i: number, select = false) {
    if (select) return this.selectTo(block, i);
    this.anchor = null;
    this.cur = { block, i: clampGap(block, i) };
  }

  /** Where a mouse drag started, while the button is held. */
  private dragFrom: Cursor | null = null;

  /** Button down: the cursor goes there, and a drag from here selects. */
  beginDrag(block: Block, i: number) {
    this.moveTo(block, i);
    this.dragFrom = { ...this.cur };
  }

  /** Mouse moved with the button held: select from where the drag started to here. */
  dragTo(block: Block, i: number) {
    if (this.dragFrom) this.selectBetween(this.dragFrom, { block, i });
  }

  endDrag() {
    this.dragFrom = null;
  }

  /** Selects from the selection's fixed end (or the cursor) to a spot, across boxes if need be. */
  selectTo(block: Block, i: number) {
    this.selectBetween({ block: this.cur.block, i: this.anchor ?? this.cur.i }, { block, i });
  }

  /**
   * Selects between two spots. When they're in different boxes, the selection
   * grows to whole items in the smallest box holding both (dragging from a
   * fraction's top out past it takes the whole fraction), like Desmos.
   */
  private selectBetween(from: Cursor, to: Cursor) {
    if (!this.holds(from.block) || !this.holds(to.block)) return;
    const up = new Set<Block>();
    for (let b: Block | null = to.block; b; b = b.parent?.owner ?? null) up.add(b);
    let common: Block = from.block;
    while (!up.has(common)) common = common.parent!.owner!;
    const span = (p: Cursor): [number, number] => {
      if (p.block === common) {
        const g = clampGap(common, p.i);
        return [g, g];
      }
      let b = p.block;
      while (b.parent!.owner !== common) b = b.parent!.owner!;
      const k = common.items.indexOf(b.parent!);
      return [k, k + 1];
    };
    const a = span(from);
    const z = span(to);
    const lo = Math.min(a[0], z[0]);
    const hi = Math.max(a[1], z[1]);
    const forward = z[0] + z[1] >= a[0] + a[1];
    this.cur = { block: common, i: forward ? hi : lo };
    this.anchor = lo === hi ? null : forward ? lo : hi;
  }

  /** Double-click: the word or number at a spot, or the one box there (a fraction, a root). */
  selectWordAt(block: Block, i: number) {
    if (!this.holds(block)) return;
    const items = block.items;
    if (!items.length) return this.moveTo(block, 0);
    const wordy = (it: Item | undefined) => it?.k === 'ch' && /[A-Za-z0-9.α-ωθπ]/.test(it.c);
    let k = Math.min(Math.max(i, 0), items.length - 1);
    if (!wordy(items[k]) && wordy(items[k - 1])) k--;
    let lo = k;
    let hi = k + 1;
    if (wordy(items[k])) {
      const digits = /[0-9.]/.test(items[k].c);
      const same = (it: Item | undefined) => wordy(it) && /[0-9.]/.test(it!.c) === digits;
      while (lo > 0 && same(items[lo - 1])) lo--;
      while (hi < items.length && same(items[hi])) hi++;
    }
    this.cur = { block, i: hi };
    this.anchor = lo;
  }

  /** Is this box still part of the field? (A drag can outlive an edit from elsewhere.) */
  private holds(block: Block): boolean {
    let b: Block | null = block;
    while (b?.parent) b = b.parent.owner;
    return b === this.root;
  }

  isEmpty() {
    return this.root.items.length === 0;
  }
}
