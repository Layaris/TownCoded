import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clock, seats } from './fights';
import type { Special } from './fightStyles';
import { TAU, dot, ease, flatRing, paint, puffPaint, shard, useOwn, type Vec } from './fightShapes';

/**
 * Sliding away in a duel: the spirit leaves its own likeness behind, made of the light of its aura, with threads of wind
 * along the ground. Everything stays where the spirit was, never over where it is.
 */

/** The bodies drawn right now, for their likeness. */
export const bodies = new Map<string, THREE.SkinnedMesh>();

export const DODGE = 0.62;
/** Seconds after the start at which a likeness is left. */
const LEFT = [0, 0.075, 0.16];
const FADE = 0.44;
const none = () => null;
const pose = new THREE.Object3D();
const still = new THREE.Matrix4();

/** Only the outline glows: what stands behind it is still seen. */
export const ghostMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { a: { value: 0 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 n, e; varying float h;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        h = transformed.y;
        vec4 p = viewMatrix*vec4(transformed,1.);
        n = normalize(mat3(viewMatrix)*objectNormal); e = normalize(-p.xyz);
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `uniform float a; uniform vec3 color, light; varying vec3 n, e; varying float h;
      void main(){
        float edge = 1.-abs(dot(normalize(n), normalize(e)));
        // It comes apart in thin lines, from the ground up.
        float lines = .72+.28*step(.35, fract(h*9.+a*3.));
        float k = (.07+.93*pow(edge,2.1))*lines*smoothstep(0.,.25,a*1.6-h*.32*(1.-a));
        gl_FragColor = vec4(mix(color, light, smoothstep(.45,1.,edge)), k*a*.85);
        #include <colorspace_fragment>
      }`,
    // The nearest skin only: hair is many layers, and all of them together would be a solid ball.
    transparent: true, depthWrite: true, toneMapped: false,
  });

/** The body as it is at this instant, standing still in the world. */
function likeness(handle: string, material: THREE.Material): THREE.SkinnedMesh | null {
  const body = bodies.get(handle);
  if (!body?.skeleton.boneMatrices) return null;
  const { bones, boneInverses, boneMatrices } = body.skeleton;
  const frozen = new THREE.Skeleton(bones, boneInverses);
  frozen.computeBoneTexture();
  frozen.boneMatrices!.set(boneMatrices);
  frozen.boneTexture!.needsUpdate = true;
  frozen.update = none;
  const mesh = new THREE.SkinnedMesh(body.geometry, material);
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(frozen, still);
  mesh.frustumCulled = false;
  mesh.raycast = none;
  return mesh;
}

const STEPS = 18;
/** Threads of wind: how far to the side, how high, how wide. */
const THREADS = [[-0.4, 0.18, 0.17], [0.36, 0.34, 0.14], [-0.16, 0.66, 0.1], [0.28, 1, 0.08]] as const;
export const windMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { a: { value: 1 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float a; uniform vec3 color, light; varying vec2 v;
      void main(){
        float core = 1.-abs(v.y*2.-1.);
        float k = pow(core,1.2)*smoothstep(0.,.35,v.x)*(1.-smoothstep(.86,1.,v.x));
        gl_FragColor = vec4(mix(color, light, core*.8), k*a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
function threads() {
  const g = new THREE.BufferGeometry();
  const uv: number[] = [], index: number[] = [];
  THREADS.forEach((_, n) => {
    for (let i = 0; i <= STEPS; i++) {
      const at = (n * (STEPS + 1) + i) * 2;
      uv.push(i / STEPS, 0, i / STEPS, 1);
      if (i) index.push(at - 2, at - 1, at, at - 1, at + 1, at);
    }
  });
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(THREADS.length * (STEPS + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function Slip({ born, handle, style, calm }: { born: number; handle: string; style: Special; calm: boolean }) {
  const root = useRef<THREE.Group>(null);
  const dust = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const [wind] = useState(threads);
  const m = useOwn(() => ({ one: ghostMaterial(style.color, style.light), two: ghostMaterial(style.color, style.light), three: ghostMaterial(style.color, style.light), wind: windMaterial(style.color, style.light), dust: puffPaint('#f3e6cd', 0.6), ring: paint(style.light, 0.7) }));
  const start = useMemo(() => ({ ...(seats.get(handle) ?? { x: 0, y: 0, z: 0, yaw: 0 }) }), [handle]);
  const s = useRef({ left: 0, ghosts: [] as { mesh: THREE.SkinnedMesh; at: number }[], path: [] as Vec[] });
  useEffect(() => {
    const { ghosts } = s.current;
    return () => {
      for (const { mesh } of ghosts) {
        mesh.removeFromParent();
        mesh.skeleton.dispose();
      }
      wind.dispose();
    };
  }, [wind]);
  useFrame(() => {
    const seat = seats.get(handle);
    if (!root.current || !seat) return;
    const t = clock.t - born;
    const o = s.current;
    const looks = [m.one, m.two, m.three];
    // The first one is left at once, the others along the way.
    while (o.left < (calm ? 1 : LEFT.length) && t >= LEFT[o.left]!) {
      const mesh = likeness(handle, looks[o.left]!);
      if (mesh) {
        root.current.add(mesh);
        o.ghosts.push({ mesh, at: t });
      }
      o.left++;
    }
    o.ghosts.forEach(({ mesh, at }) => {
      const k = Math.max(0, 1 - (t - at) / FADE);
      (mesh.material as THREE.ShaderMaterial).uniforms.a!.value = k;
      mesh.visible = k > 0.01;
    });
    // The way it went, evenly spaced.
    const last = o.path[o.path.length - 1];
    if (t < 0.42 && (!last || Math.hypot(seat.x - last.x, seat.z - last.z) > 0.08)) o.path.push({ x: seat.x, y: seat.y, z: seat.z });
    const place = wind.getAttribute('position') as THREE.BufferAttribute;
    const n = o.path.length;
    if (n > 1) {
      // The tail is let go first.
      const from = ease((t - 0.12) / 0.5) * (n - 1) * 0.85;
      THREADS.forEach(([side, high, wide], j) => {
        for (let i = 0; i <= STEPS; i++) {
          const at = from + (i / STEPS) * (n - 1 - from), a = Math.min(n - 2, Math.floor(at)), k = at - a;
          const p = o.path[a]!, q = o.path[a + 1]!;
          const dx = q.x - p.x, dz = q.z - p.z, long = Math.hypot(dx, dz) || 1;
          const off = side + Math.sin(at * 0.7 + j * 2 + t * 9) * 0.05;
          // Tilted like a ribbon: seen from above and from the side alike.
          const nx = -dz / long, nz = dx / long, w = wide * 0.75;
          const x = p.x + dx * k + nx * off, z = p.z + dz * k + nz * off;
          const y = Math.max(wide, p.y + high + Math.sin(at * 0.5 + j) * 0.05);
          const v = (j * (STEPS + 1) + i) * 2;
          place.setXYZ(v, x - nx * w, y - w, z - nz * w);
          place.setXYZ(v + 1, x + nx * w, y + w, z + nz * w);
        }
      });
      place.needsUpdate = true;
    }
    m.wind.uniforms.a!.value = n > 1 ? 0.95 * (1 - ease((t - 0.2) / 0.4)) : 0;
    // The foot that pushes off: a ring on the ground and dust kicked the other way.
    const p = t / DODGE;
    if (ring.current) {
      ring.current.scale.setScalar(0.25 + ease(p * 1.6) * 0.95);
      m.ring.opacity = Math.max(0, 0.7 - p * 1.5);
    }
    if (!dust.current) return;
    m.dust.opacity = Math.max(0, 0.6 - p * 0.65);
    const back = seat.yaw + Math.PI;
    for (let i = 0; i < 10; i++) {
      const a = back + ((i / 9) - 0.5) * 1.5, far = 0.25 + ease(p) * (0.6 + (i % 4) * 0.28);
      pose.position.set(start.x + Math.sin(a) * far, Math.max(0, start.y) + 0.1 + p * 0.22 * (i % 3), start.z + Math.cos(a) * far);
      pose.scale.setScalar((0.24 + (i % 3) * 0.08) * (0.5 + p) * (1 - p * 0.7));
      pose.updateMatrix();
      dust.current.setMatrixAt(i, pose.matrix);
    }
    dust.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root}>
      <mesh geometry={wind} material={m.wind} frustumCulled={false} raycast={none} />
      <mesh ref={ring} geometry={flatRing} material={m.ring} position={[start.x, Math.max(0, start.y) + 0.05, start.z]} raycast={none} />
      <instancedMesh ref={dust} args={[dot, m.dust, 10]} frustumCulled={false} raycast={none} />
    </group>
  );
}

export const SKID = 0.95;
const PUFFS = 16;
/** Thrown by a hard blow: the feet plough the ground, and dust is left all along the way. */
export function Skid({ born, handle, calm }: { born: number; handle: string; calm: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ dust: puffPaint('#efe0c4', 0.62) }));
  const s = useRef({ puffs: [] as { x: number; z: number; at: number }[], last: null as Vec | null, gone: 0 });
  useFrame(() => {
    const seat = seats.get(handle), o = s.current, t = clock.t - born;
    if (!mesh.current) return;
    // Whoever fell to this very blow has no place any more: the dust already raised still settles, and none is left standing in the middle of the room.
    if (seat) {
      if (o.last) o.gone += Math.hypot(seat.x - o.last.x, seat.z - o.last.z);
      o.last = { x: seat.x, y: seat.y, z: seat.z };
      if (o.gone > (calm ? 0.8 : 0.34) && Math.abs(seat.y) < 0.35 && o.puffs.length < PUFFS && t < 0.8) {
        o.gone = 0;
        o.puffs.push({ x: seat.x, z: seat.z, at: t });
      }
    }
    for (let i = 0; i < PUFFS; i++) {
      const f = o.puffs[i], p = f ? (t - f.at) / 0.55 : 1;
      if (!f || p >= 1) pose.scale.setScalar(0);
      else {
        pose.position.set(f.x + Math.sin(i * 2.4) * 0.22 * (0.5 + p), 0.1 + p * 0.38, f.z + Math.cos(i * 2.4) * 0.22 * (0.5 + p));
        pose.scale.setScalar((0.36 + (i % 3) * 0.12) * ease(p * 3) * (1 - p));
      }
      pose.updateMatrix();
      mesh.current.setMatrixAt(i, pose.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[dot, m.dust, PUFFS]} frustumCulled={false} raycast={none} />;
}

export const SLAM = 0.6;
/** Against a tree or a wall: a ring and splinters off it. */
export function Slam({ born, at, hard }: { born: number; at: Vec; hard: number }) {
  const g = useRef<THREE.Group>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ ring: paint('#fff3d2', 0.9), bits: paint('#d8b98a', 1) }));
  const size = 0.6 + Math.min(1.2, hard * 0.09);
  useFrame(({ camera }) => {
    const t = clock.t - born, p = t / SLAM;
    if (!g.current || !bits.current) return;
    const face = g.current.children[0]!;
    face.quaternion.copy(camera.quaternion).multiply(TILT);
    face.scale.setScalar(size * (0.3 + ease(p * 1.4) * 1.3));
    m.ring.opacity = Math.max(0, 0.9 - p * 1.6);
    m.bits.opacity = Math.max(0, 1 - p);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + i, v = 1.6 + (i % 5) * 0.7, k = (1 - Math.exp(-3 * t)) / 3;
      pose.position.set(Math.cos(a) * v * k, 0.2 + ((i % 4) * 0.7 + 1) * k * 1.6 - 4 * t * t, Math.sin(a) * v * k);
      pose.rotation.set(i + t * 9, i * 2, t * 7);
      pose.scale.setScalar((0.5 + (i % 3) * 0.5) * size * (1 - p * 0.7));
      pose.updateMatrix();
      bits.current.setMatrixAt(i, pose.matrix);
    }
    bits.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={g} position={[at.x, Math.max(0, at.y) + 0.95, at.z]}>
      <mesh geometry={flatRing} material={m.ring} renderOrder={11} raycast={none} />
      <instancedMesh ref={bits} args={[shard, m.bits, 14]} frustumCulled={false} raycast={none} />
    </group>
  );
}
/** The ring lies flat: up, to face the eye. */
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
