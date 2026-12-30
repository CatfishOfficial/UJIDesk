/**
 * The Physics Sandbox as its own place: it takes over the whole screen, like
 * going to a different site. The desk waits, parked, until "Desk" brings it
 * back (state/store.ts enterSandbox, leaveSandbox).
 */
import { useEffect } from 'react';
import { useWorkspace } from '../../../state/store';
import { Sandbox } from './Sandbox';

export function SandboxApp() {
  const id = useWorkspace((s) => Object.values(s.windows).find((w) => w.type === 'simulation')?.id ?? null);
  // In the sandbox with no sandbox (an old save): make it.
  useEffect(() => {
    if (!id) useWorkspace.getState().enterSandbox();
  }, [id]);
  return (
    <main className="sbx-app" aria-label="Physics Sandbox">
      {id && <Sandbox key={id} winId={id} />}
    </main>
  );
}
