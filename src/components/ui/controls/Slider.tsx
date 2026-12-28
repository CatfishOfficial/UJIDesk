import { useRef, useState, type CSSProperties, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  /** Text for the bubble that rides on the thumb while dragging. */
  format?: (v: number) => string;
  className?: string;
};

/** How far past an end the pointer can drag the track: it gives like rubber, harder the further you pull. */
export const rubber = (over: number, limit = 14) => Math.sign(over) * limit * (1 - Math.exp(-Math.abs(over) / (limit * 2.2)));

/**
 * A range slider with some give (ElasticSlider). A native range input underneath, so
 * keyboard, screen readers and touch all work as usual. The filled part of the track
 * follows the value, the thumb grows while held, a bubble shows the value, and
 * dragging past either end stretches the track a little before it springs back.
 */
export function Slider({ value, min, max, onChange, format, className = '', onPointerDown, onPointerUp, ...rest }: Props) {
  const wrap = useRef<HTMLSpanElement>(null);
  const [dragging, setDragging] = useState(false);
  const p = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;

  const stretch = (px: number) => {
    const el = wrap.current;
    if (!el) return;
    const w = el.offsetWidth || 1;
    const s = 1 + Math.abs(px) / w;
    el.style.setProperty('--sx', String(s));
    el.style.transformOrigin = px < 0 ? 'right center' : 'left center';
  };

  const begin = (e: React.PointerEvent<HTMLInputElement>) => {
    onPointerDown?.(e);
    if (e.button !== 0) return;
    setDragging(true);
    const input = e.currentTarget;
    const move = (ev: PointerEvent) => {
      const r = input.getBoundingClientRect();
      const over = ev.clientX < r.left ? ev.clientX - r.left : ev.clientX > r.right ? ev.clientX - r.right : 0;
      stretch(rubber(over));
      wrap.current?.classList.toggle('is-pulling', over !== 0);
    };
    const up = () => {
      setDragging(false);
      stretch(0);
      wrap.current?.classList.remove('is-pulling');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  return (
    <span ref={wrap} className={`slider ${dragging ? 'is-dragging' : ''} ${className}`} style={{ '--p': p } as CSSProperties}>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={begin}
        onPointerUp={onPointerUp}
        {...rest}
      />
      {format && (
        <span className="slider-bubble" aria-hidden="true">
          {format(value)}
        </span>
      )}
    </span>
  );
}
