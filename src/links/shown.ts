import type { NamedOffer } from './linkedNames';

/** Four significant figures, no float dust, a plain minus a field can read. A mass or a charge can really be that small. */
export const fieldNumber = (n: number, tiny = false) => {
  const r = Math.abs(n) < 1e-12 && !tiny ? 0 : Number(n.toPrecision(4));
  return Math.abs(r) >= 1e6 || (Math.abs(r) < 1e-4 && r !== 0) ? r.toExponential().replace('e+', 'e') : String(r);
};

/** A value the way a student writes it: 105°, 12 m/s, 2.5. */
export function shownValue(o: Pick<NamedOffer, 'value' | 'unit'>): string {
  const n = fieldNumber(o.value).replace('-', '−');
  if (!o.unit) return n;
  return o.unit === '°' ? `${n}°` : `${n} ${o.unit.replace('^2', '²').replace('^3', '³')}`;
}
