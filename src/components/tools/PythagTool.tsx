import { useMemo } from 'react';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { NumField, Seg } from './problem/fields';
import { RightTrapezoidFigure, RightTriangle, TwoTriangleFigure } from './figures';
import { buildPythagLesson, solvePythag } from '../../math/geometry';
import { Rational } from '../../math/rational';
import { plainR, surdPlain, type Surd } from '../../math/surd';
import { detectProblem } from '../../math/detect';
import { guidePythag } from '../../math/teaching';
import { PYTHAG_EMPTY, buildPythagMultiLesson, formatAnswer, guidePythagMulti, pyForm, pyMode, solvePythagMulti, type PyForm, type PyMode } from '../../math/pythagMulti';
import { useWorkspace } from '../../state/store';
import { bringOnScreen } from '../../state/placement';

/** How much room each mode needs (matches sizeFor in data/tools.ts). */
export const PYTHAG_SIZE: Record<PyMode, { w: number; h: number }> = {
  one: { w: 440, h: 600 },
  two: { w: 460, h: 780 },
  trap: { w: 440, h: 700 },
};

function solve(inputs: Inputs): SolvedView {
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
    workHeader: `Find ${r.missing === 'c' ? 'the hypotenuse' : `leg ${r.missing}`} (${label})`,
    label,
    decisions: () => buildPythagLesson(r),
    guide: guidePythag(r),
  };
}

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
];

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
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef }) => {
        const mode = pyMode(inputs);
        const chooseMode = (m: PyMode) => {
          setInputs({ ...PYTHAG_EMPTY, ...inputs, mode: m, link: m === 'two' && !inputs.link ? 'a' : (inputs.link ?? '') });
          // More boxes need more room; never shrink what the student sized.
          const size = PYTHAG_SIZE[m];
          if (win && !win.maximized) setRect(winId, bringOnScreen({ x: win.x, y: win.y, w: Math.max(win.w, size.w), h: Math.max(win.h, size.h) }), { silent: true });
        };
        const field = { inputs, setInput, invalidField, firstRef };
        return (
          <div className="py-inputs">
            <Seg
              label="Shape"
              value={mode}
              onChange={chooseMode}
              options={[
                { id: 'one', label: 'One triangle' },
                { id: 'two', label: 'Two triangles', title: 'Two right triangles sharing a side, or a rectangle cut by its diagonal' },
                { id: 'trap', label: 'Right trapezoid', title: 'Two right angles, two parallel sides and one slanted side' },
              ]}
            />
            {mode === 'one' && <PythagInputs {...field} />}
            {mode === 'two' && <TwoInputs {...field} />}
            {mode === 'trap' && <TrapInputs {...field} />}
            <Seg
              label="Give the answer as"
              className="py-form"
              value={pyForm(inputs)}
              onChange={(v: PyForm) => setInput('form', v)}
              options={[
                { id: '', label: 'Exact and decimal' },
                { id: 'radical', label: 'Simplest radical' },
                { id: 'tenth', label: 'Nearest tenth' },
              ]}
            />
          </div>
        );
      }}
    />
  );
}

interface FieldProps {
  inputs: Inputs;
  setInput: (k: string, v: string) => void;
  invalidField?: string;
  firstRef: React.RefObject<HTMLInputElement>;
}

const num = (inputs: Inputs, k: string) => {
  const r = Rational.parse(inputs[k] ?? '');
  return r && r.sign() > 0 ? r.toNumber() : null;
};

function PythagInputs({ inputs, setInput, invalidField, firstRef }: FieldProps) {
  // Draw the triangle to scale when the numbers allow it.
  const shape = useMemo(() => {
    const a = num(inputs, 'a');
    const b = num(inputs, 'b');
    const c = num(inputs, 'c');
    if (a && b) return { base: b, height: a };
    if (c && a && c > a) return { base: Math.sqrt(c * c - a * a), height: a };
    if (c && b && c > b) return { base: b, height: Math.sqrt(c * c - b * b) };
    return { base: 4, height: 3 };
  }, [inputs]);
  const lab = (k: 'a' | 'b' | 'c') => ({ text: inputs[k]?.trim() ? `${k} = ${inputs[k].trim()}` : k, unknown: !inputs[k]?.trim() });
  return (
    <div className="geo-inputs">
      <RightTriangle base={shape.base} height={shape.height} baseLabel={lab('b')} heightLabel={lab('a')} hypLabel={lab('c')} />
      <div className="num-grid">
        <NumField label="Leg a" value={inputs.a ?? ''} onChange={(v) => setInput('a', v)} invalid={invalidField === 'a'} inputRef={firstRef} placeholder="?" />
        <NumField label="Leg b" value={inputs.b ?? ''} onChange={(v) => setInput('b', v)} invalid={invalidField === 'b'} placeholder="?" />
        <NumField label="Hypotenuse c" value={inputs.c ?? ''} onChange={(v) => setInput('c', v)} invalid={invalidField === 'c'} placeholder="?" />
      </div>
      <p className="muted small geo-hint">Fill in two sides and leave the missing one blank. Fill all three to check for a right triangle.</p>
    </div>
  );
}

type Key = 'a' | 'b' | 'c';
const KEYS: Key[] = ['a', 'b', 'c'];
const SIDE_LABEL: Record<Key, string> = { a: 'Leg a', b: 'Leg b', c: 'Hypotenuse c' };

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
  const shared = KEYS.find((k) => !(inputs[k] ?? '').trim()) ?? 'c';
  const t2 = link === 'c' ? { a: 3, b: 4, c: 5 } : link === 'a' ? { a: 5, b: 12, c: 13 } : { a: 12, b: 5, c: 13 };
  return { t1: { a: 3, b: 4, c: 5 }, t2, shared, link };
}

function TwoInputs({ inputs, setInput, invalidField, firstRef }: FieldProps) {
  const shape = useMemo(() => twoShape(inputs), [inputs]);
  const link: Key | '' = inputs.link === 'a' || inputs.link === 'b' || inputs.link === 'c' ? inputs.link : '';
  const v = (k: string) => (inputs[k] ?? '').trim();
  const labels1 = Object.fromEntries(KEYS.map((k) => [k, v(k) ? { text: v(k) } : k === shape.shared ? { text: 's' } : { text: k, unknown: true }]));
  const labels2 = Object.fromEntries(KEYS.map((k) => [k, v(`${k}2`) ? { text: v(`${k}2`) } : { text: 'x', unknown: true }]));
  return (
    <div className="geo-inputs py-two">
      <TwoTriangleFigure t1={shape.t1} t2={shape.t2} shared={shape.shared} link={shape.link} labels1={labels1} labels2={labels2} />
      <fieldset className="py-group">
        <legend className="field-label">Triangle 1: two sides given, the shared side s blank</legend>
        <div className="num-grid">
          {KEYS.map((k, i) => (
            <NumField key={k} label={SIDE_LABEL[k]} value={inputs[k] ?? ''} onChange={(val) => setInput(k, val)} invalid={invalidField === k} inputRef={i === 0 ? firstRef : undefined} placeholder="s" />
          ))}
        </div>
      </fieldset>
      <fieldset className={`py-group ${invalidField === 'link' ? 'is-invalid' : ''}`}>
        <legend className="field-label">Triangle 2: where s goes, one more side, x blank</legend>
        <Seg
          label="In triangle 2, s is"
          value={link as Key}
          onChange={(k: Key) => setInput('link', k)}
          options={[
            { id: 'a', label: 's is leg a' },
            { id: 'b', label: 's is leg b' },
            { id: 'c', label: 's is the hypotenuse' },
          ]}
        />
        <div className="num-grid">
          {KEYS.map((k) =>
            k === link ? (
              <div key={k} className="num-field py-shared">
                <span className="field-label">{SIDE_LABEL[k]}</span>
                <span className="py-shared-box">s, from triangle 1</span>
              </div>
            ) : (
              <NumField key={k} label={SIDE_LABEL[k]} value={inputs[`${k}2`] ?? ''} onChange={(val) => setInput(`${k}2`, val)} invalid={invalidField === `${k}2`} placeholder="x" />
            ),
          )}
        </div>
      </fieldset>
      <p className="muted small geo-hint">For a rectangle cut by a diagonal, the diagonal is the hypotenuse and the rectangle’s sides are the legs.</p>
    </div>
  );
}

function TrapInputs({ inputs, setInput, invalidField, firstRef }: FieldProps) {
  const r = useMemo(() => solvePythagMulti({ ...inputs, mode: 'trap' }), [inputs]);
  const h1 = num(inputs, 'h1');
  const h2 = num(inputs, 'h2');
  const w = num(inputs, 'w') ?? (r.kind === 'trap' ? r.stages[0].decimal : null);
  const lab = (k: 'h1' | 'h2' | 'w' | 's') => ((inputs[k] ?? '').trim() ? { text: inputs[k].trim() } : { text: 'x', unknown: true });
  return (
    <div className="geo-inputs">
      <RightTrapezoidFigure
        h1={h1 ?? 11}
        h2={h2 ?? 5}
        w={w ?? 8}
        labels={{ h1: lab('h1'), h2: lab('h2'), w: lab('w'), s: lab('s'), gap: r.kind === 'trap' ? { text: plainR(r.gap) } : undefined }}
      />
      <div className="num-grid">
        <NumField label="Left side" value={inputs.h1 ?? ''} onChange={(v) => setInput('h1', v)} invalid={invalidField === 'h1'} inputRef={firstRef} />
        <NumField label="Right side" value={inputs.h2 ?? ''} onChange={(v) => setInput('h2', v)} invalid={invalidField === 'h2'} />
        <NumField label="Bottom (width)" value={inputs.w ?? ''} onChange={(v) => setInput('w', v)} invalid={invalidField === 'w'} placeholder="?" />
        <NumField label="Slanted side" value={inputs.s ?? ''} onChange={(v) => setInput('s', v)} invalid={invalidField === 's'} placeholder="?" />
      </div>
      <p className="muted small geo-hint">The left and right sides are the parallel ones, standing on the two right angles. Leave the slanted side or the width blank.</p>
    </div>
  );
}
