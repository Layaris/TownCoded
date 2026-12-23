import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ABYSS_GATE } from '@towncoded/shared';
import { isleMaterial } from './isleShapes';
import { mapMarks } from './mapMarks';
import { sculpted } from './sculpted';
import { useReducedMotion } from './useReducedMotion';

/** The way down to the pagoda, at the edge of the island: the old well, the dark torii, and a light that turns in it and climbs out in sparks. */
export function AbyssGate() {
  const still = useReducedMotion();
  const breath = useMemo(() => {
    // One disc for the whirl and a handful of sparks over it, drawn together.
    const at: number[] = [], kind: number[] = [], index: number[] = [];
    const quad = (x: number, y: number, z: number, w: number, k: number) => {
      const n = at.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        at.push(x, y, z);
        kind.push(u, v, w, k);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    quad(0, 0.24, 0, 1.15, 0);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, d = 0.95 * Math.sqrt(((i * 7) % 26) / 26);
      quad(Math.sin(a) * d, 0.2, Math.cos(a) * d, 0.035 + ((i * 5) % 7) * 0.007, 0.05 + i / 27);
    }
    // The two cold fires in their bowls.
    for (const x of [-1.3, 1.3]) quad(x, 0.57, 0.62, 0.24, 2 + x * 0.3);
    // The light that stands in the well.
    quad(0, 0.22, 0, 0.98, -1);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    shape.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 4));
    shape.setIndex(index);
    shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2.6);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
      // Light that is added, but the well and the fires also hide a little of what is behind: they are seen by day too.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 kind; uniform float uTime; varying vec2 vAt; varying float vKind; varying float vLife;
        void main() { vAt = kind.xy; vKind = kind.w; vLife = 1.0; vec3 p = position;
          if (kind.w == 0.0) { p.xz += kind.xy * kind.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); return; }
          if (kind.w < 0.0) {
            vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - p; vec2 side = normalize(vec2(eye.z, -eye.x));
            float up = kind.y * 0.5 + 0.5; p += vec3(side.x, 0.0, side.y) * kind.x * kind.z * (0.86 + 0.3 * up); p.y += up * 2.7;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); return;
          }
          if (kind.w > 1.2) {
            // A fire turns to who looks, but stays upright.
            vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - p; vec2 side = normalize(vec2(eye.z, -eye.x));
            p += vec3(side.x, 0.0, side.y) * kind.x * kind.z; p.y += (kind.y + 1.0) * kind.z * 1.35;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); return;
          }
          float t = fract(uTime * (0.13 + 0.1 * fract(kind.w * 7.3)) + kind.w * 9.0); vLife = t;
          p.y += t * 2.7; float a = t * 3.0 + kind.w * 40.0; p.xz += vec2(sin(a), cos(a)) * 0.16 * t; p.xz *= 1.0 - 0.35 * t;
          vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += kind.xy * kind.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float uTime; varying vec2 vAt; varying float vKind; varying float vLife;
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
        void main() { float d = length(vAt); vec3 c; float hide = 0.0;
          if (vKind == 0.0) { if (d > 0.86) discard;
            // Two arms of light roll down into the dark, the inside faster than the outside, with stars in between.
            float a = atan(vAt.y, vAt.x), roll = a + 3.4 * log(d + 0.06) - uTime * 0.55;
            vec2 q = vec2(cos(roll), sin(roll)) * (0.6 + d * 2.6);
            float fog = noise(q * 2.2 + uTime * 0.07) * 0.6 + noise(q * 5.3 - uTime * 0.11) * 0.28 + noise(q * 11.0) * 0.12;
            float arm = pow(0.5 + 0.5 * cos(roll * 2.0 + fog * 2.6), 1.7);
            float body = arm * smoothstep(0.24, 0.85, fog + 0.16) * smoothstep(0.03, 0.3, d);
            c = mix(vec3(0.030, 0.012, 0.085), vec3(0.24, 0.08, 0.62), body * 1.25);
            c = mix(c, vec3(0.36, 0.66, 1.0), smoothstep(0.45, 1.0, body));
            c += vec3(0.9, 0.97, 1.0) * pow(body, 5.0) * 1.3;
            // A ring of light against the stones.
            c += vec3(0.42, 0.28, 1.0) * (smoothstep(0.62, 0.80, d) * (0.35 + 0.45 * noise(vec2(a * 5.0, uTime * 0.6)))) + vec3(0.7, 0.85, 1.0) * exp(-pow((d - 0.795) * 60.0, 2.0)) * 0.5;
            vec2 cell = floor(q * 9.0), at = fract(q * 9.0) - 0.5; float star = hash(cell);
            c += step(0.9, star) * smoothstep(0.16, 0.0, length(at)) * (0.5 + 0.5 * sin(uTime * 3.0 + star * 90.0)) * smoothstep(0.1, 0.3, d);
            hide = 1.0; }
          else if (vKind < 0.0) {
            // Thin rays side by side, that breathe one after the other and fade on the way up.
            float up = vAt.y * 0.5 + 0.5, x = vAt.x, side = 1.0 - x * x;
            float ray = noise(vec2(x * 5.0 + uTime * 0.16, uTime * 0.22)) * 0.6 + noise(vec2(x * 13.0 - uTime * 0.2, 4.0 + uTime * 0.3)) * 0.4;
            float a = smoothstep(0.0, 0.7, side) * (0.12 + 0.9 * smoothstep(0.35, 0.8, ray)) * pow(1.0 - up, 1.7) * smoothstep(0.0, 0.06, up);
            c = mix(vec3(0.62, 0.72, 1.0), vec3(0.42, 0.24, 1.0), smoothstep(0.0, 0.7, up)) * a * 0.62; hide = a * 0.22; }
          else if (vKind > 1.2) {
            float up = vAt.y * 0.5 + 0.5, t = uTime * 1.9 + vKind * 20.0;
            float bend = (noise(vec2(vAt.y * 1.3 - t, vKind * 9.0)) - 0.5) * 1.1 * up;
            float x = vAt.x + bend, lick = noise(vec2(x * 3.2, up * 2.6 - t * 1.25)) * 0.6 + noise(vec2(x * 7.0, up * 5.5 - t * 2.1)) * 0.4;
            float wide = 0.66 * pow(1.0 - up, 0.62) * smoothstep(-0.12, 0.16, up);
            float shape = wide - abs(x) - (lick - 0.35) * 0.62 * up;
            float on = smoothstep(0.0, 0.13, shape), hot = smoothstep(0.24, 0.66, shape + (0.35 - up) * 0.3);
            c = mix(vec3(0.20, 0.10, 0.95), vec3(0.42, 0.62, 1.0), smoothstep(0.05, 0.3, shape)); c = mix(c, vec3(0.93, 0.98, 1.0), hot) * on;
            c += vec3(0.24, 0.14, 0.85) * exp(-dot(vec2(vAt.x, vAt.y + 0.35), vec2(vAt.x, vAt.y + 0.35)) * 4.5) * 0.35 * (1.0 - smoothstep(0.7, 1.0, d));
            hide = on * 0.85; }
          else { if (d > 1.0) discard; c = mix(vec3(0.75, 0.9, 1.0), vec3(0.45, 0.3, 1.0), vLife) * pow(1.0 - d, 1.6) * sin(vLife * 3.14159) * 1.3; }
          gl_FragColor = vec4(c, hide);
          #include <colorspace_fragment>
        }`,
    });
    return { shape, material };
  }, []);
  useEffect(() => () => {
    breath.shape.dispose();
    breath.material.dispose();
  }, [breath]);
  useFrame(({ clock }) => {
    if (!still) breath.material.uniforms.uTime!.value = clock.elapsedTime;
  });
  useEffect(() => {
    mapMarks.set('abyss', { x: ABYSS_GATE.x, z: ABYSS_GATE.z, icon: '🏯' });
    return () => void mapMarks.delete('abyss');
  }, []);
  return (
    <group position={[ABYSS_GATE.x, 0, ABYSS_GATE.z]} rotation-y={ABYSS_GATE.ry}>
      <mesh name="AbyssGate" geometry={sculpted('abissi/gate-v2').near} material={isleMaterial()} castShadow receiveShadow dispose={null} raycast={() => null} />
      <mesh geometry={breath.shape} material={breath.material} raycast={() => null} renderOrder={3} />
    </group>
  );
}
