import { useEffect, useState } from 'react';
import { showUnit } from '../problem/fields';

/** A number box that keeps what's typed until it reads as a number in range, then sends it. Dragging its label sideways turns it up and down. */
export function NumField({ label, symbol, unit, value, min, max, onCommit, title }: { label: string; symbol?: string; unit?: string; value: number; min: number; max: number; onCommit: (v: number) => void; title?: string }) {
  // Shown to 4 figures; the value itself keeps every digit until it's typed over.
  // Leftover dust (a resting ball's 4e-7 m/s) shows as 0.
  const shown = String(Math.abs(value) < 1e-4 ? 0 : Number(value.toPrecision(4))).replace('-', '−');
  const [text, setText] = useState(shown);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(shown);
  }, [shown, focused]);
  const n = Number(text.replace('−', '-'));
  const bad = text.trim() === '' || !Number.isFinite(n) || n < min || n > max;
  return (
    <label className={`sbx-field${bad && focused ? ' is-bad' : ''}`} title={title}>
      <span
        className="sbx-field-label is-drag"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const el = e.currentTarget;
          const from = { x: e.clientX, v: value };
          // Angles go a degree a pixel; the rest by a share of their size, so small and big numbers both feel right.
          const step = unit === '°' ? 1 : Math.max(Math.abs(value), max <= 2 ? 0.5 : 0.2) * 0.01;
          el.setPointerCapture(e.pointerId);
          el.onpointermove = (m) => {
            if (Math.abs(m.clientX - from.x) < 3) return;
            onCommit(Math.min(max, Math.max(min, Number((from.v + (m.clientX - from.x) * step).toPrecision(3)))));
          };
          el.onpointerup = el.onpointercancel = () => (el.onpointermove = el.onpointerup = el.onpointercancel = null);
        }}
      >
        {label} {symbol && <i>{symbol}</i>}
      </span>
      <span className="sbx-field-box">
        <input
          type="text"
          inputMode="decimal"
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setText(shown);
          }}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value.replace('−', '-'));
            if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= min && v <= max) onCommit(v);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-invalid={bad}
          aria-description={`From ${min} to ${max}${unit ? ` ${showUnit(unit)}` : ''}`}
        />
        {unit && <span className="sbx-field-unit">{showUnit(unit)}</span>}
      </span>
    </label>
  );
}

/** An on/off switch with its label. */
export function Switch({ label, checked, onChange, title }: { label: string; checked: boolean; onChange: (v: boolean) => void; title?: string }) {
  return (
    <label className="sbx-switch" title={title}>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
