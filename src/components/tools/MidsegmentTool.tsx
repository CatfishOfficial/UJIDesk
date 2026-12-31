import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { BarInput, Seg, figEdit } from './problem/fields';
import { MidsegmentFigure } from './figures';
import { buildMidsegmentLesson, figureAngles, innerName, MID_EMPTY, numText, readAngleName, readNames, segName, sideName, solveMidsegment, triName, type MidNames } from '../../math/midsegment';
import { detectProblem } from '../../math/detect';
import { guideMidsegment } from '../../math/teaching';
import { Rational } from '../../math/rational';

const EMPTY: Inputs = { ...MID_EMPTY };
/** Sides and midpoints in reading order of the triangle's name: RS, ST, RT. */
const ORDER = [2, 0, 1];

export function solve(inputs: Inputs): SolvedView {
  const r = solveMidsegment(inputs);
  if (r.kind === 'error') return { ok: false, error: r.message, field: r.field };
  const n = r.names;
  const T = triName(n);
  const mids = `${n.m[2]}, ${n.m[0]} and ${n.m[1]}`;
  const base = {
    caption: `Takes ${mids} as the midpoints of their sides. Figures are often not to scale: the letters decide, not the picture.`,
    ok: true as const,
    answer: r.answer,
    answerPlain: r.answerPlain,
    steps: r.steps,
    decisions: () => buildMidsegmentLesson(r),
    guide: guideMidsegment(r),
  };
  const where = ORDER.map((i) => `${n.m[i]} on ${sideName(n, i)}`).join(',  ');
  if (r.kind === 'angle') {
    const known = r.given.filter(Boolean).length >= 2;
    const given = [0, 1, 2].filter((i) => r.given[i]).map((i) => `∠${n.v[i]} ${numText(r.angles[i])}°`);
    return {
      ...base,
      details: [
        { label: 'Midpoints', value: where },
        ...(known
          ? [
              { label: `Angles of △${T}`, value: [0, 1, 2].map((i) => `∠${n.v[i]} = ${numText(r.angles[i])}°`).join(',  ') },
              { label: `Inner △${innerName(n)} (same angles)`, value: [2, 0, 1].map((i) => `∠${n.m[i]} = ${numText(r.angles[i])}°`).join(',  ') },
            ]
          : []),
      ],
      workHeader: `Midsegments of △${T} (${given.join(', ')}): find ∠${r.asked}`,
      label: `△${T}, ${given.join(', ')}: ∠${r.asked}`,
    };
  }
  const known = (list: (typeof r.sides)[number][], name: (i: number) => string) =>
    ORDER.filter((i) => list[i])
      .map((i) => `${name(i)} = ${numText(list[i]!)}`)
      .join(',  ');
  const typed = [0, 1, 2]
    .flatMap((i) => [inputs[`side${i + 1}`]?.trim() && `${sideName(n, i)} = ${inputs[`side${i + 1}`].trim()}`, inputs[`seg${i + 1}`]?.trim() && `${segName(n, i)} = ${inputs[`seg${i + 1}`].trim()}`])
    .filter(Boolean)
    .join(', ');
  return {
    ...base,
    details: [
      ...(r.x && r.want.kind !== 'x' ? [{ label: 'Unknown', value: `${r.variable} = ${numText(r.x)}` }] : []),
      { label: `Sides of △${T}`, value: known(r.sides, (i) => sideName(n, i)) },
      { label: 'Midsegments (half each)', value: known(r.segs, (i) => segName(n, i)) },
      ...(r.perimeter ? [{ label: 'Perimeters', value: `△${T}: ${numText(r.perimeter)},  △${innerName(n)}: ${numText(r.perimeter.mul(Rational.of(1, 2)))}` }] : []),
    ].filter((d) => d.value),
    workHeader: `Midsegments of △${T} (${typed}): find ${r.wantName}`,
    label: `△${T}, ${typed}: ${r.wantName}`,
  };
}

const EXAMPLES: Inputs[] = [
  { ...EMPTY, mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' },
  { ...EMPTY, mode: 'lengths', tri: 'ABC', mid1: 'F', mid2: 'E', mid3: 'D', side1: '18', find: 'DE' },
  { ...EMPTY, mode: 'lengths', tri: 'PQR', mid1: 'M', mid2: 'N', mid3: 'L', side1: '5x - 4', seg1: '2x + 3', find: 'x' },
  { ...EMPTY, mode: 'angles', tri: 'ABC', mid1: 'D', mid2: 'E', mid3: 'F', ang2: '45', ang3: '65', find: 'EDF' },
  { ...EMPTY, mode: 'lengths', tri: 'XYZ', mid1: 'L', mid2: 'M', mid3: 'N', side1: '10', side2: '14', side3: '12', find: 'LMN' },
];

/** Settings New problem keeps: angles or lengths. */
const KEEP = ['mode'];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  return d?.type === 'midsegment' ? { ...EMPTY, ...d.inputs } : null;
}

export function MidsegmentTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="midsegment"
      solve={solve}
      emptyInputs={EMPTY}
      examples={EXAMPLES}
      recognition="midsegment"
      fromRecognized={fromRecognized}
      keepOnNew={KEEP}
      renderInputs={({ inputs, setInput, invalidField, firstRef }) => <MidInputs inputs={inputs} setInput={setInput} invalidField={invalidField} firstRef={firstRef} />}
    />
  );
}

function MidInputs({ inputs, setInput, invalidField, firstRef }: { inputs: Inputs; setInput: (k: string, v: string) => void; invalidField?: string; firstRef: React.RefObject<HTMLInputElement> }) {
  const mode = inputs.mode === 'lengths' ? 'lengths' : 'angles';
  const read = readNames(inputs);
  // While the letters are half-typed, label everything with the defaults.
  const n: MidNames = read.ok ? read.names : (readNames({}) as { ok: true; names: MidNames }).names;
  const typed = (k: string) => (inputs[k] ?? '').trim();
  const find = typed('find');
  const ask = mode === 'angles' ? readAngleName(find) : find.replace(/\b(perimeter|of|the|find|length)\b/gi, '').replace(/[^A-Za-z]/g, '');
  const f = { inputs, setInput, invalidField };
  // Corner letters are one string (tri); typing one corner swaps that letter, and clearing it goes back to its default.
  const triTyped = typed('tri');
  const setCorner = (i: number, letter: string) => setInput('tri', [0, 1, 2].map((j) => (j === i ? letter : triTyped[j]) || n.v[j]).join(''));
  const vertexLabels = [0, 1, 2].map((i) => ({
    text: n.v[i],
    edit: { value: triTyped[i] ?? '', onChange: (l: string) => setCorner(i, l), ariaLabel: `Corner ${i + 1} letter`, placeholder: n.v[i], letter: true, invalid: invalidField === 'tri' },
  }));
  const midLabels = [0, 1, 2].map((i) => ({ text: n.m[i], edit: figEdit(f, `mid${i + 1}`, `Midpoint of ${sideName(n, i)}`, { placeholder: n.m[i], letter: true }) }));
  const first = mode === 'angles' ? 'ang1' : `side${ORDER[0] + 1}`;
  const value = (k: string, aria: string, extra = {}) => ({ text: '', edit: figEdit(f, k, aria, { placeholder: '', inputRef: k === first ? firstRef : undefined, ...extra }) });
  return (
    <div className="geo-inputs">
      <div className="fig-bar">
        <Seg
          label="Finding angles or lengths"
          value={mode}
          onChange={(v) => setInput('mode', v)}
          options={[
            { id: 'angles', label: 'Angles', title: 'An angle at a midpoint, or in the inner triangle' },
            { id: 'lengths', label: 'Lengths', title: 'Half or double, solving for x, or a perimeter' },
          ]}
        />
        <BarInput label="Find" value={inputs.find ?? ''} onChange={(v) => setInput('find', v)} invalid={invalidField === 'find'} placeholder={mode === 'angles' ? `${n.v[0]}${n.m[1]}${n.m[2]}` : `${segName(n, 0)}, x`} />
      </div>
      <MidsegmentFigure
        v={n.v}
        m={n.m}
        angles={figureAngles(inputs)}
        vertexLabels={vertexLabels}
        midLabels={midLabels}
        angleLabels={mode === 'angles' ? [0, 1, 2].map((i) => value(`ang${i + 1}`, `Angle ${n.v[i]}`, { suffix: '°' })) : []}
        sideLabels={mode === 'lengths' ? [0, 1, 2].map((i) => value(`side${i + 1}`, `Side ${sideName(n, i)}`)) : []}
        segLabels={mode === 'lengths' ? [0, 1, 2].map((i) => value(`seg${i + 1}`, `Midsegment ${segName(n, i)}`)) : []}
        ask={mode === 'angles' ? (ask.length <= 3 ? ask : undefined) : ask.length === 2 ? ask : undefined}
        shade={mode === 'lengths' && ask.length === 3 ? ask : undefined}
      />
      <p className="muted small geo-hint">
        {mode === 'angles'
          ? 'Click the figure to type its letters and two or three corner angles (numbers, or like 2x + 5). Find an angle like RWU, or x.'
          : 'Click the figure to type its letters, sides and midsegments (numbers, or like 2x + 3). Find a segment, x, or a triangle like UVW for its perimeter.'}
      </p>
    </div>
  );
}
