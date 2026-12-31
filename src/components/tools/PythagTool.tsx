import { rightTriangle } from '../../links/sets';
import { useMemo } from 'react';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { BarSelect, Seg, figEdit } from './problem/fields';
import { RightTrapezoidFigure, RightTriangle, TwoTriangleFigure, type Label } from './figures';
import { buildPythagLesson, solvePythag } from '../../math/geometry';
import { Rational } from '../../math/rational';
import { plainR, surdPlain, surdValue, type Surd } from '../../math/surd';
import { detectProblem } from '../../math/detect';
import { guidePythag } from '../../math/teaching';
import { PYTHAG_EMPTY, buildPythagMultiLesson, formatAnswer, guidePythagMulti, pyForm, pyMode, solvePythagMulti, type PyForm, type PyMode } from '../../math/pythagMulti';
import { useWorkspace } from '../../state/store';
import { bringOnScreen } from '../../state/placement';
import { needsX, rightShape, rightWithX, type RightNames } from '../../kits/math/rightX';

const NAMES: RightNames = { parts: { opp: { key: 'a', say: 'leg a', sym: 'a' }, adj: { key: 'b', say: 'leg b', sym: 'b' }, hyp: { key: 'c', say: 'hypotenuse', sym: 'c' } } };

/** How much room each mode needs (matches sizeFor in data/tools.ts). */
export const PYTHAG_SIZE: Record<PyMode, { w: number; h: number }> = {
  one: { w: 440, h: 540 },
  two: { w: 440, h: 600 },
  trap: { w: 440, h: 580 },
};

export function solve(inputs: Inputs): SolvedView {
  const mode = pyMode(inputs);
  const form = pyForm(inputs);
  if (mode !== 'one') {
    const r = solvePythagMulti(inputs);
    if (r.kind === 'error') return { ok: false, error: r.message, field: r.field };
    return {
      ok: true,
      answer: r.answer,
      answerPlain: r.answerPlain,
      caption: r.kind === 'two' ? `First the shared side: s = ${plainSurd(r.stages[0])}. Then triangle 2.` : `The cut-off triangle’s legs: the width and the gap of ${plainR(r.gap)}.`,
      steps: r.steps,
      workHeader: r.kind === 'two' ? 'Two right triangles sharing a side' : 'A right trapezoid',
      label: r.label,
      decisions: () => buildPythagMultiLesson(r, form),
      guide: guidePythagMulti(r, form),
    };
  }
  if (needsX(inputs, NAMES)) return rightWithX(inputs, NAMES);
  const r = solvePythag({ a: inputs.a ?? '', b: inputs.b ?? '', c: inputs.c ?? '' });
  if (r.kind === 'error') return { ok: false, error: r.message, field: r.field };
  const show = (k: 'a' | 'b' | 'c') => (inputs[k]?.trim() ? inputs[k].trim() : '?');
  const label = `a = ${show('a')}, b = ${show('b')}, c = ${show('c')}`;
  if (r.kind === 'check') {
    return {
      ok: true,
      answer: r.answer,
      answerPlain: r.answerPlain,
      caption: r.right ? 'The squares of the two shorter sides add up to the square of the longest.' : 'For a right triangle, the two shorter sides squared would add to the longest side squared.',
      steps: r.steps,
      workHeader: `Is ${r.sides.map(String).join(', ')} a right triangle?`,
      label,
      decisions: () => [],
    };
  }
  // The answer in the form the problem asks for (simplest radical form, nearest tenth).
  const shown = form ? formatAnswer(r.missing, r.value, form) : r;
  return {
    ok: true,
    answer: shown.answer,
    answerPlain: shown.answerPlain,
    caption: r.missing === 'c' ? 'The hypotenuse, across from the right angle.' : `Leg ${r.missing}. The hypotenuse is still the longest side.`,
    steps: r.steps,
    things: [rightTriangle(size(r.a), size(r.b))],
    workHeader: `Find ${r.missing === 'c' ? 'the hypotenuse' : `leg ${r.missing}`} (${label})`,
    label,
    decisions: () => buildPythagLesson(r),
    guide: guidePythag(r),
  };
}

const size = (v: Rational | Surd) => (v instanceof Rational ? v.toNumber() : surdValue(v));
const plainSurd = (st: { value: Surd }) => surdPlain(st.value);

const EXAMPLES: Inputs[] = [
  { ...PYTHAG_EMPTY, a: '3', b: '4' },
  { ...PYTHAG_EMPTY, a: '5', c: '13' },
  { ...PYTHAG_EMPTY, mode: 'two', a: '8', b: '6', link: 'a', c2: '26' },
  { ...PYTHAG_EMPTY, a: '6', b: '9' },
  { ...PYTHAG_EMPTY, mode: 'two', a: '8', b: '6', link: 'a', b2: '9', form: 'tenth' },
  { ...PYTHAG_EMPTY, mode: 'trap', h1: '9', h2: '5', w: '6', form: 'radical' },
  { ...PYTHAG_EMPTY, b: '8', c: '17' },
  { ...PYTHAG_EMPTY, a: '1', b: '1' },
  { ...PYTHAG_EMPTY, a: 'x', b: 'x + 2', c: '10' },
];

/** Settings New problem keeps: the shape (one triangle, two, a trapezoid) and the answer form. */
const KEEP = ['mode', 'form'];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  return d?.type === 'pythag' ? { ...PYTHAG_EMPTY, ...d.inputs } : null;
}

export function PythagTool({ winId }: { winId: string }) {
  const win = useWorkspace((s) => s.windows[winId]);
  const setRect = useWorkspace((s) => s.setRect);
  return (
    <ProblemShell
      winId={winId}
      type="pythag"
      solve={solve}
      emptyInputs={PYTHAG_EMPTY}
      examples={EXAMPLES}
      recognition="pythag"
      fromRecognized={fromRecognized}
      keepOnNew={KEEP}
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef }) => {
        const mode = pyMode(inputs);
        const chooseMode = (m: PyMode) => {
          setInputs({ ...PYTHAG_EMPTY, ...inputs, mode: m, link: m === 'two' && !inputs.link ? 'a' : (inputs.link ?? '') });
          // A bigger figure needs more room; never shrink what the student sized.
          const size = PYTHAG_SIZE[m];
          if (win && !win.maximized) setRect(winId, bringOnScreen({ x: win.x, y: win.y, w: Math.max(win.w, size.w), h: Math.max(win.h, size.h) }), { silent: true });
        };
        const field = { inputs, setInput, setInputs, invalidField, firstRef };
        return (
          <div className="geo-inputs">
            <div className="fig-bar">
              <Seg
                label="Shape"
                value={mode}
                onChange={chooseMode}
                options={[
                  { id: 'one', label: 'One triangle' },
                  { id: 'two', label: 'Two triangles', title: 'Two right triangles sharing a side, or a rectangle cut by its diagonal' },
                  { id: 'trap', label: 'Trapezoid', title: 'A right trapezoid: two right angles, two parallel sides and one slanted side' },
                ]}
              />
              <BarSelect
                label="Answer"
                value={pyForm(inputs)}
                onChange={(v: PyForm) => setInput('form', v)}
                options={[
                  { id: '', label: 'exact ≈ decimal' },
                  { id: 'radical', label: 'simplest radical' },
                  { id: 'tenth', label: 'nearest tenth' },
                ]}
              />
            </div>
            {mode === 'one' && <PythagInputs {...field} />}
            {mode === 'two' && <TwoInputs {...field} />}
            {mode === 'trap' && <TrapInputs {...field} />}
          </div>
        );
      }}
    />
  );
}

interface FieldProps {
  inputs: Inputs;
  setInput: (k: string, v: string) => void;
  setInputs: (inputs: Inputs) => void;
  invalidField?: string;
  firstRef: React.RefObject<HTMLInputElement>;
}

const num = (inputs: Inputs, k: string) => {
  const r = Rational.parse(inputs[k] ?? '');
  return r && r.sign() > 0 ? r.toNumber() : null;
};
const blank = (inputs: Inputs, k: string) => !(inputs[k] ?? '').trim();

function PythagInputs(props: FieldProps) {
  const { inputs, firstRef } = props;
  // Draw the triangle to scale when the numbers allow it.
  const shape = useMemo(() => {
    const real = rightShape(inputs, NAMES);
    if (real) return real;
    const a = num(inputs, 'a');
    const b = num(inputs, 'b');
    const c = num(inputs, 'c');
    if (a && b) return { base: b, height: a };
    if (c && a && c > a) return { base: Math.sqrt(c * c - a * a), height: a };
    if (c && b && c > b) return { base: b, height: Math.sqrt(c * c - b * b) };
    return { base: 4, height: 3 };
  }, [inputs]);
  const NAME = { a: 'Leg a', b: 'Leg b', c: 'Hypotenuse c' };
  const lab = (k: 'a' | 'b' | 'c', first = false): Label => ({ text: k, unknown: blank(inputs, k), edit: figEdit(props, k, NAME[k], { prefix: `${k} =`, inputRef: first ? firstRef : undefined }) });
  return (
    <>
      <RightTriangle base={shape.base} height={shape.height} heightLabel={lab('a', true)} baseLabel={lab('b')} hypLabel={lab('c')} />
      <p className="muted small geo-hint">Click a side to type it. Leave the one to find as ?, or fill all three to check for a right triangle. Sides with x, like x + 2, work too.</p>
    </>
  );
}

type Key = 'a' | 'b' | 'c';
const KEYS: Key[] = ['a', 'b', 'c'];
const SIDE_LABEL: Record<Key, string> = { a: 'leg a', b: 'leg b', c: 'hypotenuse' };

/** Every side's length for the drawing: from the solution when there is one, else a 3-4-5 shape in the right places. */
function twoShape(inputs: Inputs) {
  const link: Key = inputs.link === 'b' || inputs.link === 'c' ? inputs.link : 'a';
  const r = solvePythagMulti({ ...inputs, mode: 'two' });
  if (r.kind === 'two') {
    const s = r.stages[0].decimal;
    const x = r.stages[1].decimal;
    const t1 = Object.fromEntries(KEYS.map((k) => [k, k === r.shared ? s : num(inputs, k)!])) as Record<Key, number>;
    const t2 = Object.fromEntries(KEYS.map((k) => [k, k === link ? s : k === r.x ? x : num(inputs, `${k}2`)!])) as Record<Key, number>;
    return { t1, t2, shared: r.shared as Key, link };
  }
  const shared = KEYS.find((k) => blank(inputs, k)) ?? 'c';
  const t2 = link === 'c' ? { a: 3, b: 4, c: 5 } : link === 'a' ? { a: 5, b: 12, c: 13 } : { a: 12, b: 5, c: 13 };
  return { t1: { a: 3, b: 4, c: 5 }, t2, shared, link };
}

function TwoInputs(props: FieldProps) {
  const { inputs, setInputs, firstRef } = props;
  const shape = useMemo(() => twoShape(inputs), [inputs]);
  const labels1 = Object.fromEntries(
    KEYS.map((k, i) => [k, { text: k, edit: figEdit(props, k, `Triangle 1, ${SIDE_LABEL[k]}`, { placeholder: k === shape.shared ? 's' : '?', inputRef: i === 0 ? firstRef : undefined }) }]),
  ) as Record<Key, Label>;
  const labels2 = Object.fromEntries(KEYS.map((k) => [k, { text: 'x', unknown: true, edit: figEdit(props, `${k}2`, `Triangle 2, ${SIDE_LABEL[k]}`, { placeholder: 'x' }) }])) as Record<Key, Label>;
  /** s's place in triangle 2; the box it moves into is cleared, since s fills it. */
  const placeS = (role: 'leg' | 'hyp') => {
    const link = role === 'hyp' ? 'c' : blank(inputs, 'a2') || !blank(inputs, 'b2') ? 'a' : 'b';
    setInputs({ ...inputs, link, [`${link}2`]: '' });
  };
  return (
    <>
      <TwoTriangleFigure t1={shape.t1} t2={shape.t2} shared={shape.shared} link={shape.link} labels1={labels1} labels2={labels2} />
      <div className={`fig-bar ${props.invalidField === 'link' ? 'is-invalid' : ''}`}>
        <span className="field-label">In the triangle with x, s is</span>
        <Seg
          label="In the triangle with x, s is"
          value={inputs.link === 'c' ? 'hyp' : 'leg'}
          onChange={placeS}
          options={[
            { id: 'leg', label: 'a leg' },
            { id: 'hyp', label: 'the hypotenuse' },
          ]}
        />
      </div>
      <p className="muted small geo-hint">The triangle with two sides given comes first. Leave the side they share as s and the one to find as x.</p>
    </>
  );
}

function TrapInputs(props: FieldProps) {
  const { inputs, firstRef } = props;
  const r = useMemo(() => solvePythagMulti({ ...inputs, mode: 'trap' }), [inputs]);
  const h1 = num(inputs, 'h1');
  const h2 = num(inputs, 'h2');
  const w = num(inputs, 'w') ?? (r.kind === 'trap' && r.x === 'w' ? r.stages[0].decimal : null);
  const NAME = { h1: 'Left side', h2: 'Right side', w: 'Bottom (width)', s: 'Slanted side' };
  const lab = (k: 'h1' | 'h2' | 'w' | 's'): Label => ({ text: 'x', unknown: blank(inputs, k), edit: figEdit(props, k, NAME[k], { placeholder: k === 's' || k === 'w' ? 'x' : '?', inputRef: k === 'h1' ? firstRef : undefined }) });
  return (
    <>
      <RightTrapezoidFigure h1={h1 ?? 11} h2={h2 ?? 5} w={w ?? 8} labels={{ h1: lab('h1'), h2: lab('h2'), w: lab('w'), s: lab('s'), gap: r.kind === 'trap' ? { text: plainR(r.gap) } : undefined }} />
      <p className="muted small geo-hint">The left and right sides stand on the two right angles. Leave the slanted side or the bottom as x.</p>
    </>
  );
}
