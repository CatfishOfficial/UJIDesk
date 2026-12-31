import { triangle } from '../../links/sets';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { BarInput, Seg, figEdit } from './problem/fields';
import { IsoscelesFigure } from './figures';
import { buildIsoscelesLesson, ISO_EMPTY, ISO_SIDE_ORDER, isoShape, isoSide, pairText, readMarked, readPair, readWant, sidesInOrder, solveIsosceles, type IsoMarked } from '../../math/isosceles';
import { detectProblem } from '../../math/detect';
import { guideIsosceles } from '../../math/teaching';
import { numText } from '../../math/midsegment';

const EMPTY: Inputs = { ...ISO_EMPTY };
const PAIRS: [number, number][] = [
  [0, 2],
  [0, 1],
  [1, 2],
];

/** What the problem gave, the way it reads: "∠M ≅ ∠O, MN = 23, MO = 32". */
function given(inputs: Inputs, v: readonly string[], marked: IsoMarked, pair: [number, number] | null): string {
  const marks = marked === 'all' ? 'equilateral' : pair ? (marked === 'angles' ? `∠${v[pair[0]]} ≅ ∠${v[pair[1]]}` : sidesInOrder(v, pair, ' ≅ ')) : '';
  const vals = [
    ...[0, 1, 2].map((i) => inputs[`ang${i + 1}`]?.trim() && `m∠${v[i]} = ${inputs[`ang${i + 1}`].trim().replace(/°$/, '')}${/^[\d.]+$/.test(inputs[`ang${i + 1}`].trim()) ? '°' : ''}`),
    ...ISO_SIDE_ORDER.map((i) => inputs[`side${i + 1}`]?.trim() && `${isoSide(v, i)} = ${inputs[`side${i + 1}`].trim()}`),
  ].filter(Boolean);
  return [marks, ...vals].filter(Boolean).join(', ');
}

/** Its known parts as a triangle. Two angles and a side give the rest. */
function wholeOf(sides: (number | undefined)[], angles: (number | undefined)[]) {
  const at = angles.map((v) => (v ? Math.sin((v * Math.PI) / 180) : 0));
  const k = sides.findIndex((s, i) => s && at[i]);
  const s = at.every(Boolean) && k >= 0 ? at.map((v) => (v * sides[k]!) / at[k]) : sides;
  const parts = { a: s[0], b: s[1], c: s[2], A: angles[0], B: angles[1], C: angles[2] };
  return triangle(Object.fromEntries(Object.entries(parts).filter(([, v]) => v)));
}

export function solve(inputs: Inputs): SolvedView {
  const r = solveIsosceles(inputs);
  if (r.kind === 'error') return { ok: false, error: r.message, field: r.field };
  const { v } = r;
  const T = v.join('');
  const S = (i: number) => isoSide(v, i);
  const details: { label: string; value: string }[] = [];
  if (r.x && r.want.kind !== 'x') details.push({ label: 'Unknown', value: `${r.variable} = ${numText(r.x)}` });
  if (r.marked === 'all') {
    if (r.sides[0]) details.push({ label: 'Every side', value: numText(r.sides[0]) });
    details.push({ label: 'Every angle', value: '60°' });
  } else {
    const [q, rr] = r.pair!;
    const p = r.apex!;
    const legs = sidesInOrder(v, [q, rr], ' = ');
    details.push(
      { label: 'Legs (congruent)', value: r.sides[q] ? `${legs} = ${numText(r.sides[q]!)}` : sidesInOrder(v, [q, rr]) },
      { label: 'Base', value: r.sides[p] ? `${S(p)} = ${numText(r.sides[p]!)}` : S(p) },
      { label: 'Base angles', value: r.angles[q] ? `∠${v[q]} = ∠${v[rr]} = ${numText(r.angles[q]!)}°` : `∠${v[q]} and ∠${v[rr]}` },
      { label: 'Vertex angle', value: r.angles[p] ? `∠${v[p]} = ${numText(r.angles[p]!)}°` : `∠${v[p]}` },
    );
  }
  const what = r.want.kind === 'perimeter' ? 'the perimeter' : r.wantName;
  const g = given(inputs, v, r.marked, r.pair);
  return {
    ok: true,
    answer: r.answer,
    answerPlain: r.answerPlain,
    steps: r.steps,
    caption: 'Figures are often not to scale: the marks decide, not the picture.',
    details,
    things: [wholeOf(r.sides.map((s) => s?.toNumber()), r.marked === 'all' ? [60, 60, 60] : r.angles.map((a) => a?.toNumber()))].filter((t) => Object.keys(t.parts).length > 2),
    decisions: () => buildIsoscelesLesson(r),
    guide: guideIsosceles(r),
    workHeader: `△${T} (${g}): find ${what}`,
    label: `△${T}, ${g}: ${what}`,
  };
}

const EXAMPLES: Inputs[] = [
  { ...EMPTY, marked: 'angles', tri: 'MNO', same: '∠M, ∠O', side3: '23', side2: '32', find: 'NO' },
  { ...EMPTY, marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '40', find: 'B' },
  { ...EMPTY, marked: 'angles', tri: 'PQR', same: '∠P, ∠R', side3: '3x + 4', side1: '5x - 6', find: 'x' },
  { ...EMPTY, marked: 'sides', tri: 'XYZ', same: 'XY, YZ', ang1: '2x + 10', ang2: '40', find: 'Z' },
  { ...EMPTY, marked: 'all', tri: 'DEF', side1: '4x - 3', side2: '2x + 7', find: 'DE' },
];

/** Settings New problem keeps: what's marked the same. */
const KEEP = ['marked'];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  return d?.type === 'isosceles' ? { ...EMPTY, ...d.inputs } : null;
}

export function IsoscelesTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="isosceles"
      solve={solve}
      emptyInputs={EMPTY}
      examples={EXAMPLES}
      recognition="isosceles"
      fromRecognized={fromRecognized}
      keepOnNew={KEEP}
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef }) => <IsoInputs inputs={inputs} setInput={setInput} setInputs={setInputs} invalidField={invalidField} firstRef={firstRef} />}
    />
  );
}

function IsoInputs({
  inputs,
  setInput,
  setInputs,
  invalidField,
  firstRef,
}: {
  inputs: Inputs;
  setInput: (k: string, v: string) => void;
  setInputs: (inputs: Inputs) => void;
  invalidField?: string;
  firstRef: React.RefObject<HTMLInputElement>;
}) {
  const marked = readMarked(inputs);
  const shape = isoShape(inputs);
  const { v } = shape;
  const S = (i: number) => isoSide(v, i);
  const typed = (k: string) => (inputs[k] ?? '').trim();
  const read = marked === 'all' ? null : readPair(v, marked, inputs.same);
  const chosen = marked !== 'all' && read && 'pair' in read ? pairText(v, marked, read.pair) : '';
  const want = readWant(v, inputs.find);
  const ask = want && !('error' in want) && (want.kind === 'side' || want.kind === 'angle') ? want : undefined;
  const f = { inputs, setInput, invalidField };
  // Corner letters are one string (tri); typing one corner swaps that letter, and clearing it goes back to its default.
  const triTyped = typed('tri');
  const setCorner = (i: number, letter: string) => setInput('tri', [0, 1, 2].map((j) => (j === i ? letter : triTyped[j]) || v[j]).join(''));
  const vertexLabels = [0, 1, 2].map((i) => ({
    text: v[i],
    edit: { value: triTyped[i] ?? '', onChange: (l: string) => setCorner(i, l), ariaLabel: `Corner ${i + 1} letter`, placeholder: v[i], letter: true, invalid: invalidField === 'tri' },
  }));
  return (
    <div className="geo-inputs iso-inputs">
      <div className="iso-row">
        <div className="iso-pick">
          <span className="field-label">Marked the same</span>
          <Seg
            label="Marked the same"
            value={marked}
            onChange={(m) => m !== marked && setInputs({ ...inputs, marked: m, same: '' })}
            options={[
              { id: 'angles', label: 'Two angles', title: 'Matching arcs on two angles' },
              { id: 'sides', label: 'Two sides', title: 'Matching tick marks on two sides' },
              { id: 'all', label: 'All sides', title: 'Equilateral: all three sides marked' },
            ]}
          />
        </div>
        <BarInput label="Find" value={inputs.find ?? ''} onChange={(x) => setInput('find', x)} invalid={invalidField === 'find'} placeholder={`${S(0)}, ∠${v[0]}, x`} />
      </div>
      {marked !== 'all' && (
        <div className={`iso-pick ${invalidField === 'same' ? 'is-invalid' : ''}`}>
          <span className="field-label">{marked === 'angles' ? 'Which two angles have matching arcs?' : 'Which two sides have matching ticks?'}</span>
          <Seg
            label={marked === 'angles' ? 'Which two angles' : 'Which two sides'}
            value={chosen}
            onChange={(id) => setInput('same', id)}
            options={PAIRS.map((pr) => {
              const id = pairText(v, marked, pr);
              return { id, label: marked === 'angles' ? `∠${v[pr[0]]} & ∠${v[pr[1]]}` : sidesInOrder(v, pr, ' & ') };
            })}
          />
        </div>
      )}
      <IsoscelesFigure
        v={v}
        apex={shape.apex}
        base={shape.base}
        marked={marked}
        pair={shape.pair}
        vertexLabels={vertexLabels}
        angleLabels={[0, 1, 2].map((i) => ({ text: '', edit: figEdit(f, `ang${i + 1}`, `Angle ${v[i]}`, { suffix: '°', placeholder: '', inputRef: i === 0 ? firstRef : undefined }) }))}
        sideLabels={[0, 1, 2].map((i) => ({ text: '', edit: figEdit(f, `side${i + 1}`, `Side ${S(i)}`, { placeholder: '' }) }))}
        ask={ask}
      />
      <p className="muted small geo-hint">Pick what's marked the same, then click the figure to type its letters, angles and sides (numbers, or like 2x + 5). Find a side, an angle, x or the perimeter.</p>
    </div>
  );
}
