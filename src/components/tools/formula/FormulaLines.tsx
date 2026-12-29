import { lazy, Suspense, useRef, useState, type ReactNode, type Ref, type TextareaHTMLAttributes } from 'react';
import type { FluidRipplesHandle } from '../../../vendor/reactdrops/fluid-ripples/fluid-ripples';
import { useSmooth } from '../../ui/Smooth';

// Loaded on first focus, so the WebGL code isn't in the main bundle.
const FluidRipples = lazy(() => import('../../../vendor/reactdrops/fluid-ripples/fluid-ripples').then((m) => ({ default: m.FluidRipples })));

type Colors = { backgroundColor: string; blueColor: string; lavenderColor: string };

/** UJI's theme colors as rgb() strings the WebGL renderer can read. */
function themeColors(host: HTMLElement): Colors {
  const probe = document.createElement('span');
  host.appendChild(probe);
  const read = (css: string) => {
    probe.style.color = css;
    return getComputedStyle(probe).color;
  };
  const out = {
    backgroundColor: read('var(--surface)'),
    blueColor: read('color-mix(in srgb, var(--accent) 34%, var(--surface))'),
    lavenderColor: read('color-mix(in srgb, var(--accent) 14%, var(--surface))'),
  };
  probe.remove();
  return out;
}

const SKIP = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

/** Where the caret is, as 0–1 across and down the box (close enough for a ripple). */
function caretSpot(el: HTMLTextAreaElement): { x: number; y: number } {
  const css = getComputedStyle(el);
  const before = el.value.slice(0, el.selectionStart ?? el.value.length).split('\n');
  const line = before.length - 1;
  const ctx = document.createElement('canvas').getContext('2d');
  let width = before[line].length * 8;
  if (ctx) {
    ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    width = ctx.measureText(before[line]).width;
  }
  const lh = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.4;
  const x = (parseFloat(css.paddingLeft) + width - el.scrollLeft) / el.clientWidth;
  const y = (parseFloat(css.paddingTop) + (line + 0.5) * lh - el.scrollTop) / el.clientHeight;
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
}

/**
 * The Formula window's text box. With effects on, each key you type drops a ripple
 * behind the text where the caret is (ReactDrops Fluid Ripples in typing mode). The
 * water starts on first focus, sits still between keys, and isn't there on Lite.
 */
export function FormulaLines({ fieldRef, below, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { fieldRef?: Ref<HTMLTextAreaElement>; below?: ReactNode }) {
  const smooth = useSmooth();
  const host = useRef<HTMLDivElement>(null);
  const water = useRef<FluidRipplesHandle>(null);
  const [colors, setColors] = useState<Colors | null>(null);
  const on = smooth && !!colors;

  return (
    <div ref={host} className={`formula-lines-wrap ${on ? 'has-ripples' : ''}`}>
      {on && (
        <Suspense fallback={null}>
          <FluidRipples ref={water} className="formula-ripples" typing interactive={false} borderRadius={8} rippleCount={5} rippleWidth={0.07} refraction={0.35} maxFps={60} {...colors} />
        </Suspense>
      )}
      <textarea
        {...props}
        ref={fieldRef}
        onFocus={(e) => {
          // Re-read the colors each time, so a theme switch is picked up.
          if (smooth && host.current) setColors(themeColors(host.current));
          props.onFocus?.(e);
        }}
        onKeyDown={(e) => {
          props.onKeyDown?.(e);
          if (!on || e.ctrlKey || e.metaKey || e.altKey || SKIP.has(e.key)) return;
          const el = e.currentTarget;
          // After the key lands, so the caret has moved.
          requestAnimationFrame(() => {
            const { x, y } = caretSpot(el);
            water.current?.rippleAt(x, y, e.key === 'Backspace' ? 0.5 : 0.9, e.key === 'Enter' ? 1.8 : 1);
          });
        }}
      />
      {below}
    </div>
  );
}
