import { describe, expect, it } from 'vitest';
import { awayPose, homePose, type Pose } from './pocketFx';

const near = (got: Pose, want: Pose) => (Object.keys(want) as (keyof Pose)[]).forEach((k) => expect(got[k]).toBeCloseTo(want[k]));

describe('chips in the air', () => {
  it('a bet leaves the pile whole and vanishes into the game', () => {
    near(awayPose(0, 100, -40), { x: 0, y: 0, scale: 1, opacity: 1 });
    near(awayPose(1, 100, -40), { x: 100, y: -40, scale: 0.55, opacity: 0 });
  });

  it('a win pops out of nothing, then lands on the counter', () => {
    near(homePose(0, 50, -200), { x: 0, y: 0, scale: 0, opacity: 0 });
    // The pop settles exactly where the flight begins.
    near(homePose(0.18, 50, -200), { x: 0, y: -8, scale: 1, opacity: 1 });
    near(homePose(1, 50, -200), { x: 50, y: -192, scale: 0.65, opacity: 1 });
  });

  it('waiting its turn, or past its landing, a chip holds still', () => {
    near(awayPose(-3, 100, -40), awayPose(0, 100, -40));
    near(homePose(2, 50, -200), homePose(1, 50, -200));
  });
});
