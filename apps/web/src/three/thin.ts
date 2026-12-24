import * as THREE from 'three';
import { townLight } from './townLight';

const thins: (THREE.MeshStandardMaterial | undefined)[] = [];
/**
 * Petals, blades and wings: drawn from both sides with the same light (three.js turns the normals of a back over, and a blade that shows its
 * back to the sun would be black). Shapes: `gardenShapes.ts`. `many`: for an InstancedMesh. One material for both kinds would have its
 * program looked for again at every frame.
 */
export function thinMaterial(many = false): THREE.MeshStandardMaterial {
  const known = thins[+many];
  if (known) return known;
  const thin = (thins[+many] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }));
  thin.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    townLight(shader, true);
  };
  return thin;
}
