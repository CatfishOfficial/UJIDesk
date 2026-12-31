import { LayoutGrid, PencilLine, Settings2, TextCursorInput } from 'lucide-react';
import { usePracticeLock, useWorkspace } from '../state/store';
import type { WindowType } from '../state/types';
import { TOOLS } from '../data/tools';
import { TOOL_ICONS } from './ui/icons';
import { useUI } from '../state/ui';
import { DEFAULT_ARRANGE, type ArrangeSettings } from '../state/snap';
import { ContextMenu, MenuChip, MenuChips, MenuItem, MenuLabel, MenuSeparator } from './ui/ContextMenu';

/** What people reach for most, to put down right where they clicked. */
const HANDY: WindowType[] = ['calculator', 'graph', 'scratchpad', 'sticky', 'reference', 'timer'];

/** Right-click on the empty whiteboard: start a problem, put something down here, tidy up, and the arrangement toggles. */
export function BoardMenu({ x, y, onClose }: { x: number; y: number; onClose: () => void }) {
  const tidyUp = useWorkspace((s) => s.tidyUp);
  const open = useWorkspace((s) => Object.values(s.windows).filter((w) => !w.minimized).length);
  const arrange = useWorkspace((s) => s.settings.arrange ?? DEFAULT_ARRANGE);
  const setSettings = useWorkspace((s) => s.setSettings);
  const setBackpack = useUI((s) => s.setBackpack);
  const practicing = usePracticeLock();
  const then = (run: () => void) => () => {
    onClose();
    run();
  };
  const flip = (k: keyof Pick<ArrangeSettings, 'grid' | 'windows' | 'guides'>) => setSettings({ arrange: { ...arrange, [k]: !arrange[k] } });
  return (
    <ContextMenu x={x} y={y} label="Whiteboard options" onClose={onClose}>
      {!practicing && (
        <MenuItem icon={<TextCursorInput size={14} />} hint="or just type" onSelect={then(() => useUI.getState().startTyping(''))}>
          Type a problem
        </MenuItem>
      )}
      <MenuItem icon={<PencilLine size={14} />} onSelect={then(() => useUI.getState().setDrawMode(true))}>
        Draw on the desk
      </MenuItem>
      <MenuLabel>Put down here</MenuLabel>
      <MenuChips label="Put down here">
        {HANDY.map((t) => {
          const I = TOOL_ICONS[t];
          return <MenuChip key={t} icon={<I size={20} />} title={TOOLS[t].title} onSelect={then(() => useWorkspace.getState().openWindow(t, { at: { x, y } }))} />;
        })}
      </MenuChips>
      <MenuSeparator />
      <MenuItem
        icon={<LayoutGrid size={14} />}
        disabled={!open}
        hint={open ? undefined : 'nothing open'}
        onSelect={() => {
          onClose();
          tidyUp();
        }}
      >
        Tidy up windows
      </MenuItem>
      <MenuSeparator />
      <MenuLabel>Window arrangement</MenuLabel>
      <MenuItem checked={arrange.grid} onSelect={() => flip('grid')} hint={`${arrange.gridSize}px`}>
        Snap to grid
      </MenuItem>
      <MenuItem checked={arrange.windows} onSelect={() => flip('windows')}>
        Snap to windows
      </MenuItem>
      <MenuItem checked={arrange.guides} onSelect={() => flip('guides')}>
        Alignment guides
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        icon={<Settings2 size={14} />}
        onSelect={() => {
          onClose();
          setBackpack(true, 'settings');
        }}
      >
        Arrangement settings…
      </MenuItem>
    </ContextMenu>
  );
}
