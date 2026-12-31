import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Delete } from 'lucide-react';
import { useWindowData, useWorkspace, uid } from '../../state/store';
import { useUI } from '../../state/ui';
import { bringOnScreen } from '../../state/placement';
import type { AngleMode } from '../../math/expression';
import { compute } from '../../math/calcCompute';
import { InventoryGrid } from '../ui/InventoryGrid';
import { CALCULATOR_MODELS } from '../../data/catalog';
import { MathView } from '../ui/MathView';
import { useCalcGuide } from './calc/useCalcGuide';
import { calcModelOf, type CalcModel } from './calc/guide';
import { useFeed } from '../../links/feed';
import { useLinkOffers } from '../../links/offers';
import { LinkTray } from '../../links/LinkTray';
import { Grab } from '../../links/Grab';
import { grabbable } from '../../links/grabText';
import { isNameChar, linkedNames, splitLinked, substituteLinked, unknownName, type NamedOffer } from '../../links/linkedNames';
import { LinkedText, useLiveFlow, useNameSuggest } from '../../links/NameSuggest';

interface TapeEntry {
  id: string;
  expr: string;
  result: string;
  /** What was worked out, with linked names swapped for their values then (for the exact form). */
  calc?: string;
}

interface CalcData extends Record<string, unknown> {
  model: string;
  expr: string;
  tape: TapeEntry[];
  fresh?: boolean;
  exact?: boolean;
  /** Scientific model: angles in degrees (default) or radians. */
  angle?: AngleMode;
}

/** Room the tape keeps when a model is chosen: about four lines of history. */
const TAPE_ROOM = 96;

/** Each model needs a different amount of room: every key, plus TAPE_ROOM of tape (matches sizeFor in data/tools.ts). */
const MODEL_SIZE: Record<CalcModel, { w: number; h: number }> = {
  basic: { w: 300, h: 556 },
  scientific: { w: 320, h: 712 },
};

type Key = { id: string; label: string; insert?: string; act?: 'clear' | 'back' | 'eval' | 'neg' | 'exact' | 'angle' | 'ans'; kind?: 'op' | 'fn' | 'eq' | 'num' | 'sci'; aria?: string; /** keeps going from the last answer, like an operator */ postfix?: boolean };

/** Extra rows for the Scientific model. */
const SCI_KEYS: Key[] = [
  { id: 'sin', label: 'sin', insert: 'sin(', kind: 'sci', aria: 'sine' },
  { id: 'cos', label: 'cos', insert: 'cos(', kind: 'sci', aria: 'cosine' },
  { id: 'tan', label: 'tan', insert: 'tan(', kind: 'sci', aria: 'tangent' },
  { id: 'angle', label: 'DEG', act: 'angle', kind: 'sci', aria: 'switch degrees or radians' },
  { id: 'asin', label: 'sin⁻¹', insert: 'asin(', kind: 'sci', aria: 'inverse sine' },
  { id: 'acos', label: 'cos⁻¹', insert: 'acos(', kind: 'sci', aria: 'inverse cosine' },
  { id: 'atan', label: 'tan⁻¹', insert: 'atan(', kind: 'sci', aria: 'inverse tangent' },
  { id: 'pi', label: 'π', insert: 'π', kind: 'sci', aria: 'pi' },
  { id: 'ln', label: 'ln', insert: 'ln(', kind: 'sci', aria: 'natural log' },
  { id: 'log', label: 'log', insert: 'log(', kind: 'sci', aria: 'log base 10' },
  { id: 'pow', label: 'xʸ', insert: '^', kind: 'sci', aria: 'power', postfix: true },
  { id: 'e', label: 'e', insert: 'e', kind: 'sci', aria: "Euler's number" },
  { id: 'fact', label: 'x!', insert: '!', kind: 'sci', aria: 'factorial', postfix: true },
  { id: 'recip', label: '1/x', insert: '^(−1)', kind: 'sci', aria: 'reciprocal', postfix: true },
  { id: 'ee', label: 'EE', insert: '×10^(', kind: 'sci', aria: 'times ten to the', postfix: true },
  { id: 'ans', label: 'Ans', act: 'ans', kind: 'sci', aria: 'last answer' },
];

const KEYS: Key[] = [
  { id: 'sqrt', label: '√', insert: '√(', kind: 'fn', aria: 'square root' },
  { id: 'sq', label: 'x²', insert: '^2', kind: 'fn', aria: 'squared' },
  { id: 'pct', label: '%', insert: '%', kind: 'fn', aria: 'percent' },
  { id: 'exact', label: 'a/b', act: 'exact', kind: 'fn', aria: 'toggle exact fraction' },
  { id: 'clear', label: 'AC', act: 'clear', kind: 'fn', aria: 'all clear' },
  { id: 'lparen', label: '(', insert: '(', kind: 'fn' },
  { id: 'rparen', label: ')', insert: ')', kind: 'fn' },
  { id: 'div', label: '÷', insert: '÷', kind: 'op', aria: 'divide' },
  { id: '7', label: '7', insert: '7', kind: 'num' },
  { id: '8', label: '8', insert: '8', kind: 'num' },
  { id: '9', label: '9', insert: '9', kind: 'num' },
  { id: 'mul', label: '×', insert: '×', kind: 'op', aria: 'times' },
  { id: '4', label: '4', insert: '4', kind: 'num' },
  { id: '5', label: '5', insert: '5', kind: 'num' },
  { id: '6', label: '6', insert: '6', kind: 'num' },
  { id: 'sub', label: '−', insert: '−', kind: 'op', aria: 'minus' },
  { id: '1', label: '1', insert: '1', kind: 'num' },
  { id: '2', label: '2', insert: '2', kind: 'num' },
  { id: '3', label: '3', insert: '3', kind: 'num' },
  { id: 'add', label: '+', insert: '+', kind: 'op', aria: 'plus' },
  { id: 'neg', label: '±', act: 'neg', kind: 'fn', aria: 'change sign' },
  { id: '0', label: '0', insert: '0', kind: 'num' },
  { id: '.', label: '.', insert: '.', kind: 'num', aria: 'decimal point' },
  { id: 'eq', label: '=', act: 'eval', kind: 'eq', aria: 'equals' },
];


export function CalculatorTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<CalcData>(winId);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New key directions come with a cleared screen; drop any old error message too.
  const guideAt = (data.guide as { at?: number } | null | undefined)?.at;
  useEffect(() => setError(null), [guideAt]);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useUI((s) => s.toast);
  const expr = data.expr ?? '';
  const tape = data.tape ?? [];
  const model = calcModelOf(data.model);
  const scientific = model === 'scientific';
  const angle: AngleMode = data.angle ?? 'deg';
  const win = useWorkspace((s) => s.windows[winId]);
  const setRect = useWorkspace((s) => s.setRect);
  useEffect(() => {
    if (data.model === 'graphing') update({ model: 'scientific', g: undefined }, { record: false });
  }, [data.model]);

  const chooseModel = (id: CalcModel) => {
    update({ model: id });
    // Bigger keypads need more room; never shrink what the student sized.
    const size = MODEL_SIZE[id];
    if (win && !win.maximized) setRect(winId, bringOnScreen({ x: win.x, y: win.y, w: Math.max(win.w, size.w), h: Math.max(win.h, size.h) }), { silent: true });
    setPicking(false);
    fitAfterSwitch.current = true;
  };

  // After switching models, make sure the whole calculator fits: every key, and room for a few
  // lines of tape. The sizes above are a guess; this measures (a guide bar or bigger text takes room).
  const root = useRef<HTMLDivElement>(null);
  const fitAfterSwitch = useRef(false);
  useLayoutEffect(() => {
    if (!fitAfterSwitch.current || picking) return;
    fitAfterSwitch.current = false;
    const el = root.current;
    const now = useWorkspace.getState().windows[winId];
    if (!el || !now || now.maximized) return;
    const tape = el.querySelector<HTMLElement>('.calc-tape');
    const grow = Math.max(el.scrollHeight - el.clientHeight, tape ? TAPE_ROOM - tape.clientHeight : 0);
    if (grow > 0) setRect(winId, bringOnScreen({ x: now.x, y: now.y, w: now.w, h: now.h + grow }), { silent: true });
  });
  const guide = useCalcGuide(winId, model, angle, chooseModel, model === 'scientific' ? () => update({ angle: 'deg' }) : undefined);

  // Names from linked windows ("∠B", "v₀") stand for their values, live (src/links/linkedNames.ts).
  const offers = useLinkOffers(winId);
  const names = useMemo(() => linkedNames(offers), [offers]);
  const run = (text: string) => {
    const r = compute(substituteLinked(text, names, angle), angle);
    const unknown = 'error' in r ? unknownName(text, names) : null;
    return unknown ? { error: `${unknown} isn't known here. Link a window that has it.` } : r;
  };

  const preview = useMemo(() => {
    if (!expr.trim() || data.fresh) return null;
    const r = run(expr);
    return 'error' in r ? null : r;
  }, [expr, data.fresh, angle, names]);

  const lastExact = useMemo(() => (data.fresh && tape[0] ? compute(tape[0].calc ?? tape[0].expr, angle) : null), [data.fresh, tape, angle]);

  const pieces = useMemo(() => splitLinked(expr, names), [expr, names]);
  // After "=" the display is an answer, to copy or drag like any other. Editing it makes it math again.
  const showsAnswer = !!data.fresh && !!expr && expr === tape[0]?.result;
  const hasLinked = !data.fresh && pieces.some((p) => p.offer);
  useLiveFlow(winId, data.fresh ? [] : pieces);
  const suggest = useNameSuggest({ value: expr, names, field: inputRef, onChange: (next) => setExpr(next) });
  // The colored copy of the display scrolls with it when the line is long.
  const mirror = useRef<HTMLDivElement>(null);
  const syncScroll = () => {
    if (mirror.current && inputRef.current) mirror.current.scrollLeft = inputRef.current.scrollLeft;
  };
  useLayoutEffect(syncScroll);
  /** Puts text in at the end, starting fresh after "="; a name right after a name gets a × between. */
  const insert = (text: string) => {
    if (data.fresh || !expr) return setExpr(text);
    setExpr(expr + (isNameChar(expr[expr.length - 1]) && isNameChar(text[0]) ? '×' : '') + text);
  };

  // Keys pressed in a quick run undo together; clearing is always a step of its own.
  const setExpr = (next: string, fresh = false, merge?: false) => {
    update({ expr: next, fresh }, { merge });
    setError(null);
  };

  const press = (k: Key) => {
    guide.track(k.id);
    if (k.act === 'clear') return setExpr('', false, false);
    if (k.act === 'back') return setExpr(expr.slice(0, -1));
    if (k.act === 'eval') return evalNow();
    if (k.act === 'exact') return update({ exact: !data.exact });
    if (k.act === 'angle') return update({ angle: angle === 'deg' ? 'rad' : 'deg' });
    if (k.act === 'ans') {
      const last = tape[0]?.result;
      if (!last) return;
      const ans = last.includes('e') ? `(${last})` : last;
      return setExpr(data.fresh ? ans : expr + ans);
    }
    if (k.act === 'neg') {
      const t = expr.trim();
      if (!t) return setExpr('−');
      if (/^[−-]?\d*\.?\d+$/.test(t)) return setExpr(/^[−-]/.test(t) ? t.slice(1) : `−${t}`);
      if (/^[−-]\(.*\)$/.test(t)) return setExpr(t.slice(2, -1));
      return setExpr(`−(${t})`);
    }
    const ins = k.insert!;
    // After "=", digits start fresh; operators continue from the answer.
    if (data.fresh) return setExpr(k.kind === 'op' || k.postfix || ins === '^2' || ins === '%' ? expr + ins : ins);
    setExpr(expr + ins);
  };

  const evalNow = () => {
    if (!expr.trim()) return;
    const r = run(expr);
    if ('error' in r) {
      setError(r.error);
      return;
    }
    if (r.value === 'Not a number' || r.value.includes('∞')) {
      setError(r.value === 'Not a number' ? "That one doesn't have a real answer." : "Dividing by zero: the one thing calculators can't do.");
      return;
    }
    update({
      expr: r.value,
      fresh: true,
      tape: [{ id: uid('t'), expr, result: r.value, ...(hasLinked ? { calc: substituteLinked(expr, names, angle) } : {}) }, ...tape].slice(0, 30),
    });
    setError(null);
  };

  // Linked windows can use the answer (src/links).
  const answer = tape[0]?.result;
  useEffect(() => {
    const n = answer === undefined ? NaN : Number(answer.replace('−', '-').replace(/×10\^\((-?\d+)\)/, 'e$1'));
    useFeed.getState().publish(winId, {
      title: 'Calculator',
      quantities: Number.isFinite(n) ? [{ key: 'answer', label: 'Calculator answer', symbol: 'ans', value: n }] : [],
      series: [],
    });
  }, [answer, winId]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);

  const shownResult = data.fresh && data.exact && lastExact && !('error' in lastExact) && lastExact.exact ? lastExact.exact : null;
  // Exact mode with nothing exact to show (asin(7/12) has no neat form): say so, so a/b doesn't look broken.
  const notWhole = (value: string) => !/^[−-]?\d+$/.test(value);
  const noExact = data.exact && !error && (data.fresh ? !!lastExact && !('error' in lastExact) && !lastExact.exact && notWhole(lastExact.value) : !!preview && !preview.exact && notWhole(preview.value));

  // sin(π/3) in degrees is nearly 0, which is hardly ever what was meant.
  const about = data.fresh ? (showsAnswer ? tape[0].expr : '') : expr;
  const inPi = scientific && angle === 'deg' && !error && /(?<!a|arc)(?:sin|cos|tan|sec|csc|cot)\s*\(?[^()]*(?:π|pi)/i.test(about);
  const toRadians = inPi && (
    <button type="button" className="calc-rad" title="This is worked out in degrees. An angle with π in it is usually in radians." onClick={() => update({ angle: 'rad', expr: about, fresh: false })}>
      Switch to radians?
    </button>
  );

  return (
    <div className="calc" ref={root}>
      <div className="calc-top">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setPicking(!picking)} aria-expanded={picking}>
          {CALCULATOR_MODELS.find((m) => m.id === model)?.name ?? 'Basic'} <ChevronDown size={13} />
        </button>
        <span className="muted small">
          {scientific && <strong className="calc-angle">{angle.toUpperCase()} · </strong>}
          {data.exact ? 'exact' : 'decimal'}
        </span>
      </div>

      {picking ? (
        <div className="calc-picker">
          <InventoryGrid
            items={CALCULATOR_MODELS}
            variant="cards"
            label="Calculator models"
            selectedId={model}
            autoFocus
            onActivate={(m) => {
              if (m.status === 'planned') {
                toast(`The ${m.name} model is planned, not built yet.`);
                return;
              }
              chooseModel(m.id as CalcModel);
            }}
          />
        </div>
      ) : (
        <>
          <ol className="calc-tape" aria-label="Calculation history">
            {tape
              .slice(0, 12)
              .reverse()
              .map((t) => (
                <li key={t.id}>
                  <button type="button" {...grabbable(t.result, { name: 'ans', own: true })} onClick={() => setExpr(data.fresh || !expr ? t.result : expr + t.result)} title="Click to use it again, or drag it into a box">
                    <span className="calc-tape-expr">{t.expr}</span>
                    <span className="calc-tape-res">= {t.result}</span>
                  </button>
                </li>
              ))}
          </ol>
          <LinkTray
            winId={winId}
            offers={offers}
            names={names}
            used={new Set(pieces.flatMap((p) => (p.offer ? [p.offer as NamedOffer] : [])))}
            onPick={(t) => insert(t.startsWith('-') ? `(${t.replace('-', '−')})` : t)}
          />
          <div className={`calc-display ${error ? 'has-error' : ''}`}>
            <div className="calc-line">
            <input
              ref={inputRef}
              className={`calc-input ${hasLinked || showsAnswer ? 'has-linked' : ''}`}
              style={{ fontSize: expr.length > 16 ? 16 : expr.length > 11 ? 20 : undefined }}
              value={expr}
              // The last answer is showing: a value dropped here starts over, the way typing a digit does.
              data-fresh={data.fresh ? '' : undefined}
              placeholder="0"
              onChange={(e) => setExpr(e.target.value)}
              {...suggest.bind}
              onScroll={syncScroll}
              onKeyDown={(e) => {
                if (suggest.keyDown(e)) return;
                if (e.key === 'Enter' || e.key === '=') {
                  e.preventDefault();
                  evalNow();
                } else if (e.key === 'Escape' && expr) {
                  e.preventDefault();
                  e.stopPropagation();
                  setExpr('', false, false);
                } else if (data.fresh && e.key.length === 1 && (/[0-9.(]/.test(e.key) || isNameChar(e.key))) {
                  e.preventDefault();
                  setExpr(e.key === '.' ? '0.' : e.key);
                } else if (data.fresh) {
                  update({ fresh: false }, { record: false });
                }
              }}
              aria-label="Calculator expression"
              autoComplete="off"
              spellCheck={false}
              inputMode="none"
              // The display is mostly filled by the keys, which the browser's own undo doesn't know about.
              data-app-undo
            />
            {hasLinked && <LinkedText pieces={pieces} className="calc-input calc-mirror" style={{ fontSize: expr.length > 16 ? 16 : expr.length > 11 ? 20 : undefined }} divRef={mirror} />}
            {showsAnswer && (
              <div
                className="calc-input calc-mirror calc-answer"
                style={{ fontSize: expr.length > 16 ? 16 : expr.length > 11 ? 20 : undefined }}
                // Copying it leaves the keyboard here, to go on with the math.
                onClick={() => inputRef.current?.focus({ preventScroll: true })}
              >
                <Grab text={expr} name="ans" key={tape[0].id} from={winId}>{expr}</Grab>
              </div>
            )}
            </div>
            {suggest.list}
            <button type="button" className="calc-back" onClick={() => press({ id: 'back', label: '⌫', act: 'back' })} aria-label="Backspace">
              <Delete size={15} />
            </button>
            <div className="calc-preview" aria-live="polite">
              {error ? (
                <span className="calc-error">{error}</span>
              ) : shownResult ? (
                <span className="calc-exact">
                  exactly <MathView m={shownResult} />
                </span>
              ) : preview?.exact && data.exact ? (
                <span className="calc-exact">
                  = <MathView m={preview.exact} />
                </span>
              ) : noExact && data.fresh ? (
                <span className="calc-no-exact">no exact form: the decimal is the answer</span>
              ) : preview ? (
                <>
                  = <Grab text={preview.value}>{preview.value}</Grab>
                  {noExact && <span className="calc-no-exact is-after">(no exact form)</span>}
                  {toRadians}
                </>
              ) : (
                toRadians || '\u00a0'
              )}
            </div>
          </div>
          {guide.bar}
          {scientific && (
            <div className="calc-keys calc-sci" onMouseDown={(e) => (e.target as HTMLElement).closest('button') && e.preventDefault()}>
              {SCI_KEYS.map((k) => (
                <button key={k.label} type="button" className={`calc-key key-sci ${k.act === 'angle' ? 'is-angle' : ''} ${guide.target === k.id ? 'is-guide' : ''}`} onClick={() => press(k)} aria-label={k.aria ?? k.label}>
                  {k.act === 'angle' ? angle.toUpperCase() : k.label}
                </button>
              ))}
            </div>
          )}
          <div className="calc-keys" onMouseDown={(e) => (e.target as HTMLElement).closest('button') && e.preventDefault()}>
            {KEYS.map((k) => (
              <button
                key={k.label}
                type="button"
                className={`calc-key key-${k.kind} ${guide.target === k.id ? 'is-guide' : ''}`}
                onClick={() => press(k)}
                aria-label={k.aria ?? k.label}
                aria-pressed={k.act === 'exact' ? !!data.exact : undefined}
              >
                {k.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}


