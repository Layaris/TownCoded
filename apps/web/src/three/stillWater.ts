import type { Mesh, MeshStandardMaterial } from 'three';
import { townLight } from './townLight';

/** Seconds of every still water of the island: ponds, spring, well. `PondRipples` moves it. */
export const poolTide = { value: 0 };

/** How much ice the ponds have along their stones: 1 when there is snow. Hot springs never freeze. */
export const poolIce = { value: 0 };

const WATER = `
  uniform float poolIce; uniform float poolTide; uniform vec4 poolBed; uniform float poolMilk; varying vec2 vBank; varying vec3 vPoolAt;
  float poolHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float poolNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(poolHash(i), poolHash(i + vec2(1., 0.)), f.x), mix(poolHash(i + vec2(0., 1.)), poolHash(i + 1.), f.x), f.y);
  }
  /* Pebbles of the bed: how near the rim of the nearest one, and its number. */
  vec2 poolStones(vec2 p) {
    vec2 i = floor(p), f = fract(p); float near = 9., next = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(float(x), float(y));
      vec2 d = c + .15 + .7 * vec2(poolHash(i + c), poolHash(i + c + 19.7)) - f;
      float l = dot(d, d);
      if (l < near) { next = near; near = l; id = poolHash(i + c + 3.1); } else next = min(next, l);
    }
    return vec2(sqrt(next) - sqrt(near), id);
  }
`;

/**
 * Still water seen from close: pebbles that sink into the dark, the net of light on them, a skin that bends the
 * reflection of the sky and a bright line against the stones. `milk`: 1 for a hot spring, whose bed is not seen.
 */
export function stillWater(mesh: Mesh, milk = 0) {
  const material = mesh.material as MeshStandardMaterial;
  if (material.userData.stillWater) return;
  material.userData.stillWater = true;
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox!;
  const bed = { value: [(min.x + max.x) / 2, (min.z + max.z) / 2, (max.x - min.x) / 2 || 1, (max.z - min.z) / 2 || 1] };
  material.roughness = .16;
  material.metalness = .04;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { poolTide, poolIce, poolBed: bed, poolMilk: { value: milk } });
    shader.vertexShader = 'uniform vec4 poolBed; varying vec2 vBank; varying vec3 vPoolAt;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvBank = (position.xz - poolBed.xy) / poolBed.zw; vPoolAt = (modelMatrix * vec4(position, 1.)).xyz;',
    );
    shader.fragmentShader = WATER + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 poolP = vPoolAt.xz;
        float poolT = poolTide, poolSlow = poolNoise(poolP * 2.1 + vec2(poolT * .13, -poolT * .09));
        vec2 poolSkin = .5 * vec2(cos(poolP.x * 7. + poolP.y * 3.1 + poolT * 1.1 + poolSlow * 4.), sin(poolP.y * 8.3 - poolP.x * 2.7 - poolT * .9 + poolSlow * 4.))
          + .5 * vec2(sin(poolP.y * 17. + poolT * 1.7), cos(poolP.x * 15. - poolT * 1.5));
        float poolE = length(vBank);
        /* The bed is seen lower than the skin: it slides under the eye. */
        vec3 poolEye = normalize(cameraPosition - vPoolAt);
        vec2 poolUnder = poolP - poolEye.xz / max(.35, poolEye.y) * .16 + poolSkin * .012;
        float poolDeep = 1. - smoothstep(.35, 1.02, poolE + (poolSlow - .5) * .22);
        vec2 poolPebble = poolStones(poolUnder * 8.5);
        vec3 poolStone = mix(vec3(.30, .34, .31), vec3(.62, .60, .50), poolPebble.y) * (.45 + .55 * smoothstep(.02, .22, poolPebble.x));
        vec3 poolBase = diffuseColor.rgb;
        vec3 poolTone = mix(mix(poolStone, poolBase * 1.25, .56), poolBase * vec3(.30, .70, .80), poolDeep * .85);
        poolTone = mix(poolTone, mix(poolBase * 1.12 + .05, poolBase * .72, poolDeep), poolMilk * .86);
        vec2 poolW = poolUnder * 5.2 + .6 * vec2(sin(poolUnder.y * 4.7 + poolT * .8), cos(poolUnder.x * 5.1 - poolT * .7));
        float poolNet = pow(1. - abs(sin(poolW.x + poolSlow * 2.6) * cos(poolW.y - poolSlow * 2.2)), 6.);
        poolTone += poolNet * vec3(.15, .21, .17) * (1. - .55 * poolDeep) * (1. - .45 * poolMilk);
        poolTone.gb *= 1. + .12 * poolMilk;
        poolTone *= .68 + .32 * smoothstep(1.06, .86, poolE);
        /* Thin ice grows from the stones towards the middle: a ragged edge, a few cracks, snow blown against the rim. */
        float poolRag = poolE + (poolNoise(poolP * 3.4) - .5) * .30 + (poolNoise(poolP * 13.) - .5) * .07;
        float poolFrost = poolIce * (1. - poolMilk) * smoothstep(.66, .70, poolRag);
        float poolCrack = 1. - smoothstep(.0, .035, poolStones(poolP * 2.6).x);
        vec3 poolSheet = mix(poolTone * .55 + vec3(.26, .37, .43), vec3(.80, .88, .93), smoothstep(.78, 1.04, poolRag)) + poolCrack * .16;
        poolSheet += .22 * smoothstep(.66, .70, poolRag) * (1. - smoothstep(.70, .74, poolRag));
        poolSkin *= 1. - poolFrost;
        diffuseColor.rgb = mix(poolTone, poolSheet, poolFrost * .92);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * vec3(poolSkin.x, 0., poolSkin.y) * .055);`);
    townLight(shader);
  };
  material.customProgramCacheKey = () => 'still-water';
  material.needsUpdate = true;
}
