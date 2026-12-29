import { ProblemShell } from './problem/ProblemShell';
import type { Inputs, SolvedView } from './problem/types';
import { Seg, UnitField, showUnit } from './problem/fields';
import { Select } from '../ui/controls/Select';
import { MathView } from '../ui/MathView';
import { RollingValue } from '../ui/Smooth';
import { topicFigure } from './physics/TopicFigures';
import { buildTopicLesson, findOf, guideTopic, labelOf, modeOf, solveTopic, topicEquations, topicMeanings, topicQuantities, unitOf, type TopicOk } from '../../physics/topic';
import { sheetFromRun } from '../../links/sheet';
import { TOPIC_DEFS, TOPIC_EMPTY, topicExamples, topicSeries, type TopicType } from '../../physics/topics';
import { G_CHOICES } from '../../physics/kinematics';
import { nameMarkup, namePlain } from '../../math/formula/format';
import { detectProblem } from '../../math/detect';

/**
 * Every mechanics window after Kinematics (Forces, Energy, Momentum, Circular
 * motion, Rotation, Oscillations, Fluids) is this one tool, reading its topic
 * from physics/topics: pick the situation, choose what to find, fill in what's
 * known with units, and the formula engine does the rest.
 */

const memo = new Map<TopicType, (inputs: Inputs) => SolvedView>();

export function topicSolver(type: TopicType): (inputs: Inputs) => SolvedView {
  const hit = memo.get(type);
  if (hit) return hit;
  const def = TOPIC_DEFS[type];
  const solve = (inputs: Inputs): SolvedView => {
    const r = solveTopic(def, inputs);
    if (!r.ok) return { ok: false, error: r.error, field: r.field };
    return view(type, r);
  };
  memo.set(type, solve);
  return solve;
}

function view(type: TopicType, r: TopicOk): SolvedView & { ok: true } {
  const def = TOPIC_DEFS[type];
  const { mode, inputs } = r;
  const main = r.main;
  const rest = r.answers.filter((a) => !main.includes(a));
  const given = mode.fields
    .filter((f) => f.key !== r.find && (inputs[f.key] ?? '').trim())
    .map((f) => {
      const u = unitOf(inputs, f);
      return `${namePlain(f.name)} = ${inputs[f.key].trim()}${u ? ` ${showUnit(u)}` : ''}`;
    })
    .join(', ');
  const choice = (mode.choices ?? []).map((c) => c.options.find((o) => o.id === inputs[c.key])?.label ?? c.options[0].label).join(', ');
  const title = `${mode.label}${choice ? ` (${choice.toLowerCase()})` : ''}`;
  const size = main.length > 1 ? 'lg' : 'xl';
  const eqs = topicEquations(r);
  const caption = [r.verdict, `Assumes: ${r.assumptions.join(' ')}`].filter(Boolean).join(' ');
  return {
    ok: true,
    answer: main.map((a) => `${nameMarkup(a.name)} = ${a.markup}`).join(',  '),
    answerPlain: main.map((a) => `${namePlain(a.name)} = ${a.text}${a.others?.length ? ` or ${a.others.join(' or ')}` : ''}`).join(', '),
    answerSize: size,
    answerView: (
      <span className="kin-answer">
        {main.map((a) => (
          <span key={a.name} className="kin-answer-one">
            <MathView m={`${nameMarkup(a.name)} =`} size={size} />
            <RollingValue text={a.text} markup={a.markup} size={size} />
          </span>
        ))}
      </span>
    ),
    caption,
    details: [
      ...rest.map((a) => ({ label: detailLabel(labelOf(mode, a.name), a.name), value: `${nameMarkup(a.name)} = ${a.markup}` })),
      ...(eqs.length && eqs.length <= 3 ? [{ label: eqs.length > 1 ? 'Formulas used' : 'Formula used', value: eqs.join(',    ') }] : []),
    ],
    figure: topicFigure(r),
    steps: r.steps,
    workHeader: `${title}: ${given}`,
    label: `${def.title}, ${title.toLowerCase()}: ${given}`.replace(/-/g, '−'),
    decisions: () => buildTopicLesson(r),
    guide: guideTopic(def, r),
    quantities: topicQuantities(r),
    series: topicSeries(r),
    sheet: sheetFromRun(r.run, topicMeanings(r)),
  };
}

/** "Frequency f" reads as "Frequency" when the value beside it already says f = …. */
const detailLabel = (label: string, name: string) => {
  const sym = namePlain(name);
  return label.endsWith(` ${sym}`) ? label.slice(0, -sym.length - 1) : label;
};

export function PhysicsTopicTool({ winId, type }: { winId: string; type: TopicType }) {
  const def = TOPIC_DEFS[type];
  const empty = TOPIC_EMPTY[type];
  return (
    <ProblemShell
      winId={winId}
      type={type}
      solve={topicSolver(type)}
      emptyInputs={empty}
      examples={topicExamples(type)}
      recognition="any"
      fromRecognized={(text) => {
        const d = detectProblem(text);
        return d?.type === type ? { ...empty, ...d.inputs } : null;
      }}
      keepOnNew={['mode', 'find', 'g', ...Object.keys(empty).filter((k) => k.endsWith('U')), ...def.modes.flatMap((m) => (m.choices ?? []).map((c) => c.key))]}
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef }) => {
        const mode = modeOf(def, inputs);
        const find = findOf(mode, inputs);
        const firstOpen = mode.fields.findIndex((f) => f.key !== find);
        return (
          <>
            <Seg
              label="Situation"
              className="seg-grid kin-modes"
              value={mode.id}
              onChange={(v) => {
                const next = def.modes.find((m) => m.id === v)!;
                setInputs({ ...inputs, mode: v, find: next.finds?.includes(inputs.find) ? inputs.find : (next.finds?.[0] ?? '') });
              }}
              options={def.modes.map((m) => ({ id: m.id, label: m.label, title: m.title }))}
            />
            {(mode.finds || mode.choices?.length || mode.usesG) && (
              <div className="kin-bar">
                {mode.finds && (
                  <div className="kin-find">
                    <span className="field-label">Find</span>
                    <Seg label="Find" value={find!} onChange={(v) => setInput('find', v)} options={mode.finds.map((k) => ({ id: k, label: namePlain(mode.fields.find((f) => f.key === k)!.name) }))} />
                  </div>
                )}
                {mode.choices?.map((c) => (
                  <div key={c.key} className="kin-find">
                    <span className="field-label">{c.label}</span>
                    {c.options.length > 3 ? (
                      <Select label={c.label} value={c.options.some((o) => o.id === inputs[c.key]) ? inputs[c.key] : c.options[0].id} options={c.options.map((o) => ({ id: o.id, label: o.label }))} onChange={(v) => setInput(c.key, v)} />
                    ) : (
                      <Seg label={c.label} value={c.options.some((o) => o.id === inputs[c.key]) ? inputs[c.key] : c.options[0].id} onChange={(v) => setInput(c.key, v)} options={c.options} />
                    )}
                  </div>
                ))}
                {mode.usesG && (
                  <div className="fig-bar-field">
                    <span className="field-label">g</span>
                    <Select label="g, in m/s²" value={(G_CHOICES as readonly string[]).includes(inputs.g) ? inputs.g : '9.8'} options={G_CHOICES.map((g) => ({ id: g, label: `${g} m/s²` }))} onChange={(v) => setInput('g', v)} />
                  </div>
                )}
              </div>
            )}
            <div className="kin-fields">
              {mode.fields.map((f, i) => (
                <UnitField
                  key={`${mode.id}-${f.key}`}
                  label={f.label}
                  value={inputs[f.key] ?? ''}
                  unit={unitOf(inputs, f)}
                  units={f.units}
                  onChange={(v) => setInput(f.key, v)}
                  onUnit={(u) => setInput(`${f.key}U`, u)}
                  invalid={invalidField === f.key}
                  inputRef={i === firstOpen ? firstRef : undefined}
                  placeholder={f.placeholder ?? f.blankMeans ?? ''}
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
