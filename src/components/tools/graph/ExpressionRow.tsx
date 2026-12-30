import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Link2, ChevronDown, ChevronRight, Copy, Eye, EyeOff, FolderClosed, GripVertical, Lightbulb, MoreHorizontal, Pause, Play, Plus, Trash2, X } from 'lucide-react';
import { Grab } from '../../../links/Grab';
import { formatNumber } from '../../../math/expression';
import type { LineResult } from '../../../math/graph/program';
import { REG_MODELS, type RegModelId } from '../../../math/graph/regModels';
import { MathField, type FieldApi } from './mathfield/MathField';
import { GRAPH_COLORS, type GraphEquation } from '../bridge';
import { DEFAULT_STYLE, type LineStyle } from './types';
import type { Dash } from './render';
import { Slider } from '../../ui/controls/Slider';
import { Select } from '../../ui/controls/Select';

/** More colors than the defaults, still muted. */
export const PALETTE = [...GRAPH_COLORS, '#24232b', '#c0546f', '#6f9a3a', '#d08a2c'];

export interface RowHandlers {
  onText: (text: string) => void;
  onPatch: (patch: Partial<GraphEquation>, mergeKey?: string) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onEnter: () => void;
  onNav: (dir: 'up' | 'down') => void;
  onFocus: () => void;
  onEmptyBackspace: () => void;
  onAddSliders: (names: string[]) => void;
  onSlide: (value: number, done: boolean) => void;
  onPlay: () => void;
  onExplain: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  /** Adds lines right after this one (a residual plot). */
  onAddLines: (texts: string[]) => void;
  /** A table's Fit menu: adds a regression line for the columns. */
  onFit: (model: RegModelId, x: string, y: string) => void;
}

interface Props extends RowHandlers {
  eq: GraphEquation;
  result?: LineResult;
  n: number;
  ghost?: boolean;
  selected: boolean;
  inFolder: boolean;
  hiddenByFolder: boolean;
  playing: boolean;
  /** The slider's value while it's being dragged or played. */
  liveValue?: number;
  fieldRef: (api: FieldApi | null) => void;
  canExplain: boolean;
  /** Letters it uses that come from linked windows, with their values. */
  linked?: { name: string; text: string; from: string }[];
}

const SUB_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
/** x_1 and a_{12} as x₁ and a₁₂, for messages and chips. */
export const prettyNames = (s: string) => s.replace(/([A-Za-zα-ωθ])_\{?(\d+)\}?/g, (_, v: string, d: string) => v + [...d].map((c) => SUB_DIGITS[+c]).join(''));

export const sliderRange = (eq: GraphEquation, value: number) => {
  const num = (s: string | undefined, d: number) => {
    const v = s?.trim() ? Number(s.replace('−', '-')) : NaN;
    return Number.isFinite(v) ? v : d;
  };
  let min = num(eq.slider?.min, -10);
  let max = num(eq.slider?.max, 10);
  if (value < min) min = Math.floor(value);
  if (value > max) max = Math.ceil(value);
  const step = num(eq.slider?.step, 0);
  return { min, max, step };
};

/** A slider value as the text of its line: tidy, never 0.30000000000000004. */
export function sliderText(v: number, step: number): number {
  if (step > 0) {
    const digits = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
    return +(Math.round(v / step) * step).toFixed(Math.min(digits, 10));
  }
  return +v.toFixed(Math.abs(v) >= 100 ? 1 : 2);
}

export function ExpressionRow(p: Props) {
  const { eq, result, ghost } = p;
  const kind = eq.kind ?? 'expr';
  const [menu, setMenu] = useState(false);
  const status = result?.status;
  const plotTypes = new Set(result?.plots.map((pl) => pl.type));
  const hasFill = !!result?.plots.some((pl) => 'fill' in pl && pl.fill);
  const hasPoints = plotTypes.has('point') || !!eq.points?.length || kind === 'table';
  const hasRange = plotTypes.has('param') || plotTypes.has('polar');
  const drawn = !!result?.plots.length || !!eq.points?.length;

  const cls = ['gp-row', `is-${kind}`, p.selected ? 'is-selected' : '', !eq.visible || p.hiddenByFolder ? 'is-hidden' : '', p.inFolder ? 'in-folder' : '', ghost ? 'is-ghost' : '', status === 'error' ? 'has-error' : ''].join(' ');

  if (kind === 'folder') return <FolderRow {...p} />;

  return (
    <div className={cls} data-row={eq.id} onFocusCapture={p.onFocus}>
      <div className="gp-row-gutter">
        {!ghost && (
          <button type="button" className="gp-grip" onPointerDown={p.onDragStart} aria-label="Drag to reorder" tabIndex={-1}>
            <GripVertical size={12} />
          </button>
        )}
        <span className="gp-row-n">{p.n}</span>
        {kind === 'expr' && !ghost && (drawn || result?.slider) && !result?.slider ? (
          <button
            type="button"
            className="gp-swatch"
            style={{ '--c': eq.color } as React.CSSProperties}
            onClick={() => p.onPatch({ visible: !eq.visible })}
            aria-label={eq.visible ? 'Hide this line' : 'Show this line'}
            aria-pressed={eq.visible}
            title={eq.visible ? 'Hide' : 'Show'}
          >
            {eq.visible ? <Eye size={11} /> : <EyeOff size={11} />}
          </button>
        ) : kind === 'table' ? (
          <button type="button" className="gp-swatch" style={{ '--c': eq.color } as React.CSSProperties} onClick={() => p.onPatch({ visible: !eq.visible })} aria-label={eq.visible ? 'Hide the table points' : 'Show the table points'} aria-pressed={eq.visible}>
            {eq.visible ? <Eye size={11} /> : <EyeOff size={11} />}
          </button>
        ) : null}
      </div>

      <div className="gp-row-main">
        {kind === 'expr' && (
          <MathField
            ref={p.fieldRef}
            value={eq.text}
            onChange={p.onText}
            onEnter={p.onEnter}
            onNav={p.onNav}
            onEmptyBackspace={p.onEmptyBackspace}
            label={ghost ? 'New expression' : `Expression ${p.n}`}
            placeholder={ghost ? (p.n === 1 ? 'Type an equation, like y = x²' : '') : undefined}
          />
        )}
        {kind === 'note' && (
          <textarea
            className="gp-note"
            value={eq.text}
            rows={Math.max(1, eq.text.split('\n').length)}
            placeholder="A note"
            aria-label={`Note ${p.n}`}
            onChange={(e) => p.onPatch({ text: e.target.value }, `note-${eq.id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !eq.text) {
                e.preventDefault();
                p.onEmptyBackspace();
              }
            }}
          />
        )}
        {kind === 'table' && <TableEditor eq={eq} result={result} onPatch={p.onPatch} onFit={p.onFit} />}

        {result?.slider && <SliderControl eq={eq} name={result.slider.name} value={p.liveValue ?? result.slider.value} playing={p.playing} onSlide={p.onSlide} onPlay={p.onPlay} onPatch={p.onPatch} />}

        {hasRange && (
          <div className="gp-domain">
            <RangeInput value={eq.domain?.min ?? ''} placeholder="0" label={`${plotTypes.has('polar') ? 'θ' : 't'} from`} onChange={(v) => p.onPatch({ domain: { ...eq.domain, min: v } }, `dom-${eq.id}`)} />
            <span>
              ≤ <i>{plotTypes.has('polar') ? 'θ' : 't'}</i> ≤
            </span>
            <RangeInput value={eq.domain?.max ?? ''} placeholder="2π" label="to" onChange={(v) => p.onPatch({ domain: { ...eq.domain, max: v } }, `dom-${eq.id}`)} />
            {eq.link && eq.label && <span className="gp-link-name">{eq.label}</span>}
          </div>
        )}
        {!hasRange && eq.link && eq.label && <div className="gp-domain"><span className="gp-link-name">{eq.label}</span></div>}

        {status === 'error' && result?.error && (
          <div className="gp-error" role="status">
            <AlertCircle size={12} aria-hidden="true" />
            <span>{prettyNames(result.error)}</span>
            {result.missing && result.missing.length > 0 && (
              <span className="gp-add-sliders">
                add slider:
                {result.missing.map((m) => (
                  <button key={m} type="button" className="gp-chip" onClick={() => p.onAddSliders([m])} aria-label={`Add a slider for ${m}`}>
                    {prettyNames(m)}
                  </button>
                ))}
                {result.missing.length > 1 && (
                  <button type="button" className="gp-chip is-all" onClick={() => p.onAddSliders(result.missing!)}>
                    all
                  </button>
                )}
              </span>
            )}
          </div>
        )}
        {result?.value && status === 'ok' && <div className="gp-value">= <Grab text={result.value}>{result.value}</Grab></div>}
        {!!p.linked?.length && status === 'ok' && (
          <div className="gp-linked">
            <Link2 size={11} aria-hidden="true" />
            {p.linked.map((l, i) => (
              <span key={l.name} title={`From ${l.from}`}>
                {i > 0 && ', '}
                <b>{l.name}</b> = {l.text} <span className="gp-linked-from">from {l.from}</span>
              </span>
            ))}
          </div>
        )}
        {result?.regression && <RegressionReadout reg={result.regression} onAddLines={p.onAddLines} />}
      </div>

      {!ghost && (
        <div className="gp-row-tools">
          {p.canExplain && (
            <button type="button" className="btn btn-quiet btn-sm btn-icon gp-explain" onClick={p.onExplain} aria-label="Explain this curve" title="Explain this curve">
              <Lightbulb size={13} />
            </button>
          )}
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setMenu(!menu)} aria-label="Style and options" aria-expanded={menu} title="Style and options">
            <MoreHorizontal size={14} />
          </button>
          <button type="button" className="btn btn-quiet btn-sm btn-icon gp-remove" onClick={p.onRemove} aria-label="Remove this line" title="Remove">
            <X size={13} />
          </button>
        </div>
      )}
      {menu && <StyleMenu eq={eq} hasFill={hasFill} hasPoints={hasPoints} hasCurve={!!result?.plots.some((pl) => pl.type !== 'point')} onPatch={p.onPatch} onDuplicate={p.onDuplicate} onRemove={p.onRemove} onClose={() => setMenu(false)} />}
    </div>
  );
}

function RangeInput({ value, placeholder, label, onChange }: { value: string; placeholder: string; label: string; onChange: (v: string) => void }) {
  return <input className="gp-mini-input" value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} spellCheck={false} />;
}

function SliderControl({ eq, name, value, playing, onSlide, onPlay, onPatch }: { eq: GraphEquation; name: string; value: number; playing: boolean; onSlide: (v: number, done: boolean) => void; onPlay: () => void; onPatch: Props['onPatch'] }) {
  const { min, max, step } = sliderRange(eq, value);
  const [edit, setEdit] = useState(false);
  return (
    <div className="gp-slider">
      <button type="button" className="btn btn-quiet btn-sm btn-icon gp-play" onClick={onPlay} aria-label={playing ? `Pause ${name}` : `Play ${name}`} aria-pressed={playing}>
        {playing ? <Pause size={12} /> : <Play size={12} />}
      </button>
      {edit ? (
        <input className="gp-mini-input" defaultValue={eq.slider?.min ?? String(min)} aria-label={`Lowest ${name}`} onChange={(e) => onPatch({ slider: { ...eq.slider, min: e.target.value } }, `sl-${eq.id}`)} />
      ) : (
        <button type="button" className="gp-slider-end" onClick={() => setEdit(true)} title="Change the range">
          {formatNumber(min)}
        </button>
      )}
      <Slider
        className="gp-range"
        min={min}
        max={max}
        step={step || (max - min) / 1000}
        value={value}
        aria-label={`${name}, from ${min} to ${max}`}
        onChange={(v) => onSlide(v, false)}
        onPointerUp={(e) => onSlide(Number((e.target as HTMLInputElement).value), true)}
        onKeyUp={(e) => onSlide(Number((e.target as HTMLInputElement).value), true)}
        onBlur={(e) => onSlide(Number(e.target.value), true)}
      />
      {edit ? (
        <>
          <input className="gp-mini-input" defaultValue={eq.slider?.max ?? String(max)} aria-label={`Highest ${name}`} onChange={(e) => onPatch({ slider: { ...eq.slider, max: e.target.value } }, `sl-${eq.id}`)} />
          <label className="gp-step">
            step
            <input className="gp-mini-input" defaultValue={eq.slider?.step ?? ''} placeholder="any" aria-label={`Step for ${name}`} onChange={(e) => onPatch({ slider: { ...eq.slider, step: e.target.value } }, `sl-${eq.id}`)} />
          </label>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setEdit(false)} aria-label="Done changing the range">
            <X size={12} />
          </button>
        </>
      ) : (
        <button type="button" className="gp-slider-end" onClick={() => setEdit(true)} title="Change the range">
          {formatNumber(max)}
        </button>
      )}
    </div>
  );
}

type Regression = NonNullable<LineResult['regression']>;

const fmtStat = (v: number, digits = 4) => formatNumber(+v.toFixed(digits));
const fmtVal = (v: number) => (Number.isFinite(v) ? formatNumber(+v.toPrecision(6)) : '');

/** Under a regression line: the fitted letters, how well it fits, and its residuals. */
function RegressionReadout({ reg, onAddLines }: { reg: Regression; onAddLines: (texts: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const linear = reg.r !== undefined;
  const model = reg.model && REG_MODELS.find((m) => m.id === reg.model);
  return (
    <div className="gp-regression-wrap">
      <div className="gp-regression">
        {reg.params.map((r) => (
          <span key={r.name}>
            <i>{prettyNames(r.name)}</i> = {fmtVal(r.value)}
          </span>
        ))}
        {Number.isFinite(reg.r2) && (
          <span title="How much of the spread in y the model explains: 1 is a perfect fit">
            {linear ? <i>r</i> : <i>R</i>}² = {fmtStat(reg.r2)}
          </span>
        )}
        {linear && Number.isFinite(reg.r!) && (
          <span title="Correlation: its sign matches the slope">
            <i>r</i> = {fmtStat(reg.r!)}
          </span>
        )}
      </div>
      <div className="gp-regression-tools">
        {model && <span className="gp-regression-model">{model.name}</span>}
        <button type="button" className="btn btn-quiet btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Residuals
        </button>
        {reg.residualName && reg.xName && (
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => onAddLines([`(${reg.xName}, ${reg.residualName})`])} title={`Adds (${prettyNames(reg.xName)}, ${prettyNames(reg.residualName)}): each point's residual against its x`}>
            Plot residuals
          </button>
        )}
      </div>
      {open && (
        <div className="gp-table-wrap">
          <p className="gp-regression-note">
            Residual = actual <i>y</i> − predicted <i>y</i>. A good model leaves residuals scattered around 0 with no pattern.
            {reg.residualName && (
              <>
                {' '}They're in the list <i>{prettyNames(reg.residualName)}</i>.
              </>
            )}
          </p>
          <table className="gp-table gp-resid-table">
            <thead>
              <tr>
                {reg.xs && <th>{prettyNames(reg.xName ?? 'x')}</th>}
                <th>actual</th>
                <th>predicted</th>
                <th>residual</th>
              </tr>
            </thead>
            <tbody>
              {reg.observed.map((y, k) =>
                Number.isFinite(y) ? (
                  <tr key={k}>
                    {reg.xs && <td>{fmtVal(reg.xs[k])}</td>}
                    <td>{fmtVal(y)}</td>
                    <td>{fmtVal(reg.predicted[k])}</td>
                    <td className={reg.residuals[k] < 0 ? 'is-neg' : ''}>{fmtVal(reg.residuals[k])}</td>
                  </tr>
                ) : null,
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** A table's Fit menu: pick a model (and which column is y, when there are several). */
function FitMenu({ cols, onFit }: { cols: { name: string }[]; onFit: Props['onFit'] }) {
  const [open, setOpen] = useState(false);
  const names = cols.map((c) => c.name.replace(/\s+/g, '')).filter(Boolean);
  const [yName, setYName] = useState('');
  const x = names[0];
  const ys = names.slice(1);
  const y = ys.includes(yName) ? yName : ys[0];
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      // The y column list renders outside the menu (into .stage); picking from it isn't "outside".
      if (!wrap.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.select-pop')) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  if (!x || !y) return null;
  return (
    <div className="gp-fit" ref={wrap}>
      <button type="button" className="btn btn-quiet btn-sm" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)} title="Find the curve of best fit for these columns">
        Fit a curve <ChevronDown size={12} />
      </button>
      {open && (
        <div className="gp-popover gp-add-menu gp-fit-menu" role="menu" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          {ys.length > 1 && (
            <label className="gp-fit-y">
              y column
              <Select value={y} options={ys.map((n) => ({ id: n, label: prettyNames(n) }))} onChange={setYName} label="y column" />
            </label>
          )}
          {REG_MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onFit(m.id, x, y);
                setOpen(false);
              }}
            >
              <span>{m.name}</span>
              <span className="gp-fit-shape">{m.shape}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TableEditor({ eq, result, onPatch, onFit }: { eq: GraphEquation; result?: LineResult; onPatch: Props['onPatch']; onFit: Props['onFit'] }) {
  const cols = eq.table?.cols ?? [];
  const rows = Math.max(0, ...cols.map((c) => c.cells.length)) + 1;
  const wrap = useRef<HTMLDivElement>(null);
  const setCols = (next: typeof cols, merge = true) => onPatch({ table: { cols: next } }, merge ? `tbl-${eq.id}` : undefined);
  const setCell = (k: number, r: number, v: string) => {
    const next = cols.map((c, j) => {
      if (j !== k) return c;
      const cells = [...c.cells];
      while (cells.length <= r) cells.push('');
      cells[r] = v;
      // Drop empty rows at the bottom.
      while (cells.length && !cells[cells.length - 1].trim()) cells.pop();
      return { ...c, cells };
    });
    setCols(next);
  };
  const focusCell = (k: number, r: number) => wrap.current?.querySelector<HTMLInputElement>(`[data-cell="${k}:${r}"]`)?.focus();
  return (
    <>
      <div className="gp-table-wrap" ref={wrap}>
        <table className="gp-table">
          <thead>
            <tr>
              {cols.map((c, k) => (
                <th key={k}>
                  <input value={c.name} aria-label={`Column ${k + 1} name`} spellCheck={false} onChange={(e) => setCols(cols.map((cc, j) => (j === k ? { ...cc, name: e.target.value } : cc)))} />
                </th>
              ))}
              <th className="gp-table-add">
                <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setCols([...cols, { name: nextColName(cols), cells: [] }], false)} aria-label="Add a column">
                  <Plus size={12} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, r) => (
              <tr key={r}>
                {cols.map((c, k) => {
                  const computed = result?.computed?.[k];
                  const err = result?.cellErrors?.[`${k}:${r}`];
                  if (computed) {
                    const v = computed[r];
                    return (
                      <td key={k} className="is-computed">
                        {r < rows - 1 && Number.isFinite(v) ? formatNumber(+v.toPrecision(6)) : ''}
                      </td>
                    );
                  }
                  return (
                    <td key={k} className={err ? 'has-error' : ''} title={err}>
                      <input
                        data-cell={`${k}:${r}`}
                        value={c.cells[r] ?? ''}
                        aria-label={`${c.name || `column ${k + 1}`}, row ${r + 1}`}
                        inputMode="decimal"
                        spellCheck={false}
                        onChange={(e) => setCell(k, r, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'ArrowDown') {
                            e.preventDefault();
                            focusCell(k, r + 1);
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            focusCell(k, r - 1);
                          }
                        }}
                      />
                    </td>
                  );
                })}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FitMenu cols={cols} onFit={onFit} />
    </>
  );
}

/** x₁, y₁ … then x₂, y₂ for the next table's style of names. */
function nextColName(cols: { name: string }[]): string {
  const sub = /_(\d+)$/.exec(cols[0]?.name ?? '')?.[1] ?? '1';
  for (const letter of ['y', 'z', 'w', 'v', 'u']) {
    const name = `${letter}_${sub}`;
    if (!cols.some((c) => c.name === name)) return name;
  }
  return `c_${cols.length + 1}`;
}

function FolderRow(p: Props) {
  const { eq } = p;
  return (
    <div className={`gp-row is-folder ${!eq.visible ? 'is-hidden' : ''}`} data-row={eq.id} onFocusCapture={p.onFocus}>
      <div className="gp-row-gutter">
        <button type="button" className="gp-grip" onPointerDown={p.onDragStart} aria-label="Drag to reorder" tabIndex={-1}>
          <GripVertical size={12} />
        </button>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => p.onPatch({ collapsed: !eq.collapsed })} aria-label={eq.collapsed ? 'Open the folder' : 'Close the folder'} aria-expanded={!eq.collapsed}>
          {eq.collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>
      <div className="gp-row-main gp-folder-main">
        <FolderClosed size={14} aria-hidden="true" />
        <input className="gp-folder-title" value={eq.text} placeholder="Folder" aria-label="Folder name" onChange={(e) => p.onPatch({ text: e.target.value }, `fold-${eq.id}`)} />
      </div>
      <div className="gp-row-tools">
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => p.onPatch({ visible: !eq.visible })} aria-label={eq.visible ? 'Hide everything in this folder' : 'Show this folder'} aria-pressed={eq.visible}>
          {eq.visible ? <Eye size={13} /> : <EyeOff size={13} />}
        </button>
        <button type="button" className="btn btn-quiet btn-sm btn-icon gp-remove" onClick={p.onRemove} aria-label="Remove the folder (its lines stay)">
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

function StyleMenu({ eq, hasFill, hasPoints, hasCurve, onPatch, onDuplicate, onRemove, onClose }: { eq: GraphEquation; hasFill: boolean; hasPoints: boolean; hasCurve: boolean; onPatch: Props['onPatch']; onDuplicate: () => void; onRemove: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const s = { ...DEFAULT_STYLE, ...eq.style };
  const set = (patch: Partial<LineStyle>) => onPatch({ style: { ...eq.style, ...patch } }, `style-${eq.id}`);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[aria-label="Style and options"]')) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, []);
  return (
    <div className="gp-menu" ref={ref} role="dialog" aria-label="Style">
      <div className="gp-menu-colors" role="radiogroup" aria-label="Color">
        {PALETTE.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={eq.color === c} className={`gp-color ${eq.color === c ? 'is-on' : ''}`} style={{ '--c': c } as React.CSSProperties} onClick={() => onPatch({ color: c })} aria-label={`Color ${c}`} />
        ))}
      </div>
      {hasCurve && (
        <>
          <div className="gp-menu-row" role="radiogroup" aria-label="Line style">
            {(['solid', 'dashed', 'dotted'] as Dash[]).map((d) => (
              <button key={d} type="button" role="radio" aria-checked={s.dash === d} className={`gp-seg ${s.dash === d ? 'is-on' : ''}`} onClick={() => set({ dash: d })}>
                <svg width="30" height="8" aria-hidden="true">
                  <line x1="2" y1="4" x2="28" y2="4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={d === 'dashed' ? '6 4' : d === 'dotted' ? '0.5 4' : undefined} />
                </svg>
                <span className="sr-only">{d}</span>
              </button>
            ))}
          </div>
          <label className="gp-menu-range">
            Thickness
            <Slider min={1} max={7} step={0.5} value={s.width} format={(v) => `${v}px`} aria-label="Thickness" onChange={(v) => set({ width: v })} />
          </label>
          <label className="gp-menu-range">
            Opacity
            <Slider min={0.1} max={1} step={0.05} value={s.opacity} format={(v) => `${Math.round(v * 100)}%`} aria-label="Opacity" onChange={(v) => set({ opacity: v })} />
          </label>
        </>
      )}
      {hasFill && (
        <label className="gp-menu-range">
          Shading
          <Slider min={0} max={0.8} step={0.02} value={s.fill} format={(v) => `${Math.round(v * 100)}%`} aria-label="Shading" onChange={(v) => set({ fill: v })} />
        </label>
      )}
      {hasPoints && (
        <>
          <div className="gp-menu-row" role="radiogroup" aria-label="Point style">
            {(['filled', 'open', 'cross'] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={s.point === k} className={`gp-seg ${s.point === k ? 'is-on' : ''}`} onClick={() => set({ point: k })}>
                {k === 'filled' ? '●' : k === 'open' ? '○' : '×'}
                <span className="sr-only">{k}</span>
              </button>
            ))}
          </div>
          <label className="gp-menu-check">
            <input type="checkbox" role="switch" checked={s.coords || !!eq.points?.length} onChange={(e) => set({ coords: e.target.checked })} disabled={!!eq.points?.length} />
            Show coordinates
          </label>
          <label className="gp-menu-text">
            Label
            <input value={eq.label ?? ''} placeholder="like A" onChange={(e) => onPatch({ label: e.target.value || undefined }, `label-${eq.id}`)} />
          </label>
        </>
      )}
      <div className="gp-menu-actions">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => (onDuplicate(), onClose())}>
          <Copy size={12} /> Duplicate
        </button>
        <button type="button" className="btn btn-quiet btn-sm gp-danger" onClick={() => (onRemove(), onClose())}>
          <Trash2 size={12} /> Delete
        </button>
      </div>
    </div>
  );
}
