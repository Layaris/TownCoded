import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { coarsen } from '../src/three/FarDetail';

const ball = () => {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const n = g.attributes.position!.count;
  const paint = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) paint.set(g.attributes.position!.getY(i) > 0 ? [65535, 0, 0, 40000] : [0, 0, 65535, 20000], i * 4);
  g.setAttribute('paint', new THREE.BufferAttribute(paint, 4, true));
  return g;
};

describe('coarser copy of a far model', () => {
  it('keeps shape and colors with far fewer triangles', () => {
    const full = ball();
    const far = coarsen(full, .15)!;
    expect(far.index!.count).toBeLessThan(full.index!.count * .4);
    far.computeBoundingBox();
    expect(far.boundingBox!.max.x).toBeGreaterThan(.9);
    expect(far.boundingBox!.max.x).toBeLessThanOrEqual(1.0001);
    const { position, paint, normal } = far.attributes;
    for (let i = 0; i < position!.count; i++) {
      // No vertex mixes the two halves, and every normal still points outwards.
      if (Math.abs(position!.getY(i)) > .05) expect(paint!.getX(i)).toBe(position!.getY(i) > 0 ? 1 : 0);
      expect(position!.getX(i) * normal!.getX(i) + position!.getY(i) * normal!.getY(i) + position!.getZ(i) * normal!.getZ(i)).toBeGreaterThan(0);
    }
  });
  it('gives up when it would not help', () => {
    expect(coarsen(ball(), .0001)).toBeNull();
    expect(coarsen(new THREE.BoxGeometry(4, 4, 4), .1)).toBeNull();
  });
});
