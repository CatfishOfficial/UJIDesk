import type { Settings } from './types';

/**
 * Whether animations should hold still. settings.motion:
 * - 'system' (default): follow the device's reduce-motion setting.
 * - 'reduced': always still.
 * - 'full': always animate, even when the device asks for reduced motion
 *   (school computers can force that on). The terminal's `motion full` sets it.
 *
 * CSS does the same: every `@media (prefers-reduced-motion: reduce)` rule is
 * scoped to `:root:not([data-motion='full'])`, which App keeps on <html>.
 */
export function reducedMotion(motion: Settings['motion'] | string | undefined = document.documentElement.dataset.motion): boolean {
  if (motion === 'reduced') return true;
  if (motion === 'full') return false;
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
