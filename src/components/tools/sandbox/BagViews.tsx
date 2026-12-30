/**
 * The backpack's views while the Physics Sandbox has the screen: the
 * inventory (everything you can bring in) and the experiments.
 */
import { useMemo } from 'react';
import { useUI } from '../../../state/ui';
import { InventoryGrid, type InventoryItem } from '../../ui/InventoryGrid';
import { STARTERS, STARTER_IDS, type StarterId } from '../../../physics/sandbox/presets';
import type { Kind } from '../../../physics/sandbox/model';
import { KINDS } from './kinds';
import { Glyph, STARTER_ICON } from './Glyph';
import { PixelIcon } from '../../ui/pixel-icons/PixelIcon';
import { sandboxActions } from './bridge';
import { useSandboxPrefs } from './prefs';
import { Switch } from './Field';
import { AccountSection } from '../../account/AccountSection';
import { CustomizeLink } from '../../backpack/views';

export function SandboxInventoryView({ compact }: { compact: boolean }) {
  const setBackpack = useUI((s) => s.setBackpack);
  const items = useMemo(
    (): InventoryItem[] =>
      KINDS.map((k) => ({
        id: k.kind,
        name: k.name,
        description: k.blurb,
        icon: <Glyph kind={k.kind} />,
        category: k.group,
        keywords: [k.group.toLowerCase()],
      })),
    [],
  );
  return (
    <div className="bag-view sbx-bag">
      <h3 className="bag-h3">Inventory</h3>
      <InventoryGrid
        items={items}
        variant="slots"
        sections
        search
        autoFocus
        searchPlaceholder="Search the inventory"
        label="Things to bring into the sandbox"
        onActivate={(item) => {
          setBackpack(false);
          sandboxActions()?.pick(item.id as Kind);
        }}
        onDrop={
          compact
            ? undefined
            : (item, at) => {
                setBackpack(false);
                sandboxActions()?.dropAt(item.id as Kind, at);
              }
        }
      />
      <p className="backpack-foot">{compact ? 'Tap to bring one in.' : 'Click to bring one in, or drag it onto the stage.'} Springs, ropes and pushes then ask where they go.</p>
    </div>
  );
}

export function SandboxExperimentsView() {
  const setBackpack = useUI((s) => s.setBackpack);
  const go = (id: StarterId | 'empty') => {
    setBackpack(false);
    sandboxActions()?.experiment(id);
  };
  const current = sandboxActions()?.current ?? null;
  return (
    <div className="bag-view sbx-bag">
      <h3 className="bag-h3">Experiments</h3>
      <p className="muted small">Ready-made setups that act out a solver’s problem, with what they measure beside the solver’s answer.</p>
      <ul className="sbx-bag-exps">
        {STARTER_IDS.map((id) => (
          <li key={id}>
            <button type="button" className={`sbx-bag-exp${current === id ? ' is-current' : ''}`} onClick={() => go(id)}>
              <span className="sbx-bag-exp-head">
                <PixelIcon name={STARTER_ICON[id]} size={32} />
                <span className="sbx-bag-exp-name">{STARTERS[id].label}</span>
              </span>
              <span className="muted small">{STARTERS[id].blurb}</span>
              <span className="sbx-bag-exp-solver">{STARTERS[id].solver.title}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="sbx-bag-exp is-empty" onClick={() => go('empty')}>
            <span className="sbx-bag-exp-name">Empty stage</span>
            <span className="muted small">Start from nothing.</span>
          </button>
        </li>
      </ul>
    </div>
  );
}

/** Settings while the sandbox has the screen: its own, then the app-wide ones. Desk resets stay on the desk. */
export function SandboxSettingsView() {
  const { snap, paths, setSnap, setPaths } = useSandboxPrefs();
  return (
    <div className="bag-view sbx-bag">
      <h3 className="bag-h3">Settings</h3>
      <div className="inv-group-name">Sandbox</div>
      <div className="sbx-bag-prefs">
        <Switch label="Snap to the grid (5 cm)" checked={snap} onChange={setSnap} />
        <Switch label="Show where things will go" checked={paths} onChange={setPaths} title="Faint paths before you press Play." />
      </div>
      <AccountSection />
      <CustomizeLink />
      <p className="muted small">Clearing and resetting the desk is in the backpack’s settings on the desk.</p>
    </div>
  );
}
