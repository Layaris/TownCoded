import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RULES, type WorldSnapshot } from '@towncoded/shared';
import { paint, square, thinRing, useOwn } from './fightShapes';
import { anchorsOf, grapple, pickAnchor, type Anchor, type Rope } from './grapple';
import { clawModel, isleMaterial } from './isleShapes';
import { glowTexture } from './voxel';
import { solidsOf } from './walkGround';
import { walkers } from './walkers';

const none = () => null;
const MOST = 6;
/** Pieces of each rope: it hangs in a curve while the claw flies, then it is taut. */
const LINKS = 9;
const link = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
const hand = new THREE.Vector3(), end = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const pose = new THREE.Object3D();
/** The key is written on the hold until it has been used a few times. */
const LESSONS = 3;

/** The hold in sight, and the ropes of whoever is flying. */
export function GrappleFx({ world }: { world: WorldSnapshot }) {
  const all = useMemo(() => anchorsOf(world, solidsOf(world)), [world]);
  const mark = useRef<THREE.Group>(null);
  const ropes = useRef<THREE.InstancedMesh>(null);
  const claws = useRef<THREE.InstancedMesh>(null);
  /** Holds of the others, guessed once from where they look: the page of who flies says only that it flies. */
  const guessed = useRef(new Map<string, { to: Anchor; t: number }>());
  const [lesson, setLesson] = useState(false);
  const m = useOwn(() => ({ rope: new THREE.MeshStandardMaterial({ color: '#d9b477', roughness: 0.9, emissive: '#5a4320', emissiveIntensity: 0.5 }), ring: paint('#ffe7a0', 0.95), core: paint('#ffd15c', 0.75, glowTexture()) }));
  useFrame(({ camera }, dt) => {
    const now = performance.now();
    const t = grapple.target;
    const g = mark.current;
    if (g) {
      g.visible = !!t;
      if (t) {
        g.position.set(t.x, t.y + 0.35, t.z);
        g.quaternion.copy(camera.quaternion);
        // The same size on the screen, near or far.
        g.scale.setScalar(Math.max(0.25, camera.position.distanceTo(g.position) * 0.026) * (1 + Math.sin(now / 170) * 0.07));
      }
    }
    if (lesson !== (!!t && grapple.used < LESSONS)) setLesson(!lesson);
    let n = 0;
    for (const [handle, w] of walkers) {
      if (!w.hook) {
        guessed.current.delete(handle);
        continue;
      }
      if (n >= MOST) break;
      let rope = w.local ? (w.hook as Rope) : guessed.current.get(handle);
      if (!rope) {
        const hold = pickAnchor(all, w, w.yaw + Math.PI);
        if (!hold) continue;
        guessed.current.set(handle, (rope = { to: hold, t: 0 }));
      }
      if (!w.local) rope.t += dt;
      const out = Math.min(1, rope.t / RULES.hook.claw);
      hand.set(w.x + Math.sin(w.yaw) * 0.25, w.y + 1.55, w.z + Math.cos(w.yaw) * 0.25);
      end.set(rope.to.x, rope.to.y + 0.1, rope.to.z).sub(hand).multiplyScalar(out).add(hand);
      const slack = (1 - out) * 0.9;
      for (let i = 0; i < LINKS; i++) {
        const at = (v: THREE.Vector3, k: number) => {
          v.lerpVectors(hand, end, k);
          v.y -= Math.sin(k * Math.PI) * slack;
        };
        at(from, i / LINKS);
        at(to, (i + 1) / LINKS);
        pose.position.lerpVectors(from, to, 0.5);
        const long = from.distanceTo(to);
        pose.quaternion.setFromUnitVectors(up, to.sub(from).normalize());
        pose.scale.set(1, Math.max(0.001, long), 1);
        pose.updateMatrix();
        ropes.current?.setMatrixAt(n * LINKS + i, pose.matrix);
      }
      pose.position.copy(end);
      pose.quaternion.setFromUnitVectors(up, from.subVectors(end, hand).normalize());
      pose.scale.setScalar(1.15);
      pose.updateMatrix();
      claws.current?.setMatrixAt(n, pose.matrix);
      n++;
    }
    for (const [mesh, count] of [[ropes.current, n * LINKS], [claws.current, n]] as const) {
      if (!mesh) continue;
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group name="Grappling hook">
      <group ref={mark} visible={false}>
        <mesh geometry={thinRing} material={m.ring} renderOrder={13} raycast={none} />
        <mesh geometry={square} material={m.core} scale={1.1} renderOrder={12} raycast={none} />
        {lesson && <Html center position={[0, 1.7, 0]} style={{ pointerEvents: 'none' }} zIndexRange={[30, 20]}><kbd className="hook-key">X</kbd></Html>}
      </group>
      <instancedMesh ref={ropes} args={[link, m.rope, MOST * LINKS]} frustumCulled={false} visible={false} raycast={none} />
      <instancedMesh ref={claws} args={[clawModel(), isleMaterial(), MOST]} frustumCulled={false} visible={false} raycast={none} dispose={null} />
    </group>
  );
}
