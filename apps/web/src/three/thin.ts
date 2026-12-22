import * as THREE from 'three';
import { townLight } from './townLight';

let thin: THREE.MeshStandardMaterial | null = null;
/**
 * Petals, blades and wings: drawn from both sides with the same light (three.js turns the normals of a back over, and a blade that shows its
 * back to the sun would be black). Shapes: `gardenShapes.ts`.
 */
export function thinMaterial(): THREE.MeshStandardMaterial {
  if (thin) return thin;
  thin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide });
  thin.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    townLight(shader, true);
  };
  return thin;
}
