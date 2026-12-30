/** Time: freeze or run, slow motion and speed, and (frozen) a short step on. */
import { Pause, Play, Snail, StepForward } from 'lucide-react';
import { Select } from '../../ui/controls/Select';

const SPEEDS = [0.1, 0.25, 0.5, 1, 2];
const LABEL: Record<number, string> = { 0.1: '0.1×', 0.25: '¼×', 0.5: '½×', 1: '1×', 2: '2×' };

export function TimePill({ frozen, speed, onFreeze, onSlow, onSpeed, onStep }: { frozen: boolean; speed: number; onFreeze: () => void; onSlow: () => void; onSpeed: (s: number) => void; onStep: () => void }) {
  return (
    <div className={`sbx-time sbx-float${frozen ? ' is-frozen' : ''}`} role="toolbar" aria-label="Time">
      <button type="button" className="btn btn-sm sbx-freeze" onClick={onFreeze} aria-pressed={frozen} title={frozen ? 'Let time run (Space)' : 'Freeze time (Space). You can still move and change everything.'}>
        {frozen ? <Play size={15} /> : <Pause size={15} />}
        <span>{frozen ? 'Frozen' : 'Running'}</span>
      </button>
      {frozen && (
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={onStep} aria-label="A short step on" title="A short step on, 0.05 s (.)">
          <StepForward size={15} />
        </button>
      )}
      <button type="button" className={`btn btn-quiet btn-sm btn-icon${speed < 1 ? ' is-on' : ''}`} onClick={onSlow} aria-pressed={speed < 1} aria-label="Slow motion" title="Slow motion (G)">
        <Snail size={16} />
      </button>
      <Select className="sbx-speed" label="Speed" value={String(speed)} options={SPEEDS.map((x) => ({ id: String(x), label: LABEL[x] }))} onChange={(v) => onSpeed(Number(v))} />
    </div>
  );
}
