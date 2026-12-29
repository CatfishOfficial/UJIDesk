import type { Quantity } from './types';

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
