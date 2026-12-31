import { useEffect, useState, type ReactNode } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import type { WindowType } from '../state/types';
import { SOLVER_TYPES, useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { TOOLS } from '../data/tools';
import { TOOL_ICONS } from '../components/ui/icons';
import { ContextMenu, MenuItem, MenuLabel, MenuSeparator } from '../components/ui/ContextMenu';
import { useFeed } from './feed';
import { linkWindows } from './links';
import { linkFlow } from './fx';
import { canLink, goesWith } from './ports';
import { thingsIn } from './offers';
import type { FillPlan } from './fill';
import { canSolve } from '../state/peek';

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
  await Promise.all(types.map((t, i) => readyToSolve(t, plans[i])));
  return Object.fromEntries(types.flatMap((t, i) => (plans[i] ? [[t, plans[i]]] : [])));
}

/** Notes on a plan whether it leaves nothing to type. */
async function readyToSolve(type: WindowType, plan: FillPlan | null) {
  if (plan?.full === 1 && !plan.data) plan.ready = await canSolve(type, plan.inputs);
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

/** Every other solver this window's answer fits in, for "More that fit". */
async function moreFor(from: string, listed: WindowType[]): Promise<{ type: WindowType; plan: FillPlan }[]> {
  const feed = useFeed.getState().feeds[from];
  const type = useWorkspace.getState().windows[from]?.type;
  if (!feed || !type) return [];
  const { alsoFits } = await import('./fill');
  const offers = feed.quantities.map((q) => ({ ...q, from, title: feed.title }));
  const found = await alsoFits(from, offers, thingsIn(feed), type, SOLVER_TYPES.filter((t) => t !== type && !listed.includes(t) && canLink(type, t)));
  await Promise.all(found.map((f) => readyToSolve(f.type, f.plan)));
  return found;
}

/** How long a click waits to find out which tools to list. After that they all are. */
const WAIT = 600;

/** An element picked in the table, or an atom other than the one it starts with: not work, but not ours to change either. */
const isLookingAt = (d: Record<string, unknown>) => !!d.q || (Array.isArray(d.selected) && d.selected.length > 0) || (typeof d.z === 'number' && (d.z !== 6 || !!d.charge));

/**
 * Opens a tool linked to this window with what fits already filled in, for the
 * student to check and solve. When that's the whole problem, Cheat mode solves
 * it right away. An empty window of that tool is used if there is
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
  const data: Record<string, unknown> = plan?.data ? { ...TOOLS[type].initialData(), ...plan.data } : plan ? { inputs: { ...(TOOLS[type].initialData().inputs as object | undefined), ...plan.inputs }, fills: plan.fills, ...(plan.ready && ws.mode === 'cheat' ? { autoSolve: true } : {}) } : {};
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
  const [more, setMore] = useState<'ask' | 'looking' | WindowType[]>('ask');
  const solved = useWorkspace((s) => s.windows[winId]?.data.solved);
  const types = goesWith(type, solved);
  // Worked out when the menu opens, not on every solve.
  useEffect(() => {
    if (!menu) return;
    let live = true;
    void plansFor(winId, types).then((p) => live && setPlans((old) => ({ ...old, ...p })));
    return () => {
      live = false;
    };
  }, [menu, winId, type]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!types.length && !note) return null;
  const lookFurther = (shown: WindowType[]) => {
    setMore('looking');
    void moreFor(winId, shown).then(
      (found) => {
        setPlans((p) => ({ ...p, ...Object.fromEntries(found.map((f) => [f.type, f.plan])) }));
        setMore(found.map((f) => f.type));
      },
      () => setMore([]),
    );
  };
  const choose = (t: WindowType) => {
    setMenu(null);
    // Clicked before the plans were ready: wait for this one.
    if (plans[t]) openIn(winId, t, plans[t]);
    else void plansFor(winId, [t]).then((p) => !p[t]?.no && openIn(winId, t, p[t]));
  };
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
            setPlans({});
            setListed(useful);
            setMenu({ x: r.left, y: r.bottom + 4 });
            // None of its usual partners can take this one: go straight to whatever can.
            if (useful.length) setMore('ask');
            else lookFurther(useful);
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
          <PartnerItems types={listed} plans={plans} onPick={choose} />
          {more === 'ask' ? (
            <MenuItem icon={<Plus size={14} />} onSelect={() => lookFurther(listed)}>
              More that fit
            </MenuItem>
          ) : more === 'looking' ? (
            <MenuItem disabled>Looking through every tool…</MenuItem>
          ) : more.length ? (
            <>
              {listed.length > 0 && <MenuLabel>Fits these too</MenuLabel>}
              <PartnerItems types={more} plans={plans} onPick={choose} />
            </>
          ) : (
            <MenuItem disabled>{listed.length ? 'Nothing else fits this one' : 'No other tool takes this answer'}</MenuItem>
          )}
          {note && <MenuSeparator />}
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
