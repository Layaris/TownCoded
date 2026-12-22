import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { dojoModel, tenguModel } from '../src/three/masterShapes';
import { weaponModel } from '../src/three/Weapons';

const box = (g: THREE.BufferGeometry) => (g.computeBoundingBox(), g.boundingBox!);
const sound = (g: THREE.BufferGeometry) => {
  for (const name of ['position', 'normal', 'paint']) {
    const a = g.attributes[name]!.array;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i]!)) return false;
  }
  return true;
};

describe('weapons of the duels', () => {
  it('are held at the origin, point ahead and keep their length, that poses and trails count on', () => {
    for (const [style, back, tip] of [['bokken', -0.3, 1.27], ['spear', -0.95, 1.46], ['fan', -0.4, 0.62], ['beads', -0.1, 1.3]] as const) {
      const g = weaponModel(style)!, b = box(g);
      expect(sound(g), style).toBe(true);
      expect(b.min.z, style).toBeGreaterThan(back - 0.05);
      expect(Math.abs(b.max.z - tip), style).toBeLessThan(0.06);
      expect(g.attributes.position!.count, style).toBeLessThan(16_000);
    }
    expect(weaponModel('fists')).toBeNull();
    expect(weaponModel('beads', true)).not.toBeNull();
  });
});

describe('the tengu master', () => {
  it('has a face on the head of a spirit and a mat as large as before', () => {
    const face = tenguModel(), mat = dojoModel(), b = box(mat);
    expect(sound(face) && sound(mat)).toBe(true);
    expect(box(face).max.y).toBeLessThan(2.7);
    expect(b.max.x).toBeLessThan(1.35);
    expect(b.max.z).toBeLessThan(1.35);
    expect(face.attributes.position!.count).toBeLessThan(40_000);
    // Always on the island: less than one spirit.
    expect(mat.index!.count / 3).toBeLessThan(42_000);
  });
});
