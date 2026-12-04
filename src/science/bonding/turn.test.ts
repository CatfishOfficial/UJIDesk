import { describe, expect, it } from 'vitest';
import type { Vec } from '../chem/vsepr';
import { applyMat, dragTurn, fromYawPitch, orthonormalize, sideOf, turnBy, turnMat, type Mat3 } from './turn';

const close = (a: Vec, b: Vec) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
const I: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

describe('turning the 3D molecule', () => {
  it('starts from the same view as the old yaw and pitch', () => {
    const yaw = 0.6;
    const pitch = -0.35;
    const p: Vec = [0.3, -1.2, 0.8];
    // The old view: turn about y by yaw, then about x by pitch.
    const x = p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw);
    const z0 = -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw);
    const y = p[1] * Math.cos(pitch) - z0 * Math.sin(pitch);
    const z = p[1] * Math.sin(pitch) + z0 * Math.cos(pitch);
    close(applyMat(fromYawPitch(yaw, pitch), p), [x, y, z]);
  });

  it('moves the near side the way the pointer drags', () => {
    const near: Vec = [0, 0, 1];
    // Drag right: the near point moves right (+x).
    expect(applyMat(turnBy(I, dragTurn(20, 0)), near)[0]).toBeGreaterThan(0);
    // Drag down (screen y grows): the near point moves down (−y, since view y is up).
    expect(applyMat(turnBy(I, dragTurn(0, 20)), near)[1]).toBeLessThan(0);
    // No drag, no turn.
    expect(turnMat([0, 0, 0])).toEqual(I);
  });

  it('can turn past straight up, with no wall', () => {
    let m = I;
    for (let i = 0; i < 400; i++) m = turnBy(m, dragTurn(0, 3));
    // 400 × 3 px × 0.01 = 12 radians: nearly two full tumbles.
    close(applyMat(m, [0, 1, 0]), [0, Math.cos(12), Math.sin(12)]);
  });

  it('cleans up rounding drift back into a true rotation', () => {
    const m = orthonormalize([1.01, 0.02, 0, -0.01, 0.99, 0.03, 0, 0, 1.2]);
    const rows: Vec[] = [m.slice(0, 3) as Vec, m.slice(3, 6) as Vec, m.slice(6) as Vec];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const d = rows[i][0] * rows[j][0] + rows[i][1] * rows[j][1] + rows[i][2] * rows[j][2];
        expect(d).toBeCloseTo(i === j ? 1 : 0, 9);
      }
  });

  it('sets a double bond’s tubes side by side in the plane of a neighbour', () => {
    // Formaldehyde-ish: C at the origin, O along +x, H up and to the left in the xy plane.
    const pos: Vec[] = [
      [0, 0, 0],
      [1.2, 0, 0],
      [-0.5, 0.9, 0],
    ];
    const bonds = [
      { a: 0, b: 1 },
      { a: 0, b: 2 },
    ];
    close(sideOf(pos, bonds, 0, 1), [0, 1, 0]);
    // CO₂ in a line: no neighbour off the line, so any side at right angles.
    const line: Vec[] = [
      [-1.2, 0, 0],
      [0, 0, 0],
      [1.2, 0, 0],
    ];
    const s = sideOf(line, [{ a: 0, b: 1 }, { a: 1, b: 2 }], 0, 1);
    expect(s[0]).toBeCloseTo(0, 9);
    expect(Math.hypot(...s)).toBeCloseTo(1, 9);
  });
});
