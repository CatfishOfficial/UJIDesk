import { fmtR, toPlain, type Markup } from '../../math/markup';
import { addPoly, coef, degree, evalPolyExact, fmtPoly, lcmDenominators, mulPoly, scalePoly, type Poly } from '../../math/poly';
import { Rational } from '../../math/rational';
import { askNum, askPick, fail, int, nz, stepList, text, type Inputs, type KitMode, type KitOk } from '../kit';

/** Partial fractions: one fraction with a big bottom, split into easy ones. Adding fractions, backwards. */

interface Fac { k: Rational; fs: { p: Poly; t: number }[] }
interface Helpers {
  /** The typed fraction, reduced and with whole numbers: top, bottom, and the letter used. */
  readFraction: (raw: string) => { n: Poly; d: Poly; v: string };
  factor: (p: Poly) => Fac;
  facM: (f: Fac, v?: string) => Markup;
  dividePoly: (a: Poly, b: Poly) => { q: Poly; r: Poly };
}
const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const powP = (p: Poly, k: number): Poly => { let out: Poly = [R(1)]; for (let j = 0; j < k; j++) out = mulPoly(out, p); return out; };

/** Solves a square system, exactly. */
function solve(rows: Rational[][], right: Rational[]): Rational[] | null {
  const m = rows.map((r, j) => [...r, right[j]]);
  const n = right.length;
  for (let c = 0; c < n; c++) {
    const p = m.findIndex((r, j) => j >= c && !r[c].isZero());
    if (p < 0) return null;
    [m[c], m[p]] = [m[p], m[c]];
    const by = m[c][c];
    m[c] = m[c].map((x) => x.div(by));
    m.forEach((r, j) => { if (j !== c && !r[c].isZero()) { const k = r[c]; m[j] = r.map((x, q) => x.sub(k.mul(m[c][q]))); } });
  }
  return m.map((r) => r[n]);
}

/** A piece of the answer: some letters over a factor to a power. */
interface Piece { p: Poly; j: number; letters: string[] }
export interface Split { whole: Poly; k: Rational; fs: Fac['fs']; pieces: Piece[]; values: Record<string, Rational>; rest: Poly }

export function split(n: Poly, d: Poly, h: Helpers): Split {
  const over = degree(n) >= degree(d) ? h.dividePoly(n, d) : { q: [R(0)] as Poly, r: n };
  const { k, fs } = h.factor(d);
  if (fs.some((f) => degree(f.p) > 2)) return fail('The bottom has a piece that doesn’t factor with whole numbers, so UJI can’t split this one.', 'e');
  const size = degree(d);
  if (size > 8) return fail('That bottom is too big to split here: up to a power of 8.', 'e');
  const names = 'ABCDEFGH';
  let at = 0;
  const pieces: Piece[] = fs.flatMap((f) => Array.from({ length: f.t }, (_, j) => ({ p: f.p, j: j + 1, letters: Array.from({ length: degree(f.p) }, () => names[at++]) })));
  // Multiply by the bottom: each letter then has a polynomial beside it, and the powers have to match.
  const beside = pieces.flatMap((x) => {
    const left = h.dividePoly(d, powP(x.p, x.j)).q;
    return x.letters.map((_, j) => (x.letters.length === 2 && j === 0 ? mulPoly(left, [R(0), R(1)]) : left));
  });
  const got = solve(Array.from({ length: size }, (_, r) => beside.map((b) => coef(b, r))), Array.from({ length: size }, (_, r) => coef(over.r, r)));
  if (!got) return fail('UJI couldn’t split that one.', 'e');
  return { whole: over.q, k, fs, pieces, values: Object.fromEntries(got.map((v, j) => [names[j], v])), rest: over.r };
}

const topOf = (x: Piece, values: Record<string, Rational>): Poly => (x.letters.length === 2 ? [values[x.letters[1]], values[x.letters[0]]] : [values[x.letters[0]]]);
/** 3/(2(x − 1)), with its sign held back so the plus or minus goes between. */
function pieceM(top: Poly, x: Piece, v: string): { minus: boolean; m: Markup } {
  const lcm = lcmDenominators(top);
  let t = scalePoly(top, R(lcm));
  const minus = coef(t, degree(t)).isNegative();
  if (minus) t = scalePoly(t, R(-1));
  const base = fmtPoly(x.p, v);
  const only = x.p.filter((c) => !c.isZero()).length === 1;
  const under = x.j > 1 ? `${only && coef(x.p, 1).isOne() ? base : `(${base})`}^${x.j}` : lcm === 1n ? base : only ? base : `(${base})`;
  return { minus, m: `{${fmtPoly(t, v)}/${lcm === 1n ? '' : lcm}${under}}` };
}
const sumM = (first: Markup, parts: { minus: boolean; m: Markup }[]): Markup => parts.reduce((s, p) => (s ? `${s} ${p.minus ? '-' : '+'} ${p.m}` : `${p.minus ? '-' : ''}${p.m}`), first);

export const splitMode = (h: Helpers): KitMode => {
  const run = (i: Inputs): KitOk => {
    const { n, d, v } = h.readFraction(text(i, 'e', 'Type a fraction with x in it, like (3x + 5)/((x + 1)(x + 2)).'));
    const s = split(n, d, h);
    const { steps, add } = stepList();
    const start: Markup = `{${fmtPoly(n, v)}/${h.facM({ k: s.k, fs: s.fs }, v)}}`;
    const has = degree(s.whole) >= 0 && s.whole.some((c) => !c.isZero());
    if (s.pieces.length < 2 && !has) return fail('That’s already one simple fraction, so there’s nothing to split.', 'e');
    if (has) add('The top is as big as the bottom, so divide first', `${fmtPoly(s.whole, v)} + {${fmtPoly(s.rest, v)}/${fmtPoly(d, v)}}`, 'Only the leftover part gets split.', 'div');
    add('Factor the bottom', `${fmtPoly(d, v)} = ${h.facM({ k: s.k, fs: s.fs }, v)}`, undefined, 'fac');
    const den = (x: Piece) => `${x.j > 1 ? `(${fmtPoly(x.p, v)})^${x.j}` : fmtPoly(x.p, v)}`;
    const lettersM = s.pieces.map((x) => `{${x.letters.length === 2 ? `${x.letters[0]}${v} + ${x.letters[1]}` : x.letters[0]}/${den(x)}}`).join(' + ');
    const restM = `{${fmtPoly(s.rest, v)}/${h.facM({ k: s.k, fs: s.fs }, v)}}`;
    add('Give each factor its own fraction', `${restM} = ${lettersM}`, [s.pieces.some((x) => x.j > 1) ? 'A repeated factor gets one fraction for each power.' : '', s.pieces.some((x) => x.letters.length === 2) ? `A quadratic that won’t factor gets ${s.pieces.find((x) => x.letters.length === 2)!.letters[0]}${v} + a number on top.` : ''].filter(Boolean).join(' ') || 'Letters for the tops, since they aren’t known yet.', 'set');
    const besideM = (x: Piece) => {
      const fs = s.fs.map((f) => ({ ...f, t: f.p === x.p ? f.t - x.j : f.t })).filter((f) => f.t > 0);
      const m = h.facM({ k: s.k, fs }, v);
      const top = x.letters.length === 2 ? `(${x.letters[0]}${v} + ${x.letters[1]})` : x.letters[0];
      return m === '1' ? top : `${top}${/^[(\d]/.test(m) && (fs.length > 1 || fs[0]?.t > 1 || !s.k.isOne()) ? m : /^\(/.test(m) ? m : `(${m})`}`;
    };
    add('Multiply everything by the bottom', `${fmtPoly(s.rest, v)} = ${s.pieces.map(besideM).join(' + ')}`, 'Now there are no fractions left.', 'mul');
    // A factor's own zero makes every other piece vanish.
    const known: string[] = [];
    const roots: { r: Rational; letter: string; left: Rational; by: Rational }[] = [];
    for (const f of s.fs) if (degree(f.p) === 1) {
      const r = f.p[0].neg().div(f.p[1]);
      const x = s.pieces.find((q) => q.p === f.p && q.j === f.t)!;
      const by = evalPolyExact(h.dividePoly(d, powP(f.p, f.t)).q, r);
      const left = evalPolyExact(s.rest, r);
      roots.push({ r, letter: x.letters[0], left, by });
      add(`Let ${v} = ${plain(fmtR(r))}`, `${fmtR(left)} = ${by.isOne() ? '' : by.isInteger() && !by.isNegative() ? fmtR(by) : `(${fmtR(by)})`}${x.letters[0]}  →  ${x.letters[0]} = ${fmtR(s.values[x.letters[0]])}`, `That makes ${plain(fmtPoly(f.p, v))} zero, so every other piece drops out.`, known.length ? undefined : 'root');
      known.push(x.letters[0]);
    }
    const others = Object.keys(s.values).filter((l) => !known.includes(l));
    if (others.length) add('Match the powers for the rest', others.map((l) => `${l} = ${fmtR(s.values[l])}`).join(',  '), `The number in front of each power of ${v} has to be the same on both sides.`, 'match');
    const parts = s.pieces.map((x) => ({ x, top: topOf(x, s.values) })).filter((q) => q.top.some((c) => !c.isZero())).map((q) => pieceM(q.top, q.x, v));
    const answer = sumM(has ? fmtPoly(s.whole, v) : '', parts);
    add('Put them back', `${start} = ${answer}`, undefined, 'done');
    const asks: KitOk['asks'] = [];
    const bare = s.pieces.filter((x, j) => s.pieces.findIndex((y) => y.p === x.p) === j);
    const wrong = s.pieces.some((x) => x.j > 1) ? bare.map((x) => `{${x.letters[0]}/${fmtPoly(x.p, v)}}`).join(' + ') : `{A/${h.facM({ k: s.k, fs: s.fs }, v)}}`;
    asks.push(askPick({ id: 'set', teach: 'Splitting undoes adding. Each factor on the bottom gets **its own fraction**, with an unknown letter on top.', prompt: `How should ${plain(restM)} be split?`, options: [plain(lettersM), plain(wrong), plain(`${h.facM({ k: s.k, fs: s.fs }, v)}`)], why: s.pieces.some((x) => x.j > 1) ? 'A squared factor could have come from either power, so it needs both.' : 'One fraction for each factor.', after: lettersM }));
    roots.slice(0, 3).forEach((root, j) => asks.push(askNum({ id: j ? `root${j}` : 'root', teach: j ? 'Same move, with the next factor’s zero.' : `Pick the ${v} that makes one factor **zero**. All the pieces with that factor in them vanish, and only one letter is left.`, prompt: `Let ${v} = ${plain(fmtR(root.r))}. What’s ${root.letter}?`, context: `${fmtPoly(s.rest, v)} = ${s.pieces.map(besideM).join(' + ')}`, answer: s.values[root.letter].toNumber(), why: `${plain(fmtR(root.left))} = ${plain(fmtR(root.by))} × ${root.letter}.`, after: `${root.letter} = ${fmtR(s.values[root.letter])}` })));
    return {
      ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Split ${plain(start)}`,
      graph: v === 'x' ? { text: `y = ${n.filter((c) => !c.isZero()).length > 1 ? `(${fmtPoly(n)})` : fmtPoly(n)}/${fmtPoly(d) === 'x' ? 'x' : `(${fmtPoly(d)})`}`.replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)') } : undefined,
      asks,
      guide: {
        goal: 'Turn one hard fraction into a few easy ones.',
        idea: 'You know how to add 2/(x + 1) + 1/(x + 2) by finding a common bottom. This goes the other way: from the answer back to the pieces. It’s how a lot of integrals get easy.',
        plan: ['Top as big as the bottom? Divide first.', 'Factor the bottom.', 'One fraction for each factor, with letters on top.', 'Multiply by the whole bottom.', `Put in the ${v} that makes each factor zero.`],
        watch: ['A squared factor needs **two** fractions: one over it, and one over its square.', `x² + 1 doesn’t factor, so its top is A${v} + B.`],
        check: 'Pick an easy number, like 0, and see if both sides come out the same.',
      },
    };
  };
  const reads = (raw: string): Markup | null => { try { const { n, d, v } = h.readFraction(raw); return `{${fmtPoly(n, v)}/${h.facM(h.factor(d), v)}}`; } catch { return null; } };
  return {
    id: 'split', label: 'Split up', title: 'Partial fractions', solve: run,
    fields: [{ kind: 'expr', key: 'e', label: 'Fraction', wants: 'function', placeholder: '(3x + 5)/((x + 1)(x + 2))', hint: 'Partial fractions: adding, backwards.', reads }],
    examples: [{ e: '(3x + 5)/((x + 1)(x + 2))' }, { e: '1/(x² − 4)' }, { e: '(2x + 3)/(x − 1)²' }, { e: '(x² + 2)/(x(x² + 1))' }],
    make: (r): Inputs => {
      const [a, b] = [nz(r, -6, 6), nz(r, -6, 6)];
      const [p, q0] = [int(r, 1, 5), nz(r, -5, 5)];
      const q = q0 === p ? -p : q0;
      const w = (k: number) => `x ${k < 0 ? '−' : '+'} ${Math.abs(k)}`;
      const lead = a + b;
      const end = a * q + b * p;
      const top = lead ? `${lead === 1 ? '' : lead === -1 ? '−' : lead}x${end ? ` ${end < 0 ? '−' : '+'} ${Math.abs(end)}` : ''}` : String(end || 1);
      return { e: `(${top.replace('-', '−')})/((${w(p)})(${w(q)}))` };
    },
  };
};
/** The pieces added back up over the bottom, for checking. */
export const back = (s: Split, d: Poly, h: Helpers): Poly => s.pieces.reduce((sum, x) => addPoly(sum, mulPoly(topOf(x, s.values), h.dividePoly(d, powP(x.p, x.j)).q)), mulPoly(s.whole, d));
