import * as THREE from 'three';
import type { SeasonTheme } from '@towncoded/shared';
import { makePaint } from './painted';
import { noiseTexture, townLight } from './townLight';
import { seeded } from './voxel';

/** The many greens of a lawn. The grass asks the same question, so blades and ground agree. */
export const LAWN_TINT = `
  vec3 lawnTint(vec2 at) {
    float wide = texture2D(townNoise, at * .031).r, mid = texture2D(townNoise, at * .083 + .37).g;
    vec3 tint = mix(vec3(.76, .90, .84), vec3(1.16, 1.12, .84), smoothstep(.28, .72, wide));
    return tint * (.88 + .24 * mid);
  }
`;

let turf: THREE.Texture | undefined;
/**
 * Grass seen from above, drawn once by the page and repeated without a seam: thousands of blades that lie one on the
 * other. Red: light and shade of the blades. Green: where a clover or a dry blade is. Blue: small stones and crumbs of earth.
 */
export function turfTexture(): THREE.Texture {
  if (turf) return turf;
  if (typeof document === 'undefined') return turf = noiseTexture();
  const size = 512, random = seeded('turf'), canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = 'rgb(86,0,0)';
  pen.fillRect(0, 0, size, size);
  pen.lineCap = 'round';
  /** The same thing again where it comes out of the picture. */
  const around = (x: number, y: number, reach: number, draw: () => void) => {
    for (const a of [-size, 0, size]) for (const b of [-size, 0, size]) {
      if (x + a < -reach || x + a > size + reach || y + b < -reach || y + b > size + reach) continue;
      pen.save();
      pen.translate(x + a, y + b);
      draw();
      pen.restore();
    }
  };
  // The deep ones are dark, those on top catch the light. They lean together in swirls.
  for (let i = 0; i < 5200; i++) {
    const k = i / 5200, x = random() * size, y = random() * size;
    const swirl = Math.sin(x / size * 6.283 + Math.sin(y / size * 6.283) * 1.6) * 1.4 + Math.cos(y / size * 12.566) * .7;
    const turn = swirl + (random() - .5) * 2.4, long = 13 + random() * 20, bow = (random() - .5) * 12, light = 62 + k * 120 + random() * 46, dry = random() < .035 ? 190 : 0;
    around(x, y, 40, () => {
      pen.rotate(turn);
      const wash = pen.createLinearGradient(0, 0, long, 0);
      wash.addColorStop(0, `rgb(${light * .55 | 0},${dry},0)`);
      wash.addColorStop(1, `rgb(${Math.min(255, light * 1.12) | 0},${dry},0)`);
      pen.fillStyle = wash;
      pen.beginPath();
      pen.moveTo(0, -1.7);
      pen.quadraticCurveTo(long * .5, bow - 1.6, long, bow);
      pen.quadraticCurveTo(long * .5, bow + 1.8, 0, 1.7);
      pen.fill();
    });
  }
  // Clover, in small companies.
  for (let c = 0; c < 9; c++) {
    const cx = random() * size, cy = random() * size;
    for (let i = 0; i < 11; i++) {
      const x = cx + (random() - .5) * 74, y = cy + (random() - .5) * 74, r = 3.6 + random() * 2.4, turn = random() * 6, light = 120 + random() * 70;
      around(x, y, 12, () => {
        pen.rotate(turn);
        for (let l = 0; l < 3; l++) {
          pen.rotate(2.094);
          pen.fillStyle = `rgb(${light | 0},70,0)`;
          pen.beginPath();
          pen.ellipse(0, -r * .95, r * .78, r * .92, 0, 0, 7);
          pen.fill();
          pen.strokeStyle = `rgb(${light * 1.3 | 0},70,0)`;
          pen.lineWidth = .8;
          pen.beginPath();
          pen.moveTo(0, 0);
          pen.lineTo(0, -r * 1.5);
          pen.stroke();
        }
      });
    }
  }
  turf = new THREE.CanvasTexture(canvas);
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  turf.anisotropy = 8;
  return turf;
}

/** Close up the blades are seen one by one; two sizes that never meet twice hide that the picture repeats. */
export const TURF = `
  uniform sampler2D townTurf;
  vec3 turfAt(vec2 at) {
    vec3 a = texture2D(townTurf, at * .47).rgb, b = texture2D(townTurf, mat2(.80, .60, -.60, .80) * at * .173 + .31).rgb;
    float mask = texture2D(townNoise, at * .19).g;
    vec3 t = mix(a, b, smoothstep(.38, .62, mask) * .65);
    return vec3(t.r * (.72 + .5 * b.r), t.g, t.b);
  }
  // From the paint of a lawn to a lawn.
  vec3 grow(vec3 lawn, vec2 at) {
    vec3 t = turfAt(at);
    lawn *= .42 + 1.10 * t.r;
    return mix(lawn, lawn * vec3(1.32, 1.16, .74), t.g * .7);
  }
`;

/** Rock: looked at from the side it faces, layers that dip a little, and grain. */
const STONE = `
  float stone(vec3 vLand) {
    vec3 side = abs(normalize(cross(dFdx(vLand), dFdy(vLand)))) + .001;
    side /= side.x + side.y + side.z;
    vec2 dip = vec2(0., vLand.x * .10 + vLand.z * .06);
    float wide = texture2D(townNoise, (vLand.zy + dip.yx) * vec2(.09, .21)).g * side.x + texture2D(townNoise, (vLand.xy + dip) * vec2(.09, .21)).g * side.z + texture2D(townNoise, vLand.xz * .15).g * side.y;
    float fine = texture2D(townNoise, vLand.zy * vec2(.42, .66)).b * side.x + texture2D(townNoise, vLand.xy * vec2(.42, .66)).b * side.z + texture2D(townNoise, vLand.xz * .5).b * side.y;
    return (.62 + .76 * wide) * (.80 + .40 * fine);
  }
`;

/** The land of the island: painted washes, many greens, blades of grass close up, veins in the rock, and the light of the town. */
export function landMaterial(map: THREE.Texture | null, snowy: boolean) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .94 });
  if (!map) material.defines = { ...material.defines, USE_UV: '' };
  const place = map ? 'vMapUv' : 'vUv';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.townNoise = { value: noiseTexture() };
    shader.uniforms.townTurf = { value: turfTexture() };
    shader.vertexShader = 'varying vec3 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;');
    townLight(shader, true);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vLand;\n${LAWN_TINT}\n${TURF}\n${STONE}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (${place}.x > .001) {
          ${snowy
    ? 'diffuseColor.rgb *= mix(vec3(.90, .95, 1.03), vec3(1.04, 1.03, 1.), smoothstep(.3, .7, texture2D(townNoise, vLand.xz * .031).r)) * (.96 + .08 * texture2D(townNoise, vLand.xz * .47).b);'
    : 'diffuseColor.rgb = grow(diffuseColor.rgb * lawnTint(vLand.xz), vLand.xz);'}
        } else {
          diffuseColor.rgb *= stone(vLand);
        }`);

    // The sky and the clouds below light the rock that no sun reaches.
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (${place}.x < .001) reflectedLight.indirectDiffuse += diffuseColor.rgb * townRim * (.55 + .45 * smoothstep(-2., -9., vLand.y));`);
  };
  material.customProgramCacheKey = () => `land-${snowy}-${!map}`;
  return material;
}

const RING_GREEN: Record<SeasonTheme, string> = { sakura: '#8fb877', matsuri: '#84b272', momiji: '#c9c07f', yuki: '#d6e0e6' };

/** The ring of land without a theme: the greens of its model become the lawn of the season, paths and rock stay as they are. */
export function ringLawnMaterial(season: SeasonTheme, side: THREE.Side) {
  const material = makePaint({ side });
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.townTurf = { value: turfTexture() };
    shader.uniforms.ringGreen = { value: new THREE.Color(RING_GREEN[season]) };
    shader.vertexShader = 'varying vec3 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vLand; uniform vec3 ringGreen;\n${LAWN_TINT}\n${TURF}\n${STONE}\nvoid main() {`)
      .replace('diffuseColor.rgb *= vPaint.rgb;', `
        float under = 1. - step(-.12, vLand.y);
        // Moss on the rock stays moss, the grass that hangs over the edge is lawn.
        float meadow = smoothstep(mix(.02, .05, under), mix(.07, .10, under), vPaint.g - max(vPaint.r, vPaint.b));
        vec3 lawn = grow(ringGreen * (vPaint.g / .42) * lawnTint(vLand.xz), vLand.xz);
        diffuseColor.rgb *= mix(vPaint.rgb * mix(1., stone(vLand), under), lawn, meadow);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * townRim * under * (.55 + .45 * smoothstep(-2., -9., vLand.y));`);
  };
  material.customProgramCacheKey = () => 'ring-lawn';
  return material;
}
