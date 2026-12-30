import type { ReactNode, RefObject } from 'react';
import { grouped } from '../../components/ui/MathView';
import type { Ctx, PField, TopicOk } from '../../physics/topic';

/** Shared by the science subjects: boxes, constants, and small pieces of pictures. */

export const box = (key: string, label: string, units: string[] | string, more: Partial<PField> = {}): PField => ({ key, name: more.name ?? key, label, units: typeof units === 'string' ? [units] : units, ...more });

/** Constants, as the formula engine reads them. */
export const CONST = {
  k: { name: 'k', value: '8.99e9 N m^2/C^2' },
  eps: { name: 'ε_0', value: '8.85e-12 F/m' },
  mu: { name: 'μ_0', value: '1.2566e-6 T m/A' },
  e: { name: 'e', value: '1.602e-19 C' },
  h: { name: 'h', value: '6.626e-34 J s' },
  c: { name: 'c', value: '3.00e8 m/s' },
  R: { name: 'R', value: '8.314 J/(mol K)' },
  kB: { name: 'k_B', value: '1.381e-23 J/K' },
  me: { name: 'm_e', value: '9.109e-31 kg' },
};

/** A sense check: these boxes can't be 0 (when they're given). */
export const notZero = (...list: [key: string, what: string][]) => (c: Ctx) => {
  for (const [key, what] of list) if (c.find !== key && c.si(key) === 0) return { error: `${what} can’t be 0.`, field: key };
  return null;
};
/** Three figures, with halves rounded up (1.425 → 1.43) even when the computer stores them a hair low. */
export const n3 = (v: number) => (v === 0 ? 0 : Number((v * (1 + 1e-12)).toPrecision(3)));
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** 3 significant figures with a unit, using the everyday prefix (2.5 µC, 340 kV). */
export function eng(v: number, unit: string): string {
  if (!Number.isFinite(v)) return '';
  if (v === 0) return `0 ${unit}`;
  if (unit === 'm' && Math.abs(v) >= 0.01 && Math.abs(v) < 1) return `${String(n3(v * 100)).replace('-', '−')} cm`;
  const P: [number, string][] = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const a = Math.abs(v);
  const hit = P.find(([f]) => a >= f * 0.9995);
  if (!hit || a >= 1e12) return `${sci(v)} ${unit}`;
  return `${String(n3(v / hit[0])).replace('-', '−')} ${hit[1]}${unit}`;
}
/** 1.6 × 10⁻¹⁹ */
export function sci(v: number, sig = 3): string {
  const [m, e] = v.toExponential(sig - 1).split('e');
  return `${m.replace(/\.?0+$/, '').replace('-', '−')} × 10${[...String(Number(e))].map((c) => (c === '-' ? '⁻' : SUP[Number(c)])).join('')}`;
}
export const finite = (...v: (number | undefined)[]): boolean => v.every((x) => x !== undefined && Number.isFinite(x));
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Changes when the numbers do, so an animation starts again. */
export const keyOf = (r: TopicOk) => Object.entries(r.si).map(([k, v]) => `${k}${v.toPrecision(5)}`).join('|') + r.mode.id;

/** The colour of light at a wavelength in nm (a soft grey outside what eyes see). */
export function lightColor(nm: number): string {
  const seg = (a: number, b: number) => (nm - a) / (b - a);
  const [r, g, b] = nm < 380 || nm > 750 ? [0.55, 0.55, 0.6] : nm < 440 ? [1 - seg(380, 440), 0, 1] : nm < 490 ? [0, seg(440, 490), 1] : nm < 510 ? [0, 1, 1 - seg(490, 510)] : nm < 580 ? [seg(510, 580), 1, 0] : nm < 645 ? [1, 1 - seg(580, 645), 0] : [1, 0, 0];
  const dim = nm >= 380 && nm < 420 ? 0.45 + 0.55 * seg(380, 420) : nm > 700 && nm <= 750 ? 0.45 + 0.55 * (1 - seg(700, 750)) : 1;
  return `rgb(${[r, g, b].map((c) => Math.round(255 * (c * dim) ** 0.8)).join(' ')})`;
}
export const colorName = (nm: number) => (nm < 380 ? 'ultraviolet' : nm < 450 ? 'violet' : nm < 495 ? 'blue' : nm < 570 ? 'green' : nm < 590 ? 'yellow' : nm < 620 ? 'orange' : nm <= 750 ? 'red' : 'infrared');

export function Scene({ label, w = 300, h = 170, children, svg, cls = '' }: { label: string; w?: number; h?: number; children: ReactNode; svg?: RefObject<SVGSVGElement>; cls?: string }) {
  return (
    <svg ref={svg} className={`fig sci ${cls}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {children}
    </svg>
  );
}
export function T({ x, y, children, anchor = 'middle', small, found }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; small?: boolean; found?: boolean }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={small ? 'fig-tick-label' : `fig-label kit-point-label ${found ? 'is-found' : ''}`}>
      {typeof children === 'string' ? grouped(children) : children}
    </text>
  );
}
export function Charge({ x, y, q, r = 11, label }: { x: number; y: number; q: number; r?: number; label?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} className="sci-charge" data-sign={q < 0 ? '-' : '+'} />
      <text x={x} y={y + 4.5} textAnchor="middle" className="sci-sign">
        {q < 0 ? '−' : '+'}
      </text>
      {label && <T x={x} y={y - r - 7}>{label}</T>}
    </g>
  );
}
