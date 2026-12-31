import type { Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, eqn, fail, has, int, n, np, num, pn, stepList, text, type Inputs, type KitMode, type KitOk } from '../kit';
import { Plot } from '../figures';
import { plain } from './geo';

/** The line of best fit through some points (least squares), and how well it fits. */

const shown = (t: string) => t.replace(/-/g, '−');
/** "(1, 2), (2, 4)", or all the x's and then all the y's: "1, 2, 3; 2, 4, 5". */
function read(src: string): [number, number][] {
  const t = src.replace(/[−–]/g, '-').replace(/\bx\s*[:=]|\by\s*[:=]/gi, ' ').trim();
  const value = (s: string) => Rational.parse(s.trim())?.toNumber() ?? fail(`“${s.trim().slice(0, 20)}” isn’t a number UJI can read.`, 'pts');
  let at: [number, number][];
  if (t.includes('(')) {
    at = [...t.matchAll(/\(\s*([^(),]+?)\s*,\s*([^(),]+?)\s*\)/g)].map((m): [number, number] => [value(m[1]), value(m[2])]);
    if (/[^\s,;]/.test(t.replace(/\(\s*[^(),]+?\s*,\s*[^(),]+?\s*\)/g, ''))) fail('Write each point like (2, 5), with commas between them.', 'pts');
  } else {
    const rows = t.split(/[;\n]/).map((r) => r.trim()).filter(Boolean);
    if (rows.length !== 2) return fail('Type points like (1, 2), (2, 4), or all the x’s, a semicolon, then all the y’s.', 'pts');
    const [xs, ys] = rows.map((r) => r.split(/[\s,]+/).filter(Boolean).map(value));
    if (xs.length !== ys.length) return fail(`There are ${xs.length} x’s and ${ys.length} y’s. Each x needs its own y.`, 'pts');
    at = xs.map((x, j): [number, number] => [x, ys[j]]);
  }
  if (at.length < 3) fail('A best-fit line needs at least three points.', 'pts');
  if (at.length > 100) fail('Up to 100 points at a time.', 'pts');
  if (at.some((p) => p.some((v) => Math.abs(v) > 1e12))) fail('Those numbers are too big for UJI to fit a line to.', 'pts');
  return at;
}

const line = (m: number, b: number, digits = 4): Markup => {
  const [M, B] = [Number(m.toPrecision(digits)), Number(b.toPrecision(digits))];
  if (!M) return n(B, digits);
  const mx = Math.abs(M) === 1 ? `${M < 0 ? '-' : ''}x` : `${n(M, digits)}x`;
  return B ? `${mx} ${B < 0 ? '-' : '+'} ${n(Math.abs(B), digits)}` : mx;
};
const strength = (r: number) => {
  const a = Math.abs(r);
  const way = r > 0 ? 'positive' : 'negative';
  return a > 1 - 1e-12 ? `Perfect, ${way}` : a >= 0.8 ? `Strong, ${way}` : a >= 0.5 ? `Moderate, ${way}` : a >= 0.2 ? `Weak, ${way}` : 'Hardly any';
};

export function bestLine(at: [number, number][]) {
  const N = at.length;
  const mean = (k: 0 | 1) => at.reduce((s, p) => s + p[k], 0) / N;
  const [mx, my] = [mean(0), mean(1)];
  const sum = (f: (p: [number, number]) => number) => at.reduce((s, p) => s + f(p), 0);
  const [sxx, syy, sxy] = [sum(([x]) => (x - mx) ** 2), sum(([, y]) => (y - my) ** 2), sum(([x, y]) => (x - mx) * (y - my))];
  const tidy = (v: number, by: number) => (Math.abs(v) < by * 1e-12 ? 0 : Number(v.toPrecision(12)));
  const m = tidy(sxy / sxx, Math.sqrt(syy / sxx) || 1);
  const b = tidy(my - m * mx, Math.abs(my) + Math.abs(m * mx));
  return { mx, my, sxx, syy, sxy: tidy(sxy, Math.sqrt(sxx * syy)), m, b, r: syy ? Math.max(-1, Math.min(1, tidy(sxy / Math.sqrt(sxx * syy), 1))) : null };
}

function fit(i: Inputs): KitOk {
  const at = read(text(i, 'pts', 'Type some points, like (1, 2), (2, 4), (3, 5).'));
  const N = at.length;
  if (at.every((p) => p[0] === at[0][0])) fail('Every x is the same, so the points sit straight up and down. That line has no slope.', 'pts');
  const { mx, my, sxx, sxy, m, b, r } = bestLine(at);
  const to = has(i, 'at') ? num(i, 'at', 'the x to predict at') : null;
  const guess = to === null ? null : m * to + b;
  const xs = at.map((p) => p[0]);
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
  const outside = to !== null && (to < lo || to > hi);
  const answer = `y ${[m, b].every((v) => eqn(v).startsWith('=')) ? '=' : '≈'} ${line(m, b)}`;
  const { steps, add } = stepList();
  const few = N <= 6;
  add('Find the mean of the x’s and of the y’s', `x̄ ${eqn(mx)},   ȳ ${eqn(my)}`, 'The best-fit line always goes through this middle point.', 'mean');
  add('How far is each x from its mean, squared? Add them up', `${few ? `${xs.map((x) => `(${n(x)} - ${pn(mx)})^2`).join(' + ')} ` : '"total" '}${eqn(sxx)}`, undefined, 'sxx');
  add('Multiply each x’s distance by its y’s distance. Add those up', `${few ? `${at.map(([x, y]) => `(${n(x - mx)})(${n(y - my)})`).join(' + ')} ` : '"total" '}${eqn(sxy)}`, 'Points that are high on both, or low on both, make this bigger.', 'sxy');
  add('Slope: divide them', `m = {${n(sxy)}/${n(sxx)}} ${eqn(m)}`, undefined, 'm');
  add('Intercept: make it go through the middle', `b = ȳ - m x̄ = ${n(my)} - ${pn(m)} · ${pn(mx)} ${eqn(b)}`, undefined, 'b');
  add('Put them together', answer, undefined, 'line');
  if (guess !== null) add(`Put x = ${np(to!)} in`, `y ≈ ${n(m)} · ${pn(to!)} ${b < 0 ? '-' : '+'} ${n(Math.abs(b))} ${eqn(guess)}`, outside ? 'That’s outside the points you have, so don’t trust it too much.' : undefined, 'at');
  const flat = 'The y’s are all the same, so there’s nothing for x to explain.';
  const pad = (hi - lo) * 0.12;
  const [left, right] = [Math.min(lo, to ?? lo) - pad, Math.max(hi, to ?? hi) + pad];
  const full = (v: number) => String(Number(v.toPrecision(8)));
  const said = r === null ? 'none' : strength(r);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Best-fit line through ${N} points`,
    caption: guess !== null ? `At x = ${np(to!)} it says y is about ${np(guess)}.${outside ? ' That’s past your points, so be careful with it.' : ''}` : r === null ? flat : `${said.replace(/^Hardly any$/, 'Hardly any pattern')}: ${r ** 2 > 0.995 ? 'almost all' : `about ${Math.round(r * r * 100)}%`} of the ups and downs in y follow the line.`,
    details: [
      ...(guess !== null ? [{ label: `y when x = ${np(to!)}`, value: n(guess) }] : []),
      { label: 'Slope', value: n(m) }, { label: 'y-intercept', value: n(b) },
      ...(r !== null ? [{ label: 'Correlation r', value: n(r) }, { label: 'r²', value: n(r * r) }, { label: 'How strong', value: `"${said}"` }] : []),
    ],
    figure: (
      <Plot label="The points and their best-fit line" x={[left, right]} h={210}
        paths={at.length <= 30 ? at.map(([x, y]) => ({ pts: [[x, y], [x, m * x + b]] as [number, number][], tone: 'coral' as const, faint: true })) : []}
        curves={[{ f: (x) => m * x + b, tone: 'accent' }]}
        points={[...at.map(([x, y]) => ({ x, y, tone: 'ink' as const })), ...(guess !== null ? [{ x: to!, y: guess, open: true, tone: 'coral' as const }] : [])]} />
    ),
    graph: { text: `y = ${full(m)}x ${b < 0 ? '-' : '+'} ${full(Math.abs(b))}`, points: guess !== null ? [[to!, guess]] : [] },
    things: [
      { kind: 'list', key: 'data', label: 'The points', cols: [{ name: 'x', symbol: 'x', values: xs }, { name: 'y', symbol: 'y', values: at.map((p) => p[1]) }] },
      { kind: 'equation', key: 'fit', label: 'The best-fit line', text: `y = ${full(m)}x ${b < 0 ? '−' : '+'} ${full(Math.abs(b))}` },
    ],
    quantities: [{ key: 'm', label: 'Slope', symbol: 'm', value: m }, { key: 'b', label: 'y-intercept', symbol: 'b', value: b }, ...(r !== null ? [{ key: 'r', label: 'Correlation', symbol: 'r', value: r }] : []), ...(guess !== null ? [{ key: 'y', label: 'Predicted y', symbol: 'y', value: guess }] : [])],
    asks: [
      askNum({ id: 'mx', teach: 'The best-fit line always goes through the **middle point**: the mean of the x’s and the mean of the y’s.', prompt: 'What’s the mean of the x’s?', answer: mx, places: 2, why: `They add to ${np(xs.reduce((p, q) => p + q, 0))}, and there are ${N}.`, after: `x̄ ${eqn(mx)}` }),
      askNum({ id: 'my', teach: 'Same again for the y’s.', prompt: 'And the mean of the y’s?', answer: my, places: 2, why: `They add to ${np(at.reduce((p, q) => p + q[1], 0))}.`, after: `ȳ ${eqn(my)}` }),
      askNum({ id: 'm', teach: `Adding up all the distances gives ${np(sxy)} (x and y together) and ${np(sxx)} (x on its own). The **slope** is the first over the second.`, prompt: 'What’s the slope?', answer: m, places: 2, slip: sxy && m !== 1 && m !== -1 ? [[sxx / sxy, 'That’s upside down: x and y together goes on top.']] : [], why: `${np(sxy)} ÷ ${np(sxx)}.`, after: `m ${eqn(m)}` }),
      askNum({ id: 'b', teach: 'Now slide the line up or down until it goes through the middle point: **b = ȳ − m·x̄**.', prompt: 'What’s the y-intercept?', answer: b, places: 2, why: `${np(my)} − ${shown(np(m))} × ${np(mx)}.`, after: answer }),
      ...(r !== null ? [askPick({ id: 'r', teach: '**r** says how well a line fits. Close to 1 or −1 means the points hug it; close to 0 means there’s hardly a line at all.', prompt: `Here r is about ${np(Number(r.toPrecision(2)))}. How would you describe that?`, options: [said, ...['Strong, positive', 'Strong, negative', 'Hardly any', 'Weak, positive'].filter((o) => o !== said && !(said.startsWith('Perfect') && o === said.replace('Perfect', 'Strong')))].slice(0, 3), why: r < 0 ? 'Negative because y goes down as x goes up.' : r > 0 ? 'Positive because y goes up as x goes up.' : 'x tells you nothing about y here.', after: `r ${eqn(r)}` })] : []),
    ],
    guide: {
      goal: 'Find the straight line that comes closest to all the points.', idea: 'No line hits every point, so the **line of best fit** keeps the misses as small as it can. The faint lines in the picture are the misses, called **residuals**.',
      plan: ['Find the mean of the x’s and the y’s.', 'Slope: (x and y distances multiplied, added up) ÷ (x distances squared, added up).', 'Intercept: b = ȳ − m·x̄.'],
      vocab: [{ term: 'residual', meaning: 'how far a point is above or below the line' }, { term: 'r', meaning: 'correlation: from −1 to 1, how close the points are to a line' }],
      watch: ['A strong correlation doesn’t mean one thing causes the other.', 'Predicting far outside your points is a gamble.'], check: 'Put the mean of the x’s in. You should get the mean of the y’s.',
    },
  };
}

export const bestFitMode: KitMode = {
  id: 'line', label: 'Best-fit line', title: 'The line closest to your points, and how well it fits', solve: fit,
  fields: [{ kind: 'expr', key: 'pts', label: 'Your points', placeholder: '(1, 2), (2, 4), (3, 5), (4, 8)', hint: 'Or all the x’s, a semicolon, then all the y’s: 1, 2, 3; 2, 4, 5' }, { kind: 'num', key: 'at', label: 'Predict y when x is', placeholder: '6', optional: true }],
  examples: [{ pts: '(1, 2), (2, 4), (3, 5), (4, 8)', at: '6' }, { pts: '(1, 65), (2, 70), (3, 74), (4, 83), (5, 88)' }, { pts: '(0, 20), (2, 17), (4, 15), (6, 10), (8, 9)' }],
  make: (r, cur): Inputs => { const [m, b] = [int(r, -4, 5) || 2, int(r, 0, 12)]; const N = int(r, 4, 6); return { pts: Array.from({ length: N }, (_, k) => `(${k + 1}, ${m * (k + 1) + b + int(r, -2, 2)})`).join(', '), ...(cur.at ? { at: String(N + int(r, 1, 3)) } : {}) }; },
};
