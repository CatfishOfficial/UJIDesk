import { findElement, type Element } from '../elements';
import { isMetal, usualBonds } from './atoms';
import { formulaCalled, knownName, molecularName, suggest, type Known } from './compounds';
import { atomCount, composition, formulaOf, molarMass, parseFormula, subscript, type Formula } from './formula';
import { ionicCompound, isIonicPair, type IonicResult } from './ionic';
import { lewisOf, type Lewis } from './lewis';
import { formulaFor, nameOf } from './nomenclature';
import { polarityOf, type Polarity } from './polarity';
import { geometryOf, type Geometry } from './vsepr';

/**
 * One entry point for the bonding tool and the terminal: a formula (H2O,
 * NaCl) or some elements (Na, Cl) in, everything worth showing out.
 */

interface Facts {
  formula: Formula;
  pretty: string;
  name: string | null;
  mass: number;
  composition: ReturnType<typeof composition>;
}

export type Analysis =
  | ({ kind: 'ionic'; ionic: IonicResult } & Facts)
  | ({ kind: 'covalent'; lewis: Lewis; geometry: Geometry; polarity: Polarity } & Facts)
  | ({ kind: 'facts'; bond: 'ionic' | 'covalent' | 'metallic'; why: string } & Facts)
  | { kind: 'elements'; elements: Element[]; suggestions: Known[]; guess: string | null }
  | { kind: 'error'; message: string };

const DIATOMIC = new Set(['H', 'N', 'O', 'F', 'Cl', 'Br', 'I']);

/** "Na, Cl", "C + H + O", "sodium and chlorine": the elements, or null if any word isn't one. */
export function readElements(raw: string): Element[] | null {
  const words = raw
    .split(/\s*(?:,|\+|&|\band\b|\s)\s*/i)
    .map((w) => w.trim())
    .filter(Boolean);
  if (!words.length) return null;
  const els = words.map((w) => findElement(w));
  if (els.some((e) => !e)) return null;
  return [...new Set(els as Element[])];
}

/** The compound to show first for some picked elements: the familiar one, or the one the usual charges or bonds give. */
export function guessFor(els: Element[], charge?: number): string | null {
  const known = suggest(els)[0];
  if (els.length === 1) return DIATOMIC.has(els[0].symbol) ? `${els[0].symbol}2` : null;
  if (els.length === 2 && isIonicPair(els[0], els[1])) {
    const r = ionicCompound(els[0], els[1], { charge });
    if (!('error' in r)) return r.formula;
  }
  if (known) return known.formula;
  if (els.length === 2 && !els.some(isMetal)) {
    // The less electronegative atom in the middle, with as many of the other as it has bonds: C + Cl → CCl4.
    const [a, b] = els[0].z === 1 ? [els[1], els[0]] : els[1].z === 1 ? [els[0], els[1]] : [...els].sort((x, y) => (x.group ?? 0) - (y.group ?? 0));
    const n = usualBonds(a) / usualBonds(b);
    if (Number.isInteger(n) && n >= 1) return formulaOf([
      [a, 1],
      [b, n],
    ]);
  }
  return null;
}

function facts(f: Formula): Facts {
  return { formula: f, pretty: subscript(f.text), name: knownName(f) ?? nameOf(f.text), mass: molarMass(f), composition: composition(f) };
}

export function analyze(input: string, opts: { charge?: number } = {}): Analysis {
  const raw = input.trim();
  if (!raw) return { kind: 'error', message: 'Type a formula or a name, like H2O or calcium phosphate, or some elements, like Na, Cl.' };
  // A list of elements (commas, "and", "+", or names): suggest what they make.
  if (/[,+&]|\band\b/i.test(raw) || /^[a-z]{3,}(\s+[a-z]{3,})*$/i.test(raw)) {
    const els = readElements(raw);
    if (els) return { kind: 'elements', elements: els, suggestions: suggest(els), guess: guessFor(els, opts.charge) };
  }
  const p = parseFormula(raw);
  if (!p.ok) {
    const one = findElement(raw);
    if (one) return { kind: 'elements', elements: [one], suggestions: suggest([one]), guess: guessFor([one]) };
    // A name: "calcium phosphate", "water".
    const named = formulaCalled(raw) ?? formulaFor(raw);
    if (named) return analyze(named, opts);
    return { kind: 'error', message: p.error };
  }
  const f = p.formula;
  const base = facts(f);
  const metals = f.parts.filter((x) => isMetal(x.el));
  if (f.parts.length === 1 && f.parts[0].n === 1) {
    const el = f.parts[0].el;
    return { kind: 'elements', elements: [el], suggestions: suggest([el]), guess: guessFor([el]) };
  }
  if (metals.length === f.parts.length)
    return { ...base, kind: 'facts', bond: 'metallic', why: 'Metals bond to each other with a shared “sea” of electrons (metallic bonding), not by forming molecules or ions.' };
  if (metals.length) {
    if (f.parts.length === 2) {
      const [a, b] = f.parts;
      const r = ionicCompound(a.el, b.el, { counts: [a.n, b.n] });
      if ('error' in r) return { ...base, kind: 'facts', bond: 'ionic', why: r.error };
      return { ...base, name: base.name ?? r.name, kind: 'ionic', ionic: r };
    }
    return { ...base, kind: 'facts', bond: 'ionic', why: 'It’s ionic, with a polyatomic ion (a group of atoms with a charge, like OH⁻ or CO₃²⁻).' };
  }
  if (/ammonium/.test(base.name ?? ''))
    return { ...base, kind: 'facts', bond: 'ionic', why: 'It’s ionic: the ammonium ion (NH₄⁺) and a negative one.' };
  const lewis = lewisOf(f);
  if ('error' in lewis) return { ...base, name: base.name ?? molecularName(f), kind: 'facts', bond: 'covalent', why: lewis.error };
  const geometry = geometryOf(lewis);
  return { ...base, name: base.name ?? molecularName(f), kind: 'covalent', lewis, geometry, polarity: polarityOf(lewis, geometry) };
}

export { atomCount };
