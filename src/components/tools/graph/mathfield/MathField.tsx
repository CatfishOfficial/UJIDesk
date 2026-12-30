import { Fragment, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { Radical } from '../../../ui/MathView';
import { BUILTINS } from '../../../../math/graph/parse';
import { ansFor, lightUp } from '../../../../links/ans';
import { registerArea, type Held } from '../../../../links/grab';
import { ansText } from '../../../../links/linkedNames';
import { Block, Editor, type Item } from './model';

/**
 * A live math field: type "/" for a fraction, "^" for an exponent, "sqrt" for a
 * root, and the boxes appear as you go. A hidden textarea takes the keys, so
 * hardware keyboards, phone keyboards, paste and screen readers all work.
 */

export type FieldCmd =
  | { t: 'type'; s: string }
  | { t: 'frac' | 'sup' | 'sub' | 'sqrt' | 'nroot' | 'abs' | 'left' | 'right' | 'back' | 'clear' | 'enter' }
  | { t: 'big'; op: 'sum' | 'prod' | 'int' | 'lim' };

export interface FieldApi {
  focus: () => void;
  cmd: (c: FieldCmd) => void;
}

/** The field the on-screen keypad types into. */
export const activeField: { current: FieldApi | null } = { current: null };

interface Props {
  value: string;
  onChange: (text: string) => void;
  onEnter?: () => void;
  /** Up or down with nowhere to go inside the field: move between rows. */
  onNav?: (dir: 'up' | 'down') => void;
  /** Backspace in an empty field. */
  onEmptyBackspace?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder?: string;
  label: string;
  className?: string;
}

const FN_WORDS = [...BUILTINS, 'log', 'ln', 'sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'mod', 'nCr', 'nPr'].sort((a, b) => b.length - a.length);
const OPS = new Set(['+', '-', '=', '<', '>', '≤', '≥', '~', '·', ':', '→']);
const SHOW: Record<string, string> = { '-': '−', '·': '·', '*': '·', "'": '′' };

/** Which letters in a block are part of a function name (shown upright). */
function wordMask(items: Item[]): boolean[] {
  const mask = items.map(() => false);
  let i = 0;
  while (i < items.length) {
    if (items[i].k !== 'ch' || !/[A-Za-z]/.test(items[i].c)) {
      i++;
      continue;
    }
    let j = i;
    let run = '';
    while (j < items.length && items[j].k === 'ch' && /[A-Za-z]/.test(items[j].c)) run += items[j++].c;
    let p = 0;
    while (p < run.length) {
      const w = FN_WORDS.find((n) => run.slice(p).toLowerCase().startsWith(n.toLowerCase()));
      if (w && w.length > 1) {
        for (let k = 0; k < w.length; k++) mask[i + p + k] = true;
        p += w.length;
      } else p++;
    }
    i = j;
  }
  return mask;
}

/** 1.2e-7 the way a graph writes it. */
const graphNumber = (n: string) => n.replace(/e\+?(-?\d+)$/, '*10^($1)');

export const MathField = forwardRef<FieldApi, Props>(function MathField({ value, onChange, onEnter, onNav, onEmptyBackspace, onFocus, onBlur, placeholder, label, className = '' }, ref) {
  const ed = useMemo(() => new Editor(value), []);
  const lastText = useRef(value);
  const [, setVersion] = useState(0);
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const blockIds = useRef(new Map<number, Block>());

  // Someone else changed the text (undo, a tool sending an equation): start over from it.
  useEffect(() => {
    if (value !== lastText.current) {
      ed.setText(value);
      lastText.current = value;
      setVersion((v) => v + 1);
    }
  }, [value]);

  const changed = () => {
    const t = ed.text();
    setVersion((v) => v + 1);
    if (t !== lastText.current) {
      lastText.current = t;
      onChange(t);
    }
  };

  const api: FieldApi = {
    focus: () => input.current?.focus(),
    cmd: (c) => {
      switch (c.t) {
        case 'type':
          for (const ch of c.s) ed.type(ch);
          break;
        case 'frac':
          ed.fraction();
          break;
        case 'sup':
        case 'sub':
        case 'sqrt':
        case 'nroot':
        case 'abs':
          ed.wrap(c.t);
          break;
        case 'big':
          ed.big(c.op);
          break;
        case 'left':
          ed.left();
          break;
        case 'right':
          ed.right();
          break;
        case 'back':
          if (ed.isEmpty()) onEmptyBackspace?.();
          else ed.backspace();
          break;
        case 'clear':
          ed.setText('');
          break;
        case 'enter':
          onEnter?.();
          return;
      }
      changed();
    },
  };
  useImperativeHandle(ref, () => api);
  const apiRef = useRef(api);
  apiRef.current = api;

  /** "ans" turns into a linked calculator's last answer once the word is done (links/ans.ts). */
  const takeAns = (typing = '') => {
    const ans = root.current && ansFor(root.current);
    if (!ans || !ed.swapWord('ans', graphNumber(ans), typing)) return false;
    changed();
    lightUp(root.current);
    return true;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (!mod && !e.altKey && (k === 'Enter' || (k.length === 1 && !/[a-z_]/i.test(k))) && takeAns(k) && k === 'Enter') {
      e.preventDefault();
      return;
    }
    let handled = true;
    if (mod && k.toLowerCase() === 'a') ed.selectAll();
    else if (mod || e.altKey) handled = false;
    else if (k === 'ArrowLeft') ed.left(e.shiftKey);
    else if (k === 'ArrowRight') ed.right(e.shiftKey);
    else if (k === 'Home') ed.home(e.shiftKey);
    else if (k === 'End') ed.end(e.shiftKey);
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const dir = k === 'ArrowUp' ? 'up' : 'down';
      if (!ed.vertical(dir)) {
        e.preventDefault();
        onNav?.(dir);
        return;
      }
    } else if (k === 'Backspace') {
      if (ed.isEmpty()) {
        e.preventDefault();
        onEmptyBackspace?.();
        return;
      }
      ed.backspace();
    } else if (k === 'Delete') ed.del();
    else if (k === 'Enter') {
      e.preventDefault();
      onEnter?.();
      return;
    } else if (k.length === 1) ed.type(k);
    else handled = false;
    if (handled) {
      e.preventDefault();
      changed();
    }
  };

  // Phone keyboards send text as input events rather than keys.
  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget.value;
    e.currentTarget.value = '';
    if (!t) return;
    for (const c of t) {
      if (!/[a-z_]/i.test(c)) takeAns(c);
      ed.type(c);
    }
    changed();
  };

  /** The box and gap under a screen point, or null when it's outside the math. */
  const spotAt = (target: Element | null, x: number): { block: Block; i: number } | null => {
    if (!target || !root.current?.contains(target)) return null;
    const itemEl = target.closest<HTMLElement>('[data-i]');
    const blockEl = (itemEl?.parentElement ?? target).closest<HTMLElement>('[data-b]');
    const block = blockEl ? blockIds.current.get(Number(blockEl.dataset.b)) : undefined;
    if (!block) return null;
    if (itemEl && root.current.contains(itemEl)) {
      const r = itemEl.getBoundingClientRect();
      const i = Number(itemEl.dataset.i);
      return { block, i: x > r.left + r.width / 2 ? i + 1 : i };
    }
    return { block, i: block.items.length };
  };

  // A value dragged onto the math goes in where it's dropped, as a number (links/grab.ts).
  const drop = (h: Held, at: { x: number; y: number } | null) => {
    const spot = at && spotAt(document.elementFromPoint(at.x, at.y), at.x);
    if (spot) ed.moveTo(spot.block, spot.i);
    const n = h.sent ? graphNumber(ansText(h.sent.offer.value)) : h.say;
    ed.paste(h.sent && !ed.isEmpty() && (n.startsWith('-') || n.includes('^')) ? `(${n})` : n);
    changed();
    lightUp(root.current);
    return true;
  };
  const latestDrop = useRef(drop);
  latestDrop.current = drop;
  useEffect(() => {
    const win = root.current?.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
    return win ? registerArea({ win, el: () => root.current, drop: (h, at) => latestDrop.current(h, at) }) : undefined;
  }, []);

  // Clicks: 1 places the cursor (drag to select), 2 selects a word, 3 selects everything.
  const press = useRef({ t: 0, x: 0, y: 0, n: 0, dragging: false, armed: false });

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    input.current?.focus();
    const p = press.current;
    const again = e.timeStamp - p.t < 450 && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6;
    p.n = again ? p.n + 1 : 1;
    p.t = e.timeStamp;
    p.x = e.clientX;
    p.y = e.clientY;
    p.dragging = false;
    p.armed = false;
    const spot = spotAt(e.target as Element, e.clientX);
    if (p.n >= 3) ed.selectAll();
    else if (p.n === 2 && spot) ed.selectWordAt(spot.block, spot.i);
    else if (spot && e.shiftKey) ed.selectTo(spot.block, spot.i);
    else if (spot) {
      ed.beginDrag(spot.block, spot.i);
      p.armed = true;
      root.current?.setPointerCapture?.(e.pointerId);
    } else ed.end();
    setVersion((v) => v + 1);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p.armed) return;
    // A small wobble is still a click (and a tap on a touch screen).
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
    p.dragging = true;
    const view = root.current?.querySelector<HTMLElement>('.mf-render');
    if (!view) return;
    const r = view.getBoundingClientRect();
    // Past the edge of a long expression: scroll it along.
    if (e.clientX < r.left + 12) view.scrollLeft -= 10;
    else if (e.clientX > r.right - 12) view.scrollLeft += 10;
    const x = Math.min(Math.max(e.clientX, r.left + 1), r.right - 1);
    const y = Math.min(Math.max(e.clientY, r.top + 1), r.bottom - 1);
    let spot = spotAt(document.elementFromPoint(x, y), x);
    // Left or right of all the math: the start or end of the whole line.
    if (!spot) spot = { block: ed.root, i: e.clientX < r.left + r.width / 2 ? 0 : ed.root.items.length };
    ed.dragTo(spot.block, spot.i);
    setVersion((v) => v + 1);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p.armed) return;
    p.armed = false;
    p.dragging = false;
    ed.endDrag();
    if (root.current?.hasPointerCapture?.(e.pointerId)) root.current.releasePointerCapture(e.pointerId);
  };

  // ─── Render ───
  blockIds.current = new Map();
  let nextId = 0;
  const sel = focused ? ed.selection() : null;
  const caret = <span className="mf-caret" key="caret" aria-hidden="true" />;

  const renderBlock = (b: Block, cls = ''): ReactNode => {
    const id = nextId++;
    blockIds.current.set(id, b);
    const here = focused && ed.cur.block === b && !sel;
    if (!b.items.length) {
      return (
        <span className={`mf-block mf-empty ${cls}`} data-b={id}>
          {here && caret}
        </span>
      );
    }
    const mask = wordMask(b.items);
    const out: ReactNode[] = [];
    b.items.forEach((it, i) => {
      if (here && ed.cur.i === i) out.push(caret);
      const selected = !!sel && ed.cur.block === b && i >= sel[0] && i < sel[1];
      out.push(<Fragment key={i}>{renderItem(it, i, mask[i], selected)}</Fragment>);
    });
    if (here && ed.cur.i === b.items.length) out.push(caret);
    return (
      <span className={`mf-block ${cls}`} data-b={id}>
        {out}
      </span>
    );
  };

  const renderItem = (it: Item, i: number, fnLetter: boolean, selected: boolean): ReactNode => {
    const s = selected ? ' is-sel' : '';
    switch (it.k) {
      case 'ch': {
        const c = it.c;
        const kind = /[0-9.]/.test(c) ? 'mf-num' : OPS.has(c) ? 'mf-op' : c === ',' ? 'mf-comma' : /[A-Za-zα-ωθπ]/.test(c) ? (fnLetter || c === 'π' ? 'mf-fn' : 'mf-var') : 'mf-sym';
        return (
          <span data-i={i} className={`mf-ch ${kind}${s}`}>
            {SHOW[c] ?? c}
          </span>
        );
      }
      case 'frac':
        return (
          <span data-i={i} className={`mf-frac${s}`}>
            {renderBlock(it.blocks[0], 'mf-num-part')}
            {renderBlock(it.blocks[1], 'mf-den-part')}
          </span>
        );
      case 'sup':
        return (
          <span data-i={i} className={`mf-sup${s}`}>
            {renderBlock(it.blocks[0])}
          </span>
        );
      case 'sub':
        return (
          <span data-i={i} className={`mf-sub${s}`}>
            {renderBlock(it.blocks[0])}
          </span>
        );
      case 'sqrt':
        return (
          <span data-i={i} className={`mf-sqrt${s}`}>
            <Radical className="mf-radical" />
            {renderBlock(it.blocks[0], 'mf-radicand')}
          </span>
        );
      case 'nroot':
        return (
          <span data-i={i} className={`mf-sqrt mf-nroot${s}`}>
            {renderBlock(it.blocks[0], 'mf-index')}
            <Radical className="mf-radical" />
            {renderBlock(it.blocks[1], 'mf-radicand')}
          </span>
        );
      case 'abs':
        return (
          <span data-i={i} className={`mf-abs${s}`}>
            {renderBlock(it.blocks[0])}
          </span>
        );
      case 'big':
        if (it.c === 'lim')
          return (
            <span data-i={i} className={`mf-big mf-lim${s}`}>
              <span className="mf-lim-word" aria-hidden="true">
                lim
              </span>
              {renderBlock(it.blocks[0], 'mf-big-lo')}
            </span>
          );
        return (
          <span data-i={i} className={`mf-big${s}`}>
            {renderBlock(it.blocks[1], 'mf-big-hi')}
            <span className="mf-big-sym" aria-hidden="true">
              {{ sum: '∑', prod: '∏', int: '∫' }[it.c]}
            </span>
            {renderBlock(it.blocks[0], 'mf-big-lo')}
          </span>
        );
    }
  };

  const empty = ed.isEmpty();
  return (
    <div ref={root} className={`mf ${focused ? 'is-focused' : ''} ${className}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <textarea
        ref={input}
        className="mf-input"
        aria-label={`${label}${empty ? '' : `: ${ed.text()}`}`}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        rows={1}
        onKeyDown={onKeyDown}
        onInput={onInput}
        onFocus={() => {
          setFocused(true);
          activeField.current = { focus: () => apiRef.current.focus(), cmd: (c) => apiRef.current.cmd(c) };
          onFocus?.();
        }}
        onBlur={() => {
          takeAns();
          setFocused(false);
          onBlur?.();
        }}
        onCopy={(e) => {
          e.preventDefault();
          e.clipboardData.setData('text/plain', ed.selectedText() || ed.text());
        }}
        onCut={(e) => {
          e.preventDefault();
          e.clipboardData.setData('text/plain', ed.cut());
          changed();
        }}
        onPaste={(e) => {
          e.preventDefault();
          ed.paste(e.clipboardData.getData('text/plain').replace(/\n/g, ' '));
          changed();
        }}
      />
      <div className="mf-render" aria-hidden="true">
        {empty && !focused && placeholder ? <span className="mf-placeholder">{placeholder}</span> : renderBlock(ed.root, 'mf-root')}
      </div>
    </div>
  );
});
