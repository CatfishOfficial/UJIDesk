import type { KeyboardEvent } from 'react';
import { fmtR, type Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, askPick, fail, has, int, khan, np, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { polyOf, read, show, type Node } from './expr';
import { plain } from './geo';

/** Congruent triangles: which rule proves it, and what matching parts tell you. */

type L = 'A' | 'B' | 'C';
const LS: L[] = ['A', 'B', 'C'];
const TWIN = { A: 'D', B: 'E', C: 'F' } as const;
/** Each side goes by the corner across from it. */
const SIDE: Record<L, string> = { A: 'BC', B: 'AC', C: 'AB' };
const twin = (s: string) => [...s].map((c) => TWIN[c as L]).join('');
const sorted = (s: string) => [...s].sort().join('');

interface Marks { sides: L[]; angles: L[]; right?: L }
const say = (kind: 'side' | 'angle', l: L, right?: L) => (kind === 'side' ? `${SIDE[l]} = ${twin(SIDE[l])}` : `∠${l} = ∠${TWIN[l]}${right === l ? ' = 90°' : ''}`);
const write = (m: Marks) => [...LS.filter((l) => m.sides.includes(l)).map((l) => say('side', l)), ...LS.filter((l) => m.angles.includes(l)).map((l) => say('angle', l, m.right))].join(', ');

/** "AB = DE, ∠B = ∠E, right angle C" as marks. */
function readMarks(src: string, strict: boolean): Marks {
  const m: Marks = { sides: [], angles: [] };
  for (const raw of src.split(/[,;\n]|\band\b|&/i)) {
    const part = raw.trim();
    if (!part) continue;
    const right = /90|right|⊥/i.test(part);
    const names = part.replace(/right|angles?|segment|side|at|°|\b90\b|m(?=∠)/gi, ' ').toUpperCase().match(/[A-Z]+/g) ?? [];
    const [one, two] = names;
    const bad = () => (strict ? fail(`UJI couldn’t read “${part}”. Type sides like AB and angles like ∠A, or tap them on the picture.`, 's') : undefined);
    if (!one) { bad(); continue; }
    const side = one.length === 2 ? LS.find((l) => SIDE[l] === sorted(one)) : undefined;
    const corner = one.length === 1 ? LS.find((l) => l === one) : one.length === 3 && sorted(one) === 'ABC' ? (one[1] as L) : undefined;
    if (!side && !corner) { bad(); continue; }
    if (strict && two && two !== one) {
      const want = side ? twin(SIDE[side]) : TWIN[corner!];
      const got = two.length === 3 ? two[1] : sorted(two);
      if (got !== want) fail(`${side ? SIDE[side] : `∠${corner}`} matches ${side ? want : `∠${want}`}, going by the order of the letters (A with D, B with E, C with F).`, 's');
    }
    if (side && !m.sides.includes(side)) m.sides.push(side);
    if (corner && !m.angles.includes(corner)) m.angles.push(corner);
    if (corner && right) m.right = corner;
  }
  return m;
}

type Rule = 'SSS' | 'SAS' | 'ASA' | 'AAS' | 'HL';
const NAMES: Record<Rule, string> = { SSS: 'Side-Side-Side', SAS: 'Side-Angle-Side', ASA: 'Angle-Side-Angle', AAS: 'Angle-Angle-Side', HL: 'Hypotenuse-Leg' };
const WHY: Record<Rule, string> = {
  SSS: 'All three sides match. Three lengths only fit together one way.',
  SAS: 'Two sides match, and so does the angle **between** them.',
  ASA: 'Two angles match, and so does the side **between** them.',
  AAS: 'Two angles match, and a side that isn’t between them.',
  HL: 'Right triangles whose longest sides and one leg match. This only works with a right angle.',
};
function rulesFor({ sides, angles, right }: Marks): Rule[] {
  const S = (l: L) => sides.includes(l);
  const G = (l: L) => angles.includes(l);
  const others = (l: L) => LS.filter((o) => o !== l);
  const out: Rule[] = [];
  if (sides.length === 3) out.push('SSS');
  if (LS.some((l) => G(l) && others(l).every(S))) out.push('SAS');
  if (LS.some((l) => S(l) && others(l).every(G))) out.push('ASA');
  if (right && S(right) && others(right).some(S)) out.push('HL');
  if (LS.some((l) => S(l) && G(l) && others(l).some(G))) out.push('AAS');
  return out;
}

const SHAPES: Record<L | 'none', Record<L, [number, number]>> = {
  none: { A: [22, 112], B: [128, 112], C: [92, 34] },
  A: { A: [30, 114], B: [128, 114], C: [30, 38] },
  B: { A: [22, 114], B: [120, 114], C: [120, 38] },
  C: { A: [14, 112], B: [136, 112], C: [60, 53] },
};

/** The two triangles with matching parts ticked. With `tap`, the first one's parts are buttons. */
function Pair({ m, tap, odd }: { m: Marks; tap?: (kind: 'side' | 'angle', l: L) => void; odd?: 'ssa' | 'aaa' }) {
  const one = (dx: number, second: boolean) => {
    const base = SHAPES[m.right ?? 'none'];
    const at = (l: L): [number, number] => {
      let [x, y] = base[l];
      // Same angles, different size.
      if (second && odd === 'aaa') [x, y] = [75 + (x - 75) * 0.62, 112 + (y - 112) * 0.62];
      return [x + dx, y];
    };
    const mid = LS.map(at).reduce(([a, b], [x, y]) => [a + x / 3, b + y / 3], [0, 0]);
    const press = (kind: 'side' | 'angle', l: L) => (tap ? { role: 'button', tabIndex: 0, 'aria-pressed': (kind === 'side' ? m.sides : m.angles).includes(l), 'aria-label': kind === 'side' ? `Side ${SIDE[l]}` : `Angle ${l}`, className: 'cong-tap', onClick: () => tap(kind, l), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(kind, l); } } } : {});
    return (
      <g>
        <path d={`M${at('A')} L${at('B')} L${at('C')} Z`} className="fig-shape" />
        {LS.map((l) => {
          const [p, q] = LS.filter((o) => o !== l).map(at);
          const on = m.sides.includes(l);
          const k = LS.filter((o) => m.sides.includes(o)).indexOf(l) + 1;
          const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const [ux, uy] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
          return (
            <g key={`s${l}`} {...press('side', l)}>
              {tap && <line x1={p[0] + ux * 16} y1={p[1] + uy * 16} x2={q[0] - ux * 16} y2={q[1] - uy * 16} className="cong-hit" />}
              {on && <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className="cong-side" />}
              {on && Array.from({ length: k }, (_, j) => { const o = (j - (k - 1) / 2) * 5; return <line key={j} x1={mx + ux * o - uy * 6} y1={my + uy * o + ux * 6} x2={mx + ux * o + uy * 6} y2={my + uy * o - ux * 6} className="cong-tick" />; })}
            </g>
          );
        })}
        {LS.map((l) => {
          const p = at(l);
          const [q, r] = LS.filter((o) => o !== l).map(at);
          const dir = (t: [number, number]) => { const d = Math.hypot(t[0] - p[0], t[1] - p[1]); return [(t[0] - p[0]) / d, (t[1] - p[1]) / d]; };
          const [u, v] = [dir(q), dir(r)];
          const on = m.angles.includes(l);
          const k = LS.filter((o) => m.angles.includes(o) && o !== m.right).indexOf(l) + 1;
          const [ox, oy] = [p[0] - mid[0], p[1] - mid[1]];
          const od = Math.hypot(ox, oy);
          return (
            <g key={`a${l}`} {...press('angle', l)}>
              {tap && <circle cx={p[0]} cy={p[1]} r={16} className="cong-hit-dot" />}
              {on && (m.right === l
                ? <path d={`M${p[0] + u[0] * 11},${p[1] + u[1] * 11} L${p[0] + (u[0] + v[0]) * 11},${p[1] + (u[1] + v[1]) * 11} L${p[0] + v[0] * 11},${p[1] + v[1] * 11}`} className="cong-arc" />
                : Array.from({ length: k }, (_, j) => { const R = 14 + j * 4; return <path key={j} d={`M${p[0] + u[0] * R},${p[1] + u[1] * R} A${R},${R} 0 0 ${u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0} ${p[0] + v[0] * R},${p[1] + v[1] * R}`} className="cong-arc" />; }))}
              <text x={p[0] + (ox / od) * 12} y={p[1] + (oy / od) * 12 + 4} textAnchor="middle" className={`fig-label ${on ? 'is-found' : ''}`}>{second ? TWIN[l] : l}</text>
            </g>
          );
        })}
      </g>
    );
  };
  return (
    <svg className="fig cong" viewBox="0 0 320 140" role={tap ? 'group' : 'img'} aria-label={tap ? 'Tap the parts that match' : 'Two triangles with their matching parts marked'}>
      {one(2, false)}
      {one(166, true)}
    </svg>
  );
}

/** Two sides and an angle that isn't between them: the swinging side can land in two places. */
function Swing() {
  return (
    <svg className="fig kit-tri" viewBox="0 0 260 140" role="img" aria-label="The same two sides and angle making two different triangles">
      <path d="M20,104 L128,18 L178,104 Z" className="fig-shape" />
      <path d="M20,104 L128,18 L78,104 Z" className="fig-shape-2" />
      <path d="M78,104 A99.5,99.5 0 0 0 178,104" className="fig-dash" fill="none" />
      <path d="M20,104 L128,18 M128,18 L78,104 M128,18 L178,104" className="cong-side" fill="none" />
      <path d="M42,104 A22,22 0 0 0 37,90" className="cong-arc" />
      <text x={128} y={134} textAnchor="middle" className="fig-label">the last side can land in two spots</text>
    </svg>
  );
}

function Tap({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const m = readMarks(i.s ?? '', false);
  return (
    <div className="kit-live">
      <Pair m={m} tap={(kind, l) => {
        const next: Marks = { sides: [...m.sides], angles: [...m.angles], right: m.right };
        const list = kind === 'side' ? next.sides : next.angles;
        if (!list.includes(l)) list.push(l);
        else if (kind === 'angle' && next.right !== l) next.right = l;
        else { list.splice(list.indexOf(l), 1); if (kind === 'angle') next.right = undefined; }
        set({ s: write(next) });
      }} />
      <p className="kit-note">Tap the sides and corners that match. Tap a corner twice for a right angle.</p>
    </div>
  );
}

function which(i: Inputs): KitOk {
  const m = readMarks(text(i, 's', 'Tap the parts that match, or type them: AB = DE, ∠A = ∠D.'), true);
  if (!m.sides.length && !m.angles.length) fail('Mark at least one matching part first.', 's');
  if (m.right && m.angles.some((l) => l !== m.right) === false && m.sides.length === 0) fail('Mark some sides too.', 's');
  const rules = rulesFor(m);
  const rule = rules[0];
  const { steps, add } = stepList();
  const list = [...LS.filter((l) => m.sides.includes(l)).map((l) => `"${SIDE[l]}" = "${twin(SIDE[l])}"`), ...LS.filter((l) => m.angles.includes(l)).map((l) => `∠${l} = ∠${TWIN[l]}${m.right === l ? ' = 90°' : ''}`)];
  add('What matches', list.join(',  '), `${m.sides.length} side${m.sides.length === 1 ? '' : 's'} and ${m.angles.length} angle${m.angles.length === 1 ? '' : 's'}.`, 'count');
  const kind = m.sides.length === 2 && m.angles.length ? 'ssa' : m.angles.length > 1 && !m.sides.length ? 'aaa' : 'few';
  /** One more part that would settle it. */
  const more = rule ? [] : [
    ...LS.filter((l) => !m.sides.includes(l)).map((l) => ({ t: SIDE[l], r: rulesFor({ ...m, sides: [...m.sides, l] })[0] })),
    ...LS.filter((l) => !m.angles.includes(l)).map((l) => ({ t: `∠${l}`, r: rulesFor({ ...m, angles: [...m.angles, l] })[0] })),
  ].filter((x) => x.r);
  const opts = ['SSS', 'SAS', 'ASA', 'AAS', 'HL'] as Rule[];
  const tail = { ssa: 'The angle isn’t between the two sides, so the last side can swing to a second spot. Two different triangles fit.', aaa: 'Same angles only means same **shape**. One can still be a bigger copy: that’s similar, not congruent.', few: 'It takes at least three matching parts, and at least one has to be a side.' }[kind];
  if (rule) {
    add('Is the angle or side in between?', `"${rule}"`, plain(WHY[rule]).replace(/\*\*/g, ''), 'rule');
    add('So the triangles are congruent', '△ABC ≅ △DEF', 'Keep the letters in matching order. Every other part matches too (CPCTC).');
  } else add('Does a rule fit?', '"No rule fits"', tail.replace(/\*\*/g, ''), 'rule');
  const answer: Markup = rule ? `"${rule}":  △ABC ≅ △DEF` : '"Not enough to say"';
  return {
    ok: true, answer, answerPlain: rule ? `${rule}: △ABC ≅ △DEF` : 'Not enough to say', answerSize: 'xl', steps, label: write(m),
    caption: rule ? `${NAMES[rule]}. ${WHY[rule].replace(/\*\*/g, '')}` : tail.replace(/\*\*/g, ''),
    details: rule ? (rules.length > 1 ? [{ label: 'Also works', value: `"${rules.slice(1).join(', ')}"` }] : undefined) : more.length ? [{ label: 'One more would do it', value: `"${more.slice(0, 3).map((x) => `${x.t} (${x.r})`).join(', ')}"` }] : undefined,
    // The picture above the box already shows the marks, so this one is only for why it fails.
    figure: rule || kind === 'few' ? undefined : kind === 'ssa' ? <Swing /> : <Pair m={m} odd="aaa" />,
    asks: [
      askPick({ id: 'count', teach: 'Start by counting what matches: how many **sides** and how many **angles**. A side the two triangles share counts too.', prompt: 'What have you got?', options: [...new Set([`${m.sides.length} side${m.sides.length === 1 ? '' : 's'}, ${m.angles.length} angle${m.angles.length === 1 ? '' : 's'}`, '3 sides, 0 angles', '2 sides, 1 angle', '1 side, 2 angles'])].slice(0, 4), why: 'Tick marks are sides, arcs are angles.', after: list.join(',  ') }),
      askPick({ id: 'rule', teach: 'Go around the triangle and read the parts in order. For two sides and an angle, the angle must be **between** the sides, unless it’s a right angle (HL).', prompt: 'Which rule proves it?', options: rule ? [rule, ...opts.filter((o) => !rules.includes(o)).slice(0, 2), 'None of them'] : ['None of them', kind === 'aaa' ? 'AAA proves it' : 'SSA proves it', 'SAS', 'SSS'], why: (rule ? WHY[rule] : tail).replace(/\*\*/g, ''), after: answer }),
    ],
    guide: { goal: 'Decide if the triangles must be exact copies.', idea: 'You don’t need all six parts. **Three** in the right arrangement lock a triangle in place: SSS, SAS, ASA, AAS, or HL for right triangles.', plan: ['Mark everything that matches.', 'Read the marks in order round the triangle.', 'See if it’s one of the five rules.'], watch: ['**SSA** doesn’t work: two triangles can fit.', '**AAA** only proves the same shape.', 'A shared side matches itself.'], check: 'Could you draw a different triangle with those same marks? If you can, it’s not proof.' },
  };
}

// ─── What matching parts tell you ──────────────────────────────────────

const PART = (key: string, label: string, placeholder: string): KitField => ({ kind: 'expr', key, label, placeholder, optional: true });
function names(src: string): [string, string] {
  const got = src.toUpperCase().replace(/TRIANGLE|△|∆/g, ' ').match(/[A-Z]+/g) ?? [];
  const [a, b] = got;
  if (got.length !== 2 || a?.length !== 3 || b?.length !== 3 || new Set(a).size !== 3 || new Set(b).size !== 3) return fail('Type the statement like ABC ≅ DEF: three letters, then three letters.', 'st');
  return [a!, b!];
}
function readPart(raw: string, key: string, tri: [string, string]): { name: string; tri: 0 | 1; spots: string; angle: boolean; e: Node } {
  const at = raw.search(/=/);
  if (at < 0) return fail('Name the part, then what it is: like AB = 3x + 1.', key);
  const letters = raw.slice(0, at).toUpperCase().replace(/ANGLE|M(?=\s*∠)/g, ' ').match(/[A-Z]+/)?.[0] ?? '';
  const angle = letters.length !== 2;
  const mid = letters.length === 3 ? letters[1] : letters;
  if (![1, 2, 3].includes(letters.length)) return fail('Sides have two letters (AB), angles one (∠A).', key);
  const both = ([0, 1] as const).filter((t) => [...mid].every((c) => tri[t].includes(c)));
  if (!both.length || new Set(mid).size !== mid.length) return fail(`${mid} isn’t a part of ${tri[0]} or ${tri[1]}.`, key);
  const t = key === 'q' && both.length > 1 ? 1 : both[0];
  const spots = [...mid].map((c) => tri[t].indexOf(c)).sort().join('');
  return { name: angle ? `∠${mid}` : mid, tri: t, spots, angle, e: read(raw.slice(at + 1).replace(/°/g, ''), key) };
}

function parts(i: Inputs): KitOk {
  const tri = names(text(i, 'st', 'Type the statement, like ABC ≅ DEF.'));
  const { steps, add } = stepList();
  const pairs = [0, 1, 2].map((k) => [`∠${tri[0][k]}`, `∠${tri[1][k]}`]);
  const segs = [[0, 1], [1, 2], [0, 2]].map(([p, q]) => [tri[0][p] + tri[0][q], tri[1][p] + tri[1][q]]);
  const [am, sm] = [pairs.map(([p, q]) => `${p} = ${q}`).join(',  '), segs.map(([p, q]) => `"${p}" = "${q}"`).join(',  ')];
  add('Angles match by position', am, 'First letter with first, second with second, third with third.', 'match');
  add('Sides too', sm);
  const want = `Which part of ${tri[1]} matches ${segs[1][0]}?`;
  const ask0 = askPick({ id: 'match', teach: 'The order of the letters tells you everything: the **first** letters go together, then the second, then the third.', prompt: want, options: [segs[1][1], segs[0][1], segs[2][1]], why: `${segs[1][0]} is the last two letters of ${tri[0]}, so take the last two of ${tri[1]}.`, after: sm });
  const guide: KitOk['guide'] = { goal: 'Use matching parts.', idea: '**Corresponding parts of congruent triangles are congruent** (CPCTC). Same position in the name means same size.', plan: ['Match the letters by position.', 'Set the two matching parts equal.', 'Solve for x, then put it back.'], watch: ['The question may want the length, not x.', 'Go by the order of the letters, not by how the picture looks.'], check: 'Put x into both parts. They should come out the same.' };
  if (!has(i, 'p') && !has(i, 'q')) {
    const answer = `${sm},  ${am}`;
    return { ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${tri[0]} ≅ ${tri[1]}`, asks: [ask0], guide };
  }
  const p = readPart(text(i, 'p', 'Give the other part too.'), 'p', tri);
  const q = readPart(text(i, 'q', 'Give the matching part too.'), 'q', tri);
  const partner = (o: typeof p) => { const s = [...o.spots].map((k) => tri[1 - o.tri][Number(k)]).join(''); return o.angle ? `∠${s}` : s; };
  if (p.angle !== q.angle || p.spots !== q.spots || p.tri === q.tri) fail(`${p.name} matches ${partner(p)}, not ${q.name}.`, 'q');
  const [f, g] = [polyOf(p.e), polyOf(q.e)];
  if (!f || !g || f.length > 2 || g.length > 2) return fail('Those should be plain expressions like 3x + 1.', f && f.length <= 2 ? 'q' : 'p');
  const z = (v: Rational | undefined, w: Rational | undefined) => (v && w ? v.sub(w) : v ?? w?.neg());
  const [slope, gap] = [z(f[1], g[1]), z(g[0], f[0])];
  const L1 = (s: string) => (s.startsWith('∠') ? s : `"${s}"`);
  if (!slope || slope.isZero()) return fail(gap && !gap.isZero() ? 'Those can never be equal, so the triangles can’t be congruent.' : 'There’s no x to find there.', 'p');
  const x = gap ? gap.div(slope) : slope.sub(slope);
  const size = (f[1] ? f[1].mul(x) : x.sub(x)).add(f[0] ?? x.sub(x));
  if (size.toNumber() <= 0) fail(`That makes ${p.name} = ${np(size.toNumber())}, and a part of a triangle can’t be that small.`, 'p');
  if (p.angle && size.toNumber() >= 180) fail(`That makes ${p.name} = ${np(size.toNumber())}°, too big for a triangle.`, 'p');
  const deg = p.angle ? '°' : '';
  add(`${p.name} and ${q.name} match, so they’re equal`, `${show(p.e)} = ${show(q.e)}`, undefined, 'eq');
  add('Solve for x', `x = ${fmtR(x)}`, undefined, 'x');
  add('Put it back', `${L1(p.name)} = ${L1(q.name)} = ${fmtR(size)}${deg}`, undefined, 'size');
  const answer = `x = ${fmtR(x)},  ${L1(p.name)} = ${fmtR(size)}${deg}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `${tri[0]} ≅ ${tri[1]}`, details: [{ label: 'Matching sides', value: sm }, { label: 'Matching angles', value: am }],
    quantities: [{ key: 'x', label: 'x', symbol: 'x', value: x.toNumber() }, { key: 'size', label: p.name, symbol: p.name, value: size.toNumber() }],
    asks: [
      ask0,
      askNum({ id: 'x', teach: `${p.name} and ${q.name} are in the same position, so they’re **equal**. Set them equal and solve.`, prompt: 'What’s x?', context: `${show(p.e)} = ${show(q.e)}`, answer: x.toNumber(), why: 'Get the x’s on one side and the numbers on the other.', after: `x = ${fmtR(x)}` }),
      askNum({ id: 'size', teach: 'Put x back in to get the real size.', prompt: `So how big is ${p.name}?`, answer: size.toNumber(), slip: [[x.toNumber(), 'That’s x. Put it back into the expression.']], why: `Put x = ${np(x.toNumber())} into ${plain(show(p.e))}.`, after: `${L1(p.name)} = ${fmtR(size)}${deg}` }),
    ],
    guide,
  };
}

const SETS = ['AB = DE, BC = EF, AC = DF', 'AB = DE, ∠B = ∠E, BC = EF', '∠A = ∠D, AB = DE, ∠B = ∠E', '∠A = ∠D, ∠B = ∠E, BC = EF', '∠C = ∠F = 90°, AB = DE, BC = EF', 'AB = DE, BC = EF, ∠A = ∠D', '∠A = ∠D, ∠B = ∠E, ∠C = ∠F', 'AC = DF, ∠A = ∠D, ∠C = ∠F', '∠B = ∠E, ∠C = ∠F, AB = DE', 'AC = DF, ∠C = ∠F, BC = EF', '∠A = ∠D = 90°, BC = EF, AB = DE'];
const kit: KitDef = {
  modes: [
    { id: 'rule', label: 'Which rule?', title: 'SSS, SAS, ASA, AAS or HL', fields: [{ kind: 'expr', key: 's', label: 'What matches', placeholder: 'AB = DE, ∠B = ∠E, BC = EF' }], solve: which, live: (i, set) => <Tap i={i} set={set} />, examples: [{ s: SETS[1] }, { s: SETS[4] }, { s: SETS[5] }, { s: SETS[6] }], make: (r) => ({ s: pick(r, SETS) }) },
    { id: 'parts', label: 'Matching parts', title: 'Use CPCTC to find x and a length', solve: parts, fields: [{ kind: 'expr', key: 'st', label: 'The statement', placeholder: 'ABC ≅ DEF' }, PART('p', 'One part', 'AB = 3x + 1'), PART('q', 'Its match', 'DE = 16')],
      examples: [{ st: 'ABC ≅ DEF', p: 'AB = 3x + 1', q: 'DE = 16' }, { st: 'PQR ≅ XYZ', p: '∠Q = 5x − 8', q: '∠Y = 3x + 24' }, { st: 'CAT ≅ DOG' }],
      make: (r) => { const [x, a, c] = [int(r, 2, 9), int(r, 3, 6), int(r, 1, 2)]; const b = int(r, 1, 9); const d = a * x + b - c * x; return { st: 'ABC ≅ DEF', p: `BC = ${a}x + ${b}`, q: `EF = ${c === 1 ? '' : c}x + ${d}` }; } },
  ],
  khan: [khan('unit', 'Congruence', 'https://www.khanacademy.org/math/geometry-home/congruence')],
};
export default kit;
