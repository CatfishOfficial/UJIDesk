import { useEffect, useState, type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { WindowType } from '../state/types';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { TOOLS } from '../data/tools';
import { TOOL_ICONS } from '../components/ui/icons';
import { ContextMenu, MenuItem, MenuLabel, MenuSeparator } from '../components/ui/ContextMenu';
import { useFeed } from './feed';
import { linkWindows } from './links';
import { linkFlow } from './fx';
import { goesWith } from './ports';
import { thingsIn } from './offers';
import type { FillPlan } from './fill';

const StickyIcon = TOOL_ICONS.sticky;

/** How a window's answer would fill each of these tools. Tools that nothing clearly fits aren't in it. */
export async function plansFor(from: string, types: WindowType[]): Promise<Partial<Record<WindowType, FillPlan>>> {
  const feed = useFeed.getState().feeds[from];
  if (!feed || !types.length) return {};
  const { planFill } = await import('./fill');
  const win = useWorkspace.getState().windows[from];
  const fromType = win?.type;
  const scenePlan = async (): Promise<FillPlan | null> => {
    const { sceneFrom } = await import('../physics/sandbox/scene');
    const solved = win?.data.solved as Record<string, string> | null | undefined;
    const scene = solved ? sceneFrom(win.type, solved, feed.quantities) : null;
    if (!scene) return null;
    return scene === 'big' ? { inputs: {}, fills: {}, says: 'too big for the Room', no: true } : { inputs: {}, fills: {}, says: scene.says, data: { bring: from } };
  };
  const offers = feed.quantities.map((q) => ({ ...q, from, title: feed.title }));
  const plans = await Promise.all(types.map((t) => (t === 'simulation' ? scenePlan() : planFill(t, from, offers, thingsIn(feed), fromType)).catch(() => null)));
  return Object.fromEntries(types.flatMap((t, i) => (plans[i] ? [[t, plans[i]]] : [])));
}

/** The tools that would get something: filled in, or at least offered as a chip. The rest would open empty. */
export async function usefulFor(from: string, types: WindowType[]): Promise<WindowType[]> {
  const feed = useFeed.getState().feeds[from];
  if (!feed) return types;
  const { hasUseFor } = await import('./fill');
  const type = useWorkspace.getState().windows[from]?.type;
  const offers = feed.quantities.map((q) => ({ ...q, from, title: feed.title }));
  // The Physics Sandbox is only in the list when there's a scene. One that can't be checked stays.
  const useful = await Promise.all(types.map((t) => t === 'simulation' || hasUseFor(t, from, offers, thingsIn(feed), type).catch(() => true)));
  return types.filter((_, i) => useful[i]);
}

/** How long a click waits to find out which tools to list. After that they all are. */
const WAIT = 600;

/** An element picked in the table, or an atom other than the one it starts with: not work, but not ours to change either. */
const isLookingAt = (d: Record<string, unknown>) => !!d.q || (Array.isArray(d.selected) && d.selected.length > 0) || (typeof d.z === 'number' && (d.z !== 6 || !!d.charge));

/**
 * Opens a tool linked to this window with what fits already filled in, for the
 * student to check and solve. An empty window of that tool is used if there is
 * one. A window with work in it never is.
 */
export function openIn(from: string, type: WindowType, plan?: FillPlan) {
  const ws = useWorkspace.getState();
  if (type === 'simulation') {
    // There's one sandbox. It brings the scene in itself, beside what's there (Sandbox.tsx).
    const id = ws.openWindow(type, { near: from });
    if (plan?.data) ws.updateData(id, plan.data, { record: false });
    linkWindows(from, id);
    useUI.getState().pulseWindow(id);
    linkFlow(from, id);
    return id;
  }
  const data: Record<string, unknown> = plan?.data ? { ...TOOLS[type].initialData(), ...plan.data } : plan ? { inputs: { ...(TOOLS[type].initialData().inputs as object | undefined), ...plan.inputs }, fills: plan.fills } : {};
  const empty = Object.values(ws.windows)
    .filter((w) => w.type === type && w.id !== from && !TOOLS[type].hasContent(w.data) && !(plan?.data && isLookingAt(w.data)))
    .sort((a, b) => b.z - a.z)[0];
  let id: string;
  if (empty) {
    id = empty.id;
    if (empty.minimized) ws.restore(id);
    if (plan) ws.updateData(id, data, { merge: false });
    ws.focusWindow(id);
    linkWindows(from, id);
  } else {
    id = ws.openWindow(type, { near: from, data });
    // Undoing takes the new window away, and its link goes with it.
    linkWindows(from, id, { record: false });
  }
  useUI.getState().setFocused(id);
  useUI.getState().pulseWindow(id);
  linkFlow(from, id);
  return id;
}

/** "Use this in…": the tools that go well with this one, and what each would be filled with. */
export function UseIn({ winId, type, look = 'tool', note }: { winId: string; type: WindowType; look?: 'tool' | 'button'; /** What a sticky note of the answer says. */ note?: string }): ReactNode {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [plans, setPlans] = useState<Partial<Record<WindowType, FillPlan>>>({});
  const [listed, setListed] = useState<WindowType[]>([]);
  const solved = useWorkspace((s) => s.windows[winId]?.data.solved);
  const types = goesWith(type, solved);
  // Worked out when the menu opens, not on every solve.
  useEffect(() => {
    if (!menu) return;
    let live = true;
    void plansFor(winId, types).then((p) => live && setPlans(p));
    return () => {
      live = false;
    };
  }, [menu, winId, type]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!types.length && !note) return null;
  return (
    <>
      <button
        type="button"
        className={look === 'tool' ? `btn btn-quiet btn-sm ${menu ? 'is-on' : ''}` : 'btn'}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // Settled before it opens, so nothing moves under the pointer.
          const late = new Promise<WindowType[]>((done) => window.setTimeout(() => done(types), WAIT));
          void Promise.race([usefulFor(winId, types).catch(() => types), late]).then((useful) => {
            setListed(useful.length || note ? useful : types);
            setMenu({ x: r.left, y: r.bottom + 4 });
          });
        }}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        aria-label="Use this in another tool"
        title="Use this in another tool"
      >
        <ArrowUpRight size={14} />
        {look === 'tool' ? <span className="rt-label">Use in…</span> : 'Use this in…'}
      </button>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} label="Use this in" onClose={() => setMenu(null)}>
          <MenuLabel>Use this in</MenuLabel>
          <PartnerItems
            types={listed}
            plans={plans}
            onPick={(t) => {
              setMenu(null);
              // Clicked before the plans were ready: wait for this one.
              if (plans[t]) openIn(winId, t, plans[t]);
              else void plansFor(winId, [t]).then((p) => !p[t]?.no && openIn(winId, t, p[t]));
            }}
          />
          {note && listed.length > 0 && <MenuSeparator />}
          {note && (
            <MenuItem
              icon={<StickyIcon size={14} />}
              hint="just the answer"
              onSelect={() => {
                setMenu(null);
                // A note to keep, not a link: it stays the same when the solver moves on.
                const id = useWorkspace.getState().openWindow('sticky', { near: winId, data: { text: note } });
                useUI.getState().pulseWindow(id);
              }}
            >
              Sticky note
            </MenuItem>
          )}
        </ContextMenu>
      )}
    </>
  );
}

export function PartnerItems({ types, plans, onPick }: { types: WindowType[]; plans: Partial<Record<WindowType, FillPlan>>; onPick: (t: WindowType) => void }) {
  return (
    <>
      {types.map((t) => {
        const I = TOOL_ICONS[t];
        return (
          <MenuItem key={t} icon={<I size={14} />} hint={plans[t]?.says} disabled={plans[t]?.no} onSelect={() => onPick(t)}>
            {TOOLS[t].title}
          </MenuItem>
        );
      })}
    </>
  );
}
