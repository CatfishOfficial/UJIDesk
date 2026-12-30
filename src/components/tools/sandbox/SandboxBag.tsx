/**
 * The sandbox's own small backpack, inside its window, and only open while
 * you're reaching into it. Drag a thing out and it's in your hand on the
 * stage; click one and it follows the pointer until you put it down.
 */
import { useMemo } from 'react';
import { InventoryGrid, type InventoryItem } from '../../ui/InventoryGrid';
import type { Kind } from '../../../physics/sandbox/model';
import { Switch } from './Field';
import { Glyph } from './Glyph';
import { KINDS } from './kinds';
import { useSandboxPrefs } from './prefs';

/** With `at` (viewport pixels) the thing is being dragged out; without, it was clicked. `touch`: tapping only, so a finger can scroll the list. */
export function SandboxBag({ touch, onTake }: { touch: boolean; onTake: (k: Kind, at?: { x: number; y: number }) => void }) {
  const { snap, setSnap } = useSandboxPrefs();
  const items = useMemo((): InventoryItem[] => KINDS.map((k) => ({ id: k.kind, name: k.name, description: k.blurb, icon: <Glyph kind={k.kind} />, category: k.group })), []);
  const take = (item: InventoryItem, at?: { x: number; y: number }) => onTake(item.id as Kind, at);
  return (
    <div className="sbx-bag sbx-float" id="sbx-bag" role="dialog" aria-label="Things to bring in">
      <p className="sbx-bag-tip">{touch ? 'Tap one, then tap where it goes.' : 'Drag one out, or click it and place it.'}</p>
      <div className="sbx-bag-body">
        <InventoryGrid items={items} variant="slots" sections label="Things to bring into the sandbox" onActivate={(i) => take(i)} onDragOut={touch ? undefined : take} />
      </div>
      <Switch label="Snap to the grid" checked={snap} onChange={setSnap} title="5 cm and 15°. Or hold Alt for one drag." />
    </div>
  );
}
