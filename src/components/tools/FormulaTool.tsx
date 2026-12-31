import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ClipboardList, Copy, CornerDownLeft, FlaskConical, Link2, Save, Trash2, X } from 'lucide-react';
import { useWindowData } from '../../state/store';
import { useUI } from '../../state/ui';
import { useAccount } from '../../state/account';
import { deleteFormula, saveFormula, useFormulas } from '../../state/formulas';
import { EMPTY_SHEET, equationMarkup, readSheet, runSheet, sheetKey, type FormulaSheet, type PinnedProblem } from '../../math/formula/sheet';
import { LIBRARY, sheetFromDef, type FormulaDef } from '../../math/formula/library';
import { SCOPE_NOTE, type Answer } from '../../math/formula/procedure';
import { nameMarkup, namePlain } from '../../math/formula/format';
import { stepsToPlain } from '../../math/steps';
import { MathView } from '../ui/MathView';
import { StepsList } from './problem/StepsList';
import { Seg } from './problem/fields';
import { Select } from '../ui/controls/Select';
import { copyText } from './bridge';
import { GlowCard, ResultMark, RollingValue, SmoothCheck } from '../ui/Smooth';
import { FormulaLines } from './formula/FormulaLines';
import { useFeed } from '../../links/feed';
import { linesOf } from '../../links/equations';
import { engineUnit } from '../../links/units';
import { BoxPort } from '../../links/BoxLinks';
import { Grab } from '../../links/Grab';
import { LinkOffers, OfferChips, fieldNumber, useLinkOffers, useOffers } from '../../links/offers';
import { canBeTiny } from '../../links/shown';
import { ansText, isOnce, linkedNames } from '../../links/linkedNames';
import { useNameSuggest } from '../../links/NameSuggest';
import { canonicalName } from '../../math/formula/parse';
import { useFollowSheet, type Follow } from '../../links/follow';
import { SandboxLaws, useLinkedSandbox } from './formula/SandboxLaws';
import type { FeedSheet } from '../../links/types';

/**
 * The Formula window: type formulas, give the letters values with units, and
 * UJI works them out with every step (math/formula). Nothing typed here runs as
 * code: the lines are read with a fixed grammar.
 */
export interface FormulaData extends FormulaSheet, Record<string, unknown> {
  /** The sheet as it was last run, so results stay put while the student edits. */
  ran: FormulaSheet | null;
  showWork: boolean;
  /** The saved formula this window came from or was saved to. */
  formulaId: string | null;
  /** Assumptions of the built-in formula it was opened from. */
  assumptions?: string[];
  /** Run as soon as it opens (from the Terminal's `ai`, or the formula sheet's Use it). */
  runOnOpen?: boolean;
  /** Linked to a solver: the sheet it loaded from it (links/follow.ts). */
  follow?: Follow | null;
}

const sheetOf = (d: FormulaData): FormulaSheet => ({
  lines: d.lines ?? '',
  values: d.values ?? {},
  find: d.find ?? [],
  sigFigs: d.sigFigs ?? 3,
  angle: d.angle ?? 'deg',
  ...(d.meanings ? { meanings: d.meanings } : {}),
});

const SIG_OPTIONS = [
  { id: 'auto', label: 'Match the givens', text: 'Match the givens' },
  ...[2, 3, 4, 5, 6].map((n) => ({ id: String(n), label: `${n} sig figs`, text: `${n} significant figures` })),
] as const;

const METHOD: Record<Answer['method'], string | null> = {
  given: null,
  evaluated: null,
  rearranged: 'rearranged',
  numerical: 'found numerically',
};

export function FormulaTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<FormulaData>(winId);
  const [library, setLibrary] = useState(false);
  // Linked to a Physics Sandbox: its formulas, to pick from and rewrite (open until closed).
  const sandbox = useLinkedSandbox(winId);
  const [lawsShut, setLawsShut] = useState(false);
  const lawsOpen = !!sandbox && !lawsShut && !library;
  const linesId = useId();
  const sheet = sheetOf(data);
  const read = useMemo(() => readSheet(sheet), [sheetKey(sheet)]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = useMemo(() => (data.ran ? runSheet(data.ran) : null), [data.ran ? sheetKey(data.ran) : '']); // eslint-disable-line react-hooks/exhaustive-deps
  const edited = !!data.ran && sheetKey(data.ran) !== sheetKey(sheet);
  // Each formula drawn as math, the way UJI reads it (2ad as 2·a·d), once every line reads.
  const preview = useMemo(() => {
    const eqs = read.procedure?.equations ?? [];
    const names = [...read.variables, ...read.givenInLines];
    const drawn = eqs.map((e) => equationMarkup(e, names));
    return drawn.every((d): d is string => d !== null) ? drawn : [];
  }, [read]);
  const pinned = (run && !edited ? run.problems : []) as PinnedProblem[];
  const lineProblems = pinned.filter((p) => p.line !== undefined);
  const rowProblem = (name: string) => pinned.find((p) => p.variable === name);
  const looseProblems = pinned.filter((p) => p.line === undefined && p.variable === undefined);

  // Typing a name a linked window shares suggests it; picking one fills in its value too (unless it has one).
  const linesRef = useRef<HTMLTextAreaElement>(null);
  const offers = useLinkOffers(winId);
  const names = useMemo(() => linkedNames(offers), [offers]);
  const suggested = useMemo(() => linkedNames(offers, true), [offers]);
  const linkedLetters = useMemo(() => new Set([...names.keys()].map((n) => canonicalName(n)).filter(Boolean) as string[]), [names]);
  const suggest = useNameSuggest({
    value: sheet.lines,
    names: suggested,
    field: linesRef,
    enterPicks: false,
    onChange: (next) => update({ lines: next }),
    onPick: (next, s) => {
      const name = canonicalName(s.name);
      const have = name ? sheet.values[name] : undefined;
      const fill = name && !have?.value.trim() ? { values: { ...sheet.values, [name]: { value: fieldNumber(s.offer.value, canBeTiny(s.offer.unit)), unit: engineUnit(s.offer.unit ?? '') } } } : {};
      update({ lines: next, ...fill }, { merge: false });
    },
  });

  // Linked to a solver: show the formulas it used, worked through here too.
  const { state: following, followAgain } = useFollowSheet(winId, sheet, data.follow, update as Parameters<typeof useFollowSheet>[3]);

  useEffect(() => {
    if (data.runOnOpen) update({ runOnOpen: false, ran: sheetOf(data) }, { record: false });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = () => update({ ran: sheet }, { merge: false });
  const setRow = (name: string, patch: Partial<{ value: string; unit: string }>) => {
    const row = sheet.values[name] ?? { value: '', unit: '' };
    update({ values: { ...sheet.values, [name]: { ...row, ...patch } } });
  };
  const toggleFind = (name: string) => update({ find: sheet.find.includes(name) ? sheet.find.filter((f) => f !== name) : [...sheet.find, name] }, { merge: false });
  const load = (next: FormulaSheet, extra: Partial<FormulaData>) => {
    update({ ...EMPTY_SHEET, meanings: undefined, assumptions: undefined, ...next, ran: null, formulaId: null, ...extra }, { merge: false });
    setLibrary(false);
  };
  /** A formula from the sandbox: loaded as the sheet, and worked out straight away when every given has a number. */
  const loadLaw = (s: FeedSheet) => {
    // The sandbox reads plain numbers in sin and cos as radians (t is in seconds).
    const trig = /\b(sin|cos|tan)\s*\(/.test(s.lines) && !Object.values(s.values).some((v) => v.unit === '°');
    const next: FormulaSheet = { lines: s.lines, values: s.values, find: s.find, sigFigs: sheet.sigFigs, angle: trig ? 'rad' : sheet.angle, ...(s.meanings ? { meanings: s.meanings } : {}) };
    const ready = Object.entries(s.values).every(([k, v]) => s.find.includes(k) || v.value.trim());
    update({ ...next, meanings: s.meanings, ran: ready ? next : null, formulaId: null, assumptions: undefined }, { merge: false });
  };
  const save = () => {
    const saved = saveFormula(sheet, data.formulaId ?? undefined);
    update({ formulaId: saved.id }, { record: false });
    const acct = useAccount.getState();
    useUI.getState().toast(acct.status === 'signedIn' && !acct.formulasBackedUp ? `Saved ${saved.name} on this device. Saved formulas can’t go to accounts yet.` : `Saved ${saved.name} to your formulas.`, undefined, 'formula-save');
  };

  const answers = run?.result?.answers ?? [];
  // The scope note gets its own line below, so it isn't listed twice.
  const checks = (run?.result?.checks ?? []).filter((c) => c !== SCOPE_NOTE);
  const answerPlain = answers.map((a) => `${namePlain(a.name)} = ${a.text}`).join(', ');

  // Linked windows can use the answers (src/links), and offer values for the letters.
  const [focusRow, setFocusRow] = useState<string | null>(null);
  useEffect(() => {
    const quantities = edited ? [] : (run?.result?.answers ?? []).flatMap((a) => {
      const m = /^(\S+)(?:\s+(.+))?$/.exec(a.full.trim());
      const value = m ? Number(m[1].replace('−', '-')) : NaN;
      if (!Number.isFinite(value)) return [];
      return [{ key: a.name, label: sheet.meanings?.[a.name] ?? namePlain(a.name), symbol: namePlain(a.name), value, unit: m![2] || undefined }];
    });
    useFeed.getState().publish(winId, { title: 'Formula', quantities, things: linesOf(following ? [] : sheet.lines.split('\n').map((text, i) => ({ id: String(i), text })), 'In the Formula window'), series: [] });
  }, [run, edited, sheet.lines, !following, winId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);

  return (
    <div className="problem formula">
      <div className="problem-top formula-top">
        <button type="button" className={`btn btn-quiet btn-sm ${library ? 'is-on' : ''}`} onClick={() => setLibrary(!library)} aria-expanded={library}>
          <BookOpen size={13} /> Library
        </button>
        {sandbox && (
          <button
            type="button"
            className={`btn btn-quiet btn-sm ${lawsOpen ? 'is-on' : ''}`}
            onClick={() => {
              setLibrary(false);
              setLawsShut(lawsOpen);
            }}
            aria-expanded={lawsOpen}
            title="The formulas the linked Physics Sandbox runs on"
          >
            <FlaskConical size={13} /> Sandbox
          </button>
        )}
        <button type="button" className="btn btn-quiet btn-sm" onClick={save} disabled={!sheet.lines.trim()} title="Keep these formulas and values to use again">
          <Save size={13} /> {data.formulaId ? 'Save' : 'Save as new'}
        </button>
        <span className="formula-top-gap" />
        <Select
          label="Rounding"
          value={String(sheet.sigFigs) as (typeof SIG_OPTIONS)[number]['id']}
          options={SIG_OPTIONS.map((o) => ({ ...o }))}
          onChange={(v) => update({ sigFigs: v === 'auto' ? 'auto' : Number(v) }, { merge: false })}
        />
        <Seg
          label="Angles"
          value={sheet.angle}
          onChange={(v) => update({ angle: v }, { merge: false })}
          options={[
            { id: 'deg', label: 'deg', title: 'Plain numbers in sin, cos and tan are degrees' },
            { id: 'rad', label: 'rad', title: 'Plain numbers in sin, cos and tan are radians' },
          ]}
        />
      </div>

      {library && <LibraryPanel onPick={load} onClose={() => setLibrary(false)} current={data.formulaId} />}
      {lawsOpen && sandbox && <SandboxLaws winId={winId} sandbox={sandbox} onLoad={loadLaw} onClose={() => setLawsShut(true)} current={sheet.lines.trim()} />}

      <form
        className="problem-form"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        {following && (
          <div className={`formula-follow is-${following.status}`} role="status">
            <Link2 size={13} aria-hidden />
            {following.status === 'following' && (
              <span>
                Linked to <b>{following.title}</b>: {following.both ? 'its formulas show here, and a value you change here changes there too.' : 'its formula shows here. Put in your numbers and work it out.'}
              </span>
            )}
            {following.status === 'none' && (
              <span>
                Linked to <b>{following.title}</b>. This problem has no formulas to show here yet: it’s worked out another way.
              </span>
            )}
            {following.status === 'waiting' && (
              <span>
                Linked to <b>{following.title}</b>: its formulas show here when it solves.
              </span>
            )}
            {following.status === 'changed' && (
              <>
                <span>You changed these, so they stay put.</span>
                <button type="button" className="btn btn-quiet btn-sm" onClick={followAgain}>
                  Use {following.title}’s again
                </button>
              </>
            )}
          </div>
        )}
        <div className="eq-field">
          <label className="field-label" htmlFor={linesId}>
            Formulas
          </label>
          <FormulaLines
            {...suggest.bind}
            fieldRef={linesRef}
            below={suggest.list && <div className="formula-suggest">{suggest.list}</div>}
            id={linesId}
            className={`field field-math formula-lines ${lineProblems.length ? 'is-invalid' : ''}`}
            value={sheet.lines}
            rows={Math.min(8, Math.max(2, sheet.lines.split('\n').length + 1))}
            onChange={(e) => update({ lines: e.target.value })}
            onKeyDown={(e) => {
              if (suggest.keyDown(e)) return;
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                go();
              }
            }}
            placeholder={'v = sqrt(v_0^2 + 2ad)'}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {lineProblems.length > 0 ? (
            <ul className="formula-line-problems" role="alert">
              {lineProblems.map((p, i) => (
                <li key={i}>
                  <span className="formula-line-n">Line {p.line! + 1}</span> {p.message}
                </li>
              ))}
            </ul>
          ) : preview.length > 0 ? (
            <div className="eq-preview formula-preview" aria-live="polite">
              <span className="muted small">Reads as</span>
              <span className="formula-preview-lines">
                {preview.map((m, i) => (
                  <MathView key={i} m={m} />
                ))}
              </span>
            </div>
          ) : (
            <p className="muted small formula-hint">
              One per line. Write v_0 for v₀, ^ for powers, sqrt() for roots, theta or θ. Lines like <code>t &gt;= 0</code> pick between two answers.
            </p>
          )}
        </div>

        {focusRow && (
          <LinkOffers winId={winId}>
            <FormulaOffers
              name={focusRow}
              onPick={(value, unit) => setRow(focusRow, { value, ...(unit ? { unit } : {}) })}
            />
          </LinkOffers>
        )}
        {read.variables.length > 0 && (
          <div className="formula-vars" role="table" aria-label="Letters in the formulas">
            <div className="formula-var formula-var-head" role="row">
              <span role="columnheader">Letter</span>
              <span role="columnheader">Value</span>
              <span role="columnheader">Unit</span>
              <span role="columnheader">Find</span>
            </div>
            {read.variables.map((name) => {
              const inLines = read.givenInLines.includes(name);
              const finding = sheet.find.includes(name) || read.findInLines.includes(name);
              const row = sheet.values[name] ?? { value: '', unit: '' };
              const problem = rowProblem(name);
              const meaning = sheet.meanings?.[name];
              return (
                <div key={name} className={`formula-var ${finding ? 'is-find' : ''}`} role="row">
                  <span className={`formula-var-name ${linkedLetters.has(name) ? 'is-linked' : ''}`} role="cell" title={linkedLetters.has(name) ? `${meaning ? `${meaning}. ` : ''}A linked window shares this letter.` : meaning}>
                    <MathView m={nameMarkup(name)} />
                    {meaning && <span className="formula-var-meaning">{meaning}</span>}
                  </span>
                  {inLines ? (
                    <span className="muted small formula-var-locked" role="cell">
                      given in the formulas
                    </span>
                  ) : (
                    <>
                      <span role="cell">
                        <input
                          className={`field field-math formula-var-value ${problem && problem.kind !== 'units' ? 'is-invalid' : ''}`}
                          value={finding ? '' : row.value}
                          disabled={finding}
                          placeholder={finding ? 'to find' : ''}
                          onChange={(e) => setRow(name, { value: e.target.value })}
                          onFocus={() => setFocusRow(name)}
                          onBlur={() => setFocusRow((f) => (f === name ? null : f))}
                          aria-label={`${namePlain(name)} value`}
                          aria-invalid={!!problem && problem.kind !== 'units'}
                          autoComplete="off"
                          spellCheck={false}
                        />
                        {!finding && <BoxPort any label={meaning ?? namePlain(name)} unit={null} put={(f) => setRow(name, { value: f.text, unit: f.unit ? engineUnit(f.unit) : '' })} />}
                      </span>
                      <span role="cell">
                        <input
                          className={`field field-math formula-var-unit ${problem?.kind === 'units' ? 'is-invalid' : ''}`}
                          value={row.unit}
                          placeholder={finding ? 'SI' : 'none'}
                          onChange={(e) => setRow(name, { unit: e.target.value })}
                          aria-label={finding ? `Unit to give ${namePlain(name)} in` : `${namePlain(name)} unit`}
                          title={finding ? 'The unit to give the answer in' : undefined}
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </span>
                    </>
                  )}
                  <span role="cell" className="formula-var-find">
                    {!inLines && <SmoothCheck checked={finding} disabled={read.findInLines.includes(name)} onChange={() => toggleFind(name)} label={`Find ${namePlain(name)}`} />}
                  </span>
                  {problem && (
                    <span className="formula-var-problem" role="alert">
                      {problem.message}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="problem-actions">
          <button type="submit" className="btn btn-primary" disabled={!sheet.lines.trim()}>
            Work it out <CornerDownLeft size={13} aria-hidden="true" style={{ opacity: 0.7 }} />
          </button>
          {data.assumptions && data.assumptions.length > 0 && <span className="muted small formula-assume">Assumes: {data.assumptions.join(' ')}</span>}
        </div>
      </form>

      {!run && (
        <div className="landing-pad" aria-hidden="true">
          <span className="landing-pad-dots">
            <i />
            <i />
            <i />
          </span>
          <span className="hand">UJI works it out here, with every step</span>
        </div>
      )}

      {run && (
        <div className="result-area">
          {edited && (
            <p className="edited-note">
              Showing the last run. Press <b>Work it out</b> to use your changes.
            </p>
          )}
          {!edited && looseProblems.length > 0 && (
            <div className="problem-error" role="alert">
              <ResultMark ok={false} label="UJI couldn’t work it out" />
              {looseProblems.map((p, i) => (
                <p key={i} className="hand">
                  {p.message}
                </p>
              ))}
            </div>
          )}
          {answers.length > 0 && (
            <GlowCard className="result-card">
              <ResultMark ok label="Worked out by UJI" />
              <dl className="formula-answers">
                {answers.map((a) => (
                  <div key={a.name} className="formula-answer">
                    <dt>
                      <MathView m={nameMarkup(a.name)} size="lg" />
                    </dt>
                    <dd>
                      <Grab text={a.text} name={namePlain(a.name)}>
                        <RollingValue text={a.text} markup={a.markup} />
                      </Grab>
                      {METHOD[a.method] && <span className="formula-method">{METHOD[a.method]}</span>}
                      {a.others && a.others.length > 0 && <span className="muted small formula-others">Another answer: {a.others.join(', ')}</span>}
                      {a.full !== a.text && (
                        <span className="muted small formula-full" title="Every digit, before rounding">
                          {a.full}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              {run.result && [...checks, ...run.result.warnings].length > 0 && (
                <ul className="formula-notes">
                  {checks.map((c) => (
                    <li key={c} className="is-check">
                      {c}
                    </li>
                  ))}
                  {run.result.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              <p className="muted small formula-scope">{SCOPE_NOTE}</p>
              <div className="result-actions">
                <button type="button" className="btn btn-sm" onClick={() => copyText(answerPlain, 'Answer copied')}>
                  <Copy size={13} /> Copy answer
                </button>
                <button type="button" className="btn btn-sm" onClick={() => copyText(stepsToPlain('Worked out by UJI', run.result?.steps ?? [], answerPlain), 'Work copied')}>
                  <ClipboardList size={13} /> Copy work
                </button>
              </div>
            </GlowCard>
          )}
          {run.result && run.result.steps.length > 0 && (
            <>
              <button type="button" className="work-toggle" onClick={() => update({ showWork: !data.showWork }, { record: false })} aria-expanded={data.showWork}>
                <ChevronDown size={14} style={{ transform: data.showWork ? 'none' : 'rotate(-90deg)' }} /> Show the work
              </button>
              {data.showWork && <StepsList steps={run.result.steps} />}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Saved formulas, then the built-in ones by topic. Picking one replaces what's in the window (Ctrl+Z brings it back). */
function LibraryPanel({ onPick, onClose, current }: { onPick: (s: FormulaSheet, extra: Partial<FormulaData>) => void; onClose: () => void; current: string | null }) {
  const saved = useFormulas((s) => s.formulas);
  const topics = [...new Set(LIBRARY.map((d) => d.topic))];
  const pickDef = (d: FormulaDef) => onPick(sheetFromDef(d), { assumptions: d.assumptions });
  return (
    <div className="formula-library" role="dialog" aria-label="Formula library">
      <div className="formula-library-head">
        <span className="field-label">Library</span>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={onClose} aria-label="Close the library">
          <X size={13} />
        </button>
      </div>
      <div className="formula-library-group">
        <span className="muted small">Your formulas</span>
        {saved.length === 0 ? (
          <p className="muted small">Nothing saved yet. Press Save to keep formulas here.</p>
        ) : (
          <ul>
            {saved.map((f) => (
              <li key={f.id} className={f.id === current ? 'is-current' : ''}>
                <button type="button" className="formula-library-item" onClick={() => onPick(f, { formulaId: f.id })}>
                  {f.name}
                </button>
                <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => deleteFormula(f.id)} aria-label={`Delete ${f.name}`}>
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {topics.map((t) => (
        <div key={t} className="formula-library-group">
          <span className="muted small">{t}</span>
          <ul>
            {LIBRARY.filter((d) => d.topic === t).map((d) => (
              <li key={d.id}>
                <button type="button" className="formula-library-item" onClick={() => pickDef(d)} title={d.equations.join('\n')}>
                  {d.name}
                  <span className="formula-library-eq">
                    <MathView m={equationMarkup(d.equations[0], Object.keys(d.vars)) ?? ''} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Values from linked windows for the letter being filled in: the same letter first. */
function FormulaOffers({ name, onPick }: { name: string; onPick: (value: string, unit?: string) => void }) {
  const offers = useOffers();
  const sym = namePlain(name);
  const items = [...offers]
    .sort((a, b) => Number(b.key === name || b.symbol === sym) - Number(a.key === name || a.symbol === sym))
    .slice(0, 6)
    .map((o) => ({ offer: o, text: isOnce(o) ? ansText(o.value) : fieldNumber(o.value, canBeTiny(o.unit)), unit: o.unit }));
  if (!items.length) return null;
  return (
    <OfferChips items={items} onPick={(t, it) => onPick(t, it.unit)} />
  );
}
