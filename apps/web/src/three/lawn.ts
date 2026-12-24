import * as THREE from 'three';
import type { SeasonTheme } from '@towncoded/shared';
import { RELIEF, reliefTexture, rockTexture } from './groundRelief';
import { LITTER, litterFor } from './litter';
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
  // Earth goes in the blue: crumbs, and pebbles with their light side and their shadow.
  const lawn = pen.getImageData(0, 0, size, size);
  pen.fillStyle = 'rgb(120,120,120)';
  pen.fillRect(0, 0, size, size);
  for (let i = 0; i < 3400; i++) {
    const x = random() * size, y = random() * size, r = random() < .06 ? 5 + random() * 7 : 1 + random() * 2.6, tone = 96 + random() * 74, turn = random() * 6, flat = .6 + random() * .35;
    around(x, y, 18, () => {
      if (r > 5) {
        pen.fillStyle = 'rgba(40,40,40,.5)';
        pen.beginPath();
        pen.ellipse(r * .16, r * .22, r * 1.08, r * flat * 1.1, turn, 0, 7);
        pen.fill();
        const light = pen.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r * 1.1);
        light.addColorStop(0, 'rgb(236,236,236)');
        light.addColorStop(1, `rgb(${tone + 14 | 0},${tone + 14 | 0},${tone + 14 | 0})`);
        pen.fillStyle = light;
      } else pen.fillStyle = `rgba(${tone | 0},${tone | 0},${tone | 0},.75)`;
      pen.beginPath();
      pen.ellipse(0, 0, r, r * flat, turn, 0, 7);
      pen.fill();
    });
  }
  const earth = pen.getImageData(0, 0, size, size).data;
  for (let i = 2; i < earth.length; i += 4) lawn.data[i] = earth[i]!;
  pen.putImageData(lawn, 0, 0);
  turf = new THREE.CanvasTexture(canvas);
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  turf.anisotropy = 8;
  return turf;
}

/** Close up the blades are seen one by one; two sizes that never meet twice hide that the picture repeats. */
export const TURF = `
  uniform sampler2D townTurf;
  vec3 turfAt(vec2 at) {
    vec3 a = texture2D(townTurf, at * .47).rgb, b = texture2D(townTurf, mat2(.80, .60, -.60, .80) * at * .337 + .31).rgb;
    float mask = texture2D(townNoise, at * .19).g;
    vec3 t = mix(a, b, smoothstep(.38, .62, mask) * .65);
    return vec3(t.r * (.72 + .5 * b.r), t.g, t.b);
  }
  // A beaten path: crumbs and pebbles, damp here and there.
  float earthAt(vec2 at) {
    float a = texture2D(townTurf, at * .62).b, b = texture2D(townTurf, mat2(.80, -.60, .60, .80) * at * .23 + .17).b;
    return (.42 + 1.18 * a) * (.72 + .58 * b) * (.86 + .28 * texture2D(townNoise, at * .11).g);
  }
  // From the paint of a lawn to a lawn.
  vec3 grow(vec3 lawn, vec2 at) {
    vec3 t = turfAt(at);
    lawn *= .42 + 1.10 * t.r;
    return mix(lawn, lawn * vec3(1.32, 1.16, .74), t.g * .7);
  }
`;

/** Rock: looked at from the side it faces, layers that dip a little, chips and cracks. `stoneLean` is how its skin leans there. */
const STONE = `
  uniform sampler2D townRock;
  vec3 stoneLean = vec3(0.);
  float stone(vec3 vLand) {
    vec3 facing = (vec4(normalize(vNormal), 0.) * viewMatrix).xyz, side = facing * facing;
    side *= side;
    side /= side.x + side.y + side.z;
    vec2 dip = vec2(0., vLand.x * .10 + vLand.z * .06);
    float wide = texture2D(townNoise, (vLand.zy + dip.yx) * vec2(.09, .21)).g * side.x + texture2D(townNoise, (vLand.xy + dip) * vec2(.09, .21)).g * side.z + texture2D(townNoise, vLand.xz * .15).g * side.y;
    vec3 a = texture2D(townRock, (vLand.zy + dip) * .31).rgb - .5, b = texture2D(townRock, (vLand.xy + dip) * .31 + .37).rgb - .5, c = texture2D(townRock, vLand.xz * .31 + .71).rgb - .5;
    stoneLean = vec3(0., a.g, a.r) * side.x + vec3(b.r, b.g, 0.) * side.z + vec3(c.r, 0., c.g) * side.y;
    float chips = a.b * side.x + b.b * side.z + c.b * side.y;
    // From near, smaller chips and hairline cracks, read once from the side the rock faces most.
    vec2 on = side.y > max(side.x, side.z) ? vLand.xz : side.x > side.z ? vLand.zy + .19 : vLand.xy + .43;
    vec2 onX = dFdx(vLand.xz + vLand.y), onY = dFdy(vLand.xz + vLand.y);
    float close = 1. - smoothstep(.010, .034, max(length(onX), length(onY)));
    if (close > .01) {
      vec3 small = textureGrad(townRock, on * 1.37, onX * 1.37, onY * 1.37).rgb - .5;
      stoneLean += (side.y > max(side.x, side.z) ? vec3(small.r, 0., small.g) : side.x > side.z ? vec3(0., small.g, small.r) : vec3(small.r, small.g, 0.)) * .8 * close;
      chips += small.b * .8 * close;
    }
    return (.66 + .68 * wide) * (1. + 1.0 * chips);
  }
  vec3 chipped(vec3 flatly) {
    return normalize(flatly - (viewMatrix * vec4(stoneLean, 0.)).xyz * 1.7);
  }
`;

/** Snow as the wind leaves it: blue in the hollows, bright on the crests. `snowLean` is how it leans there. */
const SNOW = `
  ${RELIEF}
  vec2 snowLean = vec2(0.);
  vec3 drifted(vec3 white, vec2 at) {
    vec3 carve = carved(at);
    // Seen from the sky the island is one white: the drifts are for who walks on it.
    float close = 1. - .62 * smoothstep(9., 34., length(vViewPosition));
    snowLean = carve.xy * .85 * close;
    white *= mix(vec3(.86, .93, 1.03), vec3(1.01, 1.01, 1.), smoothstep(.3, .7, texture2D(townNoise, at * .031).r));
    return white * mix(vec3(1.), mix(vec3(.83, .90, 1.0), vec3(1.10, 1.08, 1.05), smoothstep(.12, .8, carve.z)), close);
  }
`;

const RING_GREEN: Record<SeasonTheme, string> = { sakura: '#8fb877', matsuri: '#84b272', momiji: '#c9c07f', yuki: '#d6e0e6' };

/**
 * The land of the island: painted washes, many greens, blades of grass close up, veins in the rock, and the light of the town.
 * `joins`: a ring of plain land lies around it; towards the coast (from this distance on) the lawn takes the green of the ring.
 * `season`: flowers or fallen leaves of that season lie on it (litter.ts), more of them under the great tree of the island (`tree`).
 */
export function landMaterial(map: THREE.Texture | null, snowy: boolean, joins?: { season: SeasonTheme; from: number; to: number }, season?: SeasonTheme, tree = 0, frays = false) {
  const strewn = season && season !== 'yuki' && !snowy ? season : null;
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .94 });
  if (!map) material.defines = { ...material.defines, USE_UV: '' };
  const place = map ? 'vMapUv' : 'vUv';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.townNoise = { value: noiseTexture() };
    shader.uniforms.townTurf = { value: turfTexture() };
    shader.uniforms.townRock = { value: rockTexture() };
    if (snowy) shader.uniforms.townRelief = { value: reliefTexture('snow') };
    if (strewn) litterFor(shader, strewn, tree);
    if (joins) {
      shader.uniforms.ringGreen = { value: new THREE.Color(RING_GREEN[joins.season]) };
      shader.uniforms.ringJoins = { value: new THREE.Vector2(joins.from, joins.to) };
    }
    shader.vertexShader = 'varying vec3 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;');
    townLight(shader, true);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vLand;${joins ? ' uniform vec3 ringGreen; uniform vec2 ringJoins;' : ''}\n${LAWN_TINT}\n${TURF}\n${strewn ? LITTER : ''}\n${STONE}\n${snowy ? SNOW : ''}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (${place}.x > .001) {
          ${frays ? `// Beside a ring of sand, snow or lava the lawn ends in tongues and tufts, not along a line.
          vec2 rim = vLand.xz; float reach = 17.32 + 1.5 * smoothstep(.36, .64, texture2D(townNoise, rim * .055).r * .7 + texture2D(townNoise, rim * .21).g * .3) + .42 * (turfAt(rim).r - .5);
          float worn = length(rim) - reach; if (worn > 0.) discard;
          diffuseColor.rgb *= 1. - .34 * smoothstep(-.16, 0., worn);` : ''}
          ${joins ? 'diffuseColor.rgb = mix(diffuseColor.rgb, ringGreen * 1.22, smoothstep(ringJoins.x, ringJoins.y, length(vLand.xz)));' : ''}
          ${snowy
    ? `diffuseColor.rgb = drifted(diffuseColor.rgb, vLand.xz);`
    : `diffuseColor.rgb = grow(diffuseColor.rgb * lawnTint(vLand.xz), vLand.xz);
          ${strewn ? 'diffuseColor.rgb = strewn(diffuseColor.rgb, vLand.xz);' : ''}`}
        } else {
          diffuseColor.rgb *= stone(vLand);
        }`);

    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = chipped(normal);
        ${snowy ? 'normal = leaning(normal, snowLean);' : ''}`);
    // The sky and the clouds below light the rock that no sun reaches.
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (${place}.x < .001) reflectedLight.indirectDiffuse += diffuseColor.rgb * townRim * (.55 + .45 * smoothstep(-2., -9., vLand.y));`);
  };
  material.customProgramCacheKey = () => `land-${snowy}-${!map}-${!!joins}-${!!strewn}-${frays}`;
  return material;
}

/**
 * The ring of land without a theme: the greens of its model become the lawn of the season, paths and rock stay as they are.
 * `covered`: where the next ring begins, if there is one. The edge goes down under it by a hair, so that
 * the two lawns meet with no lip: any lower and the lip of the next ring looks out. */
export function ringLawnMaterial(season: SeasonTheme, side: THREE.Side, covered = 1e4) {
  const material = makePaint({ side });
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.townTurf = { value: turfTexture() };
    shader.uniforms.townRock = { value: rockTexture() };
    if (season === 'yuki') shader.uniforms.townRelief = { value: reliefTexture('snow') };
    shader.uniforms.ringGreen = { value: new THREE.Color(RING_GREEN[season]) };
    shader.uniforms.ringCovered = { value: covered };
    if (season !== 'yuki') litterFor(shader, season, 0);
    shader.vertexShader = 'varying vec3 vLand; uniform float ringCovered;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLand = position;
      transformed.y -= .068 * smoothstep(ringCovered, ringCovered + .5, length(position.xz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vLand; uniform vec3 ringGreen;\n${LAWN_TINT}\n${TURF}\n${season === 'yuki' ? '' : LITTER}\n${STONE}\n${season === 'yuki' ? SNOW : ''}\nvoid main() {`)
      .replace('diffuseColor.rgb *= vPaint.rgb;', `
        float under = 1. - step(-.12, vLand.y);
        // Moss on the rock stays moss, the grass that hangs over the edge is lawn.
        float meadow = smoothstep(mix(.02, .05, under), mix(.07, .10, under), vPaint.g - max(vPaint.r, vPaint.b));
        // The blades of the edge lean over the path, uneven.
        meadow = clamp(meadow + (meadow * (1. - meadow)) * 4. * (turfAt(vLand.xz).r - .5) * (1. - under), 0., 1.);
        vec3 lawn = grow(ringGreen * (vPaint.g / .42) * lawnTint(vLand.xz), vLand.xz);
        ${season === 'yuki' ? '' : 'lawn = strewn(lawn, vLand.xz);'}
        float earth = (1. - under) * smoothstep(.17, .25, vPaint.r - vPaint.b);
        vec3 land = mix(vPaint.rgb * mix(stone(vLand), earthAt(vLand.xz), earth), lawn, meadow);
        ${season === 'yuki' ? `// The same snow as the island; trodden on the paths, thin on the stones, frost on the grass that hangs.
        vec3 white = drifted(ringGreen * 1.22, vLand.xz);
        float flatly = smoothstep(.45, .85, (vec4(normalize(vNormal), 0.) * viewMatrix).y), ground = max(meadow, earth);
        stoneLean *= 1. - flatly * .8;
        snowLean *= flatly * meadow * (1. - under);
        land = mix(land, white * mix(vec3(1.), vec3(.90, .89, .90) * (.94 + .12 * texture2D(townNoise, vLand.xz * .9).g), earth), max(max(ground * (1. - under), flatly * mix(.55 + .4 * texture2D(townNoise, vLand.xz * .6).r, 1., ground)), meadow * .6));` : ''}
        diffuseColor.rgb *= land;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = chipped(normal);${season === 'yuki' ? ' normal = leaning(normal, snowLean);' : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * townRim * under * (.55 + .45 * smoothstep(-2., -9., vLand.y));`);
  };
  material.customProgramCacheKey = () => `ring-lawn${season === 'yuki' ? '-snow' : ''}`;
  return material;
}
