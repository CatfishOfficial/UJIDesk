import { Rational } from '../../math/rational';
import { fmtR, fmtRParen, toPlain, type Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, int, khan, nz, pick, readGrid, stepList, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { MathGrid, Row, type Tone } from '../figures';
import { MathView } from '../../components/ui/MathView';

/** Matrices: adding, multiplying, determinants, inverses and solving a system with one. */

type M = Rational[][];
const R = Rational.of;
const Z = Rational.ZERO;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const p = fmtRParen;
const rowM = (r: Rational[]): Markup => `"["${r.map(fmtR).join(',  ')}"]"`;
const asText = (m: M) => `[${m.map((r) => r.map((v) => v.toString()).join(' ')).join('; ')}]`.replace(/-/g, '−');

export const mulM = (a: M, b: M): M => a.map((r) => b[0].map((_, c) => r.reduce((s, v, k) => s.add(v.mul(b[k][c])), Z)));
export function detM(m: M): Rational {
  if (m.length === 1) return m[0][0];
  return m[0].reduce((s, v, c) => { const t = v.mul(detM(minor(m, 0, c))); return c % 2 ? s.sub(t) : s.add(t); }, Z);
}
const minor = (m: M, r: number, c: number): M => m.filter((_, k) => k !== r).map((row) => row.filter((_, k) => k !== c));

/** A matrix as it's drawn in the answer: tall brackets round the numbers. */
export function MatrixView({ m, tones, label }: { m: M | Markup[][]; tones?: (Tone | undefined)[][]; label: string }) {
  const cells = m.map((r) => r.map((v) => (typeof v === 'string' ? v : fmtR(v))));
  return <span className="kit-matrix"><MathGrid cells={cells} label={label} tones={tones} /></span>;
}
const Sign = ({ m }: { m: Markup }) => <span className="kit-sign"><MathView m={m} size="lg" /></span>;

const SIZE = (key: `c_${string}`, label: string, options: string[]): Extract<KitField, { kind: 'choice' }> => ({ kind: 'choice', key, label, options: options.map((o) => ({ id: o, label: o.replace('x', ' × ') })) });
const dims = (s: string) => s.split('x').map(Number) as [number, number];
const grid = (key: string, label: string, [rows, cols]: [number, number]): KitField => ({ kind: 'grid', key, label, rows, cols });
/** The full answer as an MathGrid, since matrices don't fit on one line. */
const answerOf = (m: M, label: string) => ({ answer: `"${asText(m).replace(/"/g, '')}"`, answerPlain: asText(m), answerView: <MatrixView m={m} label={label} />, answerSize: 'lg' as const });

// ─── Add and multiply ──────────────────────────────────────────────────

const OP: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_op', label: '', options: [{ id: '*', label: 'A × B' }, { id: '+', label: 'A + B' }, { id: '-', label: 'A − B' }] };
const SA = SIZE('c_a', 'Size of A', ['2x2', '2x3', '3x2', '3x3', '1x3', '3x1']);
const SB = SIZE('c_b', 'Size of B', ['2x2', '2x3', '3x2', '3x3', '2x1', '3x1', '1x3']);

function combine(i: Inputs): KitOk {
  const op = choiceOf(OP, i);
  const [ra, ca] = dims(choiceOf(SA, i));
  const [rb, cb] = op === '*' ? dims(choiceOf(SB, i)) : [ra, ca];
  const [A, B] = [readGrid(i, 'A', ra, ca, 'matrix A'), readGrid(i, 'B', rb, cb, 'matrix B')];
  const { steps, add } = stepList();
  if (op === '*' && ca !== rb) fail(`A has ${ca} columns but B has ${rb} row${rb > 1 ? 's' : ''}. To multiply, those two have to match.`, 'B');
  const label = `${asText(A)} ${op === '*' ? '×' : op === '-' ? '−' : '+'} ${asText(B)}`;
  if (op !== '*') {
    const C = A.map((r, k) => r.map((v, c) => (op === '+' ? v.add(B[k][c]) : v.sub(B[k][c]))));
    A.forEach((r, k) => add(`Row ${k + 1}`, r.map((v, c) => `${fmtR(v)} ${op} ${p(B[k][c])} = ${fmtR(C[k][c])}`).join(',   '), undefined, k === 0 ? 'one' : undefined));
    return {
      ok: true, ...answerOf(C, 'The answer'), steps, label,
      figure: <Row><MatrixView m={A} label="A" /><Sign m={op} /><MatrixView m={B} label="B" /></Row>,
      asks: [askNum({ id: 'one', teach: `Matrices of the same size ${op === '+' ? 'add' : 'subtract'} place by place: top-left with top-left, and so on.`, prompt: 'What goes in the top-left corner?', answer: C[0][0].toNumber(), why: `${plain(fmtR(A[0][0]))} ${op === '+' ? '+' : '−'} ${plain(p(B[0][0]))} = ${plain(fmtR(C[0][0]))}.`, after: rowM(C[0]) })],
      guide: { goal: `${op === '+' ? 'Add' : 'Subtract'} the matrices.`, idea: 'A **matrix** is a grid of numbers. Adding and subtracting work place by place, so the two grids must be the same size.', plan: ['Match up the places.', `${op === '+' ? 'Add' : 'Subtract'} each pair.`], check: op === '+' ? 'Take B away again: you should get A.' : 'Add B back: you should get A.' },
    };
  }
  const C = mulM(A, B);
  add('Check the sizes', `(${ra} × ${ca}) · (${rb} × ${cb})  →  ${ra} × ${cb}`, `The inside numbers match (${ca} and ${rb}); the outside ones are the answer’s size.`, 'size');
  for (let r = 0; r < ra; r++) for (let c = 0; c < cb; c++) add(`Row ${r + 1} of A with column ${c + 1} of B`, `${A[r].map((v, k) => `${p(v)}·${p(B[k][c])}`).join(' + ')} = ${fmtR(C[r][c])}`, r + c === 0 ? 'Multiply in pairs, then add.' : undefined, r + c === 0 ? 'one' : r === ra - 1 && c === cb - 1 ? 'last' : undefined);
  const lit = (m: M, on: (r: number, c: number) => boolean) => m.map((row, r) => row.map((_, c) => (on(r, c) ? ('accent' as const) : undefined)));
  const last = C[ra - 1][cb - 1];
  return {
    ok: true, ...answerOf(C, 'A times B'), steps, label, caption: 'Row 1 of A with column 1 of B makes the top-left number.',
    figure: <Row><MatrixView m={A} label="A" tones={lit(A, (r) => r === 0)} /><Sign m="×" /><MatrixView m={B} label="B" tones={lit(B, (_, c) => c === 0)} /></Row>,
    asks: [
      askPick({ id: 'size', teach: 'To multiply, the **columns of A** must match the **rows of B**. The answer has A’s rows and B’s columns.', prompt: `A is ${ra} × ${ca} and B is ${rb} × ${cb}. How big is the answer?`, options: [...new Set([`${ra} × ${cb}`, `${ca} × ${rb}`, `${cb} × ${ra}`, `${ra * rb} × ${ca * cb}`])], why: 'Take the outside numbers.', after: `${ra} × ${cb}` }),
      askNum({ id: 'one', teach: 'Go **across** a row of A and **down** a column of B: multiply in pairs, then add up.', prompt: 'What’s the top-left number: row 1 with column 1?', answer: C[0][0].toNumber(), why: `${plain(A[0].map((v, k) => `${p(v)}·${p(B[k][0])}`).join(' + '))} = ${plain(fmtR(C[0][0]))}.`, after: `${A[0].map((v, k) => `${p(v)}·${p(B[k][0])}`).join(' + ')} = ${fmtR(C[0][0])}` }),
      ...(ra * cb > 1 ? [askNum({ id: 'last', teach: 'Same again for every other place. Try the last one.', prompt: `Bottom-right: row ${ra} of A with column ${cb} of B?`, answer: last.toNumber(), why: `${plain(A[ra - 1].map((v, k) => `${p(v)}·${p(B[k][cb - 1])}`).join(' + '))} = ${plain(fmtR(last))}.`, after: rowM(C[ra - 1]) })] : []),
    ],
    guide: { goal: 'Multiply the matrices.', idea: 'It isn’t place by place. Each number in the answer comes from a whole **row of A** and a whole **column of B**: multiply in pairs, and add.', plan: ['Check the sizes fit.', 'Row 1 with each column in turn.', 'Then row 2, and so on.'], watch: ['A × B and B × A are usually different.'], check: 'Do one place again from scratch, in a different corner.' },
  };
}

// ─── Determinant ───────────────────────────────────────────────────────

const SQ = SIZE('c_n', 'Size', ['2x2', '3x3']);
function determinant(i: Inputs): KitOk {
  const [k] = dims(choiceOf(SQ, i));
  const A = readGrid(i, 'A', k, k, 'the matrix');
  const { steps, add } = stepList();
  const d = detM(A);
  const label = `det ${asText(A)}`;
  const asks: KitOk['asks'] = [];
  if (k === 2) {
    const [[a, b], [c, e]] = A;
    add('Multiply down the diagonal', `${p(a)} · ${p(e)} = ${fmtR(a.mul(e))}`, undefined, 'ad');
    add('Multiply up the other diagonal', `${p(b)} · ${p(c)} = ${fmtR(b.mul(c))}`);
    add('Subtract', `${fmtR(a.mul(e))} - ${p(b.mul(c))} = ${fmtR(d)}`, undefined, 'det');
    asks.push(askNum({ id: 'ad', teach: 'For a 2 × 2 with rows a b and c d, the **determinant** is ad − bc.', prompt: 'What’s ad, down the main diagonal?', answer: a.mul(e).toNumber(), why: `${plain(p(a))} × ${plain(p(e))}.`, after: `ad = ${fmtR(a.mul(e))}` }));
  } else {
    add('Go along the top row, with signs +, −, +', A[0].map((v, c) => `${c === 1 ? '-' : c ? '+' : ''} ${p(v)} · "det"${plain(asText(minor(A, 0, c)))}`).join(' ').trim(), 'Each small grid is what’s left after crossing out that number’s row and column.', 'minor');
    const ms = A[0].map((_, c) => detM(minor(A, 0, c)));
    ms.forEach((v, c) => { const [[a, b], [e, f]] = minor(A, 0, c); add(`Small determinant ${c + 1}`, `${p(a)}·${p(f)} - ${p(b)}·${p(e)} = ${fmtR(v)}`, undefined, c === 0 ? 'minor' : undefined); });
    add('Put them together', `${A[0].map((v, c) => `${c === 1 ? '-' : c ? '+' : ''} ${p(v)}·${p(ms[c])}`).join(' ').trim()} = ${fmtR(d)}`, undefined, 'det');
    const [[a, b], [e, f]] = minor(A, 0, 0);
    asks.push(askNum({ id: 'minor', teach: 'Take the top-left number. Cross out its row and column: a 2 × 2 is left. Find that one’s ad − bc.', prompt: `What’s the determinant of $${plain(asText(minor(A, 0, 0)))}$?`, answer: ms[0].toNumber(), why: `${plain(`${p(a)}·${p(f)} - ${p(b)}·${p(e)}`)} = ${plain(fmtR(ms[0]))}.`, after: `${fmtR(A[0][0])} · ${p(ms[0])}` }));
  }
  asks.push(askNum({ id: 'det', teach: k === 2 ? 'Take away the other diagonal, bc.' : 'Do the same for the other two on the top row, with the signs going +, −, +.', prompt: 'So what’s the determinant?', answer: d.toNumber(), why: steps[steps.length - 1] ? `It’s ${plain(fmtR(d))}.` : '', after: `"det" = ${fmtR(d)}` }));
  return {
    ok: true, answer: `"det" = ${fmtR(d)}`, answerPlain: `det = ${plain(fmtR(d))}`, steps, label, asks,
    caption: d.isZero() ? 'A determinant of 0 means this matrix has no inverse: it squashes everything flat.' : k === 2 ? `It stretches areas by ${plain(fmtR(d.abs()))}${d.isNegative() ? ' and flips them over' : ''}.` : `It stretches volumes by ${plain(fmtR(d.abs()))}.`,
    figure: k === 2 ? <Row><MatrixView m={A} label="The matrix" tones={[['green', 'coral'], ['coral', 'green']]} /></Row> : <MatrixView m={A} label="The matrix" tones={A.map((r, a) => r.map(() => (a === 0 ? 'accent' : undefined)))} />,
    quantities: [{ key: 'det', label: 'Determinant', symbol: 'det', value: d.toNumber() }],
    guide: { goal: 'Find the determinant.', idea: 'The **determinant** is one number that says how much a matrix stretches area (or volume). If it’s 0, the matrix can’t be undone.', plan: k === 2 ? ['Multiply down one diagonal: ad.', 'Multiply the other: bc.', 'Subtract: ad − bc.'] : ['Walk along the top row.', 'For each number, cross out its row and column and find the small determinant.', 'Combine with signs +, −, +.'], watch: ['The middle one is subtracted in a 3 × 3.'], check: 'Swap two rows: the answer should just change sign.' },
  };
}

// ─── Inverse and AX = B ────────────────────────────────────────────────

/** Row reduction of [A | B], with each move written down. */
function reduce(A: M, B: M): { X: M; log: { title: string; rows: M }[] } | null {
  const k = A.length;
  const m = A.map((r, j) => [...r, ...B[j]]);
  const log: { title: string; rows: M }[] = [];
  const say = (title: string) => log.push({ title, rows: m.map((r) => [...r]) });
  for (let c = 0; c < k; c++) {
    const at = m.findIndex((r, j) => j >= c && !r[c].isZero());
    if (at < 0) return null;
    if (at !== c) { [m[at], m[c]] = [m[c], m[at]]; say(`Swap rows ${c + 1} and ${at + 1}`); }
    const f = m[c][c];
    if (!f.isOne()) { m[c] = m[c].map((v) => v.div(f)); say(`Divide row ${c + 1} by ${plain(fmtR(f))}`); }
    const did: string[] = [];
    for (let j = 0; j < k; j++) {
      const g = m[j][c];
      if (j === c || g.isZero()) continue;
      m[j] = m[j].map((v, q) => v.sub(g.mul(m[c][q])));
      did.push(`${g.isNegative() ? 'add' : 'subtract'} ${g.abs().isOne() ? '' : `${plain(fmtR(g.abs()))} × `}row ${c + 1} ${g.isNegative() ? 'to' : 'from'} row ${j + 1}`);
    }
    if (did.length) say(did.join(', then ').replace(/^./, (s) => s.toUpperCase()));
  }
  return { X: m.map((r) => r.slice(k)), log };
}
const bar = (rows: M, k: number): Markup => rows.map((r) => `"["${r.slice(0, k).map(fmtR).join(',  ')}  "|"  ${r.slice(k).map(fmtR).join(',  ')}"]"`).join('   ');

function inverse(i: Inputs): KitOk {
  const [k] = dims(choiceOf(SQ, i));
  const A = readGrid(i, 'A', k, k, 'the matrix');
  const d = detM(A);
  const { steps, add } = stepList();
  const label = `Inverse of ${asText(A)}`;
  const guide: KitOk['guide'] = { goal: 'Find the matrix that undoes this one.', idea: 'The **inverse** A⁻¹ is the matrix that turns A back into the identity (1s down the diagonal, 0s elsewhere). It’s the matrix version of dividing.', plan: k === 2 ? ['Find the determinant, ad − bc.', 'Swap a and d; change the signs of b and c.', 'Divide everything by the determinant.'] : ['Write A next to the identity.', 'Use row moves to turn A into the identity.', 'What the identity turned into is the inverse.'], watch: ['If the determinant is 0, there’s no inverse.'], check: 'Multiply A by your answer: you should get the identity.' };
  if (d.isZero()) {
    add('Find the determinant', '"det" = 0', 'Dividing by it is part of finding the inverse, and you can’t divide by 0.', 'det');
    return { ok: true, answer: '"No inverse"', answerPlain: 'No inverse', answerSize: 'lg', caption: 'The determinant is 0, so this matrix can’t be undone.', steps, label, guide, asks: [askNum({ id: 'det', teach: 'First check whether there is one: find the determinant.', prompt: 'What’s the determinant?', answer: 0, why: 'It’s 0, so there’s no inverse.', after: '"No inverse"' })] };
  }
  const I = A.map((_, r) => A.map((__, c) => R(r === c ? 1 : 0)));
  const { X, log } = reduce(A, I)!;
  if (k === 2) {
    const [[a, b], [c, e]] = A;
    add('Find the determinant', `${p(a)}·${p(e)} - ${p(b)}·${p(c)} = ${fmtR(d)}`, undefined, 'det');
    add('Swap a and d, and change the signs of b and c', `"["${fmtR(e)},  ${fmtR(b.neg())}"]"   "["${fmtR(c.neg())},  ${fmtR(a)}"]"`, undefined, 'swap');
    add(`Divide every number by ${plain(fmtR(d))}`, `${rowM(X[0])}   ${rowM(X[1])}`, undefined, 'one');
  } else {
    add('Find the determinant', `"det" = ${fmtR(d)}`, 'It isn’t 0, so there is an inverse.', 'det');
    add('Write A beside the identity', bar(A.map((r, j) => [...r, ...I[j]]), k));
    log.forEach((l) => add(l.title, bar(l.rows, k)));
    add('The right side is the inverse', X.map(rowM).join('   '), undefined, 'one');
  }
  return {
    ok: true, ...answerOf(X, 'The inverse'), steps, label, guide,
    details: d.abs().isOne() ? undefined : [{ label: 'Determinant', value: fmtR(d) }],
    figure: <Row><MatrixView m={A} label="A" /><Sign m="×" /><MatrixView m={X} label="Its inverse" /><Sign m="=" /><MatrixView m={I} label="The identity" /></Row>,
    asks: [
      askNum({ id: 'det', teach: 'Start with the determinant. If it’s 0, there’s no inverse.', prompt: 'What’s the determinant?', answer: d.toNumber(), why: k === 2 ? 'ad − bc.' : 'Along the top row, with signs +, −, +.', after: `"det" = ${fmtR(d)}` }),
      ...(k === 2 ? [askPick({ id: 'swap', teach: 'For a 2 × 2 there’s a shortcut.', prompt: 'What happens to a, b, c and d?', options: ['Swap a and d, flip the signs of b and c', 'Swap b and c, flip the signs of a and d', 'Turn every number into 1 over itself'], why: 'Then divide it all by the determinant.', after: `"["${fmtR(A[1][1])},  ${fmtR(A[0][1].neg())}"]"   "["${fmtR(A[1][0].neg())},  ${fmtR(A[0][0])}"]"` })] : []),
      askNum({ id: 'one', teach: k === 2 ? `Divide every number by ${plain(fmtR(d))}.` : 'Now use row moves to turn A into the identity, doing the same to the right side.', prompt: 'What’s the top-left number of the inverse?', answer: X[0][0].toNumber(), why: `The first row is ${plain(rowM(X[0]))}.`, after: X.map(rowM).join('   ') }),
    ],
  };
}

function system(i: Inputs): KitOk {
  const [k] = dims(choiceOf(SQ, i));
  const A = readGrid(i, 'A', k, k, 'the coefficients');
  const B = readGrid(i, 'V', k, 1, 'the right-hand side');
  const names = k === 2 ? ['x', 'y'] : ['x', 'y', 'z'];
  const { steps, add } = stepList();
  const eqs = A.map((r, j) => `${r.map((v, c) => (v.isZero() ? '' : `${v.isNegative() ? '- ' : '+ '}${v.abs().isOne() ? '' : fmtR(v.abs())}${names[c]}`)).filter(Boolean).join(' ').replace(/^\+ /, '').replace(/^- /, '-') || '0'} = ${fmtR(B[j][0])}`);
  const label = eqs.map(plain).join(', ');
  add('Write it as a grid', bar(A.map((r, j) => [...r, ...B[j]]), k), `Each row is an equation: ${plain(eqs[0])} is the first.`, 'grid');
  const got = reduce(A, B);
  const guide: KitOk['guide'] = { goal: `Solve ${k} equations for ${names.join(', ')}.`, idea: 'Strip the letters off and keep the numbers in a grid. Then use **row moves** (swap, multiply, add rows) until each row says “one letter = one number”. It’s elimination, written tidily.', plan: ['Write the numbers in a grid.', 'Make a 1 at the start of row 1, and 0s under and over it.', 'Do the same for the next column.', 'Read off the answers.'], watch: ['Whatever you do to a row, do to the whole row, past the bar too.'], check: 'Put your answers back into every equation.' };
  if (!got) {
    // Which kind of trouble? Compare ranks.
    const rank = (m: M) => { const w = m.map((r) => [...r]); let r = 0; for (let c = 0; c < w[0].length && r < w.length; c++) { const at = w.findIndex((q, j) => j >= r && !q[c].isZero()); if (at < 0) continue; [w[at], w[r]] = [w[r], w[at]]; for (let j = r + 1; j < w.length; j++) { const f = w[j][c].div(w[r][c]); w[j] = w[j].map((v, q) => v.sub(f.mul(w[r][q]))); } r++; } return r; };
    const many = rank(A) === rank(A.map((r, j) => [...r, ...B[j]]));
    add('The determinant is 0', many ? '"Infinitely many solutions"' : '"No solution"', many ? 'One equation just repeats the others, so there isn’t enough to pin down one answer.' : 'The equations contradict each other.', 'det');
    const answer = many ? '"Infinitely many solutions"' : '"No solution"';
    return { ok: true, answer, answerPlain: many ? 'Infinitely many solutions' : 'No solution', answerSize: 'lg', steps, label, guide, asks: [askNum({ id: 'det', teach: 'If the determinant of the coefficients is 0, there isn’t exactly one answer.', prompt: 'What’s the determinant here?', answer: 0, why: many ? 'The equations say the same thing twice.' : 'The equations contradict each other.', after: answer })] };
  }
  got.log.forEach((l) => add(l.title, bar(l.rows, k)));
  const xs = got.X.map((r) => r[0]);
  const answer = names.map((v, j) => `${v} = ${fmtR(xs[j])}`).join(',  ');
  add('Read it off', answer, undefined, 'x');
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label, guide,
    details: [{ label: 'Determinant', value: fmtR(detM(A)) }],
    figure: <Row><MatrixView m={A} label="The coefficients" /><MatrixView m={names.map((v) => [v])} label="The letters" /><Sign m="=" /><MatrixView m={B} label="The right-hand side" /></Row>,
    graph: k === 2 ? { text: plain(eqs[0]).replace(/−/g, '-'), more: [plain(eqs[1]).replace(/−/g, '-')], points: [[xs[0].toNumber(), xs[1].toNumber()]] } : undefined,
    things: eqs.map((e, j) => ({ kind: 'equation', key: `row${j}`, label: `Row ${j + 1} as an equation`, text: plain(e), typed: true })),
    quantities: names.map((v, j) => ({ key: v, label: v, symbol: v, value: xs[j].toNumber() })),
    asks: [
      askPick({ id: 'grid', teach: 'The letters just mark places, so leave them out and keep the numbers in a grid.', prompt: `Which row stands for $${eqs[1]}$?`, options: [...new Set([1, 0].map((j) => plain(`"["${[...A[j], B[j][0]].map(fmtR).join(',  ')}"]"`)).concat(plain(`"["${[B[1][0], ...A[1]].map(fmtR).join(',  ')}"]"`)))], why: 'The numbers in front of each letter, in order, then the right-hand side.', after: bar(A.map((r, j) => [...r, ...B[j]]), k) }),
      askNum({ id: 'x', teach: 'Use row moves to turn the left part into 1s down the diagonal and 0s everywhere else. Then each row reads “letter = number”.', prompt: `So what’s ${names[0]}?`, answer: xs[0].toNumber(), why: `${plain(answer)}.`, after: answer }),
    ],
  };
}

const cells = (r: Rng, rows: number, cols: number) => Array.from({ length: rows }, () => Array.from({ length: cols }, () => int(r, -5, 6)).join(' ')).join('; ');
const kit: KitDef = {
  modes: [
    { id: 'ops', label: 'Operations', title: 'A × B, A + B, A − B', fields: (i) => { const mult = choiceOf(OP, i) === '*'; const a = dims(choiceOf(SA, i)); return [OP, mult ? SA : { ...SA, label: 'Size' }, ...(mult ? [SB] : []), grid('A', 'A', a), grid('B', 'B', mult ? dims(choiceOf(SB, i)) : a)]; }, solve: combine, examples: [{ c_op: '*', c_a: '2x2', c_b: '2x2', A: '1 2; 3 4', B: '5 6; 7 8' }, { c_op: '*', c_a: '2x3', c_b: '3x2', A: '1 0 2; -1 3 1', B: '3 1; 2 1; 1 0' }, { c_op: '-', c_a: '2x2', A: '4 -1; 0 7', B: '2 5; -3 1' }], make: (r, cur) => { const mult = (cur.c_op || '*') === '*'; const a = dims(cur.c_a || '2x2'); const fit = pick(r, SB.options.filter((o) => dims(o.id)[0] === a[1])); const b = mult ? dims(fit.id) : a; return { c_op: cur.c_op || '*', c_a: cur.c_a || '2x2', ...(mult ? { c_b: fit.id } : {}), A: cells(r, ...a), B: cells(r, ...b) }; } },
    { id: 'det', label: 'Determinant', title: 'ad − bc, and its 3 × 3 cousin', fields: (i) => [SQ, grid('A', 'Matrix', dims(choiceOf(SQ, i)))], solve: determinant, examples: [{ c_n: '2x2', A: '3 8; 4 6' }, { c_n: '3x3', A: '6 1 1; 4 -2 5; 2 8 7' }], make: (r, cur) => { const k = dims(cur.c_n || '2x2'); return { c_n: cur.c_n || '2x2', A: cells(r, ...k) }; } },
    { id: 'inv', label: 'Inverse', title: 'The matrix that undoes A', fields: (i) => [SQ, grid('A', 'Matrix', dims(choiceOf(SQ, i)))], solve: inverse, examples: [{ c_n: '2x2', A: '4 7; 2 6' }, { c_n: '3x3', A: '1 2 3; 0 1 4; 5 6 0' }], make: (r, cur) => { const k = dims(cur.c_n || '2x2'); return { c_n: cur.c_n || '2x2', A: cells(r, ...k) }; } },
    { id: 'solve', label: 'System', title: 'Two or three equations at once', fields: (i) => { const k = dims(choiceOf(SQ, i)); return [{ ...SQ, label: 'Unknowns', options: [{ id: '2x2', label: 'x, y' }, { id: '3x3', label: 'x, y, z' }] }, grid('A', 'Numbers in front of the letters', k), grid('V', 'Right-hand side', [k[0], 1])]; }, solve: system, examples: [{ c_n: '3x3', A: '1 1 1; 0 2 5; 2 5 -1', V: '6; -4; 27' }, { c_n: '2x2', A: '2 3; 1 -1', V: '12; 1' }], make: (r, cur) => { const k = dims(cur.c_n || '3x3'); const A = Array.from({ length: k[0] }, (_, a) => Array.from({ length: k[0] }, (__, b) => (a === b ? nz(r, 1, 3) : int(r, -3, 3)))); const x = A.map(() => int(r, -4, 5)); return { c_n: cur.c_n || '3x3', A: A.map((q) => q.join(' ')).join('; '), V: A.map((q) => String(q.reduce((s, v, c) => s + v * x[c], 0))).join('; ') }; } },
  ],
  khan: [khan('unit', 'Matrices', 'https://www.khanacademy.org/math/precalculus/x9e81a4f98389efdf:matrices')],
};
export default kit;
