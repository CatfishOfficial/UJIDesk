import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Camera, Copy, ClipboardList, History, LineChart, RotateCcw, ArrowRight, ChevronDown, CornerDownLeft, Sparkles } from 'lucide-react';
import { useWorkspace, useWindowData, uid, usePracticeLock } from '../../../state/store';
import { PixelIcon } from '../../ui/pixel-icons/PixelIcon';
import { stepsToPlain } from '../../../math/steps';
import { grouped } from '../../ui/MathView';
import { HandArrow } from '../../ui/HandDrawn';
import { StepsList } from './StepsList';
import { LessonPanel } from './LessonPanel';
import { RecognitionDialog } from './LaterRecognition';
import type { RecognitionKind, RecognitionResult } from './RecognitionDialog';
import { PhotoChip, PhotoView } from './PhotoChip';
import { copyText, openHelper } from '../bridge';
import { Grab, GrabMath } from '../../../links/Grab';
import { useGraphChoice } from '../../../links/GraphChoice';
import { canDraw, graphIt } from '../../../links/sync';
import { freshLesson, type Inputs, type LessonState, type ProblemData, type SolvedView } from './types';
import type { WindowType } from '../../../state/types';
import { PRACTICE_TOPIC, similarProblem } from '../../../math/similar';
import { plainInputs } from '../../../math/typed';
import { detectProblem, type ProblemType } from '../../../math/detect';
import { KhanLinks } from './KhanLinks';
import { dropPhoto, keepPhoto, useImportedPhoto } from '../../../state/importPhoto';
import { TOOLS } from '../../../data/tools';
import { useFeed } from '../../../links/feed';
import { sharedQuantities } from '../../../links/quantities';
import { OverTime } from '../../../links/OverTime';
import { FillContext, LinkOffers, SetChips, canUse } from '../../../links/offers';
import { UseIn } from '../../../links/UseIn';
import { thingsOf } from '../../../links/equations';
import { SolverContext, type SolverCtx } from './solverContext';
import { Seg } from './fields';
import { GlowCard } from '../../ui/Smooth';
import { topicOfType } from '../../../data/mathTopics';
import { mathSheet } from '../../../links/mathSheets';
import type { FeedSheet, Fill, Fills } from '../../../links/types';
import { linkForValue } from '../../../links/links';
import { linkFlow } from '../../../links/fx';
import { refuseLoop, wouldLoop } from '../../../links/send';

const NO_FILLS: Fills = {};
const sheetFields = (sheet: FeedSheet | null | undefined) => (sheet ? { sheet } : { noSheet: true });

export interface InputRenderArgs {
  inputs: Inputs;
  setInput: (key: string, value: string) => void;
  setInputs: (inputs: Inputs) => void;
  invalidField?: string;
  firstRef: RefObject<HTMLInputElement>;
  /** "Triangle from Right-triangle trig": for a tool with `placesSets` to put under its tabs. */
  sets: ReactNode;
}

interface Props {
  winId: string;
  type: WindowType;
  solve: (inputs: Inputs) => SolvedView;
  renderInputs: (args: InputRenderArgs) => ReactNode;
  emptyInputs: Inputs;
  examples: Inputs[];
  recognition: RecognitionKind;
  fromRecognized: (text: string) => Inputs | null;
  /** Settings rather than parts of the problem (a shape, a mode, an answer form): New problem keeps them. */
  keepOnNew?: string[];
  /** Narrows "Try an example" to the kind of problem that's picked. */
  exampleFor?: (inputs: Inputs) => Inputs[];
  /** It puts the chips for whole sets itself, under its tabs. */
  placesSets?: boolean;
}

/** Every linked box's value into the solved problem, so the answer keeps up without touching anything else being typed. */
function solvedWith(solved: Inputs, inputs: Inputs, fills: Fills): Inputs {
  const next = { ...solved };
  for (const [k, f] of Object.entries(fills)) {
    if (!f.live || !(k in inputs)) continue;
    next[k] = inputs[k];
    if (`${k}U` in inputs) next[`${k}U`] = inputs[`${k}U`];
  }
  return next;
}
/** The linked boxes that still have their linked value once the inputs are replaced (an old problem, an example). */
const stillLinked = (fills: Fills | undefined, was: Inputs, next: Inputs): Fills => Object.fromEntries(Object.entries(fills ?? {}).map(([k, f]) => [k, f.live && (next[k] ?? '') !== (was[k] ?? '') ? { ...f, live: undefined } : f]));

const sameInputs = (a: Inputs | null, b: Inputs) => !!a && Object.keys(b).every((k) => (a[k] ?? '').trim() === (b[k] ?? '').trim());

/**
 * Shared shell for reusable problem instruments: input, solve, result, work,
 * lesson, next problem and history. A single window handles problem after problem.
 */
export function ProblemShell({ winId, type, solve: solveRead, renderInputs, emptyInputs, examples, recognition, fromRecognized, keepOnNew = [], exampleFor, placesSets }: Props) {
  const [data, update] = useWindowData<ProblemData>(winId);
  // Mixed numbers, "$20", "a = 5" and the like, said the way the solver reads them.
  const solve = useCallback((i: Inputs) => solveRead(plainInputs(type, i)), [solveRead, type]);
  const mode = useWorkspace((s) => s.mode);
  const setMode = useWorkspace((s) => s.setMode);
  const pushRecent = useWorkspace((s) => s.pushRecent);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [importing, setImporting] = useState<{ image: string | null } | null>(null);
  const photo = useImportedPhoto(winId);
  const [photoOpen, setPhotoOpen] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  const locked = usePracticeLock();
  const lessonRef = useRef<HTMLDivElement>(null);
  // Solve again on an answer already showing: nothing to work out, so play its animation again.
  const [replay, setReplay] = useState(0);

  const inputs = data.inputs ?? emptyInputs;
  const liveKey = Object.values(data.fills ?? {}).filter((f) => f.live).map((f) => `${f.from}:${f.key}`).join();
  const solvedView = useMemo(() => (data.solved ? solve(data.solved) : null), [data.solved, solve]);
  // Share the answer with linked windows (src/links): published on every solve, never during practice.
  useEffect(() => {
    const title = TOOLS[type].title;
    if (!solvedView?.ok || locked) {
      useFeed.getState().publish(winId, { title, quantities: [], series: [], empty: !data.solved });
      return;
    }
    // What its linked boxes follow, so its answers are never offered back there. (A scratchpad can use an
    // answer made from one of its names. It checks for circles name by name: links/loops.ts.)
    const { feeds } = useFeed.getState();
    const { windows } = useWorkspace.getState();
    const via = [...new Set(Object.values(data.fills ?? {}).filter((f) => f.live).flatMap((f) => [...(windows[f.from]?.type === 'scratchpad' ? [] : [f.from]), ...(feeds[f.from]?.quantities.find((q) => q.key === f.key)?.via ?? [])]))].filter((id) => id !== winId);
    const quantities = sharedQuantities(solvedView, data.solved ?? {});
    useFeed.getState().publish(winId, {
      title,
      quantities: via.length ? quantities.map((q) => ({ ...q, via: [...new Set([...(q.via ?? []), ...via])] })) : quantities,
      things: thingsOf(solvedView, data.solved ?? {}),
      series: solvedView.series ?? [],
      graph: solvedView.graph,
      ...sheetFields(solvedView.sheet ?? mathSheet(type, data.solved)),
    });
  }, [solvedView, locked, winId, type, liveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);

  const lesson = data.lesson ?? freshLesson();
  const decisions = useMemo(() => (solvedView?.ok ? solvedView.decisions(lesson.accepted) : []), [solvedView, lesson.accepted]);
  const edited = !!data.solved && !sameInputs(data.solved, inputs);
  /** Why the answer isn't keeping up with a linked box. */
  const behind = useMemo(() => {
    if (!edited || !data.solved || !data.fills || !Object.values(data.fills).some((f) => f.live)) return null;
    const v = solve(solvedWith(data.solved, inputs, data.fills));
    return v.ok ? null : v.error;
  }, [edited, data.solved, data.fills, inputs, solve]);
  // Menus (a mode, a unit) always have something picked; only what's typed counts.
  const isEmpty = Object.entries(inputs).every(([k, v]) => keepOnNew.includes(k) || !v?.trim());

  // A chip from a linked window says where its value came from just before it fills the box, so both are one undo step.
  const filling = useRef<Fills | null>(null);
  /** New values for linked boxes. If they can't be solved, the last answer stays (see `behind`). */
  const linked = (d: ProblemData, next: Inputs, fills: Fills): Partial<ProblemData> => {
    if (!d.solved) return { inputs: next, fills };
    const solved = solvedWith(d.solved, next, fills);
    return { inputs: next, fills, ...(solve(solved).ok ? { solved } : {}) };
  };
  const fillCtx = useMemo(() => ({
    fills: data.fills ?? NO_FILLS,
    linkable: true,
    follow: (name: string, fill: Fill) => {
      // Not something to undo, or a problem to remember: it's the same one, keeping up.
      update((d) => linked(d, { ...(d.inputs ?? emptyInputs), [name]: fill.text }, { ...d.fills, [name]: fill }), { record: false });
      linkFlow(fill.from, winId);
    },
    link: (name: string, given?: Fill) => {
      const f = given ?? data.fills?.[name];
      if (!f) return;
      const way = wouldLoop({ win: f.from, key: f.key }, winId);
      if (way) return refuseLoop(way);
      linkForValue(f.from, winId);
      update((d) => linked(d, d.inputs ?? emptyInputs, { ...d.fills, [name]: { ...f, live: true } }), { merge: false });
    },
    unlink: (name: string) => update((d) => ({ fills: { ...d.fills, [name]: { ...d.fills![name], live: undefined } } }), { merge: false }),
    mark: (name: string, fill: Fill) => void (filling.current = fill.once ? null : { [name]: fill }), reads: (name: string, text: string) => canUse(solve, inputs, name, text),
  }), [data.fills, inputs, solve]); // eslint-disable-line react-hooks/exhaustive-deps
  const setInputs = (next: Inputs) => {
    const got = filling.current;
    filling.current = null;
    // Anything else that changes a linked box's value (a whole set, another tab) unlinks it.
    const fills = { ...stillLinked(data.fills, inputs, next), ...got };
    if (got && Object.values(got).some((f) => f.live)) update((d) => linked(d, next, fills), { merge: false });
    else update(got || Object.values(data.fills ?? {}).some((f) => f.live) ? { inputs: next, fills } : { inputs: next });
    if (error) setError(null);
  };

  const submit = (override?: Inputs) => {
    const target = override ?? inputs;
    if (Object.values(target).every((v) => !v.trim())) {
      firstRef.current?.focus();
      return;
    }
    const view = solve(target);
    if (!view.ok) {
      setError({ text: view.error, field: view.field });
      return;
    }
    setError(null);
    const changed = !sameInputs(data.solved, target);
    if (!changed && !override) {
      setReplay((n) => n + 1);
      return;
    }
    const entry = { id: uid('h'), inputs: target, label: view.label, answerPlain: view.answerPlain, ts: Date.now() };
    update((d) => ({
      inputs: target,
      solved: target,
      ...(override && d.fills ? { fills: stillLinked(d.fills, d.inputs ?? emptyInputs, target) } : {}),
      lesson: changed ? freshLesson() : d.lesson,
      history: changed ? [entry, ...(d.history ?? []).filter((h) => h.label !== view.label)].slice(0, 15) : d.history,
    }));
    pushRecent({ windowId: winId, type, label: view.label, input: target, ts: Date.now() });
  };

  /** A different problem now: the photo of the last one would only mislead. */
  const forgetPhoto = () => {
    dropPhoto(winId);
    setPhotoOpen(false);
  };

  /** Clears for the next problem (keeping the tool's settings), but keeps the last answer visible until a new one replaces it. */
  const nextProblem = () => {
    const kept = Object.fromEntries(keepOnNew.filter((k) => k in emptyInputs).map((k) => [k, inputs[k] ?? emptyInputs[k]]));
    update({
      inputs: { ...emptyInputs, ...kept },
      solved: null,
      lesson: null,
      fills: {},
      previous: solvedView?.ok ? { label: solvedView.label, answerPlain: solvedView.answerPlain } : data.previous,
    });
    forgetPhoto();
    setError(null);
    requestAnimationFrame(() => firstRef.current?.focus());
  };

  const setLesson = (next: LessonState) => update({ lesson: next });

  /** Another problem of the same kind, solved straight away so the lesson starts over on it. */
  const trySimilar = () => {
    const next = similarProblem(type as ProblemType, data.solved ?? inputs);
    if (next) {
      forgetPhoto();
      submit(next);
    }
    requestAnimationFrame(() => lessonRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };
  const practiceTopic = PRACTICE_TOPIC[type as ProblemType];
  /** A Challenge set on this topic: the "on your own" step. */
  const practice = () => {
    const ws = useWorkspace.getState();
    const existing = Object.values(ws.windows).find((w) => w.type === 'challenge');
    if (existing) {
      if (existing.data.phase !== 'playing') ws.updateData(existing.id, { mix: practiceTopic, phase: 'setup' });
      ws.restore(existing.id);
    } else ws.openWindow('challenge', { near: winId, data: { mix: practiceTopic } });
  };

  const why = (lessonId: string) => {
    const idx = decisions.findIndex((d) => d.id === lessonId);
    setMode('lesson');
    if (idx >= 0) {
      const cur = data.lesson ?? freshLesson();
      update({ lesson: { ...cur, step: idx, done: false, hints: 0, feedback: null, draft: '' } });
    }
    requestAnimationFrame(() => lessonRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };

  // A problem typed in the backpack (on open, or into this already-open tool): solve it straight away.
  useEffect(() => {
    if (!data.autoSolve) return;
    update({ autoSolve: false }, { record: false });
    submit(data.inputs);
  }, [data.autoSolve]);

  // Paste a screenshot straight into the tool to start an import.
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-window-id="${winId}"]`);
    if (!el) return;
    const onPaste = (e: ClipboardEvent) => {
      if (importing) return;
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        setImporting({ image: URL.createObjectURL(file) });
      }
    };
    el.addEventListener('paste', onPaste);
    return () => el.removeEventListener('paste', onPaste);
  }, [winId, importing]);

  if (locked) return <PracticePause />;
  const topic = topicOfType(type);
  const tabs: { id: ProblemType; label: string; title: string }[] = (topic?.modes ?? []).map((m) => ({ id: m.type as ProblemType, label: m.label, title: m.title }));
  // Work in a tab that has since moved to another window (Triangles used to be one) stays within reach.
  for (const [t, d] of Object.entries(data.modes ?? {})) if (!tabs.some((o) => o.id === t) && TOOLS[t as ProblemType]?.hasContent?.(d)) tabs.push({ id: t as ProblemType, label: topicOfType(t as ProblemType)?.modes.find((m) => m.type === t)?.label ?? TOOLS[t as ProblemType].title, title: 'Has work in it from before' });
  if (tabs.length && !tabs.some((o) => o.id === type)) tabs.unshift({ id: type as ProblemType, label: TOOLS[type].title, title: TOOLS[type].description });

  const solverCtx: SolverCtx = {
    winId,
    solved: data.solved,
    resolve: (patch) => {
      const next = { ...(data.solved ?? inputs), ...patch };
      update({ inputs: next, solved: next }, { merge: 'figure-drag' });
      if (error) setError(null);
    },
    replay,
  };

  const sets = <SetChips winId={winId} type={type} inputs={inputs} empty={emptyInputs} solved={data.solved ?? null} solve={solve} onFill={setInputs} />;
  return (
    <SolverContext.Provider value={solverCtx}>
    <div className="problem">
      <div className="problem-in">
      <div className="problem-top">
        <button
          type="button"
          className={`mode-pill is-${mode}`}
          onClick={() => setMode(mode === 'cheat' ? 'lesson' : 'cheat')}
          title="Switch help style (also in your backpack). Your problem stays put."
        >
          <span className="mode-pill-dot" aria-hidden="true" />
          {mode === 'cheat' ? 'Cheat' : 'Lesson'}
          <span className="sr-only">mode. Switch to {mode === 'cheat' ? 'Lesson' : 'Cheat'}.</span>
        </button>
        {photo && <PhotoChip photo={photo} open={photoOpen} onToggle={() => setPhotoOpen(!photoOpen)} />}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-quiet btn-sm glisten" onClick={() => setImporting({ image: null })} title="Photo, upload, or paste a screenshot">
          <Camera size={14} /> Import
        </button>
        {(data.history?.length ?? 0) > 0 && (
          <button type="button" className={`btn btn-quiet btn-sm ${showHistory ? 'is-on' : ''}`} onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>
            <History size={14} /> Recent
          </button>
        )}
      </div>

      {tabs.length > 1 && (
        <Seg
          label={`${topic?.title ?? TOOLS[type].title}: what kind of problem`}
          className="seg-grid kin-modes topic-modes"
          value={type}
          onChange={(t) => useWorkspace.getState().switchMode(winId, t)}
          options={tabs}
        />
      )}

      {photo && photoOpen && <PhotoView photo={photo} fixed={{ type, inputs }} onHide={() => setPhotoOpen(false)} onForget={forgetPhoto} />}

      {showHistory && (
        <ul className="history">
          {data.history.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className="history-item"
                onClick={() => {
                  forgetPhoto();
                  submit(h.inputs);
                  setShowHistory(false);
                }}
                title="Bring this problem back"
              >
                <span className="history-label">{h.label}</span>
                <span className="history-answer">{h.answerPlain}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="problem-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <LinkOffers winId={winId}>
        <FillContext.Provider value={fillCtx}>
          {!placesSets && sets}
          {renderInputs({
            inputs,
            setInputs,
            // From the store, so two in a row (a number, then its unit) both count.
            setInput: (k, v) => setInputs({ ...inputs, ...(useWorkspace.getState().windows[winId]?.data as Partial<ProblemData> | undefined)?.inputs, [k]: v }),
            invalidField: error?.field,
            firstRef,
            sets,
          })}
        </FillContext.Provider>
        </LinkOffers>
        <div className="problem-actions">
          <button type="submit" className="btn btn-primary">
            {mode === 'cheat' ? 'Solve' : 'Guide me'} <CornerDownLeft size={13} aria-hidden="true" style={{ opacity: 0.7 }} />
          </button>
          {(data.solved || !isEmpty) && (
            <button type="button" className="btn btn-quiet" onClick={nextProblem} title="Clear the inputs for a new problem">
              <RotateCcw size={14} /> Next problem
            </button>
          )}
          {isEmpty && !data.solved && (
            <button
              type="button"
              className="btn btn-quiet btn-sm try-example"
              onClick={() => {
                // An example is for seeing how it's done, so it always walks through the lesson.
                if (mode !== 'lesson') setMode('lesson');
                forgetPhoto();
                const some = exampleFor?.(inputs) ?? [];
                const from = some.length ? some : examples;
                submit(from[Math.floor(Math.random() * from.length)]);
              }}
            >
              <Sparkles size={13} /> Try an example
            </button>
          )}
        </div>
        {error && (
          <div className="problem-error" role="alert">
            <HandArrow tone="coral" flip style={{ flex: 'none' }} />
            <p className="hand">{error.text}</p>
          </div>
        )}
      </form>

      {!data.solved && data.previous && (
        <div className="previous">
          <span className="muted small">Previous</span>
          <span className="previous-label">{data.previous.label}</span>
          <Grab className="previous-answer" text={data.previous.answerPlain}>
            {data.previous.answerPlain}
          </Grab>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => copyText(data.previous!.answerPlain, 'Answer copied')} aria-label="Copy previous answer">
            <Copy size={13} />
          </button>
        </div>
      )}

      {solvedView && !solvedView.ok && <p className="problem-error hand">{solvedView.error}</p>}
      </div>

      {/* The answer side: under the inputs, or beside them in a wide window. */}
      <div className="problem-out">

      {/* Before the first problem: a soft pad that says where the answer will land, so the space below isn't just empty. */}
      {!data.solved && !data.previous && !error && (
        <div className="landing-pad" aria-hidden="true">
          <span className="landing-pad-dots">
            <i />
            <i />
            <i />
          </span>
          <span className="hand">{mode === 'cheat' ? 'your answer lands here, with every step' : 'the lesson walks through it here, one step at a time'}</span>
        </div>
      )}

      {solvedView?.ok && (
        <div className="result-area">
          {behind && (
            <p className="edited-note is-behind" role="status">
              ⚠ A linked value can’t be used here, so this is the last answer that worked. {behind}
            </p>
          )}
          {edited && !behind && (
            <p className="edited-note">
              Showing the last solved problem. Press <kbd>Enter</kbd> to solve your edit.
            </p>
          )}

          {mode === 'cheat' ? (
            <>
              <GlowCard className="result-card">
                <div className="result-head">
                  <div className="result-answer">
                    {solvedView.answerView ?? <GrabMath m={solvedView.answer} size={solvedView.answerSize ?? 'xl'} />}
                  </div>
                  <ResultTools winId={winId} type={type} view={solvedView} />
                </div>
                {solvedView.caption && <p className="result-caption">{grouped(solvedView.caption)}</p>}
                {solvedView.details && solvedView.details.length > 0 && (
                  <dl className="result-details">
                    {solvedView.details.map((d) => (
                      <div key={d.label} className="result-detail">
                        <dt>{d.label}</dt>
                        <dd>
                          <GrabMath m={d.value} name={d.label} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {solvedView.figure && <div className="result-figure">{solvedView.figure}</div>}
              </GlowCard>
              <button type="button" className="work-toggle" onClick={() => update({ showWork: !data.showWork })} aria-expanded={data.showWork}>
                <ChevronDown size={14} style={{ transform: data.showWork ? 'none' : 'rotate(-90deg)' }} /> Show your work
              </button>
              {data.showWork && (
                <>
                  <StepsList steps={solvedView.steps} onWhy={why} />
                  {solvedView.guide && solvedView.guide.khan.length > 0 && <KhanLinks links={solvedView.guide.khan.slice(0, 2)} title="Learn it on Khan Academy" compact />}
                </>
              )}
            </>
          ) : (
            <div ref={lessonRef}>
              <LessonPanel
                decisions={decisions}
                state={lesson}
                onChange={setLesson}
                onHelper={(k, calc) => openHelper(winId, k, calc)}
                onNext={nextProblem}
                answer={solvedView.answer}
                caption={solvedView.caption}
                guide={solvedView.guide}
                onSimilar={trySimilar}
                onPractice={practiceTopic ? practice : undefined}
                tool={type}
                useIn={<UseIn winId={winId} type={type} look="button" note={solvedView.ok ? `${solvedView.label}\n${solvedView.answerPlain}` : undefined} />}
              />
              {!lesson.done && (
                <button type="button" className="work-toggle subtle" onClick={() => setMode('cheat')}>
                  Just show me the answer <ArrowRight size={13} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      </div>

      {importing && (
        <RecognitionDialog
          kind={recognition}
          initialImage={importing.image}
          onClose={() => setImporting(null)}
          onUse={(result: RecognitionResult) => {
            // A structured guess (or a tool picked by hand) for a *different* tool opens that
            // tool instead of force-fitting it into this one; for this tool, its fields are more
            // reliable than re-parsing the text through fromRecognized.
            const parsed = result.structured ? null : fromRecognized(result.text);
            // Not this tool's kind of problem: if the shared router knows whose it is, that one opens beside it.
            const other = result.structured ?? (parsed ? null : detectProblem(result.text));
            let into = winId;
            if (parsed || other?.type === type) {
              const next = parsed ?? { ...emptyInputs, ...other!.inputs };
              setInputs(next);
              submit(next);
            } else if (other) {
              into = useWorkspace.getState().openWindow(other.type, { near: winId, data: { inputs: other.inputs, autoSolve: true } });
            } else return false;
            // The photo goes with the problem, to whichever tool took it; typed text leaves none behind.
            if (result.photo) keepPhoto(into, result.photo);
            else dropPhoto(into);
            if (into === winId) setPhotoOpen(false);
            setImporting(null);
            return true;
          }}
        />
      )}
    </div>
    </SolverContext.Provider>
  );
}

/** The answer's own small tools, in the corner of the card: copy it, copy the work, graph it. */
function ResultTools({ winId, type, view }: { winId: string; type: WindowType; view: Extract<SolvedView, { ok: true }> }) {
  const graphs = useGraphChoice(winId);
  return (
    <div className="result-tools">
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => copyText(view.answerPlain, 'Answer copied')} title="Copy answer" aria-label="Copy answer">
        <Copy size={14} />
        <span className="rt-label">Copy</span>
      </button>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => copyText(stepsToPlain(view.workHeader, view.steps, view.answerPlain), 'Work copied')} title="Copy work" aria-label="Copy work">
        <ClipboardList size={14} />
        <span className="rt-label">Work</span>
      </button>
      {!!view.series?.length && <OverTime winId={winId} series={view.series} />}
      {canDraw(view) && (
        <button
          type="button"
          className={`btn btn-quiet btn-sm ${graphs.open ? 'is-on' : ''}`}
          onClick={(e) => graphs.ask(e.currentTarget, (g) => graphIt(winId, g))}
          aria-haspopup="menu"
          aria-expanded={graphs.open}
          title="Graph it"
          aria-label="Graph it"
        >
          <LineChart size={14} />
          <span className="rt-label">Graph</span>
        </button>
      )}
      <UseIn winId={winId} type={type} note={`${view.label}\n${view.answerPlain}`} />
      {graphs.node}
    </div>
  );
}

/** Shown instead of a solver while a Challenge set is running, so practice stays honest. */
function PracticePause() {
  const windows = useWorkspace((s) => s.windows);
  const restore = useWorkspace((s) => s.restore);
  const practice = Object.values(windows).find((w) => w.type === 'challenge' && w.data.phase === 'playing');
  return (
    <div className="practice-pause">
      <PixelIcon name="challenge" size={48} />
      <p className="practice-pause-title">Paused for practice</p>
      <p className="muted small">
        Solvers take a break while a Challenge set is going. The calculator, graph paper, scratch paper and formulas still work.
      </p>
      {practice && (
        <button type="button" className="btn btn-primary btn-sm" onClick={() => restore(practice.id)}>
          Back to practice
        </button>
      )}
      <p className="hand practice-pause-note">it'll be right here when you're done.</p>
    </div>
  );
}
