import { readFileSync } from 'node:fs';
import { TRADES } from '@towncoded/shared';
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

  it('keeps the names the game lights, colors and covers with snow', () => {
    const contents = (file: string) => {
      const bytes = readFileSync(new URL(`../public/assets/towncoded-3d-v1/${file}.glb`, import.meta.url));
      const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as { materials: { name: string }[]; nodes: { name?: string }[] };
      return [...json.materials, ...json.nodes].map((thing) => thing.name);
    };
    for (const trade of Object.keys(TRADES)) expect(contents(`botteghe/${trade}-v2`), trade).toEqual(expect.arrayContaining(['workshop-roof', 'from-afar']));
    expect(contents('botteghe/code-v2')).toContain('workshop-ember');
    for (const piece of ['hall', 'court']) expect(contents(`ambiente/clan_${piece}-v2`), piece).toContain('andon');
    expect(contents('ambiente/clan_pond-v2')).toContain('pond-surface');
    expect(contents('ambiente/clan_bell-v2')).toContain('clan-color');
  });
});
