import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HEROES, type FoeKind, type ZoneLook, type ZoneShape } from '@towncoded/shared';
import { heroSpot, onPit, type Danger, type Descent } from './abyss';
import type { Sparks } from './pitLook';
import { RISES, SCAR, boulderMaterial, boulderShape, groundOf, risingMaterial, risingMesh, skullMaterial, skullShape, spotsOf, sweepArm, sweepMaterial, type Spot } from './pitBlows';
import { noiseTexture } from './townLight';
import { abyssSound } from '../pitSfx';
import { fightSound, isleSound, skySound } from '../sfx';
import { aside, hearing } from './walkers';

/**
 * What is about to land, drawn on the boards: a red outline that says where, a filling that says when. Always the same red
 * for what hurts, whoever does it; the inside tells what it is. Then the blow itself.
 */

const INSIDE: Record<ZoneLook, string> = { fire: '#ff7a1e', slam: '#ff4a2a', slash: '#ff6a5a', water: '#3fb4ff', web: '#f0e6ff', wind: '#bff0e6', stone: '#d9a066', thunder: '#ffe45a', claw: '#ff5a7a', curse: '#b05cff' };
const HEIGHT = 0.035;

function sheet(s: ZoneShape): THREE.BufferGeometry {
  const reach = s.s === 'wave' ? s.max + 0.6 : s.s === 'line' ? s.long : s.r;
  const wide = s.s === 'line' ? s.wide / 2 + 0.1 : reach + 0.1;
  const from = s.s === 'line' ? -0.1 : -(reach + 0.1), to = reach + 0.1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-wide, 0, from, wide, 0, from, wide, 0, to, -wide, 0, to], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
}

const armMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTint: { value: new THREE.Color() }, uTime: { value: 0 }, uA: { value: 0 }, uNoise: { value: noiseTexture() } },
  vertexShader: 'varying vec2 vUvw; varying vec3 vN; varying vec3 vV; void main() { vUvw = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform vec3 uTint; uniform float uTime, uA; uniform sampler2D uNoise; varying vec2 vUvw; varying vec3 vN; varying vec3 vV; void main() { float n = texture2D(uNoise, vec2(vUvw.x * .7 + uTime * .3, vUvw.y * 1.4 - uTime * .9)).g; float e = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(mix(uTint, vec3(1.), smoothstep(.5, .8, n) * .8 + e * .3), uA * (.35 + .5 * n + .5 * e)); }',
});
/** Flames standing at these places, always burning. */
export function Flames({ at, size = 0.8, power, cold = false }: { at: readonly Spot[]; size?: number; power: () => number; cold?: boolean }) {
  const mesh = useMemo(() => risingMesh(at, size, risingMaterial(cold ? 'cold' : 'fire')), [at, size, cold]), material = mesh.material as THREE.ShaderMaterial;
  useEffect(() => () => freed(mesh), [mesh]);
  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = clock.elapsedTime;
    material.uniforms.uA!.value = power();
    mesh.visible = power() > 0.01;
  });
  return <primitive object={mesh} dispose={null} />;
}
function freed(mesh: THREE.InstancedMesh) {
  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
  mesh.dispose();
}

function OneDanger({ d, kind, sparks, calm }: { d: Danger; kind: FoeKind | undefined; sparks: Sparks; calm: boolean }) {
  const own = d.by < HEROES, s = d.shape;
  const { shape, material } = useMemo(() => ({
    shape: sheet(s),
    material: groundOf(s, d.look, own ? '#ffd06a' : '#ff3a1c', INSIDE[d.look], (d.ends - d.lands) / 1000, d.id),
  }), [d, own, s]);
  const arm = useMemo(() => (s.s === 'sweep' || s.s === 'wave' ? armMaterial() : null), [s]);
  // Who has an arm of its own sweeps with that; the others with one of light and water.
  const limb = useMemo(() => (s.s === 'sweep' ? sweepArm(kind, s.r, s.wide, s.spin < 0 ? -1 : 1) : null), [s, kind]), dust = useRef(0);
  useEffect(() => () => limb?.dispose(), [limb]);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
    arm?.dispose();
  }, [shape, material, arm]);
  const turning = useRef<THREE.Group>(null), body = useRef<THREE.Mesh>(null), falling = useRef<THREE.Mesh>(null);
  const landed = useRef(false);
  // What stands up from the boards: flames, spray, lightning, dust.
  const rising = useMemo(() => {
    const r = RISES[d.look], at = r && s.s !== 'wave' && s.s !== 'sweep' ? spotsOf(s) : [];
    return r && at.length ? { mesh: risingMesh(calm ? at.filter((_, i) => i % 2 === 0) : at, r[1] * (own ? 0.7 : 0.95) * (s.s === 'disc' ? Math.min(1.5, 0.62 + s.r * 0.24) : s.s === 'cone' ? Math.min(1.7, 0.72 + s.r * 0.08) : 'wide' in s ? 0.7 + s.wide * 0.18 : 1), risingMaterial(r[0], r[2])), seconds: r[3], fire: d.look === 'fire' } : null;
  }, [d, s, own, calm]);
  useEffect(() => () => void (rising && freed(rising.mesh)), [rising]);
  const drops = d.look === 'stone' && s.s === 'disc' && d.lands - d.born > 500 && kind !== 'statue', skull = kind === 'gasha';
  useFrame(({ clock }) => {
    const now = performance.now(), u = material.uniforms, after = (now - d.lands) / 1000, stay = (d.ends - d.lands) / 1000;
    u.uTime!.value = clock.elapsedTime;
    u.uFill!.value = Math.min(1, (now - d.born) / Math.max(1, d.lands - d.born));
    u.uAfter!.value = Math.max(0, after);
    if (rising) {
      const v = (rising.mesh.material as THREE.ShaderMaterial).uniforms, last = Math.max(stay, rising.seconds || 0.35);
      rising.mesh.visible = after >= 0 && after < last + 0.3;
      v.uTime!.value = clock.elapsedTime + d.id * 0.31;
      v.uAge!.value = after;
      v.uA!.value = Math.min(1, after * 12) * Math.max(0, Math.min(1, (last + 0.3 - after) * 3.3)) * (own ? 0.6 : 1);
    }
    if (turning.current && s.s === 'sweep') turning.current.rotation.y = s.yaw + Math.max(0, after) * s.spin;
    if (arm && body.current) {
      arm.uniforms.uTime!.value = clock.elapsedTime;
      (arm.uniforms.uTint!.value as THREE.Color).set(INSIDE[d.look]);
      if (s.s === 'sweep') {
        arm.uniforms.uA!.value = after < 0 ? 0.25 * u.uFill!.value : Math.min(1, (stay - after) * 3);
        // The arm of a body comes up through the boards at the last, and goes back under.
        if (limb) {
          const out = Math.min(1, Math.max(0, after < 0 ? 1 + after / 0.32 : (stay - after) / 0.35));
          body.current.visible = out > 0;
          body.current.position.y = -1.7 * s.wide * (1 - out) ** 2;
          if (after > 0 && out === 1 && now - dust.current > (calm ? 130 : 55)) {
            dust.current = now;
            const a = s.yaw + after * s.spin, k = s.r * (0.35 + Math.random() * 0.6);
            sparks.throw(3, s.x + Math.sin(a) * k, 0.1, s.z + Math.cos(a) * k, { color: '#c9b19a', wide: 1.6, up: 1.5, size: 0.36, spread: 0.4, fall: 1, life: 0.6 });
          }
        } else body.current.position.y = after < 0 ? -0.5 + 0.5 * u.uFill!.value : 0;
      } else if (s.s === 'wave') {
        const r = s.r + s.speed * Math.max(0, after);
        arm.uniforms.uA!.value = after < 0 ? 0 : Math.max(0, Math.min(1, (s.max - r) * 0.6));
        body.current.scale.set(r, 1, r);
      }
    }
    if (falling.current) {
      const left = -after;
      falling.current.visible = left > -0.05 && left < 0.75;
      falling.current.position.y = 0.6 + Math.max(0, left) * 18;
      falling.current.rotation.set(left * 5, left * 3, 0);
    }
    if (after >= 0 && !landed.current) {
      landed.current = true;
      if (!own) land(d, sparks, calm);
    }
  });
  const yaw = 'yaw' in s ? s.yaw : 0;
  return (
    <group position={[s.x, HEIGHT + (d.id % 7) * 0.002, s.z]}>
      <group ref={turning} rotation={[0, yaw, 0]}>
        <mesh geometry={shape} material={material} renderOrder={2} frustumCulled={false} />
        {limb && <mesh ref={body} geometry={limb} material={sweepMaterial()} visible={false} castShadow frustumCulled={false} />}
        {s.s === 'sweep' && arm && !limb && (
          <mesh ref={body} material={arm} position={[0, 0, s.r / 2]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}><capsuleGeometry args={[s.wide * 0.36, s.r - s.wide * 0.6, 6, 14]} /></mesh>
        )}
        {rising && <primitive object={rising.mesh} dispose={null} />}
      </group>
      {s.s === 'wave' && arm && <mesh ref={body} material={arm} renderOrder={5} frustumCulled={false}><cylinderGeometry args={[1, 1.06, 0.62, 64, 1, true]} /></mesh>}
      {drops && <mesh ref={falling} geometry={skull ? skullShape() : boulderShape()} material={skull ? skullMaterial() : boulderMaterial()} scale={s.s === 'disc' ? s.r * 0.46 : 0.8} castShadow />}
    </group>
  );
}

/** The blow falls: dust, splashes, chips of wood. */
function land(d: Danger, sparks: Sparks, calm: boolean) {
  const s = d.shape, loud = hearing(s.x, s.z), n = calm ? 0.35 : 1, tint = INSIDE[d.look];
  const spots: [number, number, number][] = [];
  if (s.s === 'line') for (let i = 0; i < 5; i++) spots.push([s.x + Math.sin(s.yaw) * s.long * (i + 0.5) * 0.2, s.z + Math.cos(s.yaw) * s.long * (i + 0.5) * 0.2, s.wide / 2]);
  else if (s.s === 'cone') for (const k of [0.35, 0.75]) spots.push([s.x + Math.sin(s.yaw) * s.r * k, s.z + Math.cos(s.yaw) * s.r * k, s.r * k * s.half * 0.8]);
  else spots.push([s.x, s.z, s.s === 'disc' ? s.r * 0.8 : 1]);
  for (const [x, z, r] of spots) {
    const k = n / spots.length;
    if (d.look === 'slam' || d.look === 'stone') {
      sparks.throw(26 * k, x, 0.1, z, { color: '#e0b48a', wide: 4.5, up: 4.5, size: 0.2, spread: r, fall: 11 });
      sparks.throw(18 * k, x, 0.1, z, { color: '#8a7466', wide: 3, up: 1.4, size: 0.5, spread: r, fall: 0, life: 0.9 });
    } else if (d.look === 'water') sparks.throw(34 * k, x, 0.1, z, { color: '#8fd8ff', wide: 3, up: 6.5, size: 0.2, spread: r, fall: 13 });
    else if (d.look === 'wind') sparks.throw(30 * k, x, 0.3, z, { color: '#c8fff0', wide: 5, up: 4, size: 0.18, spread: r, fall: 0 });
    else if (d.look === 'claw' || d.look === 'slash') sparks.throw(16 * k, x, 0.8, z, { color: '#ffd0c0', wide: 4, up: 2, size: 0.13, spread: r, fall: 3, life: 0.4, along: 'yaw' in s ? [Math.sin(s.yaw) * 4, Math.cos(s.yaw) * 4] : [0, 0] });
    else if (d.look !== 'web') sparks.throw(26 * k, x, 0.2, z, { color: tint, wide: 3.4, up: 4.4, size: 0.2, spread: r, fall: d.look === 'fire' ? -1 : 3 });
  }
  const side = aside(s.x, s.z), small = s.s === 'disc' && s.r < 1.7;
  if (d.look === 'water') abyssSound('water', loud, side);
  else if (d.look === 'thunder') abyssSound('thunder', loud, side);
  else if (d.look === 'slam' || d.look === 'stone' || s.s === 'wave') abyssSound('slam', loud, side, small ? 0.45 : 0.9);
  else if (d.look === 'claw' || d.look === 'slash') fightSound('swing', loud * 0.8, 'fists', side);
  else if (d.look === 'fire') isleSound('lit', loud * 0.6, side);
  else if (d.look === 'curse') abyssSound('beam', loud, side);
  else if (d.look === 'wind') skySound('wind', loud, side);
}

/** Every danger of this moment. */
export function Dangers({ p, sparks, calm }: { p: Descent; sparks: Sparks; calm: boolean }) {
  const [ids, setIds] = useState('');
  useFrame(() => {
    const now = performance.now();
    for (const [id, d] of p.dangers) if (now > d.ends + SCAR * 1000) p.dangers.delete(id);
    const next = [...p.dangers.keys()].join(',');
    if (next !== ids) setIds(next);
  });
  return <>{ids.split(',').map((id) => { const d = p.dangers.get(Number(id)); return id && d ? <OneDanger key={id} d={d} kind={p.foes.get(d.by)?.kind} sparks={sparks} calm={calm} /> : null; })}</>;
}

const threadMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUvw; void main() { vUvw = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform float uTime; varying vec2 vUvw; void main() { float p = .5 + .5 * sin(vUvw.x * 40. - uTime * 14.); gl_FragColor = vec4(mix(vec3(1., .55, .68), vec3(1.), p), .85); }',
});
/** The thread that ties two players, or one to a peg. */
export function Thread({ p }: { p: Descent }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = p.thread, m = mesh.current;
    if (!m) return;
    const a = t && heroSpot(p, t.a), b = t && (t.b == null ? { x: t.x, y: 0, z: t.z } : heroSpot(p, t.b));
    m.visible = !!(a && b);
    if (!a || !b) return;
    threadMaterial.uniforms.uTime!.value = clock.elapsedTime;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, long = Math.hypot(dx, dy, dz) || 0.01;
    m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.75, (a.z + b.z) / 2);
    m.rotation.set(0, Math.atan2(dx, dz) - Math.PI / 2, Math.asin(dy / long), 'YXZ');
    m.scale.set(long, 1, 1);
  });
  return <mesh ref={mesh} material={threadMaterial} visible={false} renderOrder={6}><boxGeometry args={[1, 0.05, 0.05]} /></mesh>;
}

const streak = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
  vertexShader: 'attribute float seed; uniform float uTime; varying vec2 vUvw; varying float vS; void main() { vUvw = uv; vS = seed; vec3 p = position; p.z += (fract(seed * 7.3 + uTime * (.9 + seed)) - .5) * 34.; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
  fragmentShader: 'uniform float uA; varying vec2 vUvw; varying float vS; void main() { float a = smoothstep(0., .5, vUvw.y) * smoothstep(1., .6, vUvw.y) * smoothstep(0., .5, vUvw.x) * smoothstep(1., .5, vUvw.x); gl_FragColor = vec4(vec3(.8, .95, 1.) * a * uA * .7, a * uA); }',
});
/** The wind that pushes everybody. */
export function Gusts({ p }: { p: Descent }) {
  const mesh = useRef<THREE.Mesh>(null);
  const shape = useMemo(() => {
    const at: number[] = [], uv: number[] = [], seed: number[] = [], index: number[] = [];
    for (let i = 0; i < 70; i++) {
      const x = (Math.random() - 0.5) * 28, y = 0.2 + Math.random() * 4.4, long = 2 + Math.random() * 3.5, k = at.length / 3;
      at.push(x - 0.035, y, -long / 2, x + 0.035, y, -long / 2, x + 0.035, y, long / 2, x - 0.035, y, long / 2);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      seed.push(...Array(4).fill(Math.random()));
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
    g.setIndex(index);
    return g;
  }, []);
  useFrame(({ clock, camera }, dt) => {
    const g = p.gust, on = g && performance.now() < g.until, a = streak.uniforms.uA!;
    a.value += ((on ? 1 : 0) - a.value) * Math.min(1, dt * 7);
    streak.uniforms.uTime!.value = clock.elapsedTime;
    const m = mesh.current!;
    m.visible = a.value > 0.02;
    if (g) m.rotation.y = Math.atan2(g.dx, g.dz);
    m.position.set(camera.position.x * 0.5, 0, camera.position.z * 0.5);
  });
  return <mesh ref={mesh} geometry={shape} material={streak} visible={false} frustumCulled={false} renderOrder={6} />;
}

/** Sparks of what is not a blow; its sounds are in `pitSfx.ts`. */
export function useCommotion(sparks: Sparks) {
  useEffect(() => onPit((e, p) => {
    if (e.k === 'dead') {
      const f = p.fallen.find((o) => o.slot === e.slot);
      if (!f) return;
      if (e.how === 'burst') sparks.throw(50, f.at.x, 0.8, f.at.z, { color: '#9ad8ff', wide: 6, up: 5, size: 0.3 });
      else if (e.how !== 'fall') sparks.throw(f.max > 100 ? 90 : 30, f.at.x, f.at.y + 0.9, f.at.z, { color: '#c9a2ff', wide: 2.6, up: 3.4, size: 0.24, fall: -1.5, life: 1.2, spread: f.max > 100 ? 1.2 : 0.4 });
    } else if (e.k === 'unison') sparks.throw(80, e.x, 1.1, e.z, { color: '#ffe9a0', wide: 8, up: 6, size: 0.34 });
    else if (e.k === 'foe') sparks.throw(16, e.x, 0.2, e.z, { color: '#b05cff', wide: 1.8, up: 3.4, size: 0.24, fall: -1, spread: 0.6 });
  }), [sparks]);
}
