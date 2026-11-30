import { Component, Suspense, useEffect, useMemo, type ReactNode, type RefObject } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { prepareAsset } from './Diorama';
import { MachiyaWindows } from './MachiyaLight';
import { PetMotion } from './PetMotion';
import { PondRipples } from './PondRipples';
import { paletteFor } from './graphics';

class MeshFallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function GraphicAsset({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <MeshFallback fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </MeshFallback>
  );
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
  const { scene, animations } = useLoader(GLTFLoader, url);
  const idle = animations.find(clip => clip.name === 'Idle');
  const fitted = useMemo(() => {
    reference.computeBoundingBox();
    const target = reference.boundingBox!;
    const root = (idle ? scene : prepareAsset(scene)).clone(true);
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
    const palette = paletteFor(model);
    const materials: THREE.Material[] = [];
    const windows: { material: THREE.MeshStandardMaterial; order: number }[] = [];
    const lanterns: THREE.MeshStandardMaterial[] = [];
    const water = new THREE.Box3();
    root.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
        if (!(child.material instanceof THREE.MeshStandardMaterial)) return;
        const { name } = child.material;
        if (name === 'album-vetro') child.castShadow = false;
        if (name.startsWith('machiya-window-')) {
          const tinted = child.material.clone();
          tinted.emissiveIntensity = .09;
          child.material = tinted;
          materials.push(tinted);
          windows.push({ material: tinted, order: Number(name.slice('machiya-window-'.length)) });
        } else if (name === 'stone-lantern-flame' || name === 'twin-lantern-paper') {
          const flame = child.material.clone();
          child.material = flame;
          materials.push(flame);
          lanterns.push(flame);
        } else if (name === 'koi-pond-water') {
          child.updateWorldMatrix(true, false);
          water.expandByObject(child);
        } else if (palette?.materials.includes(name)) {
          const tinted = child.material.clone();
          tinted.color.lerp(new THREE.Color(palette.color), 0.83);
          child.material = tinted;
          materials.push(tinted);
        }
      }
    });
    return { root, materials, windows, lanterns, water };
  }, [scene, idle, model, reference, castShadow, receiveShadow]);
  useEffect(() => () => fitted.materials.forEach(material => material.dispose()), [fitted]);
  useEffect(() => {
    const strength = THREE.MathUtils.smoothstep(night, .22, .78);
    for (const flame of fitted.lanterns) flame.emissiveIntensity = .12 + strength * 1.15;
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
