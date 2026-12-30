/**
 * Opens the sandbox's session (physics/sandbox/session.ts) for as long as its
 * window is open: loads the physics, runs the clock (it waits while the window
 * is put away or out of sight), and saves this moment every couple of seconds,
 * when time is frozen, and when the window closes.
 *
 * The saved data is read once. After that the session is what's true, and the
 * window's data only follows it, so saving never restarts anything.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { EMPTY_SETUP, type Setup } from '../../../physics/sandbox/model';
import { setupFromData } from '../../../physics/sandbox/presets';
import { SandboxSession, intoRoom } from '../../../physics/sandbox/session';
import type { Planck } from '../../../physics/sandbox/world';
import { onSandboxSave } from '../../../state/sandboxSave';
import { useWorkspace } from '../../../state/store';
import type { Camera } from './camera';

let planck: Planck | null = null;
let loading: Promise<Planck> | null = null;
/** Planck is only fetched when the sandbox opens. */
export function loadPlanck(): Promise<Planck> {
  if (planck) return Promise.resolve(planck);
  loading ??= import('planck').then((m) => (planck = m as unknown as Planck));
  return loading;
}

const SAVE_MS = 2000;

const dataOf = (winId: string) => useWorkspace.getState().windows[winId]?.data as Record<string, unknown> | undefined;

/** What's saved, or a new sandbox: an empty Room, running. */
function savedSetup(d: Record<string, unknown> | undefined): Setup {
  if (!d?.setup && !d?.scene) return { ...EMPTY_SETUP, world: { ...EMPTY_SETUP.world, map: 'room' } };
  const s = intoRoom(setupFromData(d));
  // Left on the Moon or in Space, from when those were maps: back to Earth's gravity.
  const was = (d.setup as { world?: { map?: string } } | undefined)?.world?.map;
  return was === 'moon' || was === 'space' ? { ...s, world: { ...s.world, g: EMPTY_SETUP.world.g } } : s;
}
const readCam = (v: unknown): Camera | null => {
  const c = v as Camera | null;
  return c && [c.cx, c.cy, c.scale].every(Number.isFinite) && c.scale > 0 ? { cx: c.cx, cy: c.cy, scale: c.scale } : null;
};

export function useSandbox(winId: string, root: RefObject<HTMLElement>) {
  const [session, setSession] = useState<SandboxSession | null>(null);
  const [failed, setFailed] = useState(false);
  const [, setTick] = useState(0);
  const redraw = useCallback(() => setTick((n) => n + 1), []);
  const cam = useRef<Camera | null>(readCam(dataOf(winId)?.cam));
  const camMoved = useRef(false);

  useEffect(() => {
    let s: SandboxSession | null = null;
    let gone = false;
    const save = () => {
      if (!s || s.closed || !(s.dirty || camMoved.current) || !dataOf(winId)) return;
      camMoved.current = false;
      useWorkspace.getState().updateData(winId, { ...s.save(), cam: cam.current, scene: undefined, params: undefined }, { record: false });
    };
    loadPlanck().then(
      (P) => {
        if (gone) return;
        const d = dataOf(winId);
        s = new SandboxSession(P, { setup: savedSetup(d), frozen: d?.frozen === true, t: typeof d?.t === 'number' && d.t > 0 ? d.t : 0 }, `win:${winId}`);
        s.onChange = redraw;
        s.onFreeze = save;
        setSession(s);
      },
      () => {
        loading = null;
        if (!gone) setFailed(true);
      },
    );
    const stopSaving = onSandboxSave(save);
    const every = window.setInterval(save, SAVE_MS);
    window.addEventListener('pagehide', save);
    return () => {
      gone = true;
      save();
      stopSaving();
      window.clearInterval(every);
      window.removeEventListener('pagehide', save);
      s?.dispose();
      setSession(null);
    };
  }, [winId, redraw]);

  useEffect(() => {
    if (!session) return;
    let last = performance.now();
    let id = 0;
    const go = (now: number) => {
      if (session.advance((now - last) / 1000)) redraw();
      last = now;
      id = requestAnimationFrame(go);
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(id);
      last = performance.now();
      if (e.isIntersecting) id = requestAnimationFrame(go);
    });
    if (root.current) seen.observe(root.current);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(id);
    };
  }, [session, redraw, root]);

  // Laws rewritten in a Formula window (links/sandboxLaws.ts) take over from this moment.
  const laws = useWorkspace((s) => JSON.stringify((s.windows[winId]?.data.setup as Setup | undefined)?.laws ?? {}));
  useEffect(() => {
    if (session && laws !== JSON.stringify(session.world.setup.laws ?? {})) session.world.setLaws(JSON.parse(laws));
  }, [session, laws]);

  const setCam = useCallback(
    (c: Camera) => {
      cam.current = c;
      camMoved.current = true;
      redraw();
    },
    [redraw],
  );
  return { session, failed, redraw, cam: cam.current, setCam };
}
