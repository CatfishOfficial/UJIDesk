/**
 * The backpack while the Physics Sandbox has the screen: small, and only open
 * while you're reaching into it. Drag a thing out and it's in your hand on the
 * stage; click one and it follows the pointer until you put it down.
 */
import { useMemo } from 'react';
import { ArrowLeft, Settings, X } from 'lucide-react';
import { useUI } from '../../../state/ui';
import { InventoryGrid, type InventoryItem } from '../../ui/InventoryGrid';
import type { Kind } from '../../../physics/sandbox/model';
import { AccountSection } from '../../account/AccountSection';
import { CustomizeLink } from '../../backpack/views';
import { sandboxActions } from './bridge';
import { Switch } from './Field';
import { Glyph } from './Glyph';
import { KINDS } from './kinds';
import { useSandboxPrefs } from './prefs';

export function SandboxBag({ settings, compact }: { settings: boolean; compact: boolean }) {
  const setBackpack = useUI((s) => s.setBackpack);
  const items = useMemo((): InventoryItem[] => KINDS.map((k) => ({ id: k.kind, name: k.name, description: k.blurb, icon: <Glyph kind={k.kind} />, category: k.group })), []);
  const take = (item: InventoryItem, at?: { x: number; y: number }) => {
    setBackpack(false);
    sandboxActions()?.take(item.id as Kind, at);
  };
  return (
    <>
      <header className="sbx-bag-head">
        {settings ? (
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setBackpack(true, 'sbx-inventory')}>
            <ArrowLeft size={14} /> Things
          </button>
        ) : (
          <span className="sbx-bag-tip">{compact ? 'Tap one, then tap where it goes.' : 'Drag one out, or click it and place it.'}</span>
        )}
        <span className="sbx-gap" />
        {!settings && (
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setBackpack(true, 'settings')} aria-label="Settings" title="Settings">
            <Settings size={15} />
          </button>
        )}
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setBackpack(false)} aria-label="Close the backpack" title="Close (Tab)">
          <X size={15} />
        </button>
      </header>
      <div className="sbx-bag-body">
        {settings ? <SandboxSettings /> : <InventoryGrid items={items} variant="slots" sections label="Things to bring into the sandbox" onActivate={(i) => take(i)} onDragOut={compact ? undefined : take} />}
      </div>
    </>
  );
}

/** The sandbox's own settings, then the app-wide ones. Desk resets stay on the desk. */
function SandboxSettings() {
  const { snap, details, setSnap, setDetails } = useSandboxPrefs();
  return (
    <div className="bag-view">
      <Switch label="Always snap to the grid" checked={snap} onChange={setSnap} title="5 cm and 15°. Or hold Alt for one drag." />
      <Switch label="Show speeds and forces on everything" checked={details} onChange={setDetails} />
      <AccountSection />
      <CustomizeLink />
    </div>
  );
}
