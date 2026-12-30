import { useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import { Link2, TriangleAlert, Unlink } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { FillContext, NowChip, useFill, type BoxKind } from './offers';
import { registerBox, useJustSent, type Box } from './send';
import type { Fill } from './types';

/**
 * What a number box has to do with links: values can be sent to it, it can
 * stay linked to one, and it says so. Every kind of number box uses this
 * (fields.tsx, figures.tsx), so they all behave the same.
 */

/** Asks a scratchpad to open one of its definitions (ScratchpadTool listens). */
export const PAD_EDIT = 'uji:pad-edit';

/** Goes to where a linked box's value is made. */
export function editSource(f: Fill) {
  const ws = useWorkspace.getState();
  const w = ws.windows[f.from];
  if (!w) return;
  if (w.minimized) ws.restore(f.from);
  else ws.focusWindow(f.from);
  useUI.getState().pulseWindow(f.from);
  if (w.type === 'scratchpad') window.dispatchEvent(new CustomEvent(PAD_EDIT, { detail: { win: f.from, id: f.key } }));
}

/** Lets values be sent to the box this sits in. */
export function BoxPort({ id: given, name, label, unit, figure, any, put }: { id?: string } & Pick<Box, 'name' | 'label' | 'unit' | 'figure' | 'any' | 'put'>) {
  const own = useId();
  const id = given ?? own;
  const spot = useRef<HTMLSpanElement>(null);
  const latest = useRef(put);
  latest.current = put;
  useEffect(() => {
    const el = spot.current?.closest<HTMLElement>('.num-field, .fig-in') ?? spot.current?.parentElement ?? null;
    const win = el?.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
    return win ? registerBox({ id, win, name, label, unit, figure, any, el: () => el, put: (f) => latest.current(f) }) : undefined;
  }, [id, name, label, unit, figure, any]);
  return <span ref={spot} hidden />;
}

/** The value a box follows or was filled with, and what to do about it. */
export function useBox({ name, value, label, unit, figure, onChange }: { name?: string; value: string; label: string; onChange: (v: string) => void } & Pick<BoxKind, 'unit' | 'figure'>) {
  const id = useId();
  const ctx = useContext(FillContext);
  const { fill, now, lost } = useFill(name, value, { unit, figure });
  const live = !!fill?.live;
  const put = (f: Fill) => {
    if (name) ctx.mark(name, f);
    onChange(f.text);
  };
  // Linked: the value goes in as soon as it changes, and the answer with it.
  const next = live ? now : null;
  useEffect(() => {
    if (next && name) ctx.follow(name, next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.text, next?.unit, name]);
  return { id, value, fill, live, lost, now: live ? null : now, put, name, label, unit: unit ?? null, figure };
}

/** The chips under a box, and its port. `focus` is whether the box has the keyboard. */
export function BoxLinks({ box, focus, children }: { box: ReturnType<typeof useBox>; focus: boolean; children?: ReactNode }) {
  const ctx = useContext(FillContext);
  const fresh = useJustSent((s) => (s.box === box.id ? s.fill : null));
  const { fill, live, lost, now, name } = box;
  const stay = { type: 'button' as const, onMouseDown: (e: React.MouseEvent) => e.preventDefault() };
  const from = fill ? (fill.name ?? fill.label) : '';
  return (
    <>
      <BoxPort id={box.id} name={name && ctx.linkable ? name : undefined} label={box.label} unit={box.unit} figure={box.figure} put={box.put} />
      {live && fill && !focus && !box.figure && (
        <span className={`link-chip is-linked ${lost ? 'is-lost' : ''}`} title={lost ?? `This box keeps up with ${from}.`}>
          {lost ? <TriangleAlert size={11} aria-hidden="true" /> : <Link2 size={11} aria-hidden="true" />}
          <span className="link-chip-name">{from}</span>
        </span>
      )}
      {live && fill && focus && (
        <span className="link-chips" role="group" aria-label={`This box is linked to ${from}`}>
          {lost && <span className="link-chip-lost">{lost}</span>}
          {(!lost || !!useWorkspace.getState().windows[fill.from]) && (
            <button {...stay} className="link-chip" onClick={() => editSource(fill)} title={`Change ${from} where it comes from`}>
              <Link2 size={11} aria-hidden="true" /> Edit source
            </button>
          )}
          <button {...stay} className="link-chip" onClick={(e) => (ctx.unlink(name!), e.currentTarget.closest('.num-field, .fig-in')?.querySelector('input')?.select())} title="Keep the number, and change it here">
            <Unlink size={11} aria-hidden="true" /> Unlink and edit
          </button>
        </span>
      )}
      {now && <NowChip now={now} onPick={box.put} />}
      {!live && ctx.linkable && name && ((fill && !fill.once && focus) || fresh?.text === box.value.trim()) && (
        <button {...stay} className="link-chip is-now" onClick={() => ctx.link(name, fresh ?? undefined)} title={`Keep this box up to date with ${fresh ? (fresh.name ?? fresh.label) : from}`}>
          <Link2 size={11} aria-hidden="true" /> Link
        </button>
      )}
      {!live && children}
    </>
  );
}
