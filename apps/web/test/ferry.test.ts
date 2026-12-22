import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ferryAt } from '../src/three/SpecialNights';

describe('sky ferry', () => {
  it('goes around the island and never over it, and rests at the pier', () => {
    for (const reach of [17.5, 31, 44]) {
      const dock = new Vector3(-(reach + 5) * .96, -.83, -(reach + 5) * .28), at = new Vector3();
      for (let phase = 0; phase < 100; phase += .5) {
        ferryAt(dock, phase, at);
        expect(Math.hypot(at.x, at.z), `${reach} at ${phase}`).toBeGreaterThan(reach + 4.9);
      }
      expect(ferryAt(dock, 50, at).distanceTo(dock)).toBeLessThan(1e-6);
    }
  });
});
