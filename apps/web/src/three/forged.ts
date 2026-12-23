import * as THREE from 'three';
import type { Forge } from './graphics';

/**
 * Decorations from the spirit forge: the sculpted decoration itself, gilded (shiny) or turned into night crystal
 * and gold (mythic), standing on its own plinth. One model for both: only the paint changes here.
 */
type Std = THREE.MeshStandardMaterial;
interface Metal { low: THREE.Color; mid: THREE.Color; high: THREE.Color; keep: number; metal: number; rough: number; light?: THREE.Color }
const color = (hex: string) => new THREE.Color(hex);
const METALS: Record<Forge, Metal> = {
  shiny: { low: color('#b06a14'), mid: color('#ffc03e'), high: color('#ffe9a0'), keep: .16, metal: .8, rough: .2 },
  mythic: { low: color('#23135c'), mid: color('#7d55dd'), high: color('#f1e6ff'), keep: .26, metal: .15, rough: .24, light: color('#1c0e4a') },
};

const shade = new THREE.Color();
/** Light and dark of the first paint stay readable: only its hue turns into the metal. */
export function gild(paint: THREE.Color, kind: Forge): THREE.Color {
  const { low, mid, high, keep } = METALS[kind];
  const light = Math.sqrt(Math.min(1, Math.max(0, .2126 * paint.r + .7152 * paint.g + .0722 * paint.b)));
  if (light < .45) shade.copy(low).lerp(mid, light / .45);
  else shade.copy(mid).lerp(high, (light - .45) / .55);
  return paint.lerp(shade, 1 - keep);
}

function recolor(mesh: THREE.Mesh, kind: Forge) {
  const old = mesh.material as Std;
  // Light through paper, water and what already is gold stay as they are.
  if (old.type !== 'MeshStandardMaterial' || old.transparent || old.name.includes('flame') || old.name === 'koi-pond-water') return;
  const { metal, rough, light } = METALS[kind];
  if (old.metalness > .5) return;
  const material = old.clone();
  material.metalness = metal;
  material.roughness = Math.min(old.roughness, rough + old.roughness * .2);
  if (light) material.emissive.add(light);
  const paint = mesh.geometry.attributes.color;
  const c = new THREE.Color();
  if (old.vertexColors && paint) {
    const geometry = mesh.geometry.clone();
    const values = new Float32Array(paint.count * 3);
    for (let i = 0; i < paint.count; i++) gild(c.fromBufferAttribute(paint, i).multiply(old.color), kind).toArray(values, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
    material.color.set('#ffffff');
    mesh.geometry = geometry;
  } else gild(material.color, kind);
  mesh.material = material;
}

/** Where a model touches the ground: the plinth is as wide as its feet, whatever flies above. */
function feet(scene: THREE.Object3D, box: THREE.Box3): THREE.Box3 {
  const foot = new THREE.Box3();
  const top = box.min.y + (box.max.y - box.min.y) * .12;
  const p = new THREE.Vector3();
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const at = (node.geometry as THREE.BufferGeometry).attributes.position!;
    for (let i = 0; i < at.count; i++) if (p.fromBufferAttribute(at, i).applyMatrix4(node.matrixWorld).y < top) foot.expandByPoint(p);
  });
  return foot;
}

const made = new WeakMap<THREE.Object3D, Partial<Record<Forge, THREE.Group>>>();
/** The decoration in its metal, on the plinth. Made once per model and shared by all its copies. */
export function forgedScene(scene: THREE.Group, plinth: THREE.Group, kind: Forge): THREE.Group {
  const known = made.get(scene) ?? {};
  if (known[kind]) return known[kind];
  const item = scene.clone(true);
  item.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(item, true);
  const foot = feet(item, box);
  const size = foot.getSize(new THREE.Vector3());
  const center = foot.getCenter(new THREE.Vector3());
  item.traverse((node) => { if (node instanceof THREE.Mesh) recolor(node, kind); });
  const stand = plinth.clone(true);
  const wide = new THREE.Box3().setFromObject(plinth, true).getSize(new THREE.Vector3()).x;
  stand.scale.setScalar(THREE.MathUtils.clamp(Math.max(size.x, size.z) * 1.38 / wide, .85, 1.7));
  const root = new THREE.Group();
  const lifted = new THREE.Group();
  lifted.position.set(-center.x, .08 * stand.scale.x - box.min.y, -center.z);
  lifted.add(item);
  root.add(stand, lifted);
  known[kind] = root;
  made.set(scene, known);
  return root;
}
