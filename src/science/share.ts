import type { WindowType } from '../state/types';
import { setsFor, substance } from '../links/sets';
import type { Thing } from '../links/things';
import { analyze } from './chem/analyze';
import { atomCount, parseFormula } from './chem/formula';
import { ionFacts } from './bohr';
import { findElement } from './elements';

/**
 * What the Periodic table, Atom model and Bonding take from linked windows.
 * They aren't solvers, so instead of boxes to fill, an element or a formula
 * sets what they show.
 */
const CHEM = ['periodicTable', 'atomModel', 'bonding'] as const;
export type ChemWindow = (typeof CHEM)[number];
export const isChemWindow = (type: WindowType): type is ChemWindow => (CHEM as readonly WindowType[]).includes(type);

export interface ChemOffer {
  key: string;
  /** "Fe³⁺", "H₂O". */
  say: string;
  data: Record<string, unknown>;
}

function dataFor(type: ChemWindow, formula: string, charge: number): Record<string, unknown> | null {
  const r = parseFormula(formula);
  if (!r.ok) return null;
  if (type === 'bonding') return analyze(r.formula.text).kind === 'error' ? null : { input: r.formula.text, charge: undefined };
  if (type === 'periodicTable') return atomCount(r.formula) > 1 ? { q: r.formula.text, selected: r.formula.parts.map((p) => p.el.z), highlight: [] } : { q: '', selected: [r.formula.parts[0].el.z] };
  const el = findElement(formula);
  return el && ionFacts(el.z, charge) ? { z: el.z, charge } : null;
}

/** The elements and formulas these things could show in this window, up to four. A reaction gives each one in it. */
export function chemOffers(type: ChemWindow, things: Thing[]): ChemOffer[] {
  const each = things.flatMap((t): Thing[] => (t.kind === 'reaction' ? t.formulas.map((f) => substance(f, 0, { key: `${t.key}:${f}` })) : t.kind === 'substance' ? [{ ...t, mol: undefined }] : []));
  return setsFor(type, each).flatMap((s) => {
    const data = dataFor(type, s.inputs.f, Number(s.inputs.charge ?? 0));
    return data ? [{ key: s.key, say: s.say, data }] : [];
  }).slice(0, 4);
}
