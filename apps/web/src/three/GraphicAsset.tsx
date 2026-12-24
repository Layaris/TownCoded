import { useEffect, useMemo } from 'react';
import { ringLawnMaterial } from './lawn';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './gltf';
import * as THREE from 'three';
import { jointsOf, makePaint, painted, type Layer } from './painted';
import { DuskWindows } from './MachiyaLight';
import { ClipMotion } from './ClipMotion';
import { PondRipples } from './PondRipples';
import { forgeOf, paletteFor, plinthOf } from './graphics';
import { forgedScene } from './forged';
import { stillWater } from './stillWater';
import { roofMaterials, windowOrder } from './RoofSnow';

export { GraphicAsset } from './GraphicAssetBoundary';

const bark = new Set(['bark']);

const flames = new Set(['stone-lantern-flame', 'twin-lantern-paper']);

function withGlow(material: THREE.MeshStandardMaterial, color: THREE.Color, strength: number) {
  const lit = material.clone();
  lit.emissive.copy(color);
  lit.emissiveIntensity = strength;
  return lit;
}

const sizes = new WeakMap<THREE.Object3D, THREE.Box3>();
/** The size of a model as authored: painting it must not change how big it is drawn. */
function boundsOf(scene: THREE.Group, exact: boolean) {
  let box = sizes.get(scene);
  if (!box) sizes.set(scene, box = new THREE.Box3().setFromObject(scene, exact));
  return box;
}

/** Keep a replacement inside the space reserved by the existing voxel model. */
export function FittedGraphic({ url, ...rest }: { url: string } & Omit<Parameters<typeof FittedModel>[0], 'scene' | 'animations'>) {
  const forge = forgeOf(rest.model);
  const [{ scene: plain, animations }, plinth] = useLoader(GLTFLoader, forge ? [url, plinthOf(forge)] : [url], enableMeshopt) as unknown as [GLTF, GLTF?];
  const scene = forge ? forgedScene(plain, plinth!.scene, forge) : plain;
  return <FittedModel scene={scene} animations={animations} {...rest} />;
}

export function FittedModel({ scene, animations, model, reference, castShadow, receiveShadow, night = 0 }: {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  model: string;
  reference: THREE.BufferGeometry;
  castShadow: boolean;
  receiveShadow: boolean;
  night?: number;
}) {
  const forge = forgeOf(model);
  const idle = animations.find(clip => clip.name === 'Idle');
  const fitted = useMemo(() => {
    reference.computeBoundingBox();
    const target = reference.boundingBox!;
    const source = boundsOf(scene, !idle);
    const islet = model.startsWith('home-islet');
    // Floating pieces of land wear the lawn and the rock of the island, in the green of the season.
    const land = (islet || model.split(':')[0] === 'islet') && !model.endsWith(':snow');
    const snowy = (islet || model.startsWith('home:')) && model.endsWith(':snow');
    // Stone and green things of the gardens keep some snow where they look up. What is bought for its colours stays as it is.
    const dusted = /^decor:(stone_lantern|koi_pond|bonsai|bamboo|sakura_tree):yuki$/.test(model);
    const palette = paletteFor(snowy ? model.slice(0, -5) : model);
    // A small model takes its owner's color in the paint; a house keeps it in its own mesh and shares the rest.
    const home = model.startsWith('home:');
    const roof = snowy && !islet ? roofMaterials(scene) : undefined;
    const blossomTree = model === 'decor:sakura_tree:sakura';
    const blossomGate = model === 'decor:ltd_sakura_gate:sakura';
    // Canvas has no roof of its own: the snow lies on the whole tent.
    const tent = snowy && model.startsWith('home:0:');
    const lit = (name: string) => home && windowOrder(name) !== null;
    const recipe = {
      key: `fit|${home ? model.split(':')[1] : palette ? palette.color : ''}|${snowy || dusted}|${land}|${blossomTree}|${blossomGate}`,
      layer: (material: THREE.MeshStandardMaterial): Layer => {
        const { name } = material;
        if (name === 'album-vetro' || name === 'koi-pond-water' || flames.has(name)) return null;
        if (lit(name)) return 'window';
        if ((blossomTree && !bark.has(name)) || (blossomGate && name === 'fronds')) return 'blossom';
        if (roof?.has(material) || (tent && name === 'matte') || (islet && snowy) || land || (dusted && (name === 'stone' || !model.includes('koi_pond')))) return 'roof';
        if (home && palette?.materials.includes(name)) return 'accent';
        return 'paint';
      },
      order: ({ name }: THREE.Material) => windowOrder(name) ?? 0,
      tint: (material: THREE.MeshStandardMaterial) => {
        const { name } = material;
        if (lit(name)) return withGlow(material, material.emissive, 1);
        if (blossomTree || blossomGate) return bark.has(name) || (blossomGate && name !== 'fronds') ? material
          : withGlow(material, material.vertexColors ? new THREE.Color('#f7a8bf') : material.color, 1);
        if (!home && palette?.materials.includes(name)) {
          const tinted = material.clone();
          tinted.color.lerp(new THREE.Color(palette.color), .83);
          return tinted;
        }
        return material;
      },
    };
    const root = painted(scene, { ...recipe, joints: idle ? jointsOf(idle) : undefined, key: `${recipe.key}|${idle ? 'rig' : ''}` }).clone(true);
    const oldSize = source.getSize(new THREE.Vector3());
    const newSize = target.getSize(new THREE.Vector3());
    if (source.isEmpty() || oldSize.x <= 0 || oldSize.y <= 0 || oldSize.z <= 0) throw new Error('Invalid graphic bounds');
    const upright = !!forge || /^decor:(ltd_dragon_kite|isle_|path_|album_|gyotaku_board|sky_bell)/.test(model);
    const factor = upright ? newSize.y / oldSize.y : Math.min(newSize.x / oldSize.x, newSize.y / oldSize.y, newSize.z / oldSize.z);
    const center = source.getCenter(new THREE.Vector3());
    const anchor = target.getCenter(new THREE.Vector3());
    anchor.y = target.min.y;
    // The old box of the kite is as thin as a pole: only its height counts, and the pole stays in the middle. Forged ones stand in the middle of their plinth, trophies and prizes were sculpted around the middle of their spot.
    if (upright) { center.x = center.z = 0; anchor.x = anchor.z = 0; }
    // The home islet and its stones are authored in world units with the lawn at y=0.
    if (!islet) {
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
      const grain = child.geometry.hasAttribute('grain');
      if (layer === 'window') { child.material = makePaint({ grain, side, dusk }); windows = true; }
      else if (layer === 'blossom') child.material = makePaint({ side, shine: bloom, leafy: child.geometry.hasAttribute('uv') });
      else if (layer === 'roof') child.material = land ? ringLawnMaterial(model.endsWith(':autumn') ? 'momiji' : 'sakura', side) : makePaint({ grain, side, snow: dusted || tent ? 'thin' : islet ? 'frost' : true, leafy: child.geometry.hasAttribute('uv') });
      else if (layer === 'accent') child.material = makePaint({ grain, side, accent: new THREE.Color(palette!.color), snow: tent ? 'thin' : undefined });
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
          stillWater(child);
        }
        return;
      }
      materials.push(child.material as THREE.Material);
    });
    return { root, materials, lanterns, water, dusk: windows ? dusk : null, bloom };
    // `night` only sets the first frame of the windows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, idle, forge, model, reference, castShadow, receiveShadow]);
  useEffect(() => () => {
    fitted.materials.forEach(material => material.dispose());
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
      {idle && <ClipMotion root={fitted.root} clip={idle} />}
      {!fitted.water.isEmpty() && <PondRipples water={fitted.water} />}
    </>
  );
}
