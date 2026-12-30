import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LineChart, Plus } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { ContextMenu, MenuItem, MenuLabel } from '../components/ui/ContextMenu';
import type { GraphEquation } from '../components/tools/bridge';
import type { Win } from '../state/types';
import { linksOf } from './links';
import { endPick, useWindowPick } from './pick';

/** What's on a graph, to tell it from the others: "From Distance", "y = x²", "Empty". */
export function graphName(w: Win): string {
  const rows = (w.data.equations as GraphEquation[] | undefined) ?? [];
  const first = rows.find((e) => e.kind === 'folder' && e.link) ?? rows.find((e) => e.text.trim());
  if (!first) return rows.length ? 'Table' : 'Empty';
  const t = first.text.trim().replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³').replace(/-/g, '−').replace(/\s*=\s*/, ' = ');
  return t.length > 20 ? `${t.slice(0, 19)}…` : t;
}

const openGraphs = () => Object.values(useWorkspace.getState().windows).filter((w) => w.type === 'graph');

/**
 * Asks which graph to use: a new one, or one that's already open. A drawer
 * slides out of the side of the window, like the calculator's linked values.
 * With no graph open there's nothing to ask, so it's a new one straight away.
 */
export function useGraphChoice(winId: string): { ask: (from: HTMLElement, then: (graph: string | null) => void) => void; open: boolean; node: ReactNode } {
  const [asking, setAsking] = useState<{ button: HTMLElement; then: (graph: string | null) => void } | null>(null);
  return {
    ask: (button, then) => {
      if (asking) return setAsking(null);
      if (!openGraphs().length) return then(null);
      setAsking({ button, then });
    },
    open: !!asking,
    node: asking && (
      <Choices
        winId={winId}
        button={asking.button}
        onClose={() => setAsking(null)}
        onPick={(g) => {
          setAsking(null);
          asking.then(g);
        }}
      />
    ),
  };
}

function Choices({ winId, button, onPick, onClose }: { winId: string; button: HTMLElement; onPick: (graph: string | null) => void; onClose: () => void }) {
  const windows = useWorkspace((s) => s.windows);
  const graphs = Object.values(windows).filter((w) => w.type === 'graph');
  const linked = new Set(linksOf(winId, windows));
  const win = windows[winId];
  const tray = useRef<HTMLElement>(null);
  const [host] = useState(() => button.closest<HTMLElement>('.window-layer > [data-window-id]'));
  const inMenu = !host || !win || host.classList.contains('is-compact') || win.maximized;

  const latest = useRef({ onPick, onClose });
  latest.current = { onPick, onClose };
  const ids = graphs.map((g) => g.id).join(',');
  useEffect(() => {
    // Numbers only help when the windows can be seen beside the list.
    if (!inMenu) useWindowPick.getState().set({ from: winId, list: ids.split(','), pick: (id) => latest.current.onPick(id) });
  }, [ids, inMenu, winId]);
  useEffect(() => endPick, []);

  useLayoutEffect(() => {
    tray.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (inMenu) return;
    const close = (back: boolean) => {
      if (back) button.focus({ preventScroll: true });
      latest.current.onClose();
    };
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!tray.current?.contains(t) && !button.contains(t) && !t.closest?.('.win-pick-no')) close(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(true);
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...(tray.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [inMenu, button]);

  const note = (g: Win) => (linked.has(g.id) ? 'Linked' : g.minimized ? 'Minimized' : '');

  if (inMenu) {
    const r = button.getBoundingClientRect();
    return (
      <ContextMenu x={r.left} y={r.bottom + 4} label="Which graph?" onClose={onClose}>
        <MenuLabel>Graph it on</MenuLabel>
        <MenuItem icon={<Plus size={14} />} onSelect={() => onPick(null)}>
          New graph
        </MenuItem>
        {graphs.map((g) => (
          <MenuItem key={g.id} icon={<LineChart size={14} />} hint={note(g)} onSelect={() => onPick(g.id)}>
            {graphName(g)}
          </MenuItem>
        ))}
      </ContextMenu>
    );
  }

  const desk = document.querySelector<HTMLElement>('.desk');
  const left = !!desk && win.x + win.w + 210 > desk.offsetWidth && win.x > 210;
  const point = (id: string | null) => useWindowPick.getState().set({ over: id });
  // On the desk rather than in the window, so it stays above a graph that comes forward.
  return createPortal(
    <aside ref={tray} style={left ? { left: 'auto', right: desk!.offsetWidth - win.x - 1, top: win.y + 54 } : { left: win.x + win.w - 1, top: win.y + 54 }} className={`link-tray graph-choice ${left ? 'is-left' : 'is-right'}`} role="menu" aria-label="Which graph?" data-no-drag onPointerDown={(e) => e.stopPropagation()} onPointerLeave={() => point(null)}>
      <div className="link-tray-head">
        <LineChart size={12} aria-hidden="true" /> Graph it on
      </div>
      <div className="link-tray-group">
        <button type="button" role="menuitem" className="link-tray-item" onClick={() => onPick(null)} onPointerEnter={() => point(null)} onFocus={() => point(null)}>
          <span className="graph-choice-no is-new" aria-hidden="true">
            <Plus size={11} />
          </span>
          <span className="link-tray-label">New graph</span>
        </button>
        {graphs.map((g, i) => (
          <button key={g.id} type="button" role="menuitem" className="link-tray-item" style={{ '--i': i + 1 } as React.CSSProperties} onClick={() => onPick(g.id)} onPointerEnter={() => point(g.id)} onFocus={() => point(g.id)}>
            <span className="graph-choice-no">{i + 1}</span>
            <span className="link-tray-label">{graphName(g)}</span>
            {note(g) && <span className="graph-choice-note">{note(g)}</span>}
          </button>
        ))}
      </div>
    </aside>,
    desk ?? host!,
  );
}
