import { PetCoat, YoungPet } from './PetDetails';
import { useContext, useEffect, useMemo, type RefObject } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './gltf';
import * as THREE from 'three';
import { jointsOf, makePaint, painted, paintModel, type Layer } from './painted';
import { DuskWindows } from './MachiyaLight';
import { PetMotion } from './PetMotion';
import { PondRipples } from './PondRipples';
import { paletteFor } from './graphics';
import { roofMaterials } from './RoofSnow';

export { GraphicAsset } from './GraphicAssetBoundary';

const bark = new Set(['#694355', '#784559', '#774656']);

const flames = new Set(['stone-lantern-flame', 'twin-lantern-paper']);
const HEADS = ['pet-head', 'uguisu-head'];
const legacyFaces = new Set(['pet:ltd_lucky_crane', 'pet:ltd_snow_fox']);

function withGlow(material: THREE.MeshStandardMaterial, color: THREE.Color, strength: number) {
  const lit = material.clone();
  lit.emissive.copy(color);
  lit.emissiveIntensity = strength;
  return lit;
}

/** Young pets have bigger heads. Scale the children, not the animated node: its clip writes the head scale every frame. */
function growHead(root: THREE.Object3D, youth: number, model: string) {
  const head = root.getObjectByName('pet-head') ?? root.getObjectByName('uguisu-head');
  const ratio = 1 + youth * .16;
  if (head) {
    if (head instanceof THREE.Mesh) head.scale.multiplyScalar(ratio);
    else head.children.forEach(child => {
      child.scale.multiplyScalar(ratio);
      child.position.multiplyScalar(ratio);
    });
    return;
  }
  if (!legacyFaces.has(model)) return;
  const features: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o instanceof THREE.Mesh && /^(Testa|Corona|Becco|Occhio|Riflesso della gru|Orecchio|Conca|Guancia|Contorno|Pupilla|Luccichio|Lentiggine|Muso|Naso|Bocca)/.test(o.name)) features.push(o);
  });
  const skull = features.find(o => o.name.startsWith('Testa'));
  if (!skull) return;
  const center = new THREE.Box3().setFromObject(skull).getCenter(new THREE.Vector3());
  for (const o of features) {
    const pivot = o.parent!.worldToLocal(center.clone());
    o.position.sub(pivot).multiplyScalar(ratio).add(pivot);
    o.scale.multiplyScalar(ratio);
  }
}

const adultBounds = new WeakMap<THREE.Object3D, THREE.Box3>();
/** The size of a model as authored: painting it must not change how big it is drawn. */
function boundsOf(scene: THREE.Group, youth: number, model: string, exact: boolean) {
  const cached = youth ? undefined : adultBounds.get(scene);
  if (cached) return cached;
  const root = youth ? scene.clone(true) : scene;
  if (youth) growHead(root, youth, model);
  const box = new THREE.Box3().setFromObject(root, exact);
  if (!youth) adultBounds.set(scene, box);
  return box;
}

/** Keep a replacement inside the space reserved by the existing voxel model. */
export function FittedGraphic({ url, model, reference, castShadow, receiveShadow, night = 0, moving }: {
  url: string;
  model: string;
  reference: THREE.BufferGeometry;
  castShadow: boolean;
  receiveShadow: boolean;
  night?: number;
  moving?: RefObject<boolean>;
}) {
  const { scene, animations } = useLoader(GLTFLoader, url, enableMeshopt);
  const coat = useContext(PetCoat);
  const youth = useContext(YoungPet);
  const idle = animations.find(clip => clip.name === 'Idle');
  const fitted = useMemo(() => {
    reference.computeBoundingBox();
    const target = reference.boundingBox!;
    const juvenile = youth > 0 && model.startsWith('pet:');
    const source = boundsOf(scene, juvenile ? youth : 0, model, !idle && !juvenile);
    // Both legacy editions have separate face meshes: grow them before everything is merged.
    const legacy = juvenile && legacyFaces.has(model) && !HEADS.some(name => scene.getObjectByName(name));
    const snowy = model.startsWith('home:') && model.endsWith(':snow');
    const palette = paletteFor(snowy ? model.slice(0, -5) : model);
    // A small model takes its owner's color in the paint; a house keeps it in its own mesh and shares the rest.
    const home = model.startsWith('home:');
    const satin = coat && model.startsWith('pet:') ? coat : 0;
    const roof = snowy ? roofMaterials(scene) : undefined;
    const blossomTree = model === 'decor:sakura_tree:sakura';
    const blossomGate = model === 'decor:ltd_sakura_gate:sakura';
    const lit = (name: string) => name.startsWith('machiya-window-') || (model.startsWith('home:4:') && name === '#f8d49a');
    const recipe = {
      key: `fit|${home ? model.split(':')[1] : palette ? palette.color : ''}|${snowy}|${satin}|${blossomTree}|${blossomGate}`,
      layer: (material: THREE.MeshStandardMaterial): Layer => {
        const { name } = material;
        if (name === 'album-vetro' || name === 'koi-pond-water' || flames.has(name)) return null;
        if (lit(name)) return 'window';
        if ((blossomTree && !bark.has(name)) || (blossomGate && name === 'leaf')) return 'blossom';
        if (roof?.has(material)) return 'roof';
        if (home && palette?.materials.includes(name)) return 'accent';
        return 'paint';
      },
      order: ({ name }: THREE.Material) => name.startsWith('#') ? 2 : Number(name.slice('machiya-window-'.length)) || 0,
      tint: (material: THREE.MeshStandardMaterial) => {
        const { name } = material;
        if (lit(name)) return withGlow(material, material.emissive, 1);
        if (blossomTree || blossomGate) return bark.has(name) || (blossomGate && name !== 'leaf') ? material
          : withGlow(material, material.vertexColors ? new THREE.Color('#f7a8bf') : material.color, 1);
        if (!home && palette?.materials.includes(name)) {
          const tinted = material.clone();
          tinted.color.lerp(new THREE.Color(palette.color), .83);
          return tinted;
        }
        if (satin && material.color.getHSL({ h: 0, s: 0, l: 0 }).l > .18) {
          const thread = new THREE.Color(satin === 2 ? '#ffbc52' : '#7ee9ef');
          const coated = withGlow(material, thread, satin === 2 ? .094 : .058);
          coated.color.lerp(thread, .12);
          coated.roughness = Math.min(.57, material.roughness);
          return coated;
        }
        return material;
      },
    };
    let own: THREE.Group | null = null;
    let root: THREE.Group;
    if (legacy) {
      const grown = scene.clone(true);
      growHead(grown, youth, model);
      root = own = paintModel(grown, recipe);
    } else {
      root = painted(scene, { ...recipe, joints: idle || juvenile ? jointsOf(idle, HEADS) : undefined, key: `${recipe.key}|${idle || juvenile ? 'rig' : ''}` }).clone(true);
      if (juvenile) growHead(root, youth, model);
    }
    const oldSize = source.getSize(new THREE.Vector3());
    const newSize = target.getSize(new THREE.Vector3());
    if (source.isEmpty() || oldSize.x <= 0 || oldSize.y <= 0 || oldSize.z <= 0) throw new Error('Invalid graphic bounds');
    const factor = Math.min(newSize.x / oldSize.x, newSize.y / oldSize.y, newSize.z / oldSize.z);
    const center = source.getCenter(new THREE.Vector3());
    const anchor = target.getCenter(new THREE.Vector3());
    anchor.y = target.min.y;
    // The home islet and its stones are authored in world units with the lawn at y=0.
    if (model !== 'home-islet' && model !== 'home-islet-stone') {
      root.scale.setScalar(factor);
      root.position.copy(anchor).sub(new THREE.Vector3(center.x, source.min.y, center.z).multiplyScalar(factor));
    }
    const materials: THREE.Material[] = [];
    const lanterns: THREE.MeshStandardMaterial[] = [];
    const water = new THREE.Box3();
    const dusk = { value: night };
    const bloom = { value: 0 };
    let windows = false;
    root.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
      const { side, name } = child.material as THREE.MeshStandardMaterial;
      const layer = child.userData.layer as Layer | undefined;
      if (layer === 'window') { child.material = makePaint({ side, dusk }); windows = true; }
      else if (layer === 'blossom') child.material = makePaint({ side, shine: bloom });
      else if (layer === 'roof') child.material = makePaint({ side, snow: true });
      else if (layer === 'accent') child.material = makePaint({ side, accent: new THREE.Color(palette!.color) });
      else if (layer) return;
      else if (flames.has(name)) {
        const flame = (child.material as THREE.MeshStandardMaterial).clone();
        child.material = flame;
        lanterns.push(flame);
      } else {
        if (name === 'album-vetro') child.castShadow = false;
        if (name === 'koi-pond-water') {
          child.updateWorldMatrix(true, false);
          water.expandByObject(child);
        }
        return;
      }
      materials.push(child.material as THREE.Material);
    });
    return { root, own, materials, lanterns, water, dusk: windows ? dusk : null, bloom };
    // `night` only sets the first frame of the windows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, idle, model, reference, castShadow, receiveShadow, youth, coat]);
  useEffect(() => () => {
    fitted.materials.forEach(material => material.dispose());
    fitted.own?.traverse(child => { if (child instanceof THREE.Mesh) child.geometry.dispose(); });
  }, [fitted]);
  useEffect(() => {
    const strength = THREE.MathUtils.smoothstep(night, .22, .78);
    for (const flame of fitted.lanterns) flame.emissiveIntensity = .12 + strength * 1.15;
    fitted.bloom.value = .03 + strength * .32;
  }, [fitted, night]);
  return (
    <>
      <primitive object={fitted.root} dispose={null} />
      {fitted.dusk && <DuskWindows dusk={fitted.dusk} night={night} />}
      {idle && <PetMotion root={fitted.root} clip={idle} moving={moving} />}
      {!fitted.water.isEmpty() && <PondRipples water={fitted.water} />}
    </>
  );
}
