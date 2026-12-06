import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fishLayers, type FishDef } from '../../data/fish';
import { pixelRects } from '../../data/pixel';
import { currentScale } from '../../state/scale';

/** "PASS" in a 3×5 pixel font, burned into the wood. */
const LETTERS: Record<string, string[]> = {
  P: ['ddd', 'd.d', 'ddd', 'd..', 'd..'],
  A: ['.d.', 'd.d', 'ddd', 'd.d', 'd.d'],
  S: ['ddd', 'd..', 'ddd', '..d', 'ddd'],
};
/** The giant wooden hall pass (the block-of-wood kind, bigger than the fish), with a hole for its cord. */
const PASS = (() => {
  const w = 24;
  const rows = Array.from({ length: 10 }, (_, y) =>
    Array.from({ length: w }, (_, x): string => {
      const edge = y === 0 || y === 9 || x === 0 || x === w - 1;
      const corner = (y === 0 || y === 9) && (x === 0 || x === w - 1);
      return corner ? '.' : edge ? 'w' : y === 1 ? 'L' : 'W';
    }),
  );
  [...'PASS'].forEach((ch, i) => LETTERS[ch].forEach((line, dy) => [...line].forEach((c, dx) => c === 'd' && (rows[3 + dy][3 + i * 4 + dx] = 'd'))));
  rows[4][20] = 'o';
  rows[5][20] = 'o';
  return rows.map((r) => r.join(''));
})();
const PASS_PAL = { w: '#7d4a1c', W: '#c9934f', L: '#e0b273', d: '#5a3414', o: '#2a2932' };
/** The fish sits after the pass and a short cord. */
const FISH_X = 27;
const SPRITE_W = FISH_X + 20;

/** Desk pixels per second while wandering, and while racing back. */
const STROLL = 70;
const PANIC = 520;

type Pt = { x: number; y: number };

/**
 * The Hall Pass Fish, out of the bowl: it wanders across the desk (over the
 * windows, under the backpack) dragging its pass, then swims back. Click it
 * while it's out and it panics and races home. Positions are logical desk
 * pixels, so it lines up at any text size.
 */
export function HallPassRoam({ fish, bowl, onBack }: { fish: FishDef; bowl: HTMLElement; onBack: (caught: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const [panicking, setPanicking] = useState(false);
  const layers = fishLayers(fish, { ox: FISH_X });
  const scale = currentScale();
  const r = bowl.getBoundingClientRect();
  // Same size as in the bowl: the bowl is 80 fish-pixels wide.
  const unit = r.width / scale / 80;
  const w = SPRITE_W * unit;
  const h = 15 * unit;
  const home = useRef<Pt>({ x: (r.left + r.width / 2) / scale - w / 2, y: (r.top + r.height * 0.35) / scale - h / 2 });

  const run = (points: Pt[], speed: number, done: () => void) => {
    const el = ref.current;
    if (!el) return;
    // Facing follows each leg; it turns instantly at the corners.
    const legs = points.slice(1).map((p, i) => ({ from: points[i], to: p, ms: (Math.hypot(p.x - points[i].x, p.y - points[i].y) / speed) * 1000 }));
    const total = legs.reduce((n, l) => n + l.ms, 0) || 1;
    const frames: Keyframe[] = [];
    let t = 0;
    for (const l of legs) {
      const face = l.to.x < l.from.x ? -1 : 1;
      frames.push({ offset: t / total, transform: `translate(${l.from.x}px, ${l.from.y}px) scaleX(${face})` });
      t += l.ms;
      frames.push({ offset: Math.max(0, t / total - 0.0001), transform: `translate(${l.to.x}px, ${l.to.y}px) scaleX(${face})` });
    }
    frames[frames.length - 1].offset = 1;
    anim.current?.cancel();
    const a = el.animate(frames, { duration: total, fill: 'forwards', easing: 'linear' });
    anim.current = a;
    a.onfinish = done;
  };

  // Before the first paint, so it never flashes in the corner.
  useLayoutEffect(() => {
    const vw = window.innerWidth / scale;
    const vh = window.innerHeight / scale;
    const spot = () => ({ x: 40 + Math.random() * Math.max(0, vw - w - 80), y: 60 + Math.random() * Math.max(0, vh - h - 140) });
    run([home.current, spot(), spot(), spot(), home.current], STROLL, () => onBack(false));
    return () => anim.current?.cancel();
    // One trip per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const panic = () => {
    const el = ref.current;
    if (!el || panicking) return;
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    setPanicking(true);
    run([{ x: m.e, y: m.f }, home.current], PANIC, () => onBack(true));
  };

  return createPortal(
    <div ref={ref} className="hallpass-roam" style={{ width: w, height: h }}>
      <button type="button" className="hallpass-hit" onClick={panic} aria-label={`${fish.name}, out on the desk with its hall pass. Click to send it back.`}>
        <svg viewBox={`0 0 ${SPRITE_W} 15`} width={w} height={h} shapeRendering="crispEdges" className="pixel" aria-hidden="true">
          {pixelRects(PASS, PASS_PAL, 0, 3)}
          <polyline points={`21,8 25,9.5 ${FISH_X + 2},8.5`} fill="none" stroke="#2a2932" strokeWidth={0.6} />
          <g className="is-animated">
            <g>{layers.body}</g>
            <g className="fish-tail-a">{layers.tailA}</g>
            <g className="fish-tail-b">{layers.tailB}</g>
            <g className="fish-blink">{layers.blink}</g>
          </g>
        </svg>
      </button>
      {panicking && <span className="hallpass-alarm">!</span>}
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}
