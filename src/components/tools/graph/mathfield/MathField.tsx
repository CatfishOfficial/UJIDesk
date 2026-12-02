import { Fragment, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { BUILTINS } from '../../../../math/graph/parse';
import { Block, Editor, type Item } from './model';

/**
 * A live math field: type "/" for a fraction, "^" for an exponent, "sqrt" for a
 * root, and the boxes appear as you go. A hidden textarea takes the keys, so
 * hardware keyboards, phone keyboards, paste and screen readers all work.
 */

export type FieldCmd =
  | { t: 'type'; s: string }
  | { t: 'frac' | 'sup' | 'sub' | 'sqrt' | 'nroot' | 'abs' | 'left' | 'right' | 'back' | 'clear' | 'enter' }
  | { t: 'big'; op: 'sum' | 'prod' | 'int' };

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
const OPS = new Set(['+', '-', '=', '<', '>', '≤', '≥', '~', '·', ':']);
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

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key;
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
    for (const c of t) ed.type(c);
    changed();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    input.current?.focus();
    const target = e.target as HTMLElement;
    const itemEl = target.closest<HTMLElement>('[data-i]');
    const blockEl = (itemEl?.parentElement ?? target).closest<HTMLElement>('[data-b]');
    const block = blockEl ? blockIds.current.get(Number(blockEl.dataset.b)) : null;
    if (itemEl && block && root.current?.contains(itemEl)) {
      const r = itemEl.getBoundingClientRect();
      const i = Number(itemEl.dataset.i);
      ed.moveTo(block, e.clientX > r.left + r.width / 2 ? i + 1 : i, e.shiftKey);
    } else if (block) ed.moveTo(block, block.items.length, e.shiftKey);
    else ed.end();
    setVersion((v) => v + 1);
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
            <span className="mf-radical" aria-hidden="true">
              √
            </span>
            {renderBlock(it.blocks[0], 'mf-radicand')}
          </span>
        );
      case 'nroot':
        return (
          <span data-i={i} className={`mf-sqrt mf-nroot${s}`}>
            {renderBlock(it.blocks[0], 'mf-index')}
            <span className="mf-radical" aria-hidden="true">
              √
            </span>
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
    <div ref={root} className={`mf ${focused ? 'is-focused' : ''} ${className}`} onPointerDown={onPointerDown}>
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
