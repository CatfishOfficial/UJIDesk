import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { currentScale } from '../../../state/scale';
import { useSprings } from '../motion';

export interface SelectOption<T extends string> {
  id: T;
  label: ReactNode;
  /** Plain text for typeahead and the screen reader, when label isn't a string. */
  text?: string;
}

interface Props<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  /** Accessible name, when there's no visible label next to it. */
  label?: string;
  /** Shown in the button before the picked option, like "Color:". */
  prefix?: ReactNode;
  className?: string;
  disabled?: boolean;
}

const textOf = <T extends string>(o: SelectOption<T>) => o.text ?? (typeof o.label === 'string' ? o.label : o.id);

/**
 * A dropdown (GlideSelect). The list pops out of the button's corner, a highlight glides
 * to whichever option is under the pointer or keyboard, and it closes on a pick, Escape,
 * Tab or a click elsewhere. Typing a letter jumps to the next option starting with it.
 * The list renders into .stage, so a window's edges never clip it.
 */
export function Select<T extends string>({ value, options, onChange, label, prefix, className = '', disabled }: Props<T>) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ x: number; top?: number; bottom?: number; w: number; up: boolean } | null>(null);
  const [glide, setGlide] = useState<{ top: number; height: number } | null>(null);
  const typed = useRef({ s: '', t: 0 });
  const sp = useSprings();
  const picked = Math.max(0, options.findIndex((o) => o.id === value));

  const show = (at = picked) => {
    if (disabled) return;
    setActive(at);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus({ preventScroll: true });
  };
  const choose = (i: number) => {
    const o = options[i];
    if (o && o.id !== value) onChange(o.id);
    close();
  };

  // Place the list under the button (or above it, if it fits better), in .stage's scaled pixels.
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const s = currentScale();
      const r = btn.current!.getBoundingClientRect();
      const h = list.current?.offsetHeight ?? 0;
      const below = window.innerHeight - r.bottom;
      const up = h > 0 && below < h + 12 && r.top > below;
      setPos(up ? { x: r.left / s, bottom: (window.innerHeight - r.top + 6) / s, w: r.width / s, up } : { x: r.left / s, top: (r.bottom + 6) / s, w: r.width / s, up });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  // Focus the list when it opens, and keep the glide on the active option.
  useLayoutEffect(() => {
    if (!open) return;
    const el = list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`);
    if (el) {
      setGlide({ top: el.offsetTop, height: el.offsetHeight });
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, active, pos]);
  useEffect(() => {
    if (open) list.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !btn.current?.contains(t)) close(false);
    };
    const onBlur = () => close(false);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [open]);

  const jump = (key: string) => {
    const now = Date.now();
    typed.current = { s: now - typed.current.t < 700 ? typed.current.s + key.toLowerCase() : key.toLowerCase(), t: now };
    const q = typed.current.s;
    const start = q.length > 1 ? active : active + 1;
    for (let k = 0; k < options.length; k++) {
      const i = (start + k) % options.length;
      if (textOf(options[i]).toLowerCase().startsWith(q)) return setActive(i);
    }
  };

  const onListKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const last = options.length - 1;
    if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') choose(active);
    else if (e.key === 'Escape') close();
    else if (e.key === 'Tab') return close(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) jump(e.key);
    else return;
    e.preventDefault();
  };

  const current = options[picked];
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`select-btn ${open ? 'is-open' : ''} ${className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={label ? `${label}: ${current ? textOf(current) : ''}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
            e.preventDefault();
            show(e.key === 'ArrowUp' ? Math.max(0, picked - 1) : e.key === 'ArrowDown' ? Math.min(options.length - 1, picked + 1) : picked);
          }
        }}
      >
        {prefix && <span className="select-prefix">{prefix}</span>}
        <span className="select-value">{current?.label}</span>
        <ChevronDown size={13} className="select-chev" aria-hidden="true" />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <m.div
              ref={list}
              id={`${id}-list`}
              className="select-pop"
              role="listbox"
              tabIndex={-1}
              aria-label={label}
              aria-activedescendant={`${id}-${active}`}
              style={{ left: pos?.x ?? -9999, top: pos ? pos.top : -9999, bottom: pos?.bottom, minWidth: pos?.w, transformOrigin: pos?.up ? '12px 100%' : '12px 0' }}
              initial={{ opacity: 0, scale: 0.9, y: pos?.up ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: sp.pop }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
              onKeyDown={onListKey}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {glide && <span className="select-glide" style={{ top: glide.top, height: glide.height }} aria-hidden="true" />}
              {options.map((o, i) => (
                <div
                  key={o.id}
                  id={`${id}-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === picked}
                  className={`select-opt ${i === active ? 'is-active' : ''}`}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                >
                  <span className="select-check">{i === picked && <Check size={13} />}</span>
                  {o.label}
                </div>
              ))}
            </m.div>
          )}
        </AnimatePresence>,
        document.querySelector('.stage') ?? document.body,
      )}
    </>
  );
}
