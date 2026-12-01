import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { NumField, Seg } from './problem/fields';
import { MidsegmentFigure } from './figures';
import { buildMidsegmentLesson, figureAngles, innerName, MID_EMPTY, numText, readAngleName, readNames, segName, sideName, solveMidsegment, triName, type MidNames } from '../../math/midsegment';
import { detectProblem } from '../../math/detect';
import { guideMidsegment } from '../../math/teaching';
import { Rational } from '../../math/rational';

const EMPTY: Inputs = { ...MID_EMPTY };
/** Sides and midpoints in reading order of the triangle's name: RS, ST, RT. */
const ORDER = [2, 0, 1];

function solve(inputs: Inputs): SolvedView {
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
  return (
    <div className="geo-inputs">
      <Seg
        label="Find"
        value={mode}
        onChange={(v) => setInput('mode', v)}
        options={[
          { id: 'angles', label: 'Angles', title: 'An angle at a midpoint, or in the inner triangle' },
          { id: 'lengths', label: 'Lengths', title: 'Half or double, solving for x, or a perimeter' },
        ]}
      />
      <div className="mid-letters">
        <NumField label="Triangle" value={inputs.tri ?? ''} onChange={(v) => setInput('tri', v)} invalid={invalidField === 'tri'} inputRef={firstRef} placeholder="ABC" />
        {ORDER.map((i) => (
          <NumField
            key={i}
            label={`Mid of ${sideName(n, i)}`}
            value={inputs[`mid${i + 1}`] ?? ''}
            onChange={(v) => setInput(`mid${i + 1}`, v)}
            invalid={invalidField === `mid${i + 1}`}
            placeholder={n.auto[i] ? n.m[i] : ''}
          />
        ))}
      </div>
      <MidsegmentFigure
        v={n.v}
        m={n.m}
        angles={figureAngles(inputs)}
        angleLabels={mode === 'angles' ? [0, 1, 2].map((i) => (typed(`ang${i + 1}`) ? { text: `${typed(`ang${i + 1}`).replace(/°$/, '')}°` } : null)) : []}
        sideLabels={mode === 'lengths' ? [0, 1, 2].map((i) => (typed(`side${i + 1}`) ? { text: typed(`side${i + 1}`) } : null)) : []}
        segLabels={mode === 'lengths' ? [0, 1, 2].map((i) => (typed(`seg${i + 1}`) ? { text: typed(`seg${i + 1}`) } : null)) : []}
        ask={mode === 'angles' ? (ask.length <= 3 ? ask : undefined) : ask.length === 2 ? ask : undefined}
        shade={mode === 'lengths' && ask.length === 3 ? ask : undefined}
      />
      {mode === 'angles' ? (
        <div className="num-grid num-grid-tight">
          {[0, 1, 2].map((i) => (
            <NumField key={i} label={`∠${n.v[i]}`} value={inputs[`ang${i + 1}`] ?? ''} onChange={(v) => setInput(`ang${i + 1}`, v)} invalid={invalidField === `ang${i + 1}`} suffix="°" placeholder="?" />
          ))}
          <NumField label="Find ∠" value={inputs.find ?? ''} onChange={(v) => setInput('find', v)} invalid={invalidField === 'find'} placeholder={`${n.v[0]}${n.m[1]}${n.m[2]}`} />
        </div>
      ) : (
        <div className="num-grid">
          {ORDER.map((i) => (
            <NumField key={`s${i}`} label={sideName(n, i)} value={inputs[`side${i + 1}`] ?? ''} onChange={(v) => setInput(`side${i + 1}`, v)} invalid={invalidField === `side${i + 1}`} placeholder="?" />
          ))}
          {ORDER.map((i) => (
            <NumField
              key={`g${i}`}
              label={`${segName(n, i)} ∥ ${sideName(n, i)}`}
              value={inputs[`seg${i + 1}`] ?? ''}
              onChange={(v) => setInput(`seg${i + 1}`, v)}
              invalid={invalidField === `seg${i + 1}`}
              placeholder="?"
            />
          ))}
          <NumField label="Find" value={inputs.find ?? ''} onChange={(v) => setInput('find', v)} invalid={invalidField === 'find'} placeholder={`${segName(n, 0)}, x or ${innerName(n)}`} />
        </div>
      )}
      <p className="muted small geo-hint">
        {mode === 'angles'
          ? 'Type each midpoint’s letter under its side, two or three corner angles (numbers, or expressions like 2x + 5), and the angle to find (like RWU), or x.'
          : 'Lengths can be numbers or expressions like 2x + 3. Find a segment, x, or a triangle’s perimeter.'}
      </p>
    </div>
  );
}
