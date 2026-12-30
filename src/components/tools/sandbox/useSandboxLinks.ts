/** The sandbox's links: sharing what it reads, and the scenes linked solvers have for it. */
import { useEffect, useMemo, useRef } from 'react';
import { sceneFrom, type Scene } from '../../../physics/sandbox/scene';
import type { SandboxSession } from '../../../physics/sandbox/session';
import { sameFeed, useFeed } from '../../../links/feed';
import { useSourcesOf } from '../../../links/links';
import { sandboxFeed } from '../../../links/sandboxFeed';
import { hasScene } from '../../../links/scenes';
import type { Feed } from '../../../links/types';
import { useWorkspace } from '../../../state/store';

/** How often readings go out while time runs, ms. */
const EVERY = 1000;

/** Shares the probes', gates' and stopwatch's readings, only while something's linked to hear them. */
export function useShareReadings(winId: string, session: SandboxSession | null, frozen: boolean, watch: number | null) {
  const linked = useSourcesOf(winId).length > 0;
  const stopped = useRef(watch);
  stopped.current = watch;
  const sent = useRef<Omit<Feed, 'at'>>();
  useEffect(() => {
    if (!session || !linked) return;
    const send = () => {
      if (session.closed) return;
      const f = sandboxFeed({ setup: session.setup, frozen: session.frozen, readings: session.readings, gates: session.gates, reading: (id) => session.reading(id), watch: stopped.current });
      if (sameFeed(sent.current, f)) return;
      sent.current = f;
      useFeed.getState().publish(winId, f);
    };
    send();
    const id = window.setInterval(send, EVERY);
    return () => window.clearInterval(id);
  }, [winId, session, linked, frozen, watch]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);
}

export interface SceneFrom {
  from: string;
  title: string;
  scene: Scene;
}

/** The scene for a linked solver's answer, if it has one that fits. */
export function sceneOf(from: string): SceneFrom | null {
  const w = useWorkspace.getState().windows[from];
  const feed = useFeed.getState().feeds[from];
  if (!w || !feed || !hasScene(w.type, w.data.solved)) return null;
  const scene = sceneFrom(w.type, w.data.solved as Record<string, string>, feed.quantities);
  return scene && scene !== 'big' ? { from, title: feed.title, scene } : null;
}

/** Scenes from linked solvers that aren't in the sandbox yet. */
export function useLinkedScenes(winId: string, empty: boolean): SceneFrom[] {
  const partners = useSourcesOf(winId);
  const feeds = useFeed((s) => s.feeds);
  const brought = useWorkspace((s) => s.windows[winId]?.data.brought as Record<string, string> | undefined);
  const all = useMemo(() => partners.flatMap((p) => sceneOf(p) ?? []), [partners, feeds]); // eslint-disable-line react-hooks/exhaustive-deps
  return empty ? all : all.filter((s) => brought?.[s.from] !== s.scene.sig);
}
