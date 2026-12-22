import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { EggLook, MountKind, MountLook } from '@towncoded/shared';
import { SoftGraphic } from './GraphicAppear';
import { ContactShadow } from './ContactShadow';
import { Mount, mountWear, type MountHandle } from './Mount';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';
import { stillRide } from './mountMotion';
import { onStage } from './onStage';
import { flakes } from './Prints';
import { useReducedMotion } from './useReducedMotion';
import { walkers } from './walkers';

const model = (name: string) => `${graphicsAssets}/cavalcature/${name}.glb`;

export interface StableGuest {
  handle: string;
  steed?: MountLook;
  egg?: EggLook;
  clan?: { tag: string; color: string } | null;
}
export const hasStable = (g: StableGuest | undefined): g is StableGuest => !!(g?.steed || g?.egg);

/** The stable behind a home: the mount in use rests here while its spirit is not riding it, next to the egg that hatches next. */
export function Stable({ at, ry, guest, night = 0, light = false, onOpen }: { at: THREE.Vector3; ry: number; guest: StableGuest; night?: number; light?: boolean; onOpen?: () => void }) {
  const root = useRef<THREE.Group>(null);
  const nest = useRef(guest.egg?.kind);
  useEffect(() => {
    // The egg is gone: whoever was inside is out, in a shower of petals.
    if (nest.current && nest.current !== guest.egg?.kind && root.current) {
      const { x, y, z } = root.current.getWorldPosition(place);
      flakes('puff', 10, x, y + 0.6, z, 0.8, 1.2);
      flakes('twinkle', 26, x, y + 1.1, z, 1.2, 1.8);
      flakes('petal', 24, x, y + 1.6, z, 1.5, 1.6);
    }
    nest.current = guest.egg?.kind;
  }, [guest.egg?.kind]);
  return (
    <group ref={root} position={at} rotation={[0, ry, 0]} onClick={onOpen && ((e) => {
      e.stopPropagation();
      onOpen();
    })}>
      <SoftGraphic fallback={null}>
        <Shed night={night} light={light} />
        {guest.steed && <Resting handle={guest.handle} look={guest.steed} clan={guest.clan} light={light} />}
        {guest.egg && <group position={guest.steed ? [1.35, 0, 1.5] : [0, 0.1, 0.1]} scale={guest.steed ? 0.8 : 1.15}><Egg kind={guest.egg.kind} warm={guest.egg.done / guest.egg.need} /></group>}
      </SoftGraphic>
    </group>
  );
}

function Shed({ night, light }: { night: number; light: boolean }) {
  const { scene } = useLoader(GLTFLoader, model('stable'), enableMeshopt);
  const lamp = useRef<THREE.MeshStandardMaterial | null>(null);
  const shed = useMemo(() => {
    const own = scene.clone(true);
    own.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.receiveShadow = true;
      if (m.name !== 'lantern') return;
      // Its own light: it follows the hour, not the lantern of the neighbours.
      m.material = lamp.current = (m.material as THREE.MeshStandardMaterial).clone();
    });
    return own;
  }, [scene]);
  useLayoutEffect(() => {
    shed.traverse((o) => void (o.castShadow = !light && o.name !== 'lantern'));
    if (lamp.current) lamp.current.emissiveIntensity = 0.25 + night * 1.6;
  }, [shed, night, light]);
  return <primitive object={shed} dispose={null} />;
}

function Resting({ handle, look, clan, light }: { handle: string; look: MountLook; clan?: { tag: string; color: string } | null; light: boolean }) {
  const group = useRef<THREE.Group>(null);
  const mount = useRef<MountHandle>(null);
  const calm = useReducedMotion();
  const { saddle, bells, banner } = look;
  const wear = useMemo(() => mountWear(look, clan), [saddle, bells, banner, clan?.tag, clan?.color]);
  const ride = useMemo(() => ({ ...stillRide(), rest: 1, calm }), [calm]);
  const late = useRef(1);
  useFrame((state, dt) => {
    const g = group.current;
    if (!g || !mount.current) return;
    // Out with its spirit.
    g.visible = !walkers.get(handle)?.cloud;
    late.current += dt;
    // It only breathes: far away a few times a second are enough.
    const far = g.parent!.getWorldPosition(place).distanceTo(state.camera.position) > 17;
    if (!g.visible || late.current < (far ? 0.12 : 0) || (late.current < 1 && !onStage(state, g, 3))) return;
    mount.current.step(late.current, ride, state.camera.position);
    late.current = 0;
  });
  return (
    <group ref={group} position={[-0.1, 0.12, 0.1]} scale={0.8}>
      {light && <ContactShadow width={1.8} depth={3.2} />}
      <Mount kind={look.kind} stage={look.stage} wear={wear} castShadow={!light} handle={mount} />
    </group>
  );
}
const place = new THREE.Vector3();

/** An egg in its nest: the closer to hatching, the more it glows and rocks. */
export function Egg({ kind, warm }: { kind: MountKind; warm: number }) {
  const { scene } = useLoader(GLTFLoader, model(`egg_${kind}`), enableMeshopt);
  const calm = useReducedMotion();
  const made = useMemo(() => {
    const own = clone(scene) as THREE.Group;
    let shell: THREE.MeshStandardMaterial | null = null;
    let bone: THREE.Object3D | null = null;
    own.traverse((o) => {
      if ((o as THREE.Bone).isBone && o.name === 'egg') bone = o;
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.raycast = () => {};
      if ((m.material as THREE.Material).name === 'egg') m.material = shell = (m.material as THREE.MeshStandardMaterial).clone();
    });
    return { own, shell: shell as THREE.MeshStandardMaterial | null, bone: bone as THREE.Object3D | null };
  }, [scene]);
  const since = useRef(Math.random() * 9);
  useFrame((state, dt) => {
    if (!onStage(state, made.own, 1.5)) return;
    const t = (since.current += dt);
    if (made.shell) made.shell.emissiveIntensity = 0.7 + warm * 1.2 + Math.sin(t * (1.4 + warm * 2)) * (0.25 + warm * 0.7);
    if (!made.bone || calm) return;
    // Now and then it moves: someone inside.
    const every = 7 - warm * 4.5, k = (t % every) / 1.1;
    const shake = k < 1 ? Math.sin(k * Math.PI) * (0.05 + warm * 0.13) : 0;
    made.bone.rotation.z = Math.sin(t * 17) * shake;
    made.bone.rotation.x = Math.sin(t * 13 + 1) * shake * 0.5;
  });
  return <primitive object={made.own} dispose={null} />;
}
