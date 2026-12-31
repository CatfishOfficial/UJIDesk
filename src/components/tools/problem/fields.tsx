import { convertAmount, readAmount } from '../../../math/typed';
import { useContext, useId, useRef, useState, type ClipboardEvent, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { FillContext, NowChip, OfferChips, ThingChips, fillOf, fillOfThing, offersFor, useNow, useOffers, useThingOffers } from '../../../links/offers';
import { BoxLinks, useBox } from '../../../links/BoxLinks';
import type { Kind } from '../../../links/things';
import { linkUnit } from '../../../links/units';
import { ansText, isOnce } from '../../../links/linkedNames';
import { putAns } from '../../../links/ans';
import type { Fill } from '../../../links/types';
import { MathView, subs } from '../../ui/MathView';
import type { FigEdit, PlotLine } from '../figures';
import { readNumber } from '../../../math/surd';
import { parseLinearEquation, toStandard } from '../../../math/linear';
import { SegThumb } from '../../ui/controls/SegThumb';
import { Select } from '../../ui/controls/Select';

/**
 * Small input building blocks shared by the problem tools, so every tool
 * reads the same: a label, a forgiving text box, and a live "reads as" line.
 */
export function ExprField({
  label,
  value,
  onChange,
  placeholder,
  invalid,
  inputRef,
  preview,
  hint,
  onPaste,
  size = 'lg',
  wants,
  name,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  invalid?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  /** Markup for how the input was understood, or null while it doesn't parse. */
  preview?: string | null;
  hint?: ReactNode;
  onPaste?: (e: ClipboardEvent<HTMLInputElement>) => void;
  size?: 'lg' | 'md';
  /** What linked windows can put in it, as chips. */
  wants?: Kind;
  /** Its input key, so the window remembers what a link put in it. */
  name?: string;
}) {
  const id = useId();
  const [focus, setFocus] = useState(false);
  const offers = useThingOffers(focus ? wants : undefined, name).filter((o) => o.text !== value);
  const { mark } = useContext(FillContext);
  const now = useNow(name, value, { wants });
  const box = useRef<HTMLInputElement>(null);
  // A calculator's answer can go anywhere a number can, wherever the caret is.
  const ans = useOffers().filter(isOnce).slice(0, 1).map((o) => ({ offer: o, text: ansText(o.value) }));
  const put = (f: Fill) => {
    // A box for several takes one more.
    if (wants === 'vectors' && value.trim() && !now) return onChange(`${value.trim().replace(/,$/, '')}, ${f.text}`);
    if (name) mark(name, f);
    onChange(f.text);
  };
  return (
    <div className="eq-field" onFocus={() => setFocus(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}>
      <label className="field-label" htmlFor={id}>
        {subs(label)}
      </label>
      <input
        ref={(el) => {
          (box as MutableRefObject<HTMLInputElement | null>).current = el;
          if (inputRef) (inputRef as MutableRefObject<HTMLInputElement | null>).current = el;
        }}
        id={id}
        className={`field field-math ${size === 'lg' ? 'field-lg' : ''} ${invalid ? 'is-invalid' : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onPaste={onPaste}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-invalid={invalid}
        aria-describedby={preview !== undefined || hint ? `${id}-hint` : undefined}
      />
      {(preview !== undefined || hint) && (
        <div className="eq-preview" id={`${id}-hint`} aria-live="polite">
          {preview ? (
            <>
              <span className="muted small">Reads as</span> <MathView m={preview} />
            </>
          ) : (
            <span className="muted small">{hint}</span>
          )}
        </div>
      )}
      {now && <NowChip now={now} onPick={put} />}
      {focus && <ThingChips items={offers.filter((o) => o.text !== now?.text)} onPick={(i) => put(fillOfThing(i))} />}
      {focus && <OfferChips items={ans.filter((o) => o.text !== value.trim())} onPick={(t) => box.current && putAns(box.current, box.current.selectionStart ?? value.length, box.current.selectionEnd ?? value.length, t)} />}
    </div>
  );
}

/** What linked windows have for a number box: chips, and "now 14" when what it was filled with has changed. */
function useNumberLinks({ name, value, unit, label, onChange }: { name?: string; value: string; unit: string | null; label: ReactNode; onChange: (v: string) => void }) {
  const box = useBox({ name, value, unit, label: typeof label === 'string' ? label : (name ?? ''), onChange });
  const offers = offersFor(useOffers(), unit, typeof label === 'string' ? label : '').filter((o) => o.text !== value.trim() && o.text !== box.now?.text);
  return { offers, box };
}

/** A labelled box for one number, laid out in a grid with its siblings. */
export function NumField({
  label,
  value,
  onChange,
  invalid,
  inputRef,
  placeholder = '',
  suffix,
  optional,
  name,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  placeholder?: string;
  suffix?: string;
  optional?: boolean;
  /** Its input key, so the window remembers what a link put in it. */
  name?: string;
}) {
  const [focus, setFocus] = useState(false);
  const unit = suffix && linkUnit(suffix) ? suffix : null;
  const { offers, box } = useNumberLinks({ name, value, unit, label, onChange });
  return (
    <label className={`num-field ${box.live ? 'is-linked' : ''} ${optional ? 'is-optional' : ''}`} onFocus={() => setFocus(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}>
      <span className="field-label">
        {subs(label)}
        {optional && <span className="num-field-opt"> optional</span>}
      </span>
      <span className="num-field-box">
        <input
          ref={inputRef}
          className={`field field-math ${invalid ? 'is-invalid' : ''}`}
          value={value}
          readOnly={box.live}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          aria-invalid={invalid}
        />
        {suffix && <span className="num-field-suffix">{suffix}</span>}
      </span>
      <span className="num-field-under">
        <BoxLinks box={box} focus={focus}>
          {focus && <OfferChips items={offers} onPick={(_, i) => box.put(fillOf(i, unit))} />}
        </BoxLinks>
      </span>
    </label>
  );
}

/** A coordinate pair: ( x , y ). Typing a comma hops to the y box. */
export function PointField({
  legend,
  x,
  y,
  onX,
  onY,
  invalidX,
  invalidY,
  inputRef,
  sub,
  onPaste,
  onPoint,
  name,
}: {
  legend: string;
  x: string;
  y: string;
  onX: (v: string) => void;
  onY: (v: string) => void;
  invalidX?: boolean;
  invalidY?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  sub: string;
  onPaste?: (e: ClipboardEvent<HTMLInputElement>) => void;
  /** Both coordinates at once, from a linked window's point. */
  onPoint?: (x: string, y: string) => void;
  /** The input key of its x, so the window remembers what a link put in it. */
  name?: string;
}) {
  const [focus, setFocus] = useState(false);
  const offers = useThingOffers(onPoint && 'point').filter((o) => o.text !== `(${x}, ${y})`);
  const { mark } = useContext(FillContext);
  const now = useNow(name, `(${x}, ${y})`, { wants: 'point' });
  const put = (f: Fill) => {
    if (name) mark(name, f);
    const [px, py] = f.text.slice(1, -1).split(', ');
    onPoint?.(px, py);
  };
  return (
    <fieldset className="point-field" onFocus={() => setFocus(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}>
      <legend className="field-label">{legend}</legend>
      <div className="point-row">
        <span className="paren" aria-hidden="true">
          (
        </span>
        <span className="coord">
          <input
            ref={inputRef}
            className={`field field-math ${invalidX ? 'is-invalid' : ''}`}
            value={x}
            onChange={(e) => onX(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if (e.key === ',') {
                e.preventDefault();
                (e.currentTarget.closest('.point-row')?.querySelectorAll('input')[1] as HTMLInputElement | undefined)?.focus();
              }
            }}
            placeholder={`x${sub}`}
            aria-label={`x${sub}`}
            aria-invalid={invalidX}
            autoComplete="off"
          />
          <span className="comma" aria-hidden="true">
            ,
          </span>
        </span>
        <span className="coord">
          <input
            className={`field field-math ${invalidY ? 'is-invalid' : ''}`}
            value={y}
            onChange={(e) => onY(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              // On to the next point, like writing "(1, 2), (3, 4)".
              const all = [...(e.currentTarget.closest('.points-grid')?.querySelectorAll('input') ?? [])];
              const next = all[all.indexOf(e.currentTarget) + 1];
              if (e.key === ',' && next) {
                e.preventDefault();
                next.focus();
              }
            }}
            placeholder={`y${sub}`}
            aria-label={`y${sub}`}
            aria-invalid={invalidY}
            autoComplete="off"
          />
        </span>
        <span className="paren" aria-hidden="true">
          )
        </span>
      </div>
      {now && <NowChip now={now} onPick={put} />}
      {focus && onPoint && <ThingChips items={offers.filter((o) => o.text !== now?.text)} onPick={(i) => put(fillOfThing(i))} />}
    </fieldset>
  );
}

/**
 * A value typed straight onto a figure: the input `key`, wired to the tool's
 * inputs, flagged when it's the field the last solve complained about.
 */
export function figEdit(
  { inputs, setInput, invalidField }: { inputs: Record<string, string>; setInput: (k: string, v: string) => void; invalidField?: string },
  key: string,
  ariaLabel: string,
  extra: Partial<FigEdit> = {},
): FigEdit {
  return { name: key, value: inputs[key] ?? '', onChange: (v) => setInput(key, v), ariaLabel, invalid: invalidField === key, ...extra };
}

/** A compact labelled select for the row above a figure ("Units", "Answer"). */
export function BarSelect<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="fig-bar-field">
      <span className="field-label">{subs(label)}</span>
      <Select value={value} options={options} onChange={onChange} label={label} />
    </div>
  );
}

/** A typed number for the live graph (fractions, −, √ all fine), or null while it isn't one yet. */
export function plotNum(s: string | undefined): number | null {
  const r = readNumber(s ?? '');
  return r && Number.isFinite(r.value) ? r.value : null;
}

/** A typed point for the live graph, once both coordinates read as numbers. */
export function plotPoint(x: string | undefined, y: string | undefined): [number, number] | null {
  const a = plotNum(x);
  const b = plotNum(y);
  return a === null || b === null ? null : [a, b];
}

/** A linear equation as Ax + By = C for the live graph, once it reads as one. */
export function plotLineOf(src: string): PlotLine | null {
  if (!src.trim()) return null;
  const p = parseLinearEquation(src);
  if (!p.ok) return null;
  const { A, B, C } = toStandard(p.value);
  if (A.isZero() && B.isZero()) return null;
  return { A: A.toNumber(), B: B.toNumber(), C: C.toNumber() };
}

/** A compact labelled text box for the row above a figure ("Find"). */
export function BarInput({ label, value, onChange, placeholder, invalid }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; invalid?: boolean }) {
  return (
    <label className="fig-bar-field">
      <span className="field-label">{subs(label)}</span>
      <input className={`field field-math ${invalid ? 'is-invalid' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-invalid={invalid} autoComplete="off" spellCheck={false} />
    </label>
  );
}

/** Segmented choice, like Alpha / Beta / Positron. */
export function Seg<T extends string>({ value, options, onChange, label, className = '' }: { value: T; options: { id: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div className={`seg seg-wrap ${className}`} role="radiogroup" aria-label={label}>
      <SegThumb pick={value} />
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-pressed={value === o.id} title={o.title} onClick={() => onChange(o.id)}>
          {subs(o.label)}
        </button>
      ))}
    </div>
  );
}

/** A number with its unit: a box for the number and a menu of units (one unit shows as plain text). */
/** A unit as it's printed: m/s², kg·m/s, kg/m³. */
export const showUnit = (u: string) => (/^[a-z]+ [a-z]{4,}$/.test(u) ? u : u.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/ /g, '·'));

export function UnitField({
  label,
  value,
  unit,
  units,
  onChange,
  onUnit,
  invalid,
  inputRef,
  placeholder = '',
  finding,
  name,
}: {
  label: ReactNode;
  value: string;
  unit: string;
  units: string[];
  onChange: (v: string) => void;
  onUnit: (u: string) => void;
  invalid?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  placeholder?: string;
  /** The quantity to find: no number, and the unit is the one to answer in. */
  finding?: boolean;
  /** Its input key, so the window remembers what a link put in it. */
  name?: string;
}) {
  const id = useId();
  const show = showUnit;
  const [focus, setFocus] = useState(false);
  const { offers, box } = useNumberLinks({ name, value, unit: unit || units[0] || null, label, onChange });
  /** "500 g" typed with its unit: the menu goes to g and the box keeps the 500. (Other units still work, converted by the solver.) */
  const ownUnit = () => {
    const a = finding || box.live ? null : readAmount(value);
    const u = a && units.find((o) => o === a.unit || convertAmount('1', a.unit, o) === '1');
    if (!a || !u) return;
    onChange(a.number);
    if (u !== unit) onUnit(u);
  };
  return (
    <div className={`num-field unit-field ${box.live ? 'is-linked' : ''}`} onFocus={() => setFocus(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}>
      <label className="field-label" htmlFor={id}>
        {subs(label)}
      </label>
      <span className="unit-field-box">
        <input
          id={id}
          ref={inputRef}
          className={`field field-math ${invalid ? 'is-invalid' : ''} ${finding ? 'is-find' : ''}`}
          value={finding ? '' : value}
          disabled={finding}
          readOnly={box.live}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ownUnit()}
          onBlur={ownUnit}
          placeholder={finding ? 'to find' : placeholder}
          autoComplete="off"
          spellCheck={false}
          inputMode="decimal"
          aria-invalid={invalid}
        />
        {units.length > 1 ? (
          <Select value={unit} options={units.map((u) => ({ id: u, label: show(u) }))} onChange={onUnit} label={`Unit for ${typeof label === 'string' ? label : 'this value'}`} />
        ) : (
          <span className="unit-field-unit">{show(units[0] ?? '')}</span>
        )}
      </span>
      {!finding && (
        <span className="num-field-under">
          <BoxLinks box={box} focus={focus}>
            {focus && <OfferChips items={offers} onPick={(_, i) => box.put(fillOf(i, unit || units[0]))} />}
          </BoxLinks>
        </span>
      )}
    </div>
  );
}
