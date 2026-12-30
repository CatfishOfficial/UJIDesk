import { useEffect, useRef, useState } from 'react';
import { useWindowData } from '../../state/store';
import { useLinkOffers } from '../../links/offers';
import { useShare } from '../../links/shareWindow';
import { PX, lengthMarks, type RulerUnit } from './ruler';

interface RulerData extends Record<string, unknown> {
  unit: RulerUnit;
  /** Where the slider is, in screen pixels from 0, or null when it's put away. */
  mark?: number | null;
}

/** Where 0 is, from the ruler's left edge. */
const ZERO = 8;

/**
 * A see-through ruler. Click along it to put a slider there and read what it
 * says; drag it off the start to put it away. Lengths from linked windows are
 * marked at their true size.
 */
export function RulerTool({ winId }: { winId: string }) {
  const [d, update] = useWindowData<RulerData>(winId);
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(400);
  const [drag, setDrag] = useState<number | null>(null);
  const unit = d.unit ?? 'cm';
  const offers = useLinkOffers(winId);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const per = PX[unit];
  const sub = unit === 'cm' ? 10 : 8;
  const ticks: JSX.Element[] = [];
  for (let i = 0; i * (per / sub) <= w; i++) {
    const x = ZERO + i * (per / sub);
    const major = i % sub === 0;
    const mid = !major && i % (sub / 2) === 0;
    ticks.push(<line key={i} x1={x} x2={x} y1={0} y2={major ? 22 : mid ? 15 : 9} className={major ? 'r-major' : 'r-minor'} />);
    if (major && i > 0) ticks.push(<text key={`t${i}`} x={x} y={34} textAnchor="middle" className="r-label">{i / sub}</text>);
  }

  const room = Math.max(0, w - ZERO);
  const mark = drag ?? d.mark ?? null;
  const reads = mark === null ? null : Number((mark / per).toFixed(2));
  const settled = d.mark ? Number((d.mark / per).toFixed(2)) : null;
  useShare(winId, 'Ruler', settled ? [{ key: 'mark', label: 'Ruler', symbol: 'd', value: settled, unit }] : []);
  const { marks, long } = lengthMarks(offers, unit, room / per);

  const at = (e: React.PointerEvent) => {
    // The whole desk can be drawn smaller or bigger (Customize); the ruler's own pixels aren't.
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    return Math.min(room, Math.max(0, ((e.clientX - r.left) * el.offsetWidth) / r.width - ZERO));
  };
  const put = (x: number | null) => update({ mark: x !== null && x > 2 ? Math.min(room, x) : null }, { merge: 'ruler-mark' });

  return (
    <div
      className="ruler"
      ref={ref}
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as Element).closest('button')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(at(e));
      }}
      onPointerMove={(e) => drag !== null && setDrag(at(e))}
      onPointerUp={() => {
        if (drag !== null) put(drag);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
    >
      <svg width="100%" height="44" aria-hidden="true">
        {ticks}
      </svg>
      {marks.map((m) => (
        <span key={m.title} className="ruler-mark is-linked" style={{ left: ZERO + m.at * per }} title={m.title}>
          <span>{m.name}</span>
        </span>
      ))}
      {mark !== null && (
        <span
          className={`ruler-mark ${mark > room - 60 ? 'is-left' : ''}`}
          style={{ left: ZERO + mark }}
          role="slider"
          tabIndex={0}
          aria-label="Ruler reading"
          aria-valuemin={0}
          aria-valuemax={Number((room / per).toFixed(2))}
          aria-valuenow={reads!}
          aria-valuetext={`${reads} ${unit}`}
          onKeyDown={(e) => {
            const step = (per / sub) * (e.shiftKey ? sub : 1);
            const go = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.key];
            if (go) put(mark + go);
            else if (e.key === 'Delete' || e.key === 'Backspace') put(null);
            else return;
            e.preventDefault();
          }}
        >
          <span>
            {reads} {unit}
          </span>
        </span>
      )}
      {long.length > 0 && !marks.length && <span className="ruler-long">{long[0]} is too long to mark here</span>}
      <button type="button" className="ruler-unit" onClick={() => update({ unit: unit === 'cm' ? 'in' : 'cm' })} title="Switch units">
        {unit}
      </button>
    </div>
  );
}
