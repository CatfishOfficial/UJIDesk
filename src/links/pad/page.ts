import { linkedNames } from '../linkedNames';
import { padPieces, replaceAt, validTokens, type PadDefined, type PadLink, type PadToken } from '../padTokens';
import { closes, commas, justNumber, namesIn, readDef, readExpr, snapsIn, PadError, type PadDef, type PadExpr } from './expr';
import { allFor, choicesFor, defsOf, knownFrom, linkedFor, refNow, refOf, refOfDef, typed, type Around, type Def, type PadOffer } from './names';
import { heldFrom, isNumber, show, SIGNS, takeSnaps, Waiting, workOut, written, type Answer, type Held, type Ref, type Snap } from './work';

/**
 * Everything a scratchpad does with its brackets, as plain functions from one
 * page to the next: finding what's typed, trying it, putting it in, keeping it
 * up to date, and coming apart when a window goes away.
 */

export interface Page {
  text: string;
  tokens: PadToken[];
}

export interface Span {
  start: number;
  /** After the closing bracket, or where the line ends when there isn't one. */
  end: number;
  live: boolean;
  closed: boolean;
  /** <name = …> */
  def?: boolean;
}

const CLOSE: Record<string, string> = { '[': ']', '{': '}' };
/** What can sit between a finished expression and the caret and still count as just typed. */
const AFTER = /^[.,;:!?)"'’”]{0,3}$/;
/** "<start=" or "<x>", but not "a < b" or "a<b". */
const DEF = /^<[^\s=(){}[\]<>,"'\d/][^\s=(){}[\]<>,"/]*(?:\s*\([^()\n]*\))?(?:\s*=|>)/u;

/** Where a definition that starts here ends: past its >, skipping the ones inside { }, and ->. */
function defEnd(text: string, start: number, to: number): number {
  for (let j = start + 1; j < to && text[j] !== '\n'; j++) {
    if (/[[{("]/.test(text[j])) {
      const end = text[j] === '"' ? text.indexOf('"', j + 1) : closes(text.slice(0, to), j);
      if (end < 0) return -1;
      j = end;
    } else if (text[j] === '>' && text[j - 1] !== '-') return j + 1;
  }
  return -1;
}

/** The bracketed parts of the page, outermost only. Results already put in don't count, and neither do \[ and \{. */
export function spansIn(text: string, tokens: PadToken[], from = 0, to = text.length): Span[] {
  const out: Span[] = [];
  const put = tokens.filter((t) => t.mode !== 'draft');
  let i = from;
  while (i < to) {
    const inside = put.find((t) => i >= t.at && i < t.at + t.text.length);
    if (inside) {
      i = inside.at + inside.text.length;
      continue;
    }
    const c = text[i];
    if (c === '\\') i += 2;
    else if (c === '<' && DEF.test(text.slice(i, to)) && (!/[\p{L}\d)\]}]/u.test(text[i - 1] ?? '') || /^<[^<>]*=/.test(text.slice(i, to)))) {
      const end = defEnd(text, i, to);
      const eol = text.indexOf('\n', i);
      out.push({ start: i, end: end < 0 ? Math.min(to, eol < 0 ? to : eol) : end, live: false, closed: end >= 0, def: true });
      i = end < 0 ? i + 1 : end;
    } else if (CLOSE[c]) {
      const stack = [CLOSE[c]];
      let j = i + 1;
      for (; j < to && text[j] !== '\n' && stack.length; j++) {
        if (CLOSE[text[j]]) stack.push(CLOSE[text[j]]);
        else if (text[j] === stack[stack.length - 1]) stack.pop();
      }
      const closed = !stack.length;
      out.push({ start: i, end: j, live: c === '{', closed });
      i = closed ? j : i + 1;
    } else i++;
  }
  return out;
}

/** The expression the caret is in, or has just finished. */
export function spanAt(text: string, tokens: PadToken[], caret: number): Span | null {
  const from = text.lastIndexOf('\n', caret - 1) + 1;
  const eol = text.indexOf('\n', caret);
  const spans = spansIn(text, tokens, from, eol < 0 ? text.length : eol);
  const open = spans.find((s) => !s.closed && caret > s.start);
  const done = spans.find((s) => s.closed && caret > s.start && (caret <= s.end || AFTER.test(text.slice(s.end, caret))));
  // The [f] in "{f - [f]" is part of what's still being typed.
  if (done && !(open && open.start < done.start && (open.def || (open.live && !done.live)))) return done;
  return open ? { ...open, end: caret } : null;
}

export const srcOf = (text: string, s: Span) => text.slice(s.start + 1, s.closed ? s.end - 1 : s.end).trim();
/** How a stretch is read: {live}, [taken once], or a definition. */
export type How = boolean | 'def';
export const howOf = (s: Pick<Span, 'live' | 'def'>): How => (s.def ? 'def' : s.live);
/** A result as it was typed. */
export const typedAs = (l: PadLink) => (l.def ? `<${l.src}>` : l.live ? `{${l.src}}` : `[${l.src}]`);
const howWas = (l: PadLink): How => (l.def ? 'def' : l.live);

/** What an expression would come to if it were put in now. */
export type Peek =
  | PeekOk
  | { is: 'which'; key: string; name: string; choices: Ref[] }
  /** A definition's name is already the page's own. */
  | { is: 'taken'; name: string; was: Def[]; free: string }
  /** A linked window has a value by that name. */
  | { is: 'owned'; name: string; choices: Ref[]; free: string }
  /** <a=v*2>: take v now, or follow it? */
  | { is: 'loose'; name: string; once: PeekOk; keep: PeekOk }
  /** {x*y}, with no x or y anywhere. */
  | { is: 'unknown'; names: string[] }
  | { is: 'error'; message: string }
  | { is: 'prose' };
export interface PeekOk {
  is: 'ok';
  /** What the page would show. */
  text: string;
  /** The definition as it's kept (an old [start:=v] is now start=[v]). */
  src: string;
  live: boolean;
  answer: Answer;
  refs: Record<string, Ref>;
  /** Uses a linked value or a name, or makes one, so Space can put it in. */
  linked: boolean;
  def?: Omit<PadDefined, 'id'>;
  /** Something it uses has no value yet. */
  waiting?: string;
}

export interface Picked {
  /** Chosen sources, by how the name was written. */
  refs?: Record<string, Ref>;
  /** Yes, this name, even though something else has it. */
  name?: string;
}

const OLD = /^\s*([^\s:=[\](){}]+)\s*:=\s*(.*)$/su;
/** [start:=v] was how names were made before < >. */
const fromOld = (src: string, live: boolean) => {
  const m = OLD.exec(src);
  return m ? `${m[1]}=${live ? '{' : '['}${m[2]}${live ? '}' : ']'}` : null;
};

const definers = (tokens: PadToken[]) => new Map(tokens.flatMap((t) => (t.link?.def ? [[t.link.def.id, t] as const] : [])));

const defOf = (t: PadToken, l = t.link!): Def => ({ id: l.def!.id, name: l.def!.name, at: t.at, say: l.say, ...(l.held ? { held: l.held } : {}), ...(l.def!.slot ? { slot: true } : {}), ...(l.def!.fn ? { fn: l.def!.fn } : {}) });
/** The names a page defines, top to bottom, and what they're worth. One being edited still counts, so what's made from it doesn't flicker. */
export const ownNames = (tokens: PadToken[]): Def[] => tokens.flatMap((t) => (t.link?.def ? [defOf(t)] : []));

const newId = () => `d${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

/** Whether using these, in the definition with this id, would lead back to itself. */
function circles(id: string | undefined, refs: Record<string, Ref>, tokens: PadToken[]): boolean {
  if (!id) return false;
  const defs = definers(tokens);
  const seen = new Set<string>();
  const go = (n: string): boolean => {
    if (n === id) return true;
    if (seen.has(n)) return false;
    seen.add(n);
    const l = defs.get(n)?.link;
    return !!l?.live && Object.values(l.refs).some((r) => r.from === 'note' && go(r.key));
  };
  return Object.values(refs).some((r) => r.from === 'note' && go(r.key));
}

const looksLikeMath = (src: string, known: ReturnType<typeof knownFrom>, live: boolean) => {
  const words = src.match(/[∠A-Za-zΑ-Ωα-ω][A-Za-z0-9Α-Ωα-ω_₀-₉′']*/gu) ?? [];
  // "[see a doctor]" has an a in it, but it's writing. "{v+}" isn't.
  if (!words.length) return false;
  if (words.some((w) => known.isName(w) || known.isFn?.(w)) && /[-+*/^<>:=()−·×÷]/.test(src)) return !/[A-Za-z]\s+[A-Za-z]{2,}\s+[A-Za-z]/.test(src);
  return live && words.length === 1 && words[0].length === src.length;
};

/** Finds what each name means. A Peek back is a question or a problem. */
function findRefs(names: ReturnType<typeof namesIn>, around: Around, was: Record<string, Ref>, live: boolean): Record<string, Ref> | Peek {
  const refs: Record<string, Ref> = {};
  const nowhere: string[] = [];
  for (const n of names) {
    if (refs[n.key]) continue;
    const kept = was[n.key];
    const still = kept && (refNow(kept, around) ?? kept);
    if (still) {
      refs[n.key] = still;
      continue;
    }
    const choices = choicesFor(n.name, n.from, around);
    if (choices.length > 1) return { is: 'which', key: n.key, name: n.name, choices };
    if (!choices.length && !n.from && live) {
      if (!nowhere.includes(n.name)) nowhere.push(n.name);
      continue;
    }
    if (!choices.length) return { is: 'error', message: n.from && !around.offers.some((o) => o.title.toLowerCase() === n.from!.toLowerCase()) ? `No linked window is called ${n.from}.` : `Nothing linked is called ${n.name}.` };
    refs[n.key] = choices[0];
  }
  if (nowhere.length) return { is: 'unknown', names: nowhere };
  return refs;
}
const isPeek = (x: Record<string, Ref> | Peek): x is Peek => typeof (x as Peek).is === 'string';

const NOTHING: Answer = { text: '?', snaps: {} };
const waitingOn = (e: unknown) => (e instanceof Waiting ? e.message : undefined);

/** Tries an expression without putting it in. `was` is what it was before being opened up, so what it had taken stays taken. */
export function peek(src: string, how: How, page: Page, around: Around, now: number, was?: PadLink, picked: Picked = {}): Peek {
  if (how === 'def') return peekDef(src, page, around, now, was, picked);
  const old = fromOld(src, how);
  if (old) {
    const p = peekDef(old, page, around, now, was, picked);
    return p.is === 'ok' ? { ...p, text: p.answer.text, def: { ...p.def!, quiet: true } } : p;
  }
  const refsWas = { ...was?.refs, ...picked.refs };
  const known = knownFrom(around, refsWas);
  let expr: PadExpr;
  try {
    expr = readExpr(src, known);
  } catch (e) {
    if (!(e instanceof PadError)) throw e;
    return e.prose || !looksLikeMath(src, known, how) ? { is: 'prose' } : { is: 'error', message: e.message };
  }
  if (justNumber(expr)) return { is: 'prose' };
  const names = namesIn(expr);
  const alone = names.length === 1 && expr.body.t === 'name';
  if (alone && !names[0].from && !refsWas[names[0].key] && !choicesFor(names[0].name, undefined, around).length) {
    // "[a]" with nothing called a is a footnote, or just writing. {a} looks like it wants something.
    return how ? { is: 'unknown', names: [names[0].name] } : { is: 'prose' };
  }
  const refs = findRefs(names, around, refsWas, how);
  if (isPeek(refs)) return refs;
  const base = { is: 'ok' as const, src, live: how, refs, linked: names.length > 0 };
  try {
    const answer = workOut(expr, { get: (key) => refs[key], snaps: was?.snaps ?? {}, now });
    return { ...base, text: answer.text, answer };
  } catch (e) {
    const waiting = waitingOn(e);
    if (waiting && how) return { ...base, text: '?', answer: NOTHING, waiting };
    return { is: 'error', message: e instanceof Error ? e.message : 'That can’t be worked out.' };
  }
}

/** The first of v2, v3… nothing has. */
function freeName(name: string, around: Around): string {
  const stem = name.replace(/\d+$/, '') || name;
  for (let n = 2; ; n++) if (!defsOf(`${stem}${n}`, around).length && !linkedFor(`${stem}${n}`, undefined, around).length) return `${stem}${n}`;
}

const POWERS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** 0.5*m*v^2 as 0.5·m·v². */
const asMath = (rhs: string) => rhs.replace(/[{}[\]]/g, '').replace(/\s*\*\s*/g, '·').replace(/\^(\d+)/g, (_, n: string) => [...n].map((c) => POWERS[+c]).join(''));
const faceOfFn = (d: PadDef) => `${d.name}(${d.params!.join(', ')})`;

function peekDef(src: string, page: Page, around0: Around, now: number, was: PadLink | undefined, picked: Picked): Peek {
  const mine = was?.def?.id;
  const around: Around = { ...around0, own: around0.own.filter((d) => d.id !== mine) };
  const refsWas = { ...was?.refs, ...picked.refs };
  const known = knownFrom(around, refsWas);
  let d: PadDef;
  try {
    d = readDef(src, known);
  } catch (e) {
    if (!(e instanceof PadError)) throw e;
    return e.prose ? { is: 'prose' } : { is: 'error', message: e.message };
  }
  const { name } = d;
  if (d.kind === 'loose') {
    // Whatever's already in brackets stays as it is if it's followed. Taken once, it's all taken.
    const [once, keep] = [`${name}=${asOnce(d.rhs)}`, `${name}=${asLive(d.rhs)}`].map((t) => peekDef(t, page, around0, now, was, picked));
    if (once.is === 'ok' && keep.is === 'ok') return { is: 'loose', name, once, keep };
    return once.is === 'ok' ? keep : once;
  }
  const names = d.expr ? namesIn(d.expr).filter((n) => !d.params?.includes(n.key)) : [];
  // A name made from itself: <v={v+1}> is the v above this one, so it's only a circle when it's the same one.
  const refs = findRefs(names, { ...around0, own: was ? around0.own : around.own }, refsWas, d.kind === 'live');
  if (isPeek(refs)) return refs.is === 'unknown' && refs.names.includes(name) ? { is: 'error', message: `${name} can’t be made from itself.` } : refs;
  if (circles(mine, refs, page.tokens)) return { is: 'error', message: `${name} would go round in circles: it’s made from itself.` };
  if (mine && d.kind === 'live') {
    const way = Object.values(refs).map((r) => (r.from === 'note' ? null : around.loop?.(r, mine))).find(Boolean);
    if (way) return { is: 'error', message: `That would go in a circle: ${way}. With [ ] it’s only taken once.` };
  }
  if (picked.name !== name && was?.def?.name !== name) {
    const own = defsOf(name, around).filter((x) => x.name === name);
    if (own.length) return { is: 'taken', name, was: own, free: freeName(name, around) };
    const theirs = linkedFor(name, undefined, around).filter((r) => typed(r.symbol) === typed(name));
    // <v=[v]> and <v={Waves.v}> already say what they have to do with it.
    if (theirs.length && !Object.values(refs).some((r) => theirs.some((t) => t.from === r.from && t.key === r.key))) return { is: 'owned', name, choices: theirs, free: freeName(name, around) };
  }
  const base = { is: 'ok' as const, src, refs, linked: true };
  if (d.kind === 'slot') return { ...base, live: false, linked: false, text: `${name} = ?`, answer: NOTHING, def: { name, slot: true } };
  const work = { get: (key: string) => refs[key], snaps: was?.snaps ?? {}, now };
  try {
    if (d.kind === 'fn') {
      const snaps = takeSnaps(d.expr!, work);
      const say = asMath(d.rhs);
      return { ...base, live: names.length > 0, text: `${faceOfFn(d)} = ${say}`, answer: { text: say, snaps }, def: { name, fn: { params: d.params!, body: d.rhs, refs, ...(Object.keys(snaps).length ? { snaps } : {}) } } };
    }
    const answer = workOut(d.expr!, work, true);
    if (d.kind === 'slider') return { ...base, live: false, text: `${name} = ${answer.text}`, answer, def: { name, range: rangeOf(d, answer.held!, work) } };
    return { ...base, live: d.kind === 'live', text: `${name} = ${answer.text}`, answer, def: { name } };
  } catch (e) {
    const waiting = waitingOn(e);
    if (waiting && d.kind === 'live') return { ...base, live: true, text: `${name} = ?`, answer: NOTHING, def: { name }, waiting };
    return { is: 'error', message: e instanceof Error ? e.message : 'That can’t be worked out.' };
  }
}

/** "v*2" or "{v}*2" as one thing taken now, or one that follows. */
const bare = (rhs: string) => (/^[[{]/.test(rhs) && closes(rhs, 0) === rhs.length - 1 ? rhs.slice(1, -1) : rhs);
export const asOnce = (rhs: string) => `[${bare(rhs).replace(/[[{]/g, '(').replace(/[\]}]/g, ')')}]`;
export const asLive = (rhs: string) => `{${bare(rhs).replace(/\{/g, '(').replace(/\}/g, ')')}}`;

/** A slider's ends and step in base units. A plain number goes by the start's unit. */
function rangeOf(d: PadDef, at: Held, work: Parameters<typeof workOut>[1]): PadDefined['range'] {
  if (!isNumber(at)) throw new PadError('A slider needs a number.');
  const unit = at.unit && at.bare !== true ? at.unit : undefined;
  const read = (e: PadExpr) => {
    const h = workOut(e, work, true).held!;
    const body = e.body.t === 'neg' ? e.body.a : e.body;
    if (h.bare && unit && body.t === 'num') return heldFrom({ value: h.v, unit }).v;
    if (JSON.stringify(h.dim) !== JSON.stringify(at.dim)) throw new PadError(`The slider’s range has to be in the same kind of unit as ${show(at)}.`);
    return h.v;
  };
  const [min, max] = [read(d.range!.min), read(d.range!.max)];
  if (!(max > min)) throw new PadError('The second end of the range has to be bigger than the first.');
  const zero = unit ? heldFrom({ value: 0, unit }).v : 0;
  // A step is a difference, so a thermometer's zero doesn't count in it.
  const step = d.range!.step ? Math.abs(read(d.range!.step) - zero) : (max - min) / 100;
  if (!step || step > max - min) throw new PadError('The step has to be smaller than the range.');
  if (at.v < min - 1e-12 * Math.abs(min) || at.v > max + 1e-12 * Math.abs(max)) throw new PadError(`${show(at)} is outside the range.`);
  return { min, max, step };
}

const linkFrom = (p: PeekOk, now: number, id?: string): PadLink => ({
  src: p.src, live: p.live, say: p.answer.text, at: now, refs: p.refs,
  ...(Object.keys(p.answer.snaps).length ? { snaps: p.answer.snaps } : {}),
  ...(p.answer.held ? { held: p.answer.held } : {}),
  ...(p.answer.mark ? { mark: p.answer.mark } : {}),
  ...(p.waiting ? { bad: p.waiting } : {}),
  ...(p.def ? { def: { ...p.def, id: id ?? newId() } } : {}),
});

const SIGN = / [✓=✗]$/;
/** The value, with a warning when it's only the last one that worked. */
const valueOf = (l: PadLink) => (l.bad !== undefined && l.say !== '?' ? `${l.say} ⚠` : l.say);
/** What a token shows: the result, or the symbols with the same sign after them. */
const faceOf = (l: PadLink) => {
  if (l.def?.range) return `${l.def.name} = ${GAP} ${valueOf(l)}`;
  if (l.def && !l.def.quiet) return `${l.def.name}${l.def.fn ? `(${l.def.fn.params.join(', ')})` : ''} = ${valueOf(l)}`;
  if (!l.flip) return valueOf(l);
  return `${(l.def ? l.def.name : l.src).replace(/"/g, '')}${l.mark ? ` ${SIGNS[l.mark]}` : ''}`;
};

/** Its value as text to copy. */
export const plainOf = (l: PadLink) => l.say.replace(SIGN, '');

/** The room a slider takes in its line: spaces as wide as a digit, which lines don't break at. */
export const GAP = '\u2007'.repeat(12);

const swap = (page: Page, t: PadToken, link: PadLink): Page => replaceAt(page.text, page.tokens, t.at, t.text.length, faceOf(link), { name: link.def?.name ?? link.src, mode: 'link', link });

const valuePart = (src: string, def: unknown) => (def ? src.slice(src.indexOf('=') + 1).trim() : src);

/** Puts a worked-out expression in where it was typed. Returns the page and where the result ends. */
export function putIn(page: Page, span: Span, p: PeekOk, now: number, was?: PadLink, again = false): { page: Page; end: number } {
  // Opened, and closed again as it was: the same result, taken when it was taken.
  // A new name for it is no reason to take it again.
  const same = !again && was && !was.def === !p.def && valuePart(was.src, was.def) === valuePart(p.src, p.def) && was.live === p.live && !p.live && !was.off && !was.def?.slot;
  const made = same ? { ...was, src: p.src, ...(p.def ? { def: { ...was.def!, ...p.def } } : {}) } : linkFrom(p, now, was?.def?.id);
  const link: PadLink = { ...made, flip: undefined, ...(made.def && was?.def?.quiet ? { def: { ...made.def, quiet: true } } : {}) };
  const face = faceOf(link);
  const next = replaceAt(page.text, page.tokens, span.start, span.end - span.start, face, { name: link.def?.name ?? p.src, mode: 'link', link });
  return { page: next, end: span.start + face.length };
}

/** How many results on the page use a definition. */
export const usesOf = (tokens: PadToken[], id: string) => tokens.filter((t) => t.link && t.link.def?.id !== id && Object.values(t.link.refs).some((r) => r.from === 'note' && r.key === id)).length;
export const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length;

/** Changes a definition that's already there to what was just typed, and takes the typing away. */
export function redefine(page: Page, span: Span, id: string, around: Around, now: number): { page: Page; end: number } | null {
  const target = page.tokens.find((t) => t.link?.def?.id === id);
  if (!target?.link) return null;
  const p = peek(srcOf(page.text, span), 'def', page, { ...around, at: target.at }, now, target.link);
  if (p.is !== 'ok') return null;
  const a = span.start;
  const b = page.text[a - 1] === ' ' && page.text[span.end] === ' ' ? span.end + 1 : span.end;
  const cut = replaceAt(page.text, page.tokens, a, b - a, '');
  const t = cut.tokens.find((x) => x.link?.def?.id === id)!;
  const next = swap(cut, t, keepLook(linkFrom(p, now, id), target.link));
  return { page: next, end: t.at < a ? a + next.text.length - cut.text.length : a };
}

/** {x*y} with no x or y anywhere: an empty <x=?> and <y=?> on the lines above, and this waiting for them. `at` is where the first one is. */
export function defineAbove(page: Page, span: Span, names: string[], around: Around, now: number): { page: Page; at: number } {
  const line = page.text.lastIndexOf('\n', span.start - 1) + 1;
  let cur = page;
  let by = 0;
  for (const name of names) {
    const face = `${name} = ?`;
    const link: PadLink = { src: `${name}=?`, live: false, say: '?', at: now, refs: {}, def: { id: newId(), name, slot: true } };
    cur = replaceAt(cur.text, cur.tokens, line + by, 0, `${face}\n`);
    cur = { text: cur.text, tokens: validTokens(cur.text, [...cur.tokens, { at: line + by, text: face, name, mode: 'link', link }]) };
    by += face.length + 1;
  }
  const s = { ...span, start: span.start + by, end: span.end + by };
  const p = peek(srcOf(cur.text, s), howOf(s), cur, { offers: around.offers, own: ownNames(cur.tokens), at: s.start }, now);
  return { page: p.is === 'ok' ? putIn(cur, s, p, now).page : cur, at: line };
}

/** Part of a page, to go somewhere else with the text. */
export interface Clip {
  text: string;
  tokens: PadToken[];
}
export const clipOf = (page: Page, from: number, to: number): Clip => ({ text: page.text.slice(from, to), tokens: page.tokens.filter((t) => t.link && t.mode === 'link' && t.at >= from && t.at + t.text.length <= to).map((t) => ({ ...t, at: t.at - from })) });
/** Puts what was cut or copied back on, where its text was just pasted. Moved, it's the same variables. Copied, they're new ones. */
export function attach(page: Page, at: number, clip: Clip): Page {
  const have = new Set(ownNames(page.tokens).map((d) => d.id));
  const ids = new Map(clip.tokens.flatMap((t) => (t.link?.def && have.has(t.link.def.id) ? [[t.link.def.id, newId()] as const] : [])));
  const mapped = (refs: Record<string, Ref>) => Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.from === 'note' && ids.has(r.key) ? { ...r, key: ids.get(r.key)! } : r]));
  const tokens = clip.tokens.map((t) => {
    const l = t.link!;
    return { ...t, at: t.at + at, link: { ...l, refs: mapped(l.refs), ...(l.def ? { def: { ...l.def, id: ids.get(l.def.id) ?? l.def.id } } : {}) } };
  });
  return { ...page, tokens: validTokens(page.text, [...page.tokens, ...tokens]) };
}

/** A linked value put in at a spot, as if {v} (or [v]) had been typed there. */
export function putOffer(page: Page, at: number, len: number, src: string, offer: PadOffer | Ref, live: boolean, around: Around, now: number): { page: Page; end: number } | null {
  const text = page.text.slice(0, at) + (live ? `{${src}}` : `[${src}]`) + page.text.slice(at + len);
  const bare = replaceAt(page.text, page.tokens, at, len, live ? `{${src}}` : `[${src}]`);
  const p = peek(src, live, bare, { ...around, at }, now, undefined, { refs: { [src]: 'symbol' in offer && 'held' in offer ? (offer as Ref) : refOf(offer as PadOffer) } });
  return p.is === 'ok' ? putIn({ text, tokens: bare.tokens }, { start: at, end: at + src.length + 2, live, closed: true }, p, now) : null;
}

/** The expression behind a result. */
const exprOf = (l: PadLink, known: ReturnType<typeof knownFrom>): PadExpr => {
  if (!l.def) return readExpr(l.src, known);
  const d = readDef(l.src, known);
  if (!d.expr) throw new Waiting(`${d.name} has no value yet.`);
  return d.expr;
};

/** Brings every live result up to date. Returns null when nothing changed. */
export function settle(page0: Page, around: { offers: PadOffer[] }, linked: ReadonlySet<string>): Page | null {
  const page = carry(page0);
  const defs = definers(page.tokens);
  const done = new Map<PadToken, PadLink>();
  const busy = new Set<PadToken>();
  const nameNow = (r: Ref) => {
    if (r.from !== 'note') return refNow(r, { offers: around.offers, own: [] });
    const t = defs.get(r.key);
    return t ? refOfDef(defOf(t)) : null;
  };
  const work = (t: PadToken): PadLink => {
    if (done.has(t)) return done.get(t)!;
    const l = t.mode === 'link' ? relabel(t.link!, nameNow) : t.link!;
    if (!l.live || t.mode !== 'link') {
      done.set(t, l);
      return l;
    }
    busy.add(t);
    const refs: Record<string, Ref> = { ...l.refs };
    const off = new Set<string>();
    let bad: string | undefined;
    let expr: PadExpr | undefined;
    let next: PadLink;
    try {
      expr = exprOf(l, knownFrom({ offers: around.offers, own: [] }, l.refs));
      // What a [ ] took doesn't need its window any more.
      const needs = new Set(namesIn(expr, false).map((n) => n.key));
      for (const [key, r] of Object.entries(l.refs)) {
        if (!needs.has(key)) continue;
        if (r.from === 'note') {
          const d = defs.get(r.key);
          if (!d) off.add('note');
          else if (busy.has(d)) bad = `${r.symbol} goes round in circles.`;
          else {
            const dl = work(d);
            refs[key] = refOfDef(defOf(d, dl));
            if (dl.off) dl.off.forEach((x) => off.add(x));
            else if (dl.bad !== undefined && dl.held) bad = `${r.symbol} can’t be worked out right now.`;
          }
        } else {
          const now = refNow(r, { offers: around.offers, own: [] });
          if (now) refs[key] = now;
          else if (!linked.has(r.from)) off.add(r.from);
        }
      }
      if (off.size) next = { ...l, refs, off: [...off], bad: undefined };
      else {
        if (bad) throw new PadError(bad);
        const w = { get: (key: string) => refs[key] ?? missing(key), snaps: l.snaps ?? {}, now: l.at };
        if (l.def?.fn) next = { ...l, refs, off: undefined, bad: undefined, def: { ...l.def, fn: { ...l.def.fn, refs } } };
        else {
          const a = workOut(expr, w, !!l.def);
          next = { ...l, refs, say: a.text, held: a.held, mark: a.mark, off: undefined, bad: undefined, ...(Object.keys(a.snaps).length ? { snaps: a.snaps } : {}) };
        }
      }
    } catch (e) {
      // The last value that worked stays, and says it's old. It's nobody's pass any more, either.
      next = { ...l, refs, say: l.say.replace(SIGN, ''), mark: undefined, off: undefined, bad: e instanceof Error ? e.message : '' };
    }
    busy.delete(t);
    if (JSON.stringify(next) === JSON.stringify(l)) next = l;
    done.set(t, next);
    return next;
  };
  let cur = page;
  let changed = page !== page0;
  for (const t of [...page.tokens].sort((a, b) => b.at - a.at)) {
    if (!t.link || t.mode !== 'link') continue;
    const l = work(t);
    if (l === t.link) continue;
    cur = swap(cur, t, l);
    changed = true;
  }
  return changed ? cur : null;
}
const missing = (key: string): never => {
  throw new PadError(`Nothing linked is called ${key}.`);
};

/** Follows a renamed window or definition: what was typed as {Waves.v} now reads {wave.v}. */
function relabel(l: PadLink, now: (r: Ref) => Ref | null): PadLink {
  const news = Object.entries(l.refs).flatMap(([key, r]) => {
    const n = now(r);
    return n && (r.from === 'note' ? n.symbol !== r.symbol : n.title !== r.title) ? [[key, r, n] as const] : [];
  });
  if (!news.length) return l;
  const params = l.def?.fn?.params ?? [];
  const read = (src: string, refs: Record<string, Ref>) => exprOf({ ...l, src }, knownFrom({ offers: [], own: [] }, refs));
  try {
    const expr = read(l.src, l.refs);
    const keys = new Map<string, string>();
    for (const [key, r, n] of news) {
      const node = namesIn(expr).find((x) => x.key === key);
      const next = r.from === 'note' ? n.symbol : node?.from ? `${n.title}${key.slice(node.from.length)}` : key;
      // Two things in here would end up with the same name: leave this one as it was typed.
      keys.set(key, next !== key && (next in l.refs || params.includes(next)) ? key : next);
    }
    let src = l.src;
    for (const n of namesIn(expr).sort((a, b) => b.at - a.at)) if (keys.has(n.key) && !params.includes(n.key)) src = src.slice(0, n.at) + keys.get(n.key) + src.slice(n.end);
    const refs = Object.fromEntries(Object.entries(l.refs).map(([k, r]) => [keys.get(k) ?? k, news.find(([key]) => key === k)?.[2] ?? r]));
    const next: PadLink = { ...l, src, refs };
    if (l.snaps) {
      const [was, is] = [snapsIn(expr), snapsIn(read(src, refs))];
      next.snaps = Object.fromEntries(Object.entries(l.snaps).map(([k, v]) => [is[was.findIndex((x) => x.src === k)]?.src ?? k, v]));
    }
    if (l.def?.fn) next.def = { ...l.def, fn: { ...l.def.fn, body: src.slice(src.indexOf('=') + 1).trim(), refs, ...(next.snaps ? { snaps: next.snaps } : {}) } };
    return next;
  } catch {
    return l;
  }
}

/** Names made as [start:=v] get an id, like any other definition, and still look the way they did. */
export function carry(page: Page): Page {
  if (!page.tokens.some((t) => t.link && !t.link.def && OLD.test(t.link.src))) return page;
  const ids = new Map<string, string>();
  for (const t of page.tokens) {
    const m = t.link && !t.link.def && OLD.exec(t.link.src);
    if (m) ids.set(m[1], newId());
  }
  return {
    ...page,
    tokens: page.tokens.map((t) => {
      const l = t.link;
      if (!l) return t;
      const refs = Object.fromEntries(Object.entries(l.refs).map(([k, r]) => [k, r.from === 'note' && ids.has(r.key) ? { ...r, key: ids.get(r.key)! } : r]));
      const m = !l.def && OLD.exec(l.src);
      return { ...t, link: { ...l, refs, ...(m ? { src: fromOld(l.src, l.live)!, def: { id: ids.get(m[1])!, name: m[1], quiet: true } } : {}) } };
    }),
  };
}

/** Shows the symbols, or the result again. */
export const flip = (page: Page, t: PadToken): Page => swap(page, t, { ...t.link!, flip: t.link!.flip ? undefined : true });

/** Where a slider is after this many steps from its low end. */
export const slideAt = (r: NonNullable<PadDefined['range']>, k: number) => Number(Math.min(r.max, r.min + k * r.step).toPrecision(12));

/** Moves a slider. Its new start is part of what was typed, so opening it shows <a=7.5,0..10,0.5>. */
export function slide(page: Page, id: string, v: number, now: number): Page {
  const t = page.tokens.find((x) => x.mode === 'link' && x.link?.def?.id === id);
  const l = t?.link;
  if (!t || !l?.held || !isNumber(l.held) || !l.def?.range || l.held.v === v) return page;
  const held = { ...l.held, v };
  const [, ...rest] = commas(l.src.slice(l.src.indexOf('=') + 1));
  return swap(page, t, { ...l, held, say: show(held), at: now, src: `${l.def.name}=${typedValue(held)},${rest.join(',')}` });
}

/** Turns a result back into what was typed, to edit. */
export function open(page: Page, t: PadToken): Page {
  const l = t.link!;
  return replaceAt(page.text, page.tokens, t.at, t.text.length, typedAs(l), { name: l.src, mode: 'draft', link: l });
}
/** Closes it as it was. */
export const shut = (page: Page, t: PadToken): Page => swap(page, t, { ...t.link!, flip: undefined });

/** A definition's source with its value taken once, or followed. */
export const defAs = (src: string, live: boolean) => {
  const cut = src.indexOf('=') + 1;
  const rhs = src.slice(cut).trim();
  return `${src.slice(0, cut)}${live ? asLive(rhs) : asOnce(rhs)}`;
};

/** Stops a live result where it is. */
export const freeze = (page: Page, t: PadToken, now: number): Page => swap(page, t, { ...t.link!, ...(t.link!.def ? { src: defAs(t.link!.src, false) } : {}), live: false, at: now, flip: undefined, off: undefined, bad: undefined });

/** Takes every frozen part again, now. Null when it can't be worked out. */
export function recapture(page: Page, t: PadToken, around: Around, now: number): Page | null {
  const l = t.link!;
  const p = peek(l.src, howWas(l), page, { ...around, at: t.at }, now, { ...l, snaps: undefined });
  return p.is === 'ok' ? swap(page, t, keepLook(linkFrom(p, now, l.def?.id), l)) : null;
}
/** A frozen result that follows from now on. */
export function thaw(page: Page, t: PadToken, around: Around, now: number): Page | null {
  const l = t.link!;
  const p = peek(l.def ? defAs(l.src, true) : l.src, l.def ? 'def' : true, page, { ...around, at: t.at }, now, l);
  return p.is === 'ok' ? swap(page, t, keepLook(linkFrom(p, now, l.def?.id), l)) : null;
}
/** What else each name in a result could have meant, by how it's written there. */
export function otherSources(t: PadToken, around: Around): { key: string; now: Ref; others: Ref[] }[] {
  const l = t.link!;
  const out: { key: string; now: Ref; others: Ref[] }[] = [];
  try {
    for (const n of namesIn(exprOf(l, knownFrom({ offers: [], own: [] }, l.refs)))) {
      const now = l.refs[n.key];
      if (!now || out.some((x) => x.key === n.key)) continue;
      const others = allFor(n.name, { ...around, at: t.at }).filter((r) => !(r.from === now.from && r.key === now.key) && !(r.from === 'note' && r.key === l.def?.id));
      if (others.length) out.push({ key: n.key, now, others });
    }
  } catch {
    /* can't be read any more, so there's nothing to change */
  }
  return out;
}

/** Points one name in a result at something else. A frozen one is taken again, from there. A string is why it can't be. */
export function changeSource(page: Page, t: PadToken, key: string, to: Ref, around: Around, now: number): Page | string {
  const l = t.link!;
  const expr = exprOf(l, knownFrom({ offers: [], own: [] }, l.refs));
  const at = namesIn(expr).filter((n) => n.key === key);
  const name = to.from !== 'note' && (at.some((n) => n.from) || defsOf(to.symbol, { ...around, at: t.at }).length) ? `${to.title}.${to.symbol}` : to.symbol;
  let src = l.src;
  for (const n of [...at].sort((a, b) => b.at - a.at)) src = src.slice(0, n.at) + name + src.slice(n.end);
  const { [key]: _, ...rest } = l.refs;
  const p = peek(src, howWas(l), page, { ...around, at: t.at }, now, { ...l, refs: rest, snaps: undefined }, { refs: { [name]: to } });
  return p.is === 'ok' ? swap(page, t, keepLook(linkFrom(p, now, l.def?.id), l)) : p.is === 'error' ? p.message : 'That one can’t go here.';
}

const keepLook = (l: PadLink, was: PadLink): PadLink => (was.def?.quiet ? { ...l, def: { ...l.def!, quiet: true } } : l);

/** A source that's gone, and windows linked now that share the same symbol. */
export interface Rejoin {
  gone: Ref;
  choices: Ref[];
}
export function rejoins(tokens: PadToken[], around: Around): Rejoin | null {
  const have = new Set(around.own.map((d) => d.id));
  for (const t of tokens) {
    if (t.mode !== 'link' || !t.link?.off) continue;
    for (const r of Object.values(t.link.refs)) {
      if (!t.link.off.includes(r.from) || (r.from === 'note' && have.has(r.key))) continue;
      const choices = [...(r.from === 'note' ? defsOf(r.symbol, { ...around, at: t.at }).filter((d) => d.id !== t.link!.def?.id).map(refOfDef) : []), ...linkedFor(r.symbol, undefined, around)];
      if (choices.length) return { gone: r, choices };
    }
  }
  return null;
}
const isGone = (r: Ref, gone: Ref) => r.from === gone.from && r.key === gone.key && r.symbol === gone.symbol;

/** Points everything that used the lost value at a new one. settle() then works it out. */
export const rejoin = (page: Page, gone: Ref, to: Ref): Page => ({
  ...page,
  tokens: page.tokens.map((t) => (t.link?.off && Object.values(t.link.refs).some((r) => isGone(r, gone)) ? { ...t, link: { ...t.link, refs: Object.fromEntries(Object.entries(t.link.refs).map(([k, r]) => [k, isGone(r, gone) ? to : r])) } } : t)),
});

/** A value at full precision, as it could be typed. */
const typedValue = (h: Held) => {
  if (!isNumber(h)) return h.words !== undefined ? `"${h.words}"` : String(h.truth);
  const w = written(h);
  return `${Number(w.n.toPrecision(12))}${w.unit ? ` ${w.unit}` : ''}`;
};

/**
 * Keeps the last value of something that's gone. On its own it turns into
 * writing. In a formula, only that part stops: {v - w} becomes {[v] - w}, so
 * w goes on.
 */
export const letGo = (page: Page, gone: Ref): Page => {
  let cur = page;
  for (const t of [...page.tokens].sort((a, b) => b.at - a.at)) {
    const l = t.link;
    if (!l?.off || t.mode !== 'link' || !Object.values(l.refs).some((r) => isGone(r, gone))) continue;
    let rest = false;
    let kept: PadLink | null = null;
    try {
      const expr = exprOf(l, knownFrom({ offers: [], own: [] }, l.refs));
      const names = namesIn(expr, false);
      const lost = names.filter((n) => l.refs[n.key] && isGone(l.refs[n.key], gone));
      rest = names.some((n) => !lost.includes(n) && l.refs[n.key]);
      let src = l.src;
      for (const n of [...lost].sort((a, b) => b.at - a.at)) src = `${src.slice(0, n.at)}[${n.key}]${src.slice(n.end)}`;
      const snaps: Record<string, Snap> = { ...l.snaps };
      for (const n of lost) snaps[n.key.replace(/\s+/g, '')] ??= { held: l.refs[n.key].held ?? heldFrom(l.refs[n.key]), at: l.at };
      kept = { ...l, src, snaps, off: l.off.filter((x) => x !== gone.from) };
      if (!kept.off!.length) delete kept.off;
      if (kept.def?.fn) kept.def = { ...kept.def, fn: { ...kept.def.fn, body: src.slice(src.indexOf('=') + 1).trim(), snaps } };
    } catch {
      /* can't be read any more: its value is what's left */
    }
    if (kept && (rest || l.def?.fn)) cur = swap(cur, t, kept);
    else if (l.def && l.held) cur = swap(cur, t, { src: `${l.def.name}=${typedValue(l.held)}`, live: false, say: l.say, at: l.at, refs: {}, held: l.held, def: l.def });
    else cur = replaceAt(cur.text, cur.tokens, t.at, t.text.length, l.say);
  }
  return cur;
};

/** Every finished expression in a stretch of the page (something just pasted) that can go in without asking anything. */
export function readyIn(page: Page, from: number, to: number, around: Around, now: number): Span[] {
  return spansIn(page.text, page.tokens, from, to).filter((s) => {
    const p = s.closed ? peek(srcOf(page.text, s), howOf(s), page, { ...around, at: s.start }, now) : null;
    return p?.is === 'ok' && p.linked;
  });
}
/** Puts them all in, in order, so a name can be used right after it's made. */
export function putAll(page: Page, spans: Span[], around: Around, now: number): Page {
  let cur = page;
  let moved = 0;
  for (const s of spans) {
    const span = { ...s, start: s.start + moved, end: s.end + moved };
    const p = peek(srcOf(cur.text, span), howOf(s), cur, { offers: around.offers, own: ownNames(cur.tokens), at: span.start }, now);
    if (p.is !== 'ok') continue;
    const next = putIn(cur, span, p, now).page;
    moved += next.text.length - cur.text.length;
    cur = next;
  }
  return cur;
}

/** The page as it was typed, brackets and all: what tells a real edit from a live number moving. */
export function asTyped(page0: Page): string {
  const page = carry(page0);
  let out = page.text;
  for (const t of [...validTokens(page.text, page.tokens)].sort((a, b) => b.at - a.at)) {
    if (!t.link) continue;
    const l = t.link;
    out = out.slice(0, t.at) + typedAs(l) + (l.live ? '' : `@${l.at}`) + (l.snaps ? Object.values(l.snaps).map((s) => `@${s.at}`).join('') : '') + out.slice(t.at + t.text.length);
  }
  return out;
}

/**
 * A page's results at full precision and without their signs, for the values
 * it shares. Definitions are left out: they're shared by id (see `sharesOf`).
 * So is anything that's only a last value.
 */
export function forSharing(page: Page): string {
  let out = page.text;
  for (const t of [...validTokens(page.text, page.tokens)].sort((a, b) => b.at - a.at)) {
    if (t.mode !== 'link' || !t.link) continue;
    out = out.slice(0, t.at) + (fresh(t.link) && !t.link.def ? typedValue(t.link.held!) : '') + out.slice(t.at + t.text.length);
  }
  return out;
}
/** A number that's right now, not one left from before something broke. */
export const fresh = (l: PadLink) => isNumber(l.held) && l.bad === undefined && !l.off;

/** The windows a result was worked out from, through this note's own names too. */
export function comesFrom(l: PadLink, tokens: PadToken[], seen = new Set<string>()): string[] {
  const defs = definers(tokens);
  return [...new Set(Object.values(l.refs).flatMap((r) => {
    if (r.from !== 'note') return [r.from];
    if (seen.has(r.key)) return [];
    seen.add(r.key);
    const d = defs.get(r.key);
    return d?.link ? comesFrom(d.link, tokens, seen) : [];
  }))];
}

/**
 * A page from before the brackets. Its numbers standing for names become links,
 * and so do the letters that were lit up, still showing as letters.
 */
export function upgrade(page: Page, offers: PadOffer[], now: number): Page {
  const names = linkedNames(offers);
  const around: Around = { offers, own: [] };
  let cur: Page = { text: page.text, tokens: page.tokens.filter((t) => t.mode === 'link' || t.mode === 'draft') };
  for (const p of padPieces(page.text, page.tokens, names).reverse()) {
    if (p.kind === 'link' || p.kind === 'draft' || p.kind === 'once') continue;
    if (p.kind === 'faded') {
      const symbol = p.name!;
      if (page.tokens.find((t) => t.at === p.at)?.kept) continue;
      const link: PadLink = { src: symbol, live: true, say: p.text, at: now, off: ['?'], refs: { [symbol]: { from: '?', key: symbol, title: 'a window that’s gone', symbol, label: symbol, value: Number.parseFloat(p.text.replace('−', '-')) } } };
      cur = { ...cur, tokens: validTokens(cur.text, [...cur.tokens, { at: p.at, text: p.text, name: symbol, mode: 'link', link }]) };
    } else if (p.offer) {
      const symbol = p.offer.symbol!;
      const got = putOffer(cur, p.at, p.text.length, symbol, p.offer, true, around, now);
      if (!got) continue;
      const t = got.page.tokens.find((x) => x.at === p.at)!;
      cur = p.kind === 'value' ? got.page : flip(got.page, t);
    }
  }
  return cur;
}

export type { Held, Ref, Snap };
