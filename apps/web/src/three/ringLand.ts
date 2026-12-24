import * as THREE from 'three';
import { mistTexture } from './voxel';
import { RINGS, type RingTheme } from '@towncoded/shared';
import { RELIEF, reliefTexture, rockTexture } from './groundRelief';
import { noiseTexture, townLight } from './townLight';
import { handGrain } from './handGrain';
import { cutOut, LEAF_CUT, leafAside } from './leafAtlas';

/** The clock, the dark and the snow, shared by everything drawn on the themed rings. */
export const ringAir = { time: { value: 0 }, night: { value: 0 }, snow: { value: 0 } };

const NOISE = `
  float ringHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float ringNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(ringHash(i), ringHash(i + vec2(1., 0.)), f.x), mix(ringHash(i + vec2(0., 1.)), ringHash(i + 1.), f.x), f.y);
  }
  /* Small oval marks thrown on the ground: fallen leaves, shells, grains. */
  float ringFleck(vec2 p, float size, float many) {
    vec2 i = floor(p), f = fract(p) - .5;
    float a = ringHash(i + 7.3) * 6.28;
    vec2 at = (vec2(ringHash(i + 1.7), ringHash(i + 4.1)) - .5) * .55;
    f = mat2(cos(a), sin(a), -sin(a), cos(a)) * (f - at);
    return step(1. - many, ringHash(i)) * (1. - smoothstep(size * .7, size, length(f * vec2(1., 2.1))));
  }
  /* Distance from the nearest crack between plates of rock, and a number for the plate. */
  vec2 ringPlates(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 to = vec2(0.); float near = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(float(x), float(y));
      vec2 d = c + .12 + .76 * vec2(ringHash(i + c), ringHash(i + c + 19.7)) - f;
      float l = dot(d, d);
      if (l < near) { near = l; to = d; id = ringHash(i + c + 3.1); }
    }
    float edge = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(float(x), float(y));
      vec2 d = c + .12 + .76 * vec2(ringHash(i + c), ringHash(i + c + 19.7)) - f;
      vec2 e = d - to;
      if (dot(e, e) > .0001) edge = min(edge, dot(.5 * (to + d), normalize(e)));
    }
    return vec2(edge, id);
  }
`;

/** `ground`: open land. `lot`: 1 on a lot. `way`: 1 on the lane. `flat`: 1 on top, 0 on the cliff. Colours are linear. */
const LAND: Record<RingTheme, string> = {
  bamboo: `
    float grain = ringNoise(p * 17.) * .6 + ringNoise(p * 41.) * .4;
    vec3 moss = mix(vec3(.062, .150, .034), vec3(.165, .285, .060), smoothstep(.15, .85, wide * .7 + fine * .3));
    moss = mix(moss, vec3(.27, .40, .10), smoothstep(.45, 1., grain) * .5);
    moss *= .80 + .32 * grain;
    moss = mix(moss, vec3(.17, .29, .085), lot * .6);
    float litter = max(ringFleck(p * 3.1, .2, .42), ringFleck(p * 4.3 + 31., .19, .3));
    moss = mix(moss, mix(vec3(.55, .47, .14), vec3(.42, .27, .1), ringHash(floor(p * 3.1))), litter * (.85 - lot * .55));
    vec3 trail = mix(vec3(.30, .26, .17), vec3(.45, .40, .28), fine);
    trail = mix(trail, moss, smoothstep(.35, .72, wide * .6 + fine * .3) * .65);
    land = mix(moss, trail, way);
    float hang = smoothstep(-1.1 - 2.6 * ringNoise(vec2(turn * 34., 1.)), -.05, vRingAt.y);
    cliff = mix(mix(vec3(.13, .10, .078), vec3(.21, .165, .12), fine), vec3(.075, .175, .04), hang * .92);
  `,
  snow: `
    float blown = sin((p.x * .8 + p.y * .55) * 2.6 + wide * 9. + fine * 1.3) * .5 + .5;
    vec3 carve = carved(p);
    lean = carve.xy * (1. - way * .6) * (1. - lot * .35) * 1.5;
    land = mix(vec3(.52, .70, .92), vec3(.86, .90, .95), smoothstep(.0, .75, wide * .55 + blown * .2 + carve.z * .45));
    land = mix(land, vec3(.80, .86, .93), lot * .4);
    land *= .76 + .30 * carve.z;
    vec3 trodden = mix(vec3(.40, .47, .58), vec3(.60, .67, .77), fine);
    land = mix(land, trodden, way * .85);
    vec2 cell = floor(p * 9.), dot2 = fract(p * 9.) - .5;
    float frost = ringHash(cell);
    shine += vec3(.7, .88, 1.) * step(.86, frost) * (1. - smoothstep(.03, .10, length(dot2))) * max(0., .3 + .7 * sin(ringTime * 1.7 + frost * 900.)) * (1. - ringNight * .5);
    float ice = ringNoise(vec2(turn * 46., vRingAt.y * .55)) * .6 + ringNoise(vec2(turn * 120., vRingAt.y * .3)) * .4;
    cliff = mix(vec3(.10, .23, .42), vec3(.58, .78, .93), smoothstep(.28, .72, ice + smoothstep(-1.4, 0., vRingAt.y) * .5));
  `,
  volcano: `
    vec2 plate = ringPlates(p * .86 + ringNoise(p * 1.6) * .32);
    vec2 crack = ringPlates(p * .43 + vec2(3.7, 8.1) + vec2(ringNoise(p * 1.5), ringNoise(p * 1.5 + 9.)) * .34 + (fine - .5) * .035);
    land = mix(vec3(.022, .019, .025), vec3(.085, .070, .078), plate.y * .65 + fine * .4);
    land *= .45 + .55 * smoothstep(.0, .085, plate.x);
    land = mix(land, vec3(.17, .135, .14), smoothstep(.62, .9, wide) * .5);
    land = mix(land, mix(vec3(.105, .088, .094), vec3(.155, .13, .135), fine), lot * .85);
    land = mix(land, mix(vec3(.16, .135, .135), vec3(.27, .235, .23), fine), way * .9);
    float open = (1. - lot) * (1. - way) * smoothstep(.40, .62, wide + .12 * sin(turn * 9.));
    float beat = .72 + .28 * sin(ringTime * .7 + wide * 14. + p.x * .5);
    float vein = 1. - smoothstep(.0, .022 + .034 * open, crack.x);
    float warm = 1. - smoothstep(.0, .30, crack.x);
    shine += (vec3(1.25, .24, .025) * vein * 1.5 + vec3(.8, .55, .12) * vein * vein * .5 + vec3(.42, .045, .008) * warm * warm * .55) * open * beat * (.95 + ringNight * .5);
    /* The crust: small plates that lifted while they cooled, with ash in between. */
    vec3 crust = texture2D(townRock, p * .22).rgb - .5, chips = texture2D(townRock, mat2(.8, .6, -.6, .8) * p * .61 + .3).rgb - .5;
    lean = (crust.xy + chips.xy * .6) * 2.2 * (1. - way * .55);
    land *= 1. + (crust.z * 1.1 + chips.z * .8) * (1. - way * .4);
    land *= 1. - vein * open;
    /* Lava runs down the cliff in thin threads that thicken and thin out. */
    float thread = turn * 26. + .22 * sin(vRingAt.y * 1.7 + turn * 40.) + .1 * sin(vRingAt.y * 4.3);
    float lane = floor(thread), across = abs(fract(thread) - .5);
    float reach = 1.2 + 5. * ringHash(vec2(lane, 2.));
    float broad = (.05 + .10 * ringNoise(vec2(lane * 7., vRingAt.y * 1.1 + ringTime * .35))) * smoothstep(-reach, -reach * .3, vRingAt.y);
    float run = step(.42, ringHash(vec2(lane, 5.))) * (1. - smoothstep(broad * .5, broad + .02, across)) * step(.02, broad);
    float halo = step(.42, ringHash(vec2(lane, 5.))) * (1. - smoothstep(0., .34, across)) * smoothstep(-reach, -reach * .3, vRingAt.y);
    cliff = mix(vec3(.026, .021, .028), vec3(.085, .067, .072), ringNoise(vec2(turn * 60., vRingAt.y * 1.6)));
    glowCliff = (vec3(1.5, .34, .035) * run + vec3(.20, .022, .004) * halo) * (1. + ringNight * .3);
  `,
  sea: `
    float ridge = sin(length(p) * 8.5 + wide * 8. + sin(turn * 26.) * 1.6 + fine * 1.4);
    land = mix(vec3(.70, .475, .235), vec3(.92, .71, .41), wide * .55 + fine * .45);
    vec3 carve = carved(p);
    lean = carve.xy * (1. - way * .7) * (1. - lot * .25) * 1.15;
    land *= .82 + .30 * carve.z;
    land *= .97 + .035 * smoothstep(-.4, .9, ridge) * (1. - lot * .7);
    land = mix(land, vec3(.90, .71, .45), lot * .5);
    land = mix(land, vec3(.93, .82, .70), ringFleck(p * 4.4, .17, .15) * .9);
    land = mix(land, vec3(.56, .30, .23), ringFleck(p * 3.6 + 17., .12, .08) * .7);
    float shore = smoothstep(ringSize.y - 2.05 - wide * .5, ringSize.y - 1.25, length(p));
    land = mix(land, vec3(.30, .205, .115), shore * .8);
    land = mix(land, mix(vec3(.66, .57, .45), vec3(.88, .81, .68), fine), way * .85);
    float beds = sin(vRingAt.y * 5.2 + ringNoise(vec2(turn * 22., vRingAt.y)) * 3.);
    cliff = mix(vec3(.36, .235, .135), vec3(.66, .475, .29), beds * .3 + .5);
    cliff = mix(cliff, vec3(.10, .30, .30), smoothstep(.45, .8, ringNoise(vec2(turn * 70., vRingAt.y * .5))) * .55);
  `,
};
/** The little trees that belong to the model of the ring. */
const TREES: Record<RingTheme, string> = {
  bamboo: 'mix(vec3(.05, .14, .035), vec3(.24, .38, .08), k)',
  snow: 'mix(vec3(.10, .25, .24), vec3(.88, .93, .98), smoothstep(-.1, .55, vRingUp))',
  volcano: 'mix(vec3(.28, .022, .022), vec3(.86, .20, .05), k)',
  sea: 'mix(vec3(.06, .19, .10), vec3(.30, .48, .16), k)',
};

/** The land of a ring painted with its theme: same mesh, another skin. `ring` counts from 0. If it is not the `last` its rim ends uneven on the next one. */
export function ringLandMaterial(theme: RingTheme, ring: number, last = true): THREE.MeshStandardMaterial {
  const at = RINGS[ring]!;
  const material = new THREE.MeshStandardMaterial({ roughness: theme === 'snow' ? 0.8 : 0.93, metalness: 0 });
  const vec = (x: number, y: number) => `vec2(${x.toFixed(3)}, ${y.toFixed(3)})`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { ringTime: ringAir.time, ringNight: ringAir.night, ringSnow: ringAir.snow });
    if (theme === 'volcano') shader.uniforms.townRock = { value: rockTexture() };
    else if (theme !== 'bamboo') shader.uniforms.townRelief = { value: reliefTexture(theme === 'snow' ? 'snow' : 'sand') };
    // `paint`: the colours of the model, as painted() leaves them.
    shader.vertexShader = 'attribute vec4 paint; varying vec3 vRingAt, vBaked; varying float vRingUp;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvRingAt = transformed; vBaked = paint.rgb; vRingUp = normalize(objectNormal).y;',
    );
    shader.fragmentShader = `uniform float ringTime, ringNight, ringSnow; varying vec3 vRingAt, vBaked; varying float vRingUp;
      const vec2 ringSize = ${vec(at.radius, at.outer)}; vec3 ringShine; vec2 ringLean;
      ${theme === 'volcano' ? 'uniform sampler2D townRock;' : theme === 'bamboo' ? '' : RELIEF}
      ${NOISE}\n` + shader.fragmentShader.replace('#include <color_fragment>', `
      vec3 baked = vBaked;
      vec2 p = vRingAt.xz;
      float away = length(p), turn = atan(p.y, p.x);
      float wide = ringNoise(p * .34) * .62 + ringNoise(p * .93 + 11.) * .38, fine = ringNoise(p * 4.6);
      float part = ${((at.step * Math.PI) / 180).toFixed(5)};
      float side = (mod(turn - ${((15 * Math.PI) / 180).toFixed(5)} + part * .5, part) - part * .5) * away;
      float lot = 1. - smoothstep(2.35, 3.05, max(abs(side), abs(away - ringSize.x)) + (fine - .5) * .3);
      float way = 1. - smoothstep(.56, .80, abs(away - ${at.lane.toFixed(2)}) + (fine - .5) * .16);
      float flatTop = smoothstep(.62, .93, vRingUp);
      vec3 land, cliff, shine = vec3(0.), glowCliff = vec3(0.);
      vec2 lean = vec2(0.);
      ${last ? '' : `if (away > ${(at.outer - .95).toFixed(2)} + .85 * smoothstep(.25, .75, wide) + .22 * (fine - .5)) discard;`}
      ${LAND[theme]}
      vec3 snowfall = mix(vec3(.62, .73, .86), vec3(.88, .92, .96), wide);
      land = mix(land, snowfall, ringSnow * ${theme === 'volcano' ? '.16' : theme === 'snow' ? '.3' : '.72'} * (1. - way * .6));
      /* Slabs at the corners of the lots and little trees keep their shape. */
      float above = vRingAt.y - (${at.y.toFixed(3)});
      float k = clamp(baked.g * 1.9, 0., 1.);
      vec3 skin = mix(cliff, land, flatTop);
      if (above > .2) skin = baked.r > baked.g * 1.5 ? baked : ${TREES[theme]};
      else if (above > .02) skin = mix(baked * ${theme === 'volcano' ? '.55' : '1.'}, land, .25);
      if (above > .02) { shine = vec3(0.); glowCliff = vec3(0.); }
      diffuseColor.rgb = skin * (.86 + .28 * clamp(dot(baked, vec3(.33)) * 2.6, 0., 1.));
      ringLean = above > .02 ? vec2(0.) : lean * flatTop * (1. - ringSnow * .5);
      ringShine = shine * flatTop + glowCliff * (1. - flatTop);
    `).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ringShine;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal - (viewMatrix * vec4(ringLean.x, 0., ringLean.y, 0.)).xyz);`);
    townLight(shader, true);
  };
  material.customProgramCacheKey = () => `ring-land:${theme}:${ring}:${last}`;
  return material;
}

let clay: THREE.MeshStandardMaterial | null = null;
/** One material for every tree, stone and lamp of the themed rings (never dispose it). */
export function ringClay(): THREE.MeshStandardMaterial {
  if (clay) return clay;
  clay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: THREE.DoubleSide });
  cutOut(clay);
  clay.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { ringTime: ringAir.time, ringNight: ringAir.night, ringSnow: ringAir.snow, leafAside });
    shader.vertexShader = 'attribute vec2 fx; uniform float ringTime; varying float vFx, vUp;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vFx = fx.x; vUp = objectNormal.y;
      float gust = .62 + .38 * sin(ringTime * .37 + position.x * .11 + position.z * .07);
      vec2 wind = vec2(sin(ringTime * 1.25 + position.x * .55 + position.z * .3), cos(ringTime * .95 + position.z * .6)) * gust;
      wind += .22 * vec2(sin(ringTime * 4.1 + position.y * 3. + position.x * 5.), cos(ringTime * 3.7 + position.y * 2.6 + position.z * 5.));
      transformed.xz += wind * fx.y;
    `);
    shader.fragmentShader = 'uniform float ringNight, ringSnow, leafAside; varying float vFx, vUp;\n' + shader.fragmentShader
      // Leaves are cut out of their picture; everything else stands on its full square.
      .replace('#include <alphamap_fragment>', LEAF_CUT)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .89, .94), ringSnow * .85 * smoothstep(.42, .85, vUp) * step(vFx, .3));
        float lamp = min(vFx, 1.) * smoothstep(.12, .8, ringNight), fire = max(0., vFx - 1.);
        diffuseColor.rgb *= 1. - .6 * max(lamp, fire);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n// Light that bounces under crowns and roofs.\ntotalEmissiveRadiance += diffuseColor.rgb * .17 * (1. - ringNight * .75) * (1.15 - vUp * .5);\n// What shines keeps its faces.\ntotalEmissiveRadiance += vColor.rgb * (lamp * (.72 + .55 * dot(normal, vec3(-.30, .78, .55))) + fire * (1.35 + ringNight * .5));')
      // Thin leaves are lit alike on both sides.
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    handGrain(shader);
    townLight(shader);
  };
  clay.customProgramCacheKey = () => 'ring-clay';
  return clay;
}

let water: THREE.MeshStandardMaterial | null = null;
/** Pools and surf. `wave.x`: 0 in the middle, 1 at the edge. `wave.y`: 0 sea, 1 ice, 2 hot spring, 3 stone bowl, 4 surf, 5 the sea that falls off the island. */
export function ringWater(): THREE.MeshStandardMaterial {
  if (water) return water;
  water = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.02, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { ringTime: ringAir.time, ringNight: ringAir.night });
    shader.vertexShader = 'attribute vec2 wave; varying vec2 vWave; varying vec3 vPool;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvWave = wave; vPool = position;',
    );
    shader.fragmentShader = `uniform float ringTime, ringNight; varying vec2 vWave; varying vec3 vPool; vec3 poolShine;\n${NOISE}` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec2 p = vPool.xz;
        float e = vWave.x, kind = floor(vWave.y + .5), t = ringTime;
        float slow = ringNoise(p * 1.3 + vec2(t * .16, -t * .11));
        /* The net of light on the bottom of shallow water. */
        vec2 w = p * 2.3 + .55 * vec2(sin(p.y * 2.1 + t * .8), cos(p.x * 2.3 - t * .7));
        float net = pow(1. - abs(sin(w.x + slow * 2.6) * cos(w.y - slow * 2.2)), 7.);
        vec3 tone; float alpha = 1.;
        poolShine = vec3(0.);
        if (kind < .5) {
          float deep = 1. - smoothstep(.15, .95, e + (slow - .5) * .16);
          tone = mix(vec3(.32, .78, .66), vec3(.012, .33, .42), deep);
          tone += net * vec3(.22, .36, .30) * (.35 + .65 * deep);
          float line = .885 + .035 * sin(t * .9 + p.x * 1.3) + (slow - .5) * .05;
          float foam = smoothstep(line - .055, line, e) * (.55 + .45 * step(.42, ringNoise(p * 9. + t * .2)));
          tone = mix(tone, vec3(.95), foam);
          alpha = smoothstep(1., .955, e) * mix(.82, .95, max(deep, foam));
          poolShine = (vec3(.02, .55, .62) * net * .5 + vec3(.05, .85, .85) * foam * .4 + vec3(.0, .09, .12)) * ringNight;
        } else if (kind < 1.5) {
          vec2 plate = ringPlates(p * 1.05);
          tone = mix(vec3(.17, .50, .74), vec3(.52, .80, .93), plate.y * .5 + slow * .5);
          tone = mix(tone, vec3(.92, .97, 1.), (1. - smoothstep(.0, .022, plate.x)) * .8);
          tone = mix(tone, vec3(.90, .95, 1.), smoothstep(.72, .97, e + (slow - .5) * .25));
          alpha = smoothstep(1., .95, e) * .96;
          poolShine = vec3(.03, .16, .28) * ringNight;
        } else if (kind < 2.5) {
          tone = mix(vec3(.10, .56, .60), vec3(.55, .86, .80), smoothstep(.2, 1., e) * .75 + slow * .25) + net * .12;
          alpha = .95;
          poolShine = vec3(.02, .26, .27) * ringNight * (.6 + net);
        } else if (kind < 3.5) {
          tone = vec3(.05, .20, .19) + net * .2;
          alpha = .92;
        } else if (kind < 4.5) {
          float beach = .33 + .13 * sin(t * .55 + p.x * .22) + .09 * sin(t * .83 - p.y * .31) + (slow - .5) * .2;
          float deep = smoothstep(beach, 1.05, e);
          tone = mix(vec3(.36, .80, .68), vec3(.015, .36, .47), deep) + net * vec3(.2, .34, .28) * (.4 + .6 * deep);
          float lace = ringNoise(p * 6.5 + slow * 2.) * .65 + ringNoise(p * 15.) * .35;
          float first = smoothstep(beach - .02, beach + .035, e) * (1. - smoothstep(beach + .06, beach + .27, e));
          float second = exp(-pow((e - beach - .43 - .05 * sin(t * .7 + p.y)) * 12., 2.));
          float foam = clamp(first * smoothstep(.22, .5, lace) + second * smoothstep(.45, .7, lace) * .8, 0., 1.);
          foam = max(foam, smoothstep(.86, .98, e) * smoothstep(.3, .6, lace));
          tone = mix(tone, vec3(.96), foam);
          alpha = smoothstep(beach - .03, beach + .02, e) * mix(.74, .96, max(foam, deep));
          poolShine = (vec3(.05, .95, 1.) * foam * .55 + vec3(.0, .32, .40) * net * .45 + vec3(0., .07, .10)) * ringNight;
        } else {
          float turn = atan(p.y, p.x) * 60.;
          float strand = ringNoise(vec2(turn * 1.6, vPool.y * .9 + t * 2.1)) * .6 + ringNoise(vec2(turn * 4.6, vPool.y * 2. + t * 3.)) * .4;
          tone = mix(vec3(.10, .55, .62), vec3(.93, .98, .98), smoothstep(.35, .75, strand));
          alpha = (1. - smoothstep(.15, 1., e + (strand - .5) * .5)) * (.35 + .6 * strand);
          poolShine = vec3(.04, .5, .56) * ringNight * strand * .5;
        }
        diffuseColor = vec4(tone, alpha);
        if (alpha < .01) discard;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += poolShine;');
  };
  water.customProgramCacheKey = () => 'ring-water';
  return water;
}

let pools: THREE.ShaderMaterial | null = null;
/** Soft spots on the ground, all in one mesh: the shadow under things and the light around lamps, embers and lava. */
export function ringSpots(): THREE.ShaderMaterial {
  return (pools ??= new THREE.ShaderMaterial({
    uniforms: { ringNight: ringAir.night, ringTime: ringAir.time },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // `dim`: how dark the shadow is. `day`: how much of the light is there also by day.
    vertexShader: `attribute vec3 light; attribute vec2 dim; varying vec2 vAt; varying vec3 vLight; varying vec2 vDim; varying float vSeed;
      void main() { vAt = uv * 2. - 1.; vLight = light; vDim = dim; vSeed = position.x * .7 + position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float ringNight, ringTime; varying vec2 vAt; varying vec3 vLight; varying vec2 vDim; varying float vSeed;
      void main() {
        float r = length(vAt), soft = pow(max(0., 1. - r), 1.7);
        float flame = .9 + .1 * sin(ringTime * 6. + vSeed * 9.) * sin(ringTime * 3.7 + vSeed);
        float on = mix(smoothstep(.15, .85, ringNight), 1., vDim.y);
        gl_FragColor = vec4(sRGBTransferOETF(vec4(vLight, 1.)).rgb * soft * on * flame * .72, vDim.x * smoothstep(1., .25, r));
      }`,
  }));
}

let drift: THREE.ShaderMaterial | null = null;
/** Everything that floats over a ring, in one mesh. `kind.x`: 0 leaf, 1 snow, 2 firefly, 3 ember, 4 steam or smoke, 5 glint on the water. */
export function ringDrift(): THREE.ShaderMaterial {
  return (drift ??= new THREE.ShaderMaterial({
    uniforms: { ringNight: ringAir.night, ringTime: ringAir.time, mist: { value: mistTexture() }, noise: { value: noiseTexture() } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec3 origin, tone; attribute vec4 kind;
      uniform float ringTime, ringNight; varying vec2 vAt; varying vec3 vTone; varying float vAlpha, vAdd, vKind, vSeed;
      void main() {
        vSeed = kind.z;
        float k = kind.x, size = kind.y, seed = kind.z, high = kind.w, t = ringTime * (.75 + seed * .5) + seed * 60.;
        vec3 c = origin; float roll = 0., wide = 1.; vAlpha = 1.; vAdd = 0.;
        if (k < .5) {
          float y = mod(origin.y - t * .42, high);
          c = vec3(origin.x + sin(t * .7 + seed * 9.) * .8, y, origin.z + cos(t * .5 + seed * 5.) * .8);
          roll = sin(t * 1.3) * 1.4; wide = .35 + .65 * abs(cos(t * 1.1)); vAlpha = smoothstep(0., .5, y) * smoothstep(high, high - 1., y);
        } else if (k < 1.5) {
          float y = mod(origin.y - t * .62, high);
          c = vec3(origin.x + sin(t * .5 + seed * 20.) * .55, y, origin.z + cos(t * .42 + seed * 13.) * .55);
          vAlpha = smoothstep(0., .4, y) * smoothstep(high, high - 2.5, y) * .92;
        } else if (k < 2.5) {
          c += vec3(sin(t * .43) * .9, .25 * sin(t * .8 + seed * 4.), cos(t * .37 + seed) * .9);
          vAlpha = smoothstep(.35, .8, ringNight) * pow(.5 + .5 * sin(t * 1.5), 2.); vAdd = 1.;
        } else if (k < 3.5) {
          float life = fract(t * .16);
          c += vec3(sin(t * 1.1 + life * 7.) * .28 * (1. + life * 2.), life * high, cos(t * .9 + life * 6.) * .28 * (1. + life * 2.));
          size *= 1. - life * .5; vAlpha = smoothstep(0., .08, life) * (1. - life) * (.75 + .25 * sin(t * 13.)); vAdd = 1.;
        } else if (k < 4.5) {
          float life = fract(t * .075);
          c += vec3(life * life * .9 + sin(t * .4) * .12, life * high, cos(t * .33) * .16 + life * .25);
          size *= .45 + life * 1.5; roll = t * .12; vAlpha = smoothstep(0., .15, life) * pow(1. - life, 1.3) * mix(.72, .42, ringNight);
        } else if (k > 5.5) {
          // It lets see through when it is right in front of the eyes.
          c.y += high * .5; vAlpha = smoothstep(1.2, 3., length((modelViewMatrix * vec4(c, 1.)).xyz));
        } else {
          vAlpha = pow(.5 + .5 * sin(t * 1.9), 14.); size *= .5 + vAlpha * .6; c.y += size * .42; vAdd = 1.;
        }
        vec4 at = modelViewMatrix * vec4(c, 1.);
        if (k < 2.5) vAlpha *= smoothstep(1.1, 3.4, -at.z);
        vec2 q = position.xy * (k > 5.5 ? vec2(size, high) : vec2(wide, 1.) * size);
        at.xy += mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * q;
        gl_Position = projectionMatrix * at;
        vAt = position.xy * 2.; vTone = tone * (vAdd > .5 ? 1. : mix(1., .42, ringNight)); vKind = k;
      }`,
    fragmentShader: `
      uniform sampler2D mist, noise; uniform float ringTime; varying vec2 vAt; varying vec3 vTone; varying float vAlpha, vAdd, vKind, vSeed;
      void main() {
        if (vKind > 5.5) {
          // Fire: a body that narrows as it climbs, bent and torn by two winds, white where it is born.
          float y = vAt.y * .5 + .5, t = ringTime * (.9 + vSeed * .3);
          vec2 slow = texture2D(noise, vec2(vAt.x * .10 + vSeed, y * .30 - t * .55)).rg, quick = texture2D(noise, vec2(vAt.x * .26 + vSeed * 3., y * .42 - t * 1.05)).gb;
          float x = vAt.x + (slow.x - .5) * 1.5 * y + (quick.x - .5) * .5 * y;
          float body = .56 * pow(max(0., 1. - y), .62) * smoothstep(-.12, .20, y) - abs(x) + (quick.y - .5) * .62 * (.25 + y) + (slow.y - .5) * .45 * y;
          float skin = smoothstep(.0, .11, body) * smoothstep(1., .86, y), heart = smoothstep(.12, .46, body + .14 * (1. - y));
          vec3 fire = mix(mix(vec3(.93, .20, .02), vec3(1., .55, .08), smoothstep(.02, .24, body)), vec3(1., .93, .62), heart * (1. - y * .75));
          float a = skin * mix(.96, .72, y) * vAlpha;
          if (a < .01) discard;
          gl_FragColor = vec4(fire * a, a * .72);
          return;
        }
        float r = length(vAt), shape;
        float shade = 1.;
        if (vKind < .5) {
          // A leaf of bamboo: long, one half in the light, a rib in the middle.
          float bend = vAt.x - .10 * (1. - vAt.y * vAt.y), wide = .24 * (1. - vAt.y * vAt.y) * (1.15 - .45 * vAt.y);
          shape = smoothstep(.0, .05, wide - abs(bend)); shade = (bend > 0. ? 1.06 : .84) + .22 * (1. - smoothstep(.0, .035, abs(bend)));
        }
        else if (vKind < 1.5) shape = 1. - smoothstep(.35, .95, r);
        else if (vKind > 3.5 && vKind < 4.5) shape = texture2D(mist, vAt * .5 + .5).a;
        else if (vKind > 4.5) shape = max(0., 1. - r) * (exp(-abs(vAt.x) * 9.) + exp(-abs(vAt.y) * 9.));
        else shape = exp(-r * r * 6.) * .75 + 1. - smoothstep(.12, .3, r);
        float a = shape * vAlpha;
        if (a < .01) discard;
        vec3 c = sRGBTransferOETF(vec4(vTone * shade, 1.)).rgb;
        gl_FragColor = vec4(c * a, a * (1. - vAdd));
      }`,
  }));
}
