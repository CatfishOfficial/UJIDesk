import type { Quantity } from './types';
import { toPlain } from '../math/markup';

const NUM = String.raw`[-−]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?(?:\s*/\s*\d+(?:\.\d*)?)?`;
const PART = new RegExp(String.raw`^\s*(?:m(?=∠))?(∠[A-Z]{1,3}|[A-Za-zθα-ω][A-Za-z0-9_₀-₉']{0,5})\s*=\s*(${NUM})\s*([A-Za-z°/²³^·]*)\s*$`);
const BARE = new RegExp(String.raw`^\s*(${NUM})\s*([A-Za-z°/²³^·]*)\s*$`);

const value = (s: string) => {
  const t = s.replace('−', '-').replace(/\s+/g, '');
  const [a, b] = t.split('/');
  const n = b === undefined ? Number(a) : Number(a) / Number(b);
  return Number.isFinite(n) ? n : null;
};

/**
 * Numbers a student could reuse, read from a plain answer: "x = 3, y = −2"
 * gives x and y, "12.5 cm" gives one answer. Anything else gives none.
 */
export function quantitiesFromAnswer(text: string): Quantity[] {
  const out: Quantity[] = [];
  const parts = text.split(/,\s*|;\s*|\s+and\s+|\s+or\s+/);
  for (const p of parts) {
    const m = PART.exec(p);
    if (!m) continue;
    const v = value(m[2]);
    if (v === null) continue;
    // Two roots of x: x₁ and x₂.
    const same = out.filter((q) => q.key === m[1] || q.key.startsWith(`${m[1]}`) && /^\d+$/.test(q.key.slice(m[1].length)));
    if (same.length === 1 && same[0].key === m[1]) Object.assign(same[0], { key: `${m[1]}1`, label: `${m[1]}₁`, symbol: `${m[1]}₁` });
    const key = same.length ? `${m[1]}${same.length + 1}` : m[1];
    const label = same.length ? `${m[1]}${'₀₁₂₃₄₅₆₇₈₉'[same.length + 1] ?? same.length + 1}` : m[1];
    out.push({ key, label, symbol: same.length ? label : m[1], value: v, unit: m[3] || undefined });
  }
  if (out.length) return out;
  const b = BARE.exec(text);
  const v = b && value(b[1]);
  return v === null || v === undefined ? [] : [{ key: 'answer', label: 'Answer', value: v, unit: b![2] || undefined }];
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
    const symbol = k.replace(/\d/, (d) => SUB[+d]);
    const q = { key: k, label: symbol, symbol, value: n, unit };
    if (!has(q)) out.push(q);
  }
  return out;
}

/**
 * Values written on a scratchpad: any line (or comma-separated part of one)
 * that ends in "name = number", like "r = 5 cm" or "so m = 2.5".
 */
export function quantitiesFromNotes(text: string): Quantity[] {
  const out = new Map<string, Quantity>();
  const end = new RegExp(String.raw`(?:^|[\s(])(∠?[A-Za-zθα-ω][A-Za-z0-9_₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜ']{0,5})\s*=\s*(${NUM})\s*([A-Za-z°/²³^·]*)\s*$`);
  for (const line of text.split('\n')) {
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
