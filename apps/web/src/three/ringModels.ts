import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import type { RingPiece, RingTheme } from '@towncoded/shared';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';

/**
 * The big pieces of the themed rings, sculpted by scripts/places/rings.mjs. A whole ring is poured into a few meshes
 * (RingThemes.tsx), so a model is only read here as lists of numbers: the alpha of its colours is the glow (0 to 2),
 * the name of its material says how much the wind moves it.
 */
export interface Poured {
  at: ArrayLike<number>;
  normal: ArrayLike<number>;
  color: ArrayLike<number>;
  /** Glow and sway. */
  fx: ArrayLike<number>;
  index: ArrayLike<number>;
}
export interface PieceModel {
  near: Poured;
  far: Poured;
}

export type ModelPiece = Exclude<RingPiece, 'icePond'>;
const PIECES: Record<RingTheme, ModelPiece[]> = {
  bamboo: ['grove', 'basin', 'stoneLamp'],
  snow: ['firs', 'crystals', 'igloo', 'snowman', 'snowLamp'],
  volcano: ['cone', 'columns', 'maple', 'hotSpring', 'brazier'],
  sea: ['palms', 'lagoon', 'boat', 'tidePool', 'seaPine', 'seaRocks', 'floatLamp'],
};
/** Those that stand many times on a ring have a second model. */
const TWINS = new Set<RingPiece>(['grove', 'firs', 'palms']);
const filesOf = (theme: RingTheme) => PIECES[theme].flatMap((kind) => (TWINS.has(kind) ? [kind, `${kind}-b`] : [kind]));
/** Sculpted a second time: a new name, because browsers keep a file for a year. */
const AGAIN = new Set(['stoneLamp', 'seaPine', 'snowLamp']);
const urlOf = (file: string) => `${graphicsAssets}/anelli/${file}${AGAIN.has(file) ? '-v2' : ''}.glb`;

function read(root: THREE.Object3D): Poured {
  const at: number[] = [], normal: number[] = [], color: number[] = [], fx: number[] = [], index: number[] = [];
  const v = new THREE.Vector3(), turn = new THREE.Matrix3();
  root.updateWorldMatrix(true, true);
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const { position: p, normal: n, color: c } = (mesh.geometry as THREE.BufferGeometry).attributes, first = at.length / 3;
    const sway = Number(/^sway-([\d.]+)/.exec((mesh.material as THREE.Material).name)?.[1] ?? 0) / 1000;
    turn.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < p!.count; i++) {
      v.fromBufferAttribute(p!, i).applyMatrix4(mesh.matrixWorld);
      at.push(v.x, v.y, v.z);
      fx.push(c!.getW(i) * 2, sway * Math.max(0, v.y) ** 1.6);
      v.fromBufferAttribute(n!, i).applyMatrix3(turn).normalize();
      normal.push(v.x, v.y, v.z);
      color.push(c!.getX(i), c!.getY(i), c!.getZ(i));
    }
    const corners = (mesh.geometry as THREE.BufferGeometry).index!;
    for (let i = 0; i < corners.count; i++) index.push(first + corners.getX(i));
  });
  return { at: Float32Array.from(at), normal: Float32Array.from(normal), color: Float32Array.from(color), fx: Float32Array.from(fx), index: Uint32Array.from(index) };
}

const models = new WeakMap<THREE.Object3D, PieceModel>();
function modelOf(scene: THREE.Object3D): PieceModel {
  let model = models.get(scene);
  if (!model) {
    const coarse = scene.getObjectByName('from-afar');
    coarse?.removeFromParent();
    const near = read(scene);
    models.set(scene, model = { near, far: coarse ? read(coarse) : near });
  }
  return model;
}

/** The models of a theme, to be asked for by piece and version. Suspends until all of them are here. */
export function useRingModels(theme: RingTheme): (kind: ModelPiece, version: number) => PieceModel {
  const files = filesOf(theme), loaded = useLoader(GLTFLoader, files.map(urlOf), enableMeshopt);
  return useMemo(() => {
    const byName = new Map(files.map((file, i) => [file, modelOf(loaded[i]!.scene)]));
    return (kind, version) => byName.get(version % 2 && TWINS.has(kind) ? `${kind}-b` : kind)!;
  }, [loaded]);
}
export const useRingModel = (file: string): PieceModel => modelOf(useLoader(GLTFLoader, urlOf(file), enableMeshopt).scene);
