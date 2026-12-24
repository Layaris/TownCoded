import * as THREE from 'three';

const inks: (THREE.MeshDepthMaterial | undefined)[] = [];
/**
 * three draws every shadow with one material, and looks for its program again each time a body with bones, a crowd of copies and a plain
 * thing follow one another: twenty times a frame on the island. With a material for each kind it never has to.
 * A thing with holes in its picture keeps the material of three, that cuts them out.
 */
export function ownShadow(mesh: THREE.SkinnedMesh | THREE.InstancedMesh): void {
  const m = mesh.material as THREE.MeshStandardMaterial;
  if (m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap) return;
  const kind = +(mesh instanceof THREE.InstancedMesh);
  mesh.customDepthMaterial = inks[kind] ??= new THREE.MeshDepthMaterial();
}
