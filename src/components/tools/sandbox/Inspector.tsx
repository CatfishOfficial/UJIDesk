/**
 * The sandbox's inspector: the selected thing's numbers, or, with nothing
 * selected, the world's (gravity, air, the ground) and a starter's numbers.
 */
import { Trash2 } from 'lucide-react';
import { CHANGEABLE, changeableOf } from '../../../physics/sandbox/laws';
import { equationMarkup } from '../../../math/formula/sheet';
import { MathView } from '../../ui/MathView';
import { GRAVITY, isBody, type BodyEl, type El, type End, type Setup } from '../../../physics/sandbox/model';
import { STARTERS, isStarterId, paramsWithDefaults } from '../../../physics/sandbox/presets';
import { Seg } from '../problem/fields';
import { NumField, Switch } from './Field';
import { infoOf, labelOf } from './kinds';

interface Props {
  setup: Setup;
  selected: string | null;
  /** A change to the setup, with a key so one field's typing is one undo step. */
  onChange: (next: Setup, merge: string) => void;
  onStarter: (params: Record<string, number>) => void;
  onDelete: (id: string) => void;
  editable: boolean;
  /** The starter's numbers can't change mid-run (they rebuild the whole setup). */
  atStart: boolean;
  /** Laws rewritten in a linked Formula window that read, like 'ball1:W'. */
  rewritten?: string[];
  onPutBack?: (key: string) => void;
}

const LAW_TITLE: Record<string, string> = { g: 'Gravity', W: 'Weight', drag: 'Air drag', springF: 'Hooke’s law', pushF: 'The push' };

/** The laws of one element (or the world) that were rewritten, each with a way back. */
function Rewritten({ setup, id, keys, onPutBack }: { setup: Setup; id: string; keys: string[]; onPutBack?: (key: string) => void }) {
  const mine = keys.filter((k) => k.split(':')[0] === id);
  if (!mine.length) return null;
  return (
    <section className="sbx-panel sbx-laws">
      <h3>
        <span className="sbx-law-f" aria-hidden>
          ƒ
        </span>{' '}
        Your {mine.length > 1 ? 'laws' : 'law'}
      </h3>
      {mine.map((k) => {
        const c = changeableOf(setup, k)!;
        const def = CHANGEABLE[c];
        const m = equationMarkup(`${def.lhs} = ${setup.laws?.[k] ?? ''}`, def.letters);
        return (
          <div key={k} className="sbx-law">
            <span className="sbx-hint">{LAW_TITLE[c]}</span>
            {m ? <MathView m={m} /> : <code>{setup.laws?.[k]}</code>}
            {onPutBack && (
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => onPutBack(k)}>
                Put back the usual law
              </button>
            )}
          </div>
        );
      })}
      <p className="sbx-hint">Rewritten in a linked Formula window.</p>
    </section>
  );
}

const G_PRESETS = [
  { id: 'earth', label: 'Earth' },
  { id: 'moon', label: 'Moon' },
  { id: 'mars', label: 'Mars' },
  { id: 'none', label: 'None' },
] as const;

export function Inspector({ setup, selected, onChange, onStarter, onDelete, editable, atStart, rewritten = [], onPutBack }: Props) {
  const el = selected ? setup.els.find((e) => e.id === selected) : undefined;
  const patch = (e: El, p: Partial<El>, key: string) => onChange({ ...setup, els: setup.els.map((x) => (x.id === e.id ? ({ ...x, ...p } as El) : x)) }, `sbx:${e.id}:${key}`);
  const num = (e: El, key: string, label: string, opts: { symbol?: string; unit?: string; min: number; max: number }) => (
    <NumField key={key} label={label} {...opts} value={(e as unknown as Record<string, number>)[key]} onCommit={(v) => patch(e, { [key]: v } as Partial<El>, key)} />
  );
  const nameOf = (end: End) => ('world' in end ? 'a fixed point' : labelOf(setup.els.find((x) => x.id === end.body) ?? { id: end.body, kind: 'ball' }));

  if (!el) {
    const w = setup.world;
    const gPreset = (Object.entries(GRAVITY).find(([, v]) => v === w.g)?.[0] ?? '') as (typeof G_PRESETS)[number]['id'] | '';
    const setWorld = (p: Partial<Setup['world']>, key: string) => onChange({ ...setup, world: { ...w, ...p } }, `sbx:world:${key}`);
    const st = setup.starter && isStarterId(setup.starter.id) ? STARTERS[setup.starter.id] : null;
    const sp = st ? paramsWithDefaults(st, setup.starter!.params) : null;
    return (
      <aside className="sbx-inspector" aria-label="Settings">
        {st && sp && (
          <section className="sbx-panel">
            <h3>{st.label}</h3>
            <p className="sbx-hint">{st.blurb}</p>
            {!atStart && <p className="sbx-hint">Reset to change these.</p>}
            <div className={`sbx-fields${atStart ? '' : ' is-off'}`}>
              {st.params.map((d) =>
                d.toggle ? (
                  <Seg key={d.key} label={d.label} value={sp[d.key] >= 0.5 ? '1' : '0'} onChange={(v) => onStarter({ ...sp, [d.key]: Number(v) })} options={[{ id: '0', label: d.toggle[0] }, { id: '1', label: d.toggle[1] }]} />
                ) : (
                  <NumField key={d.key} label={d.label} symbol={d.symbol} unit={d.unit} value={sp[d.key]} min={d.min} max={d.max} onCommit={(v) => atStart && onStarter({ ...sp, [d.key]: v })} />
                ),
              )}
            </div>
          </section>
        )}
        <section className="sbx-panel">
          <h3>The world</h3>
          <Seg label="Gravity" className="seg-grid sbx-gravity" value={gPreset as 'earth'} onChange={(v) => setWorld({ g: GRAVITY[v] }, 'g')} options={G_PRESETS.map((x) => ({ ...x }))} />
          <div className="sbx-fields">
            <NumField label="Gravity" symbol="g" unit="m/s²" value={w.g} min={0} max={50} onCommit={(v) => setWorld({ g: v }, 'g')} />
            <NumField label="Air drag" symbol="k" unit="kg/m" value={w.air} min={0} max={1} onCommit={(v) => setWorld({ air: v }, 'air')} title="Every moving thing feels a force k v² against its motion." />
          </div>
          <Switch label="Ground" checked={w.ground} onChange={(v) => setWorld({ ground: v }, 'ground')} />
          {w.ground && <NumField label="Ground friction" symbol="μ" value={w.groundMu} min={0} max={2} onCommit={(v) => setWorld({ groundMu: v }, 'groundMu')} />}
        </section>
        <Rewritten setup={setup} id="world" keys={rewritten} onPutBack={onPutBack} />
        <p className="sbx-hint sbx-tips">Click something to change it. Drag empty space to look around; scroll to zoom. Link a Formula window to see the formulas behind it all.</p>
      </aside>
    );
  }

  const info = infoOf(el.kind);
  const body = (b: BodyEl) => (
    <>
      <div className="sbx-fields">
        {b.kind === 'ball' ? num(b, 'r', 'Radius', { symbol: 'r', unit: 'm', min: 0.02, max: 20 }) : [num(b, 'w', 'Width', { unit: 'm', min: 0.04, max: 40 }), num(b, 'h', 'Height', { unit: 'm', min: 0.04, max: 40 })]}
        {num(b, 'm', 'Mass', { symbol: 'm', unit: 'kg', min: 0.01, max: 10000 })}
        {num(b, 'e', 'Bounciness', { symbol: 'e', min: 0, max: 1 })}
        {b.kind !== 'cart' && num(b, 'mu', 'Friction with other bodies', { symbol: 'μ', min: 0, max: 2 })}
        {b.kind !== 'ball' && num(b, 'angle', 'Turned', { unit: '°', min: -3600, max: 3600 })}
      </div>
      <Switch label="Held in place" checked={b.fixed} onChange={(v) => patch(b, { fixed: v }, 'fixed')} title="It never moves, but things can hang from it or bump into it." />
      {!b.fixed && (
        <div className="sbx-fields">
          {num(b, 'v0', atStart ? 'Starts at' : 'Moving at', { symbol: 'v', unit: 'm/s', min: 0, max: 500 })}
          {num(b, 'v0Angle', 'In the direction', { unit: '°', min: -360, max: 360 })}
        </div>
      )}
      <div className="sbx-fields">
        {num(b, 'x', 'Across', { symbol: 'x', unit: 'm', min: -1000, max: 1000 })}
        {num(b, 'y', 'Up', { symbol: 'y', unit: 'm', min: -1000, max: 1000 })}
      </div>
    </>
  );

  return (
    <aside className="sbx-inspector" aria-label={`${labelOf(el)} settings`}>
      <section className="sbx-panel">
        <div className="sbx-panel-head">
          <h3>{labelOf(el)}</h3>
          {editable && (
            <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => onDelete(el.id)} aria-label={`Take away ${labelOf(el)}`} title="Take it away (Delete)">
              <Trash2 size={14} />
            </button>
          )}
        </div>
        <p className="sbx-hint">{info.blurb}</p>
        <fieldset className="sbx-set" disabled={!editable}>
          {isBody(el) && body(el)}
          {el.kind === 'ramp' && (
            <div className="sbx-fields">
              {num(el, 'angle', 'Angle', { symbol: 'θ', unit: '°', min: 1, max: 85 })}
              {num(el, 'length', 'Slope length', { symbol: 'L', unit: 'm', min: 0.1, max: 200 })}
              {num(el, 'mu', 'Friction', { symbol: 'μ', min: 0, max: 2 })}
              <Switch label="Rises to the right" checked={!!el.flip} onChange={(v) => patch(el, { flip: v || undefined }, 'flip')} />
            </div>
          )}
          {el.kind === 'platform' && (
            <div className="sbx-fields">
              {num(el, 'length', 'Width', { unit: 'm', min: 0.1, max: 200 })}
              {num(el, 'angle', 'Tilt', { unit: '°', min: -180, max: 180 })}
              {num(el, 'mu', 'Friction', { symbol: 'μ', min: 0, max: 2 })}
            </div>
          )}
          {el.kind === 'spring' && (
            <div className="sbx-fields">
              {num(el, 'k', 'Spring constant', { symbol: 'k', unit: 'N/m', min: 0.1, max: 100000 })}
              {num(el, 'rest', 'Relaxed length', { symbol: 'L₀', unit: 'm', min: 0.01, max: 200 })}
              {num(el, 'damping', 'Damping', { symbol: 'b', unit: 'N·s/m', min: 0, max: 1000 })}
            </div>
          )}
          {el.kind === 'rope' && <div className="sbx-fields">{num(el, 'length', 'Length', { symbol: 'L', unit: 'm', min: 0.02, max: 200 })}</div>}
          {el.kind === 'pulley' && <div className="sbx-fields">{num(el, 'r', 'Wheel radius', { symbol: 'r', unit: 'm', min: 0.02, max: 5 })}</div>}
          {el.kind === 'push' && (
            <div className="sbx-fields">
              {num(el, 'F', 'Force', { symbol: 'F', unit: 'N', min: 0, max: 100000 })}
              {num(el, 'angle', 'Direction', { unit: '°', min: -360, max: 360 })}
              {num(el, 'start', 'Starts at', { symbol: 't', unit: 's', min: 0, max: 600 })}
              {num(el, 'duration', 'Lasts (0 = always)', { unit: 's', min: 0, max: 600 })}
            </div>
          )}
          {el.kind === 'probe' && <Seg label="Reads height at" value={el.ref} onChange={(v) => patch(el, { ref: v }, 'ref')} options={[{ id: 'center', label: 'The middle' }, { id: 'bottom', label: 'The bottom' }]} />}
          {el.kind === 'gate' && (
            <div className="sbx-fields">
              {num(el, 'angle', 'Tilt', { unit: '°', min: -180, max: 180 })}
              {num(el, 'length', 'Length', { unit: 'm', min: 0.05, max: 50 })}
            </div>
          )}
        </fieldset>
        {(el.kind === 'spring' || el.kind === 'rope' || el.kind === 'rod' || el.kind === 'pulley') && (
          <p className="sbx-hint">
            Joins {nameOf(el.a)} and {nameOf(el.b)}. Drag an end to move it to something else.
          </p>
        )}
        {(el.kind === 'pin' || el.kind === 'push' || el.kind === 'probe') && <p className="sbx-hint">On {nameOf({ body: el.body, at: { x: 0, y: 0 } })}.</p>}
      </section>
      <Rewritten setup={setup} id={el.id} keys={rewritten} onPutBack={onPutBack} />
    </aside>
  );
}
