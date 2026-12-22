import * as THREE from 'three';
import type { SeasonTheme } from '@towncoded/shared';
import { makePaint } from './painted';
import { noiseTexture, townLight } from './townLight';

/** The many greens of a lawn. The grass asks the same question, so blades and ground agree. */
export const LAWN_TINT = `
  vec3 lawnTint(vec2 at) {
    float wide = texture2D(townNoise, at * .031).r, mid = texture2D(townNoise, at * .083 + .37).g;
    vec3 tint = mix(vec3(.76, .90, .84), vec3(1.16, 1.12, .84), smoothstep(.28, .72, wide));
    return tint * (.88 + .24 * mid);
  }
`;

/** The land of the island: painted washes, many greens, grain close up, and the light of the town. */
export function landMaterial(map: THREE.Texture, snowy: boolean) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .94 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.townNoise = { value: noiseTexture() };
    shader.vertexShader = 'varying vec3 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;');
    townLight(shader, true);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vLand;\n${LAWN_TINT}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = texture2D(townNoise, vLand.xz * .47).b;
        vec3 lawn = ${snowy
    ? 'mix(vec3(.90, .95, 1.03), vec3(1.04, 1.03, 1.), smoothstep(.3, .7, texture2D(townNoise, vLand.xz * .031).r)) * (.96 + .08 * grain);'
    : 'lawnTint(vLand.xz) * (.86 + .28 * grain);'}
        // Layers in the rock of the cliff.
        float layers = texture2D(townNoise, vec2((vLand.x + vLand.z) * .02, vLand.y * .21)).g;
        diffuseColor.rgb *= vLand.y > -.01 ? lawn : vec3((.80 + .42 * layers) * (.92 + .16 * grain));`);
  };
  material.customProgramCacheKey = () => `land-${snowy}`;
  return material;
}

const RING_GREEN: Record<SeasonTheme, string> = { sakura: '#8fb877', matsuri: '#84b272', momiji: '#c9c07f', yuki: '#d6e0e6' };

/** The ring of land without a theme: the greens of its model become the lawn of the season, paths and rock stay as they are. */
export function ringLawnMaterial(season: SeasonTheme, side: THREE.Side) {
  const material = makePaint({ side });
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.ringGreen = { value: new THREE.Color(RING_GREEN[season]) };
    shader.vertexShader = 'varying vec3 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vLand; uniform vec3 ringGreen;\n${LAWN_TINT}\nvoid main() {`)
      .replace('diffuseColor.rgb *= vPaint.rgb;', `
        float meadow = step(-.3, vLand.y) * smoothstep(.02, .07, vPaint.g - max(vPaint.r, vPaint.b));
        vec3 lawn = ringGreen * (vPaint.g / .42) * lawnTint(vLand.xz) * (.86 + .28 * texture2D(townNoise, vLand.xz * .47).b);
        diffuseColor.rgb *= mix(vPaint.rgb, lawn, meadow);`);
  };
  material.customProgramCacheKey = () => 'ring-lawn';
  return material;
}
