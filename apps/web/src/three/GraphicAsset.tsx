import { PetCoat, YoungPet } from './PetDetails';
import { useContext, useEffect, useMemo, type RefObject } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { enableMeshopt } from './gltf';
import * as THREE from 'three';
import { prepareAsset } from './Diorama';
import { MachiyaWindows, lightShoji } from './MachiyaLight';
import { PetMotion } from './PetMotion';
import { PondRipples } from './PondRipples';
import { paletteFor } from './graphics';
import { applyRoofSnow, roofMaterials } from './RoofSnow';

export { GraphicAsset } from './GraphicAssetBoundary';

const bark = new Set(['#694355', '#784559', '#774656']);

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
    const root = (idle || juvenile ? scene : prepareAsset(scene)).clone(true);
    // Scale children, not the animated node: its clip writes the head scale every frame.
    if (juvenile) {
      const head = root.getObjectByName('pet-head') ?? root.getObjectByName('uguisu-head');
      const ratio = 1 + youth * .16;
      if(head){
        if(head instanceof THREE.Mesh) head.scale.multiplyScalar(ratio);
        else head.children.forEach(child => {
          child.scale.multiplyScalar(ratio);
          child.position.multiplyScalar(ratio);
        });
      } else if(model==='pet:ltd_lucky_crane'||model==='pet:ltd_snow_fox'){
        // Both legacy editions have separate face meshes. Scale them around the same head centre.
        const features:THREE.Mesh[]=[];
        root.updateMatrixWorld(true);
        root.traverse(o=>{
          if(o instanceof THREE.Mesh && /^(Testa|Corona|Becco|Occhio|Riflesso della gru|Orecchio|Conca|Guancia|Contorno|Pupilla|Luccichio|Lentiggine|Muso|Naso|Bocca)/.test(o.name)) features.push(o);
        });
        const skull=features.find(o=>o.name.startsWith('Testa'));
        if(skull){
          const center=new THREE.Box3().setFromObject(skull).getCenter(new THREE.Vector3());
          for(const o of features){
            const pivot=o.parent!.worldToLocal(center.clone());
            o.position.sub(pivot).multiplyScalar(ratio).add(pivot);
            o.scale.multiplyScalar(ratio);
          }
        }
      }
    }
    const source = new THREE.Box3().setFromObject(root);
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
    const snowy = model.startsWith('home:') && model.endsWith(':snow');
    const palette = paletteFor(snowy ? model.slice(0, -5) : model);
    const roof = snowy ? roofMaterials(scene) : undefined;
    const materials: THREE.Material[] = [];
    const windows: { material: THREE.MeshStandardMaterial; order: number }[] = [];
    const lanterns: THREE.MeshStandardMaterial[] = [];
    const water = new THREE.Box3();
    const blossoms: THREE.MeshStandardMaterial[] = [];
    root.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
        if (!(child.material instanceof THREE.MeshStandardMaterial)) return;
        const { name } = child.material;
        if(coat && model.startsWith('pet:') && child.material.color.getHSL({h:0,s:0,l:0}).l>.18){
          const satin = child.material.clone();
          const thread = new THREE.Color(coat===2?'#ffbc52':'#7ee9ef');
          satin.color.lerp(thread,.12);
          satin.emissive.copy(thread);
          satin.emissiveIntensity=coat===2?.094:.058;
          satin.roughness=Math.min(.57,satin.roughness);
          materials.push(satin);
          child.material=satin;
        }
        if (name === 'album-vetro') child.castShadow = false;
        if (name.startsWith('machiya-window-') || (model.startsWith('home:4:') && name==='#f8d49a')) {
          const tinted = child.material.clone();
          if(child.geometry.hasAttribute('shojiOrder'))lightShoji(tinted);
          tinted.emissiveIntensity = .09;
          child.material = tinted;
          materials.push(tinted);
          windows.push({ material: tinted, order: name.startsWith('#')?2:Number(name.slice('machiya-window-'.length)) });
        } else if (name === 'stone-lantern-flame' || name === 'twin-lantern-paper') {
          const flame = child.material.clone();
          child.material = flame;
          materials.push(flame);
          lanterns.push(flame);
        } else if ((model === 'decor:sakura_tree:sakura' && !bark.has(name)) || (model === 'decor:ltd_sakura_gate:sakura' && name === 'leaf')) {
          const blossom = child.material.clone();
          blossom.emissive.copy(blossom.vertexColors ? new THREE.Color('#f7a8bf') : blossom.color);
          child.material = blossom;
          materials.push(blossom);
          blossoms.push(blossom);
        } else if (name === 'koi-pond-water') {
          child.updateWorldMatrix(true, false);
          water.expandByObject(child);
        } else if (roof?.has(child.material)) {
          const frost = child.material.clone();
          applyRoofSnow(frost);
          child.material = frost;
          materials.push(frost);
        } else if (palette?.materials.includes(name)) {
          const tinted = child.material.clone();
          tinted.color.lerp(new THREE.Color(palette.color), 0.83);
          child.material = tinted;
          materials.push(tinted);
        }
      }
    });
    return { root, materials, windows, lanterns, blossoms, water };
  }, [scene, idle, model, reference, castShadow, receiveShadow, youth, coat]);
  useEffect(() => () => fitted.materials.forEach(material => material.dispose()), [fitted]);
  useEffect(() => {
    const strength = THREE.MathUtils.smoothstep(night, .22, .78);
    for (const flame of fitted.lanterns) flame.emissiveIntensity = .12 + strength * 1.15;
    for (const blossom of fitted.blossoms) blossom.emissiveIntensity = .03 + strength * .32;
  }, [fitted, night]);
  return (
    <>
      <primitive object={fitted.root} dispose={null} />
      {fitted.windows.length > 0 && <MachiyaWindows windows={fitted.windows} night={night} />}
      {idle && <PetMotion root={fitted.root} clip={idle} moving={moving} />}
      {!fitted.water.isEmpty() && <PondRipples water={fitted.water} />}
    </>
  );
}
