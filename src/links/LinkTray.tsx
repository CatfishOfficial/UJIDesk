import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link2 } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { fieldNumber, type Offer } from './offers';
import { shownValue } from './NameSuggest';
import { linkFlow } from './fx';
import { ansText, isOnce, type NamedOffer } from './linkedNames';
import { useSmooth } from '../components/ui/Smooth';

/** How long the drawer takes to tuck back in (matches link-tray-in in links.css). */
const TUCK_MS = 200;

/**
 * A little drawer that slides out of the side of the window you're using,
 * with the values linked windows share. Click one to put it in: by name when
 * it has one (so it stays live), else the number. It hangs off the right side
 * (the left, near the screen's edge) and only shows while the window has focus;
 * clicking away tucks it back in behind the window.
 * On a phone, where a window fills the screen, it sits inside the window instead.
 */
export function LinkTray({ winId, offers, names, used, onPick, show = shownValue, onDrag }: { winId: string; offers: Offer[]; names: Map<string, NamedOffer>; used?: Set<NamedOffer>; onPick: (text: string, offer: Offer) => void; show?: (o: Offer) => string; /** Values can be dragged out of it (onto a scratchpad). */ onDrag?: (o: Offer | null) => void }) {
  const focused = useUI((s) => s.focusedId === winId);
  const win = useWorkspace((s) => s.windows[winId]);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(document.querySelector<HTMLElement>(`.window-layer > [data-window-id="${CSS.escape(winId)}"]`)), [winId]);
  // Out while the window has focus; after it loses focus, a moment to tuck back in.
  const smooth = useSmooth();
  const [out, setOut] = useState(focused);
  useEffect(() => {
    if (focused || !smooth) return setOut(focused);
    const t = window.setTimeout(() => setOut(false), TUCK_MS);
    return () => window.clearTimeout(t);
  }, [focused, smooth]);
  const leaving = !focused && out;
  // Measuring the desk makes the browser lay the page out, so only when something moved, not on every key typed.
  const [x, w] = [win?.x ?? 0, win?.w ?? 0];
  const nearEdge = useMemo(() => x > 190 && x + w + 190 > (document.querySelector<HTMLElement>('.desk')?.offsetWidth ?? Infinity), [x, w, focused, window.innerWidth]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!offers.length || !win) return null;
  const inline = !host || host.classList.contains('is-compact') || win.maximized;
  if (!inline && !focused && !out) return null;

  const left = !inline && nearEdge;
  const groups = new Map<string, Offer[]>();
  for (const o of offers) groups.set(o.from, [...(groups.get(o.from) ?? []), o]);

  const tray = (
    <aside className={`link-tray ${inline ? 'is-inline' : left ? 'is-left' : 'is-right'} ${leaving && !inline ? 'is-leaving' : ''}`} aria-label="Values from linked windows" aria-hidden={leaving || undefined} data-no-drag>
      <div className="link-tray-head">
        <Link2 size={12} aria-hidden="true" /> Linked
      </div>
      {[...groups].map(([from, list], g) => (
        <div key={from} className="link-tray-group">
          {groups.size > 1 && <div className="link-tray-from">{list[0].title}</div>}
          {list.map((o, i) => {
            const name = o.symbol && names.get(o.symbol) === o ? o.symbol : null;
            return (
              <button
                key={`${o.from}:${o.key}`}
                type="button"
                className={`link-tray-item ${used?.has(o as NamedOffer) ? 'is-used' : ''}`}
                style={{ '--i': g * 2 + i } as React.CSSProperties}
                // Keep the keyboard where it was typing. A drag needs the press to go through.
                onMouseDown={(e) => !onDrag && e.preventDefault()}
                draggable={!!onDrag}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', show(o));
                  e.dataTransfer.effectAllowed = 'copy';
                  onDrag?.(o);
                }}
                onDragEnd={() => onDrag?.(null)}
                onClick={() => {
                  onPick(name ?? (isOnce(o) ? ansText(o.value) : fieldNumber(o.value)), o);
                  if (!isOnce(o)) linkFlow(o.from, winId);
                }}
                title={onDrag ? `${o.label}, from ${o.title}. ${isOnce(o) ? 'Puts the number in once.' : 'Click to put it in live, or drag it for a copy that stays the same.'}` : `${o.label}, from ${o.title}${name ? `. Puts in ${name}, which stays up to date.` : isOnce(o) ? '. Puts the number in once.' : ''}`}
              >
                <span className={name ? 'linked-name' : 'link-tray-label'}>{name ?? o.label}</span>
                <span className="link-tray-value">{show(o)}</span>
              </button>
            );
          })}
        </div>
      ))}
    </aside>
  );
  return inline ? tray : createPortal(tray, host!);
}
