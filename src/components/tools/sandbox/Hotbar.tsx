/**
 * The hotbar: nine favourite things along the bottom of the sandbox, picked
 * with a click, a drag onto the stage, or the keys 1–9. The backpack holds
 * everything; "More" opens it.
 */
import { Backpack } from 'lucide-react';
import type { Kind } from '../../../physics/sandbox/model';
import { infoOf } from './kinds';
import { Glyph } from './Palette';
import { DRAG_KIND } from './Stage';

export const DEFAULT_HOTBAR: Kind[] = ['ball', 'block', 'cart', 'ramp', 'platform', 'spring', 'rope', 'push', 'probe'];

interface Props {
  slots: Kind[];
  onPick: (k: Kind) => void;
  placing: Kind | null;
  disabled?: boolean;
  onMore: () => void;
  moreOpen?: boolean;
}

export function Hotbar({ slots, onPick, placing, disabled, onMore, moreOpen }: Props) {
  return (
    <div className="sbx-hotbar sbx-float" role="toolbar" aria-label="Hotbar">
      {slots.map((k, i) => {
        const info = infoOf(k);
        return (
          <button
            key={`${i}-${k}`}
            type="button"
            className={`sbx-slot${placing === k ? ' is-on' : ''}`}
            draggable={info.place === 'drop' && !disabled}
            disabled={disabled}
            aria-pressed={placing === k}
            aria-keyshortcuts={String(i + 1)}
            onDragStart={(e) => {
              e.dataTransfer.setData(DRAG_KIND, k);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => onPick(k)}
            title={`${info.name} (${i + 1}): ${info.blurb}`}
          >
            <span className="sbx-slot-key" aria-hidden>
              {i + 1}
            </span>
            <Glyph kind={k} />
            <span className="sbx-slot-name">{info.name}</span>
          </button>
        );
      })}
      <span className="sbx-sep" />
      <button type="button" className={`sbx-slot is-more${moreOpen ? ' is-on' : ''}`} onClick={onMore} aria-expanded={moreOpen} title="Everything you can bring in">
        <Backpack size={18} aria-hidden />
        <span className="sbx-slot-name">More</span>
      </button>
    </div>
  );
}
