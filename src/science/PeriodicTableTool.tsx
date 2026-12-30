import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Atom, ChevronDown, ChevronUp, Copy, Link2, Orbit, Search, X } from 'lucide-react';
import { useWindowData, useWorkspace } from '../state/store';
import { CATEGORY_LABEL, ELEMENTS, blockOf, electronConfig, elementList, type Category, type Element } from './elements';
import { TRENDS, TREND_KEYS, compareTrend, fmtTrend, trendRange, trendValue, type Trend, type TrendComparison } from './trends';
import { copyText } from '../components/tools/bridge';
import { Seg } from '../components/tools/problem/fields';
import { AtomCanvas } from './AtomCanvas';
import { fitTable, type TableLayout } from './ptLayout';
import { atomCount, molarMass, parseFormula, subscript, type Formula } from './chem/formula';
import { knownName, molecularName, suggest } from './chem/compounds';
import { sendToBonding } from './BondingTool';
import { ChemChips, useShareChem } from './ShareChem';
import { substance } from '../links/sets';
import { AtomLewis } from './bonding/LewisDiagram';
import { valenceOf } from './bohr';
import { Select } from '../components/ui/controls/Select';

type Overlay = 'category' | 'block' | Trend;

interface TableData extends Record<string, unknown> {
  /** Atomic numbers of the picked elements, in the order picked. Older saves hold one number. */
  selected: number[] | number | null;
  q: string;
  /** Highlighted categories or blocks, whichever the overlay shows. Older saves hold one category. */
  highlight: string[] | string | null;
  overlay?: Overlay;
  /** What the panel shows when several elements are picked. */
  compare?: Trend | 'details';
}

const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
const BLOCKS = ['s', 'p', 'd', 'f'] as const;
const isTrend = (o: Overlay | 'details'): o is Trend => o in TRENDS;

const OVERLAYS: { id: Overlay; label: string; title: string }[] = [
  { id: 'category', label: 'Category', title: 'Color by kind of element: alkali metal, halogen…' },
  { id: 'block', label: 'Block', title: 'Color by the subshell being filled: s, p, d or f' },
  ...TREND_KEYS.map((t) => ({ id: t, label: TRENDS[t].short, title: `Shade by ${TRENDS[t].label.toLowerCase()}` })),
];

const FACT_LABEL: Record<Trend, string> = { radius: 'Atomic radius', en: 'Electronegativity', ie: '1st ionization' };

/** Overlay shading: nine steps of one hue, light to dark (the steps are theme tokens in tools.css). */
const HEAT_STEPS = 9;
const RANGES = Object.fromEntries(TREND_KEYS.map((t) => [t, trendRange(t)])) as Record<Trend, [number, number]>;
const heatStep = (t: Trend, v: number) => {
  const [lo, hi] = RANGES[t];
  return Math.min(HEAT_STEPS - 1, Math.floor(((v - lo) / (hi - lo)) * HEAT_STEPS));
};

/** Plain click: just this one (or none, if it was the only one). Shift-click: add it, or take it out. */
function toggle<T>(list: T[], x: T, add: boolean): T[] {
  if (add) return list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
  return list.length === 1 && list[0] === x ? [] : [x];
}

/** "[Ar] 4s2 3d6" → [Ar] 4s² 3d⁶ with real superscripts. */
function Config({ text }: { text: string }) {
  return (
    <span className="pt-config">
      {text.split(' ').map((part, i) => {
        const m = /^(\d[spdf])(\d+)$/.exec(part);
        return (
          <Fragment key={i}>
            {i > 0 && ' '}
            {m ? (
              <>
                {m[1]}
                <sup>{m[2]}</sup>
              </>
            ) : (
              part
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

/**
 * A compound typed in the search box (H2O, NaCl, CO): case matters, so "Co"
 * stays cobalt and "CO" is carbon monoxide. Null for anything else.
 */
function compoundOf(text: string): { f: Formula; pretty: string; name: string | null; mass: number } | null {
  const raw = text.trim();
  if (!raw || raw.includes(',') || ELEMENTS.some((e) => e.symbol === raw)) return null;
  const r = parseFormula(raw);
  if (!r.ok || atomCount(r.formula) < 2) return null;
  return { f: r.formula, pretty: subscript(r.formula.text), name: knownName(r.formula) ?? molecularName(r.formula), mass: molarMass(r.formula) };
}

/** The compound card: formula, name, molar mass, and Bond. */
function CompoundCard({ c, onBond }: { c: NonNullable<ReturnType<typeof compoundOf>>; onBond: () => void }) {
  return (
    <div className="pt-compound">
      <span className="pt-compound-formula">{c.pretty}</span>
      <span className="pt-compound-text">
        <b>{c.name ? c.name.charAt(0).toUpperCase() + c.name.slice(1) : 'A compound'}</b>
        <span className="muted small"> {c.mass.toFixed(2)} g/mol</span>
      </span>
      <button type="button" className="btn btn-sm btn-primary" onClick={onBond} title="See how its atoms bond: Lewis diagram, shape, polarity">
        <Link2 size={13} /> Bond
      </button>
    </div>
  );
}

const fmtMass = (e: Element) => (e.stable ? String(e.mass) : `[${e.mass}]`);
const caption = (e: Element) => `${e.name} (${e.symbol}), Z = ${e.z}, ${fmtMass(e)}`;

/** The search text for a picked list; a lone element keeps its comma so the box stays a list. */
const listText = (zs: number[]) => (zs.length === 1 ? `${ELEMENTS[zs[0] - 1].symbol},` : zs.map((z) => ELEMENTS[z - 1].symbol).join(', '));

const rankHead = (t: Trend) => `${TRENDS[t].label}, ${t === 'radius' ? 'smallest to largest' : 'lowest to highest'}`;

/** "Atomic radius, smallest to largest: O (48 pm) < Cu (145 pm) < Fe (156 pm)" */
function rankText(t: Trend, cmp: TrendComparison): string {
  const chain = cmp.order.map((e, i) => `${i ? (cmp.steps[i - 1].tie ? ' ≈ ' : ' < ') : ''}${e.symbol} (${fmtTrend(t, trendValue(t, e))})`).join('');
  const missing = cmp.missing.length ? `\nNo value for ${cmp.missing.map((e) => e.symbol).join(', ')}.` : '';
  return `${rankHead(t)}: ${chain}${missing}`;
}

function HeatLegend({ t }: { t: Trend }) {
  const [lo, hi] = RANGES[t];
  return (
    <div className="pt-heat-legend">
      <span>{fmtTrend(t, lo)}</span>
      <span className="pt-heat-bar" aria-hidden="true" />
      <span>{fmtTrend(t, hi)}</span>
      <span className="pt-heat-none">
        <i aria-hidden="true" /> no data
      </span>
      <span className="pt-heat-rule">{TRENDS[t].rule}</span>
    </div>
  );
}

/** Several picked elements, ranked by one trend, with the reason for each step up. */
function TrendRanking({ t, cmp, onUnpick }: { t: Trend; cmp: TrendComparison; onUnpick: (z: number) => void }) {
  const max = Math.max(...cmp.order.map((e) => trendValue(t, e)!));
  return (
    <div className="pt-rank">
      <div className="pt-rank-head">
        {rankHead(t)}
        {cmp.shared && <> · all in {cmp.shared}</>}
      </div>
      <ol className="pt-rank-list">
        {cmp.order.map((e) => {
          const v = trendValue(t, e)!;
          return (
            <li key={e.z} className="pt-rank-row">
              <span className={`pt-mini pt-mini-sm cat-${e.category}`} aria-hidden="true">
                {e.symbol}
              </span>
              <span className="pt-rank-name">{e.name}</span>
              <span className="pt-rank-val">{fmtTrend(t, v)}</span>
              <span className="pt-rank-bar" style={{ width: `${(v / max) * 100}%` }} aria-hidden="true" />
              <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => onUnpick(e.z)} aria-label={`Unpick ${e.name}`}>
                <X size={12} />
              </button>
            </li>
          );
        })}
      </ol>
      {cmp.order.length > 1 && (
        <p className="pt-rank-chain">
          {cmp.order.map((e, i) => (
            <Fragment key={e.z}>
              {i > 0 && (cmp.steps[i - 1].tie ? ' ≈ ' : ' < ')}
              {e.symbol}
            </Fragment>
          ))}
        </p>
      )}
      {cmp.steps.length > 0 && (
        <ul className="pt-why" aria-label="Why">
          {cmp.steps.map((s) => (
            <li key={`${s.from.z}-${s.to.z}`} className={s.exception ? 'is-exception' : ''}>
              {s.why}
            </li>
          ))}
        </ul>
      )}
      {cmp.missing.length > 0 && (
        <p className="muted small">
          No {TRENDS[t].label.toLowerCase()} for {cmp.missing.map((e) => e.name).join(', ')}. {TRENDS[t].source}
        </p>
      )}
      <p className="muted small">{TRENDS[t].rule}</p>
    </div>
  );
}

export function PeriodicTableTool({ winId }: { winId: string }) {
  const [d, update] = useWindowData<TableData>(winId);
  const openWindow = useWorkspace((s) => s.openWindow);
  const updateData = useWorkspace((s) => s.updateData);
  const restore = useWorkspace((s) => s.restore);
  const gridRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  // The table is sized to fit: measure the tool and the space under its top bar, then fit (ptLayout.ts).
  const [fit, setFit] = useState<TableLayout | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const body = bodyRef.current;
    if (!root || !body) return;
    const measure = () => {
      const next = fitTable({ w: root.clientWidth, h: root.clientHeight }, { w: body.clientWidth, h: body.clientHeight });
      setFit((f) => (f && f.place === next.place && f.cell === next.cell && f.panel === next.panel ? f : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    ro.observe(body);
    return () => ro.disconnect();
  }, []);
  const place = fit?.place ?? 'side';
  const compact = place === 'compact';
  const narrow = fit?.narrow ?? false;
  // The details card over a small table closes with Esc, or when it's no longer small.
  useEffect(() => {
    if (!compact) setDetailsOpen(false);
  }, [compact]);
  const q = (d.q ?? '').trim().toLowerCase();
  /** A formula in the search box (H2O) picks its elements and shows the compound. */
  const compound = useMemo(() => compoundOf(d.q ?? ''), [d.q]);
  /** "Fe, Cu, O" in the search box picks those elements instead of filtering (so does a formula). */
  const isList = q.includes(',') || !!compound;
  const picked = useMemo(() => (Array.isArray(d.selected) ? d.selected : d.selected ? [d.selected] : []), [d.selected]);
  const pickedEls = picked.map((z) => ELEMENTS[z - 1]).filter(Boolean);
  const selected = pickedEls.length === 1 ? pickedEls[0] : null;
  const shown = pickedEls.length > 1 ? null : (selected ?? (hover ? ELEMENTS[hover - 1] : null));
  const valence = shown ? valenceOf(shown) : { count: 0 };

  // What's picked (not just pointed at), for linked windows.
  useShareChem(
    winId,
    'Periodic table',
    compound ? [substance(compound.f.text, compound.mass)] : pickedEls.slice(0, 6).map((e) => substance(e.symbol, e.mass, { key: e.symbol })),
    compound
      ? [{ key: 'M', label: 'Molar mass', symbol: 'M', value: Number(compound.mass.toFixed(2)), unit: 'g/mol' }]
      : selected
        ? [
            { key: 'M', label: 'Atomic mass', symbol: 'M', value: selected.mass, unit: 'g/mol' },
            { key: 'Z', label: 'Atomic number', symbol: 'Z', value: selected.z },
          ]
        : [],
  );

  const matches = useMemo(() => {
    if (!q || isList) return null;
    return new Set(
      ELEMENTS.filter((e) => e.symbol.toLowerCase() === q || e.name.toLowerCase().includes(q) || String(e.z) === q).map((e) => e.z),
    );
  }, [q, isList]);

  const overlay: Overlay = d.overlay ?? 'category';
  const marks = Array.isArray(d.highlight) ? d.highlight : d.highlight ? [d.highlight] : [];
  const markOf = (e: Element): string => (overlay === 'block' ? blockOf(e) : e.category);
  const view = d.compare ?? (isTrend(overlay) ? overlay : 'radius');
  const cmp = pickedEls.length > 1 && isTrend(view) ? compareTrend(view, pickedEls) : null;

  const dimmed = (e: Element) =>
    isList ? !picked.includes(e.z) : matches ? !matches.has(e.z) : marks.length && !isTrend(overlay) ? !marks.includes(markOf(e)) : false;

  /** How a tile looks under the current overlay, and the value it shows for a trend. */
  const look = (e: Element): { cls: string; style?: CSSProperties; value?: string } => {
    if (overlay === 'category') return { cls: `cat-${e.category}` };
    if (overlay === 'block') return { cls: `blk-${blockOf(e)}` };
    const v = trendValue(overlay, e);
    if (v === null) return { cls: 'is-nodata', value: '—' };
    const n = heatStep(overlay, v);
    const style = { '--heat-bg': `var(--heat-${n})`, '--heat-ink': `var(--heat-ink-${n >= 5 ? 'hi' : 'lo'})` } as CSSProperties;
    return { cls: 'is-heat', style, value: v.toFixed(TRENDS[overlay].digits) };
  };

  const search = (text: string) => {
    const c = compoundOf(text);
    if (c) return update({ q: text, selected: c.f.parts.map((p) => p.el.z), highlight: [] });
    // Leaving a typed compound drops what it picked ("CO" → "Co" is cobalt, on its own).
    update(text.includes(',') ? { q: text, selected: elementList(text).map((e) => e.z), highlight: [] } : { q: text, ...(compound ? { selected: [] } : {}) });
  };
  /** To the bonding tool: the typed compound, or the picked elements. */
  const bond = () => sendToBonding(compound ? compound.f.text : pickedEls.map((e) => e.symbol).join(', '), winId);
  const ideas = pickedEls.length > 1 && !compound ? suggest(pickedEls).slice(0, 3) : [];

  const pick = (z: number, add: boolean) => {
    const next = toggle(picked, z, add);
    // A typed list follows shift-clicks; a plain click starts over.
    update({ selected: next, ...(isList ? { q: add && next.length ? listText(next) : '' } : {}) });
  };

  const mark = (k: string, add: boolean) => update({ highlight: toggle(marks, k, add), q: '' });

  /** Switching overlays drops the highlights (they belong to the old one) and points the comparer at a trend. */
  const setOverlay = (o: Overlay) => update({ overlay: o, highlight: [], ...(isTrend(o) ? { compare: o } : {}) });

  const clear = () => update({ selected: [], ...(isList ? { q: '' } : {}) });

  /** Arrow keys walk the table, skipping empty cells and the gap above the f-block. */
  const move = (e: Element, key: string) => {
    const dr = { ArrowUp: -1, ArrowDown: 1 }[key] ?? 0;
    const dc = { ArrowLeft: -1, ArrowRight: 1 }[key] ?? 0;
    let r = e.row;
    let c = e.col;
    for (let k = 0; k < 20; k++) {
      r += dr;
      c += dc;
      if (r === 8) r += dr;
      if (r < 1 || r > 10 || c < 1 || c > 18) return;
      const next = ELEMENTS.find((x) => x.row === r && x.col === c);
      if (next) {
        gridRef.current?.querySelector<HTMLElement>(`[data-z="${next.z}"]`)?.focus();
        return;
      }
    }
  };

  /** Sends the element to the nuclear decay tool, reusing an open one. */
  /** Sends the element to the electron configuration solver, reusing an open one (and keeping its Long/Short choice). */
  const electrons = (e: Element) => {
    const existing = Object.values(useWorkspace.getState().windows).find((w) => w.type === 'electronConfig');
    const form = ((existing?.data.inputs as Record<string, string> | undefined)?.form ?? 'long') as string;
    const inputs = { el: e.symbol, charge: '', form };
    if (existing) {
      updateData(existing.id, { inputs, autoSolve: true });
      restore(existing.id);
    } else openWindow('electronConfig', { data: { inputs, autoSolve: true }, near: winId });
  };

  /** Shows the element as a Bohr model, reusing an open atom viewer. */
  const atom = (e: Element) => {
    const existing = Object.values(useWorkspace.getState().windows).find((w) => w.type === 'atomModel');
    if (existing) {
      updateData(existing.id, { z: e.z }, { record: false });
      restore(existing.id);
    } else openWindow('atomModel', { data: { z: e.z }, near: winId });
  };

  const decay = (e: Element) => {
    const inputs = { el: e.symbol, a: String(Math.round(e.mass)), type: '' };
    const existing = Object.values(useWorkspace.getState().windows).find((w) => w.type === 'nuclearDecay');
    if (existing) {
      updateData(existing.id, { inputs, autoSolve: true });
      restore(existing.id);
    } else openWindow('nuclearDecay', { data: { inputs, autoSolve: true }, near: winId });
  };

  /** A tile's zoom grows inward at the table's edges, so it never spills out. */
  const origin = (e: Element) => `${e.col === 1 ? 'left' : e.col === 18 ? 'right' : 'center'} ${e.row === 1 ? 'top' : e.row === 10 ? 'bottom' : 'center'}`;
  const legendItems = overlay === 'block' ? BLOCKS.map((b) => [b, `blk-${b}`, `${b}-block`]) : CATEGORIES.map((c) => [c, `cat-${c}`, CATEGORY_LABEL[c]]);
  const gridStyle = fit ? ({ '--cell': `${fit.cell}px`, '--row': `${fit.rowH}px`, '--gap': `${fit.gap}px` } as CSSProperties) : undefined;
  const panelStyle = fit && place === 'side' ? { width: fit.panel } : fit && place === 'below' ? { height: fit.panel } : undefined;

  return (
    <div className={`pt is-${place} ${narrow ? 'is-narrow' : ''}`} ref={rootRef}>
      <div className="pt-top">
        <label className="inv-search pt-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Find an element, or list several separated by commas</span>
          <input
            type="search"
            value={d.q ?? ''}
            onChange={(e) => search(e.target.value)}
            placeholder="Find, list (Fe, Cu, O) or H2O"
            title="Type one element to find it, several separated by commas to pick them all, or a formula like H2O to see the compound"
          />
        </label>
        {narrow ? (
          <Select className="pt-mark-select" value={overlay} options={OVERLAYS} onChange={setOverlay} prefix="Color:" label="Color the table by" />
        ) : (
          <Seg value={overlay} options={OVERLAYS} onChange={setOverlay} label="Color the table by" className="seg-sm pt-overlay" />
        )}
        {narrow && !isTrend(overlay) && (
          <Select
            className="pt-mark-select"
            value={marks.length === 1 ? marks[0] : ''}
            options={[{ id: '', label: 'none' }, ...legendItems.map(([k, , label]) => ({ id: k, label }))]}
            onChange={(v) => update({ highlight: v ? [v] : [], q: '' })}
            prefix="Highlight:"
            label="Highlight"
          />
        )}
      </div>
      <ChemChips winId={winId} type="periodicTable" shows={{ q: d.q ?? '', selected: picked }} onPick={update} />
      {/* A narrow window has these as a menu in the top bar instead, so it stays one row. */}
      {(isTrend(overlay) || !narrow) && (
        <div className="pt-legend" role="group" aria-label={isTrend(overlay) ? `${TRENDS[overlay].label} scale` : 'Highlight; shift-click for several'}>
          {isTrend(overlay) ? (
            <HeatLegend t={overlay} />
          ) : (
            legendItems.map(([k, cls, label]) => (
              <button
                key={k}
                type="button"
                className={`pt-chip ${cls}`}
                aria-pressed={marks.includes(k)}
                onClick={(ev) => mark(k, ev.shiftKey || ev.ctrlKey || ev.metaKey)}
                title="Click to highlight; shift-click to highlight several"
              >
                {label}
              </button>
            ))
          )}
        </div>
      )}

      <div className="pt-body" ref={bodyRef}>
        <div className="pt-stage">
          <div className={`pt-grid is-${fit?.tier ?? 'small'}`} ref={gridRef} role="grid" aria-label="Periodic table" style={gridStyle}>
            {ELEMENTS.map((e) => {
              const { cls, style, value } = look(e);
              return (
                <button
                  key={e.z}
                  type="button"
                  data-z={e.z}
                  className={`pt-el ${cls} ${dimmed(e) ? 'is-dim' : ''} ${picked.includes(e.z) ? 'is-selected' : ''}`}
                  style={{ gridRow: e.row, gridColumn: e.col, transformOrigin: origin(e), ...style }}
                  onClick={(ev) => pick(e.z, ev.shiftKey || ev.ctrlKey || ev.metaKey)}
                  onMouseEnter={() => setHover(e.z)}
                  onMouseLeave={() => setHover(null)}
                  onKeyDown={(ev) => {
                    if (ev.key.startsWith('Arrow')) {
                      ev.preventDefault();
                      move(e, ev.key);
                    }
                  }}
                  aria-label={`${e.name}, ${e.symbol}, atomic number ${e.z}${isTrend(overlay) ? `, ${TRENDS[overlay].label.toLowerCase()} ${fmtTrend(overlay, trendValue(overlay, e))}` : ''}`}
                  title={`${e.name} · ${isTrend(overlay) ? fmtTrend(overlay, trendValue(overlay, e)) : fmtMass(e)}`}
                >
                  <span className="pt-z">{e.z}</span>
                  <span className="pt-sym">{e.symbol}</span>
                  {value !== undefined ? <span className="pt-val">{value}</span> : <span className="pt-name">{e.name}</span>}
                </button>
              );
            })}
            <span className="pt-gap-label" style={{ gridRow: 6, gridColumn: 3 }} aria-hidden="true">
              57–71
            </span>
            <span className="pt-gap-label" style={{ gridRow: 7, gridColumn: 3 }} aria-hidden="true">
              89–103
            </span>
            <span className="pt-spacer" style={{ gridRow: 8, gridColumn: '1 / -1' }} aria-hidden="true" />
          </div>
        </div>

        {compact && (
          // A small window: one line about what's picked; the full details open over the table.
          <button type="button" className="pt-strip" onClick={() => setDetailsOpen(true)} aria-expanded={detailsOpen} disabled={!shown && !pickedEls.length}>
            {compound ? (
              <span className="pt-strip-text">
                <b>{compound.pretty}</b> {compound.name ?? ''} · {compound.mass.toFixed(2)} g/mol
              </span>
            ) : pickedEls.length > 1 ? (
              <span className="pt-strip-text">
                <b>{pickedEls.length} elements</b> {pickedEls.map((e) => e.symbol).join(', ')}
              </span>
            ) : shown ? (
              <>
                <span className={`pt-mini pt-mini-sm cat-${shown.category}`} aria-hidden="true">
                  {shown.symbol}
                </span>
                <span className="pt-strip-text">
                  <b>{shown.name}</b> {shown.z} · {fmtMass(shown)}
                </span>
              </>
            ) : (
              <span className="pt-strip-text muted">Tap an element to see it</span>
            )}
            {(shown || pickedEls.length > 0) && (
              <span className="pt-strip-more">
                Details <ChevronUp size={13} />
              </span>
            )}
          </button>
        )}

        <aside
          className={`pt-detail ${shown || pickedEls.length ? '' : 'is-empty'} ${pickedEls.length > 1 ? 'is-multi' : ''} ${compact ? (detailsOpen ? 'is-open' : 'is-folded') : ''}`}
          style={panelStyle}
          aria-live="polite"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && detailsOpen) {
              e.stopPropagation();
              setDetailsOpen(false);
            }
          }}
        >
          {compact && (
            <button type="button" className="btn btn-quiet btn-sm btn-icon pt-detail-x" onClick={() => setDetailsOpen(false)} aria-label="Fold the details away" title="Back to the table (Esc)">
              <ChevronDown size={15} />
            </button>
          )}
          {pickedEls.length > 1 ? (
            <div className="pt-multi">
              <div className="pt-info-name">
                {pickedEls.length} elements
                <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={clear} aria-label="Clear selection">
                  <X size={13} />
                </button>
              </div>
              {compound && <CompoundCard c={compound} onBond={bond} />}
              <Seg
                value={view}
                options={[
                  ...TREND_KEYS.map((t) => ({ id: t, label: TRENDS[t].short, title: `Rank them by ${TRENDS[t].label.toLowerCase()}` })),
                  { id: 'details' as const, label: 'Details', title: 'Mass, block and electron configuration of each' },
                ]}
                onChange={(v) => update({ compare: v })}
                label="Compare the picked elements by"
                className="seg-sm"
              />
              {cmp && isTrend(view) ? (
                <TrendRanking t={view} cmp={cmp} onUnpick={(z) => pick(z, true)} />
              ) : (
                <ul className="pt-picks">
                  {pickedEls.map((e) => (
                    <li key={e.z} className="pt-pick">
                      <span className={`pt-mini cat-${e.category}`} aria-hidden="true">
                        <span className="pt-z">{e.z}</span>
                        {e.symbol}
                      </span>
                      <div className="pt-pick-text">
                        <div className="pt-pick-name">{e.name}</div>
                        <div className="pt-pick-facts">
                          {fmtMass(e)} · {blockOf(e)}-block · {CATEGORY_LABEL[e.category]}
                        </div>
                        <button type="button" className="pt-config-link pt-pick-config" onClick={() => electrons(e)} title="Open in the electron configuration solver">
                          <Config text={electronConfig(e.z)} />
                        </button>
                      </div>
                      <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => pick(e.z, true)} aria-label={`Unpick ${e.name}`}>
                        <X size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {ideas.length > 0 && (
                <div className="pt-ideas">
                  <span className="muted small">Compounds of these:</span>
                  {ideas.map((k) => (
                    <button key={k.formula} type="button" className="chip-btn" onClick={() => sendToBonding(k.formula, winId)} title={`${k.name}: see how it bonds`}>
                      {subscript(k.formula)}
                    </button>
                  ))}
                </div>
              )}
              <div className="pt-actions">
                {!compound && (
                  <button type="button" className="btn btn-sm" onClick={bond} title="How these elements bond: ionic or covalent, Lewis diagram, shape">
                    <Link2 size={13} /> Bond
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => copyText(cmp && isTrend(view) ? rankText(view, cmp) : pickedEls.map(caption).join('\n'), 'Copied')}
                >
                  <Copy size={13} /> Copy all
                </button>
              </div>
            </div>
          ) : shown ? (
            <>
              {compound && <CompoundCard c={compound} onBond={bond} />}
              <div className="pt-card-row">
                <div className={`pt-card cat-${shown.category}`}>
                  <span className="pt-z">{shown.z}</span>
                  <span className="pt-card-sym">{shown.symbol}</span>
                  <span className="pt-card-mass">{fmtMass(shown)}</span>
                </div>
                <button type="button" className="pt-atom" onClick={() => atom(shown)} title={`See ${shown.name} as an atom: electrons circling the nucleus`} aria-label={`Open ${shown.name} in the atom model`}>
                  <AtomCanvas z={shown.z} compact />
                </button>
              </div>
              <div className="pt-info">
                <div className="pt-info-name">
                  {shown.name}
                  {selected && (
                    <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={clear} aria-label="Clear selection">
                      <X size={13} />
                    </button>
                  )}
                </div>
                <div className="pt-info-cat">{CATEGORY_LABEL[shown.category]}</div>
                <dl className="pt-facts">
                  <dt>Atomic number</dt>
                  <dd>{shown.z}</dd>
                  <dt>Atomic mass</dt>
                  <dd>
                    {fmtMass(shown)}
                    {!shown.stable && <span className="muted small"> longest-lived isotope</span>}
                  </dd>
                  <dt>Period · group</dt>
                  <dd>
                    {shown.period} · {shown.group ?? (shown.category === 'lanthanide' ? 'lanthanides' : 'actinides')}
                  </dd>
                  <dt>Block</dt>
                  <dd>{blockOf(shown)}</dd>
                  <dt>Electrons</dt>
                  <dd>
                    <button type="button" className="pt-config-link" onClick={() => electrons(shown)} title="Open in the electron configuration solver: long and short forms, steps, orbital boxes">
                      <Config text={electronConfig(shown.z)} />
                    </button>
                    {shown.z >= 104 && <span className="muted small"> (predicted)</span>}
                  </dd>
                  <dt>Lewis dots</dt>
                  <dd className="pt-lewis-row">
                    <AtomLewis el={shown} dots={valence.count} className="pt-lewis" />
                    <span>
                      {valence.count} valence electron{valence.count === 1 ? '' : 's'}
                      {valence.note && <span className="muted small"> ({valence.note})</span>}
                      {shown.z >= 104 && <span className="muted small"> (predicted)</span>}
                    </span>
                  </dd>
                  {TREND_KEYS.map((t) => (
                    <Fragment key={t}>
                      <dt>{FACT_LABEL[t]}</dt>
                      <dd>{fmtTrend(t, trendValue(t, shown))}</dd>
                    </Fragment>
                  ))}
                </dl>
                {selected && (
                  <div className="pt-actions">
                    <button type="button" className="btn btn-sm" onClick={() => copyText(caption(shown), 'Copied')}>
                      <Copy size={13} /> Copy
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => electrons(shown)} title="Work out its electron configuration, long and short, with steps">
                      <Orbit size={13} /> Electrons
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => atom(shown)} title="See it as a Bohr model, electrons circling the nucleus">
                      <Orbit size={13} /> Atom
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => decay(shown)} title="Open in the nuclear decay tool">
                      <Atom size={13} /> Decay it
                    </button>
                    {!compound && (
                      <button type="button" className="btn btn-sm" onClick={bond} title={`How ${shown.name.toLowerCase()} bonds (H₂, O₂, Cl₂…), and the compounds it makes`}>
                        <Link2 size={13} /> Bond
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="muted small">
              Point at an element to peek; click to pin it. Shift-click to pick several, or search a list like <b>Fe, Cu, O</b>, to rank them by
              radius, electronegativity or ionization energy.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
