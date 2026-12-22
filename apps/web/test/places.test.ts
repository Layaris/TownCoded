import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { painted, takeAfar } from '../src/three/painted';

const block = (size: number, name = '') => new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial({ name }));

describe('models sculpted by scripts/places', () => {
  it('takes the coarse copy off the scene and never draws the two together', () => {
    const scene = new THREE.Group();
    const far = new THREE.Group();
    far.name = 'from-afar';
    far.add(block(1));
    scene.add(block(1), far);
    const model = painted(scene, { key: 'a' });
    expect(model.children).toHaveLength(1);
    expect((model.children[0] as THREE.Mesh).geometry.attributes.position!.count).toBe(24);
    expect(takeAfar(scene)).toBe(far);
    expect(scene.children).not.toContain(far);
    // Painted again with another recipe, the copy is still known.
    expect(painted(scene, { key: 'b' }).children).toHaveLength(1);
  });

  it('keeps the size of lamps whose places are packed in small numbers', () => {
    const lamp = block(1, 'lamp');
    const loose = lamp.geometry.attributes.position!;
    lamp.geometry.setAttribute('position', new THREE.BufferAttribute(Int16Array.from(loose.array, (v) => Math.round(v * 32767)), 3, true));
    lamp.scale.setScalar(6);
    const scene = new THREE.Group();
    scene.add(lamp);
    const size = new THREE.Box3().setFromObject(painted(scene, { key: 'a', layer: () => null })).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(6, 2);
  });
});
