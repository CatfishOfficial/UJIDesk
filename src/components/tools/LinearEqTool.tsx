import { useMemo } from 'react';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { ExprField } from './problem/fields';
import { buildLinearEqLesson, linEqGraph, readLinearEq, solveLinearEq } from '../../math/linearEq';
import { fmtR, fmtTerms } from '../../math/markup';
import { coef, degree } from '../../math/poly';
import { detectProblem } from '../../math/detect';
import { guideLinearEq } from '../../math/teaching';

export function solve(inputs: Inputs): SolvedView {
  const read = readLinearEq(inputs.eq ?? '');
  if (!read.ok) return { ok: false, error: read.error, field: 'eq' };
  const r = solveLinearEq(read.value);
  if (r.kind === 'error') return { ok: false, error: r.message, field: 'eq' };
  const label = `${read.value.leftText} = ${read.value.rightText}`.replace(/\s+/g, ' ');
  const v = r.v;
  return {
    ok: true,
    answer: r.answer,
    answerPlain: r.answerPlain,
    caption:
      r.kind === 'one'
        ? `Both sides come out ${r.check.left.toString().replace('-', '−')} when ${v} = ${r.x.toString().replace('-', '−')}.`
        : r.kind === 'none'
          ? `The ${v} terms cancel and the numbers left don't match, so no ${v} works.`
          : `The ${v} terms cancel and the numbers left match, so every ${v} works.`,
    steps: r.steps,
    workHeader: `Solve ${label} for ${v}`,
    label,
    decisions: () => buildLinearEqLesson(r),
    guide: guideLinearEq(label, r),
    graph: v === 'x' ? linEqGraph(r) : undefined,
    details:
      r.kind === 'one' && !r.x.isInteger()
        ? [{ label: 'As a decimal', value: `${v} ≈ ${Math.round(r.x.toNumber() * 1000) / 1000}` }]
        : undefined,
  };
}

const EXAMPLES: Inputs[] = [{ eq: '6x − 2 = 2x + 22' }, { eq: '3(x + 4) = 2x − 1' }, { eq: '2x + 5 = 5x − 4' }, { eq: 'x/2 + 1 = 5' }, { eq: '4(x − 1) = 2(x + 3)' }];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  if (d?.type === 'linearEq') return d.inputs;
  return readLinearEq(text).ok ? { eq: text } : null;
}

export function LinearEqTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="linearEq"
      solve={solve}
      emptyInputs={{ eq: '' }}
      examples={EXAMPLES}
      recognition="linearEq"
      fromRecognized={fromRecognized}
      renderInputs={({ inputs, setInput, invalidField, firstRef }) => <EqField value={inputs.eq ?? ''} onChange={(v) => setInput('eq', v)} invalid={invalidField === 'eq'} inputRef={firstRef} />}
    />
  );
}

function EqField({ value, onChange, invalid, inputRef }: { value: string; onChange: (v: string) => void; invalid: boolean; inputRef: React.RefObject<HTMLInputElement> }) {
  // Each side simplified, as you type: what the first step will turn it into.
  const preview = useMemo(() => {
    if (!value.trim()) return null;
    const r = readLinearEq(value);
    if (!r.ok) return null;
    const { left, right, variable: v } = r.value;
    const side = (p: typeof left) => fmtTerms([{ coef: coef(p, 1), v }, { coef: coef(p, 0) }]);
    if (degree(left) > 1 || degree(right) > 1) return null;
    const shown = `${side(left)} = ${side(right)}`;
    return shown.replace(/\s/g, '') === value.replace(/[−–]/g, '-').replace(/\s/g, '') ? null : shown || fmtR(coef(left, 0));
  }, [value]);
  return (
    <ExprField
      label="Equation"
      name="eq"
      wants="equation"
      value={value}
      onChange={onChange}
      placeholder="6x − 2 = 2x + 22"
      invalid={invalid}
      inputRef={inputRef}
      preview={preview}
      hint="One letter for the unknown. Brackets like 3(x + 4) and fractions like x/2 are fine."
    />
  );
}
