import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Link2, Plus, Tag, Unlink } from 'lucide-react';
import type { Win, WindowType } from '../state/types';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { TOOLS } from '../data/tools';
import { TOOL_ICONS } from '../components/ui/icons';
import { ContextMenu, MenuItem, MenuLabel, MenuSeparator } from '../components/ui/ContextMenu';
import { windowLabel } from '../components/windows/windowLabel';
import { canLink, goesWith, hasPartners, partnersToOpen } from './ports';
import { PartnerItems, plansFor, openIn } from './UseIn';
import type { FillPlan } from './fill';
import { isForOneValue, linkWindows, unlinkWindows, useLinksOf } from './links';
import { toDesk, useLinkDrag } from './drag';
import { useFeed } from './feed';
import { showValue } from './quantities';
import type { Fills, Quantity } from './types';
import { cleanNick, nickOf, setNick } from './nick';

const NEW_LABEL: Partial<Record<WindowType, string>> = {
  graph: 'New graph',
  calculator: 'New calculator',
  formula: 'New formula sheet',
};

/**
 * The chain in a window's title bar. Drag it onto another window to link the
 * two, or click it for a menu of windows it can link to.
 */
export function LinkButton({ win, name }: { win: Win; name: string }) {
  const partners = useLinksOf(win.id);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const press = useRef<{ px: number; py: number; moved: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const drag = useLinkDrag((s) => s.set);

  // What its answer would fill in the tools it goes well with, worked out when the menu opens.
  const pairs = hasPartners(win.type) ? goesWith(win.type, win.data.solved) : [];
  const [plans, setPlans] = useState<Partial<Record<WindowType, FillPlan>>>({});
  useEffect(() => {
    if (!menu || !pairs.length) return;
    let live = true;
    void plansFor(win.id, pairs).then((p) => live && setPlans(p));
    return () => {
      live = false;
    };
  }, [menu, win.id, win.type]); // eslint-disable-line react-hooks/exhaustive-deps

  const openMenu = () => {
    const r = btn.current?.getBoundingClientRect();
    setNaming(null);
    if (r) setMenu({ x: r.left, y: r.bottom + 4 });
  };

  const hit = (cx: number, cy: number): string | null => {
    for (const el of document.elementsFromPoint(cx, cy)) {
      const w = (el as HTMLElement).closest?.('.window-layer > [data-window-id]') as HTMLElement | null;
      if (!w) continue;
      const id = w.dataset.windowId!;
      if (id === win.id) return null;
      return useLinkDrag.getState().candidates.includes(id) ? id : null;
    }
    return null;
  };

  const down = (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { px: e.clientX, py: e.clientY, moved: false };
  };

  const move = (e: RPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p) return;
    if (!p.moved) {
      if (Math.hypot(e.clientX - p.px, e.clientY - p.py) < 6) return;
      p.moved = true;
      const ws = useWorkspace.getState().windows;
      const candidates = Object.values(ws)
        .filter((w) => w.id !== win.id && !w.minimized && canLink(win.type, w.type))
        .map((w) => w.id);
      drag({ from: win.id, candidates, over: null, ...toDesk(e.clientX, e.clientY) });
      document.documentElement.classList.add('is-linking');
    }
    drag({ ...toDesk(e.clientX, e.clientY), over: hit(e.clientX, e.clientY) });
  };

  const up = () => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    if (!p.moved) {
      openMenu();
      return;
    }
    const { over } = useLinkDrag.getState();
    drag({ from: null, over: null, candidates: [] });
    document.documentElement.classList.remove('is-linking');
    if (over) link(over);
  };

  const cancel = () => {
    press.current = null;
    drag({ from: null, over: null, candidates: [] });
    document.documentElement.classList.remove('is-linking');
  };

  const link = (to: string) => {
    if (linkWindows(win.id, to)) {
      const other = useWorkspace.getState().windows[to];
      useUI.getState().pulseWindow(to);
      if (other) useUI.getState().toast(`Linked ${name} with ${windowLabel(other)}.`);
    }
  };

  const openLinked = (type: WindowType) => {
    const id = useWorkspace.getState().openWindow(type, { near: win.id, focus: false });
    linkWindows(win.id, id);
    useUI.getState().setFocused(win.id);
    useUI.getState().pulseWindow(id);
  };

  const ws = useWorkspace.getState().windows;
  const others = menu
    ? Object.values(ws)
        .filter((w) => w.id !== win.id && canLink(win.type, w.type) && (!partners.includes(w.id) || isForOneValue(win.id, w.id, ws)))
        .sort((a, b) => b.z - a.z)
    : [];
  const linked = partners.length;
  const icon = (t: WindowType) => {
    const I = TOOL_ICONS[t];
    return <I size={14} />;
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`win-btn win-link ${linked ? 'is-linked' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        // Keyboard: Enter or Space opens the menu (pointer clicks are handled on release).
        onClick={(e) => e.detail === 0 && openMenu()}
        aria-label={linked ? `${name} is linked to ${linked} window${linked > 1 ? 's' : ''}. Link options` : `Link ${name} to another window`}
        aria-haspopup="menu"
        title={linked ? `Linked to ${linked}. Drag to link another, or click for options` : 'Link: drag onto another window, or click'}
      >
        <Link2 size={14} />
        {linked > 0 && <span className="win-link-count">{linked}</span>}
      </button>
      {menu && naming !== null && (
        <ContextMenu x={menu.x} y={menu.y} label={`Nickname for ${name}`} onClose={() => setMenu(null)}>
          <form
            className="nick-form"
            onSubmit={(e) => {
              e.preventDefault();
              setNick(win.id, naming);
              setMenu(null);
            }}
          >
            <label>
              Nickname
              <input className="field" data-no-paste autoFocus onFocus={(e) => e.target.select()} value={naming} maxLength={20} placeholder="wave" onChange={(e) => setNaming(e.target.value)} spellCheck={false} autoComplete="off" />
            </label>
            <p>
              A linked Scratchpad can use it: <code>{`{${cleanNick(naming) || 'wave'}.v}`}</code>
            </p>
            <div>
              {nickOf(win) && (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    setNick(win.id, '');
                    setMenu(null);
                  }}
                >
                  Take it off
                </button>
              )}
              <button type="submit" className="btn btn-primary btn-sm">
                Save
              </button>
            </div>
          </form>
        </ContextMenu>
      )}
      {menu && naming === null && (
        <ContextMenu x={menu.x} y={menu.y} label={`Link ${name}`} onClose={() => setMenu(null)}>
          <MenuLabel>Link to</MenuLabel>
          {others.length === 0 && <MenuItem disabled>No other windows to link yet</MenuItem>}
          {others.slice(0, 8).map((w) => (
            <MenuItem
              key={w.id}
              icon={icon(w.type)}
              onSelect={() => {
                setMenu(null);
                link(w.id);
              }}
            >
              {windowLabel(w)}
            </MenuItem>
          ))}
          {pairs.length > 0 && (
            <>
              <MenuSeparator />
              <MenuLabel>Goes well with</MenuLabel>
              <PartnerItems
                types={pairs}
                plans={plans}
                onPick={(t) => {
                  setMenu(null);
                  openIn(win.id, t, plans[t]);
                }}
              />
            </>
          )}
          {partnersToOpen(win.type).length > 0 && <MenuSeparator />}
          {partnersToOpen(win.type).map((t) => (
            <MenuItem
              key={t}
              icon={<Plus size={14} />}
              hint={TOOLS[t].title}
              onSelect={() => {
                setMenu(null);
                openLinked(t);
              }}
            >
              {win.type === 'simulation' && t === 'formula' ? 'See the formulas it runs on' : (NEW_LABEL[t] ?? `New ${TOOLS[t].title}`)}
            </MenuItem>
          ))}
          {win.type === 'scratchpad' && <Names win={win} />}
          <MenuSeparator />
          <MenuItem icon={<Tag size={14} />} hint={nickOf(win) || undefined} onSelect={() => setNaming(nickOf(win))}>
            {nickOf(win) ? 'Change the nickname' : 'Give it a nickname'}
          </MenuItem>
          {linked > 0 && (
            <>
              <MenuSeparator />
              {partners.map((id) => {
                const w = ws[id];
                if (!w) return null;
                return (
                  <MenuItem
                    key={id}
                    icon={<Unlink size={14} />}
                    onSelect={() => {
                      setMenu(null);
                      unlinkWindows(win.id, id);
                    }}
                  >
                    Unlink {windowLabel(w)}
                  </MenuItem>
                );
              })}
            </>
          )}
        </ContextMenu>
      )}
    </>
  );
}

/** The boxes linked to one of a scratchpad's names, like "Time in Kinematics". */
function usedBy(pad: string, key: string, windows: Record<string, Win>): string[] {
  return Object.values(windows).flatMap((w) => Object.values((w.data.fills as Fills | undefined) ?? {}).filter((f) => f.live && f.from === pad && f.key === key).map((f) => `${f.box || 'a box'} in ${windowLabel(w)}`));
}

/** What a scratchpad shares, each with its own switch. Everything's on to begin with. */
function Names({ win }: { win: Win }) {
  const feed = useFeed((s) => s.feeds[win.id]);
  const windows = useWorkspace((s) => s.windows);
  const off = (win.data.hidden as string[] | undefined) ?? [];
  const all: Quantity[] = [...(feed?.quantities ?? []), ...(feed?.hidden ?? [])];
  if (!all.length) return null;
  const order = [...all].sort((a, b) => Number(off.includes(a.key)) - Number(off.includes(b.key)) || 0);
  return (
    <>
      <MenuSeparator />
      <MenuLabel>Shares with linked windows</MenuLabel>
      <div className="share-names">
        {order.map((q) => {
          const on = !off.includes(q.key);
          const users = usedBy(win.id, q.key, windows);
          return (
            <button key={q.key} type="button" className="ctx-item" role="menuitemcheckbox" aria-checked={on} tabIndex={-1} onClick={() => useWorkspace.getState().updateData(win.id, { hidden: on ? [...off, q.key] : off.filter((k) => k !== q.key) }, { merge: false })} title={on ? 'Stop sharing it' : 'Share it again'}>
              <span className="ctx-label">
                {q.label} <span className="share-names-value">{showValue(q)}</span>
                {users.length > 0 && <span className="share-names-used">goes to {users.join(' and ')}</span>}
              </span>
              <span className={`share-switch ${on ? 'is-on' : ''}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </>
  );
}
