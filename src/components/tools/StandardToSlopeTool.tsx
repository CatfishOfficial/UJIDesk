import { useMemo } from 'react';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { ExprField } from './problem/fields';
import { solveFromEquation } from '../../math/standardToSlope';
import { parseLinearEquation, toStandard } from '../../math/linear';
import { buildStandardLesson } from '../../math/lessons';
import { fmtR, fmtTerms, toPlain } from '../../math/markup';
import { Rational } from '../../math/rational';
import { guideStandard } from '../../math/teaching';
import { LivePlot } from './figures';
import { plotLineOf } from './problem/fields';

export function solve(inputs: Inputs): SolvedView {
  const parsed = parseLinearEquation(inputs.eq ?? '');
  if (!parsed.ok) return { ok: false, error: parsed.error, field: 'eq' };
  const r = solveFromEquation(parsed.value);
  if (r.kind === 'error') return { ok: false, error: r.message, field: 'eq' };
  const label = inputs.eq.trim().replace(/\s+/g, ' ');
  const base = {
    ok: true as const,
    steps: r.steps,
    workHeader: `Rewrite ${label} in slope-intercept form`,
    label,
    decisions: () => buildStandardLesson(parsed.value, r),
    guide: guideStandard(label.replace(/-/g, '−'), r),
  };
  if (r.kind === 'vertical') {
    return {
      ...base,
      answer: r.answer,
      answerPlain: r.answerPlain,
      caption: 'Vertical line: the slope is undefined, so there is no y = mx + b form.',
      graph: { text: toPlain(r.answer) },
    };
  }
  return {
    ...base,
    answer: r.answer,
    answerPlain: r.answerPlain,
    caption: `${r.horizontal ? 'Horizontal line. ' : ''}Slope m = ${r.m.toString().replace('-', '−')}, y-intercept b = ${r.b.toString().replace('-', '−')}`,
    details: [{ label: 'Crosses the y-axis', value: `(0, ${fmtR(r.b)})` }, ...(r.m.isZero() ? [] : [{ label: 'Crosses the x-axis', value: `(${fmtR(r.b.neg().div(r.m))}, 0)` }]), { label: 'Parallel lines have slope', value: fmtR(r.m) }, { label: 'Perpendicular lines have slope', value: r.m.isZero() ? '"undefined (vertical)"' : fmtR(Rational.of(-1).div(r.m)) }],
    quantities: [{ key: 'm', label: 'Slope', symbol: 'm', value: r.m.toNumber() }, { key: 'b', label: 'y-intercept', symbol: 'b', value: r.b.toNumber() }],
    graph: { text: r.answerPlain },
  };
}

const EXAMPLES: Inputs[] = [{ eq: '3x + 4y = 12' }, { eq: '2x − 3y = 6' }, { eq: '5x + y = −2' }, { eq: 'x − 2y = 7' }, { eq: '4x = 10' }];

function fromRecognized(text: string): Inputs | null {
  return parseLinearEquation(text).ok ? { eq: text } : null;
}

export function StandardToSlopeTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="standardToSlope"
      solve={solve}
      emptyInputs={{ eq: '' }}
      examples={EXAMPLES}
      recognition="equation"
      fromRecognized={fromRecognized}
      renderInputs={({ inputs, setInput, invalidField, firstRef }) => {
        const line = plotLineOf(inputs.eq ?? '');
        return (
          <div className="p-split">
            <LivePlot lines={line ? [line] : []} label={line ? 'Graph of the equation typed so far' : 'An empty graph: type an equation below'} />
            <div className="p-split-fields">
              <EquationField value={inputs.eq ?? ''} onChange={(v) => setInput('eq', v)} invalid={invalidField === 'eq'} inputRef={firstRef} />
            </div>
          </div>
        );
      }}
    />
  );
}

function EquationField({ value, onChange, invalid, inputRef }: { value: string; onChange: (v: string) => void; invalid: boolean; inputRef: React.RefObject<HTMLInputElement> }) {
  // Live "read as" preview so students can see how their typing was understood.
  const preview = useMemo(() => {
    if (!value.trim()) return null;
    const p = parseLinearEquation(value);
    if (!p.ok) return null;
    const { A, B, C } = toStandard(p.value);
    if (A.isZero() && B.isZero()) return null;
    return `${fmtTerms([{ coef: A, v: 'x' }, { coef: B, v: 'y' }])} = ${fmtR(C)}`;
  }, [value]);

  return (
    <ExprField
      label="Equation"
      name="eq"
      wants="curve"
      value={value}
      onChange={onChange}
      placeholder="3x + 4y = 12"
      invalid={invalid}
      inputRef={inputRef}
      preview={preview}
      hint="Any linear equation works: 2y = 4x + 6, x − y = 0, ½x + y = 3…"
    />
  );
}
