import * as THREE from 'three';
import { seeded } from './voxel';

/**
 * What the light of the town adds to the plain light of three.js, for every material that asks for it with `townLight(shader)`:
 * lanterns and windows that really brighten what stands around them, a soft darkening where things touch the ground,
 * the shadows of the clouds that pass, a thin edge of sky around shapes, and the sky mirrored in gold, lacquer and glaze. No passes and no extra draw calls: one
 * picture of the lamps seen from above and one of noise, read in the same shader.
 *
 * It is on only while an island is being drawn (`lightTown`): the same materials are used in rooms and portraits.
 */
export const blankLamps = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blankLamps.needsUpdate = true;

export const town = {
  townOn: { value: 0 },
  townLamps: { value: blankLamps as THREE.Texture },
  /** Half the width of the ground the picture of the lamps covers. */
  townReach: { value: 20 },
  townDusk: { value: 0 },
  townNoise: { value: null as THREE.Texture | null },
  /** Where the clouds are now, and how dark their shadow is. */
  townDrift: { value: new THREE.Vector2() },
  townClouds: { value: 0 },
  /** Rain: what looks up is dark and shiny, 0 to 1. */
  townWet: { value: 0 },
  townRim: { value: new THREE.Color('#ffffff') },
  /** Seconds of the rings of the rain. */
  townTime: { value: 0 },
  /** Where the sun is, its colour in the air (as the screen shows it), and how much of it hangs there: a low sun fills the distance. */
  townSunAt: { value: new THREE.Vector3(0, 1, 0) },
  townSunAir: { value: new THREE.Color('#ffd9a0') },
  townHaze: { value: 0 },
  /** What shiny things see around them: the top of the sky, its edge, and the island below. */
  townZenith: { value: new THREE.Color('#3f8fe0') },
  townHorizon: { value: new THREE.Color('#cfe8f8') },
  townBelow: { value: new THREE.Color('#5a7a48') },
};

let noise: THREE.DataTexture | undefined;
/** Soft noise that repeats without a seam: wide shapes in red, medium in green, grain in blue, plain chance in alpha. */
export function noiseTexture(): THREE.DataTexture {
  if (noise) return noise;
  const size = 128;
  const random = seeded('town-noise');
  const layer = (cells: number) => {
    const grid = Float32Array.from({ length: cells * cells }, random);
    return (x: number, y: number) => {
      const u = (x / size) * cells, v = (y / size) * cells;
      const i = Math.floor(u), j = Math.floor(v);
      const s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j));
      const at = (a: number, b: number) => grid[((b + cells) % cells) * cells + ((a + cells) % cells)]!;
      return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
    };
  };
  const [a, b, c, d, e] = [layer(4), layer(9), layer(19), layer(41), layer(64)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4;
    data[k] = 255 * (a(x, y) * .6 + b(x, y) * .28 + c(x, y) * .12);
    data[k + 1] = 255 * (c(x, y) * .62 + d(x, y) * .38);
    data[k + 2] = 255 * (e(x, y) * .7 + d(x, y) * .3);
    data[k + 3] = 255 * random();
  }
  noise = new THREE.DataTexture(data, size, size);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}

const HEAD = `
  uniform float townOn, townReach, townDusk, townClouds, townWet; uniform sampler2D townLamps, townNoise;
  uniform vec2 townDrift; uniform vec3 townRim, townZenith, townHorizon, townBelow, townSunAt, townSunAir;
  uniform float townTime, townHaze;
  float townChance(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // Drops that fall on wet ground: a ring that opens and dies in every square, each time in another place.
  float townDrops(vec2 at) {
    vec2 cell = floor(at); float when = townTime * 1.25 + townChance(cell) * 7., turn = floor(when), life = fract(when);
    vec2 spot = .28 + .44 * vec2(townChance(cell + turn * 1.7), townChance(cell - turn * 2.3 + 9.));
    float off = length(at - cell - spot) - life * .30;
    return (1. - smoothstep(.012, .06, abs(off))) * (1. - life) * smoothstep(0., .08, life);
  }
`;
/**
 * What gold, lacquer and glaze mirror where there is no town around them (shop, wardrobe, rooms, the pagoda) and on what the
 * spirits wear: the sky and the floor of the scene, with a window of soft light on the side of the sun. It is made of the lights
 * that are really there, so in a dark place it is dark.
 */
export const STUDIO = /* glsl */ `
vec3 studioGloss(vec3 n, vec3 toEye, vec3 tone, float rough, float metal) {
  vec3 back = reflect(-toEye, n), look = (vec4(back, 0.) * viewMatrix).xyz;
  float polish = 1. - rough, soft = mix(.8, .06, polish);
  vec3 sky = ambientLightColor, floor_ = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    sky += hemisphereLights[0].skyColor; floor_ += hemisphereLights[0].groundColor;
  #endif
  // Dark floor, bright horizon, a calmer sky: the bands that make metal look like metal.
  float up = smoothstep(-soft, soft, look.y + .04);
  vec3 seen = mix(floor_ * mix(.55, .26, polish), sky * mix(1.28, .74, smoothstep(.0, .9, look.y)), up);
  #if NUM_DIR_LIGHTS > 0
    vec3 sun = directionalLights[0].direction, across = normalize(cross(sun, vec3(.17, .98, .05)));
    vec2 pane = vec2(dot(back, across), dot(back, cross(across, sun)));
    float ahead = smoothstep(.0, .3, dot(back, sun)), edge = mix(.42, .07, polish);
    float window = (1. - smoothstep(.36 - edge, .36 + edge, abs(pane.x))) * (1. - smoothstep(.30 - edge, .30 + edge, abs(pane.y))) * ahead;
    seen += directionalLights[0].color * window * mix(.35, 1.05, polish);
  #endif
  // Metal takes from the sky the light, not the blue.
  seen = mix(seen, vec3(dot(seen, vec3(.3, .5, .2))) * vec3(1.07, 1., .91), .7 * metal) * RECIPROCAL_PI;
  vec3 gloss = tone + (max(vec3(polish), tone) - tone) * pow(1. - saturate(dot(n, toEye)), 5.);
  return seen * gloss * mix(polish * polish, 1.75, metal);
}
`;
/** Before the light: what the rain falls on gets darker and smoother. Roofs, stones and planks, hardly what stands upright. */
const WET = `
  float townSoaked = 0., townPuddle = 0.;
  if (townOn > .5 && townWet > .01) {
    vec3 townStands = cameraPosition - vViewPosition * mat3(viewMatrix);
    townSoaked = townWet * smoothstep(.30, .95, dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz));
    townPuddle = townSoaked * smoothstep(.50, .66, texture2D(townNoise, townStands.xz * .085).g);
    diffuseColor.rgb *= 1. - .20 * townSoaked - .14 * townPuddle;
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .30), .75 * townSoaked);
  }
`;
const BODY = `
  if (townOn > .5) {
    vec3 townAt = cameraPosition - vViewPosition * mat3(viewMatrix);
    float cloudy = smoothstep(.50, .66, texture2D(townNoise, townAt.xz * .0125 + townDrift).r);
    reflectedLight.directDiffuse *= 1. - townClouds * cloudy;
    #ifndef TOWN_GROUND
      float townFoot = townAt.y < -.03 ? 1. : smoothstep(-.12, .85, townAt.y);
      reflectedLight.indirectDiffuse *= mix(.58, 1., townFoot);
      reflectedLight.directDiffuse *= mix(.84, 1., townFoot);
      vec3 townUp = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      float townEdge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.) * (.55 + .45 * dot(normal, townUp));
      reflectedLight.indirectDiffuse += townRim * townEdge * (.25 + .75 * diffuseColor.rgb);
      // The sky, some clouds and the ground in what shines: sharp when polished, one soft light when rough. Without it gold is brown clay.
      float townPolish = 1. - material.roughness, townFace = saturate(dot(normal, normalize(vViewPosition)));
      vec3 townBack = reflect(-normalize(vViewPosition), normal), townLook = (vec4(townBack, 0.) * viewMatrix).xyz;
      float townSoft = mix(.75, .05, townPolish * townPolish);
      float townPuff = smoothstep(.46, .62, texture2D(townNoise, townLook.xz / (abs(townLook.y) + .55) * .16 + townDrift).g) * townPolish;
      vec3 townSeen = mix(townHorizon, townZenith, smoothstep(-.1, 1., townLook.y));
      townSeen = mix(townSeen, townHorizon * 1.25, townPuff * .4);
      townSeen = mix(townBelow, townSeen, smoothstep(-townSoft, townSoft, townLook.y + .06));
      #if NUM_DIR_LIGHTS > 0
        // The bright part of the sky around the sun.
        townSeen += directionalLights[0].color * pow(saturate(dot(townBack, directionalLights[0].direction)), mix(3., 14., townPolish)) * .34 * townPolish;
      #endif
      // Metal keeps its own colour: of the sky it takes more the light than the blue.
      townSeen = mix(townSeen, vec3(dot(townSeen, vec3(.3, .5, .2))) * vec3(1.12, 1., .86) * 1.75, .72 * metalnessFactor);
      vec3 townGloss = material.specularColorBlended + (max(vec3(townPolish), material.specularColorBlended) - material.specularColorBlended) * pow(1. - townFace, 5.);
      reflectedLight.indirectSpecular += townSeen * townGloss * mix(townPolish * townPolish, 1., metalnessFactor) * mix(.7, 1., townFoot);
    #endif
    #ifdef TOWN_GROUND
      // Thin water on the ground: the sky lies in it when it is seen from low down.
      float townGraze = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
      reflectedLight.indirectSpecular += townHorizon * (townSoaked * (.01 + .10 * townGraze) + townPuddle * (.015 + .26 * townGraze));
      float townFar = length(vViewPosition);
      if (townSoaked > .05 && townFar < 24.) {
        float townRings = townDrops(townAt.xz * 2.3) + townDrops(townAt.zx * 3.1 + 5.3);
        reflectedLight.indirectSpecular += townHorizon * townRings * townSoaked * (.16 + .34 * townPuddle) * (1. - smoothstep(11., 24., townFar));
      }
      // Snow in the sun: here and there a crystal turned the right way, another one at every step.
      float townWhite = smoothstep(.40, .62, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
      if (townWhite > .01 && townFar < 22.) {
        vec2 townGrain = townAt.xz * 21.; vec3 townStep = normalize(vViewPosition);
        float townLuck = townChance(floor(townGrain));
        float townGlint = pow(.5 + .5 * sin(townLuck * 190. + dot(townStep, vec3(31., 23., 17.))), 26.) * step(.80, fract(townLuck * 57.));
        townGlint *= 1. - smoothstep(.10, .34, length(fract(townGrain) - .5));
        reflectedLight.directSpecular += reflectedLight.directDiffuse * townGlint * townWhite * 2.6 * (1. - smoothstep(7., 22., townFar));
      }
    #endif
    if (townDusk > .01) {
      vec2 townSpot = townAt.xz / townReach * .5 + .5;
      vec3 lamp = texture2D(townLamps, vec2(townSpot.x, 1. - townSpot.y)).rgb;
      // What is upright catches less than the ground: it is lit from one side only.
      #ifdef TOWN_GROUND
        // Snow already gives back all the light it gets: a lamp must not burn it to a white hole.
        lamp *= townDusk * .43 * (1. - .35 * smoothstep(.1, .6, townAt.y)) * (1. - .42 * townWhite);
      #else
        lamp *= townDusk * .43 * exp(-max(0., townAt.y - .7) * .6) * step(-.4, townAt.y);
      #endif
      reflectedLight.indirectDiffuse += lamp * (diffuseColor.rgb * .82 + vec3(.05, .032, .022));
    }
  }
  #ifndef TOWN_GROUND
  else if (metalnessFactor > .05 || material.roughness < .62) reflectedLight.indirectSpecular += studioGloss(normal, normalize(vViewPosition), material.specularColorBlended, material.roughness, metalnessFactor);
  #endif
`;

/** The air between the eye and things: warm towards a low sun, and white under the island, where the rock goes down into the clouds. */
const AIR = `
  #if defined(USE_FOG) && defined(FOG_EXP2)
    if (townOn > .5) {
      vec3 townWay = -vViewPosition * mat3(viewMatrix);
      float townLong = length(townWay), townSide = max(0., dot(townWay / max(.001, townLong), townSunAt));
      float townGold = townHaze * townSide * townSide * townSide;
      float townThick = fogDensity * townLong * (1. + 1.5 * townGold);
      float townVeil = 1. - exp(-townThick * townThick);
      townVeil += (1. - townVeil) * .46 * smoothstep(-2.5, -17., cameraPosition.y + townWay.y) * smoothstep(8., 34., townLong);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, townSunAir, min(1., townGold * .85)), townVeil);
    } else {
      #include <fog_fragment>
    }
  #else
    #include <fog_fragment>
  #endif
`;

/** Adds the light of the town to a MeshStandardMaterial. `ground`: the land itself, that touches nothing below. */
export function townLight(shader: THREE.WebGLProgramParametersWithUniforms, ground = false) {
  town.townNoise.value ??= noiseTexture();
  Object.assign(shader.uniforms, town);
  shader.fragmentShader = (ground ? '#define TOWN_GROUND\n' : '') + HEAD + shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${ground ? '' : STUDIO}`)
    .replace('#include <lights_physical_fragment>', `${WET}\n#include <lights_physical_fragment>`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${BODY}`)
    .replace('#include <fog_fragment>', AIR);
}

export interface Lamp { x: number; z: number; r: number; power: number; color?: string }

/** The lamps seen from above, as wide as the island. */
export function lampPicture(lamps: readonly Lamp[], reach: number): THREE.CanvasTexture {
  const size = reach > 25 ? 512 : 320;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  const unit = size / (2 * reach);
  for (const { x, z, r, power, color = '#ffba86' } of lamps) {
    const u = (x + reach) * unit, v = (z + reach) * unit, wide = r * unit;
    const glow = ctx.createRadialGradient(u, v, 0, u, v, wide);
    glow.addColorStop(0, color);
    glow.addColorStop(.28, color + 'b0');
    glow.addColorStop(.62, color + '40');
    glow.addColorStop(1, color + '00');
    ctx.globalAlpha = Math.min(1, power);
    ctx.fillStyle = glow;
    ctx.fillRect(u - wide, v - wide, wide * 2, wide * 2);
  }
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  return picture;
}
