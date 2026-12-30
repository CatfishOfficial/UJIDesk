import type { ReactNode } from 'react';
import { fmtR, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, choiceOf, fail, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { at, polyOf, read, show, uses, type Node } from './expr';
import { plain } from './geo';
import { num1 } from '../calculus/calc';

/** Piecewise functions: which piece to use, whether the pieces join up, and the number that makes them. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const HOW: Choice = { kind: 'choice', key: 'c_n', label: 'Pieces', options: [{ id: '2', label: '2' }, { id: '3', label: '3' }, { id: '4', label: '4' }] };
interface Part { f: Node; src: string; lo: number; hi: number; loIn: boolean; hiIn: boolean; m: Markup }

const value = (s: string, key: string): number => {
  const v = read(s, key);
  if (uses(v)) fail('Conditions compare x with a number, like x < 2 or 0 ≤ x < 3.', key);
  const k = at(v, 0);
  return Number.isFinite(k) ? k : fail('That number isn’t one UJI can read.', key);
};
/** "x < 2", "0 ≤ x < 3", "x = 1". */
function readWhen(raw: string, key: string): Pick<Part, 'lo' | 'hi' | 'loIn' | 'hiIn' | 'm'> {
  const s = raw.replace(/[−–]/g, '-').replace(/<=|=</g, '≤').replace(/>=|=>/g, '≥').replace(/^\s*(?:if|when|for)\s+/i, '').trim();
  const parts = s.split(/([<>≤≥=])/).map((p) => p.trim());
  const all = { lo: -Infinity, hi: Infinity, loIn: false, hiIn: false };
  const isX = (p: string) => /^x$/i.test(p);
  const bound = (op: string, v: number) => (op === '<' || op === '≤' ? { hi: v, hiIn: op === '≤' } : op === '=' ? { lo: v, hi: v, loIn: true, hiIn: true } : { lo: v, loIn: op === '≥' });
  const turn: Record<string, string> = { '<': '>', '>': '<', '≤': '≥', '≥': '≤', '=': '=' };
  if (parts.length === 3 && (isX(parts[0]) || isX(parts[2]))) {
    const flip = isX(parts[2]);
    const op = flip ? turn[parts[1]] : parts[1];
    const v = value(flip ? parts[0] : parts[2], key);
    return { ...all, ...bound(op, v), m: `x ${op} ${num1(v).m}` };
  }
  if (parts.length === 5 && isX(parts[2])) {
    const [a, b] = [value(parts[0], key), value(parts[4], key)];
    const w = { ...all, ...bound(turn[parts[1]], a), ...bound(parts[3], b) };
    if ((parts[1] === '<' || parts[1] === '≤') !== (parts[3] === '<' || parts[3] === '≤') || !(w.lo < w.hi)) fail('Those two don’t fit together. Write it like 0 ≤ x < 3.', key);
    return { ...w, m: `${num1(a).m} ${parts[1]} x ${parts[3]} ${num1(b).m}` };
  }
  return fail('Write when it applies like x < 2 or 0 ≤ x < 3.', key);
}
const count = (i: Inputs) => Number(choiceOf(HOW, i));
function pieces(i: Inputs): Part[] {
  const out: Part[] = [];
  for (let k = 1; k <= count(i); k++) {
    const src = text(i, `f${k}`, `Type piece ${k}, like 2x + 1.`);
    out.push({ f: read(src, `f${k}`), src, ...readWhen(text(i, `w${k}`, `Say when piece ${k} applies, like x < 2.`), `w${k}`) });
  }
  const s = [...out].sort((a, b) => a.lo - b.lo || a.hi - b.hi);
  for (let k = 1; k < s.length; k++) if (s[k].lo < s[k - 1].hi || (s[k].lo === s[k - 1].hi && s[k].loIn && s[k - 1].hiIn)) fail(`At x = ${np(s[k].lo)}, two pieces both apply. Each x can only belong to one.`, `w${out.indexOf(s[k]) + 1}`);
  return out;
}
const has1 = (p: Part, x: number) => (x > p.lo || (p.loIn && x === p.lo)) && (x < p.hi || (p.hiIn && x === p.hi));
const inP = (v: number) => (v < 0 ? `(${n(v)})` : n(v));
/** The piece with its x swapped for a number, as it'd be written by hand. */
const putIn = (f: Node, v: number): Markup => show(f).replace(/(?<![a-z])x(?![a-z])/g, (_, at0: number, s: string) => (/[\d)}]$/.test(s.slice(0, at0)) ? `(${n(v)})` : inP(v)));

function Graph({ ps, mark, extra }: { ps: Part[]; mark?: { x: number; y: number }; extra?: ReactNode }) {
  const cuts = [...new Set(ps.flatMap((p) => [p.lo, p.hi]).filter(Number.isFinite))];
  const xs = [...cuts, ...(mark ? [mark.x] : [])];
  const [a, b] = [Math.min(...xs), Math.max(...xs)];
  const pad = Math.max(3, (b - a) * 0.6);
  const [x0, x1] = [a - pad, b + pad];
  const ends = ps.flatMap((p) => ([[p.lo, p.loIn], [p.hi, p.hiIn]] as [number, boolean][]).filter(([x]) => Number.isFinite(x)).map(([x, shut]) => ({ x, y: at(p.f, x), open: !shut }))).filter((q) => Number.isFinite(q.y));
  // A filled dot from the next piece covers an open one in the same spot.
  const dots = ends.filter((e, k) => !e.open ? ends.findIndex((o) => !o.open && o.x === e.x && Math.abs(o.y - e.y) < 1e-9) === k : !ends.some((o) => !o.open && o.x === e.x && Math.abs(o.y - e.y) < 1e-9));
  const joined = (e: (typeof ends)[number]) => !e.open && ends.filter((o) => o.x === e.x && Math.abs(o.y - e.y) < 1e-9).length > 1;
  return <>
    <Plot label="The pieces, with filled dots where an end counts and open dots where it doesn’t" x={[x0, x1]} curves={ps.filter((p) => p.hi > p.lo).map((p, k) => ({ f: (x: number) => at(p.f, x), from: Math.max(p.lo, x0), to: Math.min(p.hi, x1), tone: (['accent', 'green', 'accent', 'green'] as const)[k] }))} points={[...dots.filter((d) => !joined(d)).map((d) => ({ x: d.x, y: d.y, open: d.open })), ...(mark ? [{ x: mark.x, y: mark.y, label: `(${np(mark.x)}, ${np(mark.y)})`, tone: 'coral' as const }] : [])]} />
    {extra}
  </>;
}
const FIELDS = (i: Inputs): KitField[] => Array.from({ length: count(i) }, (_, k): KitField[] => [
  { kind: 'expr', key: `f${k + 1}`, label: `Piece ${k + 1}`, placeholder: ['x + 3', 'x^2', '4', '10 − x'][k], reads: (v) => { try { return show(read(v, 'f')); } catch { return null; } } },
  { kind: 'expr', key: `w${k + 1}`, label: 'when', placeholder: [count(i) > 2 ? 'x < 0' : 'x < 1', count(i) > 2 ? '0 ≤ x < 2' : 'x ≥ 1', count(i) > 3 ? '2 ≤ x < 5' : 'x ≥ 2', 'x ≥ 5'][k] },
]).flat();

function evaluate(i: Inputs): KitOk {
  const ps = pieces(i);
  const x = num(i, 'x', 'the x to find it at');
  const { steps, add } = stepList();
  const k = ps.findIndex((p) => has1(p, x));
  if (k < 0) {
    add(`Where does x = ${np(x)} fit?`, '"nowhere"', 'None of the pieces cover it.');
    return { ok: true, answer: '"Undefined"', answerPlain: 'Undefined', answerSize: 'xl', steps, label: `f(${np(x)})`, caption: `No piece covers x = ${np(x)}.`, figure: <Graph ps={ps} />, asks: [askPick({ id: 'which', teach: 'Check the conditions one at a time, and see which one x fits.', prompt: `Which piece is x = ${np(x)} in?`, options: ['None of them', ...ps.map((_, j) => `Piece ${j + 1}`)].slice(0, 4), why: 'It doesn’t fit any condition.', after: '"undefined"' })], guide: G1 };
  }
  const p = ps[k];
  const y = at(p.f, x);
  if (!Number.isFinite(y)) fail(`Piece ${k + 1} has no value at x = ${np(x)}.`, `f${k + 1}`);
  const v = num1(y);
  add(`Which piece is x = ${np(x)} in?`, `${p.m.replace(/x/, n(x))}  →  "piece ${k + 1}"`, 'Only that piece matters. Ignore the others.', 'which');
  add('Put it into that piece', `f(${n(x)}) = ${uses(p.f) ? `${putIn(p.f, x)} ` : ''}${v.exact ? '=' : '≈'} ${v.m}`, uses(p.f) ? undefined : 'This piece is the same number everywhere.', 'y');
  const answer = `f(${n(x)}) ${v.exact ? '=' : '≈'} ${v.m}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, things: [], label: `f(${np(x)}) from ${ps.length} pieces`, caption: `x = ${np(x)} is in piece ${k + 1}: ${plain(p.m)}.`, figure: <Graph ps={ps} mark={{ x, y }} />,
    quantities: [{ key: 'y', label: `f(${np(x)})`, symbol: 'f', value: y }],
    asks: [
      askPick({ id: 'which', teach: 'A piecewise function is a few functions taped together. Each has its own stretch of x. First find **which stretch** your x is in.', prompt: `Which piece is x = ${np(x)} in?`, context: ps.map((q, j) => `"${j + 1}:" ${q.m}`).join(',   '), options: [`Piece ${k + 1}`, ...ps.map((_, j) => j).filter((j) => j !== k).map((j) => `Piece ${j + 1}`)], why: `${np(x)} fits ${plain(p.m)}.`, after: p.m }),
      askNum({ id: 'y', teach: 'Now use **only** that piece.', prompt: `What’s f(${np(x)})?`, context: show(p.f), answer: y, slip: ps.filter((q) => q !== p).map((q): [number, string] => [at(q.f, x), 'That’s from a different piece. Check which stretch x is in.']).filter(([w]) => Number.isFinite(w) && Math.abs(w - y) > 1e-9), why: `Put ${np(x)} into ${plain(show(p.f))}.`, after: answer }),
    ],
    guide: G1,
  };
}
const G1: KitOk['guide'] = { goal: 'Find the value at one x.', idea: 'Each x belongs to just **one** piece. Find it, use it, and forget the rest.', plan: ['See which condition x fits.', 'Put x into that piece only.'], watch: ['At a boundary, look for the piece with ≤ or ≥.'], check: 'On the graph, a filled dot counts and an open dot doesn’t.' };

function joins(i: Inputs): KitOk {
  const ps = [...pieces(i)].sort((a, b) => a.lo - b.lo || a.hi - b.hi);
  const { steps, add } = stepList();
  const cuts = [...new Set(ps.flatMap((p) => [p.lo, p.hi]).filter(Number.isFinite))].sort((a, b) => a - b);
  if (!cuts.length) fail('There’s only one stretch, so there’s nothing to join.', 'w1');
  const near = (v: number) => (Number.isFinite(v) ? v : NaN);
  const info = cuts.map((c) => {
    const [L, Rt, on] = [ps.find((p) => p.hi === c && p.lo < c), ps.find((p) => p.lo === c && p.hi > c), ps.find((p) => has1(p, c))];
    const [l, r, y] = [L ? near(at(L.f, c)) : NaN, Rt ? near(at(Rt.f, c)) : NaN, on ? near(at(on.f, c)) : NaN];
    const meet = Math.abs(l - r) < 1e-9 * Math.max(1, Math.abs(l));
    const kind = !L || !Rt ? 'end' : !meet ? 'jump' : !Number.isFinite(y) || Math.abs(y - l) > 1e-9 * Math.max(1, Math.abs(l)) ? 'hole' : 'ok';
    return { c, l, r, y, kind };
  });
  const s = (v: number) => (Number.isFinite(v) ? num1(v).m : '"none"');
  for (const q of info) {
    if (q.kind === 'end') { add(`At x = ${np(q.c)}`, '"the graph starts or stops here"', 'Nothing on the other side to join to.'); continue; }
    add(`At x = ${np(q.c)}, from the left`, `f(x) → ${s(q.l)}`, 'Put the number into the piece on its left.', q === info[0] ? 'l' : undefined);
    add('…and from the right', `f(x) → ${s(q.r)}`, undefined, q === info[0] ? 'r' : undefined);
    add('Do they meet?', q.kind === 'ok' ? `${s(q.l)} = ${s(q.r)} = f(${n(q.c)})` : q.kind === 'jump' ? `${s(q.l)} ≠ ${s(q.r)}` : `"both sides reach" ${s(q.l)}, "but" f(${n(q.c)}) ${Number.isFinite(q.y) ? `= ${s(q.y)}` : '"isn’t there"'}`, q.kind === 'ok' ? 'Same height and the point is there, so it’s continuous.' : q.kind === 'jump' ? (Number.isFinite(q.r - q.l) ? `A jump of ${np(Number(Math.abs(q.r - q.l).toPrecision(6)))}.` : 'One side never settles on a height.') : 'A hole.', q === info[0] ? 'meet' : undefined);
  }
  const bad = info.filter((q) => q.kind === 'jump' || q.kind === 'hole');
  const inner = info.filter((q) => q.kind !== 'end');
  const answer: Markup = !bad.length ? '"Continuous"' : bad.map((q) => `"${q.kind === 'jump' ? 'Jump' : 'Hole'} at" x = ${num1(q.c).m}`).join(',  ');
  const [first, last] = [ps[0], ps[ps.length - 1]];
  const gaps = ps.slice(1).some((p, k) => p.lo > ps[k].hi || (p.lo === ps[k].hi && !p.loIn && !ps[k].hiIn));
  const dom: Markup = gaps ? ps.map((p) => p.m).join('  "or"  ') : first.lo === -Infinity && last.hi === Infinity ? '"all real numbers"' : `${first.lo === -Infinity ? '' : `${n(first.lo)} ${first.loIn ? '≤' : '<'} `}x${last.hi === Infinity ? '' : ` ${last.hiIn ? '≤' : '<'} ${n(last.hi)}`}`;
  const q0 = inner[0];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, things: [], label: `Do the ${ps.length} pieces join?`, caption: bad.length ? 'You’d have to lift your pencil there.' : 'You could draw it without lifting your pencil.', details: [{ label: 'Domain', value: dom }], figure: <Graph ps={ps} />,
    asks: q0 ? [
      askNum({ id: 'l', teach: 'A break can only happen where two pieces **meet**. Check the height each side is heading for. (Use the piece even if x itself isn’t in it.)', prompt: `What’s the piece on the left heading for at x = ${np(q0.c)}?`, context: show(ps.find((p) => p.hi === q0.c && p.lo < q0.c)!.f), answer: q0.l, why: `Put ${np(q0.c)} into the left piece.`, after: `"left:" ${s(q0.l)}` }),
      askNum({ id: 'r', teach: 'Now the other side.', prompt: `And the piece on the right?`, context: show(ps.find((p) => p.lo === q0.c && p.hi > q0.c)!.f), answer: q0.r, why: `Put ${np(q0.c)} into the right piece.`, after: `"right:" ${s(q0.r)}` }),
      askPick({ id: 'meet', teach: '**Continuous** means both sides reach the same height, and there’s a point there.', prompt: `Is it continuous at x = ${np(q0.c)}?`, options: q0.kind === 'ok' ? ['Yes', 'No, it jumps', 'No, there’s a hole'] : q0.kind === 'jump' ? ['No, it jumps', 'Yes', 'No, there’s a hole'] : ['No, there’s a hole', 'Yes', 'No, it jumps'], why: q0.kind === 'ok' ? 'The heights match.' : q0.kind === 'jump' ? 'The heights are different.' : 'They meet, but the point is missing or somewhere else.', after: answer }),
    ] : [askPick({ id: 'end', teach: 'Pieces that never touch can’t join.', prompt: 'Do any two pieces meet?', options: ['No', 'Yes'], why: 'There’s a gap between them.', after: answer })],
    guide: { goal: 'See if the pieces join up.', idea: 'Inside each piece it’s smooth. So only check where one piece **hands over** to the next: do both sides reach the same height?', plan: ['List the boundary x’s.', 'Put each into the left piece and the right piece.', 'Same answer (and a filled dot): continuous.'], watch: ['An open dot in both pieces is a hole, even if the heights match.'], check: 'Trace the graph with your finger. Did you have to jump?' },
  };
}

function findK(i: Inputs): KitOk {
  const a = num(i, 'a', 'where the pieces meet');
  const [s1, s2] = [text(i, 'k1', 'Type the left piece, like kx + 1.'), text(i, 'k2', 'Type the right piece, like x^2 − k.')];
  if (!/k/i.test(s1 + s2)) fail('Put a k in one of the pieces: that’s the number to find.', 'k1');
  const sub = (s: string, key: string) => {
    const t = s.replace(/[−–]/g, '-').replace(/K/g, 'k').replace(/x/gi, `(${a})`);
    const p = polyOf(read(t, key, 'k'), 'k');
    return p && p.length <= 2 ? p : fail('UJI needs k on its own there, like kx + 1 or 3x − k.', key);
  };
  const [p, q] = [sub(s1, 'k1'), sub(s2, 'k2')];
  const z = Rational.ZERO;
  const [m, c] = [(p[1] ?? z).sub(q[1] ?? z), q[0].sub(p[0])];
  const lin = (u: Rational[]): Markup => { const [c0, c1] = [u[0], u[1] ?? z]; const kM = c1.isZero() ? '' : c1.isOne() ? 'k' : c1.neg().isOne() ? '-k' : `${fmtR(c1)}k`; return !kM ? fmtR(c0) : c0.isZero() ? kM : `${kM} ${c0.isNegative() ? '-' : '+'} ${fmtR(c0.abs())}`; };
  const pretty = (s: string): Markup => { try { return plain(s).replace(/\^(\d)/g, '^$1'); } catch { return s; } };
  const { steps, add } = stepList();
  add(`Left piece at x = ${np(a)}`, lin(p), undefined, 'l');
  add(`Right piece at x = ${np(a)}`, lin(q));
  add('Make them the same height', `${lin(p)} = ${lin(q)}`, 'That’s what continuous means where two pieces meet.', 'eq');
  if (m.isZero()) return fail(c.isZero() ? 'Any k works there: the pieces already meet.' : 'No k can join these. The k’s cancel out.', 'k1');
  const k = c.div(m);
  add('Solve for k', `k = ${fmtR(k)}`, undefined, 'k');
  const y = p[0].add((p[1] ?? z).mul(k));
  const answer = `k = ${fmtR(k)}`;
  const full = (s: string): Node | null => { try { return read(s.replace(/[−–]/g, '-').replace(/k/gi, `(${k.toString()})`).replace(/(\d|\))\(/g, '$1*('), 'k1'); } catch { return null; } };
  const [f, g] = [full(s1), full(s2)];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, things: [], label: `${pretty(s1)} meets ${pretty(s2)} at x = ${np(a)}`, caption: `Then both pieces reach ${np(y.toNumber())} at x = ${np(a)}.`,
    figure: f && g ? <Graph ps={[{ f, src: s1, lo: -Infinity, hi: a, loIn: false, hiIn: true, m: '' }, { f: g, src: s2, lo: a, hi: Infinity, loIn: false, hiIn: false, m: '' }]} mark={{ x: a, y: y.toNumber() }} /> : undefined,
    quantities: [{ key: 'k', label: 'k', symbol: 'k', value: k.toNumber() }],
    asks: [
      askPick({ id: 'l', teach: 'For the pieces to join, they have to reach the **same height** where they meet. So put that x into both.', prompt: `What does the left piece become at x = ${np(a)}?`, options: [plain(lin(p)), plain(lin(p.map((v, j) => (j === 0 ? v.add(Rational.ONE) : v)))), plain(lin([p[0].neg(), (p[1] ?? z).add(Rational.ONE)]))], why: `Swap every x for ${np(a)}.`, after: `${lin(p)} = ${lin(q)}` }),
      askNum({ id: 'k', teach: 'Set them equal and solve.', prompt: 'What’s k?', context: `${lin(p)} = ${lin(q)}`, answer: k.toNumber(), why: 'Get the k’s on one side.', after: answer }),
    ],
    guide: { goal: 'Find the k that makes it continuous.', idea: 'k slides one of the pieces up, down or steeper. Only one value makes the ends **touch**.', plan: ['Put the meeting x into both pieces.', 'Set them equal.', 'Solve for k.'], watch: ['Use the same x in both, even if only one includes it.'], check: 'Put k back in: both pieces should give the same number.' },
  };
}

const box = (key: string, label: string, ph?: string): KitField => ({ kind: 'num', key, label, placeholder: ph });
const E1: Inputs = { f1: 'x + 3', w1: 'x < 1', f2: 'x^2', w2: 'x ≥ 1' };
const E2: Inputs = { c_n: '3', f1: '−x', w1: 'x < 0', f2: 'x^2', w2: '0 ≤ x < 2', f3: '4', w3: 'x ≥ 2' };
const kit: KitDef = {
  modes: [
    { id: 'at', label: 'Find f(x)', title: 'The value at one x', solve: evaluate, fields: (i) => [HOW, ...FIELDS(i), box('x', 'Find it at x =')], examples: [{ ...E1, x: '−2' }, { ...E1, x: '1' }, { ...E2, x: '5' }], make: (r) => ({ c_n: '2', f1: `${int(r, 2, 5)}x + ${int(r, 1, 6)}`, w1: 'x < 2', f2: pick(r, ['x^2', 'x^2 − 3', '10 − x', '7']), w2: 'x ≥ 2', x: String(int(r, -2, 5)) }) },
    { id: 'join', label: 'Is it continuous?', title: 'Graph it, and check where the pieces meet', solve: joins, fields: (i) => [HOW, ...FIELDS(i)], examples: [E1, E2, { f1: 'x + 1', w1: 'x < 2', f2: '5 − x', w2: 'x > 2' }], make: (r) => { const [a, m, b] = [int(r, -1, 3), int(r, 1, 3), int(r, -3, 4)]; const y = m * a + b; const add = pick(r, [0, 0, 2, -1]); return { c_n: '2', f1: `${m === 1 ? '' : m}x ${b < 0 ? '−' : '+'} ${Math.abs(b)}`, w1: `x < ${a}`, f2: `x^2 ${y + add - a * a < 0 ? '−' : '+'} ${Math.abs(y + add - a * a)}`, w2: `x ≥ ${a}` }; } },
    { id: 'k', label: 'Find k', title: 'The k that makes it continuous', solve: findK, fields: [{ kind: 'expr', key: 'k1', label: 'Left piece', placeholder: 'kx + 1' }, { kind: 'expr', key: 'k2', label: 'Right piece', placeholder: 'x^2 − k' }, box('a', 'They meet at x =', '2')], examples: [{ k1: 'kx + 1', k2: 'x^2 − 3', a: '2' }, { k1: '3x − k', k2: 'x^2 + k', a: '1' }, { k1: 'x^2', k2: '2x + k', a: '3' }], make: (r) => { const [a, k, c] = [int(r, 1, 4), int(r, -4, 5), int(r, 1, 6)]; const d = k * a + c - a * a; return { k1: `kx + ${c}`, k2: `x^2 ${d < 0 ? '−' : '+'} ${Math.abs(d)}`, a: String(a) }; } },
  ],
  khan: [khan('unit', 'Functions', 'https://www.khanacademy.org/math/algebra-home/alg-functions')],
};
export default kit;
