import { triangle } from '../../links/sets';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import type { Quantity } from '../../links/types';
import { Seg, figEdit } from './problem/fields';
import { AngleSumFigure } from './figures';
import { TRI_ANGLE_EMPTY, buildTriangleAnglesLesson, figureAngles, readMode, solveTriangleAngles, triAngleSummary, triLetters, type TriMode } from '../../math/triangleAngles';
import { detectProblem } from '../../math/detect';
import { guideTriangleAngles } from '../../math/teaching';

const EMPTY: Inputs = { ...TRI_ANGLE_EMPTY };
/** Settings New problem keeps: angle sum or exterior angle. */
const KEEP = ['mode'];

/** "m∠A = x, m∠B = 3x, m∠C = 2x", the way the problem gave it. */
function given(inputs: Inputs, v: readonly string[]): string {
  const val = (t: string) => `${t.trim().replace(/°$/, '')}${/^[\d.]+$/.test(t.trim()) ? '°' : ''}`;
  const angs = [0, 1, 2].filter((i) => inputs[`ang${i + 1}`]?.trim()).map((i) => `m∠${v[i]} = ${val(inputs[`ang${i + 1}`])}`);
  if (readMode(inputs) === 'exterior' && inputs.ext?.trim()) angs.push(`exterior = ${val(inputs.ext)}`);
  return angs.join(', ');
}

/** Every angle it knows (and x), so linked windows can use any of them, not just the answer. */
function quantities(r: Extract<ReturnType<typeof solveTriangleAngles>, { kind: 'ok' }>): Quantity[] {
  const out: Quantity[] = [];
  if (r.x && r.variable) out.push({ key: r.variable, label: r.variable, symbol: r.variable, value: r.x.toNumber() });
  r.angles.forEach((a, i) => a && out.push({ key: `angle${r.v[i]}`, label: `Angle ${r.v[i]}`, symbol: `∠${r.v[i]}`, value: a.toNumber(), unit: '°' }));
  if (r.ext) out.push({ key: 'exterior', label: `Exterior angle at ${r.v[1]}`, symbol: 'ext', value: r.ext.toNumber(), unit: '°' });
  return out;
}

export function solve(inputs: Inputs): SolvedView {
  const r = solveTriangleAngles(inputs);
  if (r.kind === 'error') return { ok: false, error: r.message, field: r.field };
  const T = r.v.join('');
  const what = r.asked.kind === 'x' ? r.variable! : r.asked.kind === 'ext' ? 'the exterior angle' : r.asked.kind === 'angle' ? `m∠${r.v[r.asked.i]}` : 'whether they fit';
  const g = given(inputs, r.v);
  return {
    ok: true,
    answer: r.answer,
    answerPlain: r.answerPlain,
    caption: r.rule === 'sum' ? 'The three angles of a triangle always add up to 180°.' : r.rule === 'exterior' ? 'An exterior angle equals the two angles away from it.' : 'The exterior angle and the angle beside it make a straight line: 180°.',
    steps: r.steps,
    details: triAngleSummary(r),
    decisions: () => buildTriangleAnglesLesson(r),
    guide: guideTriangleAngles(r),
    quantities: quantities(r),
    things: r.angles.every(Boolean) ? [triangle({ A: r.angles[0]!.toNumber(), B: r.angles[1]!.toNumber(), C: r.angles[2]!.toNumber() })] : [],
    workHeader: `△${T} (${g}): find ${what}`,
    label: `△${T}, ${g}: ${what}`,
  };
}

const EXAMPLES: Inputs[] = [
  { ...EMPTY, ang1: 'x', ang2: '2x', ang3: '3x' },
  { ...EMPTY, ang1: '50', ang2: '60' },
  { ...EMPTY, ang1: '2x + 10', ang2: '3x - 5', ang3: '50' },
  { ...EMPTY, mode: 'exterior', ang1: '40', ang3: '75' },
  { ...EMPTY, mode: 'exterior', ang1: 'x + 10', ang3: '2x', ext: '4x - 20' },
];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  return d?.type === 'triangleAngles' ? { ...EMPTY, ...d.inputs } : null;
}

export function TriangleAnglesTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="triangleAngles"
      solve={solve}
      emptyInputs={EMPTY}
      examples={EXAMPLES}
      recognition="triangleAngles"
      fromRecognized={fromRecognized}
      keepOnNew={KEEP}
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef }) => <AngleInputs inputs={inputs} setInput={setInput} setInputs={setInputs} invalidField={invalidField} firstRef={firstRef} />}
    />
  );
}

function AngleInputs({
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
  const mode = readMode(inputs);
  const v = triLetters(inputs);
  const f = { inputs, setInput, invalidField };
  // Corner letters are one string (tri); typing one corner swaps that letter.
  const triTyped = (inputs.tri ?? '').trim().toUpperCase();
  const setCorner = (i: number, letter: string) => setInput('tri', [0, 1, 2].map((j) => (j === i ? letter : triTyped[j]) || v[j]).join(''));
  const vertexLabels = [0, 1, 2].map((i) => ({
    text: v[i],
    edit: { value: triTyped[i] ?? '', onChange: (l: string) => setCorner(i, l), ariaLabel: `Corner ${i + 1} letter`, placeholder: v[i], letter: true, invalid: invalidField === 'tri' },
  }));
  const ext = mode === 'exterior';
  return (
    <div className="geo-inputs">
      <div className="fig-bar">
        <Seg
          label="Which theorem"
          value={mode}
          onChange={(m: TriMode) => m !== mode && setInputs({ ...inputs, mode: m, ext: m === 'exterior' ? inputs.ext ?? '' : '' })}
          options={[
            { id: 'sum', label: 'Angle sum', title: 'The three angles add up to 180°' },
            { id: 'exterior', label: 'Exterior angle', title: 'An exterior angle equals the two angles away from it' },
          ]}
        />
      </div>
      <AngleSumFigure
        v={v}
        angles={figureAngles(inputs)}
        vertexLabels={vertexLabels}
        angleLabels={[0, 1, 2].map((i) => ({ text: '', edit: figEdit(f, `ang${i + 1}`, `Angle ${v[i]}`, { suffix: '°', placeholder: '', inputRef: i === 0 ? firstRef : undefined, optional: ext && i === 1 }) }))}
        exterior={ext ? { text: '', edit: figEdit(f, 'ext', `Exterior angle at ${v[1]}`, { suffix: '°', placeholder: '' }) } : undefined}
      />
      <p className="muted small geo-hint">
        {ext
          ? `Click the figure to type the angles: numbers, or like 2x + 10. The exterior angle is outside ${v[1]}, where the base carries on. Leave blank the one to find.`
          : 'Click the figure to type each angle: numbers, or like 3x or 2x + 10. Leave blank the one to find, or put x in all three.'}
      </p>
    </div>
  );
}
