import type { Series } from './types';

/** Turns a number into graph text that reads cleanly: no float dust, no "+ -". */
export function num(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const r = Number(n.toPrecision(6));
  const s = Math.abs(r) < 1e-12 ? '0' : String(r);
  // Scientific notation the graph reads as a product.
  return s.includes('e') ? `(${s.replace(/e\+?(-?\d+)/, ' * 10^($1)')})` : s;
}

/** a + b·t + c·t², written simply (terms that are zero are left out). */
export function poly(c0: number, c1 = 0, c2 = 0): string {
  const terms: string[] = [];
  const add = (c: number, tail: string) => {
    if (Math.abs(c) < 1e-12) return;
    const sign = c < 0 ? '-' : '+';
    const mag = Math.abs(c);
    const body = tail ? (Math.abs(mag - 1) < 1e-12 ? tail : `${num(mag)} ${tail}`) : num(mag);
    terms.push(terms.length ? ` ${sign} ${body}` : `${c < 0 ? '-' : ''}${body}`);
  };
  add(c0, '');
  add(c1, 't');
  add(c2, 't^2');
  return terms.join('') || '0';
}

/**
 * A series with its range worked out by sampling `f`, so a graph can frame it.
 * `expr` must say the same thing as `f` in graph syntax.
 */
export function makeSeries(s: Omit<Series, 'range'>, f: (t: number) => number, samples = 96): Series {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i <= samples; i++) {
    const v = f(s.tmin + ((s.tmax - s.tmin) * i) / samples);
    if (!Number.isFinite(v)) continue;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return { ...s, range: Number.isFinite(lo) ? [lo, hi] : undefined };
}
