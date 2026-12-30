/**
 * The card a right-click opens beside a thing: what you can do to it, how it's
 * moving, and its numbers. On empty space, it's the world's. Everything here
 * takes effect at once, whether time runs or not.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChartSpline, ClipboardPaste, Copy, Lock, LockOpen, Maximize, OctagonX, Power, Trash2, X } from 'lucide-react';
import { MATERIALS, ROOM, isBody, isPowered, makeEl, massOf, type BodyEl, type ChannelKey, type El, type End, type Setup, type WorldSettings } from '../../../physics/sandbox/model';
import { CHANNELS, bottomDrop } from '../../../physics/sandbox/probes';
import type { Frame } from '../../../physics/sandbox/world';
import { fmtN } from './draw';
import { reweigh } from './edits';
import { NumField, Switch } from './Field';
import { labelOf } from './kinds';
import { PROBE_SHOWS } from './ProbeTag';

export interface CardActions {
  patch: (id: string, p: Partial<El>, merge?: string) => void;
  world: (p: Partial<WorldSettings>, merge?: string) => void;
  hold: () => void;
  power: () => void;
  stop: () => void;
  copy: () => void;
  remove: () => void;
  paste: () => void;
  fit: () => void;
  clear: () => void;
  /** Draws its readings on a Graph. Not there once one is linked. */
  graph?: (button: HTMLElement) => void;
  putBackLaw: (key: string) => void;
  close: () => void;
}

interface Props {
  /** Where it was asked for, on the stage: it goes right of `x`, or left of `left` when there's no room. */
  at: { x: number; y: number; left?: number };
  setup: Setup;
  frame: Frame;
  ids: string[];
  canPaste: boolean;
  do: CardActions;
}

const Act = ({ icon, label, onClick, danger }: { icon: ReactNode; label: string; onClick: (button: HTMLElement) => void; danger?: boolean }) => (
  <button type="button" className={`btn btn-quiet btn-sm btn-icon${danger ? ' is-danger' : ''}`} onClick={(e) => onClick(e.currentTarget)} aria-label={label} title={label}>
    {icon}
  </button>
);

type F = { k: string; label: string; symbol?: string; unit?: string; min: number; max: number };
const MASS: F = { k: 'm', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.01, max: 10000 };
const SIZE: F[] = [
  { k: 'w', label: 'Width', unit: 'm', min: 0.04, max: 40 },
  { k: 'h', label: 'Height', unit: 'm', min: 0.04, max: 40 },
];
const BOUNCE: F = { k: 'e', label: 'Bounciness', symbol: 'e', min: 0, max: 1 };
const MU: F = { k: 'mu', label: 'Friction', symbol: 'μ', min: 0, max: 2 };
const MOTION: F[] = [
  { k: 'v0', label: 'Speed', symbol: 'v', unit: 'm/s', min: 0, max: 500 },
  { k: 'v0Angle', label: 'Direction', unit: '°', min: -360, max: 360 },
];
const TURNED: F = { k: 'angle', label: 'Turned', unit: '°', min: -3600, max: 3600 };

/** The few numbers that matter for each kind, and the rest. */
const FIELDS: Record<string, { main: F[]; more?: F[] }> = {
  ball: { main: [MASS, { k: 'r', label: 'Radius', symbol: 'r', unit: 'm', min: 0.02, max: 20 }, BOUNCE], more: [{ ...MU, label: 'Friction with bodies' }, ...MOTION] },
  block: { main: [MASS, ...SIZE], more: [BOUNCE, { ...MU, label: 'Friction with bodies' }, TURNED, ...MOTION] },
  cart: { main: [MASS, ...SIZE], more: [BOUNCE, TURNED, ...MOTION] },
  ramp: { main: [{ k: 'angle', label: 'Angle', symbol: 'θ', unit: '°', min: 1, max: 85 }, { k: 'length', label: 'Slope length', symbol: 'L', unit: 'm', min: 0.1, max: 200 }, MU] },
  platform: { main: [{ k: 'length', label: 'Width', unit: 'm', min: 0.1, max: 200 }, { k: 'angle', label: 'Tilt', unit: '°', min: -180, max: 180 }, MU] },
  spring: {
    main: [
      { k: 'k', label: 'Stiffness', symbol: 'k', unit: 'N/m', min: 0.1, max: 100000 },
      { k: 'rest', label: 'Relaxed length', symbol: 'L₀', unit: 'm', min: 0.01, max: 200 },
    ],
    more: [{ k: 'damping', label: 'Damping', symbol: 'b', unit: 'N·s/m', min: 0, max: 1000 }],
  },
  rope: { main: [{ k: 'length', label: 'Length', symbol: 'L', unit: 'm', min: 0.02, max: 200 }] },
  pulley: { main: [{ k: 'r', label: 'Wheel radius', symbol: 'r', unit: 'm', min: 0.02, max: 5 }] },
  push: {
    main: [
      { k: 'F', label: 'Force', symbol: 'F', unit: 'N', min: 0, max: 100000 },
      { k: 'angle', label: 'Direction', unit: '°', min: -360, max: 360 },
    ],
    more: [{ k: 'duration', label: 'Lasts (0 = always)', unit: 's', min: 0, max: 600 }],
  },
  balloon: { main: [{ k: 'lift', label: 'Lift', symbol: 'F', unit: 'N', min: 0, max: 100000 }, MASS, { k: 'r', label: 'Radius', symbol: 'r', unit: 'm', min: 0.02, max: 20 }], more: [BOUNCE, ...MOTION] },
  magnet: { main: [{ k: 'strength', label: 'Force at 1 m', symbol: 'S', unit: 'N', min: 0, max: 100000 }, MASS], more: [...SIZE, TURNED, ...MOTION] },
  conveyor: {
    main: [
      { k: 'belt', label: 'Belt speed', symbol: 'v', unit: 'm/s', min: -50, max: 50 },
      { k: 'length', label: 'Width', unit: 'm', min: 0.1, max: 200 },
      { k: 'angle', label: 'Tilt', unit: '°', min: -180, max: 180 },
      MU,
    ],
  },
  thruster: {
    main: [
      { k: 'F', label: 'Force', symbol: 'F', unit: 'N', min: 0, max: 100000 },
      { k: 'angle', label: 'Direction on it', unit: '°', min: -360, max: 360 },
    ],
  },
  motor: {
    main: [
      { k: 'speed', label: 'Turning speed', symbol: 'ω', unit: 'rad/s', min: -200, max: 200 },
      { k: 'torque', label: 'Most torque', symbol: 'τ', unit: 'N·m', min: 0, max: 1000000 },
    ],
  },
  fan: {
    main: [
      { k: 'F', label: 'Wind force', symbol: 'F', unit: 'N', min: 0, max: 100000 },
      { k: 'reach', label: 'Reach', unit: 'm', min: 0.2, max: 100 },
      { k: 'angle', label: 'Direction', unit: '°', min: -360, max: 360 },
    ],
  },
  gate: { main: [{ k: 'length', label: 'Length', unit: 'm', min: 0.05, max: 50 }, { k: 'angle', label: 'Tilt', unit: '°', min: -180, max: 180 }] },
};

export function ObjectCard({ at, setup, frame, ids, canPaste, do: act }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: at.x + 14, y: at.y - 20 });
  const [more, setMore] = useState(false);
  // Beside the pointer, and all of it on the stage.
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      const m = 10;
      const right = at.x + 14 + el.offsetWidth <= box.clientWidth - 64;
      const x = right ? at.x + 14 : (at.left ?? at.x) - 14 - el.offsetWidth;
      const low = Math.max(m, box.clientHeight - el.offsetHeight - m);
      // No room on either side (a phone): under it, or over it.
      const y = x >= m ? at.y - 20 : at.y + 50 <= low ? at.y + 50 : at.y - 50 - el.offsetHeight;
      setPos({ x: Math.max(m, x), y: Math.min(Math.max(m, y), low) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [at.x, at.y, at.left]);

  const els = ids.flatMap((id) => setup.els.find((e) => e.id === id) ?? []);
  const el = els.length === 1 ? els[0] : null;
  const bodies = els.filter(isBody);
  const powered = els.filter(isPowered);
  const shell = (title: string, sub: ReactNode, acts: ReactNode, body: ReactNode) => (
    <div ref={ref} className="sbx-card sbx-float" style={{ left: pos.x, top: pos.y }} role="dialog" aria-label={title} onContextMenu={(e) => e.preventDefault()}>
      <header>
        <b>{title}</b>
        <span className="sbx-gap" />
        <Act icon={<X size={14} />} label="Close (Esc)" onClick={act.close} />
      </header>
      {sub && <p className="sbx-card-live">{sub}</p>}
      <div className="sbx-card-acts">{acts}</div>
      {body}
    </div>
  );

  if (!els.length) {
    const w = setup.world;
    return shell(
      'Room',
      `${ROOM.half * 2} m wide, ${ROOM.height} m high`,
      <>
        {canPaste && <Act icon={<ClipboardPaste size={15} />} label="Paste here (V)" onClick={act.paste} />}
        <Act icon={<Maximize size={15} />} label="Show everything" onClick={act.fit} />
        {setup.els.length > 0 && <Act icon={<Trash2 size={15} />} label="Clear everything (you can undo it)" onClick={act.clear} danger />}
      </>,
      <div className="sbx-fields">
        <NumField label="Gravity" symbol="g" unit="m/s²" value={w.g} min={0} max={50} onCommit={(v) => act.world({ g: v }, 'g')} />
        <NumField label="Air drag" symbol="k" unit="kg/m" value={w.air} min={0} max={1} onCommit={(v) => act.world({ air: v }, 'air')} title="Every moving thing feels a force k v² against its motion." />
        <NumField label="Floor friction" symbol="μ" value={w.groundMu} min={0} max={2} onCommit={(v) => act.world({ groundMu: v }, 'groundMu')} />
        <Laws setup={setup} id="world" putBack={act.putBackLaw} />
      </div>,
    );
  }

  const held = bodies.length > 0 && bodies.every((b) => b.fixed);
  const off = powered.length > 0 && powered.every((e) => e.off);
  const acts = (
    <>
      {bodies.length > 0 && <Act icon={held ? <LockOpen size={15} /> : <Lock size={15} />} label={(held ? 'Let it move' : 'Hold it in place') + (powered.length ? '' : ' (F)')} onClick={act.hold} />}
      {powered.length > 0 && <Act icon={<Power size={15} />} label={off ? 'Switch on (F)' : 'Switch off (F)'} onClick={act.power} />}
      {bodies.some((b) => !b.fixed) && <Act icon={<OctagonX size={15} />} label="Stop it moving" onClick={act.stop} />}
      {el?.kind === 'probe' && act.graph && <Act icon={<ChartSpline size={15} />} label="Draw its readings on a Graph" onClick={act.graph} />}
      {els.some((e) => 'x' in e) && <Act icon={<Copy size={15} />} label="Copy (C), then V to paste" onClick={act.copy} />}
      <Act icon={<Trash2 size={15} />} label="Remove (Delete)" onClick={act.remove} danger />
    </>
  );
  if (!el) return shell(`${els.length} things`, null, acts, null);

  const fields = FIELDS[el.kind] ?? { main: [] };
  const num = (f: F) => <NumField key={f.k} label={f.label} symbol={f.symbol} unit={f.unit} min={f.min} max={f.max} value={(el as unknown as Record<string, number>)[f.k]} onCommit={(v) => act.patch(el.id, reweigh(el, { [f.k]: v } as Partial<El>), f.k)} />;
  const nameOf = (id: string) => {
    const e = setup.els.find((x) => x.id === id);
    return e ? labelOf(e) : 'nothing';
  };
  const endName = (e: End) => ('world' in e ? 'a fixed point' : nameOf(e.body));
  let sub: ReactNode = null;
  if (isBody(el)) {
    const f = frame.bodies[el.id];
    const up = f ? f.y - bottomDrop(el, f.angle) : 0;
    const v = f ? Math.hypot(f.vx, f.vy) : 0;
    sub = `${el.fixed ? 'Held in place' : `${fmtN(v < 5e-3 ? 0 : v)} m/s`}${setup.world.ground ? `, ${fmtN(Math.max(0, up < 0.02 ? 0 : up))} m up` : ''}`;
  } else if (el.kind === 'spring' || el.kind === 'rope' || el.kind === 'rod' || el.kind === 'pulley') {
    const pull = frame.pull[el.id];
    sub = `${endName(el.a)} to ${endName(el.b)}${pull === undefined ? '' : `, ${pull < -0.005 ? 'pushing' : 'pulling'} ${fmtN(Math.abs(pull) < 5e-3 ? 0 : Math.abs(pull))} N`}`;
  } else if ('body' in el) sub = `On ${nameOf(el.body)}`;

  const toggle = (k: ChannelKey) => {
    if (el.kind !== 'probe') return;
    const now = el.show ?? PROBE_SHOWS;
    act.patch(el.id, { show: CHANNELS.map((c) => c.key).filter((x) => (x === k ? !now.includes(k) : now.includes(x))) });
  };
  return shell(
    labelOf(el),
    sub,
    acts,
    <>
      {fields.main.length > 0 && <div className="sbx-fields">{fields.main.map(num)}</div>}
      {(el.kind === 'ball' || el.kind === 'block') && (
        <div className="sbx-mats" role="group" aria-label="Made of">
          {MATERIALS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`sbx-mat mat-${m.id}${el.mat === m.id ? ' is-on' : ''}`}
              aria-pressed={el.mat === m.id}
              title={el.mat === m.id ? 'Back to plain' : `${m.density} kg/m³, bounciness ${m.e}, friction ${m.mu} against everything`}
              onClick={() => {
                const plain = makeEl(el.kind, el, []) as BodyEl;
                act.patch(el.id, el.mat === m.id ? { mat: undefined, m: plain.m, e: plain.e, mu: plain.mu } : { mat: m.id, m: massOf(el, m.id), e: m.e, mu: m.mu });
              }}
            >
              {m.name}
            </button>
          ))}
        </div>
      )}
      {el.kind === 'magnet' && <Switch label="Push away instead" checked={!!el.repel} onChange={(v) => act.patch(el.id, { repel: v || undefined })} />}
      {el.kind === 'ramp' && <Switch label="Rises to the right" checked={!!el.flip} onChange={(v) => act.patch(el.id, { flip: v || undefined })} />}
      {el.kind === 'probe' && (
        <div className="sbx-reads" role="group" aria-label="What it reads">
          <span>Read</span>
          <span>Graph</span>
          {CHANNELS.map((c) => (
            <div key={c.key} className="sbx-read">
              <Switch label={`${c.label} (${c.unit})`} checked={(el.show ?? PROBE_SHOWS).includes(c.key)} onChange={() => toggle(c.key)} />
              <input type="radio" name={`graph-${el.id}`} aria-label={`Graph ${c.label.toLowerCase()}`} checked={el.graph === c.key} onClick={() => el.graph === c.key && act.patch(el.id, { graph: undefined })} onChange={() => act.patch(el.id, { graph: c.key })} />
            </div>
          ))}
          <Switch label="Height of its bottom" checked={el.ref === 'bottom'} onChange={(v) => act.patch(el.id, { ref: v ? 'bottom' : 'center' })} />
        </div>
      )}
      {fields.more && (
        <>
          {more && <div className="sbx-fields">{fields.more.filter((f) => !(isBody(el) && el.fixed && f.k.startsWith('v0'))).map(num)}</div>}
          <button type="button" className="btn btn-quiet btn-sm sbx-more" onClick={() => setMore(!more)} aria-expanded={more}>
            {more ? 'Less' : 'More'}
          </button>
        </>
      )}
      <Laws setup={setup} id={el.id} putBack={act.putBackLaw} />
    </>,
  );
}

/** Laws rewritten in a Formula window, each with a way back. */
function Laws({ setup, id, putBack }: { setup: Setup; id: string; putBack: (key: string) => void }) {
  const mine = Object.entries(setup.laws ?? {}).filter(([k]) => k.split(':')[0] === id);
  return mine.map(([k, text]) => (
    <div key={k} className="sbx-law">
      <span>
        Your law: <code>{text}</code>
      </span>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => putBack(k)}>
        Put back the usual one
      </button>
    </div>
  ));
}
