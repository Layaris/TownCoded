import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GRIP, HAND_BONES, PALM, close, jointed } from '../src/three/handShapes';

const NAMES = Object.keys(HAND_BONES) as (keyof typeof HAND_BONES)[];
const parentOf = (n: keyof typeof HAND_BONES) => HAND_BONES[n][0] as string;
/** The hands of a spirit whose forearms stay where they were sculpted. */
function hands() {
  const root = new THREE.Group();
  const bones = Object.fromEntries(NAMES.map((n) => [n, new THREE.Object3D()])) as Record<keyof typeof HAND_BONES, THREE.Object3D>;
  for (const n of NAMES) {
    const [, x, y, z] = HAND_BONES[n], up = HAND_BONES[parentOf(n) as keyof typeof HAND_BONES];
    bones[n].position.set(x - (up?.[1] ?? 0), y - (up?.[2] ?? 0), z - (up?.[3] ?? 0));
    (up ? bones[parentOf(n) as keyof typeof HAND_BONES] : root).add(bones[n]);
  }
  const at = (point: [number, number, number], side: 'L' | 'R') => {
    root.updateMatrixWorld(true);
    const sum = new THREE.Vector3();
    for (const [bone, weight] of jointed(point, side)) {
      const v = new THREE.Vector3(...point);
      if (bone in bones) {
        const [, x, y, z] = HAND_BONES[bone as keyof typeof HAND_BONES];
        v.sub(new THREE.Vector3(x, y, z)).applyMatrix4(bones[bone as keyof typeof HAND_BONES].matrixWorld);
      }
      sum.addScaledVector(v, weight);
    }
    return sum;
  };
  return { bones, at };
}
const fingertip = (s: 1 | -1): [number, number, number] => [s * 0.61, 0.43, 0.055];

describe('the hands', () => {
  it('share every point among bones that sum to one', () => {
    for (let x = 0.5; x < 0.72; x += 0.02) for (let y = 0.40; y < 0.75; y += 0.02) for (let z = -0.08; z < 0.16; z += 0.03) for (const side of ['L', 'R'] as const) {
      const list = jointed([side === 'R' ? x : -x, y, z], side);
      expect(list.length).toBeLessThanOrEqual(4);
      expect(list.reduce((t, [, w]) => t + w, 0)).toBeCloseTo(1, 6);
      expect(list.every(([, w]) => w >= 0)).toBe(true);
    }
  });
  it('stay as sculpted when open, and close the fingers around the handle', () => {
    for (const [side, s] of [['L', -1], ['R', 1]] as const) {
      const { bones, at } = hands(), grip = new THREE.Vector3(s * GRIP[0], GRIP[1], GRIP[2]);
      close(bones, side, 0, null);
      const open = at(fingertip(s), side);
      expect(open.distanceTo(new THREE.Vector3(...fingertip(s)))).toBeLessThan(1e-6);
      close(bones, side, 1, new THREE.Quaternion());
      const shut = at(fingertip(s), side);
      expect(shut.distanceTo(grip)).toBeLessThan(open.distanceTo(grip) * 0.7);
      // On the side of the body, past the handle.
      expect(s * shut.x).toBeLessThan(PALM.x - 0.035);
    }
  });
});
