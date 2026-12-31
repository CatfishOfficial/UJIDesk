import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { currentScale } from '../../state/scale';

/**
 * One inventory vocabulary for every collection in UJI: the backpack, the math
 * tool catalog, calculator models, stickers, and (later) collectibles.
 */
export interface InventoryItem {
  id: string;
  name: string;
  description?: string;
  icon: ReactNode;
  category?: string;
  /** The wider group its category belongs to: with chips, subjects come first and a picked one shows its categories. */
  subject?: string;
  status?: 'ready' | 'planned' | 'locked';
  /** Small label in the corner, e.g. "New", "×∞", "Later". */
  badge?: string;
  keywords?: string[];
  tip?: string;
  /** A special item: a slot four wide, with its own art, first in its section. */
  wide?: boolean;
  /** Art that fills a wide slot (the icon shows when there's none yet). */
  art?: ReactNode;
}

interface Props {
  items: InventoryItem[];
  variant: 'slots' | 'cards';
  label: string;
  onActivate: (item: InventoryItem) => void;
  /** Enables drag-to-place; called with the drop point in viewport coordinates. */
  onDrop?: (item: InventoryItem, at: { x: number; y: number }) => void;
  /** The drag has left the panel: whoever's listening takes it from here (the panel can close). Instead of onDrop. */
  onDragOut?: (item: InventoryItem, at: { x: number; y: number }) => void;
  search?: boolean;
  searchPlaceholder?: string;
  chips?: boolean;
  /** The subject picked to begin with, and what to call when another is. */
  startSubject?: string | null;
  onSubject?: (subject: string | null) => void;
  /** Something the typed text leads straight to. It goes first, and Enter takes it. */
  lead?: (typed: string) => InventoryItem | null;
  /** Group into labelled sections. With chips too, the chips pick a subject. */
  sections?: boolean;
  selectedId?: string;
  autoFocus?: boolean;
  emptyText?: string;
}

/** Words around what's being looked for: "how do I factor a trinomial" is after "factor trinomial". */
const FILLER = new Set('a an and by calculate calculator can do does find finding for from get help how i in is it make me my need of on problem problems solve solver solving the to tool use using want what whats with work you'.split(' '));

/** How many letters to change, add, drop or swap to get from one word to the other. Stops counting past max. */
function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let older: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = last;
    last = row;
  }
  return last[b.length];
}

/**
 * Every word has to match somewhere. Names count most, then keywords, then the
 * rest, so "acids" gives Acids & bases before anything that only mentions them.
 * If that finds nothing, it tries again without the small words, and then with
 * misspelled ones put right ("quadradic", "pythagoream").
 */
export function searchItems<T extends InventoryItem>(items: T[], needle: string): T[] {
  const typed = needle.toLowerCase().replace(/[?!.,"“”]+(?=\s|$)/g, '').split(/\s+/).filter(Boolean);
  // "how do I" isn't about anything yet, even if those letters turn up in a description.
  if (typed.length > 1 && typed.every((w) => FILLER.has(w))) return [];
  const exact = searchWords(items, typed);
  if (exact.length || !typed.length) return exact;
  const words = typed.length > 1 ? typed.filter((w) => !FILLER.has(w)) : typed;
  const without = words.length < typed.length ? searchWords(items, words) : [];
  if (without.length) return without;
  const known = [...new Set(items.flatMap((i) => [i.name, ...(i.keywords ?? [])].join(' ').toLowerCase().split(/[^a-z0-9]+/)))].filter((w) => w.length > 3);
  const fixed = words.map((w) => {
    if (w.length < 4 || known.some((k) => k.includes(w))) return w;
    const max = w.length > 5 ? 2 : 1;
    let best = w;
    let by = max + 1;
    for (const k of known) {
      const d = typos(w, k, max);
      if (d < by) [best, by] = [k, d];
    }
    return best;
  });
  return fixed.some((w, i) => w !== words[i]) ? searchWords(items, fixed) : [];
}

function searchWords<T extends InventoryItem>(items: T[], words: string[]): T[] {
  const scored: { item: T; score: number; at: number }[] = [];
  items.forEach((item, at) => {
    const name = item.name.toLowerCase();
    const keys = (item.keywords ?? []).map((k) => k.toLowerCase());
    const hay = [name, item.description, item.category, item.subject, ...keys].join(' ').toLowerCase();
    if (!words.every((w) => hay.includes(w))) return;
    const whole = words.join(' ');
    let score = 0;
    if (name === whole) score += 100;
    if (name.startsWith(whole)) score += 40;
    if (keys.includes(whole)) score += 30;
    for (const w of words) {
      if (name.split(/[^a-z0-9]+/).some((n) => n.startsWith(w))) score += 12;
      else if (keys.some((k) => k.split(/[^a-z0-9]+/).some((n) => n.startsWith(w)))) score += 5;
    }
    scored.push({ item, score, at });
  });
  return scored.sort((a, b) => b.score - a.score || a.at - b.at).map((s) => s.item);
}

export function InventoryGrid({
  items,
  variant,
  label,
  onActivate,
  onDrop,
  onDragOut,
  search,
  searchPlaceholder = 'Search',
  chips,
  startSubject = null,
  onSubject,
  lead,
  sections,
  selectedId,
  autoFocus,
  emptyText = 'Nothing matches that. Yet.',
}: Props) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [subject, setSubjectState] = useState<string | null>(startSubject);
  const setSubject = (s: string | null) => {
    setSubjectState(s);
    onSubject?.(s);
  };
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const el = search ? searchRef.current : listRef.current?.querySelector<HTMLElement>('[data-inv-item]');
    el?.focus({ preventScroll: true });
  }, [autoFocus, search]);

  const subjects = useMemo(() => [...new Set(items.map((i) => i.subject).filter(Boolean))] as string[], [items]);
  const categories = useMemo(
    () => [...new Set(items.filter((i) => !subjects.length || i.subject === subject).map((i) => i.category).filter(Boolean))] as string[],
    [items, subjects, subject],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const within = items.filter((i) => (!subject || i.subject === subject) && (!cat || i.category === cat));
    return needle ? searchItems(within, needle) : within;
  }, [items, q, cat, subject]);
  const first = useMemo(() => (lead && q.trim() ? lead(q) : null), [lead, q]);

  const groups = useMemo(() => {
    if (!sections) return [{ name: '', items: filtered }];
    const order = [...new Set(filtered.map((i) => i.category))].filter(Boolean) as string[];
    return order.map((c) => ({ name: c, items: filtered.filter((i) => i.category === c) })).filter((g) => g.items.length);
  }, [filtered, sections]);

  /** Arrow keys move between items by on-screen position. */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key];
    if (!d) return;
    const current = document.activeElement as HTMLElement | null;
    if (!current?.dataset.invItem) return;
    const all = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-inv-item]') ?? [])];
    const a = current.getBoundingClientRect();
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of all) {
      if (el === current) continue;
      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const along = d[0] ? dx * d[0] : dy * d[1];
      if (along <= 4) continue;
      const across = d[0] ? Math.abs(dy) : Math.abs(dx);
      const score = along + across * 3;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) {
      e.preventDefault();
      best.focus();
    }
  };

  return (
    <div className={`inv inv-${variant}`}>
      {(search || (chips && (subjects.length > 1 || (!sections && categories.length > 1)))) && (
        <div className="inv-tools">
          {search && (
            <label className="inv-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">{searchPlaceholder}</span>
              <input
                ref={searchRef}
                type="search"
                value={q}
                placeholder={searchPlaceholder}
                onChange={(e) => {
                  // A new search looks everywhere, whatever was picked before.
                  if (!q.trim() && e.target.value.trim()) {
                    setSubject(null);
                    setCat(null);
                  }
                  setQ(e.target.value);
                }}
                onKeyDown={(e) => {
                  const top = first ?? filtered[0];
                  if (e.key === 'Enter' && top) onActivate(top);
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    listRef.current?.querySelector<HTMLElement>('[data-inv-item]')?.focus();
                  }
                }}
              />
            </label>
          )}
          {chips && subjects.length > 1 && (
            <div className="inv-chips" role="group" aria-label="Filter by subject">
              <button
                type="button"
                className="chip"
                aria-pressed={subject === null}
                onClick={() => {
                  setSubject(null);
                  setCat(null);
                }}
              >
                All
              </button>
              {subjects.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  aria-pressed={subject === s}
                  onClick={() => {
                    setSubject(subject === s ? null : s);
                    setCat(null);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {chips && !sections && categories.length > 1 && (
            <div className={`inv-chips ${subjects.length ? 'is-sub' : ''}`} role="group" aria-label={subject ? `Filter ${subject} by topic` : 'Filter by category'}>
              {!subjects.length && (
                <button type="button" className="chip" aria-pressed={cat === null} onClick={() => setCat(null)}>
                  All
                </button>
              )}
              {categories.map((c) => (
                <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div ref={listRef} className="inv-list" role="group" aria-label={label} onKeyDown={onKeyDown}>
        {first && (
          <div className="inv-items inv-lead" role="presentation">
            <InventorySlot item={first} variant={variant} selected={false} onActivate={onActivate} />
          </div>
        )}
        {groups.map((g) => (
          <div key={g.name || 'all'} className="inv-group" role="presentation">
            {g.name && <div className="inv-group-name">{g.name}</div>}
            <div className="inv-items" role="presentation">
              {g.items.map((item) => (
                <InventorySlot key={item.id} item={item} variant={variant} selected={item.id === selectedId} onActivate={onActivate} onDrop={onDrop} onDragOut={onDragOut} />
              ))}
            </div>
          </div>
        ))}
        {filtered.length === 0 && !first && <p className="inv-empty muted">{emptyText}</p>}
      </div>
    </div>
  );
}

/** Where a word too long for a slot may split: Thermo-dynamics, not Thermodynami-cs. */
const SPLITS = /(transfor(?=mation)|thermo(?=dynamics)|stoichio(?=metry)|concen(?=tration)|environ(?=mental)|distri(?=butions)|optimi(?=zation)|inter(?=ference)|micro(?=scopes)|earth(?=quakes)|electro(?=statics)|configu(?=ration))/gi;
const breakable = (name: string) => name.replace(SPLITS, '$1\u00AD');

function InventorySlot({
  item,
  variant,
  selected,
  onActivate,
  onDrop,
  onDragOut,
}: {
  item: InventoryItem;
  variant: 'slots' | 'cards';
  selected: boolean;
  onActivate: (item: InventoryItem) => void;
  onDrop?: (item: InventoryItem, at: { x: number; y: number }) => void;
  onDragOut?: (item: InventoryItem, at: { x: number; y: number }) => void;
}) {
  const drag = useRef<{ x: number; y: number; ghost: HTMLElement | null; moved: boolean; stop: () => void } | null>(null);
  const suppressClick = useRef(false);
  const status = item.status ?? 'ready';
  const canDrag = !!(onDrop || onDragOut) && status === 'ready';
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const outRef = useRef(onDragOut);
  outRef.current = onDragOut;
  useEffect(() => () => drag.current?.stop(), []);

  // The drag is followed on the window, not through pointer capture, so it
  // keeps working whatever the panel underneath does while the pointer moves.
  const onPointerDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!canDrag || e.button !== 0) return;
    drag.current?.stop();
    const iconHtml = e.currentTarget.querySelector('.inv-icon')?.innerHTML ?? '';
    const id = e.pointerId;
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== id) return;
      if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
      if (!d.moved) {
        d.moved = true;
        const ghost = document.createElement('div');
        ghost.className = 'inv-ghost';
        ghost.innerHTML = iconHtml;
        // Into .stage, not document.body: it needs to scale and track the cursor
        // the same way everything else inside the scaled stage does.
        (document.querySelector('.stage') ?? document.body).appendChild(ghost);
        d.ghost = ghost;
        document.body.classList.add('is-placing');
      }
      if (outRef.current && !document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.backpack-panel, .sbx-bag')) {
        d.stop();
        outRef.current(item, { x: ev.clientX, y: ev.clientY });
        return;
      }
      // The ghost renders through the stage's scale, so its translate needs logical px to track the real cursor.
      if (d.ghost) {
        const scale = currentScale();
        d.ghost.style.transform = `translate(${(ev.clientX - 22) / scale}px, ${(ev.clientY - 22) / scale}px)`;
      }
    };
    const up = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== id) return;
      d.stop();
      if (d.moved && dropRef.current) {
        suppressClick.current = true;
        // The click that follows may land elsewhere; never leave it armed.
        setTimeout(() => (suppressClick.current = false), 0);
        const target = document.elementFromPoint(ev.clientX, ev.clientY);
        // Only place when released over the board, not back inside the backpack.
        if (!target?.closest('.backpack-panel')) dropRef.current(item, { x: ev.clientX, y: ev.clientY });
      }
    };
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId === id) drag.current?.stop();
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      const d = drag.current;
      d?.ghost?.remove();
      if (d?.moved) document.body.classList.remove('is-placing');
      drag.current = null;
    };
    drag.current = { x: e.clientX, y: e.clientY, ghost: null, moved: false, stop };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  };

  return (
    <button
      type="button"
      data-inv-item={item.id}
      className={`inv-item status-${status} ${selected ? 'is-selected' : ''} ${item.wide && variant === 'slots' ? 'is-wide' : ''}`}
      title={item.tip ?? item.description}
      aria-disabled={status === 'locked' || undefined}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onActivate(item);
      }}
      onPointerDown={onPointerDown}
    >
      {item.wide && variant === 'slots' && item.art ? (
        <span className="inv-art" aria-hidden="true">
          {item.art}
        </span>
      ) : (
        <span className="inv-icon" aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className="inv-text">
        <span className="inv-name">{breakable(item.name)}</span>
        {(variant === 'cards' || item.wide) && item.description && <span className="inv-desc">{item.description}</span>}
      </span>
      {(item.badge || status !== 'ready') && (
        <span className={`inv-badge ${status !== 'ready' ? 'is-muted' : ''}`}>{item.badge ?? (status === 'planned' ? 'Later' : 'Locked')}</span>
      )}
    </button>
  );
}
