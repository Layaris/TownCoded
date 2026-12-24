import { useEffect, useLayoutEffect, useMemo, type Ref } from 'react';
import { useImperativeHandle } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MOUNT_KINDS, TACK, saddlePaints, type MountLook, type MountStage } from '@towncoded/shared';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';
import { MountRig, type Ride } from './mountMotion';
import { ownShadow } from './shadowInk';

const KINDS = new Set<string>(MOUNT_KINDS);
export interface MountWear {
  /** Six colours: cloth, trim, leather, gold, cord, lining. Null = no saddle. */
  saddle?: readonly string[] | null;
  bells?: boolean;
  banner?: { color: string; tag: string } | null;
}
export interface MountHandle {
  rig: MountRig;
  scale: number;
  /** With `pair` somebody sits behind, where the banner would be. */
  step(dt: number, ride: Ride, eye: THREE.Vector3, pair?: boolean): void;
}

/** The colours it was sculpted with: those of the first saddle. */
const PAINTS = TACK[0]!.paints!;
/** Tack that belongs to the animal, worn once it has grown up when no saddle was made for it: the black and gold armour of the snow lion. */
const OWN: Record<string, readonly string[]> = { lion_snow: ['#17171e', '#d3a445', '#6b4e2b', '#c99a40', '#9e7631', '#0b0b10'] };
const STAGES: Record<MountStage, { size: number; head: number; paw: number }> = { cub: { size: 0.68, head: 1.24, paw: 1.18 }, adult: { size: 1, head: 1, paw: 1 }, elder: { size: 1.07, head: 1, paw: 1 } };
/** Some are larger than they were sculpted: a dragon must fill the sky. */
const BUILD: Record<string, number> = { dragon_sky: 1.32 };
/** Beyond this distance the lighter skin is enough. */
const FAR = 17;
const SMALL = ['eye', 'lid', 'claw', 'fang', 'bells', 'fringe'];
/** Sculpted again after they were online: the files are cached for a year, so a new one needs a new address. */
const REVISED: Record<string, string> = { lion_snow: '?v=3' };
const url = (kind: string, file = `${kind}.glb`) => `${graphicsAssets}/cavalcature/${file}${REVISED[kind] ?? ''}`;
const sphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 5);
const at = new THREE.Vector3();

/** The colours of what a mount wears, from what the server says of it. */
export function mountWear(look: MountLook | undefined, clan: { color: string; tag: string } | null | undefined): MountWear {
  return { saddle: saddlePaints(look?.saddle), bells: !!look?.bells, banner: look?.banner && clan ? { color: clan.color, tag: clan.tag } : null };
}

export const isMount = (id: string | null | undefined): id is string => !!id && KINDS.has(id);

/** The colours of the tack, swapped for those of the saddle that is worn. */
const repainted = new Map<string, THREE.BufferGeometry>();
function dressed(geometry: THREE.BufferGeometry, paints: readonly string[]) {
  const key = geometry.uuid + paints.join();
  let g = repainted.get(key);
  if (g) return g;
  const from = PAINTS.map((c) => new THREE.Color(c)), to = paints.map((c) => new THREE.Color(c));
  const c = geometry.getAttribute('color');
  const colors = new Float32Array(c.count * 3);
  for (let i = 0; i < c.count; i++) {
    let best = 0, least = Infinity;
    for (let k = 0; k < from.length; k++) {
      const f = from[k]!;
      const d = (c.getX(i) - f.r) ** 2 + (c.getY(i) - f.g) ** 2 + (c.getZ(i) - f.b) ** 2;
      if (d < least) [least, best] = [d, k];
    }
    to[best]!.toArray(colors, i * 3);
  }
  // The rest of the shape is shared: only the colours are new.
  g = new THREE.BufferGeometry();
  g.setIndex(geometry.index);
  for (const [name, a] of Object.entries(geometry.attributes)) if (name !== 'color') g.setAttribute(name, a);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  repainted.set(key, g);
  return g;
}

function crest(color: string, tag: string) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const x = c.getContext('2d')!;
  x.fillStyle = color;
  x.fillRect(0, 0, 128, 192);
  x.fillStyle = 'rgba(255,248,230,.94)';
  x.beginPath();
  x.arc(64, 76, 44, 0, 7);
  x.fill();
  x.fillRect(0, 0, 128, 8);
  x.fillRect(0, 158, 128, 6);
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `800 ${tag.length > 3 ? 30 : 38}px system-ui, sans-serif`;
  x.fillText(tag, 64, 79, 78);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

export function Mount({ kind, stage = 'adult', wear, castShadow = true, handle }: { kind: string; stage?: MountStage; wear?: MountWear; castShadow?: boolean; handle?: Ref<MountHandle | null> }) {
  const { scene, asset } = useLoader(GLTFLoader, url(kind), enableMeshopt);
  const old = stage === 'elder';
  // The koi changes its fins too.
  const looks = useLoader(THREE.TextureLoader, old ? (kind === 'koi_sky' ? ['last', 'last-fin'] : ['last']).map((n) => url(kind, `${kind}-${n}.webp`)) : []);
  const size = STAGES[stage].size * (BUILD[kind] ?? 1);
  const made = useMemo(() => {
    const model = clone(scene) as THREE.Group;
    const mesh = new Map<string, THREE.SkinnedMesh>();
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      mesh.set(m.name, m);
      m.raycast = () => {};
      // The skin moves away from the shape it was sculpted in: one generous ball for all.
      m.boundingSphere = sphere;
      m.computeBoundingSphere = () => {};
      ownShadow(m);
    });
    const rig = new MountRig(model, (asset.extras as { seat: [number, number, number] }).seat);
    const { head, paw } = STAGES[stage];
    rig.bones.get('head')?.scale.setScalar(head);
    for (const n of ['fdL', 'fdR', 'hdL', 'hdR']) rig.bones.get(n)?.scale.setScalar(paw);
    return { model, mesh, rig };
  }, [scene, asset, stage]);

  useEffect(() => {
    const undo = looks.map((look, i) => {
      look.flipY = false;
      look.colorSpace = THREE.SRGBColorSpace;
      look.anisotropy = 4;
      look.needsUpdate = true;
      const worn = (i ? ['fin'] : ['body', 'body_far', 'fringe']).flatMap((n) => made.mesh.get(n) ?? []);
      const plain = worn[0]!.material as THREE.MeshStandardMaterial;
      const material = plain.clone();
      material.map = look;
      if (i) material.emissiveMap = look;
      else material.emissive.set('#9fd0ff');
      worn.forEach((m) => (m.material = material));
      return () => {
        worn.forEach((m) => (m.material = plain));
        material.dispose();
      };
    });
    return () => undo.forEach((f) => f());
  }, [looks, made]);

  const paints = wear?.saddle ?? (stage === 'cub' ? null : OWN[kind]) ?? null;
  const banner = wear?.banner ?? null;
  useLayoutEffect(() => {
    const on: Record<string, boolean> = { saddle: !!paints, fringe: !!paints, bells: !!wear?.bells, banner: !!banner, flag: !!banner };
    for (const [name, visible] of Object.entries(on)) {
      const m = made.mesh.get(name);
      if (!m) continue;
      m.visible = visible;
      m.userData.worn = visible;
      if (visible && name !== 'flag' && name !== 'fringe') {
        m.userData.plain ??= m.geometry;
        m.geometry = paints ? dressed(m.userData.plain, paints) : m.userData.plain;
        m.geometry.boundingSphere = sphere;
      }
    }
    const far = made.mesh.get('body_far');
    if (far) far.visible = false;
    made.mesh.get('body')!.visible = true;
    for (const [name, m] of made.mesh) m.castShadow = castShadow && ['body', 'saddle', 'flag', 'fin'].includes(name);
  }, [made, paints, wear?.bells, banner, castShadow]);

  useEffect(() => {
    const m = made.mesh.get('flag');
    if (!m || !banner) return;
    const plain = m.material as THREE.MeshStandardMaterial;
    const material = plain.clone();
    material.color.set('#ffffff');
    material.map = crest(banner.color, banner.tag);
    m.material = material;
    return () => {
      m.material = plain;
      material.map?.dispose();
      material.dispose();
    };
  }, [made, banner?.color, banner?.tag]);

  useImperativeHandle(handle, () => ({
    rig: made.rig,
    scale: size,
    step(dt, ride, eye, pair = false) {
      for (const n of ['banner', 'flag']) {
        const m = made.mesh.get(n);
        if (m) m.visible = !!m.userData.worn && !pair;
      }
      // The rig thinks in its own size: a cub makes shorter, quicker steps.
      made.rig.step(dt, { ...ride, speed: ride.speed / size, y: ride.y / size });
      const far = made.mesh.get('body_far'), near = made.mesh.get('body')!;
      if (!far) return;
      const away = made.model.getWorldPosition(at).distanceTo(eye) > FAR;
      if (far.visible === away) return;
      far.visible = away;
      near.visible = !away;
      // Eyes, claws and bells are smaller than a pixel there: each would be a draw call.
      for (const n of SMALL) {
        const small = made.mesh.get(n);
        if (small) small.visible = !away && small.userData.worn !== false;
      }
    },
  }), [made, size]);

  return <primitive object={made.model} scale={size} dispose={null} />;
}
