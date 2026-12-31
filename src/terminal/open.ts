import { useWorkspace } from '../state/store';

/** Opens the Terminal, or brings it forward (the Konami code, the bag). Doesn't load the Terminal's own code: its window does. */
export function openTerminal() {
  const ws = useWorkspace.getState();
  const open = Object.values(ws.windows).find((w) => w.type === 'terminal');
  if (open) {
    ws.restore(open.id);
    ws.focusWindow(open.id);
  } else ws.openWindow('terminal');
}
