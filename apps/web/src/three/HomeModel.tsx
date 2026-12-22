import { useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { enableMeshopt } from './gltf';
import { pictureMap, pictureMaterial } from './matter';
import { makePaint, painted } from './painted';

/** Pieces of the homes that have a light of their own: lamps by day are only warm paper. */
const LAMPS = /^(glow|flame|window)/;
const PICTURES = /^(picture|moon|day|night)$/;

/** A room or a piece of furniture made by `scripts/homes`: one mesh for everything, one for the lamps. */
export function HomeModel({ url, name, color, night = false, shadows = true }: { url: string; name?: string; /** For the parts that take the owner's color. */ color?: string; night?: boolean; shadows?: boolean }) {
  const { scene } = useLoader(GLTFLoader, url, enableMeshopt);
  const model = useMemo(() => {
    const root = painted(scene, { key: 'home-piece', layer: ({ name: look }) => (LAMPS.test(look) ? 'blossom' : look === 'dye' ? 'accent' : PICTURES.test(look) ? null : 'paint') }).clone(true);
    const own: THREE.Material[] = [];
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const { name: look, transparent } = node.material as THREE.MeshStandardMaterial;
      node.castShadow = shadows && !transparent;
      node.receiveShadow = shadows;
      // The view from a window is painted twice, by day and by night.
      if (look === 'day' || look === 'night') node.visible = (look === 'night') === night;
      if (PICTURES.test(look)) {
        pictureMap(node.geometry);
        node.material = pictureMaterial(look);
        node.castShadow = false;
      }
      const grain = node.geometry.hasAttribute('grain');
      if (node.userData.layer === 'blossom') {
        node.castShadow = false;
        node.material = makePaint({ grain, shine: { value: night ? 1.5 : 0.35 } });
      } else if (node.userData.layer === 'accent') node.material = makePaint({ grain, accent: new THREE.Color(color ?? '#b5523b') });
      else return;
      own.push(node.material);
    });
    return { root, own };
  }, [scene, night, color, shadows]);
  useEffect(() => () => model.own.forEach((m) => m.dispose()), [model]);
  return <primitive object={model.root} name={name} dispose={null} />;
}
