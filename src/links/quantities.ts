import type { Quantity } from './types';
import { toPlain } from '../math/markup';
import { readNumber } from '../math/surd';
import { linkUnit } from './units';
import type { Pt, Thing } from './things';

const NUM = String.raw`[-−]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?(?:\s*/\s*\d+(?:\.\d*)?)?`;
const NAME = /^\s*(?:m(?=∠))?(∠[A-Z]{1,3}|[A-Za-zθα-ω][A-Za-z0-9_₀-₉']{0,5})\s*$/;
/** What a rate is called (dy/dt), or a function's value: v(2). */
const RATE = /^\s*(d[A-Za-z]{1,2}\/d[a-z]|[a-z]′?\([-−\d.a-z]{1,6}\))\s*$/;
/** A value called by a word, not a letter: "hypotenuse", "short leg", "P(exactly 3)". */
const WORDS = /^\s*([A-Za-z][A-Za-z′' ]{1,22}(?:\([^()=]{1,14}\))?|[A-Z]\([^()=]{1,14}\))\s*$/;
/** Things counted, not units: "7 electrons". */
const COUNTED = /^electrons?$/;

const value = (s: string) => {
  const t = s.replace('−', '-').replace(/\s+/g, '');
  const [a, b] = t.split('/');
  const n = b === undefined ? Number(a) : Number(a) / Number(b);
  return Number.isFinite(n) ? n : null;
};

const BIG = /^\s*([-−]?[\d.]+)\s*×\s*10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*(.*)$/;
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "12.5 cm", "−3/2", "2√13", "9π m²", "4.2 × 10⁷", "30%", "$20.25": the number and its unit, if that's all it is. */
export function amount(text: string): { value: number; unit?: string } | null {
  const t = text.trim().replace(/^\$/, '').replace(/(\d),(?=\d{3})/g, '$1');
  // A point or a list isn't one number.
  if (!t || t.includes(',')) return null;
  const big = BIG.exec(t);
  if (big) {
    const unit = big[3].trim();
    if (unit && !linkUnit(unit)) return null;
    return { value: Number(big[1].replace('−', '-')) * 10 ** Number([...big[2]].map((c) => (c === '⁻' ? '-' : SUPER.indexOf(c))).join('')), unit: unit || undefined };
  }
  const m = /^(.*?[\dπ).])\s*([A-Za-zµ°Ω%][^\d\s=]*(?:\^-?\d)?)$/.exec(t);
  if (m && (linkUnit(m[2]) || COUNTED.test(m[2]))) {
    const v = readNumber(m[1]);
    return v ? { value: v.value, unit: COUNTED.test(m[2]) ? undefined : m[2] } : null;
  }
  const v = value(t) ?? readNumber(t)?.value;
  return v === null || v === undefined ? null : { value: v };
}

/**
 * Numbers a student could reuse, read from a plain answer: "x = 3, y = −2"
 * gives x and y, "12.5 cm" gives one answer. Letters that aren't units ("2i",
 * "9a²b³") make it something else than a number, so those give none.
 */
export function quantitiesFromAnswer(text: string): Quantity[] {
  const out: Quantity[] = [];
  const parts = text.split(/,(?!\d{3}(?!\d))\s*|;\s*|\s+and\s+|\s+or\s+/);
  let last: string | null = null;
  for (const p of parts) {
    // "S = 9π ≈ 28.27": the last way it's written is the number.
    const chain = p.split(/\s*[=≈]\s*/);
    const lhs = chain.length > 1 ? chain[0] : null;
    const symbol: string | null = lhs === null ? last : (NAME.exec(lhs)?.[1] ?? RATE.exec(lhs)?.[1] ?? null);
    const word = lhs !== null && symbol === null ? WORDS.exec(lhs)?.[1].trim() : undefined;
    last = null;
    if (!symbol && !word) continue;
    const a = amount(chain[chain.length - 1]);
    if (!a) continue;
    if (!symbol) {
      const label = word!.charAt(0).toUpperCase() + word!.slice(1);
      if (!out.some((q) => q.label === label)) out.push({ key: word!.toLowerCase(), label, value: a.value, unit: a.unit });
      continue;
    }
    // "θ = 30°, 150°": the next one goes by the same letter.
    last = symbol;
    // Two roots of x: x₁ and x₂.
    const same = out.filter((q) => q.key === symbol || (q.key.startsWith(symbol) && /^\d+$/.test(q.key.slice(symbol.length))));
    if (same.length === 1 && same[0].key === symbol) Object.assign(same[0], { key: `${symbol}1`, label: `${symbol}₁`, symbol: `${symbol}₁` });
    const key = same.length ? `${symbol}${same.length + 1}` : symbol;
    const label = same.length ? `${symbol}${'₀₁₂₃₄₅₆₇₈₉'[same.length + 1] ?? same.length + 1}` : symbol;
    out.push({ key, label, symbol: label, value: a.value, unit: a.unit });
  }
  if (out.length) return out;
  const a = amount(text.replace(/^\s*≈\s*/, ''));
  return a ? [{ key: 'answer', label: 'Answer', value: a.value, unit: a.unit }] : [];
}

const si = (q: Pick<Quantity, 'value' | 'unit'>) => {
  const u = q.unit ? linkUnit(q.unit) : null;
  return u ? q.value * u.factor + (u.offset ?? 0) : q.value;
};
/** The same amount, give or take the rounding in a written answer. */
const alike = (a: Quantity, b: Quantity) => [[si(a), si(b)], [a.value, b.value]].some(([x, y]) => Math.abs(x - y) <= 0.006 * Math.max(Math.abs(x), Math.abs(y)) + 1e-12);

/**
 * What a solved problem shares: the values its solver names, plus any the
 * written answer has that the solver left out. A solver that names none on
 * purpose (an empty list) shares none.
 */
export function sharedQuantities(view: { answer: string; answerPlain: string; details?: { label: string; value: string }[]; quantities?: Quantity[] }, inputs: Record<string, string> = {}): Quantity[] {
  const own = view.quantities;
  if (!own) return quantitiesFromView(view, inputs);
  if (!own.length) return own;
  const extra = quantitiesFromAnswer(view.answerPlain).filter((q) => !own.some((o) => alike(o, q) || o.key === q.key || (!!q.symbol && (o.symbol === q.symbol || o.symbol?.startsWith(q.symbol + '₁')))));
  return extra.length ? [...extra, ...own] : own;
}

/** A value as a student would write it: 3 to 4 significant figures, no float dust. */
export function showValue(q: Pick<Quantity, 'value' | 'unit'>): string {
  const v = Math.abs(q.value) >= 1e6 || (Math.abs(q.value) < 1e-3 && q.value !== 0) ? q.value.toPrecision(3) : String(Number(q.value.toPrecision(4)));
  return q.unit ? `${v} ${q.unit.replace('^2', '²')}` : v;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const NAMED = /^\s*([A-Za-zθα-ω][A-Za-z0-9_₀-₉']{0,3})\s*=/;

/**
 * Everything a solved problem can share, not just its answer: the answer by
 * the name it's written with ("A = 504" shares A even when the plain answer
 * is just "504"), the details under it (P = 108, the vertex), and the plain
 * numbers that were typed in (l = 42 and w = 12, b₁ for b1).
 */
export function quantitiesFromView(view: { answer: string; answerPlain: string; details?: { label: string; value: string }[] }, inputs: Record<string, string> = {}): Quantity[] {
  // "A = 9π ≈ 28.27 m²" shares the decimal.
  const approx = (t: string) => t.replace(/=\s*[^,=≈]*≈\s*/g, '= ');
  let out = quantitiesFromAnswer(approx(view.answerPlain));
  // A plain answer with no names in it ("Area 504, perimeter 108"): read the written one, "A = 504".
  if (!out.length) out = quantitiesFromAnswer(approx(toPlain(view.answer)));
  const named = NAMED.exec(toPlain(view.answer));
  if (out.length === 1 && out[0].key === 'answer' && named) Object.assign(out[0], { key: named[1], label: named[1], symbol: named[1] });
  const has = (q: Pick<Quantity, 'key' | 'symbol'>) => out.some((o) => o.key === q.key || (!!q.symbol && o.symbol === q.symbol));
  for (const d of view.details ?? []) {
    for (const q of quantitiesFromAnswer(approx(toPlain(d.value)))) {
      // A detail with no name of its own ("Vertex: 3") is shared by its label, to insert as a number.
      const one = q.key === 'answer' ? { ...q, key: d.label.toLowerCase(), label: d.label, symbol: undefined } : { ...q, label: `${d.label} (${q.symbol})` };
      if (!has(one)) out.push(one);
    }
  }
  const unit = /^[A-Za-z°]{1,4}$/.test(inputs.unit ?? '') ? inputs.unit : undefined;
  for (const [k, raw] of Object.entries(inputs)) {
    if (!/^[A-Za-z]{1,2}\d?$/.test(k) || !raw?.trim()) continue;
    const n = Number(raw.trim().replace('−', '-'));
    if (!Number.isFinite(n)) continue;
    // In a rates problem, the dx box holds dx/dt. In a slide, dx is just how far.
    const symbol = /^d[A-Za-z]$/.test(k) && view.answerPlain.includes('/dt') ? `${k}/dt` : k.replace(/\d/, (d) => SUB[+d]);
    const q = { key: k, label: symbol, symbol, value: n, unit };
    if (!has(q)) out.push(q);
  }
  return out;
}

/**
 * Values written on a scratchpad: any line (or comma-separated part of one)
 * that ends in "name = number", like "r = 5 cm" or "so m = 2.5".
 */
/** A line of a scratchpad that's a list of numbers: "12, 15, 18" or "times: 2.1 2.3 2.2". */
function listLine(line: string): { name: string; values: number[] } | null {
  const m = /^\s*(?:([A-Za-z][A-Za-z0-9 _()/²³°]{0,24}?)\s*[:=]\s*)?([-−\d.][-−\d.,;\s]*)$/.exec(line);
  if (!m) return null;
  const parts = m[2].split(/\s*[,;]\s*|\s+/).filter(Boolean);
  // With no name, spaces aren't enough: "2 4 6" could be anything.
  if (parts.length < 3 || (!m[1] && !/[,;]/.test(m[2]))) return null;
  const values = parts.map((p) => Number(p.replace('−', '-')));
  return values.every(Number.isFinite) ? { name: m[1]?.trim() ?? '', values } : null;
}

/** The lists written on a scratchpad, for tools that take one. */
export function listsFromNotes(text: string): Thing[] {
  const lists = text.split('\n').flatMap((l) => listLine(l) ?? []);
  return lists.map(({ name, values }, i) => {
    const label = name || (lists.length > 1 ? `List ${i + 1}` : 'List');
    return { kind: 'list', key: `list${i + 1}`, label, cols: [{ name: label, values }] };
  });
}

export function quantitiesFromNotes(text: string): Quantity[] {
  const out = new Map<string, Quantity>();
  const end = new RegExp(String.raw`(?:^|[\s(])(∠?[A-Za-zθα-ω][A-Za-z0-9_₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜ']{0,5})\s*=\s*(${NUM})\s*([A-Za-z°/²³^·]*)\s*$`);
  for (const line of text.split('\n')) {
    // "x = 1, 2, 3" is a list, not x = 1.
    if (listLine(line)) continue;
    for (const part of line.split(/[,;]/)) {
      const m = end.exec(part);
      if (!m) continue;
      const v = value(m[2]);
      // Digits typed after a letter read as subscripts (b1 is b₁), so the calculator can use the name.
      const name = m[1].replace(/(?<=[A-Za-z])(\d)$/, (d) => SUB[+d]);
      // The last value written for a name wins: notes get corrected as they go.
      if (v !== null) out.set(name, { key: name, label: name, symbol: name, value: v, unit: m[3] || undefined });
    }
  }
  return [...out.values()];
}

/** What a graph shares: its sliders (a = 2), fitted values (m and b of a fit) and named numbers (k = 3·2). */
export function graphQuantities(results: { status: string; slider?: { name: string; value: number }; defines?: string; value?: string; regression?: { params: { name: string; value: number }[] } }[]): Quantity[] {
  const out: Quantity[] = [];
  const add = (name: string, v: number, label: string) => {
    if (!Number.isFinite(v) || out.some((q) => q.key === name)) return;
    out.push({ key: name, label, symbol: name, value: v });
  };
  for (const r of results) {
    if (r.status !== 'ok') continue;
    if (r.slider) add(r.slider.name, r.slider.value, `Slider ${r.slider.name}`);
    for (const p of r.regression?.params ?? []) add(p.name, p.value, `Fitted ${p.name}`);
    if (r.defines && r.value) {
      const n = Number(r.value.replace(/^[=≈\s]+/, '').replace('−', '-'));
      add(r.defines, n, r.defines);
    }
  }
  return out;
}

/** The points a graph shares: ones clicked on, then rows that are one point (A = (1, 2)). Rows a linked window drew stay out. */
export function graphPoints(rows: { link?: unknown; label?: string }[], results: { defines?: string; plots: { type: string; x?: unknown; y?: unknown }[] }[], pinned: Pt[]): Thing[] {
  const at: Pt[] = [...pinned];
  const names = pinned.map(() => '');
  results.forEach((r, i) => {
    const [p] = r.plots;
    if (rows[i]?.link || r.plots.length !== 1 || p.type !== 'point' || typeof p.x !== 'number' || typeof p.y !== 'number') return;
    at.push([p.x, p.y]);
    names.push(r.defines ?? rows[i]?.label ?? '');
  });
  return at.length ? [{ kind: 'points', key: 'points', label: 'A point on the graph', at, names }] : [];
}

/** The student's own tables and lists on a graph, as data. Ones a linked window drew stay out. */
export function graphLists(rows: { id: string; text: string; kind?: string; link?: unknown; label?: string; table?: { cols: { name: string; cells: string[] }[] } }[], results: { computed?: Record<number, number[]> }[]): Thing[] {
  const read = (c: string) => { const t = c.trim().replace(/−/g, '-'); return t ? Number(t) : NaN; };
  return rows.flatMap((r, i): Thing[] => {
    if (r.link) return [];
    if (r.kind === 'table') {
      const cols = (r.table?.cols ?? []).map((c, k) => ({ name: prettyName(c.name), symbol: c.name.match(/[A-Za-z]/)?.[0], values: results[i]?.computed?.[k] ?? c.cells.map(read) })).filter((c, k) => k === 0 || c.values.some(Number.isFinite));
      // Only whole rows: one that's half typed isn't a measurement yet.
      const whole = (cols[0]?.values ?? []).map((_, k) => k).filter((k) => cols.every((c) => Number.isFinite(c.values[k])));
      return whole.length > 1 ? [{ kind: 'list', key: `table:${r.id}`, label: r.label || 'A table on the graph', cols: cols.map((c) => ({ ...c, values: whole.map((k) => c.values[k]) })) }] : [];
    }
    const m = /^(?:([A-Za-z]\w*)\s*=)?\s*\[([-−\d.,\s]+)\]$/.exec(r.text.trim());
    const values = m?.[2].split(',').map(read);
    return values && values.length > 1 && values.every(Number.isFinite) ? [{ kind: 'list', key: `list:${r.id}`, label: 'A list on the graph', cols: [{ name: prettyName(m![1] ?? 'List'), values }] }] : [];
  });
}
const prettyName = (n: string) => n.replace(/[{}\s]/g, '').replace(/_(\d+)/, (_, d: string) => [...d].map((c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]).join('')).replace(/_/, '');
