import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { createPortal, useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import type { AgentView, FightStyle } from '@towncoded/shared';
import { coarsen } from './FarDetail';
import { enableMeshopt } from './gltf';
import { hatModel, isleMaterial } from './isleShapes';
import { hash01 } from './layout';
import { onStage } from './onStage';
import { Charm, Shoe } from './StrollGear';
import { useReducedMotion } from './useReducedMotion';
import { Weapon } from './Weapons';
import { SpiritMind, type Soul } from './spiritMotion';
import { faceState, spiritMaterial } from './spiritPaint';
import { BONES, BONE_NAMES, PALM, spiritFiles, spiritShape, type BoneName, type SpiritShape } from './spiritParts';

type Joint = RefObject<THREE.Group | null>;
/** The size at which the spirits have always been drawn. */
const SCALE = 0.76;
/** Beyond this distance (tiles) a lighter skin, with nothing smaller than a pixel. */
const FAR = 15;

interface Shared extends SpiritShape { far: THREE.BufferGeometry | null; users: number }
/** Spirits that look the same share their shape. */
const shapes = new Map<string, Shared>();

const inverses = BONE_NAMES.map((n) => new THREE.Matrix4().makeTranslation(-BONES[n][1], -BONES[n][2], -BONES[n][3]));

function body(shape: Shared, agent: AgentView) {
  const root = new THREE.Group();
  const bones = Object.fromEntries(BONE_NAMES.map((name) => {
    const bone = new THREE.Bone();
    bone.name = name;
    return [name, bone];
  })) as Record<BoneName, THREE.Bone>;
  for (const name of BONE_NAMES) {
    const [up, x, y, z] = BONES[name];
    const from = up ? BONES[up as BoneName] : null;
    bones[name].position.set(x - (from?.[1] ?? 0), y - (from?.[2] ?? 0), z - (from?.[3] ?? 0));
    (up ? bones[up as BoneName] : root).add(bones[name]);
  }
  const face = faceState(agent.look.eyes, '#000000', agent.look.skin);
  face.brow.value.set(agent.look.hairColor).multiplyScalar(0.55).lerp(new THREE.Color('#2a1a18'), 0.25);
  face.flush.value.y = agent.look.hair === 'bald' ? 0 : 1;
  face.flush.value.z = agent.look.beard === 'none' && ['bob', 'long', 'twintails', 'bun', 'curly_long'].includes(agent.look.hair) ? 1 : 0;
  const material = spiritMaterial(face);
  const mesh = new THREE.SkinnedMesh(shape.geometry, material);
  const skeleton = new THREE.Skeleton(BONE_NAMES.map((n) => bones[n]), inverses.map((m) => m.clone()));
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.boundingSphere = shape.geometry.boundingSphere!;
  mesh.computeBoundingSphere = () => {};
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  root.add(mesh);
  const kept = shape.kept.map(({ geometry, material: own, bone }) => {
    const extra = new THREE.Mesh(geometry, own);
    extra.raycast = () => {};
    extra.receiveShadow = true;
    bones[bone].add(extra);
    return extra;
  });
  return { root, bones, face, material, mesh, kept, skeleton };
}

const spot = new THREE.Vector3();

/** The spirits sculpted again: one skin with bones, drawn in one go (scripts/spirits). */
export function SpiritRig({ expression, soul, agent, armL, armR, legL, legR, style, holdL, holdR, castShadow, preview }: {
  expression?: string | null; soul: RefObject<Soul>; agent: AgentView; armL: Joint; armR: Joint; legL: Joint; legR: Joint; style: FightStyle; holdL: Joint; holdR: Joint; castShadow: boolean; preview?: boolean;
}) {
  const files = spiritFiles(agent);
  const models = useLoader(GLTFLoader, files.map((f) => f.url), enableMeshopt);
  const key = [files.map((f) => f.url).join('|'), agent.level, agent.head, agent.outfit, agent.look.skin, agent.look.hairColor].join(';');
  const made = useMemo(() => {
    let shape = shapes.get(key);
    if (!shape) {
      const fresh = spiritShape(agent, models.map((m, i) => ({ role: files[i]!.role, scene: m.scene })));
      shapes.set(key, shape = { ...fresh, far: null, users: 0 });
      shape.far = coarsen(shape.geometry, 0.034);
      if (shape.far) shape.far.boundingSphere = shape.geometry.boundingSphere;
    }
    return { ...body(shape, agent), shape };
    // The colours of the eyes are not in the shape.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models, key, agent.look.eyes]);
  const mind = useMemo(() => new SpiritMind(made.bones, made.face, hash01(agent.handle)), [made, agent.handle]);
  const reduced = useReducedMotion();
  const holder = useRef<THREE.Group>(null);

  // The joints the rest of the game moves are these bones.
  useLayoutEffect(() => {
    const joints: [Joint, THREE.Bone][] = [[armL, made.bones.leftArm], [armR, made.bones.rightArm], [legL, made.bones.leftLeg], [legR, made.bones.rightLeg]];
    for (const [ref, bone] of joints) ref.current = bone as unknown as THREE.Group;
    return () => {
      for (const [ref, bone] of joints) if (ref.current === (bone as unknown as THREE.Group)) ref.current = null;
    };
  }, [made, armL, armR, legL, legR]);
  useLayoutEffect(() => {
    const { shape } = made;
    shape.users++;
    return () => {
      made.material.dispose();
      made.skeleton.dispose();
      shape.users--;
      queueMicrotask(() => {
        if (shape.users || shapes.get(key) !== shape) return;
        shapes.delete(key);
        shape.geometry.dispose();
        shape.far?.dispose();
        shape.kept.forEach((k) => k.geometry.dispose());
      });
    };
  }, [made, key]);
  useEffect(() => {
    made.mesh.castShadow = castShadow;
    made.kept.forEach((m) => void (m.castShadow = castShadow));
  }, [made, castShadow]);

  useFrame((frame, delta) => {
    const g = holder.current;
    if (!g || !onStage(frame, g, 2)) return;
    const far = spot.setFromMatrixPosition(g.matrixWorld).distanceTo(frame.camera.position);
    const { shape, mesh } = made;
    const near = preview || !shape.far || far < (mesh.geometry === shape.far ? FAR - 1 : FAR + 1);
    const wanted = near ? shape.geometry : shape.far!;
    if (mesh.geometry !== wanted) mesh.geometry = wanted;
    const o = soul.current;
    o.still = reduced;
    mind.step(g, o, expression ?? null, Math.min(delta, 0.1), far < 14 ? frame.camera.position : null);
  });

  const hat = hatModel(agent.head);
  const inHead: [number, number, number] = [-BONES.head[1], -BONES.head[2], -BONES.head[3]];
  const hand = (s: 1 | -1): [number, number, number] => [s * (PALM.x - BONES.foreR[1]), PALM.y - BONES.foreR[2], PALM.z - BONES.foreR[3]];
  return (
    <group ref={holder} name={'ofuda:' + agent.handle} scale={SCALE}>
      <primitive object={made.root} dispose={null} />
      {hat && createPortal(<mesh position={inHead} geometry={hat} material={isleMaterial()} castShadow={castShadow} dispose={null} raycast={() => null} />, made.bones.head)}
      {createPortal(<Charm id={agent.charm} position={[-0.1, 0.02, -0.27]} />, made.bones.chest)}
      {([[made.bones.shinL, -1, 'shinL'], [made.bones.shinR, 1, 'shinR']] as const).map(([bone, s, name]) => (
        <Fragment key={name}>{createPortal(<Shoe id={agent.shoes} ground={-BONES[name][2]} side={s} />, bone)}</Fragment>
      ))}
      {style !== 'fists' && ([[made.bones.foreL, -1], [made.bones.foreR, 1]] as const).map(([bone, s]) => (
        <Fragment key={s}>{createPortal(<group position={hand(s)}><Weapon style={style} left={s < 0} hold={s > 0 ? holdR : holdL} size={1 / SCALE} /></group>, bone)}</Fragment>
      ))}
    </group>
  );
}
