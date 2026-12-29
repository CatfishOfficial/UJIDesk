import { describe, expect, it } from 'vitest';
import { solve } from './KinematicsTool';
import { KIN_EMPTY } from '../../physics/kinematics';

const parts = (inputs: Record<string, string>) => {
  const v = solve({ ...KIN_EMPTY, mode: 'projectile', ...inputs });
  if (!v.ok) throw new Error(v.error);
  return v.details?.find((d) => d.label === 'Velocity parts')?.value;
};

describe('Kinematics velocity parts', () => {
  it('rounds to 3 significant figures, like the answers', () => {
    // 20 cos 30° = 17.32…, 20 sin 30° = 10.
    expect(parts({ v0: '20', angle: '30' })).toBe('v_x = 17.3 "m/s",  v_y = 10 "m/s"');
  });
  it('uses the unit of the launch speed box', () => {
    // 72 km/h at 30°: 72 cos 30° = 62.35…, 72 sin 30° = 36.
    expect(parts({ v0: '72', v0U: 'km/h', angle: '30' })).toBe('v_x = 62.4 "km/h",  v_y = 36 "km/h"');
  });
  it('shows a straight-up launch as 0 across, not 6e-17', () => {
    expect(parts({ v0: '10', angle: '90' })).toBe('v_x = 0 "m/s",  v_y = 10 "m/s"');
  });
});
