import * as THREE from 'three';
import { glowTexture } from './voxel';

let material: THREE.MeshBasicMaterial | undefined;
const shade = () => material ??= new THREE.MeshBasicMaterial({
  color: '#273a39', opacity: .39, transparent: true, map: glowTexture(),
  depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, toneMapped: false,
});
const plane = new THREE.PlaneGeometry(1, 1);

/** A soft dark patch under someone who moves: on phones it replaces another pass of the shadow map. */
export function ContactShadow({ width, depth, z = 0 }: { width: number; depth: number; z?: number }) {
  return <mesh name="Contact shadow" position={[0, .009, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[width, depth, 1]}
    geometry={plane} material={shade()} raycast={() => {}} dispose={null} />;
}
