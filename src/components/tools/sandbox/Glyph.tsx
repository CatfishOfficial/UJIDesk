/** The pixel icon of each kind of sandbox element, for the backpack. */
import type { Kind } from '../../../physics/sandbox/model';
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
  balloon: 'sbxBalloon',
  magnet: 'sbxMagnet',
  conveyor: 'sbxConveyor',
  thruster: 'sbxThruster',
  motor: 'sbxMotor',
  fan: 'sbxFan',
};

export function Glyph({ kind, size = 32 }: { kind: Kind; size?: number }) {
  return <PixelIcon name={KIND_ICON[kind]} size={size} className="sbx-glyph" />;
}
