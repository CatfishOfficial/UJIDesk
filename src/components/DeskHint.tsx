import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';

/**
 * A few pencilled words on an empty desk, so nobody has to guess how to start.
 * Any window, drawing or sticker takes them away, and so does an open backpack.
 */
export function DeskHint({ compact }: { compact: boolean }) {
  const empty = useWorkspace((s) => !s.strokes.length && !s.stickers.length && !Object.values(s.windows).some((w) => !w.minimized));
  const busy = useUI((s) => s.backpackOpen || s.drawMode);
  if (!empty || busy) return null;
  return (
    <div className="desk-hint" aria-hidden="true">
      <p className="hand">{compact ? 'tap the backpack to start' : 'just start typing a problem'}</p>
      {!compact && <p className="desk-hint-small">or paste a photo of one</p>}
    </div>
  );
}
