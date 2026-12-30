/**
 * The Physics Sandbox. Time goes on (or is frozen), and you play with what's
 * there: nothing has to be set up first, and there's no start to go back to.
 *
 * - physics/sandbox has the physics; session.ts is the one going on now.
 * - This folder has what you see: the stage (Stage.tsx), the tools down the
 *   right (ToolStrip), time along the top (TimePill), the card a right-click
 *   opens (ObjectCard), probes' tags, and a small backpack (SandboxBag).
 *
 * It's a window like any other, so its keys only work while it's the one in use.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Link2, ScanEye, Shrink } from 'lucide-react';
import { useUI } from '../../../state/ui';
import { useWorkspace } from '../../../state/store';
import { useGraphChoice } from '../../../links/GraphChoice';
import { linkGraph, linkedGraph, showGraph } from '../../../links/sync';
import { placeScene } from '../../../physics/sandbox/scene';
import { svgPoint } from '../physics/PhysicsStage';
import { isBody, isPowered, isRound, type El, type Kind, type Vec } from '../../../physics/sandbox/model';
import { withLaw } from '../../../physics/sandbox/laws';
import { copyOf, inside } from '../../../physics/sandbox/session';
import { PixelIcon } from '../../ui/pixel-icons/PixelIcon';
import { anyInView, extent, fitCamera, px, toWorldPt } from './camera';
import { addOnBody, bodyAt, spawnEl } from './edits';
import { TOOLS, infoOf, labelOf, type OnBodyKind, type ToolId } from './kinds';
import { fmtN } from './draw';
import { Glyph } from './Glyph';
import { ObjectCard, type CardActions } from './ObjectCard';
import { useSandboxPrefs } from './prefs';
import { ProbeTag } from './ProbeTag';
import { SandboxBag } from './SandboxBag';
import { GRID_SNAP, Stage } from './Stage';
import { TimePill } from './TimePill';
import { ToolStrip } from './ToolStrip';
import { useSandbox } from './useSandbox';
import { sceneOf, useLinkedScenes, useShareReadings, type SceneFrom } from './useSandboxLinks';

const INSETS = { top: 52, right: 60, bottom: 24, left: 16 };

const KEYS: [string, string][] = [
  ['Tab', 'Things to bring in'],
  ['E', 'Another of the last thing, at the pointer (Q: mirrored)'],
  ['Space', 'Freeze time, or let it run'],
  ['G', 'Slow motion'],
  ['.', 'A short step on, while frozen'],
  ['1 to 9', 'Tools'],
  ['A  D', 'Turn what’s picked or held'],
  ['F', 'Hold a body in place, or switch a machine on and off'],
  ['C  V', 'Copy, and paste at the pointer'],
  ['Delete', 'Remove'],
  ['Alt', 'Snap to the grid while dragging'],
  ['Shift', 'Pick more than one: click, or drag a box'],
  ['S', 'Speeds and forces on everything'],
  ['Ctrl Z', 'Undo'],
];

export function Sandbox({ winId }: { winId: string }) {
  const root = useRef<HTMLDivElement>(null);
  const { session, failed, redraw, cam, setCam } = useSandbox(winId, root);
  const { snap, details, setDetails } = useSandboxPrefs();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tool, setTool] = useState<ToolId>('hand');
  const [picked, setPicked] = useState<string[]>([]);
  const [card, setCard] = useState<{ x: number; y: number; left?: number; world?: boolean } | null>(null);
  const [carry, setCarry] = useState<{ kind: Kind; flip: boolean; drag: boolean } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [keys, setKeys] = useState(false);
  const [watch, setWatch] = useState<{ from: number; to: number | null } | null>(null);
  const [bag, setBag] = useState(false);
  const inUse = useUI((s) => s.focusedId === winId);
  /** Where the pointer last was on the page. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** Whether the last press was a finger: then the bag is for tapping, so it can scroll. */
  const finger = useRef(false);
  const last = useRef<Kind>('ball');
  const slow = useRef(0.25);
  const clip = useRef<El[]>([]);

  const stageEl = () => root.current?.querySelector<SVGSVGElement>('.sbx-stage') ?? null;
  /** The pointer in the world, or the middle of the view when it's not over the stage. */
  const pointAt = (): Vec => {
    const svg = stageEl();
    const p = pointer.current;
    if (!cam) return { x: 0, y: 1 };
    const over = p && document.elementFromPoint(p.x, p.y)?.closest('.sbx-stage');
    const s = svg && p && over ? svgPoint(svg, { clientX: p.x, clientY: p.y }) : { x: size.w / 2, y: size.h / 2 };
    return toWorldPt(cam, size.w, size.h, s);
  };

  const setup = session?.setup;
  const frame = session?.world.frame();
  const selected = useMemo(() => new Set(picked), [picked]);
  const here = setup ? picked.filter((id) => setup.els.some((e) => e.id === id)) : [];

  useShareReadings(winId, session, !!session?.frozen, watch?.to != null ? watch.to - watch.from : null);
  const scenes = useLinkedScenes(winId, !setup?.els.length);
  const graphs = useGraphChoice(winId);
  /** Puts a solved problem's scene in a clear spot, and freezes time so it waits for the student. */
  const bringIn = ({ from, scene }: SceneFrom) => {
    if (!session) return;
    const put = placeScene(scene, session.setup);
    if (!put) return setHint('There’s no clear spot for it. Move or remove something, then try again.');
    const w = session.setup.world;
    const empty = !session.setup.els.length;
    session.freeze(true);
    // Only an empty sandbox takes on the problem's gravity: what's in it already has its own.
    session.bring(put.els, empty ? { g: scene.g, air: 0 } : {}, `Added ${scene.says}`);
    setPicked([]);
    setCard(null);
    pickTool('hand');
    setCam(fitCamera(session.setup, size.w, size.h, put.reach, INSETS));
    const differs = !empty && Math.abs(w.g - scene.g) > 1e-6 ? `Gravity here is ${fmtN(w.g)} m/s², and the problem’s is ${fmtN(scene.g)}.` : !empty && w.air > 0 ? 'There’s air drag here, and the problem has none.' : null;
    setHint(differs ?? 'Ready and frozen. Let time run to see it go.');
    useWorkspace.getState().updateData(winId, (d: { brought?: Record<string, string> }) => ({ brought: { ...d.brought, [from]: scene.sig } }), { record: false });
  };
  // The first look at it: the things that are there, or a bit of floor.
  useEffect(() => {
    if (!cam && setup && size.w) setCam(fitCamera(setup, size.w, size.h, [], INSETS));
  }, [cam, setup, size, setCam]);

  // "Use this in… Physics Sandbox" asks for one, and it comes in once the physics is ready. (After the first look, which would frame an empty Room.)
  const asked = useWorkspace((s) => s.windows[winId]?.data.bring as string | undefined);
  useEffect(() => {
    if (!asked || !session || !size.w) return;
    useWorkspace.getState().updateData(winId, { bring: undefined }, { record: false });
    const s = sceneOf(asked);
    if (s) bringIn(s);
  }, [asked, session, size.w]); // eslint-disable-line react-hooks/exhaustive-deps

  // What's gone (removed, undone) isn't picked any more, and its card closes.
  useEffect(() => {
    if (here.length !== picked.length) setPicked(here);
    if (card && !card.world && !here.length) setCard(null);
  });

  // A hint has said its piece after a while.
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(() => setHint(null), 3500);
    return () => window.clearTimeout(id);
  }, [hint]);

  const pickTool = (t: ToolId) => {
    setTool(t);
    setCarry(null);
    setHint(null);
    if (t !== 'hand') setCard(null);
  };
  const ghost = (kind: Kind, flip: boolean, at = pointAt()): El => spawnEl(session!.setup, kind, inside(session!.setup.world, at), { flip, snap: snap ? GRID_SNAP : 0 });
  const spawn = (kind: Kind, flip = false, at?: Vec) => {
    const el = ghost(kind, flip, at);
    last.current = kind;
    if (!session!.add([el], `Added ${labelOf(el)}`)) return;
    setPicked([el.id]);
  };

  const take = (kind: Kind, at?: { x: number; y: number }) => {
    setBag(false);
    if (!session) return;
    if (at) pointer.current = at;
    if (infoOf(kind).place === 'drop') {
      setTool('hand');
      setCard(null);
      last.current = kind;
      setCarry({ kind, flip: false, drag: !!at });
    } else if (at || !TOOLS.some((x) => x.id === kind)) {
      setTool('hand');
      setCarry({ kind, flip: false, drag: !!at });
      if (!at) setHint(`Click a body to put the ${infoOf(kind).name.toLowerCase()} on.`);
    } else pickTool(kind as ToolId);
  };
  /** Let go of a thing dragged out of the bag. */
  const letGo = () => {
    const c = carry;
    setCarry(null);
    const p = pointer.current;
    if (!c || !session || !p || !document.elementFromPoint(p.x, p.y)?.closest('.sbx-stage')) return;
    const at = pointAt();
    const info = infoOf(c.kind);
    if (info.place === 'drop') return spawn(c.kind, c.flip, at);
    if (info.place !== 'onBody') return pickTool(c.kind as ToolId);
    putOn(c.kind as OnBodyKind, at);
  };
  /** Puts something on the body at (or near) a point. */
  const putOn = (kind: OnBodyKind, at: Vec) => {
    if (!session) return;
    const body = bodyAt(session.setup, at, 22 / (cam?.scale ?? 80));
    if (!body) return setHint(`Put the ${infoOf(kind).name.toLowerCase()} on a body.`);
    const r = addOnBody(session.setup, kind, body, at);
    const el = r?.setup.els.find((e) => e.id === r.id);
    if (!el || !session.add([el.kind === 'push' ? { ...el, start: session.world.t } : el], `Added ${labelOf(el)}`)) return;
    setPicked([el.id]);
  };

  const live = useRef({ letGo, carry });
  live.current = { letGo, carry };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY };
      if (live.current.carry) redraw();
    };
    const up = () => live.current.carry?.drag && live.current.letGo();
    const cancel = () => live.current.carry?.drag && setCarry(null);
    // A press anywhere else closes the bag.
    const down = (e: PointerEvent) => {
      finger.current = e.pointerType === 'touch';
      if (!(e.target as HTMLElement).closest?.('.sbx-bag, .sbx-bag-button')) setBag(false);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', cancel, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', cancel, true);
    };
  }, [redraw]);

  // ─── What can be done to what's picked ───
  const things = (n: number, one?: El) => (n === 1 && one ? labelOf(one) : `${n} things`);
  const els = () => session!.setup.els.filter((e) => here.includes(e.id));
  const hold = () => {
    const bodies = els().filter(isBody);
    if (!bodies.length) return;
    const fixed = !bodies.every((b) => b.fixed);
    session!.patch(Object.fromEntries(bodies.map((b) => [b.id, fixed ? { fixed } : { fixed, v0: 0, spin: 0 }])), `${fixed ? 'Held' : 'Let go of'} ${things(bodies.length, bodies[0])}`);
  };
  const power = (only = (_: El) => true) => {
    const on = els().filter(isPowered).filter(only);
    if (!on.length) return false;
    const off = !on.every((e) => e.off);
    // Switched on, a push that lasts a while starts its time from now.
    session!.patch(Object.fromEntries(on.map((e) => [e.id, { off: off || undefined, ...(e.kind === 'push' && !off ? { start: session!.world.t } : {}) }])), `Switched ${things(on.length, on[0])} ${off ? 'off' : 'on'}`);
    return true;
  };
  const stop = () => session!.patch(Object.fromEntries(els().filter(isBody).map((b) => [b.id, { v0: 0, spin: 0 }])), 'Stopped it');
  const copy = () => {
    const c = copyOf(session!.setup, here);
    if (c.length) clip.current = c;
  };
  const paste = (at = pointAt()) => {
    if (!clip.current.length) return;
    const ids = session!.paste(clip.current, inside(session!.setup.world, at));
    if (!ids.length) return;
    const made = session!.setup.els;
    setPicked(ids.filter((id) => 'x' in made.find((e) => e.id === id)!));
  };
  const remove = () => {
    const list = els();
    if (list.length) session!.remove(here, `Removed ${things(list.length, list[0])}`);
    setCard(null);
  };
  const clear = () => {
    session!.remove(session!.setup.els.map((e) => e.id), 'Cleared everything');
    setCard(null);
  };
  const fit = () => setCam(fitCamera(session!.setup, size.w, size.h, [], INSETS));
  const goSlow = () => {
    if (!session) return;
    if (session.speed < 1) slow.current = session.speed;
    session.speed = session.speed < 1 ? 1 : slow.current;
    redraw();
  };

  // ─── Keys: while this window is the one in use, and not in a text box ───
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (!session || !inUse || e.defaultPrevented || !(t === document.body || root.current?.contains(t))) return;
    if (t.closest('input:not([type=checkbox], [type=radio]), textarea, select, [contenteditable], [role=dialog]:not(.sbx-card, .sbx-bag), [role=menu], [role=listbox]')) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const act = (f: () => void) => {
      e.preventDefault();
      f();
    };
    if (mod) {
      if (k === 'c' && !window.getSelection()?.toString()) act(copy);
      else if (k === 'v') act(() => paste());
      return;
    }
    if (k === 'Tab') {
      // Shift+Tab still moves between the buttons, so the keyboard is never stuck here.
      if (!e.shiftKey && (t === document.body || t.closest('.sbx-stage, .sbx-bag'))) act(() => setBag(!bag));
      return;
    }
    if (k === 'Escape') {
      if (bag) setBag(false);
      else if (carry) setCarry(null);
      else if (keys) setKeys(false);
      else if (card) setCard(null);
      else if (tool !== 'hand') pickTool('hand');
      else setPicked([]);
      return;
    }
    // A button reached with the keyboard keeps its own keys.
    if (t.closest('button, [role=combobox]') && t.matches(':focus-visible') && (k === ' ' || k === 'Enter' || k.startsWith('Arrow'))) return;
    if (/^[1-9]$/.test(k)) return act(() => pickTool(TOOLS[Number(k) - 1].id));
    if (k.startsWith('Arrow') && cam) {
      const d = 60 / cam.scale;
      return act(() => setCam({ ...cam, cx: cam.cx + (k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0), cy: cam.cy + (k === 'ArrowDown' ? -d : k === 'ArrowUp' ? d : 0) }));
    }
    if (k === 'Delete' || k === 'Backspace') return act(remove);
    if (k === 'e' || k === 'q') return act(() => (spawn(carry && infoOf(carry.kind).place === 'drop' ? carry.kind : last.current, k === 'q'), setCarry(null)));
    if (k === 'a' || k === 'd') {
      if (e.repeat || !here.length) return;
      const dir = k === 'a' ? 1 : -1;
      if (snap || e.altKey) return act(() => session.turnBy(here, dir * 15));
      return act(() => session.turn(here, dir));
    }
    if (e.repeat) return;
    if (k === ' ') act(() => session.freeze(!session.frozen));
    else if (k === 'g') act(goSlow);
    else if (k === '.' && session.frozen) act(() => session.nudge());
    else if (k === 'f') act(() => void (power() || hold()));
    else if (k === 'c') act(copy);
    else if (k === 'v') act(() => paste());
    else if (k === 's') act(() => setDetails(!details));
  };
  // Gone to another window: whatever was turning stops.
  useEffect(() => {
    if (!inUse) session?.turn([], 0);
  }, [inUse, session]);
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => {
    const down = (e: KeyboardEvent) => keyRef.current(e);
    const up = (e: KeyboardEvent) => ['a', 'd'].includes(e.key.toLowerCase()) && session?.turn([], 0);
    const blur = () => session?.turn([], 0);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [session]);

  const openCard = (id: string | null, e: { clientX: number; clientY: number }, tag?: DOMRect) => {
    const svg = stageEl();
    if (!svg) return;
    if (carry) return setCarry(null);
    if (tool !== 'hand') setTool('hand');
    if (id && !here.includes(id)) setPicked([id]);
    if (!id) setPicked([]);
    const at = svgPoint(svg, e);
    if (tag) {
      const y = svgPoint(svg, { clientX: tag.left, clientY: tag.top }).y;
      return setCard({ x: svgPoint(svg, { clientX: tag.right, clientY: 0 }).x, left: svgPoint(svg, { clientX: tag.left, clientY: 0 }).x, y: y + 20 });
    }
    // Beside the thing, not over it (unless it's so big there's no beside).
    const el = id ? session?.el(id) : undefined;
    const xs = el && cam ? extent(el, session!.setup).map((p) => px(cam, size.w, size.h, p).x) : [];
    if (xs.length && Math.max(...xs) - Math.min(...xs) < size.w * 0.4) return setCard({ x: Math.max(at.x, ...xs), left: Math.min(at.x, ...xs), y: at.y });
    setCard({ ...at, world: !id });
  };
  const doing: CardActions = {
    patch: (id, p, merge) => session!.patch({ [id]: 'duration' in p ? { ...p, start: session!.world.t } : p }, `Changed ${labelOf(session!.el(id)!)}`, merge && `num:${id}:${merge}`),
    world: (p, merge) => session!.setWorld(p, 'Changed the world', merge && `world:${merge}`),
    hold,
    power: () => void power(),
    stop,
    copy,
    remove,
    paste: () => (paste(cam && card ? toWorldPt(cam, size.w, size.h, card) : undefined), setCard(null)),
    fit: () => (fit(), setCard(null)),
    clear,
    graph: linkedGraph(winId) ? undefined : (button) => graphs.ask(button, (g) => showGraph(winId, linkGraph(winId, g))),
    putBackLaw: (key) => (session!.world.setLaws(withLaw(session!.setup, key, null).laws), (session!.dirty = true), redraw()),
    close: () => setCard(null),
  };

  const toolHint = TOOLS.find((t) => t.id === tool)?.hint;
  const lost = !!setup?.els.length && !!cam && size.w > 0 && !anyInView(setup, cam, size.w, size.h);

  return (
    <div
      className={`sbx${session?.frozen ? ' is-frozen' : ''}`}
      ref={root}
      // The mouse never leaves a button focused, so Space and the letters always go to the sandbox.
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('button')) return;
        e.preventDefault();
        stageEl()?.focus({ preventScroll: true });
      }}
    >
      {session && setup && frame && (
        <Stage
          session={session}
          setup={setup}
          frame={frame}
          tool={tool}
          carry={carry && infoOf(carry.kind).place === 'drop' ? ghost(carry.kind, carry.flip) : null}
          carrying={!!carry}
          onDropCarry={(at) => {
            if (!carry || carry.drag) return;
            if (infoOf(carry.kind).place === 'drop') spawn(carry.kind, carry.flip, at);
            else putOn(carry.kind as OnBodyKind, at);
            setCarry(null);
          }}
          selected={selected}
          onSelect={(ids) => {
            setPicked(ids);
            if (card?.world) setCard(null);
          }}
          onCard={openCard}
          onEmpty={() => (setPicked([]), setCard(null))}
          cam={cam ?? { cx: 0, cy: 3, scale: 80 }}
          onCam={setCam}
          onSize={(to) => {
            // Made taller or shorter, the window keeps its floor where it was: the sky grows and shrinks.
            if (cam && size.h && setup.world.ground) setCam({ ...cam, cy: cam.cy + (to.h - size.h) / 2 / cam.scale });
            setSize(to);
          }}
          snap={snap}
          details={details}
          onHint={setHint}
          redraw={redraw}
        />
      )}
      {!session && <p className="sbx-empty">{failed ? 'The physics didn’t load. Check your connection, then close this window and open it again.' : 'Getting the physics ready…'}</p>}

      {/* A machine or tool in hand: its picture follows the pointer. */}
      {carry && infoOf(carry.kind).place !== 'drop' && pointer.current && stageEl() && (
        <span className="sbx-inhand" style={(({ x, y }) => ({ transform: `translate(${x - 16}px, ${y - 16}px)` }))(svgPoint(stageEl()!, { clientX: pointer.current.x, clientY: pointer.current.y }))}>
          <Glyph kind={carry.kind} />
        </span>
      )}

      {session && setup && cam && frame && size.w > 0 && (
        <div className="sbx-tags">
          {setup.els.map((e) => {
            if (e.kind !== 'probe') return null;
            const b = setup.els.find((x) => x.id === e.body);
            if (!b || !isBody(b)) return null;
            const c = px(cam, size.w, size.h, b);
            const r = (isRound(b) ? b.r : Math.max(b.w, b.h) / 2) * cam.scale;
            return <ProbeTag key={e.id} probe={e} name={labelOf(b)} x={c.x + r * 0.7 + 6} y={c.y - r * 0.7 - (selected.has(b.id) ? 26 : 6)} r={session.reading(e.id)} list={session.readings.get(e.id) ?? []} now={session.world.t} selected={selected.has(e.id)} onOpen={(at) => openCard(e.id, at, at.currentTarget.getBoundingClientRect())} />;
          })}
        </div>
      )}

      <div className="sbx-top is-left">
        <button type="button" className={`btn btn-sm sbx-float sbx-bag-button${bag ? ' is-on' : ''}`} onClick={() => setBag(!bag)} aria-expanded={bag} aria-controls="sbx-bag" aria-label="Things to bring in" title="Things to bring in (Tab)">
          <PixelIcon name="toolbox" size={16} /> <span>Things</span>
        </button>
      </div>
      {session && (
        <div className="sbx-top is-mid">
          <TimePill
            frozen={session.frozen}
            speed={session.speed}
            onFreeze={() => session.freeze(!session.frozen)}
            onSlow={goSlow}
            onSpeed={(s) => ((session.speed = s), redraw())}
            onStep={() => session.nudge()}
          />
        </div>
      )}
      <div className="sbx-top is-right">
        <div className="sbx-float sbx-view" role="toolbar" aria-label="View">
          <button type="button" className={`btn btn-quiet btn-sm btn-icon${details ? ' is-on' : ''}`} onClick={() => setDetails(!details)} aria-pressed={details} aria-label="Speeds and forces" title="Speeds and forces on everything (S)">
            <ScanEye size={16} />
          </button>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => session && fit()} aria-label="Show everything" title="Show everything">
            <Shrink size={15} />
          </button>
          <button type="button" className={`btn btn-quiet btn-sm btn-icon${keys ? ' is-on' : ''}`} onClick={() => setKeys(!keys)} aria-expanded={keys} aria-label="Keys" title="Keys">
            <Keyboard size={16} />
          </button>
        </div>
        {keys && (
          <dl className="sbx-keys sbx-float">
            {KEYS.map(([k, what]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <ToolStrip tool={tool} onPick={pickTool} />

      {bag && <SandboxBag touch={finger.current} onTake={take} />}

      <div className="sbx-says" role="status">
        {(hint || (tool !== 'hand' && toolHint)) && <span className="sbx-float">{hint ?? toolHint}</span>}
        {tool === 'measure' && session && (
          <button
            type="button"
            className="btn btn-sm sbx-float sbx-watch"
            title={!watch ? 'Start the stopwatch' : watch.to === null ? 'Stop it' : 'Clear it'}
            onClick={() => setWatch(!watch ? { from: session.world.t, to: null } : watch.to === null ? { ...watch, to: session.world.t } : null)}
          >
            {!watch ? 'Stopwatch' : `${((watch.to ?? session.world.t) - watch.from).toFixed(2)} s`}
          </button>
        )}
        {scenes.length > 0 && !hint && tool === 'hand' && !carry && (
          <button type="button" className="btn btn-sm sbx-float" onClick={() => bringIn(scenes[0])} title={`From ${scenes[0].title}, with its numbers. Nothing here is moved.`}>
            <Link2 size={13} aria-hidden="true" /> Bring in {scenes[0].scene.says}
          </button>
        )}
        {lost && (
          <button type="button" className="btn btn-sm sbx-float" onClick={fit}>
            Back to your things
          </button>
        )}
      </div>
      {graphs.node}
      {setup && !setup.els.length && !carry && (
        <p className="sbx-empty">
          Open Things<span className="sbx-tab"> (<kbd>Tab</kbd>)</span> and drag something in.
        </p>
      )}

      {session && setup && frame && card && <ObjectCard key={here.join() || 'world'} at={card} setup={setup} frame={frame} ids={card.world ? [] : here} canPaste={clip.current.length > 0} do={doing} />}
    </div>
  );
}
