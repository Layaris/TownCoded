import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ITEMS } from '@towncoded/shared';
import { dojoModel, tenguModel } from '../src/three/masterShapes';
import { heldParts } from '../src/three/heldShapes';
import { paintParts } from '../src/three/painted';
import { hatParts } from '../src/three/wornShapes';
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

describe('hats and things in the hand', () => {
  const all = (slot: string) => ITEMS.filter((i) => i.slot === slot).map((i) => i.id);
  it('has a shape for every hat, that leaves the eyes free', () => {
    const hats = all('head');
    expect(hats.length).toBeGreaterThanOrEqual(15);
    for (const id of hats) {
      const parts = hatParts(id);
      expect(parts, id).not.toBeNull();
      const g = paintParts(parts!), b = box(g), at = g.attributes.position!;
      expect(sound(g), id).toBe(true);
      expect(at.count, id).toBeLessThan(26_000);
      expect(b.max.y, id).toBeLessThan(3.1);
      // Nothing in front of the eyes: laces and ribbons stay on the cheeks or behind.
      let over = 0;
      for (let i = 0; i < at.count; i++) if (at.getZ(i) > 0.45 && Math.abs(at.getX(i)) < 0.32 && at.getY(i) < 1.78 && at.getY(i) > 1.5) over++;
      expect(over, id).toBe(0);
    }
  });
  it('has a shape for everything held', () => {
    for (const id of all('accessory')) {
      const parts = heldParts(id);
      expect(parts, id).not.toBeNull();
      expect(parts!.every((p) => p.bone === 'foreR'), id).toBe(true);
      const g = paintParts(parts!);
      expect(sound(g), id).toBe(true);
      expect(g.attributes.position!.count, id).toBeLessThan(18_000);
    }
  });
});
