import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  NormalBlending,
  ShaderMaterial,
  type Group,
} from 'three';

/**
 * Energy auras: a flame of spirit energy wrapped around the spirit (two lathe shells with a rising-noise shader),
 * sparks that shoot up and, for some, lightning that cracks around it. Original designs (2026-12-08); the look is
 * "power-up energy" in general, not any character from a series.
 */
interface Energy {
  core: string;
  edge: string;
  spark: string;
  /** Lightning colour (none: no bolts). */
  bolt?: string;
  /** Rising speed of the flame. */
  speed: number;
  /** 0..1: how strongly the flame beats (a heartbeat of power). */
  pulse: number;
  /** Dark energy: normal blending so it reads as a shadow, not a light. */
  dark?: boolean;
  /** Taller, spikier tongues at the top. */
  spikes: number;
  scale: number;
}
export const ENERGY_AURAS: Record<string, Energy> = {
  // Golden flame: tall spiky tongues, bright core, golden sparks.
  aura_golden: { core: '#fffbe0', edge: '#ffb703', spark: '#ffe58a', speed: 1.5, pulse: 0.15, spikes: 1, scale: 1 },
  // Crimson surge: a red flame that beats like a heart, red steam.
  aura_crimson: { core: '#ffd6cc', edge: '#ff1f1f', spark: '#ff8a5c', speed: 1.9, pulse: 1, spikes: 0.7, scale: 1.05 },
  // Azure spirit: a calm, dense blue flame with a white-cyan core.
  aura_azure: { core: '#f0fdff', edge: '#1e7bff', spark: '#9feaff', speed: 1.05, pulse: 0.25, spikes: 0.55, scale: 1.08 },
  // Raijin thunder: a violet flame torn by lightning.
  aura_thunder: { core: '#f3efff', edge: '#7b5cff', spark: '#d8cdff', bolt: '#f1ecff', speed: 1.7, pulse: 0.35, spikes: 0.85, scale: 1.02 },
  // Sovereign will: dark violet energy with crimson lightning, the air around it bends.
  aura_sovereign: { core: '#3a0a4a', edge: '#12001a', spark: '#ff2e63', bolt: '#ff2e63', speed: 1.2, pulse: 0.5, dark: true, spikes: 0.9, scale: 1.12 },
};

/**
 * Flame tongues: quads standing in a ring around the spirit, always turned to the camera (in view space, so a
 * spirit that turns or is scaled keeps them right). Tongues in front of the spirit fade, so its face stays visible
 * and the flame reads as a silhouette around it.
 */
const tongueVertex = `
  attribute vec2 corner;
  attribute vec4 params;
  uniform float time, speed, spikes, grow, lift;
  varying vec2 vUv;
  varying float vSeed;
  varying float vFront;
  void main() {
    float seed = params.w;
    float ang = params.x + sin(time * .35 * speed + seed * 6.) * .07;
    float r = params.z * (1. + grow);
    vec3 c = vec3(cos(ang) * r, 0., sin(ang) * r);
    float sc = length(modelViewMatrix[1].xyz);
    vec4 origin = modelViewMatrix * vec4(0., 0., 0., 1.);
    vec4 mv = modelViewMatrix * vec4(c, 1.);
    vFront = clamp((mv.z - origin.z) / max(.001, r * sc), -1., 1.);
    float h = params.y * (1. + (.16 * sin(time * speed * 5.3 + seed * 17.) + .08 * sin(time * speed * 9.1 + seed * 5.)) * spikes + grow * 1.5) * lift;
    vec3 upV = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
    vec3 rightV = normalize(cross(upV, vec3(0., 0., 1.)));
    float width = (.2 + .14 * fract(seed * 7.31)) * (1. + grow);
    mv.xyz += rightV * corner.x * width * sc + upV * corner.y * h * sc;
    // The tops lean in toward the spirit, like a flame drawn upward.
    mv.x = mix(mv.x, origin.x, corner.y * .28);
    vUv = vec2(corner.x * .5 + .5, corner.y);
    vSeed = seed;
    gl_Position = projectionMatrix * mv;
  }
`;
const tongueFragment = `
  uniform float time, speed, strength, flash, front;
  uniform vec3 core, edge;
  varying vec2 vUv;
  varying float vSeed;
  varying float vFront;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0., amp = .55;
    for (int i = 0; i < 4; i++) { v += amp * noise(p); p *= 2.07; amp *= .5; }
    return v;
  }
  void main() {
    float y = vUv.y;
    float n = fbm(vec2(vUv.x * 2.4 + vSeed * 13., y * 3.4 - time * speed * 2.4));
    float xo = (n - .5) * .7 * y;
    float w = smoothstep(0., .14, y) * pow(max(0., 1. - y), .6);
    float dx = abs(vUv.x - .5 + xo) * 2.;
    float shape = 1. - smoothstep(w * .35, w, dx);
    // Ragged top: the noise eats the upper edge.
    shape *= smoothstep(0., .25, n + .55 - y * .75);
    float hot = (1. - smoothstep(0., w * .55, dx)) * (1. - y * .8);
    float alpha = shape * (.45 + .7 * n) * strength;
    alpha *= mix(1., front, smoothstep(.15, .85, vFront));
    if (alpha < .02) discard;
    vec3 color = mix(edge, core, clamp(hot * 1.3, 0., 1.)) + flash;
    gl_FragColor = vec4(color, min(1., alpha));
    #include <colorspace_fragment>
  }
`;
/** A soft halo behind the spirit, turned to the camera. */
const glowVertex = `
  varying vec2 vUv;
  void main() {
    float sc = length(modelViewMatrix[1].xyz);
    vec4 mv = modelViewMatrix * vec4(0., .95, 0., 1.);
    mv.z -= .35 * sc;
    mv.xy += (uv - .5) * vec2(2.1, 2.9) * sc;
    vUv = uv;
    gl_Position = projectionMatrix * mv;
  }
`;
const glowFragment = `
  uniform vec3 edge;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - .5) * 2.;
    float a = pow(max(0., 1. - length(p)), 2.) * .55 * strength;
    if (a < .01) discard;
    gl_FragColor = vec4(edge, a);
    #include <colorspace_fragment>
  }
`;
const sparkVertex = `
  uniform float time, speed, viewport;
  varying float fade;
  void main() {
    float t = fract(position.y + time * speed * .55);
    float a = position.x * 6.2832 + t * 1.3;
    float r = .25 + position.z * .45;
    vec3 p = vec3(cos(a) * r, .05 + t * 2.1, sin(a) * r);
    fade = sin(t * 3.1416);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(.09 * viewport / max(1., -mv.z * 1.75), 1.5, 18.);
  }
`;
const sparkFragment = `
  uniform vec3 tint;
  varying float fade;
  void main() {
    vec2 p = (gl_PointCoord - .5) * 2.;
    // A streak: thin and long, as if shooting up.
    float d = length(vec2(p.x * 2.6, p.y * .8));
    float a = (1. - smoothstep(.3, 1., d)) * fade;
    if (a < .03) discard;
    gl_FragColor = vec4(mix(tint, vec3(1.), .35), a);
    #include <colorspace_fragment>
  }
`;

/** The ring of tongues: an outer ring of tall flames and an inner ring of shorter, hotter ones. */
function tongues(): BufferGeometry {
  const corner: number[] = [];
  const params: number[] = [];
  const index: number[] = [];
  const position: number[] = [];
  const add = (angle: number, height: number, radius: number, seed: number) => {
    const base = corner.length / 2;
    corner.push(-1, 0, 1, 0, 1, 1, -1, 1);
    // Rough real positions, only for bounds (fitting a camera, culling); the shader places the vertices.
    const x = Math.cos(angle) * (radius + 0.35);
    const z = Math.sin(angle) * (radius + 0.35);
    position.push(x, 0, z, x, 0, z, x, height * 1.3, z, x, height * 1.3, z);
    for (let k = 0; k < 4; k++) params.push(angle, height, radius, seed);
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const outer = 18;
  for (let i = 0; i < outer; i++) add((i / outer) * Math.PI * 2, 1.55 + 0.85 * (((i * 53) % 17) / 17), 0.5, ((i * 37 + 11) % 101) / 101);
  const inner = 10;
  for (let i = 0; i < inner; i++) add(((i + 0.5) / inner) * Math.PI * 2, 1.15 + 0.5 * (((i * 29) % 13) / 13), 0.3, ((i * 61 + 29) % 97) / 97);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('corner', new Float32BufferAttribute(corner, 2));
  g.setAttribute('params', new Float32BufferAttribute(params, 4));
  g.setIndex(index);
  return g;
}

interface Layer {
  core: string;
  edge: string;
  additive: boolean;
  strength: number;
  /** Height of this layer's flames. */
  lift: number;
  /** Opacity kept by the tongues in front of the spirit. */
  front: number;
  grow: number;
}
function layersOf(e: Energy): Layer[] {
  if (e.dark)
    return [
      // A crimson fringe behind, then the dark flame itself.
      { core: e.spark, edge: e.bolt ?? e.spark, additive: true, strength: 0.75, lift: 1.1, front: 0.06, grow: 0.14 },
      { core: e.core, edge: e.edge, additive: false, strength: 0.85, lift: 1, front: 0.08, grow: 0 },
    ];
  return [{ core: e.core, edge: e.edge, additive: true, strength: 1, lift: 1, front: 0.12, grow: 0 }];
}
function tongueMaterial(e: Energy, l: Layer) {
  return new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      speed: { value: e.speed },
      spikes: { value: e.spikes },
      grow: { value: l.grow },
      lift: { value: l.lift },
      strength: { value: l.strength },
      front: { value: l.front },
      flash: { value: 0 },
      core: { value: new Color(l.core) },
      edge: { value: new Color(l.edge) },
    },
    vertexShader: tongueVertex,
    fragmentShader: tongueFragment,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: l.additive ? AdditiveBlending : NormalBlending,
  });
}

/** A jagged bolt from somewhere low around the spirit to somewhere high. */
function boltPoints(out: Float32Array) {
  const a0 = Math.random() * Math.PI * 2;
  const a1 = a0 + (Math.random() - 0.5) * 1.6;
  const r = 0.45 + Math.random() * 0.3;
  const y0 = 0.2 + Math.random() * 0.5;
  const y1 = y0 + 0.7 + Math.random() * 0.8;
  const n = out.length / 3;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = a0 + (a1 - a0) * t;
    const jitter = i === 0 || i === n - 1 ? 0 : (Math.random() - 0.5) * 0.22;
    out[i * 3] = Math.cos(a) * (r + jitter);
    out[i * 3 + 1] = y0 + (y1 - y0) * t + (Math.random() - 0.5) * 0.08;
    out[i * 3 + 2] = Math.sin(a) * (r + jitter);
  }
}

export function EnergyAura({ id, still }: { id: string; still: boolean }) {
  const e = ENERGY_AURAS[id]!;
  const group = useRef<Group>(null);
  const parts = useMemo(() => {
    const geometry = tongues();
    const layers = layersOf(e).map((layer) => ({ layer, material: tongueMaterial(e, layer) }));
    const glow = new ShaderMaterial({
      uniforms: { edge: { value: new Color(e.dark ? e.spark : e.edge) }, strength: { value: e.dark ? 0.6 : 1 } },
      vertexShader: glowVertex,
      fragmentShader: glowFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const count = 26;
    const sparks = new BufferGeometry();
    sparks.setAttribute(
      'position',
      new Float32BufferAttribute(
        Array.from({ length: count }, (_, i) => [((i * 37) % count) / count, ((i * 71 + 13) % 97) / 97, ((i * 53 + 7) % 89) / 89]).flat(),
        3,
      ),
    );
    const sparkMat = new ShaderMaterial({
      uniforms: { time: { value: 0 }, speed: { value: e.speed }, viewport: { value: 500 }, tint: { value: new Color(e.spark) } },
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const bolts = e.bolt
      ? Array.from({ length: 3 }, () => {
          const g = new BufferGeometry();
          const pts = new Float32Array(9 * 3);
          boltPoints(pts);
          g.setAttribute('position', new Float32BufferAttribute(pts, 3));
          const line = new Line(g, new LineBasicMaterial({ color: e.bolt, transparent: true, opacity: 0.95, depthWrite: false, blending: AdditiveBlending }));
          line.visible = false;
          return line;
        })
      : [];
    return { geometry, layers, glow, sparks, sparkMat, bolts };
  }, [e]);
  useEffect(
    () => () => {
      parts.geometry.dispose();
      for (const l of parts.layers) l.material.dispose();
      parts.glow.dispose();
      parts.sparks.dispose();
      parts.sparkMat.dispose();
      for (const b of parts.bolts) {
        b.geometry.dispose();
        (b.material as LineBasicMaterial).dispose();
      }
    },
    [parts],
  );
  const nextBolt = useRef(0);
  useFrame(({ clock, size, gl }) => {
    const t = still ? 1.3 : clock.elapsedTime;
    // The heartbeat: a quick double beat for strong pulses, a slow breath for calm ones.
    const beat = Math.pow(Math.max(0, Math.sin(t * 5.2)), 6) + 0.6 * Math.pow(Math.max(0, Math.sin(t * 5.2 - 0.9)), 8);
    const breath = e.pulse * (still ? 0.4 : beat) * 0.12;
    if (parts.bolts.length && !still && t > nextBolt.current) {
      // A new crack of lightning every so often, lasting a few frames.
      nextBolt.current = t + 0.09 + Math.random() * 0.35;
      parts.bolts.forEach((b) => {
        b.visible = Math.random() < 0.55;
        if (b.visible) {
          const attr = b.geometry.getAttribute('position') as Float32BufferAttribute;
          boltPoints(attr.array as Float32Array);
          attr.needsUpdate = true;
        }
      });
    } else if (still) parts.bolts.forEach((b, i) => (b.visible = i === 0));
    const flash = (parts.bolts.some((b) => b.visible) ? 0.08 : 0) + breath;
    for (const { layer, material } of parts.layers) {
      material.uniforms.time!.value = t;
      material.uniforms.grow!.value = layer.grow + breath;
      material.uniforms.flash!.value = layer.additive ? flash : 0;
    }
    parts.sparkMat.uniforms.time!.value = t;
    parts.sparkMat.uniforms.viewport!.value = size.height * gl.getPixelRatio();
  });
  return (
    <group ref={group} name={id} scale={e.scale}>
      <mesh renderOrder={1} frustumCulled={false} material={parts.glow}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {parts.layers.map(({ material }, i) => (
        <mesh key={i} geometry={parts.geometry} material={material} renderOrder={2 + i} frustumCulled={false} />
      ))}
      <points geometry={parts.sparks} material={parts.sparkMat} frustumCulled={false} renderOrder={5} />
      {parts.bolts.map((b, i) => (
        <primitive key={i} object={b} />
      ))}
      {/* Light on the ground where the energy rises from. */}
      <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2} renderOrder={1}>
        <ringGeometry args={[0.3, 0.78, 40]} />
        <meshBasicMaterial color={e.dark ? e.spark : e.edge} transparent opacity={e.dark ? 0.28 : 0.35} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
    </group>
  );
}
