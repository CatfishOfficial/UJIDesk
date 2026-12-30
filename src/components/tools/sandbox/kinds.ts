/** What each kind of sandbox element is called, where it sits in the backpack, and how it goes on the stage; and the tools. */
import type { El, Kind } from '../../../physics/sandbox/model';
import type { PixelIconName } from '../../ui/pixel-icons/PixelIcon';

export type Group = 'Things' | 'Machines' | 'Join and measure';

export interface KindInfo {
  kind: Kind;
  name: string;
  group: Group;
  blurb: string;
  /**
   * How it goes on the stage: dropped at a point, dragged from one end to the
   * other, dragged from body to body, or put on a body.
   */
  place: 'drop' | 'join' | 'onBody' | 'pulley';
}

export const KINDS: KindInfo[] = [
  { kind: 'ball', name: 'Ball', group: 'Things', blurb: 'Rolls and bounces.', place: 'drop' },
  { kind: 'block', name: 'Block', group: 'Things', blurb: 'Slides, with friction.', place: 'drop' },
  { kind: 'cart', name: 'Cart', group: 'Things', blurb: 'Rolls on wheels: friction never slows it.', place: 'drop' },
  { kind: 'balloon', name: 'Balloon', group: 'Things', blurb: 'Floats up. Tie it to something with a rope.', place: 'drop' },
  { kind: 'ramp', name: 'Ramp', group: 'Things', blurb: 'A slope. Drag its top to change the angle.', place: 'drop' },
  { kind: 'platform', name: 'Platform', group: 'Things', blurb: 'A shelf or a floor. Turn it upright for a wall.', place: 'drop' },
  { kind: 'conveyor', name: 'Conveyor', group: 'Things', blurb: 'A platform with a moving belt. Carts just roll on it.', place: 'drop' },
  { kind: 'thruster', name: 'Thruster', group: 'Machines', blurb: 'Sticks to a body and pushes, turning with it. Put it off-center to make things spin.', place: 'onBody' },
  { kind: 'motor', name: 'Motor', group: 'Machines', blurb: 'Pins a body and turns it.', place: 'onBody' },
  { kind: 'fan', name: 'Fan', group: 'Machines', blurb: 'Blows on whatever is in front of it.', place: 'drop' },
  { kind: 'magnet', name: 'Magnet', group: 'Machines', blurb: 'Pulls or pushes steel things and other magnets, with strength/d².', place: 'drop' },
  { kind: 'spring', name: 'Spring', group: 'Join and measure', blurb: 'Pulls back with F = k × stretch. Drag from one thing to another.', place: 'join' },
  { kind: 'rope', name: 'Rope', group: 'Join and measure', blurb: 'Pulls, never pushes, and can go slack. Drag from one thing to another.', place: 'join' },
  { kind: 'rod', name: 'Rod', group: 'Join and measure', blurb: 'A light stick that keeps two ends the same distance apart. Drag from one thing to another.', place: 'join' },
  { kind: 'pulley', name: 'Pulley', group: 'Join and measure', blurb: 'A rope over a wheel. Drag from one body to another.', place: 'pulley' },
  { kind: 'pin', name: 'Pin', group: 'Join and measure', blurb: 'Pins a body where it is: it can only turn around the pin.', place: 'onBody' },
  { kind: 'push', name: 'Push', group: 'Join and measure', blurb: 'A steady force. Drag out from a body to aim it.', place: 'onBody' },
  { kind: 'probe', name: 'Probe', group: 'Join and measure', blurb: 'Shows a body’s speed, height and energy as it moves.', place: 'onBody' },
  { kind: 'gate', name: 'Photogate', group: 'Join and measure', blurb: 'Times anything that passes through it.', place: 'drop' },
];

export const infoOf = (k: Kind) => KINDS.find((x) => x.kind === k)!;

/** "Ball 2", "Photogate 1": from the id's number, so names don't change when others are taken away. */
export function labelOf(el: Pick<El, 'id' | 'kind'>): string {
  const n = /(\d+)$/.exec(el.id)?.[1] ?? '';
  return `${infoOf(el.kind).name} ${n}`.trim();
}

export type JoinKind = 'spring' | 'rope' | 'rod';
/** What goes on a body. */
export type OnBodyKind = 'pin' | 'push' | 'probe' | 'thruster' | 'motor';
export type ToolId = 'hand' | JoinKind | 'pulley' | 'pin' | 'push' | 'probe' | 'measure';

export interface ToolInfo {
  id: ToolId;
  name: string;
  icon: PixelIconName;
  /** Shown over the stage while it's picked. */
  hint?: string;
}

/** The strip on the right, in order: keys 1 to 9. */
export const TOOLS: ToolInfo[] = [
  { id: 'hand', name: 'Hand', icon: 'sbxHand' },
  { id: 'spring', name: 'Spring', icon: 'sbxSpring', hint: 'Drag from one thing to another, or to empty space to fix that end.' },
  { id: 'rope', name: 'Rope', icon: 'sbxRope', hint: 'Drag from one thing to another, or to empty space to fix that end.' },
  { id: 'rod', name: 'Rod', icon: 'sbxRod', hint: 'Drag from one thing to another, or to empty space to fix that end.' },
  { id: 'pulley', name: 'Pulley', icon: 'sbxPulley', hint: 'Drag from one body to another. The wheel goes above them.' },
  { id: 'pin', name: 'Pin', icon: 'sbxPin', hint: 'Click a body to pin it there.' },
  { id: 'push', name: 'Push', icon: 'sbxPush', hint: 'Drag out from a body: further is harder.' },
  { id: 'probe', name: 'Probe', icon: 'sbxProbe', hint: 'Click a body to read its numbers.' },
  { id: 'measure', name: 'Measure', icon: 'sbxMeasure', hint: 'Drag to measure a distance and an angle.' },
];
