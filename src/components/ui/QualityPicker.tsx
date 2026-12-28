import { QUALITIES, useDevice, useQuality, type QualityPick } from '../../appearance/quality';
import { SegThumb } from './controls/SegThumb';

const NAMES = { lite: 'Lite', standard: 'Standard', max: 'Max' } as const;

/**
 * Effects quality: Auto, Lite, Standard or Max. Auto says what it chose for this computer.
 * Saved on this computer only (a school Chromebook and a home laptop each keep their own).
 */
export function QualityPicker({ className = '' }: { className?: string }) {
  const pick = useDevice((s) => s.quality);
  const detected = useDevice((s) => s.detected);
  const capped = useDevice((s) => s.cap);
  const setQuality = useDevice((s) => s.setQuality);
  const now = useQuality();
  return (
    <div className={`quality-pick ${className}`}>
      <div className="seg" role="radiogroup" aria-label="Effects quality">
        <SegThumb pick={pick} />
        {QUALITIES.map((q) => (
          <button key={q.id} type="button" role="radio" aria-checked={pick === q.id} aria-pressed={pick === q.id} title={q.hint} onClick={() => setQuality(q.id as QualityPick)}>
            {q.id === 'auto' ? `Auto · ${NAMES[now]}` : q.label}
          </button>
        ))}
      </div>
      {pick === 'auto' && capped && capped !== detected && <span className="muted small">Turned down to keep things smooth on this computer.</span>}
    </div>
  );
}
