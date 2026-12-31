import { useEffect, useRef } from 'react';
import { NOWHERE, seeded, type Pointer, type SceneColors } from './kit';
import { SCENES, type SceneId } from './index';
import { reefFish } from './fish';
import { useWorkspace } from '../../state/store';

/** The reef's fish are the ones this student has caught; nothing else needs more than its colours. */
const useCaught = (id: SceneId) => useWorkspace((s) => (id === 'reef' ? s.progress.fishOwned.join() : ''));
const extraFor = (caught: string) => ({ fish: reefFish(caught.split(',').filter(Boolean)) });

/** How long each scene has been playing. Kept here so a change of colours or size carries on from the same moment. */
const played = new Map<SceneId, number>();

/** A drawn background, filling its box. It only draws while the page is on screen. */
export default function SceneView({ id, colors, still = false }: { id: SceneId; colors: SceneColors; still?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(colors);
  const caught = useCaught(id);
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const g = canvas?.getContext('2d');
    if (!canvas || !host || !g) return;
    const scene = SCENES[id];
    let frame: ReturnType<typeof scene.setup> | null = null;
    let raf = 0;
    let last = 0;
    let shown = still ? 0 : (played.get(id) ?? 0);
    const pointer: Pointer = { ...NOWHERE };
    const at = scene.still ?? 6;
    const make = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      const [cols, rows] = [Math.ceil(w / scene.unit), Math.ceil(h / scene.unit)];
      const k = scene.glide ? scene.unit : 1;
      canvas.width = cols * k;
      canvas.height = rows * k;
      canvas.style.width = `${cols * scene.unit}px`;
      canvas.style.height = `${rows * scene.unit}px`;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.imageSmoothingEnabled = false;
      frame = scene.setup(cols, rows, JSON.parse(key) as SceneColors, seeded(11), extraFor(caught));
      frame(g, at + shown, pointer);
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / scene.fps - 4) return;
      // Coming back to the tab carries on from where it was.
      shown += Math.min(0.1, (now - last) / 1000 || 0);
      last = now;
      played.set(id, shown);
      frame?.(g, at + shown, pointer);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = canvas.getBoundingClientRect();
      // Only over the open desk: a window in front hides it anyway.
      const open = !(e.target as Element | null)?.closest?.('.win, .bare, .backpack-panel');
      pointer.held = e.buttons > 0;
      pointer.x = open ? (e.clientX - r.left) / scene.unit : NOWHERE.x;
      pointer.y = open ? (e.clientY - r.top) / scene.unit : NOWHERE.y;
    };
    const away = () => Object.assign(pointer, NOWHERE);
    let wait = 0;
    let size = '';
    const ro = new ResizeObserver(() => {
      const now = `${host.clientWidth}x${host.clientHeight}`;
      if (now === size) return;
      window.clearTimeout(wait);
      wait = window.setTimeout(() => { size = now; make(); }, size ? 160 : 0);
    });
    ro.observe(host);
    if (!still) {
      raf = requestAnimationFrame(tick);
      window.addEventListener('pointermove', move, { passive: true });
      document.addEventListener('pointerleave', away);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(wait);
      ro.disconnect();
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', away);
    };
  }, [id, key, still, caught]);
  return <canvas ref={ref} style={{ position: 'absolute', left: 0, top: 0, imageRendering: SCENES[id].unit > 1 ? 'pixelated' : 'auto' }} />;
}

const painted = new Map<string, string>();

/** One still of a scene, small, for the cards in Customize. */
export function SceneThumb({ id, colors }: { id: SceneId; colors: SceneColors }) {
  const ref = useRef<HTMLSpanElement>(null);
  const caught = useCaught(id);
  const key = JSON.stringify([id, colors, caught]);
  useEffect(() => {
    let off = false;
    const show = (url: string) => { if (ref.current) ref.current.style.backgroundImage = `url(${url})`; };
    const had = painted.get(key);
    if (had) { show(had); return; }
    // One at a time, between frames, so the page opens right away.
    const job = window.setTimeout(() => {
      if (off) return;
      const scene = SCENES[id];
      const c = document.createElement('canvas');
      // Smooth drawings are made at a small screen's size; pixel art at a quarter of one.
      const [w, h] = scene.unit > 1 ? [256, 160] : [768, 480];
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      if (!g) return;
      g.imageSmoothingEnabled = scene.unit === 1;
      scene.setup(w, h, colors, seeded(11), extraFor(caught))(g, scene.still ?? 6, NOWHERE);
      const url = c.toDataURL();
      painted.set(key, url);
      show(url);
    }, 40 + Object.keys(SCENES).indexOf(id) * 25);
    return () => { off = true; window.clearTimeout(job); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <span ref={ref} className={`cz-thumb-art ${SCENES[id].unit > 1 ? 'is-pixels' : ''}`} />;
}
