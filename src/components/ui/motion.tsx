import { LazyMotion, MotionConfig, type Transition } from 'motion/react';
import type { ReactNode } from 'react';
import { useAppearance } from '../../appearance/apply';
import { useQuality, type Quality } from '../../appearance/quality';
import { useWorkspace } from '../../state/store';
import { reducedMotion } from '../../state/motion';

export type Feel = 'calm' | 'normal' | 'bouncy';

/**
 * The springs every control shares. Customize → Motion → Windows (calm, normal, bouncy)
 * sets how lively they are; Lite swaps springs for short eases, which are cheaper to run.
 */
export function springs(feel: Feel, quality: Quality) {
  if (quality === 'lite') {
    const ease: Transition = { type: 'tween', duration: 0.14, ease: [0.2, 0, 0, 1] };
    return { snappy: ease, soft: ease, bouncy: ease, pop: ease };
  }
  const bounce = feel === 'bouncy' ? 1.35 : feel === 'calm' ? 0.55 : 1;
  const s = (stiffness: number, damping: number, mass = 1): Transition => ({ type: 'spring', stiffness, damping: damping / Math.sqrt(bounce), mass });
  return {
    /** Thumbs and highlights that should land fast. */
    snappy: s(620, 38),
    /** Panels and popovers. */
    soft: s(340, 32),
    /** Things that are meant to wobble a little (switches, swatches). */
    bouncy: s(520, 22),
    /** Quick pops in (toasts, tooltips). */
    pop: s(700, 30, 0.8),
  };
}

export function useSprings() {
  const feel = useAppearance().anim;
  return springs(feel, useQuality());
}

const loadFeatures = () => import('./motionFeatures').then((m) => m.default);

/** Wraps the app: loads motion's features once and makes it follow UJI's own reduce-motion setting. */
export function MotionRoot({ children }: { children: ReactNode }) {
  const motion = useWorkspace((s) => s.settings.motion);
  const still = reducedMotion(motion);
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion={still ? 'always' : 'never'}>{children}</MotionConfig>
    </LazyMotion>
  );
}
