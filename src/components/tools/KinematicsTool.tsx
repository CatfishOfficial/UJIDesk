import { Fragment } from 'react';
import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { Seg, UnitField } from './problem/fields';
import { Select } from '../ui/controls/Select';
import { MathView } from '../ui/MathView';
import { RollingValue } from '../ui/Smooth';
import { FallStage, LineStage, ProjectileStage, RiverStage, type Fmt } from './physics/KinematicsFigures';
import { eqMarkup, gOptions, readG, KIN_EMPTY, KIN_FIELDS, KIN_FINDS, KIN_MODES, inBoxUnit, solveKinematics, type KinMode } from '../../physics/kinematics';
import { buildKinLesson, guideKinematics } from '../../physics/lesson';
import { nameMarkup, namePlain } from '../../math/formula/format';
import { detectProblem } from '../../math/detect';
import { kinematicsMeanings, kinematicsPath, kinematicsQuantities, kinematicsSeries, kinematicsThings } from '../../physics/kinematicsFeed';
import { boxesOf, sheetFromRun } from '../../links/sheet';
import { Grab } from '../../links/Grab';

/**
 * Kinematics, built like the math solvers: pick the kind of motion, fill in
 * what's known with units, and UJI's formula engine does the rest, with every
 * step, a figure drawn from the answer, and a lesson.
 */
export function solve(inputs: Inputs): SolvedView {
  const r = solveKinematics(inputs);
  if (!r.ok) return { ok: false, error: r.error, field: r.field };
  const mode = r.mode;
  const main = mode === 'projectile' ? r.answers.filter((a) => a.name !== 'v_f') : mode === 'river' ? r.answers.filter((a) => a.name === 't' || a.name === 'x') : r.answers;
  const rest = r.answers.filter((a) => !main.includes(a));
  const show = (name: string) => r.answers.find((a) => a.name === name)?.text ?? '';
  const given = KIN_FIELDS[mode]
    .filter((f) => f.key !== inputs.find && (inputs[f.key] ?? '').trim())
    .map((f) => `${namePlain(f.name)} = ${inputs[f.key].trim()} ${f.units.includes(inputs[`${f.key}U`]) ? inputs[`${f.key}U`] : f.units[0]}`.replace('^2', '²'))
    .join(', ');
  const title = KIN_MODES.find((m) => m.id === mode)!.label;
  const answerPlain = main.map((a) => `${namePlain(a.name)} = ${a.text}${a.others?.length ? ` or ${a.others.join(' or ')}` : ''}`).join(', ');
  return {
    ok: true,
    answer: main.map((a) => `${nameMarkup(a.name)} = ${a.markup}${a.others?.length ? `  "or"  ${a.others.map(valueText).join('  "or"  ')}` : ''}`).join(',  '),
    answerPlain,
    answerSize: main.length > 1 ? 'lg' : 'xl',
    answerView: (
      <span className="kin-answer">
        {main.map((a) => (
          <span key={a.name} className="kin-answer-one">
            <Grab text={`${namePlain(a.name)} = ${a.text}`} className="kin-answer-one">
              <MathView m={`${nameMarkup(a.name)} =`} size={main.length > 1 ? 'lg' : 'xl'} />
              <RollingValue text={a.text} markup={a.markup} size={main.length > 1 ? 'lg' : 'xl'} />
            </Grab>
            {a.others?.map((o) => (
              <Fragment key={o}>
                <MathView m={'"or"'} size={main.length > 1 ? 'lg' : 'xl'} />
                <Grab text={o} name={namePlain(a.name)}>
                  <MathView m={valueText(o)} size={main.length > 1 ? 'lg' : 'xl'} />
                </Grab>
              </Fragment>
            ))}
          </span>
        ))}
      </span>
    ),
    caption: `Assumes: ${r.assumptions.join(' ')}`,
    details: [
      ...(r.equation ? [{ label: 'Equation used', value: eqMarkup(r.equation) }] : []),
      ...rest.map((a) => ({ label: DETAIL_LABEL[a.name] ?? namePlain(a.name), value: `${nameMarkup(a.name)} = ${a.markup}` })),
      ...(mode === 'projectile' ? [{ label: 'Velocity parts', value: `v_x = ${speedIn(r.si.v_x, inputs.v0U)},  v_y = ${speedIn(r.si.v_y, inputs.v0U)}` }] : []),
    ],
    figure:
      mode === 'projectile' ? (
        <ProjectileStage si={r.si} fmt={fmtFor(inputs, 'y0', 'v0')} range={show('R')} top={show('H')} />
      ) : mode === 'river' ? (
        <RiverStage si={r.si} fmt={fmtFor(inputs, 'w', 'vb')} labels={{ across: `${fmtIn(inputs, 'w')}`, down: show('x'), speed: show('v'), angle: `θ = ${show('θ')}` }} />
      ) : mode === 'fall' ? (
        <FallStage si={r.si} fmt={fmtFor(inputs, 'h', 'v')} />
      ) : (
        <LineStage si={r.si} fmt={fmtFor(inputs, 'd', 'v')} />
      ),
    steps: r.steps,
    workHeader: `${title}: ${given}`,
    label: `${title}: ${given}`.replace(/-/g, '−'),
    decisions: () => buildKinLesson(r),
    guide: guideKinematics(r),
    graph: kinematicsPath(mode, r.si),
    quantities: kinematicsQuantities(mode, r.si, r.run),
    series: kinematicsSeries(mode, r.si),
    things: kinematicsThings(mode, r.si),
    sheet: sheetFromRun(r.run, kinematicsMeanings(mode), boxesOf(KIN_FIELDS[mode], mode === 'fall' || mode === 'projectile')),
  };
}

/** "1.68 s" as markup, with the unit upright like the main answer's. */
const valueText = (v: string) => {
  const m = /^(\S+)\s+(.+)$/.exec(v);
  return m ? `${m[1].replace('−', '-')} "${m[2]}"` : v;
};

const DETAIL_LABEL: Record<string, string> = { v_f: 'Landing speed', v: 'Speed from the bank', θ: 'Heading, from straight across' };

/** A speed in the unit of the launch-speed box, to 3 significant figures like the answers. */
const speedIn = (si: number | undefined, unit = 'm/s') => {
  if (si === undefined) return '';
  // cos 90° comes out as 6e-17, not 0.
  const v = Math.abs(si) < 1e-9 ? 0 : Number(inBoxUnit(si, unit || 'm/s').toPrecision(3));
  return `${v} "${unit || 'm/s'}"`;
};
/** Lengths and speeds for a figure, in the units the student picked for those boxes. */
const fmtFor = (inputs: Inputs, lenKey: string, spdKey: string): Fmt => {
  const lu = inputs[`${lenKey}U`] || 'm';
  const su = inputs[`${spdKey}U`] || 'm/s';
  const show = (n: number) => {
    const v = Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(3));
    return String(v).replace('-', '−');
  };
  return {
    unit: lu,
    toUnit: (si) => inBoxUnit(si, lu),
    len: (si) => `${show(inBoxUnit(si, lu))} ${lu}`,
    spd: (si) => `${show(inBoxUnit(si, su))} ${su}`,
  };
};
const fmtIn = (inputs: Inputs, key: string) => `${inputs[key]} ${inputs[`${key}U`] || 'm'}`;

const EXAMPLES: Inputs[] = [
  { ...KIN_EMPTY, mode: 'fall', find: 't', h: '20' },
  { ...KIN_EMPTY, mode: 'projectile', v0: '20', angle: '30' },
  { ...KIN_EMPTY, mode: 'suvat', find: 'd', v0: '20', v: '0', t: '5' },
  { ...KIN_EMPTY, mode: 'suvat', find: 'v', v0: '5', a: '2', d: '10' },
  { ...KIN_EMPTY, mode: 'river', vb: '4', vc: '3', w: '100' },
  { ...KIN_EMPTY, mode: 'projectile', v0: '10', angle: '0', y0: '20' },
];

function fromRecognized(text: string): Inputs | null {
  const d = detectProblem(text);
  return d?.type === 'kinematics' ? { ...KIN_EMPTY, ...d.inputs } : null;
}

export function KinematicsTool({ winId }: { winId: string }) {
  return (
    <ProblemShell
      winId={winId}
      type="kinematics"
      solve={solve}
      emptyInputs={KIN_EMPTY}
      examples={EXAMPLES}
      recognition="any"
      fromRecognized={fromRecognized}
      keepOnNew={['mode', 'find', 'g', ...Object.keys(KIN_EMPTY).filter((k) => k.endsWith('U'))]}
      placesSets
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef, sets }) => {
        const mode = (inputs.mode ?? 'suvat') as KinMode;
        const finds = KIN_FINDS[mode];
        const find = finds?.includes(inputs.find) ? inputs.find : finds?.[0];
        return (
          <>
            <Seg label="Kind of motion" className="seg-grid kin-modes" value={mode} onChange={(v) => setInputs({ ...inputs, mode: v, find: KIN_FINDS[v]?.includes(inputs.find) ? inputs.find : (KIN_FINDS[v]?.[0] ?? inputs.find) })} options={KIN_MODES.map((m) => ({ id: m.id, label: m.label, title: m.title }))} />
            {sets}
            <div className="kin-bar">
              {finds && (
                <div className="kin-find">
                  <span className="field-label">Find</span>
                  <Seg
                    label="Find"
                    value={find!}
                    onChange={(v) => setInput('find', v)}
                    options={finds.map((k) => ({ id: k, label: namePlain(KIN_FIELDS[mode].find((f) => f.key === k)!.name) }))}
                  />
                </div>
              )}
              {(mode === 'fall' || mode === 'projectile') && (
                <div className="fig-bar-field">
                  <span className="field-label">g</span>
                  <Select label="g, in m/s²" value={readG(inputs.g)} options={gOptions(inputs.g)} onChange={(v) => setInput('g', v)} />
                </div>
              )}
            </div>
            <div className="kin-fields">
              {KIN_FIELDS[mode].map((f, i) => (
                <UnitField
                  key={`${mode}-${f.key}`}
                  name={f.key}
                  label={f.label}
                  value={inputs[f.key] ?? ''}
                  unit={f.units.includes(inputs[`${f.key}U`]) ? inputs[`${f.key}U`] : f.units[0]}
                  units={f.units}
                  onChange={(v) => setInput(f.key, v)}
                  onUnit={(u) => setInput(`${f.key}U`, u)}
                  invalid={invalidField === f.key}
                  inputRef={i === (find === KIN_FIELDS[mode][0].key ? 1 : 0) ? firstRef : undefined}
                  placeholder={f.blankMeans !== undefined ? f.blankMeans : ''}
                  finding={f.key === find}
                />
              ))}
            </div>
          </>
        );
      }}
    />
  );
}
