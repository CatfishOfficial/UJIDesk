/**
 * The Formula window's "From the sandbox" panel: every formula a linked
 * Physics Sandbox runs on, grouped by element, with its numbers now.
 *
 * - Click a card to load that formula here and work it through.
 * - Point at a card and its element lights up on the stage.
 * - The forces the sandbox adds itself (weight, air drag, springs, pushes,
 *   gravity) can be rewritten: the new law goes into the sandbox's setup, and
 *   the run starts over with it. The rest (friction, ropes, bumps) are worked
 *   out inside the physics engine, so they're read-only.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlaskConical, Lock, Pencil, RotateCcw, X } from 'lucide-react';
import { useFeed } from '../../../links/feed';
import { useSourcesOf } from '../../../links/links';
import { rewriteLaw, useLawHover } from '../../../links/sandboxLaws';
import { useWorkspace } from '../../../state/store';
import { compileLaw, type Law } from '../../../physics/sandbox/laws';
import type { FeedLaws, FeedSheet } from '../../../links/types';
import { equationMarkup } from '../../../math/formula/sheet';
import { canonicalName, parseExpr, varsOf } from '../../../math/formula/parse';
import { nameMarkup } from '../../../math/formula/format';
import { MathView } from '../../ui/MathView';

/** The linked sandbox sharing its formulas, if any. */
export function useLinkedSandbox(winId: string): { id: string; laws: FeedLaws } | null {
  const partners = useSourcesOf(winId);
  const id = useWorkspace((s) => partners.find((p) => s.windows[p]?.type === 'simulation') ?? null);
  const laws = useFeed((s) => (id ? s.feeds[id]?.laws : undefined));
  return id && laws ? { id, laws } : null;
}

/** Ideas to try, per law: a click puts one in the box. */
const IDEAS: Record<string, string[]> = {
  g: ['9.8 + t', '9.8 (1 + sin(t))', '1.62'],
  W: ['2 m g', 'm g / (1 + y)', '0'],
  drag: ['0.5 v', 'k v^3', '0.2 v^2'],
  springF: ['k (x - L_0)^3', '2 k (x - L_0)', 'k (x - L_0) + 5'],
  pushF: ['20 sin(t)', '5 t', '10 exp(-t)'],
};
const ideaKey = (law: Law) => (law.key === 'world:g' ? 'g' : law.key.endsWith(':W') ? 'W' : law.key.endsWith(':drag') ? 'drag' : law.lhs === 'F' && law.title === 'Push' ? 'pushF' : 'springF');

const tidy = (n: number) => String(+n.toPrecision(4));
/** A unit as the Formula window's unit boxes read it. */
const unitText = (u: string) => u.replace('²', '^2').replace('·', '*');

function lawMarkup(law: Law, rhs = law.rhs): string | null {
  const names = law.letters.map((l) => l.name);
  const m = equationMarkup(`${law.lhs} = ${rhs}`, names);
  return m && law.rel === '≤' ? m.replace(' = ', ' ≤ ') : m;
}

/** A law as a sheet the Formula window loads: the formula, its numbers now, and its left side to find. */
export function lawSheet(law: Law): FeedSheet | null {
  if (law.rel === '≤' || !canonicalName(law.lhs)) return null;
  const values: FeedSheet['values'] = {};
  const meanings: Record<string, string> = {};
  let used: Set<string>;
  try {
    used = varsOf(parseExpr(law.rhs, new Set(law.letters.map((l) => l.name))).node);
  } catch {
    used = new Set(law.letters.map((l) => l.name));
  }
  for (const l of law.letters) {
    if (!used.has(l.name)) continue;
    values[l.name] = { value: l.value === null ? '' : tidy(l.value), unit: unitText(l.unit) };
    meanings[l.name] = l.meaning;
  }
  values[law.lhs] = { value: '', unit: unitText(law.unit) };
  meanings[law.lhs] = law.title;
  return { lines: `${law.lhs} = ${law.rhs}`, values, find: [law.lhs], meanings };
}

interface Props {
  winId: string;
  sandbox: { id: string; laws: FeedLaws };
  /** Loads a sheet into the window (and runs it when every given has a value). */
  onLoad: (sheet: FeedSheet, title: string) => void;
  onClose: () => void;
  /** The formula showing now, so its card is marked. */
  current: string;
}

export function SandboxLaws({ winId, sandbox, onLoad, onClose, current }: Props) {
  const setHover = useLawHover((s) => s.set);
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => () => setHover(null), [setHover]);
  const { groups, starter, running } = sandbox.laws;
  const hover = (el: string | null) => setHover(el && el !== 'world' ? { win: sandbox.id, el } : null);
  const count = groups.reduce((n, g) => n + g.laws.length, 0);

  return (
    <div className="formula-library sbl" role="region" aria-label="Formulas from the Physics Sandbox" onMouseLeave={() => hover(null)}>
      <div className="formula-library-head">
        <span className="field-label">
          <FlaskConical size={13} aria-hidden /> From the Physics Sandbox
        </span>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={onClose} aria-label="Close the sandbox's formulas">
          <X size={13} />
        </button>
      </div>
      <p className="muted small sbl-intro">
        The {count} formulas it runs on. Click one to work it through here.
        {' '}
        <Pencil size={11} aria-hidden /> ones you can rewrite, and the sandbox runs on yours.
      </p>

      {starter && (
        <div className="sbl-group">
          <span className="muted small">{starter.title}: the solver’s formulas</span>
          <button type="button" className={`sbl-card is-solver${current === starter.sheet.lines ? ' is-current' : ''}`} onClick={() => onLoad(starter.sheet, `${starter.solver}’s formulas`)}>
            <span className="sbl-title">{starter.solver}</span>
            <span className="sbl-lines">
              {starter.sheet.lines
                .split('\n')
                .filter((l) => !/[<>]/.test(l))
                .slice(0, 3)
                .map((l, i) => {
                  const m = equationMarkup(l, Object.keys(starter.sheet.values));
                  return m ? <MathView key={i} m={m} /> : null;
                })}
              {starter.sheet.lines.split('\n').filter((l) => !/[<>]/.test(l)).length > 3 && <span className="muted small">and more</span>}
            </span>
          </button>
        </div>
      )}

      {groups.map((g) => (
        <div key={g.id} className="sbl-group" onMouseEnter={() => hover(g.id)}>
          <span className="muted small">{g.label}</span>
          {g.laws.map((law) =>
            editing === law.key ? (
              <LawEditor
                key={law.key}
                law={law}
                running={running}
                onDone={(text) => {
                  setEditing(null);
                  if (text !== undefined) rewriteLaw(winId, sandbox.id, law.key, text === law.base ? null : text);
                }}
              />
            ) : (
              <LawCard key={law.key} law={law} current={current === `${law.lhs} = ${law.rhs}`} onLoad={() => { const s = lawSheet(law); if (s) onLoad(s, law.title); }} onEdit={() => setEditing(law.key)} onPutBack={() => rewriteLaw(winId, sandbox.id, law.key, null)} />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

function LawCard({ law, current, onLoad, onEdit, onPutBack }: { law: Law; current: boolean; onLoad: () => void; onEdit: () => void; onPutBack: () => void }) {
  const m = lawMarkup(law);
  const loadable = !!lawSheet(law);
  const known = law.letters.filter((l) => l.value !== null);
  return (
    <div className={`sbl-card${law.changed ? ' is-changed' : ''}${law.error ? ' is-error' : ''}${current ? ' is-current' : ''}${loadable ? '' : ' is-still'}`}>
      <button type="button" className="sbl-main" onClick={onLoad} disabled={!loadable} title={loadable ? 'Work this formula through here' : undefined}>
        <span className="sbl-title">
          {law.title}
          {law.changed && <span className="sbl-tag">yours</span>}
          {!law.editable && <Lock size={10} aria-label="Can’t be changed" className="sbl-lock" />}
        </span>
        <span className="sbl-eq">{m ? <MathView m={m} /> : <code>{`${law.lhs} = ${law.rhs}`}</code>}</span>
        {law.now !== undefined && (
          <span className="sbl-now">
            <MathView m={`= ${tidy(law.now).replace('-', '−')}${law.unit ? ` "${law.unit}"` : ''}`} />
            <span className="muted small">now</span>
          </span>
        )}
        {known.length > 0 && (
          <span className="sbl-letters">
            {known.map((l) => (
              <span key={l.name} className="sbl-letter" title={l.meaning}>
                <MathView m={`${nameMarkup(l.name)} = ${tidy(l.value!).replace('-', '−')}${l.unit ? ` "${l.unit}"` : ''}`} />
              </span>
            ))}
          </span>
        )}
        {law.error ? <span className="sbl-note is-error">{law.error} The usual law runs until it reads.</span> : law.note && <span className="sbl-note">{law.note}</span>}
      </button>
      {law.editable && (
        <span className="sbl-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={onEdit} title="Write your own law for the sandbox to run on">
            <Pencil size={12} /> Rewrite
          </button>
          {law.changed && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={onPutBack} title={`Back to ${law.lhs} = ${law.base}`}>
              <RotateCcw size={12} /> Put back
            </button>
          )}
        </span>
      )}
    </div>
  );
}

/** Rewriting one law: the left side stays, the right side is the student's, checked as they type. */
function LawEditor({ law, running, onDone }: { law: Law; running: boolean; onDone: (text?: string) => void }) {
  const [text, setText] = useState(law.rhs);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const names = law.letters.map((l) => l.name);
  const check = useMemo(() => compileLaw(text, names), [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = 'fn' in check;
  const m = ok ? lawMarkup(law, text) : null;
  // What it gives right now, with the letters' values now.
  const scope = Object.fromEntries(law.letters.filter((l) => l.value !== null).map((l) => [l.name, l.value!]));
  const now = ok && names.every((n) => n in scope) ? check.fn(scope) : null;
  const ideas = IDEAS[ideaKey(law)] ?? [];
  const id = `sbl-${law.key.replace(':', '-')}`;

  return (
    <form
      className="sbl-card is-editing"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onDone(text.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onDone();
        }
      }}
    >
      <label className="sbl-title" htmlFor={id}>
        Rewrite: {law.title}
      </label>
      <span className="sbl-edit-row">
        <MathView m={`${nameMarkup(law.lhs)} =`} />
        <input
          ref={input}
          id={id}
          className={`field field-math${ok || !text.trim() ? '' : ' is-invalid'}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={!ok}
          aria-describedby={`${id}-help`}
        />
      </span>
      <span id={`${id}-help`} className={`sbl-note${ok ? '' : ' is-error'}`} role={ok ? undefined : 'alert'}>
        {ok ? (
          <>
            {m && <MathView m={m} />}
            {now !== null && (
              <span className="muted small">
                {' '}
                gives {tidy(now).replace('-', '−')} {law.unit} now
              </span>
            )}
          </>
        ) : (
          check.error
        )}
      </span>
      <span className="muted small">
        It can use{' '}
        {law.letters.map((l, i) => (
          <span key={l.name} title={l.meaning}>
            {i > 0 && ', '}
            <MathView m={nameMarkup(l.name)} />
          </span>
        ))}
        , numbers, and sqrt, sin, cos (in radians), exp.
      </span>
      {ideas.length > 0 && (
        <span className="sbl-ideas">
          <span className="muted small">Try</span>
          {ideas.map((t) => (
            <button key={t} type="button" className="chip" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </span>
      )}
      <span className="sbl-actions">
        <button type="submit" className="btn btn-primary btn-sm" disabled={!ok}>
          Run on it
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => onDone()}>
          Cancel
        </button>
        {running && <span className="muted small">The run starts over with it.</span>}
      </span>
    </form>
  );
}
