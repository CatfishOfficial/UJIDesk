import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CornerDownLeft, LayoutGrid } from 'lucide-react';
import { launchProblem } from '../../state/problems';
import { loadReader, useQuickReader } from '../../state/quickReader';
import { imageIn, oneLine } from '../../state/deskKeys';
import { peekAnswer } from '../../state/peek';
import { SOLVER_TYPES, useWorkspace } from '../../state/store';
import { useUI } from '../../state/ui';
import type { DetectedProblem } from '../../math/detect';
import { PixelIcon } from '../ui/pixel-icons/PixelIcon';
import { PixelFire } from '../ui/PixelFire';
import { TOOL_ICONS } from '../ui/icons';
import { searchItems } from '../ui/InventoryGrid';
import { MATH_CATALOG } from '../../data/catalog';
import { TOOLS } from '../../data/tools';
import { UI_EXAMPLES } from '../../data/reader/tools';
import type { WindowType } from '../../state/types';
import { toPlain } from '../../math/markup';

/** What the row offers someone who hasn't solved anything yet. */
const CLASSICS: WindowType[] = ['standardToSlope', 'slopeFromPoints'];
/** The examples in UI_EXAMPLES.bag, each its own button. (They stay one line there: the photo reader ignores that line in a screenshot of UJI.) */
const EXAMPLES = UI_EXAMPLES.bag.split(/, (?:or )?(?=[a-z])/i);

const SHORT: Record<string, string> = {
  standardToSlope: 'Standard → y\u00A0=\u00A0mx\u00A0+\u00A0b',
  slopeFromPoints: 'Slope from two points',
  nuclearDecay: 'Nuclear decay',
  electronConfig: 'Electron configuration',
  pointSlope: 'Point-slope form',
  systems: 'Systems of equations',
  quadratic: 'Quadratic formula',
  factoring: 'Factoring',
  pythag: 'Pythagorean theorem',
  area: 'Area & perimeter',
  trig: 'Right-triangle trig',
  midsegment: 'Triangle midsegments',
  isosceles: 'Isosceles triangles',
  linearEq: 'Solve for x',
  triangleAngles: 'Triangle angles',
  centroid: 'Centroids',
  stats: 'Mean, median, mode',
  sequences: 'Sequences & series',
};
export const shortName = (t: DetectedProblem['type'] | WindowType) => SHORT[t] ?? TOOLS[t].title;

const Icon = ({ type, size }: { type: WindowType; size: number }) => {
  const I = TOOL_ICONS[type];
  return <I size={size} />;
};

/** What was typed and not used yet: closing the bag to look at something doesn't lose it. */
let draft = '';

/**
 * "Just type it": always at the top of the backpack. The problem type is
 * detected from what's typed, and in Cheat mode the answer shows right away; a
 * tool's name finds the tool. Students can also pick one. If that tool is
 * already open, the problem loads into it instead of opening another window.
 * A line with nothing left to solve (y = 3x + 9, y = sin(x)) goes on a graph.
 * When no tool fits, formulas UJI can work out open in the Formula window, and
 * word problems go to the AI in the Terminal (state/quickAnswer.ts).
 */
export function QuickProblem({ onImport, paused }: { onImport: () => void; paused?: boolean }) {
  const setBackpack = useUI((s) => s.setBackpack);
  const typed = useUI((s) => s.typed);
  const cheat = useWorkspace((s) => s.mode === 'cheat');
  const recent = useWorkspace((s) => s.recent);
  const [text, setText] = useState(() => useUI.getState().typed ?? draft);
  const [unsure, setUnsure] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reader = useQuickReader();
  const route = useMemo(() => reader?.quickRoute(text) ?? null, [reader, text]);
  const detected = route?.kind === 'tool' ? route.detected : null;
  /** Tools the words are the name of, when they aren't a problem. */
  const found = useMemo(() => (route || !/[a-z]{3}/i.test(text) || /=/.test(text) ? [] : searchItems(MATH_CATALOG, text).filter((c) => c.opens).slice(0, 3)), [route, text]);
  useEffect(() => void (draft = text), [text]);

  // One line for an equation. A whole word problem gets the room to be read.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const fit = () => {
      el.style.height = '';
      const lines = el.scrollHeight > el.clientHeight + 4;
      el.classList.toggle('is-long', lines);
      if (lines) el.style.height = `${Math.min(el.scrollHeight + 2, 148)}px`;
    };
    fit();
    const watch = new ResizeObserver(([e]) => {
      if (Math.abs(e.contentRect.width - width) < 1) return;
      width = e.contentRect.width;
      fit();
    });
    let width = el.clientWidth - 20;
    watch.observe(el);
    return () => watch.disconnect();
  }, [text]);

  // What was typed or pasted on the desk lands here, with the caret after it. An old draft is selected instead, so typing replaces it.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (typed === null) {
      if (draft && document.activeElement === el) el?.select();
      return;
    }
    setText(typed);
    setUnsure(false);
    useUI.getState().takeTyped();
    el?.focus();
    requestAnimationFrame(() => el?.setSelectionRange(el.value.length, el.value.length));
  }, [typed]);

  // The answer, as soon as there is one. Lesson mode is for working it out, so it doesn't tell.
  const [peek, setPeek] = useState<{ of: DetectedProblem; answer: string | null } | null>(null);
  useEffect(() => {
    if (!detected || !cheat || paused) return;
    let live = true;
    const t = window.setTimeout(() => void peekAnswer(detected.type, detected.inputs, text).then((answer) => live && setPeek({ of: detected, answer })), 90);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [detected, cheat, paused, text]);
  const answer = cheat && detected && peek?.of === detected ? peek.answer : null;

  const leave = () => {
    draft = '';
    setText('');
    setBackpack(false);
  };
  const launch = (type: WindowType, inputs?: Record<string, string>) => {
    launchProblem(type, inputs);
    leave();
  };
  const go = () => {
    if (!route) return;
    reader?.runQuick(route);
    leave();
  };
  const openFound = (c: (typeof found)[number]) => {
    const ui = useUI.getState();
    useWorkspace.getState().openWindow(c.opens!, { near: ui.focusedId ?? undefined, data: c.data });
    leave();
  };

  const pick = (type: WindowType) => {
    const t = text.trim();
    if (!t) return launch(type);
    if (detected?.type === type) return launch(type, detected.inputs);
    // Hand over what was typed even if it doesn't parse yet; the tool explains what's wrong.
    if (type === 'standardToSlope') return launch(type, { eq: t });
    if (type === 'slopeFromPoints') return launch(type, reader?.extractPoints(t) ?? undefined);
    return launch(type);
  };

  /** Where the typed line leads, first in the row. */
  const match: { type: WindowType; label: string; title: string } | null = !route
    ? null
    : route.kind === 'tool'
      ? { type: route.detected.type, label: shortName(route.detected.type), title: TOOLS[route.detected.type].description }
      : route.kind === 'graph'
        ? { type: 'graph', label: 'Graph it', title: 'Draw it on graph paper' }
        : route.kind === 'calc'
          ? { type: 'calculator', label: 'Calculator', title: TOOLS.calculator.description }
          : route.kind === 'formula'
            ? { type: 'formula', label: 'Formulas', title: TOOLS.formula.description }
            : { type: 'terminal', label: 'Ask the AI', title: 'The AI reads the problem; UJI’s formula engine and tools do the math' };
  // The last two solvers used are the likeliest next ones; the classics fill in until there are two.
  const usual = useMemo(() => {
    const used = recent.map((r) => r.type).filter((t) => (SOLVER_TYPES as string[]).includes(t));
    return [...new Set([...used, ...CLASSICS])].slice(0, 2);
  }, [recent]);
  const rest = usual.filter((t) => t !== match?.type);

  let hint: ReactNode;
  if (paused) hint = <span className="muted">Solvers are taking a break until your practice set is done.</span>;
  else if (route?.kind === 'graph')
    hint = (
      <span>
        Enter <strong>graphs {route.eq.includes('\n') ? 'them' : 'it'}</strong>
      </span>
    );
  else if (route?.kind === 'tool')
    hint = answer ? (
      <span>
        <strong className="quick-calc">{answer}</strong> · Enter shows how, in {shortName(route.detected.type)}
      </span>
    ) : (
      <span>
        Enter opens <strong>{shortName(route.detected.type)}</strong>
      </span>
    );
  else if (route?.kind === 'calc')
    hint = (
      <span>
        <strong className="quick-calc">
          {route.calc.expr} = {route.calc.value}
          {route.calc.exact && ` (exactly ${toPlain(route.calc.exact)})`}
        </strong>{' '}
        · Enter puts it on the calculator
      </span>
    );
  else if (route?.kind === 'formula')
    hint = route.formula.solved ? (
      <span>
        Enter works it out in <strong>Formulas</strong>: {route.formula.answer}
      </span>
    ) : (
      <span>
        Enter opens it in <strong>Formulas</strong>, to fill in the letters
      </span>
    );
  else if (route?.kind === 'ask')
    hint = (
      <span>
        Word problem: Enter asks the <strong>AI</strong>, and UJI does the math
      </span>
    );
  else if (found.length)
    hint = (
      <span>
        Enter opens <strong>{found[0].name}</strong>
      </span>
    );
  else if (unsure) hint = (
      <span className="hand quick-unsure">
        Not sure which tool that is. Pick one, or{' '}
        <button
          type="button"
          className="quick-example"
          onClick={() => {
            reader?.runQuick({ kind: 'ask', question: text.trim().replace(/\s+/g, ' ') });
            leave();
          }}
        >
          ask the AI
        </button>
        :
      </span>
    );
  else
    hint = (
      <span className="muted">
        Like{' '}
        {EXAMPLES.map((e, i) => (
          <span key={e}>
            {i > 0 && (i === EXAMPLES.length - 1 ? ', or ' : ', ')}
            <button
              type="button"
              className="quick-example"
              title="Try this one"
              onClick={() => {
                setText(e);
                inputRef.current?.focus();
              }}
            >
              {e}
            </button>
          </span>
        ))}
        . Or pick a tool:
      </span>
    );
  const hintIcon = paused ? null : (match?.type ?? found[0]?.opens ?? null);

  return (
    <section className={`quick ${paused ? 'is-paused' : ''}`} aria-label="Start a problem">
      <form
        className="quick-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (route) go();
          // Enter pressed before the reader got here: it goes as soon as it does.
          else if (!reader && text.trim())
            void loadReader().then(
              (m) => {
                const r = m.quickRoute(text);
                if (r) m.runQuick(r);
                if (r) leave();
              },
              () => setUnsure(true),
            );
          else if (found.length) openFound(found[0]);
          else if (text.trim()) setUnsure(true);
          else inputRef.current?.focus();
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          className="field field-math quick-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value.replace(/\s*\n\s*/g, ' '));
            setUnsure(false);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
          onPaste={(e) => {
            const image = imageIn(e.clipboardData.files);
            if (image) {
              e.preventDefault();
              useUI.getState().importImage(URL.createObjectURL(image));
              return;
            }
            // Two equations on two lines stay two equations.
            const t = e.clipboardData.getData('text/plain');
            if (!/\n/.test(t.trim())) return;
            e.preventDefault();
            document.execCommand('insertText', false, oneLine(t));
          }}
          enterKeyHint="go"
          placeholder={paused ? 'Paused while you practice' : 'Type a problem…'}
          disabled={paused}
          aria-label="Type a problem, like 3x + 4y = 12, x² − 5x + 6 = 0, or (2, 3) and (4, 7), or the name of a tool"
          autoComplete="off"
          spellCheck={false}
          autoFocus={!paused}
        />
        <button type="button" className="quick-import glisten" disabled={paused} onClick={onImport} title="Photo, upload, or paste a screenshot" aria-label="Import a problem from a photo or screenshot">
          <PixelIcon name="camera" size={24} />
        </button>
        <button type="submit" className="btn btn-primary quick-go" disabled={paused || !text.trim()} aria-label="Solve">
          <CornerDownLeft size={15} />
        </button>
      </form>

      <p className="quick-hint" aria-live="polite">
        {hintIcon && <Icon type={hintIcon} size={16} />}
        {hint}
      </p>

      <div className="quick-tools">
        {match && (
          <button type="button" className="quick-tool is-match" disabled={paused} onClick={go} title={match.title}>
            <Icon type={match.type} size={26} />
            <span>{match.label}</span>
          </button>
        )}
        {found.length > 0
          ? found.map((c, i) => (
              <button key={c.id} type="button" className={`quick-tool ${i ? '' : 'is-match'}`} disabled={paused} onClick={() => openFound(c)} title={c.description}>
                <Icon type={c.opens!} size={26} />
                <span>{c.name}</span>
              </button>
            ))
          : rest.map((t) => (
              <button key={t} type="button" className="quick-tool" disabled={paused} onClick={() => pick(t)} title={TOOLS[t].description}>
                <Icon type={t} size={26} />
                <span>{shortName(t)}</span>
              </button>
            ))}
        {found.length < 3 && (
          <button type="button" className="quick-tool has-fire" onClick={() => launch('challenge')} title={TOOLS.challenge.description}>
            <span className="fire-behind" aria-hidden="true">
              <PixelFire phase={1} />
              <PixelFire />
              <PixelFire phase={2} flip />
            </span>
            <PixelIcon name="challenge" size={26} />
            <span>Practice</span>
          </button>
        )}
        {(found.length > 0 || rest.length + (match ? 1 : 0) < 3) && (
          <button type="button" className="quick-tool is-more" onClick={() => setBackpack(true, 'catalog')} title="Every tool, searchable">
            <LayoutGrid size={20} aria-hidden="true" />
            <span>All tools</span>
          </button>
        )}
      </div>
    </section>
  );
}
