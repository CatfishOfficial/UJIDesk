import type { WindowType } from '../../state/types';
import { PixelIcon, type PixelIconName } from './pixel-icons/PixelIcon';
import { KITS, type KitType } from '../../kits/meta';

const TOOL_XP: Record<WindowType, PixelIconName> = {
  standardToSlope: 'standardToSlope',
  slopeFromPoints: 'slopeFromPoints',
  calculator: 'calculator',
  graph: 'graph',
  scratchpad: 'scratchpad',
  sticky: 'sticky',
  reference: 'reference',
  timer: 'timer',
  ruler: 'ruler',
  fishbowl: 'fishbowl',
  challenge: 'challenge',
  tripOnDaShip: 'boat',
  casino: 'casino',
  clock: 'clock',
  periodicTable: 'periodic',
  nuclearDecay: 'atom',
  electronConfig: 'orbitals',
  atomModel: 'bohr',
  bonding: 'bond',
  ...(Object.fromEntries(KITS.map((k) => [k.type, k.type])) as Record<KitType, PixelIconName>),
  pointSlope: 'pointSlope',
  systems: 'systems',
  quadratic: 'quadratic',
  factoring: 'factoring',
  pythag: 'pythag',
  area: 'area',
  trig: 'trig',
  midsegment: 'midsegment',
  isosceles: 'isosceles',
  linearEq: 'balance',
  triangleAngles: 'angles',
  centroid: 'centroid',
  stats: 'stats',
  sequences: 'sums',
  formula: 'formula',
  kinematics: 'kinematics',
  forces: 'forces',
  energy: 'energy',
  momentum: 'momentum',
  circular: 'circular',
  rotation: 'rotation',
  oscillations: 'oscillations',
  fluids: 'fluids',
  simulation: 'simulation',
  terminal: 'terminal',
  customize: 'palette',
  feedback: 'feedback', // BETA ONLY
};

export const TOOL_ICONS = Object.fromEntries(
  (Object.keys(TOOL_XP) as WindowType[]).map((t) => [t, ({ size = 16 }: { size?: number }) => <PixelIcon name={TOOL_XP[t]} size={size} />]),
) as Record<WindowType, (p: { size?: number }) => JSX.Element>;

export { PixelIcon };
