import { Rational } from '../../math/rational';
import { fmtR, toPlain, type Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, has, int, khan, np, nz, pick, rat, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import type { Thing } from '../../links/things';
import { Plot } from '../figures';
import { Chips, Wave } from '../toys';

/** Transformations: moving, stretching and flipping a graph, and moving a shape on a grid. */

const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const ord = (k: number) => (k < 0 ? `−${Math.abs(k)}` : String(k));

interface Parent { id: string; label: string; f: (x: number) => number; /** The rule with `u` for the inside. */ m: (u: Markup, atom: boolean) => Markup; text: (u: string) => string; point: [number, number]; pointName: string; x: [number, number] }
const wrap = (u: Markup, atom: boolean) => (atom ? u : `(${u})`);
const PARENTS: Parent[] = [
  { id: 'sq', label: 'x²', f: (v) => v * v, m: (u, a) => `${wrap(u, a)}^{2}`, text: (u) => `(${u})^2`, point: [1, 1], pointName: 'vertex', x: [-7, 7] },
  { id: 'abs', label: '|x|', f: Math.abs, m: (u) => `|${u}|`, text: (u) => `abs(${u})`, point: [1, 1], pointName: 'corner', x: [-7, 7] },
  { id: 'root', label: '√x', f: (v) => (v < 0 ? NaN : Math.sqrt(v)), m: (u) => `√{${u}}`, text: (u) => `sqrt(${u})`, point: [1, 1], pointName: 'starting point', x: [-7, 9] },
  { id: 'cube', label: 'x³', f: (v) => v ** 3, m: (u, a) => `${wrap(u, a)}^{3}`, text: (u) => `(${u})^3`, point: [1, 1], pointName: 'center', x: [-7, 7] },
  { id: 'inv', label: '1/x', f: (v) => (v === 0 ? NaN : 1 / v), m: (u) => `{1/${u}}`, text: (u) => `1/(${u})`, point: [1, 1], pointName: 'center', x: [-7, 7] },
  { id: 'exp', label: '2ˣ', f: (v) => 2 ** v, m: (u) => `2^{${u}}`, text: (u) => `2^(${u})`, point: [0, 1], pointName: 'level line', x: [-7, 7] },
  { id: 'sin', label: 'sin x', f: Math.sin, m: (u) => `sin(${u})`, text: (u) => `sin(${u})`, point: [0, 0], pointName: 'middle', x: [-8, 8] },
];
const parentOf = (i: Inputs) => PARENTS.find((p) => p.id === i.c_parent) ?? PARENTS[0];

interface Move { a: Rational; b: Rational; h: Rational; k: Rational }
/** y = a·f(b(x − h)) + k */
function ruleOf(p: Parent, { a, b, h, k }: Move): Markup {
  const shift = h.isZero() ? 'x' : `x ${h.isNegative() ? '+' : '-'} ${fmtR(h.abs())}`;
  const u = b.isOne() ? shift : `${b.neg().isOne() ? '-' : fmtR(b)}${h.isZero() ? 'x' : `(${shift})`}`;
  const body = p.m(u, u === 'x');
  const front = a.isOne() ? body : a.neg().isOne() ? `-${body}` : `${fmtR(a)}${/^[\d{]/.test(body) ? ' · ' : ''}${body}`;
  return `y = ${front}${k.isZero() ? '' : ` ${k.isNegative() ? '-' : '+'} ${fmtR(k.abs())}`}`;
}
const at = (p: Parent, m: Move) => {
  const [a, b, h, k] = [m.a, m.b, m.h, m.k].map((r) => r.toNumber());
  return (x: number) => a * p.f(b * (x - h)) + k;
};

const PARENT: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_parent', label: '', inPicture: true, options: PARENTS.map((p) => ({ id: p.id, label: p.label })) };
const FIELDS: KitField[] = [
  { kind: 'num', key: 'a', label: 'a: stretch up', placeholder: '1', optional: true },
  { kind: 'num', key: 'h', label: 'h: right', placeholder: '0', optional: true },
  { kind: 'num', key: 'k', label: 'k: up', placeholder: '0', optional: true },
  { kind: 'num', key: 'b', label: 'b: squeeze in', placeholder: '1', optional: true },
];
const val = (i: Inputs, key: string, or: number) => (has(i, key) ? (Rational.parse(i[key]) ?? R(or)) : R(or));
const moveOf = (i: Inputs): Move => ({ a: val(i, 'a', 1), b: val(i, 'b', 1), h: val(i, 'h', 0), k: val(i, 'k', 0) });

function Live({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const p = parentOf(i);
  const m = moveOf(i);
  const f = at(p, m);
  const num = (r: Rational) => np(r.toNumber());
  return (
    <div className="kit-live">
      <Chips label="Parent function" value={p.id} options={PARENTS.map((q) => ({ id: q.id, label: q.label }))} onChange={(v) => set({ c_parent: v })} />
      <Plot label={`${p.label} and the moved graph`} x={p.x} y={[-7, 7]} square h={210} curves={[{ f: p.f, dash: true, tone: 'ink' }, { f }]} />
      <Wave label="Stretch a" value={m.a.toNumber()} min={-3} max={3} step={0.5} onChange={(v) => set({ a: String(v) })} format={() => num(m.a)} />
      <Wave label="Right h" value={m.h.toNumber()} min={-5} max={5} onChange={(v) => set({ h: String(v) })} format={() => num(m.h)} tone="coral" />
      <Wave label="Up k" value={m.k.toNumber()} min={-5} max={5} onChange={(v) => set({ k: String(v) })} format={() => num(m.k)} tone="green" />
    </div>
  );
}

function graphs(i: Inputs): KitOk {
  const p = parentOf(i);
  const m: Move = { a: has(i, 'a') ? rat(i, 'a', 'a') : R(1), b: has(i, 'b') ? rat(i, 'b', 'b') : R(1), h: has(i, 'h') ? rat(i, 'h', 'h') : R(0), k: has(i, 'k') ? rat(i, 'k', 'k') : R(0) };
  if (m.a.isZero()) fail('With a = 0 the whole graph is squashed flat. Pick another a.', 'a');
  if (m.b.isZero()) fail('With b = 0 there’s no x left. Pick another b.', 'b');
  const { a, b, h, k } = m;
  const same = a.isOne() && b.isOne() && h.isZero() && k.isZero();
  if (same) fail('That’s the parent function itself. Change a, b, h or k to move it.', 'a');
  const { steps, add } = stepList();
  const rule = ruleOf(p, m);
  const words: string[] = [];
  const cur: Move = { a: R(1), b: R(1), h: R(0), k: R(0) };
  const say = (title: string, note: string, lesson?: string) => {
    words.push(title);
    add(title, ruleOf(p, cur), note, lesson);
  };
  add('Start with the parent', ruleOf(p, cur));
  if (!b.isOne()) {
    cur.b = b;
    const s = b.abs();
    if (b.isNegative()) words.push('Flip left to right');
    if (!s.isOne()) words.push(s.toNumber() > 1 ? `Squeeze in sideways by ${plain(fmtR(s))}` : `Stretch out sideways by ${plain(fmtR(s.recip()))}`);
    add([b.isNegative() ? 'flip left to right' : '', s.isOne() ? '' : s.toNumber() > 1 ? `squeeze in sideways by ${plain(fmtR(s))}` : `stretch out sideways by ${plain(fmtR(s.recip()))}`].filter(Boolean).join(' and ').replace(/^./, (c) => c.toUpperCase()), ruleOf(p, cur), 'Inside the brackets things work backwards: a bigger number makes it narrower.');
  }
  if (!h.isZero()) {
    cur.h = h;
    say(`Slide ${h.isNegative() ? 'left' : 'right'} ${plain(fmtR(h.abs()))}`, `Inside, it’s the opposite of what it looks like: x ${h.isNegative() ? '+' : '−'} ${plain(fmtR(h.abs()))} goes ${h.isNegative() ? 'left' : 'right'}.`, 'h');
  }
  if (!a.isOne()) {
    cur.a = a;
    const s = a.abs();
    const flips = a.isNegative();
    const title = [flips ? 'Flip upside down' : '', s.isOne() ? '' : `${s.toNumber() > 1 ? 'stretch' : 'squash'} up and down by ${plain(fmtR(s))}`].filter(Boolean).join(' and ').replace(/^./, (c) => c.toUpperCase());
    say(title, flips ? 'A minus in front turns every height over the x-axis.' : 'Every height is multiplied by a.', 'a');
  }
  if (!k.isZero()) {
    cur.k = k;
    say(`Slide ${k.isNegative() ? 'down' : 'up'} ${plain(fmtR(k.abs()))}`, 'Outside, it does just what it says.', 'k');
  }
  const [px, py] = p.point;
  const nx = R(px).div(b).add(h);
  const ny = R(py).mul(a).add(k);
  const anchor = p.id === 'exp' ? `y = ${fmtR(k)}` : `(${fmtR(h)}, ${fmtR(k)})`;
  const asks: KitOk['asks'] = [];
  const dir = (r: Rational, pos: string, neg: string) => (r.isNegative() ? neg : pos);
  if (!h.isZero()) asks.push(askPick({ id: 'h', teach: 'Numbers **inside** with the x move the graph sideways, and they work backwards: x − 3 moves it **right** 3.', prompt: `The inside has $x ${h.isNegative() ? '+' : '-'} ${fmtR(h.abs())}$. Which way does the graph slide?`, options: [`${dir(h, 'Right', 'Left')} ${plain(fmtR(h.abs()))}`, `${dir(h, 'Left', 'Right')} ${plain(fmtR(h.abs()))}`, `Up ${plain(fmtR(h.abs()))}`], why: `The same height now needs an x that’s ${plain(fmtR(h.abs()))} ${dir(h, 'bigger', 'smaller')}.`, after: ruleOf(p, { ...m, a: R(1), k: R(0) }) }));
  if (!a.isOne()) asks.push(askPick({ id: 'a', teach: 'The number **in front** multiplies every height. A minus sign flips the graph upside down.', prompt: `What does the $${fmtR(a)}$ in front do?`, options: [`${a.isNegative() ? 'Flips it' : 'No flip'}${a.abs().isOne() ? '' : `, ${a.abs().toNumber() > 1 ? 'and makes it taller' : 'and makes it shorter'}`}`, `${a.isNegative() ? 'No flip' : 'Flips it'}${a.abs().isOne() ? '' : `, ${a.abs().toNumber() > 1 ? 'and makes it taller' : 'and makes it shorter'}`}`, 'Slides it sideways'], why: 'Heights get multiplied by a.', after: ruleOf(p, { ...m, k: R(0) }) }));
  if (!k.isZero()) asks.push(askPick({ id: 'k', teach: 'A number added **outside** moves the whole graph up or down, exactly as it says.', prompt: `And the $${k.isNegative() ? '-' : '+'} ${fmtR(k.abs())}$ on the end?`, options: [`${dir(k, 'Up', 'Down')} ${plain(fmtR(k.abs()))}`, `${dir(k, 'Down', 'Up')} ${plain(fmtR(k.abs()))}`, `${dir(k, 'Right', 'Left')} ${plain(fmtR(k.abs()))}`], why: 'It’s added to every height.', after: rule }));
  asks.push(askNum({ id: 'pt', teach: `Follow one point. (${px}, ${py}) is on the parent. Its x becomes x ÷ b + h, and its y becomes a × y + k.`, prompt: `What’s the new y for the point that started at (${px}, ${py})?`, answer: ny.toNumber(), why: `${plain(fmtR(a))} × ${py} + ${k.isNegative() ? `(${plain(fmtR(k))})` : plain(fmtR(k))} = ${plain(fmtR(ny))}.`, after: `(${px}, ${py}) → (${fmtR(nx)}, ${fmtR(ny)})` }));
  add('Follow a point to check', `(${px}, ${py}) → (${fmtR(nx)}, ${fmtR(ny)})`, 'x goes to x ÷ b + h, and y goes to a × y + k.', 'pt');
  const f = at(p, m);
  const label = plain(rule);
  // The rule as the graph reads it, leaving out the 1s and 0s: 2(x - 3)^2 + 1.
  const inside = h.isZero() ? 'x' : `x ${h.isNegative() ? '+' : '-'} ${h.abs().toString()}`;
  const times = (r: Rational, t: string) => (r.isOne() ? t : r.neg().isOne() ? `-${t}` : `${r.isInteger() ? r.toString() : `(${r.toString()})`}*${t}`);
  const g = p.text(b.isOne() ? inside : times(b, h.isZero() ? 'x' : `(${inside})`)).replace(/\((x)\)(?!\w)/, (m0, x: string, at: number, all: string) => (/[a-z]$/.test(all.slice(0, at)) ? m0 : x));
  return {
    ok: true, answer: rule, answerPlain: label, answerSize: 'lg', steps, label,
    caption: `${words.join(', then ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}.`,
    details: [{ label: p.id === 'exp' ? 'Level line (asymptote)' : `New ${p.pointName}`, value: anchor }, { label: 'Any point moves to', value: `(x, y) → (${b.isOne() ? 'x' : `{x/${b.isInteger() ? b.toString() : `(${fmtR(b)})`}}`}${h.isZero() ? '' : ` ${h.isNegative() ? '-' : '+'} ${fmtR(h.abs())}`}, ${a.isOne() ? 'y' : a.neg().isOne() ? '-y' : `${fmtR(a)}y`}${k.isZero() ? '' : ` ${k.isNegative() ? '-' : '+'} ${fmtR(k.abs())}`})` }],
    figure: <Plot label="Before (dashed) and after" x={[Math.min(p.x[0], h.toNumber() - 5), Math.max(p.x[1], h.toNumber() + 5)]} y={[Math.min(-6, k.toNumber() - 5), Math.max(6, k.toNumber() + 5)]} square h={240} curves={[{ f: p.f, dash: true, tone: 'ink' }, { f }]} points={[{ x: px, y: py, tone: 'ink' }, { x: nx.toNumber(), y: ny.toNumber(), label: `(${plain(fmtR(nx))}, ${plain(fmtR(ny))})` }]} />,
    graph: { text: `y = ${times(a, /^1\//.test(g) && !a.isOne() ? `(${g})` : g)}${k.isZero() ? '' : ` ${k.isNegative() ? '-' : '+'} ${k.abs().toString()}`}`, more: [`y = ${p.text('x').replace(/^\(x\)/, 'x').replace(/\/\(x\)/, '/x')}`], points: [[nx.toNumber(), ny.toNumber()]] },
    asks,
    guide: { goal: `Turn the graph of ${p.label} into ${label}.`, idea: 'Every graph in a family is the **parent** moved about. In $y = a f(b(x - h)) + k$: h and k slide it, a and b stretch it, and minus signs flip it.', plan: ['Inside first: sideways moves (they work backwards).', 'Then a: stretch or flip up and down.', 'Then k: slide up or down.'], watch: ['x − 3 goes right, not left.', 'Stretch before you slide up: order matters.'], check: 'Pick an easy point on the parent, move it, and put its new x into your rule.' },
  };
}

// ─── Moving a shape on a grid ──────────────────────────────────────────

type Pt = [Rational, Rational];
const GRID_MOVES: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_move', label: '', options: [{ id: 'slide', label: 'Slide' }, { id: 'reflect', label: 'Reflect' }, { id: 'rotate', label: 'Rotate' }, { id: 'dilate', label: 'Resize' }] };
const MIRROR: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_line', label: 'Mirror line', options: [{ id: 'x', label: 'x-axis' }, { id: 'y', label: 'y-axis' }, { id: 'd', label: 'y = x' }, { id: 'n', label: 'y = −x' }] };
const TURN: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_turn', label: 'Counterclockwise', options: [{ id: '90', label: '90°' }, { id: '180', label: '180°' }, { id: '270', label: '270°' }] };

function shape(src: string): Pt[] {
  const out = [...src.replace(/[−–]/g, '-').matchAll(/\(\s*([-\d./]+)\s*,\s*([-\d./]+)\s*\)/g)].map((m): Pt => {
    const [a, b] = [Rational.parse(m[1]), Rational.parse(m[2])];
    return a && b ? [a, b] : fail(`I can’t read the point (${m[1]}, ${m[2]}).`, 'pts');
  });
  if (!out.length) fail('Type points like (1, 2), (4, 2), (4, 6).', 'pts');
  if (out.length > 8) fail('Up to 8 points at a time.', 'pts');
  return out;
}
const ptM = ([a, b]: Pt): Markup => `(${fmtR(a)}, ${fmtR(b)})`;

/** The shape before (dashed) and after. One or two points aren't a polygon. */
function movedShapes(from: [number, number][], to: [number, number][], name: (k: number) => string): Thing[] {
  if (from.length === 1) return [{ kind: 'points', key: 'from', label: 'Before', at: from, names: ['A'] }, { kind: 'points', key: 'to', label: 'After', at: to, names: ['A′'] }];
  const shape = from.length === 2 ? 'segment' : 'polygon';
  return [
    { kind: 'shape', shape, key: 'from', label: 'Before', at: from, names: from.map((_, k) => name(k)), before: true },
    { kind: 'shape', shape, key: 'to', label: 'The moved shape', at: to, names: to.map((_, k) => `${name(k)}′`) },
  ];
}

function moves(i: Inputs): KitOk {
  const pts = shape(text(i, 'pts', 'Type the corners, like (1, 2), (4, 2), (4, 6).'));
  const kind = choiceOf(GRID_MOVES, i);
  const { steps, add } = stepList();
  let go: (p: Pt) => Pt;
  let ruleM: Markup;
  let what: string;
  let rigid = 'The shape stays the same size: only its place or direction changes.';
  let decoy: Markup[];
  const line = choiceOf(MIRROR, i);
  if (kind === 'slide') {
    const [dx, dy] = [rat(i, 'dx', 'how far right'), rat(i, 'dy', 'how far up')];
    go = ([a, b]) => [a.add(dx), b.add(dy)];
    const part = (v: string, d: Rational) => (d.isZero() ? v : `${v} ${d.isNegative() ? '-' : '+'} ${fmtR(d.abs())}`);
    ruleM = `(${part('x', dx)}, ${part('y', dy)})`;
    decoy = [`(${part('x', dy)}, ${part('y', dx)})`, `(${part('x', dx.neg())}, ${part('y', dy.neg())})`];
    what = `Slide ${dx.isNegative() ? 'left' : 'right'} ${plain(fmtR(dx.abs()))}, ${dy.isNegative() ? 'down' : 'up'} ${plain(fmtR(dy.abs()))}`;
  } else if (kind === 'reflect') {
    const rules: Record<string, [Markup, (p: Pt) => Pt, string]> = { x: ['(x, -y)', ([a, b]) => [a, b.neg()], 'the x-axis'], y: ['(-x, y)', ([a, b]) => [a.neg(), b], 'the y-axis'], d: ['(y, x)', ([a, b]) => [b, a], 'the line y = x'], n: ['(-y, -x)', ([a, b]) => [b.neg(), a.neg()], 'the line y = −x'] };
    [ruleM, go] = rules[line];
    what = `Reflect in ${rules[line][2]}`;
    decoy = Object.values(rules).map((r) => r[0]).filter((m) => m !== ruleM);
    rigid = 'A reflection keeps the size but swaps left and right, like a mirror.';
  } else if (kind === 'rotate') {
    const t = choiceOf(TURN, i);
    const rules: Record<string, [Markup, (p: Pt) => Pt]> = { 90: ['(-y, x)', ([a, b]) => [b.neg(), a]], 180: ['(-x, -y)', ([a, b]) => [a.neg(), b.neg()]], 270: ['(y, -x)', ([a, b]) => [b, a.neg()]] };
    [ruleM, go] = rules[t];
    what = `Rotate ${t}° counterclockwise about the origin`;
    decoy = Object.values(rules).map((r) => r[0]).filter((m) => m !== ruleM);
  } else {
    const s = rat(i, 's', 'the scale factor');
    if (s.isZero()) fail('A scale factor of 0 squashes everything to one point.', 's');
    go = ([a, b]) => [a.mul(s), b.mul(s)];
    const S = fmtR(s) === '-1' ? '-' : fmtR(s);
    ruleM = `(${S}x, ${S}y)`;
    what = `Resize by ${plain(S)} from the origin`;
    decoy = [`(x + ${S}, y + ${S})`, `({x/${S.startsWith('{') ? `(${S})` : S}}, {y/${S.startsWith('{') ? `(${S})` : S}})`];
    rigid = s.abs().isOne() ? 'Nothing changes size: the shape turns halfway around the origin.' : `Every length is ${plain(fmtR(s.abs()))} times as long, and the area is ${plain(fmtR(s.mul(s)))} times as big. The angles don’t change.`;
  }
  const out = pts.map(go);
  add('The rule', `(x, y) → ${ruleM}`, rigid, 'rule');
  const name = (k: number) => String.fromCharCode(65 + k);
  pts.forEach((p, k) => add(`Move ${name(k)}`, `${name(k)}${ptM(p)} → ${name(k)}′${ptM(out[k])}`, undefined, k === 0 ? 'x' : undefined));
  const answer = out.map((p, k) => `${name(k)}′${ptM(p)}`).join(',  ');
  const label = `${what}: ${pts.map((p) => plain(ptM(p))).join(', ')}`;
  const nums = (ps: Pt[]) => ps.map(([a, b]): [number, number] => [a.toNumber(), b.toNumber()]);
  const all = [...nums(pts), ...nums(out), [0, 0] as [number, number]];
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const span = (v: number[]): [number, number] => [Math.min(...v) - 1.5, Math.max(...v) + 1.5];
  const reach = Math.max(...all.flat().map(Math.abs)) + 1;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label, caption: rigid,
    details: [{ label: 'Rule', value: `(x, y) → ${ruleM}` }],
    things: movedShapes(nums(pts), nums(out), name),
    figure: (
      <Plot label="Before (gray) and after" x={span(xs)} y={span(ys)} square h={260}
        paths={[...(kind === 'reflect' && (line === 'd' || line === 'n') ? [{ pts: [[-reach, line === 'd' ? -reach : reach], [reach, line === 'd' ? reach : -reach]] as [number, number][], dash: true, tone: 'green' as const }] : []), { pts: nums(pts), close: pts.length > 2, fill: pts.length > 2, tone: 'ink' }, { pts: nums(out), close: pts.length > 2, fill: pts.length > 2 }]}
        points={[...nums(pts).map(([x, y], k) => ({ x, y, label: name(k), tone: 'ink' as const })), ...nums(out).map(([x, y], k) => ({ x, y, label: `${name(k)}′` }))]} />
    ),
    asks: [
      askPick({ id: 'rule', teach: kind === 'slide' ? 'A **slide** (translation) adds the same amount to every x, and the same amount to every y.' : kind === 'reflect' ? 'A **reflection** puts each point the same distance on the other side of the mirror line.' : kind === 'rotate' ? 'A **rotation** turns everything about a center. Counterclockwise is the positive way.' : 'A **dilation** multiplies every distance from the center by the scale factor.', prompt: `Where does (x, y) go? ${what}.`, options: [plain(ruleM), ...decoy.map(plain)].filter((s, k, a) => a.indexOf(s) === k), why: rigid, after: `(x, y) → ${ruleM}` }),
      askNum({ id: 'x', teach: `Use the rule on A${plain(ptM(pts[0]))}.`, prompt: 'What’s the new x of A?', answer: out[0][0].toNumber(), why: `A goes to ${plain(ptM(out[0]))}.`, after: `A′${ptM(out[0])}` }),
    ],
    guide: { goal: `${what}.`, idea: 'Every one of these moves is a **rule for one point**. Do the same thing to each corner, then join them up again.', plan: ['Write the rule for (x, y).', 'Use it on each corner.', 'Join the new corners in the same order.'], vocab: [{ term: 'image', meaning: 'the shape after it’s moved; its corners get a little mark: A′' }], check: kind === 'dilate' ? 'Measure one side before and after: it should be the scale factor times as long.' : 'Measure one side before and after: the length shouldn’t change.' },
  };
}

const small = (r: () => number, lo: number, hi: number) => ord(nz(r, lo, hi));
const kit: KitDef = {
  modes: [
    { id: 'graph', label: 'Graphs', title: 'Slide, stretch and flip a function', fields: [PARENT, ...FIELDS], live: (i, set) => <Live i={i} set={set} />, solve: graphs, examples: [{ c_parent: 'sq', a: '2', h: '3', k: '1' }, { c_parent: 'abs', a: '−1', h: '−2', k: '4' }, { c_parent: 'root', a: '1', h: '4', k: '−3' }, { c_parent: 'sin', a: '3', b: '2', k: '1' }], make: (r, cur) => ({ c_parent: cur.c_parent ?? 'sq', a: pick(r, ['2', '−1', '−2', '1/2', '3']), h: small(r, -5, 5), k: small(r, -5, 5), b: '' }) },
    {
      id: 'grid', label: 'Shapes', title: 'Slide, reflect, rotate or resize a shape on a grid',
      fields: (i) => {
        const kind = choiceOf(GRID_MOVES, i);
        return [GRID_MOVES, ...(kind === 'reflect' ? [MIRROR] : kind === 'rotate' ? [TURN] : []), { kind: 'expr', key: 'pts', label: 'Corners', placeholder: '(1, 2), (4, 2), (4, 6)' }, ...(kind === 'slide' ? ([{ kind: 'num', key: 'dx', label: 'Right (− for left)', placeholder: '5' }, { kind: 'num', key: 'dy', label: 'Up (− for down)', placeholder: '−3' }] as KitField[]) : kind === 'dilate' ? ([{ kind: 'num', key: 's', label: 'Scale factor', placeholder: '2' }] as KitField[]) : [])];
      },
      solve: moves,
      examples: [{ c_move: 'slide', pts: '(1, 2), (4, 2), (4, 6)', dx: '−5', dy: '−3' }, { c_move: 'reflect', c_line: 'y', pts: '(1, 1), (5, 1), (3, 4)' }, { c_move: 'rotate', c_turn: '90', pts: '(1, 2), (4, 2), (4, 6)' }, { c_move: 'dilate', pts: '(1, 1), (3, 1), (2, 3)', s: '2' }],
      make: (r, cur) => { const [x, y] = [int(r, 1, 3), int(r, 1, 3)]; const [w, h] = [int(r, 2, 4), int(r, 2, 4)]; return { ...(cur.c_move ? { c_move: cur.c_move } : {}), pts: `(${x}, ${y}), (${x + w}, ${y}), (${x + int(r, 0, w)}, ${y + h})`, dx: small(r, -7, 5), dy: small(r, -7, 5), s: pick(r, ['2', '3', '1/2', '−1']) }; },
    },
  ],
  khan: [khan('unit', 'Transformations of functions', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:transformations')],
};
export default kit;
