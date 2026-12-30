import { useRef, useState } from 'react';
import { Check, ChartSpline } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { ContextMenu, MenuLabel } from '../components/ui/ContextMenu';
import type { GraphEquation } from '../components/tools/bridge';
import { useGraphChoice } from './GraphChoice';
import { linkGraph, linkedGraph, seriesLabel, showGraph, toggleSeries } from './sync';
import type { Series } from './types';

const openGraph = () => Object.values(useWorkspace.getState().windows).some((w) => w.type === 'graph');

/**
 * "Graph over time": a checklist of the values a solver can draw against
 * time. Ticking one links a graph (if none is yet) and draws it there; tick
 * several to compare them. They redraw whenever the solver solves again.
 */
export function OverTime({ winId, series }: { winId: string; series: Series[] }) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const graphs = useGraphChoice(winId);
  // Which are drawn now, read from the linked graph's rows.
  const picked = useWorkspace((s) => {
    const g = linkedGraph(winId);
    const eqs = (g ? (s.windows[g]?.data.equations as GraphEquation[] | undefined) : undefined) ?? [];
    return eqs
      .filter((e) => e.link?.from === winId && e.link.key.startsWith('series:'))
      .map((e) => e.link!.key.slice(7))
      .join(',');
  });
  const on = new Set(picked ? picked.split(',') : []);
  const count = series.filter((s) => on.has(s.key)).length;

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`btn btn-quiet btn-sm ${count ? 'is-on' : ''}`}
        onClick={() => {
          const list = () => {
            const r = btn.current!.getBoundingClientRect();
            setMenu({ x: r.left, y: r.bottom + 4 });
          };
          if (linkedGraph(winId) || !openGraph()) return list();
          // Graphs are open but none is linked: which one first, then what to draw on it.
          graphs.ask(btn.current!, (g) => {
            showGraph(winId, linkGraph(winId, g));
            list();
          });
        }}
        title="Graph values over time"
        aria-label="Graph values over time"
        aria-haspopup="menu"
      >
        <ChartSpline size={14} />
        <span className="rt-label">Over time{count ? ` · ${count}` : ''}</span>
      </button>
      {graphs.node}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} label="Graph over time" onClose={() => setMenu(null)} className="ot-menu">
          <MenuLabel>Graph over time (pick any)</MenuLabel>
          {series.map((s) => {
            const checked = on.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                tabIndex={-1}
                className={`ctx-item ot-item ${checked ? 'is-checked' : ''}`}
                onClick={() => toggleSeries(winId, s, !checked)}
              >
                <span className="ctx-icon ot-box">{checked && <Check size={12} />}</span>
                <span className="ctx-label">{seriesLabel(s)}</span>
              </button>
            );
          })}
        </ContextMenu>
      )}
    </>
  );
}
