import { isNone, parseUnit, type Dim, type Unit } from './units.js';
import { wordTable } from '../../state/wordTable';

/**
 * The unit to give an answer in when none was asked for: the units the givens
 * were typed in, not SI. r = 3 cm gives an area in cm², not 0.00283 m²; a
 * distance in km and a time in h give a speed in km/h. Returns null (so the
 * answer stays in SI) when the givens' units don't agree or it would be odd:
 *
 * - A given with exactly the answer's kind of unit (all in the same unit) wins:
 *   v₀ = 72 km/h gives v in km/h.
 * - Otherwise the answer is built from the givens' lengths, times and masses, if
 *   each is typed in one unit only (cm and mm together: SI). Mass mixed with
 *   length or time (g·cm²/s²) stays SI, where it has a name (J, N).
 * - Givens with named units (N, J, W…) or no SI-shaped answer: SI.
 */
const LENGTH = 0;
const MASS = 1;
const TIME = 2;
const SI_ATOM = ['m', 'kg', 's'];

/** Speeds with their own names, read as the length and time they're made of. */
const COMPOUND = wordTable<string[]>({ mph: ['mi', 'h'], kph: ['km', 'h'], kmh: ['km', 'h'], fps: ['ft', 's'] });

const atomKind = (d: Dim): number | null => {
  const nonzero = d.map((x, i) => [x, i] as const).filter(([x]) => x !== 0);
  if (nonzero.length !== 1 || nonzero[0][0] !== 1) return null;
  const i = nonzero[0][1];
  return i === LENGTH || i === MASS || i === TIME ? i : null;
};

export function naturalUnit(dim: Dim, givens: Unit[]): Unit | null {
  if (isNone(dim)) return null;
  const typed = givens.filter((u) => u.offset === undefined && !u.angle && !isNone(u.dim));
  if (typed.length === 0) return null;

  // 1. A given of the same kind, all in one unit.
  const same = typed.filter((u) => u.dim.every((x, i) => Math.abs(x - dim[i]) < 1e-9));
  if (same.length > 0) {
    const labels = new Set(same.map((u) => u.label));
    return labels.size === 1 ? same[0] : null;
  }

  // 2. Built from the givens' lengths, masses and times.
  if (dim.some((x, i) => x !== 0 && i !== LENGTH && i !== MASS && i !== TIME)) return null;
  if (dim.some((x) => !Number.isInteger(x))) return null;
  if (dim[MASS] !== 0 && (dim[LENGTH] !== 0 || dim[TIME] !== 0)) return null;
  const atoms: Set<string>[] = [new Set(), new Set(), new Set()];
  for (const u of typed) {
    for (const word of (u.label.match(/[A-Za-zµμ]+/g) ?? []).flatMap((w) => COMPOUND[w] ?? [w])) {
      let w: Unit;
      try {
        w = parseUnit(word);
      } catch {
        return null;
      }
      const kind = atomKind(w.dim);
      // A named unit (N, J, Hz…): the answer may well be one too, so leave it in SI.
      if (kind === null) return null;
      atoms[kind].add(word);
    }
  }
  const pick: string[] = [];
  for (const i of [LENGTH, MASS, TIME]) {
    if (dim[i] === 0) continue;
    if (atoms[i].size > 1) return null;
    pick[i] = atoms[i].size === 1 ? [...atoms[i]][0] : SI_ATOM[i];
  }
  if (pick.every((a, i) => a === undefined || a === SI_ATOM[i])) return null;
  const part = (i: number, p: number) => `${pick[i]}${p > 1 ? `^${p}` : ''}`;
  const top = [LENGTH, MASS, TIME].filter((i) => dim[i] > 0).map((i) => part(i, dim[i]));
  const bottom = [LENGTH, MASS, TIME].filter((i) => dim[i] < 0).map((i) => part(i, -dim[i]));
  if (top.length === 0) return null; // 1/s: Hz in SI reads better than 1/min.
  try {
    return parseUnit(`${top.join(' ')}${bottom.length ? `/${bottom.join(' ')}` : ''}`);
  } catch {
    return null;
  }
}
