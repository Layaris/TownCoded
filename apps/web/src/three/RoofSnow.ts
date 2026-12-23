import { Mesh, MeshStandardMaterial, type Group } from 'three';

const knownRoofs = new WeakMap<Group, Set<MeshStandardMaterial>>();

/** The homes name what lights up at dusk: `window-3` is the fourth to light, lamps are the first. Anything else: null. */
export function windowOrder(name: string): number | null {
  if (/^(glow|flame)/.test(name)) return 0;
  const window = /^window-(\d+)/.exec(name);
  return window ? Number(window[1]) : null;
}

/** Read the authored roof pieces before their geometry is batched by material. */
export function roofMaterials(scene: Group) {
  const cached = knownRoofs.get(scene);
  if (cached) return cached;
  const roof = new Set<MeshStandardMaterial>();
  scene.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    if (/^(roof|thatch)$/.test(part.material.name)) roof.add(part.material);
  });
  knownRoofs.set(scene, roof);
  return roof;
}

export function applyRoofSnow(material: MeshStandardMaterial, kind: true | 'thin' | 'foot' | 'frost' = true) {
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
      '#include <begin_vertex>', `#include <begin_vertex>\nsnowPoint = transformed; snowSlope = normalize(objectNormal).y; transformed += objectNormal * (${kind === true || kind === 'frost' ? '.016' : '0.'} * snowDepth * smoothstep(.35,.92,snowSlope) * (.78 + .22*sin(snowPoint.x*13.+snowPoint.z*6.)));`,
    );
    shader.fragmentShader = 'uniform float snowDepth; varying vec3 snowPoint; varying float snowSlope;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      // Bent waves: straight ones drew a net on wide flat ground.
      vec2 blown = snowPoint.xz * 4.3 + vec2(sin(snowPoint.z * 2.3 + snowPoint.y) + .6 * sin(snowPoint.z * 5.9), sin(snowPoint.x * 2.9 - snowPoint.y * 1.7) + .6 * sin(snowPoint.x * 6.7 + 1.)) * 1.4;
      float drift = sin(blown.x + .5 * blown.y) * sin(blown.y * 1.2 - .4 * blown.x);
      float powder = (.88 + .10 * smoothstep(.93, .99, snowSlope)) * snowDepth * smoothstep(.25 + .19 * drift, .58 + .23 * drift, snowSlope)${kind === 'foot' ? ' * smoothstep(1.35, .55, snowPoint.y)' : ''};
${kind === 'frost' ? '      // Grass that hangs over the edge of a floating garden: white with frost, thicker at the top.\n      powder = max(powder, (.62 + .26 * snowSlope + .10 * drift) * snowDepth * smoothstep(.0, .10, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)));' : ''}
      vec3 snow = mix(vec3(.74, .82, .87), vec3(.90, .92, .92), .5 + .5 * drift);
      diffuseColor.rgb = mix(diffuseColor.rgb, snow, powder);
      `,
    );
  };
}
