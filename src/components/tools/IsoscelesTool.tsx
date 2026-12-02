import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { NumField, Seg } from './problem/fields';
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

function solve(inputs: Inputs): SolvedView {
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
  return (
    <div className="geo-inputs iso-inputs">
      <div className="iso-row">
        <NumField label="Triangle" value={inputs.tri ?? ''} onChange={(x) => setInput('tri', x)} invalid={invalidField === 'tri'} inputRef={firstRef} placeholder="ABC" />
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
        angleLabels={[0, 1, 2].map((i) => (typed(`ang${i + 1}`) ? { text: `${typed(`ang${i + 1}`).replace(/°$/, '')}°` } : null))}
        sideLabels={[0, 1, 2].map((i) => (typed(`side${i + 1}`) ? { text: typed(`side${i + 1}`) } : null))}
        ask={ask}
      />
      <div className="num-grid num-grid-tight">
        {[0, 1, 2].map((i) => (
          <NumField key={`a${i}`} label={`∠${v[i]}`} value={inputs[`ang${i + 1}`] ?? ''} onChange={(x) => setInput(`ang${i + 1}`, x)} invalid={invalidField === `ang${i + 1}`} suffix="°" placeholder="?" />
        ))}
      </div>
      <div className="num-grid num-grid-tight">
        {ISO_SIDE_ORDER.map((i) => (
          <NumField key={`s${i}`} label={S(i)} value={inputs[`side${i + 1}`] ?? ''} onChange={(x) => setInput(`side${i + 1}`, x)} invalid={invalidField === `side${i + 1}`} placeholder="?" />
        ))}
      </div>
      <NumField label="Find" value={inputs.find ?? ''} onChange={(x) => setInput('find', x)} invalid={invalidField === 'find'} placeholder={`${S(0)}, ∠${v[0]}, x or perimeter`} />
      <p className="muted small geo-hint">Pick what the figure marks the same, then type the angles and sides it gives (numbers, or expressions like 2x + 5) and what to find.</p>
    </div>
  );
}
