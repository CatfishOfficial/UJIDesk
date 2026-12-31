import { FISH_BY_ID, fishFrames } from '../../data/fish';
import { wornFish } from '../../data/fishBehavior';
import type { ReefFish } from './reef';

/** The fish that have been caught, ready for the reef to draw. */
export function reefFish(owned: readonly string[]): ReefFish[] {
  return owned.flatMap((id) => {
    const def = FISH_BY_ID[id];
    if (!def) return [];
    const fish = wornFish(def);
    const [a, b] = fishFrames(fish);
    const look = fish.behavior?.look;
    return [{ a, b, colors: fish.palette as Record<string, string>, big: fish.behavior?.big, upside: look === 'upsidedown', faint: look === 'ghost', pace: fish.behavior?.pace ? 1 / fish.behavior.pace : 1 }];
  });
}
