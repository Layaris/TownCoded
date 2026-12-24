import { useImperativeHandle, useMemo, type Ref } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';
import { MountRig, stillRide } from './mountMotion';
import { ownShadow } from './shadowInk';

export interface KonHandle {
  step(dt: number, speed: number, yaw: number, y: number, eye: THREE.Vector3, calm: boolean): void;
}

/** The skeleton is the one of the giant sky fox: Kon is a little more than half as big. */
const SIZE = 0.6;
const FAR = 14;
/** Too small to be seen from far away; the lantern stays, it is what one follows. */
const SMALL = ['eye', 'lid'];
const sphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 3);
const at = new THREE.Vector3();

/** Kon the fox, sculpted in scripts/mounts/kon.py: red scarf, and a paper lantern that shines. */
export function Kon({ handle }: { handle: Ref<KonHandle | null> }) {
  const { scene, asset } = useLoader(GLTFLoader, `${graphicsAssets}/catalogo/kon_guide.glb`, enableMeshopt);
  const made = useMemo(() => {
    const model = clone(scene) as THREE.Group;
    const mesh = new Map<string, THREE.SkinnedMesh>();
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      mesh.set(m.name, m);
      m.raycast = () => {};
      m.boundingSphere = sphere;
      m.computeBoundingSphere = () => {};
      ownShadow(m);
      m.castShadow = m.name === 'body' || m.name === 'paper';
      m.visible = m.name !== 'body_far';
    });
    const paper = mesh.get('paper')?.material as THREE.MeshStandardMaterial | undefined;
    // Lit from inside: it glows with its own colours, by day too. Not a light of the scene, whose number must not change.
    paper?.emissive.set('#ff9d45');
    if (paper) paper.emissiveIntensity = 0.5;
    return { model, mesh, paper, rig: new MountRig(model, (asset.extras as { seat: [number, number, number] }).seat), ride: stillRide(), time: 0 };
  }, [scene, asset]);
  useImperativeHandle(handle, () => ({
    step(dt, speed, yaw, y, eye, calm) {
      const { ride, rig, mesh, paper } = made;
      ride.turn = dt > 0 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw - ride.yaw), Math.cos(yaw - ride.yaw)) / dt, -4, 4) : 0;
      ride.vy = dt > 0 ? (y / SIZE - ride.y) / dt : 0;
      Object.assign(ride, { speed: speed / SIZE, yaw, y: y / SIZE, calm });
      rig.step(dt, ride);
      rig.steps.length = 0;
      made.time += dt;
      if (paper && !calm) paper.emissiveIntensity = 0.5 + Math.sin(made.time * 7) * 0.05 + Math.sin(made.time * 11.3) * 0.05;
      const far = mesh.get('body_far'), away = made.model.getWorldPosition(at).distanceTo(eye) > FAR;
      if (!far || far.visible === away) return;
      far.visible = away;
      mesh.get('body')!.visible = !away;
      for (const n of SMALL) if (mesh.has(n)) mesh.get(n)!.visible = !away;
    },
  }), [made]);
  return <primitive object={made.model} scale={SIZE} dispose={null} />;
}
