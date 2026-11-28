import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { prepareAsset } from './Diorama';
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
export function FittedGraphic({ url, model, reference, castShadow, receiveShadow }: {
  url: string;
  model: string;
  reference: THREE.BufferGeometry;
  castShadow: boolean;
  receiveShadow: boolean;
}) {
  const { scene } = useLoader(GLTFLoader, url);
  const fitted = useMemo(() => {
    reference.computeBoundingBox();
    const target = reference.boundingBox!;
    const root = prepareAsset(scene).clone(true);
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
    root.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
        if (palette && child.material instanceof THREE.MeshStandardMaterial) {
          const { name } = child.material;
          if (palette.materials.includes(name)) {
            const tinted = child.material.clone();
            tinted.color.lerp(new THREE.Color(palette.color), 0.83);
            child.material = tinted;
            materials.push(tinted);
          }
        }
      }
    });
    return { root, materials };
  }, [scene, model, reference, castShadow, receiveShadow]);
  useEffect(() => () => fitted.materials.forEach(material => material.dispose()), [fitted]);
  return <primitive object={fitted.root} dispose={null} />;
}
