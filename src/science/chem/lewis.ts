import type { Element } from '../elements';
import { canExpand, enOf, fineWithFewer, fullShell, isMetal, valenceElectrons } from './atoms';
import type { Formula } from './formula';

/**
 * Lewis structures for small covalent molecules, worked out the way it's
 * taught: count the valence electrons, join the atoms with single bonds,
 * give the outer atoms full shells, put what's left on the inner atoms, and
 * turn lone pairs into double or triple bonds while an atom is still short.
 *
 * Which atoms join to which isn't given by a formula, so every reasonable
 * skeleton is tried (hydrogen and halogens on the outside; the rest joined
 * every way they can be) and the best one kept: full shells first, then the
 * smallest formal charges, then the least electronegative atoms in the middle.
 */

export interface LAtom {
  el: Element;
  /** Non-bonding electrons: 6 is three lone pairs. Odd only for a radical's single electron. */
  lone: number;
  /** Formal charge: valence − lone − bonds. */
  fc: number;
}

export interface LBond {
  a: number;
  b: number;
  order: number;
}

export interface Lewis {
  atoms: LAtom[];
  bonds: LBond[];
  /** Valence electrons in all. */
  electrons: number;
  /** Another skeleton works as well: the same atoms joined differently (an isomer). */
  isomer: boolean;
  notes: string[];
}

/** How many backbone (non-hydrogen, non-halogen) atoms we join every way: 5 covers C₂H₆O, H₂SO₄. */
const MAX_BACKBONE = 5;
const MAX_ATOMS = 16;
const MAX_CANDIDATES = 40000;

const isOuter = (el: Element) => el.z === 1 || el.group === 17;

/** Every tree on k labelled atoms, as edge lists (Prüfer sequences). */
function trees(k: number): [number, number][][] {
  if (k <= 1) return [[]];
  if (k === 2) return [[[0, 1]]];
  const out: [number, number][][] = [];
  const seq = new Array(k - 2).fill(0);
  const decode = () => {
    const degree = new Array(k).fill(1);
    for (const x of seq) degree[x]++;
    const edges: [number, number][] = [];
    for (const x of seq) {
      const leaf = degree.findIndex((d) => d === 1);
      edges.push([leaf, x]);
      degree[leaf]--;
      degree[x]--;
    }
    const [u, v] = degree.flatMap((d, i) => (d === 1 ? [i] : []));
    edges.push([u, v]);
    return edges;
  };
  for (;;) {
    out.push(decode());
    let i = seq.length - 1;
    while (i >= 0 && seq[i] === k - 1) seq[i--] = 0;
    if (i < 0) return out;
    seq[i]++;
  }
}

/** Every way to share n things among k atoms. */
function shares(n: number, k: number): number[][] {
  if (k === 1) return [[n]];
  const out: number[][] = [];
  for (let first = n; first >= 0; first--) for (const rest of shares(n - first, k - 1)) out.push([first, ...rest]);
  return out;
}

/** The most bonds an atom here may make. */
const maxBonds = (el: Element) => (el.z === 1 ? 1 : canExpand(el) ? 6 : 4);

interface Candidate extends Lewis {
  score: number;
  /** Shells and formal charges only: equal for two isomers. */
  chem: number;
  sig: string;
}

/** Fills one skeleton with electrons, the textbook way, and scores it. */
function build(els: Element[], edges: [number, number][], electrons: number): Candidate | null {
  const n = els.length;
  const bonds: LBond[] = edges.map(([a, b]) => ({ a, b, order: 1 }));
  const lone = new Array(n).fill(0);
  const nbrs: number[][] = els.map(() => []);
  for (const { a, b } of bonds) {
    nbrs[a].push(b);
    nbrs[b].push(a);
  }
  const bondSum = (i: number) => bonds.reduce((t, b) => t + (b.a === i || b.b === i ? b.order : 0), 0);
  const around = (i: number) => lone[i] + 2 * bondSum(i);
  let left = electrons - 2 * bonds.length;
  if (left < 0) return null;
  const en = (i: number) => enOf(els[i]) ?? 2.5;
  const give = (i: number, want: number) => {
    const g = Math.max(0, Math.min(want, left));
    lone[i] += g;
    left -= g;
  };
  const heavy = els.map((_, i) => i).filter((i) => els[i].z !== 1);
  // Outer atoms first (one bond, not hydrogen), most electronegative first; then the inner atoms.
  const outer = heavy.filter((i) => nbrs[i].length <= 1 && n > 1).sort((x, y) => en(y) - en(x));
  const inner = heavy.filter((i) => !outer.includes(i)).sort((x, y) => en(y) - en(x));
  for (const i of outer) give(i, fullShell(els[i]) - around(i));
  for (const i of inner) give(i, fullShell(els[i]) - around(i));
  // Left over (SF₆, XeF₄, I₃⁻…): onto inner atoms that can hold more, least electronegative first.
  if (left > 0) {
    const roomy = [...inner].sort((x, y) => en(x) - en(y)).filter((i) => canExpand(els[i]));
    for (const i of roomy.length ? roomy : inner.length ? inner : heavy) {
      if (left <= 0) break;
      give(i, left);
    }
  }
  // Still short of a full shell: share a neighbour's lone pair as another bond. (A radical's single electron counts as the eighth.)
  const full = (i: number) => fullShell(els[i]) - (lone[i] % 2);
  for (let guard = 0; guard < 12; guard++) {
    const short = heavy.find((i) => around(i) < full(i) && !fineWithFewer(els[i]) && nbrs[i].some((j) => els[j].z !== 1 && lone[j] >= 2));
    if (short === undefined) break;
    const order = (j: number) => bonds.find((b) => (b.a === short && b.b === j) || (b.b === short && b.a === j))!;
    const donor = nbrs[short]
      .filter((j) => els[j].z !== 1 && lone[j] >= 2 && order(j).order < 3)
      .sort((x, y) => lone[y] - lone[x] || order(x).order - order(y).order || en(x) - en(y))[0];
    if (donor === undefined) break;
    lone[donor] -= 2;
    order(donor).order++;
  }
  const atoms: LAtom[] = els.map((el, i) => ({ el, lone: lone[i], fc: (valenceElectrons(el) ?? 0) - lone[i] - bondSum(i) }));
  // Score: full shells first, then small formal charges (negative ones on the more electronegative atoms).
  let chem = 0;
  els.forEach((el, i) => {
    const e = around(i);
    if (el.z === 1 && e !== 2) chem += 1000;
    else if (e < full(i) && !fineWithFewer(el)) chem += 500 * ((full(i) - e) / 2);
    else if (e > 8 && !canExpand(el)) chem += 1000;
    chem += 10 * Math.abs(atoms[i].fc);
    if (atoms[i].fc < 0) chem += 4 - en(i);
    if (atoms[i].fc > 0) chem += en(i) - 1;
    if (e > 8) chem += (e - 8) / 4;
  });
  // O–O links (peroxides) are rare: only when nothing else works (H₂O₂, O₃), not for H₂SO₄.
  chem += 30 * bonds.filter((b) => els[b.a].symbol === 'O' && els[b.b].symbol === 'O').length;
  // Then the least electronegative atoms in the middle.
  const middle = heavy.reduce((t, i) => t + (nbrs[i].length > 1 ? en(i) * 0.2 * (nbrs[i].length - 1) : 0), 0);
  const sig = atoms
    .map((a, i) => `${a.el.symbol}[${nbrs[i].map((j) => `${els[j].symbol}${order(i, j)}`).sort().join(',')}]`)
    .sort()
    .join(' ');
  function order(i: number, j: number) {
    return bonds.find((b) => (b.a === i && b.b === j) || (b.b === i && b.a === j))!.order;
  }
  return { atoms, bonds, electrons, isomer: false, notes: [], score: chem + middle, chem: Math.round(chem * 100) / 100, sig };
}

/** The Lewis structure of a neutral molecule, or why this tool can't draw it. */
export function lewisOf(f: Formula): Lewis | { error: string } {
  const els: Element[] = f.parts.flatMap((p) => new Array(p.n).fill(p.el));
  if (els.length < 2) return { error: 'A molecule needs at least two atoms.' };
  if (els.length > MAX_ATOMS) return { error: `That’s ${els.length} atoms: too many to work out a Lewis structure here (up to ${MAX_ATOMS}).` };
  const metal = els.find(isMetal);
  if (metal) return { error: `${metal.name} is a metal, so it bonds ionically, not by sharing.` };
  const noVal = els.find((e) => valenceElectrons(e) === null);
  if (noVal) return { error: `There’s no simple Lewis structure with ${noVal.name}.` };
  const quiet = els.find((e) => e.group === 18 && e.period <= 3);
  if (quiet) return { error: `${quiet.name} is a noble gas with a full shell: it doesn’t form bonds.` };
  const electrons = els.reduce((t, e) => t + valenceElectrons(e)!, 0);

  // The backbone: everything but hydrogen and halogens (which sit on the outside). With none of those, one halogen (the least electronegative) goes in the middle: ClF₃, HCl, Cl₂.
  let backbone = els.filter((e) => !isOuter(e));
  let outer = els.filter((e) => isOuter(e));
  if (!backbone.length) {
    const halogens = outer.filter((e) => e.z !== 1);
    if (!halogens.length) {
      // Only hydrogen: H₂ is the one molecule that makes.
      if (els.length !== 2) return { error: 'Hydrogen on its own only makes H₂.' };
      return finish(build(els, [[0, 1]], electrons), []);
    }
    const mid = [...halogens].sort((a, b) => (enOf(a) ?? 4) - (enOf(b) ?? 4))[0];
    backbone = [mid];
    outer = [...outer];
    outer.splice(outer.indexOf(mid), 1);
  }
  if (backbone.length > MAX_BACKBONE) return { error: `That has ${backbone.length} atoms besides hydrogen and halogens: too many ways to join them to work out here (up to ${MAX_BACKBONE}).` };

  // Outer atoms by kind, to share among the backbone atoms.
  const kinds = [...new Set(outer)];
  const counts = kinds.map((k) => outer.filter((e) => e === k).length);
  const k = backbone.length;
  const allTrees = trees(k);
  const shareSets = counts.map((c) => shares(c, k));
  const total = allTrees.length * shareSets.reduce((t, s) => t * s.length, 1);
  if (total > MAX_CANDIDATES) return { error: 'There are too many ways to join those atoms to work out here.' };

  const seen = new Map<string, Candidate>();
  const combos = (i: number, acc: number[][]): number[][][] => (i === shareSets.length ? [acc] : shareSets[i].flatMap((s) => combos(i + 1, [...acc, s])));
  for (const t of allTrees) {
    const degree = new Array(k).fill(0);
    for (const [a, b] of t) {
      degree[a]++;
      degree[b]++;
    }
    for (const split of combos(0, [])) {
      // Too many bonds on one atom: skip it before filling.
      if (backbone.some((el, i) => degree[i] + split.reduce((s, row) => s + row[i], 0) > maxBonds(el))) continue;
      const atoms = [...backbone];
      const edges: [number, number][] = [...t];
      split.forEach((row, kind) =>
        row.forEach((cnt, i) => {
          for (let c = 0; c < cnt; c++) {
            atoms.push(kinds[kind]);
            edges.push([i, atoms.length - 1]);
          }
        }),
      );
      const cand = build(atoms, edges, electrons);
      if (cand && (!seen.has(cand.sig) || seen.get(cand.sig)!.score > cand.score)) seen.set(cand.sig, cand);
    }
  }
  const ranked = [...seen.values()].sort((a, b) => a.score - b.score);
  if (!ranked.length) return { error: 'Those atoms can’t be joined into one molecule with these rules.' };
  return finish(ranked[0], ranked.slice(1));
}

function finish(best: Candidate | null, rest: Candidate[]): Lewis | { error: string } {
  if (!best) return { error: 'There aren’t enough electrons to join those atoms.' };
  const notes: string[] = [];
  if (best.chem >= 500) notes.push('No arrangement gives every atom a full shell, so this is the closest.');
  // Resonance: one atom with a double and a single bond to the same kind of atom (O=S–O): either could be the double.
  best.atoms.forEach((a, i) => {
    const mine = best.bonds.filter((b) => b.a === i || b.b === i).map((b) => ({ el: best.atoms[b.a === i ? b.b : b.a].el.symbol, order: b.order }));
    const res = mine.find((x) => mine.some((y) => y.el === x.el && y.order !== x.order && best.atoms.some((o) => o.el.symbol === x.el && o.lone > 0)));
    if (res && !notes.some((n) => n.startsWith('Resonance'))) notes.push(`Resonance: the double bond could be on any of the ${res.el} atoms around ${a.el.symbol}; the real molecule is an average of these drawings.`);
  });
  if (best.electrons % 2) notes.push('It has an odd number of electrons, so one is unpaired: a radical.');
  best.atoms.forEach((a) => {
    const e = a.lone + 2 * best.bonds.reduce((t, b) => t + (b.a === best.atoms.indexOf(a) || b.b === best.atoms.indexOf(a) ? b.order : 0), 0);
    if (e > 8) notes.push(`${a.el.symbol} holds ${e} electrons: atoms from period 3 down have room for more than 8.`);
    if (e < fullShell(a.el) && fineWithFewer(a.el)) notes.push(`${a.el.symbol} has only ${e} electrons around it, and that’s fine for ${a.el.name.toLowerCase()}.`);
  });
  // An isomer: another skeleton with the same shells and formal charges.
  const isomer = rest.some((c) => c.chem === best.chem && c.sig !== best.sig && c.bonds.length === best.bonds.length);
  if (isomer) notes.push('These atoms can also be joined another way just as well (an isomer); this is the usual one.');
  return { atoms: best.atoms, bonds: best.bonds, electrons: best.electrons, isomer, notes };
}

/** Bonds and lone pairs around each atom: what VSEPR needs. */
export function domainsOf(l: Lewis, i: number): { bonded: number[]; lonePairs: number } {
  const bonded = l.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  return { bonded, lonePairs: Math.ceil(l.atoms[i].lone / 2) };
}
