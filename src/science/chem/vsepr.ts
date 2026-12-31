import type { Element } from '../elements';
import { domainsOf, type Lewis } from './lewis';

/**
 * Molecule shapes (VSEPR): electron domains around an atom (its bonds, a
 * double or triple bond counting once, and its lone pairs) spread as far
 * apart as they can. The domains set the shape; only the atoms are seen.
 * Also places every atom in 3D, for the ball-and-stick model.
 */

export type Vec = [number, number, number];

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec): Vec => scale(a, 1 / (len(a) || 1));

/** Rotates v about the unit axis k by angle t (Rodrigues). */
function rotate(v: Vec, k: Vec, t: number): Vec {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/** The rotation that turns unit vector a onto unit vector b, applied to v. */
function turnOnto(v: Vec, a: Vec, b: Vec): Vec {
  const axis = cross(a, b);
  const s = len(axis);
  const c = dot(a, b);
  if (s < 1e-9) {
    if (c > 0) return v;
    // Opposite: a half turn about any axis at right angles to a.
    const perp = unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
    return rotate(v, perp, Math.PI);
  }
  return rotate(v, scale(axis, 1 / s), Math.atan2(s, c));
}

const R3 = Math.sqrt(3) / 2;
/**
 * Where the domains point, for 1–7 domains. Lone pairs take the first slots
 * (the ones VSEPR gives them: equatorial for 5, opposite each other for 6, an end for 7),
 * bonds the rest.
 */
const TEMPLATES: Record<number, Vec[]> = {
  1: [[1, 0, 0]],
  2: [
    [1, 0, 0],
    [-1, 0, 0],
  ],
  3: [
    [1, 0, 0],
    [-0.5, R3, 0],
    [-0.5, -R3, 0],
  ],
  4: [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ].map((v) => unit(v as Vec)),
  5: [
    [1, 0, 0],
    [-0.5, R3, 0],
    [-0.5, -R3, 0],
    [0, 0, 1],
    [0, 0, -1],
  ],
  6: [
    [0, 0, 1],
    [0, 0, -1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ],
  // Pentagonal bipyramid: the two ends first (a lone pair takes one, as in XeF₆), then five around the middle.
  7: [
    [0, 0, 1],
    [0, 0, -1],
    ...[0, 1, 2, 3, 4].map((k) => [Math.cos((2 * Math.PI * k) / 5), Math.sin((2 * Math.PI * k) / 5), 0] as Vec),
  ],
};

interface ShapeInfo {
  name: string;
  angle: string;
}

/** Shape names by [domains][lone pairs]. */
const SHAPES: Record<number, Record<number, ShapeInfo>> = {
  1: { 0: { name: 'linear', angle: '' } },
  2: { 0: { name: 'linear', angle: '180°' } },
  3: { 0: { name: 'trigonal planar', angle: '120°' }, 1: { name: 'bent', angle: 'a little under 120°' } },
  4: {
    0: { name: 'tetrahedral', angle: '109.5°' },
    1: { name: 'trigonal pyramidal', angle: 'about 107° (the lone pair pushes the bonds together)' },
    2: { name: 'bent', angle: 'about 104.5° (two lone pairs push the bonds together)' },
  },
  5: {
    0: { name: 'trigonal bipyramidal', angle: '90° and 120°' },
    1: { name: 'seesaw', angle: 'about 90° and under 120°' },
    2: { name: 'T-shaped', angle: 'about 90°' },
    3: { name: 'linear', angle: '180°' },
  },
  6: {
    0: { name: 'octahedral', angle: '90°' },
    1: { name: 'square pyramidal', angle: 'about 90°' },
    2: { name: 'square planar', angle: '90°' },
  },
  7: {
    0: { name: 'pentagonal bipyramidal', angle: '72° and 90°' },
    1: { name: 'pentagonal pyramidal', angle: 'about 72° and 90° (the real XeF₆ twists into a distorted octahedron)' },
  },
};

export interface AtomShape {
  atom: number;
  /** Bonded atoms and lone pairs: electron domains. */
  domains: number;
  bonded: number;
  lonePairs: number;
  /** The arrangement of the domains (tetrahedral for water), and the shape of the atoms (bent). */
  electronGeometry: string;
  name: string;
  angle: string;
}

export interface Geometry {
  /** One position per atom, in ångström-ish units. */
  positions: Vec[];
  /** Directions of each atom's lone pairs. */
  lonePairs: Vec[][];
  /** Every atom with two or more neighbours. */
  shapes: AtomShape[];
  /** In a sentence: "bent", or "each C tetrahedral; O bent". */
  summary: string;
}

/** Rough covalent radii (Å), so bond lengths look right next to each other. */
const RADIUS: Record<string, number> = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Se: 1.2, Br: 1.2, Kr: 1.16, I: 1.39, Xe: 1.4, As: 1.19, Ge: 1.2, Te: 1.38 };
export const radiusOf = (el: Element) => RADIUS[el.symbol] ?? 0.6 + el.period * 0.15;

export function shapeOf(domains: number, lonePairs: number): ShapeInfo {
  return SHAPES[domains]?.[lonePairs] ?? { name: `${domains} domains`, angle: '' };
}

/** One electron on its own, the way N in NO₂ has. */
export const single = (l: Lewis, i: number) => l.atoms[i].lone === 1;

export function geometryOf(l: Lewis): Geometry {
  const n = l.atoms.length;
  const dom = l.atoms.map((_, i) => domainsOf(l, i));
  const positions: (Vec | null)[] = new Array(n).fill(null);
  const lonePairs: Vec[][] = l.atoms.map(() => []);
  // Start from the most connected atom (the centre), at the origin.
  const root = dom.reduce((best, d, i) => (d.bonded.length > dom[best].bonded.length ? i : best), 0);
  positions[root] = [0, 0, 0];

  /** Places atom i's neighbours (all but `from`) and lone pairs, its template turned so one bond points back at `from`. */
  const place = (i: number, from: number | null) => {
    const { bonded, lonePairs: lp } = dom[i];
    const total = bonded.length + lp;
    if (!total) return;
    const tpl = TEMPLATES[Math.min(7, total)] ?? TEMPLATES[7];
    const lpSlots = tpl.slice(0, lp);
    const bondSlots = tpl.slice(lp);
    const kids = bonded.filter((j) => j !== from);
    const here = positions[i]!;
    let dirs: Vec[];
    let lpDirs: Vec[];
    if (from === null) {
      dirs = bondSlots;
      lpDirs = lpSlots;
    } else {
      // One bond slot points back along the bond; try twists about it and keep the one that crowds least (staggered chains).
      const back = unit(sub(positions[from]!, here));
      const turned = tpl.map((v) => turnOnto(v, bondSlots[0], back));
      const placed = positions.flatMap((p, j) => (p && j !== i ? [p] : []));
      let best: Vec[] = turned;
      let bestRoom = -Infinity;
      for (let k = 0; k < 24; k++) {
        const t = (k / 24) * Math.PI * 2;
        const tw = turned.map((v) => rotate(v, back, t));
        const tips = tw.slice(lp + 1).map((v) => add(here, scale(v, 1.2)));
        const room = tips.length ? Math.min(...tips.flatMap((p) => placed.map((q) => len(sub(p, q))))) : 0;
        if (room > bestRoom + 1e-6) {
          bestRoom = room;
          best = tw;
        }
      }
      lpDirs = best.slice(0, lp);
      dirs = best.slice(lp + 1);
    }
    lonePairs[i] = lpDirs;
    kids.forEach((j, k) => {
      const d = dirs[k] ?? unit([Math.cos(k), Math.sin(k), 0.3]);
      positions[j] = add(here, scale(d, radiusOf(l.atoms[i].el) + radiusOf(l.atoms[j].el)));
    });
    kids.forEach((j) => place(j, i));
  };
  place(root, null);

  const shapes: AtomShape[] = dom.flatMap((d, i) => {
    if (d.bonded.length < 2) return [];
    const total = d.bonded.length + d.lonePairs;
    const s = shapeOf(total, d.lonePairs);
    return [{ atom: i, domains: total, bonded: d.bonded.length, lonePairs: d.lonePairs, electronGeometry: shapeOf(total, 0).name, name: s.name, angle: single(l, i) && total === 3 ? 'about 134° (a single electron pushes less than a pair, so the bonds open wider)' : s.angle }];
  });
  let summary: string;
  if (n === 2) summary = 'linear (two atoms always make a straight line)';
  else if (shapes.length === 1) summary = shapes[0].name;
  else {
    // Group atoms of the same kind with the same shape: "each C tetrahedral; O bent".
    const groups = new Map<string, number>();
    for (const s of shapes) {
      const key = `${l.atoms[s.atom].el.symbol}|${s.name}`;
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    summary = [...groups].map(([key, count]) => {
      const [sym, name] = key.split('|');
      return `${count > 1 ? `each ${sym}` : sym} ${name}`;
    }).join('; ');
  }
  return { positions: positions.map((p) => p ?? [0, 0, 0]), lonePairs, shapes, summary };
}
