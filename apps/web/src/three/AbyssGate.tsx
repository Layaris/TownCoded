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
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    shape.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 4));
    shape.setIndex(index);
    shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2.6);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute vec4 kind; uniform float uTime; varying vec2 vAt; varying float vKind; varying float vLife;
        void main() { vAt = kind.xy; vKind = kind.w; vLife = 1.0; vec3 p = position;
          if (kind.w == 0.0) { p.xz += kind.xy * kind.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); return; }
          float t = fract(uTime * (0.13 + 0.1 * fract(kind.w * 7.3)) + kind.w * 9.0); vLife = t;
          p.y += t * 2.7; float a = t * 3.0 + kind.w * 40.0; p.xz += vec2(sin(a), cos(a)) * 0.16 * t; p.xz *= 1.0 - 0.35 * t;
          vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += kind.xy * kind.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float uTime; varying vec2 vAt; varying float vKind; varying float vLife;
        void main() { float d = length(vAt); if (d > 1.0) discard; vec3 c;
          if (vKind == 0.0) { float a = atan(vAt.y, vAt.x); float s = 0.5 + 0.5 * sin(a * 3.0 + d * 8.0 - uTime * 1.5); float s2 = 0.5 + 0.5 * sin(a * 5.0 - d * 13.0 - uTime * 2.3);
            c = mix(vec3(0.18, 0.08, 0.5), vec3(0.45, 0.8, 1.0), s * s2) * (0.25 + 0.75 * s) * smoothstep(1.0, 0.55, d) * smoothstep(0.02, 0.35, d) * 0.85; }
          else c = mix(vec3(0.75, 0.9, 1.0), vec3(0.45, 0.3, 1.0), vLife) * pow(1.0 - d, 1.6) * sin(vLife * 3.14159) * 1.5;
          gl_FragColor = vec4(c, 1.0);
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
      <mesh name="AbyssGate" geometry={sculpted('abissi/gate').near} material={isleMaterial()} castShadow receiveShadow dispose={null} raycast={() => null} />
      <mesh geometry={breath.shape} material={breath.material} raycast={() => null} renderOrder={3} />
    </group>
  );
}
