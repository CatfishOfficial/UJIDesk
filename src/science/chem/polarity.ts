import { enOf } from './atoms';
import type { Lewis } from './lewis';
import { len, type Geometry, type Vec } from './vsepr';

/**
 * Polarity: each bond's electrons sit closer to the more electronegative atom
 * (a bond dipole, pointing at it, as big as the difference). Add the dipoles
 * up as arrows: if they cancel, the molecule is nonpolar, even with polar bonds.
 */

/** Under this difference a bond counts as nonpolar (the usual classroom cut-off). */
export const NONPOLAR_BOND = 0.4;
const CANCEL = 0.1;

export interface BondDipole {
  bond: number;
  /** From the less to the more electronegative atom; zero for a nonpolar bond. */
  from: number;
  to: number;
  deltaEN: number;
  kind: 'nonpolar' | 'polar';
}

export interface Polarity {
  polar: boolean;
  dipoles: BondDipole[];
  /** The sum of the bond dipoles, pointing to the negative end. */
  net: Vec;
  reason: string;
}

export function polarityOf(l: Lewis, g: Geometry): Polarity {
  const dipoles: BondDipole[] = l.bonds.map((b, k) => {
    const ea = enOf(l.atoms[b.a].el) ?? 2.5;
    const eb = enOf(l.atoms[b.b].el) ?? 2.5;
    const d = Math.round(Math.abs(ea - eb) * 100) / 100;
    const [from, to] = ea <= eb ? [b.a, b.b] : [b.b, b.a];
    return { bond: k, from, to, deltaEN: d, kind: d < NONPOLAR_BOND ? 'nonpolar' : 'polar' };
  });
  const net: Vec = [0, 0, 0];
  for (const d of dipoles) {
    if (d.kind === 'nonpolar') continue;
    const p = g.positions[d.from];
    const q = g.positions[d.to];
    const v: Vec = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const k = d.deltaEN / (len(v) || 1);
    net[0] += v[0] * k;
    net[1] += v[1] * k;
    net[2] += v[2] * k;
  }
  const size = len(net);
  const anyPolar = dipoles.some((d) => d.kind === 'polar');
  const polar = anyPolar && size >= CANCEL;
  const shape = g.summary.split(' (')[0];
  const reason = !anyPolar
    ? `Every bond is nonpolar (electronegativities differ by less than ${NONPOLAR_BOND}), so the molecule is nonpolar.`
    : polar
      ? l.atoms.length === 2
        ? 'Its one bond is polar, so the molecule is polar: one end is slightly negative.'
        : `The bonds are polar and the shape (${shape}) is lopsided, so their pulls don’t cancel: polar.`
      : `The bonds are polar, but the shape (${shape}) is symmetric, so their pulls cancel out: nonpolar.`;
  return { polar, dipoles, net, reason };
}
