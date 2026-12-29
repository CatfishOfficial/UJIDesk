/** What each kind of sandbox element is called, which palette group it's in, and how it's placed. */
import type { El, Kind } from '../../../physics/sandbox/model';

export type Group = 'Bodies' | 'Surfaces' | 'Connectors' | 'Pushes and measuring';

export interface KindInfo {
  kind: Kind;
  name: string;
  group: Group;
  blurb: string;
  /**
   * How it goes on the stage: dropped at a point, joined between two ends
   * (bodies or fixed points), or put on a body.
   */
  place: 'drop' | 'join' | 'onBody' | 'pulley';
}

export const KINDS: KindInfo[] = [
  { kind: 'ball', name: 'Ball', group: 'Bodies', blurb: 'Rolls and bounces.', place: 'drop' },
  { kind: 'block', name: 'Block', group: 'Bodies', blurb: 'Slides, with friction.', place: 'drop' },
  { kind: 'cart', name: 'Cart', group: 'Bodies', blurb: 'Rolls on wheels: friction never slows it.', place: 'drop' },
  { kind: 'ramp', name: 'Ramp', group: 'Surfaces', blurb: 'A slope. Drag its top to change the angle.', place: 'drop' },
  { kind: 'platform', name: 'Platform', group: 'Surfaces', blurb: 'A shelf or a floor. Turn it upright for a wall.', place: 'drop' },
  { kind: 'spring', name: 'Spring', group: 'Connectors', blurb: 'Pulls back with F = k × stretch. Click two ends.', place: 'join' },
  { kind: 'rope', name: 'Rope', group: 'Connectors', blurb: 'Pulls, never pushes, and can go slack. Click two ends.', place: 'join' },
  { kind: 'rod', name: 'Rod', group: 'Connectors', blurb: 'A light stick that keeps two ends the same distance apart.', place: 'join' },
  { kind: 'pulley', name: 'Pulley', group: 'Connectors', blurb: 'Click where the wheel goes, then the two bodies its rope holds.', place: 'pulley' },
  { kind: 'pin', name: 'Pin', group: 'Connectors', blurb: 'Pins a body to the world: it can only turn round the pin.', place: 'onBody' },
  { kind: 'push', name: 'Push', group: 'Pushes and measuring', blurb: 'A steady force on a body.', place: 'onBody' },
  { kind: 'probe', name: 'Probe', group: 'Pushes and measuring', blurb: 'Reads a body’s height, speed and energy as it moves.', place: 'onBody' },
  { kind: 'gate', name: 'Photogate', group: 'Pushes and measuring', blurb: 'Times anything that passes through it.', place: 'drop' },
];

export const GROUPS: Group[] = ['Bodies', 'Surfaces', 'Connectors', 'Pushes and measuring'];
export const infoOf = (k: Kind) => KINDS.find((x) => x.kind === k)!;

/** "Ball 2", "Photogate 1": from the id's number, so names don't change when others are taken away. */
export function labelOf(el: Pick<El, 'id' | 'kind'>, _els?: El[]): string {
  const n = /(\d+)$/.exec(el.id)?.[1] ?? '';
  return `${infoOf(el.kind).name} ${n}`.trim();
}
