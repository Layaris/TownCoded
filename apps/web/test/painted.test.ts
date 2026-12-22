import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { jointsOf, paintMaterial, painted, type Layer } from '../src/three/painted';

const box = (color: string, x: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color, ...extra }));
  mesh.position.x = x;
  return mesh;
};
const meshes = (root: THREE.Object3D) => {
  const found: THREE.Mesh[] = [];
  root.traverse((node) => { if (node instanceof THREE.Mesh) found.push(node); });
  return found;
};

describe('painted models', () => {
  it('turns many plain colors into one mesh with the shared material', () => {
    const scene = new THREE.Group();
    scene.add(box('#ff0000', 0, { roughness: .4 }), box('#00ff00', 3, { metalness: .5 }), box('#0000ff', 6, { emissive: '#ffffff', emissiveIntensity: .5 }));
    const [mesh, ...rest] = meshes(painted(scene, { key: 'a' }));
    expect(rest).toHaveLength(0);
    expect(mesh!.material).toBe(paintMaterial());
    const { paint, glow, position } = mesh!.geometry.attributes;
    expect(position!.count).toBe(72);
    expect([paint!.getX(0), paint!.getY(0), paint!.getW(0)]).toEqual([1, 0, expect.closeTo(.4, 3)]);
    expect(glow!.getW(24)).toBeCloseTo(.5, 3);
    expect(glow!.getX(48)).toBeCloseTo(.5, 3);
    expect(new THREE.Box3().setFromObject(mesh!).max.x).toBeCloseTo(6.5);
  });

  it('keeps glass and named materials on their own, and reuses the result', () => {
    const scene = new THREE.Group();
    scene.add(box('#fff', 0), box('#fff', 1), box('#fff', 2, { transparent: true, opacity: .5 }), box('#fff', 3, { name: 'flame' }), box('#fff', 4, { name: 'pane' }));
    const recipe = { key: 'b', layer: ({ name }: THREE.Material): Layer => name === 'flame' ? null : name === 'pane' ? 'window' : 'paint' };
    const model = painted(scene, recipe);
    expect(meshes(model).map((mesh) => mesh.userData.layer ?? 'own').sort()).toEqual(['own', 'own', 'paint', 'window']);
    expect(painted(scene, recipe)).toBe(model);
  });

  it('keeps mirrored pieces the right way out', () => {
    const scene = new THREE.Group();
    const mirrored = box('#fff', 0);
    mirrored.scale.x = -1;
    scene.add(mirrored);
    const { position, normal } = meshes(painted(scene, { key: 'c' }))[0]!.geometry.attributes;
    const index = meshes(painted(scene, { key: 'c' }))[0]!.geometry.index!;
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(position!, index.getX(i)));
    const face = b!.sub(a!).cross(c!.sub(a!)).normalize();
    expect(face.dot(new THREE.Vector3().fromBufferAttribute(normal!, index.getX(0)))).toBeCloseTo(1, 3);
  });

  it('merges inside the nodes an animation moves, without moving anything', () => {
    const scene = new THREE.Group();
    const body = new THREE.Group();
    body.name = 'body';
    body.position.set(0, 1, 0);
    const shell = new THREE.Group();
    shell.scale.setScalar(2);
    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(0, 1, 0);
    head.add(box('#f00', 0), box('#0f0', 1));
    shell.add(head);
    body.add(shell, box('#00f', 0));
    scene.add(body);
    const clip = new THREE.AnimationClip('Idle', 1, [new THREE.VectorKeyframeTrack('head.scale', [0, 1], [1, 1, 1, 1, 1, 1])]);
    const model = painted(scene, { key: 'd', joints: jointsOf(clip) });
    expect(meshes(model)).toHaveLength(2);
    expect(meshes(model.getObjectByName('head')!)).toHaveLength(1);
    const before = new THREE.Box3().setFromObject(scene);
    const after = new THREE.Box3().setFromObject(model);
    expect(after.min.distanceTo(before.min)).toBeCloseTo(0, 5);
    expect(after.max.distanceTo(before.max)).toBeCloseTo(0, 5);
  });

  it('carries the grain of the materials, and gives moved pictures real sizes', () => {
    const scene = new THREE.Group();
    const wood = box('#ffffff', 0), view = box('#ffffff', 0, { name: 'day' });
    for (const mesh of [wood, view]) {
      const at = mesh.geometry.attributes.position!;
      mesh.geometry.setAttribute('_grain', new THREE.BufferAttribute(new Int16Array(at.count * 4).fill(7), 4));
      // As in the compressed files: whole steps, and the size on the node.
      mesh.geometry.setAttribute('position', new THREE.BufferAttribute(Int16Array.from(at.array, (v) => v * 32767), 3, true));
      mesh.scale.setScalar(4);
    }
    scene.add(wood, view);
    const [a, b] = meshes(painted(scene, { key: 'g', layer: ({ name }) => (name === 'day' ? null : 'paint') }));
    expect(a!.material).toBe(paintMaterial(THREE.FrontSide, true));
    expect(a!.geometry.attributes.grain!.getX(5)).toBe(7);
    expect(new THREE.Box3().setFromObject(b!).max.x).toBeCloseTo(2, 2);
  });
});
