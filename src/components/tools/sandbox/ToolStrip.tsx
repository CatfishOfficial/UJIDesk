/** The tools down the right side: a click or 1 to 9 picks one, and it stays picked until you pick the Hand (or press Esc). */
import { PixelIcon } from '../../ui/pixel-icons/PixelIcon';
import { TOOLS, type ToolId } from './kinds';

export function ToolStrip({ tool, onPick }: { tool: ToolId; onPick: (t: ToolId) => void }) {
  return (
    <div className="sbx-strip sbx-float" role="toolbar" aria-label="Tools" aria-orientation="vertical">
      {TOOLS.map((t, i) => (
        <button key={t.id} type="button" className={`sbx-tool${tool === t.id ? ' is-on' : ''}`} aria-pressed={tool === t.id} aria-keyshortcuts={String(i + 1)} aria-label={t.name} title={`${t.name} (${i + 1})`} onClick={() => onPick(t.id)}>
          <PixelIcon name={t.icon} size={32} />
          <span className="sbx-key" aria-hidden>
            {i + 1}
          </span>
        </button>
      ))}
    </div>
  );
}
