import type { ReactNode } from 'react';
import type { WindowType } from '../state/types';
import { PixelIcon } from '../components/ui/pixel-icons/PixelIcon';

export interface ArcadeGame {
  id: string;
  name: string;
  desc: string;
  art: ReactNode;
  /** Playable now, or a placeholder for later. */
  ready: boolean;
  /** The window it opens. */
  opens?: WindowType;
}

export const ARCADE: ArcadeGame[] = [
  {
    id: 'trip',
    name: 'Trip on da Ship',
    desc: 'Buy a ticket with tokens, sail into the open sea, and catch fish for your bowl. Day and night trips follow your real clock.',
    art: <PixelIcon name="boat" size={48} />,
    ready: true,
    opens: 'tripOnDaShip',
  },
  {
    id: 'casino',
    name: 'Lucky River Casino',
    desc: 'Roulette, slots and high card, low card, bet with your tokens. Pretend tokens only: no real money, no cash value, nothing for sale. There is no cashier.',
    art: <PixelIcon name="casino" size={48} />,
    ready: true,
    opens: 'casino',
  },
];
