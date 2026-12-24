import * as THREE from 'three';
import type { CreatureBody } from './creature';
import { noiseTexture } from './townLight';

/**
 * The paint of the animals, as it is worn in the pagoda: the light of the room on the edge of the body, so that a dark monster
 * never melts into the dark, eyes that burn a little, and a body that comes and goes like paper in a fire.
 */
export function foeCoat(body: CreatureBody, light: string, power: number, big = false) {
  const from = body.near.material as THREE.MeshStandardMaterial, coat = from.clone();
  const own = { uEdge: { value: new THREE.Color(light).lerp(new THREE.Color('#ffffff'), 0.25).multiplyScalar(power) }, uGone: { value: 0 }, uStruck: { value: 0 }, /** What turns white under a blow: all of it and its edge. The big ones are struck without a pause, and keep their colours. */ uFlash: { value: big ? new THREE.Vector2(0.03, 0.62) : new THREE.Vector2(0.22, 0.5) }, uAsh: { value: noiseTexture() } };
  coat.onBeforeCompile = (shader, renderer) => {
    from.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, own);
    shader.vertexShader = `varying vec3 vBody;\n${shader.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\nvBody = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `uniform vec3 uEdge; uniform float uGone, uStruck; uniform vec2 uFlash; uniform sampler2D uAsh; varying vec3 vBody;\n${shader.fragmentShader}`
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vFx.x > .75) totalEmissiveRadiance += diffuseColor.rgb * .55;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        float side = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), above = .45 + .55 * clamp((vec4(normal, 0.) * viewMatrix).y, 0., 1.);
        outgoingLight += uEdge * pow(side, 3.2) * above * step(vFx.x, .75);
        outgoingLight = mix(outgoingLight, vec3(1., .93, .84), uStruck * (uFlash.x + uFlash.y * (uFlash.x > .1 ? side : side * side * side)));
        if (uGone > 0.) {
          float ash = texture2D(uAsh, vec2(vBody.x + vBody.z * .7, vBody.y - vBody.z * .3) * .42).r * .6 + texture2D(uAsh, vec2(vBody.x - vBody.z, vBody.y) * 1.1).g * .4;
          float left = smoothstep(.2, .8, ash) - uGone * 1.12 + .06;
          if (left < 0.) discard;
          float ember = smoothstep(.16, .0, left);
          outgoingLight = mix(outgoingLight * (1. - .5 * smoothstep(.34, .1, left)), mix(vec3(1., .28, .05), vec3(1., .88, .5), ember * ember) * 1.7, ember);
        }
        #include <opaque_fragment>`);
  };
  coat.customProgramCacheKey = () => 'creature-pit';
  body.near.material = body.far.material = coat;
  return {
    set(gone: number, struck: number) {
      own.uGone.value = Math.min(1, Math.max(0, gone));
      own.uStruck.value = struck;
    },
    dispose: () => coat.dispose(),
  };
}
