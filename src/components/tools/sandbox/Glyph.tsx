/** The pixel icon of each kind of sandbox element and each experiment, for the hotbar and the backpack. */
import type { Kind } from '../../../physics/sandbox/model';
import type { StarterId } from '../../../physics/sandbox/presets';
import { PixelIcon, type PixelIconName } from '../../ui/pixel-icons/PixelIcon';

export const KIND_ICON: Record<Kind, PixelIconName> = {
  ball: 'sbxBall',
  block: 'sbxBlock',
  cart: 'sbxCart',
  ramp: 'sbxRamp',
  platform: 'sbxPlatform',
  spring: 'sbxSpring',
  rope: 'sbxRope',
  rod: 'sbxRod',
  pulley: 'sbxPulley',
  pin: 'sbxPin',
  push: 'sbxPush',
  probe: 'sbxProbe',
  gate: 'sbxGate',
};

export const STARTER_ICON: Record<StarterId, PixelIconName> = {
  projectile: 'sbxProjectile',
  fall: 'sbxFall',
  ramp: 'sbxRampScene',
  spring: 'sbxSpringScene',
  pendulum: 'sbxPendulum',
  atwood: 'sbxAtwood',
  collision: 'sbxCollision',
};

export function Glyph({ kind, size = 32 }: { kind: Kind; size?: number }) {
  return <PixelIcon name={KIND_ICON[kind]} size={size} className="sbx-glyph" />;
}
