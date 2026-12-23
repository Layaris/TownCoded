import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { pairDetail } from './FarDetail';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';
import { handGrain } from './handGrain';
import { townLight } from './townLight';

/**
 * Many small pieces of the square (scripts/places/square.mjs) poured into one mesh with one material: a lantern more costs no
 * draw call. What a piece has painted white takes the colour of its dye: the name of its material in the file.
 */
interface Part { dye: string; at: Float32Array; normal: Float32Array; color: Float32Array; glow: Float32Array; index: Uint32Array }
export interface PourPiece { near: Part[]; far: Part[] }
export interface PourSpot {
  piece: PourPiece;
  at: THREE.Matrix4;
  dyes?: Record<string, string>;
  /** Snow lies on what looks up above this height of the piece; without it, never. */
  snowAbove?: number;
}

function read(root: THREE.Object3D): Part[] {
  const parts: Part[] = [], v = new THREE.Vector3(), turn = new THREE.Matrix3();
  root.updateWorldMatrix(true, true);
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const { attributes, index } = mesh.geometry as THREE.BufferGeometry, { position: p, normal: n, color: c } = attributes, many = p!.count;
    const part: Part = { dye: (mesh.material as THREE.Material).name, at: new Float32Array(many * 3), normal: new Float32Array(many * 3), color: new Float32Array(many * 3), glow: new Float32Array(many), index: Uint32Array.from(index!.array) };
    turn.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < many; i++) {
      v.fromBufferAttribute(p!, i).applyMatrix4(mesh.matrixWorld).toArray(part.at, i * 3);
      v.fromBufferAttribute(n!, i).applyMatrix3(turn).normalize().toArray(part.normal, i * 3);
      part.color.set([c!.getX(i), c!.getY(i), c!.getZ(i)], i * 3);
      part.glow[i] = c!.itemSize > 3 ? Math.min(1, c!.getW(i) * 2) : 0;
    }
    parts.push(part);
  });
  return parts;
}

/** Sculpted again: a file that changes needs a new name. */
const AGAIN = /^(lamp|wish|stall|host-.+)$/;
export const pourUrl = (folder: string, file: string) => `${graphicsAssets}/${folder}/${file}${file === 'wish' ? '-v4' : AGAIN.test(file) ? '-v2' : ''}.glb`;

const read1 = new WeakMap<THREE.Object3D, PourPiece>();
/** The pieces by name. Suspends until all of them are here. */
export function usePour<K extends string>(folder: string, files: readonly K[]): (file: K) => PourPiece {
  const loaded = useLoader(GLTFLoader, files.map((file) => pourUrl(folder, file)), enableMeshopt);
  return useMemo(() => {
    const byName = new Map(files.map((file, i) => {
      const { scene } = loaded[i]!;
      let piece = read1.get(scene);
      if (!piece) {
        const coarse = scene.getObjectByName('from-afar');
        coarse?.removeFromParent();
        const near = read(scene);
        read1.set(scene, piece = { near, far: coarse ? read(coarse) : near });
      }
      return [file, piece] as const;
    }));
    return (file) => byName.get(file)!;
    // `loaded` is a new list only when the files change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
}

const SNOW = new THREE.Color('#eef4f8');
function pourOne(spots: readonly PourSpot[], from: 'near' | 'far'): THREE.BufferGeometry {
  let many = 0, corners = 0;
  for (const { piece } of spots) for (const part of piece[from]) { many += part.glow.length; corners += part.index.length; }
  const at = new Float32Array(many * 3), normal = new Int8Array(many * 4), color = new Uint16Array(many * 3), glow = new Uint8Array(many), index = many > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  const v = new THREE.Vector3(), turn = new THREE.Matrix3(), dye = new THREE.Color(), c = new THREE.Color();
  let first = 0, k = 0;
  for (const { piece, at: matrix, dyes, snowAbove } of spots) {
    turn.getNormalMatrix(matrix);
    for (const part of piece[from]) {
      dye.set(dyes?.[part.dye] ?? '#ffffff');
      for (const i of part.index) index[k++] = first + i;
      for (let i = 0; i < part.glow.length; i++, first++) {
        const low = part.at[i * 3 + 1]!;
        v.fromArray(part.at, i * 3).applyMatrix4(matrix).toArray(at, first * 3);
        v.fromArray(part.normal, i * 3).applyMatrix3(turn).normalize();
        normal.set([v.x * 127, v.y * 127, v.z * 127], first * 4);
        c.fromArray(part.color, i * 3).multiply(dye);
        const snow = snowAbove !== undefined && low > snowAbove ? THREE.MathUtils.smoothstep(v.y, .35, .75) : 0;
        c.lerp(SNOW, snow);
        color.set([Math.min(1, c.r) * 65535, Math.min(1, c.g) * 65535, Math.min(1, c.b) * 65535], first * 3);
        glow[first] = part.glow[i]! * (1 - snow) * 255;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
/** All the pieces in one geometry, with its coarse copy for `FarDetail`; who asks frees it. */
export function pour(spots: readonly PourSpot[], cell = .026): THREE.BufferGeometry {
  const near = pourOne(spots, 'near');
  pairDetail(near, pourOne(spots, 'far'), cell);
  return near;
}

/** How much lamps, crystals and paper shine: little by day, fully at night. */
export const pouredShine = { value: .2 };
let paint: THREE.MeshStandardMaterial | undefined;
export function pouredMaterial(): THREE.MeshStandardMaterial {
  if (paint) return paint;
  paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .68 });
  paint.onBeforeCompile = (s) => {
    handGrain(s);
    townLight(s);
    s.uniforms.pouredShine = pouredShine;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float pouredShine; varying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * pouredShine;');
  };
  return paint;
}
