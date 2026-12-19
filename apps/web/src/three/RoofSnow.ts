import { Mesh, MeshStandardMaterial, type Group } from 'three';

const roofPart = /^(?:Tegola|Bordo gronda|Profilo della gronda|Colmo della copertura|Terminale del colmo|Riva della falda|Chiusura sommitale|Telo cucito|Telo laterale|Orlo)/;
const knownRoofs = new WeakMap<Group, Set<MeshStandardMaterial>>();

/** Read the authored roof pieces before their geometry is batched by material. */
export function roofMaterials(scene: Group) {
  const cached = knownRoofs.get(scene);
  if (cached) return cached;
  const roof = new Set<MeshStandardMaterial>();
  scene.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    const name = part.name.replaceAll('_', ' ');
    if (roofPart.test(name) || part.material.name === 'kaya-straw') roof.add(part.material);
  });
  knownRoofs.set(scene, roof);
  return roof;
}

export function applyRoofSnow(material: MeshStandardMaterial) {
  // A short settling pass, kept local to the roof. Only visible roofs need a time update.
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const depth={value:still?1:.26};
  const start=performance.now();
  if(!still) material.onBeforeRender=()=>{
    depth.value=Math.min(1,.26+(performance.now()-start)/32000);
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snowDepth=depth;
    shader.vertexShader = 'uniform float snowDepth; varying vec3 snowPoint; varying float snowSlope;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nsnowPoint = transformed; snowSlope = normalize(objectNormal).y; transformed += objectNormal * (.016 * snowDepth * smoothstep(.35,.92,snowSlope) * (.78 + .22*sin(snowPoint.x*13.+snowPoint.z*6.)));',
    );
    shader.fragmentShader = 'uniform float snowDepth; varying vec3 snowPoint; varying float snowSlope;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float drift = sin(snowPoint.x * 11. + snowPoint.z * 4.7) * sin(snowPoint.z * 14. - snowPoint.y * 3.9);
      float powder = .88 * snowDepth * smoothstep(.25 + .19 * drift, .58 + .23 * drift, snowSlope);
      vec3 snow = mix(vec3(.67, .78, .83), vec3(.88, .91, .90), .5 + .5 * drift);
      diffuseColor.rgb = mix(diffuseColor.rgb, snow, powder);
      `,
    );
  };
}
