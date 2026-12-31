import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { BarInput, PointField, Seg, figEdit } from './problem/fields';
import { CentroidPlot, MedianFigure } from './figures';
import {
  CENTROID_EMPTY,
  MEDIAN_PARTS,
  buildCentroidLesson,
  centroidLetters,
  centroidSummary,
  partName,
  readCentroidMode,
  solveCentroid,
  typedPoints,
  type CentroidMode,
  type CoordResult,
  type MedianPart,
  type MedianResult,
} from '../../math/centroid';
import { detectProblem } from '../../math/detect';
import { guideCentroid } from '../../math/teaching';
import { plainR } from '../../math/surd';

const EMPTY: Inputs = { ...CENTROID_EMPTY };
/** Settings New problem keeps: coordinates or along a median. */
const KEEP = ['mode'];

const num = (p: [{ toNumber(): number }, { toNumber(): number }]): [number, number] => [p[0].toNumber(), p[1].toNumber()];

function coordView(r: CoordResult): Pick<Extract<SolvedView, { ok: true }>, 'caption' | 'workHeader' | 'label' | 'figure' | 'quantities' | 'things'> {
  const T = r.v.join('');
  const given = [
    ...r.pts.map((p, i) => (r.asked.kind === 'vertex' && r.asked.i === i ? '' : `${r.v[i]}(${plainR(p[0])}, ${plainR(p[1])})`)),
    r.asked.kind === 'centroid' ? '' : `${r.g}(${plainR(r.G[0])}, ${plainR(r.G[1])})`,
  ]
    .filter(Boolean)
    .join(', ');
  const what = r.asked.kind === 'centroid' ? `the centroid ${r.g}` : r.asked.kind === 'vertex' ? `corner ${r.v[r.asked.i]}` : `whether ${r.g} is the centroid`;
  const [px, py] = num(r.asked.kind === 'vertex' ? r.pts[r.asked.i] : r.real);
  const name = r.asked.kind === 'vertex' ? r.v[r.asked.i] : r.g;
  return {
    quantities: [{ key: 'x', label: `x of ${name}`, symbol: 'x', value: px }, { key: 'y', label: `y of ${name}`, symbol: 'y', value: py }],
    things: [{ kind: 'shape', shape: 'polygon', key: 'shape', label: `△${T}`, at: r.pts.map(num), names: [...r.v], also: [{ at: num(r.real), name: r.g }] }],
    caption: r.asked.kind === 'vertex' ? 'The centroid is the average of the corners, so 3 times it is their total.' : 'The centroid is the average of the three corners: where the medians cross.',
    workHeader: `△${T} (${given}): find ${what}`,
    label: `△${T}, ${given}: ${what}`,
    figure: <CentroidPlot v={r.v} g={r.g} corners={r.pts.map(num)} centroid={num(r.real)} ask={r.asked.kind === 'centroid' ? 'g' : r.asked.kind === 'vertex' ? r.asked.i : undefined} />,
  };
}

function medianView(r: MedianResult): Pick<Extract<SolvedView, { ok: true }>, 'caption' | 'workHeader' | 'label' | 'figure'> {
  const L = { v: r.v, g: r.g, m: r.m };
  const nm = (p: (typeof MEDIAN_PARTS)[number]) => partName(p, L);
  const given = MEDIAN_PARTS.filter((p) => r.typed[p]).map((p) => `${nm(p)} = ${r.typed[p]}`).join(', ');
  const what = r.find === 'x' || (r.variable && !r.find) ? r.variable! : r.find ? nm(r.find) : r.check ? 'whether they fit' : r.found.map(nm).join(' and ');
  return {
    caption: `${r.g} is two-thirds of the way from ${r.v[0]} to ${r.m}: ${nm('vg')} = 2 · ${nm('gm')}.`,
    workHeader: `Centroid ${r.g} of △${r.v.join('')}, median ${nm('vm')} (${given}): find ${what}`,
    label: `Median ${nm('vm')}, ${given}: ${what}`,
    figure: (
      <MedianFigure
        v={r.v}
        g={r.g}
        m={r.m}
        parts={Object.fromEntries(MEDIAN_PARTS.map((p) => [p, { text: `${nm(p)} = ${plainR(r.len[p])}` }])) as Record<(typeof MEDIAN_PARTS)[number], { text: string }>}
        ask={r.find && r.find !== 'x' ? [r.find] : r.found}
      />
    ),
  };
}

export function solve(inputs: Inputs): SolvedView {
  const r = solveCentroid(inputs);
  if (r.kind === 'error') return { ok: false, error: r.message, field: r.field };
  return {
    ok: true,
    answer: r.answer,
    answerPlain: r.answerPlain,
    answerSize: r.answerPlain.length > 18 ? 'lg' : undefined,
    steps: r.steps,
    details: centroidSummary(r),
    decisions: () => buildCentroidLesson(r),
    guide: guideCentroid(r),
    ...(r.mode === 'coords' ? coordView(r) : medianView(r)),
  };
}

const EXAMPLES: Inputs[] = [
  { ...EMPTY, p1x: '1', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '9' },
  { ...EMPTY, p1x: '−2', p1y: '0', p2x: '4', p2y: '−3', p3x: '0', p3y: '5' },
  { ...EMPTY, tri: 'PQR', p1x: '1', p1y: '2', p2x: '5', p2y: '4', gx: '3', gy: '5' },
  { ...EMPTY, mode: 'median', vg: '8' },
  { ...EMPTY, mode: 'median', vg: '3x + 2', gm: 'x + 4' },
  { ...EMPTY, mode: 'median', tri: 'JKL', cen: 'P', mid: 'M', vm: '21', find: 'gm' },
];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  return d?.type === 'centroid' ? { ...EMPTY, ...d.inputs } : null;
}

export function CentroidTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="centroid"
      solve={solve}
      emptyInputs={EMPTY}
      examples={EXAMPLES}
      recognition="centroid"
      fromRecognized={fromRecognized}
      keepOnNew={KEEP}
      renderInputs={(args) => <CentroidInputs {...args} />}
    />
  );
}

function CentroidInputs({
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
  const mode = readCentroidMode(inputs);
  const L = centroidLetters(inputs);
  const { v, g, m } = L;
  const f = { inputs, setInput, invalidField };
  const triTyped = (inputs.tri ?? '').trim().toUpperCase();
  const setCorner = (i: number, letter: string) => setInput('tri', [0, 1, 2].map((j) => (j === i ? letter : triTyped[j]) || v[j]).join(''));
  const vertexLabels = [0, 1, 2].map((i) => ({
    text: v[i],
    edit: { value: triTyped[i] ?? '', onChange: (l: string) => setCorner(i, l), ariaLabel: `Corner ${i + 1} letter`, placeholder: v[i], letter: true, invalid: invalidField === 'tri' },
  }));
  const switchTo = (next: CentroidMode) => next !== mode && setInputs({ ...inputs, mode: next });

  const bar = (
    <div className="fig-bar">
      <Seg
        label="What's given"
        value={mode}
        onChange={switchTo}
        options={[
          { id: 'coords', label: 'Coordinates', title: 'Corners on a grid: the centroid, or a missing corner' },
          { id: 'median', label: 'Along a median', title: 'Lengths along a median: the 2 : 1 split' },
        ]}
      />
    </div>
  );

  if (mode === 'median') {
    const edit = (p: MedianPart, inputRef?: React.RefObject<HTMLInputElement>) => ({ text: '', edit: figEdit(f, p, partName(p, L), { prefix: `${partName(p, L)} =`, placeholder: '', inputRef }) });
    return (
      <div className="geo-inputs">
        {bar}
        <MedianFigure
          v={v}
          g={g}
          m={m}
          vertexLabels={vertexLabels}
          centroidLabel={{ text: g, edit: { value: (inputs.cen ?? '').toUpperCase(), onChange: (l) => setInput('cen', l), ariaLabel: 'Centroid letter', placeholder: g, letter: true } }}
          midLabel={{ text: m, edit: { value: (inputs.mid ?? '').toUpperCase(), onChange: (l) => setInput('mid', l), ariaLabel: 'Midpoint letter', placeholder: m, letter: true } }}
          parts={{ vg: edit('vg', firstRef), gm: edit('gm'), vm: edit('vm') }}
        />
        <p className="muted small geo-hint">
          {`${v[0]}${m} is a median: ${m} is the midpoint of ${v[1]}${v[2]}. Type the lengths you know (numbers, or like 3x + 2) and leave blank the ones to find. With x, give two of them.`}
        </p>
      </div>
    );
  }

  const pts = typedPoints(inputs);
  const point = (key: string, legend: string, sub: string, ref?: React.RefObject<HTMLInputElement>) => (
    <PointField
      key={key}
      legend={legend}
      x={inputs[`${key}x`] ?? ''}
      y={inputs[`${key}y`] ?? ''}
      onX={(val) => setInput(`${key}x`, val)}
      onY={(val) => setInput(`${key}y`, val)}
      invalidX={invalidField === `${key}x`}
      invalidY={invalidField === `${key}y`}
      inputRef={ref}
      sub={sub}
      onPoint={(x, y) => setInputs({ ...inputs, [`${key}x`]: x, [`${key}y`]: y })}
      name={`${key}x`}
    />
  );
  return (
    <div className="geo-inputs">
      {bar}
      <div className="p-split">
        <CentroidPlot v={v} g={g} corners={pts.corners} centroid={pts.g} />
        <div className="p-split-fields">
          <div className="fig-bar">
            <BarInput label="Corners" value={inputs.tri ?? ''} onChange={(val) => setInput('tri', val)} placeholder="ABC" invalid={invalidField === 'tri'} />
            <BarInput label="Centroid" value={inputs.cen ?? ''} onChange={(val) => setInput('cen', val)} placeholder="G" />
          </div>
          <div className="points-grid cen-points">
            {point('p1', `Corner ${v[0]}`, '₁', firstRef)}
            {point('p2', `Corner ${v[1]}`, '₂')}
            {point('p3', `Corner ${v[2]}`, '₃')}
            {point('g', `Centroid ${g}`, 'ɢ')}
          </div>
        </div>
      </div>
      <p className="muted small geo-hint">Type three of the four points and leave the other blank: all three corners to find the centroid, or two corners and the centroid to find the third corner.</p>
    </div>
  );
}
