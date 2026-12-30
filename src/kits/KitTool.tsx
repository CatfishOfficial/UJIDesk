import { useEffect, useMemo, useState } from 'react';
import { ProblemShell } from '../components/tools/problem/ProblemShell';
import type { SolvedView } from '../components/tools/problem/types';
import { ExprField, NumField, Seg, UnitField } from '../components/tools/problem/fields';
import { LoadFailed, Loading } from '../components/ui/later';
import { Select } from '../components/ui/controls/Select';
import { TopicTool, type TopicSource } from '../components/tools/PhysicsTopicTool';
import { topicEmpty } from '../physics/topic';
import { detectProblem } from '../math/detect';
import { choiceOf, wantsOf, fieldsOf, isTopicKit, kitEmpty, kitMode, kitSettings, runKit, type Inputs, type KitDef, type KitField, type KitModule, type TopicKit } from './kit';
import { kitNow, loadKit } from './load';
import type { KitType } from './meta';
import './kits.css';

/** The window for any kit: loads its file, then draws its modes, boxes and settings on the usual ProblemShell. */
export function KitTool({ winId, type }: { winId: string; type: KitType }) {
  const [kit, setKit] = useState<KitModule | undefined>(() => kitNow(type));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const now = kitNow(type);
    setKit(now);
    setFailed(false);
    if (!now) loadKit(type).then((k) => live && setKit(k), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [type]);
  if (failed) return <LoadFailed onRetry={() => { setFailed(false); loadKit(type).then(setKit, () => setFailed(true)); }} />;
  if (!kit) return <Loading />;
  return isTopicKit(kit) ? <TopicTool key={type} winId={winId} type={type} source={sourceOf(kit)} /> : <KitBody key={type} winId={winId} type={type} kit={kit} />;
}

const sources = new WeakMap<TopicKit, TopicSource>();
function sourceOf(kit: TopicKit): TopicSource {
  let s = sources.get(kit);
  if (!s) {
    const empty = topicEmpty(kit.topic);
    s = { def: kit.topic, empty, examples: kit.examples.map((e) => ({ ...empty, ...e })), figure: kit.figure, series: kit.series, things: kit.things };
    sources.set(kit, s);
  }
  return s;
}

/** A kit's result as the shell shows it. Exported for tests. */
export function kitView(kit: KitDef, i: Inputs): SolvedView {
  const r = runKit(kit, i);
  if (!r.ok) return r;
  const { asks, guide, workHeader, ...rest } = r;
  const mode = kitMode(kit, i);
  return { ...rest, workHeader: workHeader ?? r.label, decisions: () => asks, guide: { ...guide, khan: mode.khan ?? kit.khan } };
}

function KitBody({ winId, type, kit }: { winId: string; type: KitType; kit: KitDef }) {
  const { solve, empty, examples, settings } = useMemo(() => {
    const base = kitEmpty(kit);
    return {
      solve: (i: Inputs) => kitView(kit, i),
      empty: base,
      examples: kit.modes.flatMap((m) => m.examples.map((e) => ({ ...base, mode: m.id, ...e }))),
      settings: kitSettings(kit),
    };
  }, [kit]);
  return (
    <ProblemShell
      winId={winId}
      type={type}
      solve={solve}
      emptyInputs={empty}
      examples={examples}
      recognition="any"
      fromRecognized={(t) => {
        const d = detectProblem(t);
        return d?.type === type ? { ...empty, ...d.inputs } : null;
      }}
      keepOnNew={settings}
      exampleFor={(i) => examples.filter((e) => e.mode === kitMode(kit, i).id)}
      placesSets
      renderInputs={({ inputs, setInput, setInputs, invalidField, firstRef, sets }) => {
        const mode = kitMode(kit, inputs);
        const fields = fieldsOf(mode, inputs);
        const choices = fields.filter((f): f is Extract<KitField, { kind: 'choice' }> => f.kind === 'choice' && !f.inPicture);
        const boxes = fields.filter((f) => f.kind !== 'choice' && !(f.kind === 'num' && f.inPicture));
        const small = boxes.filter((f) => f.kind === 'num' || f.kind === 'unit');
        const bar = (list: typeof choices) => list.length > 0 && (
          <div className="kin-bar">
            {list.map((c) => (
              <div key={c.key} className="kin-find">
                {c.label && <span className="field-label">{c.label}</span>}
                {c.options.length > 4 || c.options.reduce((s, o) => s + o.label.length, 0) > 44 ? (
                  <Select label={c.label} value={choiceOf(c, inputs)} options={c.options.map((o) => ({ id: o.id, label: o.label }))} onChange={(v) => setInput(c.key, v)} />
                ) : (
                  <Seg label={c.label} value={choiceOf(c, inputs)} onChange={(v) => setInput(c.key, v)} options={c.options} />
                )}
              </div>
            ))}
          </div>
        );
        let first = true;
        const ref = () => {
          if (!first) return undefined;
          first = false;
          return firstRef;
        };
        return (
          <>
            {kit.modes.length > 1 && (
              <Seg label="What kind of problem" className="seg-grid kin-modes" value={mode.id} onChange={(v) => setInputs({ ...inputs, mode: v })} options={kit.modes.map((m) => ({ id: m.id, label: m.label, title: m.title }))} />
            )}
            {sets}
            {bar(choices.filter((c) => !c.below))}
            {mode.picture?.({ inputs, setInput, set: (patch) => setInputs({ ...inputs, ...patch }), invalidField, firstRef: ref() })}
            {mode.live?.(inputs, (patch) => setInputs({ ...inputs, ...patch }))}
            {boxes.map((f) => {
              if (f.kind === 'expr')
                return (
                  <ExprField
                    key={`${mode.id}-${f.key}`}
                    label={f.label + (f.optional ? ' (optional)' : '')}
                    value={inputs[f.key] ?? ''}
                    onChange={(v) => setInput(f.key, v)}
                    placeholder={f.placeholder}
                    invalid={invalidField === f.key}
                    inputRef={ref()}
                    preview={f.reads && (inputs[f.key] ?? '').trim() ? safely(() => f.reads!(inputs[f.key])) : f.hint ? null : undefined}
                    hint={f.hint}
                    wants={wantsOf(f)}
                    name={f.key}
                  />
                );
              if (f.kind === 'grid') return <GridField key={`${mode.id}-${f.key}`} field={f} value={inputs[f.key] ?? ''} onChange={(v) => setInput(f.key, v)} invalid={invalidField === f.key} inputRef={ref()} />;
              return null;
            })}
            {bar(choices.filter((c) => c.below))}
            {small.length > 0 && (
              <div className={`kin-fields ${mode.pairs ? 'is-pairs' : ''}`}>
                {small.map((f) =>
                  f.kind === 'unit' ? (
                    <UnitField key={`${mode.id}-${f.key}`} name={f.key} label={f.label} value={inputs[f.key] ?? ''} unit={f.units.includes(inputs[`${f.key}U`]) ? inputs[`${f.key}U`] : f.units[0]} units={f.units} onChange={(v) => setInput(f.key, v)} onUnit={(u) => setInput(`${f.key}U`, u)} invalid={invalidField === f.key} inputRef={ref()} placeholder={f.placeholder} />
                  ) : f.kind === 'num' ? (
                    <NumField key={`${mode.id}-${f.key}`} name={f.key} label={f.label} value={inputs[f.key] ?? ''} onChange={(v) => setInput(f.key, v)} invalid={invalidField === f.key} inputRef={ref()} placeholder={f.placeholder} optional={f.optional} suffix={f.suffix} />
                  ) : null,
                )}
              </div>
            )}
          </>
        );
      }}
    />
  );
}

const safely = <T,>(f: () => T): T | null => {
  try {
    return f();
  } catch {
    return null;
  }
};

/** A grid of little boxes (a matrix, a table). Arrow keys, Enter and pasted rows all work. */
function GridField({ field, value, onChange, invalid, inputRef }: { field: Extract<KitField, { kind: 'grid' }>; value: string; onChange: (v: string) => void; invalid: boolean; inputRef?: React.RefObject<HTMLInputElement> }) {
  const { rows, cols, label } = field;
  const cells = useMemo(() => {
    const lines = value.split(';').map((l) => l.trim().split(/[\s,]+/));
    return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (lines[r]?.[c] && lines[r][c] !== '_' ? lines[r][c] : '')));
  }, [value, rows, cols]);
  const write = (next: string[][]) => onChange(next.every((r) => r.every((c) => !c)) ? '' : next.map((r) => r.map((c) => c.replace(/[\s;,]/g, '') || '_').join(' ')).join('; '));
  const set = (r: number, c: number, v: string) => write(cells.map((row, i) => row.map((x, k) => (i === r && k === c ? v : x))));
  const go = (el: HTMLElement, r: number, c: number) => (el.closest('.kit-cells')?.querySelector(`[data-at="${r},${c}"]`) as HTMLInputElement | null)?.focus();
  return (
    <fieldset className="kit-cells-field">
      <legend className="field-label">{label}</legend>
      <div className={`kit-cells ${invalid ? 'is-invalid' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(38px, 64px))` }}>
        {cells.map((row, r) =>
          row.map((v, c) => (
            <input
              key={`${r}-${c}`}
              ref={r === 0 && c === 0 ? inputRef : undefined}
              data-at={`${r},${c}`}
              className={`field field-math ${invalid && !v ? 'is-invalid' : ''}`}
              value={v}
              aria-label={`${label}, row ${r + 1}, column ${c + 1}`}
              autoComplete="off"
              onChange={(e) => {
                // A space or comma moves on to the next box.
                if (/[\s,]$/.test(e.target.value) && e.target.value.trim()) go(e.target, c + 1 < cols ? r : r + 1, c + 1 < cols ? c + 1 : 0);
                set(r, c, e.target.value.replace(/[\s,;]/g, ''));
              }}
              onPaste={(e) => {
                const t = e.clipboardData.getData('text').trim();
                if (!/[\s,;]/.test(t)) return;
                e.preventDefault();
                const lines = t.split(/[;\n]+/).map((l) => l.trim().split(/[\s,]+/));
                write(cells.map((old, i) => old.map((x, k) => lines[i - r]?.[k - c] ?? x)));
              }}
              onKeyDown={(e) => {
                const at = e.currentTarget;
                const edge = (end: boolean) => (end ? at.selectionStart === at.value.length : at.selectionEnd === 0);
                if (e.key === 'ArrowDown') go(at, r + 1, c);
                else if (e.key === 'ArrowUp') go(at, r - 1, c);
                else if (e.key === 'ArrowRight' && edge(true)) go(at, r, c + 1);
                else if (e.key === 'ArrowLeft' && edge(false)) go(at, r, c - 1);
              }}
            />
          )),
        )}
      </div>
    </fieldset>
  );
}
