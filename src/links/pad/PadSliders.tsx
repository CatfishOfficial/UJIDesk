import { useLayoutEffect, useState, type RefObject } from 'react';
import { Slider } from '../../components/ui/controls/Slider';
import { seal } from '../../state/history';
import type { PadToken } from '../padTokens';
import { GAP, slideAt } from './page';

/**
 * The sliders in a page's lines, from <a=5,0..10,0.5>. The text keeps a gap
 * of its own for each (page.ts), and they sit over those. The gap comes
 * before the number, so a slider never moves while it's being dragged.
 */
export function PadSliders({ tokens, text, surface, still, onSlide }: { tokens: PadToken[]; text: string; surface: RefObject<HTMLElement>; /** Sketching: they're only drawn. */ still: boolean; onSlide: (id: string, v: number) => void }) {
  const all = tokens.filter((t) => t.mode === 'link' && t.link?.def?.range && t.text.includes(GAP));
  const [spots, setSpots] = useState<Record<string, { left: number; top: number; width: number }>>({});
  const [width, setWidth] = useState(0);
  const any = all.length > 0;
  useLayoutEffect(() => {
    const el = surface.current;
    if (!el || !any) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    // The page's font can arrive after the text is first drawn.
    void document.fonts?.ready.then(() => setWidth((w) => w + 0.001));
    return () => ro.disconnect();
  }, [surface, any]);
  useLayoutEffect(() => {
    const s = surface.current;
    if (!s || !any) return;
    const o = s.getBoundingClientRect();
    // Minimized, there's nothing to measure. Coming back changes the width, and this runs again.
    if (!o.width) return;
    const zoom = o.width / (s.offsetWidth || 1);
    const next: typeof spots = {};
    for (const t of all) {
      for (const el of s.querySelectorAll<HTMLElement>(`.pad-mirror .linked-name[data-at="${t.at}"]`)) {
        const node = el.firstChild;
        const i = node?.textContent?.indexOf(GAP) ?? -1;
        if (!node || i < 0) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + GAP.length);
        const r = range.getBoundingClientRect();
        next[t.link!.def!.id] = { left: (r.left - o.left) / zoom + s.scrollLeft, top: (r.top - o.top) / zoom + s.scrollTop + (r.height / zoom - 22) / 2, width: r.width / zoom };
      }
    }
    setSpots((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, tokens, width, any, surface]);
  return (
    <>
      {all.map((t) => {
        const l = t.link!;
        const { id, name, range } = l.def!;
        const spot = spots[id];
        if (!spot || !range) return null;
        const steps = Math.ceil((range.max - range.min) / range.step - 1e-9);
        return (
          <span key={id} className="pad-slider" style={{ ...spot, pointerEvents: still ? 'none' : undefined }}>
            <Slider
              min={0}
              max={steps}
              step={1}
              value={Math.round(((l.held?.v ?? range.min) - range.min) / range.step)}
              onChange={(k) => onSlide(id, slideAt(range, k))}
              // Each drag is one step to undo.
              onPointerDown={() => seal()}
              onPointerUp={() => seal()}
              aria-label={name}
              aria-valuetext={l.say}
              tabIndex={still ? -1 : 0}
            />
          </span>
        );
      })}
    </>
  );
}
