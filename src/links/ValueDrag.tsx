import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link2 } from 'lucide-react';
import { RollingValue, useSmooth } from '../components/ui/Smooth';
import { currentScale } from '../state/scale';
import { listenForGrabs, pointer, settled, timesDropped, useDrag } from './grab';
import { cordPath } from './LinkLayer';
import { copyHeld, CopiedTag, PasteChip } from './Clip';

/** One step of a spring. Stiff and a touch under-damped: it keeps up with the pointer and settles with a small swing. */
const spring = (at: number, v: number, to: number, k: number, c: number, dt: number): [number, number] => {
  const next = v + (k * (to - at) - c * v) * dt;
  return [at + next * dt, next];
};
const LAND_MS = 170;
const BACK_MS = 420;

/**
 * The value under the pointer while it's dragged (grab.ts), whatever it was
 * picked up from. It lifts off where it was written, hangs from the pointer,
 * and settles onto a box that can take it, already in that box's unit. A cord
 * shows only while Shift would keep it linked.
 */
export function ValueDrag() {
  useEffect(() => listenForGrabs(copyHeld), []);
  const on = useDrag((d) => !!d.held);
  return createPortal(
    <>
      {on && <Carried />}
      <CopiedTag />
      <PasteChip />
    </>,
    document.querySelector('.stage') ?? document.body,
  );
}

function Carried() {
  const { held, over, no, live, phase, home } = useDrag();
  const smooth = useSmooth();
  const pill = useRef<HTMLDivElement>(null);
  const cord = useRef<SVGPathElement>(null);
  const tip = useRef<SVGCircleElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const [teach] = useState(() => timesDropped() < 4);
  const latest = useRef({ smooth });
  latest.current = { smooth };

  useLayoutEffect(() => {
    const el = pill.current!;
    const s = currentScale();
    const from = useDrag.getState().home!;
    const start = { x: (from.left + from.width / 2) / s, y: (from.top + from.height / 2) / s };
    let [x, y, vx, vy, tilt, vt, size, vs] = [start.x, start.y, 0, 0, 0, 0, latest.current.smooth ? 0.9 : 1, 0];
    let last = performance.now();
    let ended = 0;
    let frame = 0;
    const center = (r: DOMRect) => ({ x: (r.left + r.width / 2) / s, y: (r.top + r.height / 2) / s });
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const d = useDrag.getState();
      if (!d.held) return;
      const { smooth } = latest.current;
      if (d.phase !== 'carry' && !ended) ended = now;
      const free = { x: pointer.x / s, y: pointer.y / s - 24 };
      // It settles onto a box. Over a page of writing it stays by the pointer, and a caret shows the spot.
      const dock = d.over && d.over.el.isConnected ? (d.over.page ? (d.over.page === true ? free : center(d.over.page)) : center(d.over.el.getBoundingClientRect())) : null;
      const docked = !!dock && !d.over!.page && d.phase !== 'back';
      const to = d.phase === 'back' ? start : d.phase === 'land' ? (dock ?? free) : docked ? dock : free;
      const big = d.phase === 'land' ? 0.6 : docked ? Math.min(1, (d.over!.el.getBoundingClientRect().height / s / el.offsetHeight) * 0.94) : d.phase === 'back' ? 0.9 : 1.04;
      if (smooth) {
        // Small steps, so a slow frame can't throw it across the desk.
        for (let left = dt; left > 0; left -= 0.008) {
          const h = Math.min(0.008, left);
          [x, vx] = spring(x, vx, to.x, docked ? 620 : 900, docked ? 38 : 46, h);
          [y, vy] = spring(y, vy, to.y, docked ? 620 : 900, docked ? 38 : 46, h);
          [tilt, vt] = spring(tilt, vt, docked || d.phase !== 'carry' ? 0 : Math.max(-9, Math.min(9, vx * 0.011)), 320, 20, h);
          [size, vs] = spring(size, vs, big, 520, 30, h);
        }
      } else [x, y, tilt, size] = [to.x, to.y, 0, docked ? big : 1];
      let see = 1;
      if (ended) {
        const t = now - ended;
        const home = d.phase === 'back';
        see = home ? Math.min(1, Math.max(0, (BACK_MS - t) / 140)) : 1 - t / LAND_MS;
        if (!smooth || t > (home ? BACK_MS : LAND_MS)) return settled();
      }
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${tilt.toFixed(2)}deg) scale(${size.toFixed(3)})`;
      el.style.opacity = String(Math.max(0, see));
      if (note.current) {
        // The hint stays on screen when the value is near an edge.
        const half = note.current.offsetWidth / 2 + 6;
        const w = window.innerWidth / s;
        note.current.style.translate = `${(Math.max(half, Math.min(x, w - half)) - x).toFixed(0)}px 0`;
      }
      if (cord.current) {
        cord.current.setAttribute('d', cordPath(start, { x, y }).d);
        tip.current?.setAttribute('cx', x.toFixed(1));
        tip.current?.setAttribute('cy', y.toFixed(1));
      }
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!held || !home) return null;
  const s = currentScale();
  const tied = live && !!held.sent?.follows && phase !== 'back' && !no;
  const say = over?.say ?? held.say;
  const hint = phase !== 'carry' ? '' : no ? `${held.say} doesn’t go in ${no}` : tied && over ? (over.links ? 'Let go to link it' : 'This one only takes a copy') : !teach || (tied && !over) ? '' : !over ? 'Drop it in any box' : over.links ? 'Hold Shift to keep it linked' : '';
  const bar = over?.page && over.page !== true && phase === 'carry' ? over.page : null;
  return (
    <div className={`grab-layer ${smooth ? 'is-smooth' : ''}`} aria-hidden="true">
      {tied && (
        <svg className="grab-cord">
          <path ref={cord} className="link-cord-line" />
          <circle className="link-cord-end" cx={(home.left + home.width / 2) / s} cy={(home.top + home.height / 2) / s} r={3.5} />
          <circle ref={tip} className="link-cord-end" r={3.5} />
        </svg>
      )}
      {bar && <span className="grab-caret" style={{ left: bar.left / s, top: bar.top / s, height: bar.height / s }} />}
      <div ref={pill} className={`grab-pill ${over ? 'is-over' : ''} ${no ? 'is-no' : ''}`}>
        <span className="grab-pill-what">
          {tied && <Link2 size={13} />}
          {held.name && <span className="grab-pill-name">{held.name}</span>}
          {/^[−-]?[\d.]/.test(say) ? <RollingValue text={say.replace(/^-/, '−')} markup={`"${say.replace(/"/g, '')}"`} intro={false} /> : <span className="grab-pill-text">{say}</span>}
        </span>
        {hint && <span ref={note} className="grab-pill-hint">{hint}</span>}
      </div>
    </div>
  );
}
