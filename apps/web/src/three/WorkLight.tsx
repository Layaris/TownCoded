import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { WorldSnapshot } from '@towncoded/shared';
import { useReducedMotion } from './useReducedMotion';
import { walkers } from './walkers';
import { MOST, atWork, lightColor, lights, moveLights, reachOf } from './workLight';

/**
 * The lights of who works: a pool on the ground, a glow around the spirit, sparks that rise, and small lamps in the great
 * tree, more of them for each AI at work on the island. All of it is one draw call: every piece is a small square that the
 * graphics card puts in its place.
 */
const POOL = 0, HALO = 1, SPARK = 2, LAMP = 3;
/** Lamps in the tree for each AI, and the most it holds. */
const LAMPS = 14, TREE = 168;
const SPARKS = { full: 16, lite: 8 };
/** The leaves of the great tree: height of the middle, half width, half height. */
const LEAVES = { y: 5.75, r: 4.5, h: 2.2 };

const VERTEX = /* glsl */ `
attribute vec4 what; // kind, light, two random numbers
attribute vec3 at;
attribute vec3 tint;
uniform vec4 uLights[${MOST}]; // x, z, radius, strength
uniform float uTime;
varying vec2 vUv;
varying vec4 vTint;
varying float vKind;
void main() {
  vUv = uv * 2.0 - 1.0;
  vKind = what.x;
  vec4 light = uLights[int(what.y + 0.5)];
  vec3 p = at;
  float size = 1.0, alpha = 1.0;
  if (what.x < 0.5) {
    p = vec3(light.x + position.x * light.z * 2.0, 0.035 + what.z * 0.01, light.y - position.y * light.z * 2.0);
    vTint = vec4(tint, light.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    return;
  }
  if (what.x < 1.5) {
    p = vec3(light.x, 0.95, light.y);
    size = 2.7;
    alpha = light.w * (0.86 + 0.14 * sin(uTime * 1.7 + what.z * 6.3));
  } else if (what.x < 2.5) {
    float k = fract(uTime * (0.16 + what.w * 0.12) + what.z * 7.0);
    float turn = what.z * 40.0 + uTime * (0.25 + what.w * 0.3);
    float r = light.z * (0.3 + 0.66 * fract(what.w * 13.7)) * (1.0 - k * 0.35);
    p = vec3(light.x + sin(turn) * r, 0.08 + k * 2.3, light.y + cos(turn) * r);
    size = 0.17 + 0.12 * what.w;
    alpha = light.w * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.55, 1.0, k));
  } else {
    float beat = 0.5 + 0.5 * sin(uTime * (0.8 + what.w * 1.3) + what.z * 50.0);
    size = 0.3 + 0.22 * beat;
    alpha = 0.55 + 0.45 * beat;
    p.y += sin(uTime * 0.7 + what.z * 20.0) * 0.05;
  }
  vTint = vec4(tint, alpha);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  view.xy += position.xy * size;
  gl_Position = projectionMatrix * view;
}`;
const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uNight;
varying vec2 vUv;
varying vec4 vTint;
varying float vKind;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float a; // how much light
  float body; // how much of it covers what is behind: by day light alone is lost on the bright grass
  if (vKind < 0.5) {
    float turn = atan(vUv.y, vUv.x);
    float edge = smoothstep(0.045, 0.0, abs(d - 0.93));
    float dashes = smoothstep(0.045, 0.0, abs(d - 0.76)) * smoothstep(0.15, 0.4, sin(turn * 12.0 + uTime * 0.6));
    float wave = smoothstep(0.16, 0.0, abs(d - fract(uTime * 0.28))) * (1.0 - d);
    a = 0.3 * (1.0 - d * d) + 0.85 * edge + 0.55 * dashes + 0.4 * wave;
    body = mix(0.85, 0.22, uNight);
  } else if (vKind < 1.5) {
    a = pow(1.0 - d, 2.0) * mix(0.34, 0.6, uNight);
    body = mix(0.5, 0.1, uNight);
  } else {
    a = pow(1.0 - d, 1.6) * 1.1 + smoothstep(0.34, 0.1, d);
    body = mix(0.8, 0.3, uNight);
  }
  a = min(a * vTint.a, 1.0);
  vec3 color = mix(vTint.rgb, vec3(1.0, 0.97, 0.86), vKind > 1.5 ? smoothstep(0.5, 0.0, d) * 0.75 : 0.12);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
  // Multiplied after the conversion, or every faint light would turn almost white.
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * body);
}`;

/** A random number that is always the same for the same place in the list. */
const dice = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

export function WorkLight({ world, places, night, lite }: { world: WorldSnapshot; places: ReadonlyMap<string, { x: number; z: number }>; night: number; lite: boolean }) {
  const still = useReducedMotion();
  const working = atWork(world);
  const key = working.map((w) => `${w.handle}:${w.models.join('+')}`).join(' ');
  const at = useRef(places);
  at.current = places;
  const strength = useRef(new Map<string, number>());

  const geometry = useMemo(() => {
    const what: number[] = [], where: number[] = [], tint: number[] = [];
    const c = new THREE.Color();
    const add = (kind: number, light: number, n: number, color: string, p: readonly [number, number, number] = [0, 0, 0]) => {
      what.push(kind, light, dice(n), dice(n + 0.5));
      where.push(...p);
      c.set(color);
      tint.push(c.r, c.g, c.b);
    };
    working.forEach(({ models }, i) => {
      const own = lightColor(models[0]!);
      add(POOL, i, i, own);
      add(HALO, i, i, own);
      const sparks = (lite ? SPARKS.lite : SPARKS.full) + 4 * (Math.min(models.length, 4) - 1);
      for (let n = 0; n < sparks; n++) add(SPARK, i, i * 60 + n + 1, lightColor(models[n % models.length]!));
    });
    const all = working.flatMap((w) => w.models);
    const lamps = Math.min(TREE, all.length * LAMPS);
    for (let n = 0; n < lamps; n++) {
      // Even over the leaves, whatever their number: the golden angle from the edge of the crown inwards and up.
      const turn = n * 2.39996, up = dice(n + 900) * 1.5 - 0.62, flat = Math.sqrt(Math.max(0, 1 - up * up));
      add(LAMP, 0, n + 500, lightColor(all[n % all.length]!), [Math.sin(turn) * flat * LEAVES.r, LEAVES.y + up * LEAVES.h, Math.cos(turn) * flat * LEAVES.r]);
    }
    const g = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    g.index = plane.index;
    g.setAttribute('position', plane.attributes.position!);
    g.setAttribute('uv', plane.attributes.uv!);
    g.setAttribute('what', new THREE.InstancedBufferAttribute(new Float32Array(what), 4));
    g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(where), 3));
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3));
    g.instanceCount = what.length / 4;
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lite]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
    uniforms: { uLights: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uTime: { value: 0 }, uNight: { value: 0 } },
    // Light that also covers a little: `body` in the shader says how much.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }), []);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    lights.splice(0, lights.length, ...working.map(({ handle, models }) => ({ handle, x: 1e4, z: 0, r: reachOf(models.length), ais: models.length })));
    for (const handle of strength.current.keys()) if (!working.some((w) => w.handle === handle)) strength.current.delete(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => void lights.splice(0), []);

  useFrame((_, dt) => {
    moveLights(at.current);
    const { uLights, uTime, uNight } = material.uniforms as { uLights: { value: THREE.Vector4[] }; uTime: { value: number }; uNight: { value: number } };
    if (!still) uTime.value += Math.min(dt, 0.1);
    uNight.value = night;
    lights.forEach((l, i) => {
      // It opens when the work begins, and goes out while the spirit is up in the air.
      const y = walkers.get(l.handle)?.y ?? 0;
      const want = y > 1.5 || y < -0.5 ? 0 : 1, k = strength.current.get(l.handle) ?? 0;
      const now = k + (want - k) * (1 - Math.exp(-dt * 3));
      strength.current.set(l.handle, now);
      uLights.value[i]!.set(l.x, l.z, l.r * (0.4 + 0.6 * now), now);
    });
  });
  if (!working.length) return null;
  return <mesh name="Lights of who works" geometry={geometry} material={material} frustumCulled={false} raycast={() => {}} dispose={null} renderOrder={2} />;
}
