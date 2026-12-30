import { createPortal } from 'react-dom';
import { Link2 } from 'lucide-react';
import { currentScale } from '../state/scale';
import { useValueDrag } from './send';

/** The value under the pointer while a result is dragged off a scratchpad (send.ts), and what letting go would do. */
export function ValueDrag() {
  const d = useValueDrag();
  if (!d.sent) return null;
  const s = currentScale();
  const { offer, say, follows } = d.sent;
  const live = d.live && follows && d.over !== 'plain';
  return createPortal(
    <div className={`value-drag ${d.over ? 'is-over' : ''}`} style={{ left: d.x / s + 12, top: d.y / s + 10 }} aria-hidden="true">
      <span className="value-drag-what">
        {live && <Link2 size={12} />}
        {follows && <strong>{offer.symbol ?? offer.label}</strong>} {d.gets && d.gets !== say ? `${say} → ${d.gets}` : say}
      </span>
      <span className="value-drag-hint">{!d.over ? 'Drop it on a box' : live ? 'Let go to link it' : follows && d.over !== 'plain' ? 'Let go to copy, or hold Shift to link' : 'Let go to copy'}</span>
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}
