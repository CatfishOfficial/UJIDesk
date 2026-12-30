import type { CSSProperties, ReactNode } from 'react';
import { useQuality } from '../../appearance/quality';
import { useWorkspace } from '../../state/store';
import { reducedMotion } from '../../state/motion';
import { MathView } from './MathView';
import { unitMarkup } from '../../math/formula/format';
import Counter from '../../vendor/react-bits/Counter/Counter';
import SpringCheck from '../../vendor/react-bits/SpringCheck/SpringCheck';
import StatusMark from '../../vendor/react-bits/StatusMark/StatusMark';
import SpotlightCard from '../../vendor/react-bits/SpotlightCard/SpotlightCard';

/**
 * Smooth pieces from React Bits (src/vendor/react-bits), dressed in UJI's colors.
 * Each one falls back to the plain version on Lite or when motion is turned down,
 * so old computers and reduce-motion users get exactly what they had before.
 */
export function useSmooth(): boolean {
  const quality = useQuality();
  const motion = useWorkspace((s) => s.settings.motion);
  return quality !== 'lite' && !reducedMotion(motion);
}

/** "8.06 m/s", "−3 m/s^2", "36.9°" → the number and its unit. Scientific notation (×10^n) isn't rolled. */
export function rollParts(text: string): { negative: boolean; value: number; decimals: number; unit: string } | null {
  const m = /^([−-])?(\d{1,9})(?:\.(\d{1,9}))?(°|\s+([^×\s][^×]*))?$/.exec(text.trim());
  if (!m) return null;
  return {
    negative: !!m[1],
    value: Number(m[3] ? `${m[2]}.${m[3]}` : m[2]),
    decimals: m[3]?.length ?? 0,
    unit: m[4] === '°' ? '°' : (m[5] ?? '').trim(),
  };
}

/**
 * An answer value whose digits roll into place (React Bits Counter), with its
 * unit drawn as math beside it. `text` is the plain value ("8.06 m/s"); `markup`
 * is what's drawn when it can't roll.
 */
export function RollingValue({ text, markup, size = 'lg', intro = true }: { text: string; markup: string; size?: 'sm' | 'lg' | 'xl'; /** Roll up from zero when it first shows. */ intro?: boolean }) {
  const smooth = useSmooth();
  const parts = smooth ? rollParts(text) : null;
  if (!parts) return <MathView m={markup} size={size} wrap />;
  const unit = parts.unit === '°' ? '°' : parts.unit ? unitMarkup(parts.unit).trim() : '';
  return (
    <span className={`roll-value math-${size}`}>
      <Counter
        className="roll-num"
        value={parts.value}
        decimals={parts.decimals}
        format={{ useGrouping: parts.value >= 10000 }}
        prefix={parts.negative ? '−' : undefined}
        fontSize="1em"
        duration={0.8}
        bounce={0.18}
        stagger={0.05}
        fade={0.25}
        intro={intro}
      />
      {unit && <MathView m={unit} className={parts.unit === '°' ? 'roll-unit is-degree' : 'roll-unit'} />}
    </span>
  );
}

/** A checkbox whose tick springs in (React Bits SpringCheck). Plain checkbox on Lite or reduced motion. */
export function SmoothCheck({ checked, onChange, disabled, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  const smooth = useSmooth();
  if (!smooth) return <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} aria-label={label} />;
  return <SpringCheck className="uji-check" checked={checked} onChange={onChange} disabled={disabled} ariaLabel={label} strike="none" boxSize={18} boxRadius={5} bounce={0.45} color="var(--ink-2)" fillColor="var(--accent)" checkColor="var(--on-accent)" />;
}

/** A check or a cross that draws itself (React Bits StatusMark). Holds still on Lite. */
export function ResultMark({ ok, label }: { ok: boolean; label: string }) {
  return <StatusMark className="uji-mark" status={ok ? 'done' : 'failed'} label={label} size={16} fontSize={12.5} strokeWidth={2} strike={false} />;
}

/**
 * A card that lights up softly under the pointer (React Bits SpotlightCard).
 * Plain card on Lite, with reduced motion, or without a mouse (nothing to follow).
 */
export function GlowCard({ className = '', children }: { className?: string; children: ReactNode }) {
  const smooth = useSmooth();
  const fine = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;
  if (!smooth || !fine) return <div className={className}>{children}</div>;
  return (
    <SpotlightCard className={`uji-glow ${className}`} spotlightColor="var(--accent)" intensity={0.2} borderGlow={0.8} spotlightSize={220} proximity={60} flare={false}
      theme="dark"
      style={{ '--spotlight-card-surface': 'transparent', '--spotlight-card-border': 'transparent', '--spotlight-card-shadow': 'none' } as CSSProperties}
    >
      {children}
    </SpotlightCard>
  );
}
