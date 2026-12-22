import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { pairDetail } from './FarDetail';
import { enableMeshopt } from './gltf';
import { graphicsAssets } from './graphics';

/**
 * Models of the courses and of the games (scripts/places/sky.mjs, play.mjs) as geometries that exist at once, empty, and
 * fill up when their file is here (`sculpted('percorsi/stone').near`): the rules of a game never wait for a picture, and who draws them needs no Suspense.
 * One material for all, `isleMaterial()`: the alpha of the colours in the file is half their `glow`.
 */
export interface Sculpted {
  near: THREE.BufferGeometry;
  /** The coarse copy: a mesh gets it from `FarDetail` by itself, what is drawn many times asks for it. */
  far: THREE.BufferGeometry;
}
const made = new Map<string, Sculpted>();
const loader = enableMeshopt(new GLTFLoader());
/** The size of the details the coarse copy has lost, in the space of the model. */
const CELL = 0.03;
const AGAIN_MS = [2000, 6000, 20000];

/**
 * Nothing to see, but with every attribute there already: three writes the shader the first time a mesh is drawn, and for a
 * geometry without normals it writes one with flat faces, which stays when the model arrives.
 */
function waiting() {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(9), 3));
  return g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(3), 1));
}

export function sculpted(file: string): Sculpted {
  let model = made.get(file);
  if (!model) {
    made.set(file, model = { near: waiting(), far: waiting() });
    // Tests in Node have no files to ask for.
    if (typeof document !== 'undefined') load(file, model, 0);
  }
  return model;
}
export const sculptedShape = (file: string) => sculpted(file).near;

/** At the end of the name of a file: the same model with the grass of autumn. */
export const AUTUMN = '#autumn';
const straw = new THREE.Color('#c4b36c');

function load(file: string, model: Sculpted, tries: number) {
  const dry = file.endsWith(AUTUMN);
  loader.loadAsync(`${graphicsAssets}/${dry ? file.slice(0, -AUTUMN.length) : file}.glb`).then(({ scene }) => {
    const coarse = scene.getObjectByName('from-afar');
    coarse?.removeFromParent();
    pour(scene, model.near, dry);
    pour(coarse ?? scene, model.far, dry);
    pairDetail(model.near, coarse ? model.far : null, CELL);
  }).catch(() => {
    const wait = AGAIN_MS[tries];
    if (wait) setTimeout(() => load(file, model, tries + 1), wait);
  });
}

/** Everything under `root` in one geometry, where it stands. */
function pour(root: THREE.Object3D, into: THREE.BufferGeometry, dry = false) {
  const meshes: THREE.Mesh<THREE.BufferGeometry>[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((o) => void (o instanceof THREE.Mesh && meshes.push(o)));
  const count = meshes.reduce((n, m) => n + m.geometry.attributes.position!.count, 0);
  const at = new Float32Array(count * 3), normal = new Int8Array(count * 4), color = new Uint16Array(count * 3), glow = new Uint8Array(count), index: number[] = [];
  const v = new THREE.Vector3(), turn = new THREE.Matrix3();
  let first = 0;
  for (const { geometry, matrixWorld } of meshes) {
    const { position: p, normal: n, color: c } = geometry.attributes;
    turn.getNormalMatrix(matrixWorld);
    for (let i = 0; i < p!.count; i++) {
      v.fromBufferAttribute(p!, i).applyMatrix4(matrixWorld).toArray(at, (first + i) * 3);
      v.fromBufferAttribute(n!, i).applyMatrix3(turn).normalize();
      normal.set([v.x * 127, v.y * 127, v.z * 127], (first + i) * 4);
      let r = c!.getX(i), g = c!.getY(i), b = c!.getZ(i);
      if (dry) {
        // What is green dries, as light or as dark as it was.
        const k = THREE.MathUtils.smoothstep((g - Math.max(r, b)) / (g + .001), .06, .3), tone = g / .42;
        r += (Math.min(1, straw.r * tone) - r) * k; g += (Math.min(1, straw.g * tone) - g) * k; b += (Math.min(1, straw.b * tone) - b) * k;
      }
      color.set([r * 65535, g * 65535, b * 65535], (first + i) * 3);
      glow[first + i] = c!.itemSize > 3 ? Math.min(1, c!.getW(i) * 2) * 255 : 0;
    }
    const corners = geometry.index!;
    for (let i = 0; i < corners.count; i++) index.push(first + corners.getX(i));
    first += p!.count;
  }
  into.setAttribute('position', new THREE.BufferAttribute(at, 3));
  into.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  into.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
  into.setAttribute('glow', new THREE.BufferAttribute(glow, 1, true));
  into.setIndex(index);
  into.computeBoundingBox();
  into.computeBoundingSphere();
}
