import type * as THREE from 'three';
import { rockTexture } from './groundRelief';

/** A phone has better things to do with its pixels, unless its human asked for the high quality. */
const spared = () => {
  try { return matchMedia('(pointer: coarse)').matches && localStorage.getItem('tc_quality') !== 'high'; } catch { return false; }
};

/**
 * What a painted thing is made of, seen from close: grey and rough is stone, with chips, pits and specks of mica; everything else has
 * the small unevenness of what is made by hand. Only for models of plain painted corners: they have no picture of their own.
 * It lives in the space of the model, so a thing that floats or turns carries it along, and it fades before it can shimmer.
 * To be called before `townLight(shader)`, whose noise it reads. `leafy`: after `wearLeaves()`, it leaves the leaves alone.
 */
export function handGrain(shader: THREE.WebGLProgramParametersWithUniforms, leafy = false) {
  if (spared()) return;
  shader.uniforms.grainRock = { value: rockTexture() };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMade, vMadeUp;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vMade = position * length(modelMatrix[0].xyz); vMadeUp = normal;
      #ifdef USE_INSTANCING
        vMade *= length(instanceMatrix[0].xyz);
      #endif`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vMade, vMadeUp; uniform sampler2D grainRock; uniform mat3 normalMatrix;`)
    .replace('#include <lights_physical_fragment>', `{
      vec3 madeX = dFdx(vMade), madeY = dFdy(vMade);
      float near = 1. - smoothstep(.012, .040, max(length(madeX), length(madeY)));
      float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
      near *= smoothstep(.40, .62, roughnessFactor) * (1. - metalnessFactor);
      ${leafy ? 'near *= 1. - leafHere;' : ''}
      if (near > .01) {
        // White cloth, paper and plaster are grey too, but lighter than any stone.
        // Rock in the shade of a floating island is painted blue: cold colours may be fuller and still be stone.
        float cold = step(diffuseColor.g, diffuseColor.b) * step(diffuseColor.r, diffuseColor.g);
        float stony = (1. - smoothstep(.30 + .28 * cold, .52 + .20 * cold, (most - least) / max(most, .001))) * smoothstep(.58, .68, roughnessFactor) * smoothstep(.015, .05, most) * (1. - smoothstep(.56, .72, most));
        vec3 side = vMadeUp * vMadeUp; side *= side; side /= max(.0001, side.x + side.y + side.z);
        #define MADE(map, k, ch) (textureGrad(map, vMade.zy * k, madeX.zy * k, madeY.zy * k).ch * side.x + textureGrad(map, vMade.xz * k + .37, madeX.xz * k, madeY.xz * k).ch * side.y + textureGrad(map, vMade.xy * k + .71, madeX.xy * k, madeY.xy * k).ch * side.z)
        float fine = MADE(townNoise, .55, b), soft = MADE(townNoise, .21, r);
        diffuseColor.rgb *= 1. + near * ((fine - .5) * .16 + (soft - .5) * .22);
        if (stony > .01) {
          float chip = MADE(grainRock, .62, b);
          float speck = MADE(townNoise, 1.9, a);
          stony *= near;
          diffuseColor.rgb *= 1. + stony * ((chip - .5) * .85 + (speck - .5) * .30 * near);
          // In the shade no light draws the relief: dark hollows, small flakes and hairline cracks do.
          float flake = MADE(grainRock, 1.7, b), vein = MADE(townNoise, .27, g) + (flake - .5) * .06;
          float crack = (1. - smoothstep(.0, .022, abs(vein - .5))) * smoothstep(.35, .62, soft);
          diffuseColor.rgb *= (1. + stony * (flake - .5) * .75) * (1. - .50 * crack * stony) * (1. - .30 * stony * smoothstep(.46, .30, chip));
          // How the chips lean, turned from the face they lie on to the eye.
          vec2 leanX = textureGrad(grainRock, vMade.zy * .62, madeX.zy * .62, madeY.zy * .62).rg - .5, leanY = textureGrad(grainRock, vMade.xz * .62 + .37, madeX.xz * .62, madeY.xz * .62).rg - .5, leanZ = textureGrad(grainRock, vMade.xy * .62 + .71, madeX.xy * .62, madeY.xy * .62).rg - .5;
          vec3 lean = vec3(0., leanX.g, leanX.r) * side.x + vec3(leanY.r, 0., leanY.g) * side.y + vec3(leanZ, 0.) * side.z;
          normal = normalize(normal - normalMatrix * lean / max(.001, length(normalMatrix[0])) * 3.2 * stony);
          roughnessFactor = min(1., roughnessFactor + .12 * stony);
        }
      }
    }
    #include <lights_physical_fragment>`);
}
