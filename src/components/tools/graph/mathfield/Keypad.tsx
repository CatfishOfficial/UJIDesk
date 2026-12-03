import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CornerDownLeft, Delete } from 'lucide-react';
import { activeField, type FieldCmd } from './MathField';

/**
 * An on-screen math keypad for touch screens and Chromebooks. Keys type into
 * whichever math field was focused last, without stealing its focus.
 */

interface Key {
  label: ReactNode;
  cmd: FieldCmd;
  aria: string;
  kind?: 'num' | 'op' | 'fn' | 'act';
}

const T = (s: string, label: ReactNode = s, aria = s, kind: Key['kind'] = 'fn'): Key => ({ label, cmd: { t: 'type', s }, aria, kind });
const N = (s: string) => T(s, s, s, 'num');
const O = (s: string, label = s, aria = s) => T(s, label, aria, 'op');

const ACTIONS: Key[] = [
  { label: <ArrowLeft size={15} />, cmd: { t: 'left' }, aria: 'Move left', kind: 'act' },
  { label: <ArrowRight size={15} />, cmd: { t: 'right' }, aria: 'Move right', kind: 'act' },
  { label: <Delete size={15} />, cmd: { t: 'back' }, aria: 'Backspace', kind: 'act' },
  { label: <CornerDownLeft size={15} />, cmd: { t: 'enter' }, aria: 'Next line', kind: 'act' },
];

const PADS: Record<'123' | 'abc' | 'f(x)', Key[][]> = {
  '123': [
    [T('x', <i>x</i>), T('y', <i>y</i>), { label: <>a<sup>2</sup></>, cmd: { t: 'type', s: '^2' }, aria: 'squared' }, { label: <>a<sup>b</sup></>, cmd: { t: 'sup' }, aria: 'power' }, N('7'), N('8'), N('9'), { label: '÷', cmd: { t: 'frac' }, aria: 'fraction', kind: 'op' }],
    [O('('), O(')'), O('<'), O('>'), N('4'), N('5'), N('6'), O('*', '×', 'times')],
    [{ label: '|a|', cmd: { t: 'abs' }, aria: 'absolute value' }, O(','), O('≤', '≤', 'at most'), O('≥', '≥', 'at least'), N('1'), N('2'), N('3'), O('-', '−', 'minus')],
    [{ label: '√', cmd: { t: 'sqrt' }, aria: 'square root' }, T('π'), T('θ', <i>θ</i>, 'theta'), { label: <>a<sub>b</sub></>, cmd: { t: 'sub' }, aria: 'subscript' }, N('0'), N('.'), O('='), O('+')],
  ],
  abc: [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'].map((c) => T(c, <i>{c}</i>)),
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'θ'].map((c) => T(c, <i>{c}</i>)),
    [...['z', 'x', 'c', 'v', 'b', 'n', 'm'].map((c) => T(c, <i>{c}</i>)), O('~', '~', 'regression'), O('['), O(']')],
  ],
  'f(x)': [
    [T('sin('), T('cos('), T('tan('), T('ln('), T('log('), { label: <>log<sub>a</sub></>, cmd: { t: 'type', s: 'log_' }, aria: 'log base' }, { label: <>e<sup>x</sup></>, cmd: { t: 'type', s: 'e^' }, aria: 'e to the power' }],
    [T('arcsin(', 'sin⁻¹', 'inverse sine'), T('arccos(', 'cos⁻¹', 'inverse cosine'), T('arctan(', 'tan⁻¹', 'inverse tangent'), { label: <><sup>n</sup>√</>, cmd: { t: 'nroot' }, aria: 'nth root' }, T('!', 'n!', 'factorial'), O('{'), O('}')],
    [{ label: '∑', cmd: { t: 'big', op: 'sum' }, aria: 'sum' }, { label: '∏', cmd: { t: 'big', op: 'prod' }, aria: 'product' }, { label: '∫', cmd: { t: 'big', op: 'int' }, aria: 'integral' }, T('d/dx', 'd/dx', 'derivative'), T('mean('), T('nCr('), O(':')],
    [
      { label: 'lim', cmd: { t: 'big', op: 'lim' }, aria: 'limit' },
      O('→', '→', 'approaches'),
      T('∞', '∞', 'infinity'),
      { label: <>a<sup>+</sup></>, cmd: { t: 'type', s: '^+' }, aria: 'from the right' },
      { label: <>f<sup>−1</sup></>, cmd: { t: 'type', s: '^(-1)' }, aria: 'inverse function' },
      T("'", 'f′', 'prime'),
      T(' dx', 'dx', 'd x, to end an integral'),
    ],
  ],
};

export function Keypad() {
  const [tab, setTab] = useState<keyof typeof PADS>('123');
  const press = (k: Key) => activeField.current?.cmd(k.cmd);
  return (
    <div className="keypad" role="group" aria-label="Math keypad" onPointerDown={(e) => e.preventDefault()}>
      <div className="keypad-tabs" role="tablist">
        {(Object.keys(PADS) as (keyof typeof PADS)[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`keypad-tab ${tab === t ? 'is-on' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
        <span className="keypad-actions">
          {ACTIONS.map((k) => (
            <button key={k.aria} type="button" className="keypad-key is-act" aria-label={k.aria} onClick={() => press(k)}>
              {k.label}
            </button>
          ))}
        </span>
      </div>
      <div className={`keypad-grid is-${tab === 'f(x)' ? 'fn' : tab}`}>
        {PADS[tab].map((row, r) => (
          <div key={r} className="keypad-row">
            {row.map((k, i) => (
              <button key={i} type="button" className={`keypad-key is-${k.kind ?? 'fn'}`} aria-label={k.aria} onClick={() => press(k)}>
                <span>{k.label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
