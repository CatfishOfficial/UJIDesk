import { grouped } from '../../components/ui/MathView';
import { n, np, type KitField } from '../kit';

/** Small shared pieces for the biology and earth subjects. */

/** Four figures. */
export const s4 = (v: number) => Number(v.toPrecision(4));
/** = when four figures say it all, ≈ when they don't. */
export const rel = (v: number) => (Math.abs(s4(v) - v) <= 1e-9 * Math.abs(v) ? '=' : '≈');
/** A number for reading in a sentence: 12,400. */
export const say = (v: number, sig = 4) => grouped(np(Number(v.toPrecision(sig))));
/** A number with its unit, in the working: 12.4 "km". */
export const wu = (v: number, unit: string) => `${n(s4(v))} "${unit}"`;
export const N = (key: string, label: string, suffix?: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, suffix, optional, placeholder });
export type Choice = Extract<KitField, { kind: 'choice' }>;
export const choice = (key: `c_${string}`, label: string, options: Record<string, string>): Choice => ({ kind: 'choice', key, label, options: Object.entries(options).map(([id, l]) => ({ id, label: l })) });
