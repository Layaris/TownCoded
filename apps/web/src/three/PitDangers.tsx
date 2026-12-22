import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HEROES, type ZoneLook, type ZoneShape } from '@towncoded/shared';
import { heroSpot, onPit, type Danger, type Descent } from './abyss';
import { lump } from './isleShapes';
import type { Sparks } from './pitLook';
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

const VERTEX = 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAGMENT = /* glsl */ `
  uniform vec3 uEdge, uTint; uniform vec4 uSize; uniform float uKind, uFill, uAfter, uStay, uTime, uLook; uniform sampler2D uNoise; varying vec2 vAt;
  // How far inside the border, in tiles; and how far along it fills (0 to 1).
  vec2 field(vec2 p) {
    float far = length(p);
    if (uKind < .5) return vec2(uSize.x - far, far / uSize.x);
    if (uKind < 1.5) {
      float a = abs(atan(p.x, p.y)), side = far * sin(clamp(uSize.y - a, -1.57, 1.57));
      return vec2(min(uSize.x - far, side), far / uSize.x);
    }
    if (uKind < 2.5) return vec2(min(min(p.y, uSize.x - p.y), uSize.y * .5 - abs(p.x)), p.y / uSize.x);
    float r = uSize.x + uSize.y * uAfter;
    return vec2(uAfter > 0. ? .42 - abs(far - r) : uSize.x + .6 - far, far / (uSize.x + .6));
  }
  void main() {
    vec2 f = field(vAt); float w = fwidth(f.x) + .004;
    float in1 = smoothstep(-w, w, f.x); if (in1 < .01) discard;
    float line = smoothstep(.085 + w, .085 - w, f.x), glow = exp(-f.x * 4.5);
    float n = texture2D(uNoise, vAt * .13 + uTime * .05).g, m = texture2D(uNoise, vAt * .22 - vec2(0., uTime * .11)).r;
    vec3 c = uEdge; float a = 0.;
    if (uAfter <= 0.) {
      float full = smoothstep(uFill + .015, uFill - .015, f.y), front = smoothstep(.07, .0, abs(f.y - uFill)) * step(uFill, .995);
      a = .16 + .30 * full * (.75 + .5 * n) + .75 * front + .30 * glow * (.7 + .3 * sin(uTime * 13.));
      c = mix(uEdge, uTint, .55 * full * n) + .5 * front;
      // The last moment is white: now.
      float now = smoothstep(.86, 1., uFill); c = mix(c, vec3(1., .93, .8), now * .55); a += now * .22;
      a = max(a, line);
    } else {
      float gone = uStay > 0. ? smoothstep(1., .82, uAfter / uStay) : 1. - smoothstep(0., .34, uAfter);
      float flash = exp(-uAfter * 9.);
      c = uTint; a = gone * (.22 + .5 * smoothstep(.35, .7, n * .6 + m * .5)) + flash * .7;
      if (uLook < .5) { c = mix(vec3(.75, .10, .02), vec3(1., .78, .25), smoothstep(.4, .75, n * .55 + m * .55)); a = gone * (.45 + .4 * n); }
      else if (uLook < 1.5) {
        // A web: rays and rings, not quite even.
        float ang = atan(vAt.x, vAt.y) / 6.2831853 * 11., far = length(vAt), ray = smoothstep(.10, .02, abs(fract(ang) - .5) * far * .57), rings = smoothstep(.10, .02, abs(fract(far * 2.1 + .16 * cos((fract(ang) - .5) * 6.28)) - .5) * .48);
        c = vec3(.93, .9, 1.); a = gone * (max(ray, rings) * .85 + .12);
      } else if (uLook < 2.5) { float rip = .5 + .5 * sin(length(vAt) * 9. - uTime * 11.); a = gone * (.25 + .35 * rip + .3 * n); c = mix(uTint, vec3(.9, .98, 1.), rip * .5); }
      if (uKind > 2.5) { a = gone * smoothstep(0., .3, f.x); c = mix(uTint, vec3(1.), smoothstep(.18, .4, f.x)); }
      a = max(a, line * gone * .8);
      c = mix(c, vec3(1.), flash * .6);
    }
    gl_FragColor = vec4(c, clamp(a, 0., .94) * in1);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const LOOK_ID: Partial<Record<ZoneLook, number>> = { fire: 0, web: 1, water: 2 };

function sheet(s: ZoneShape): THREE.BufferGeometry {
  const reach = s.s === 'wave' ? s.max + 0.6 : s.s === 'line' ? s.long : s.r;
  const wide = s.s === 'line' ? s.wide / 2 + 0.1 : reach + 0.1;
  const from = s.s === 'line' ? -0.1 : -(reach + 0.1), to = reach + 0.1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-wide, 0, from, wide, 0, from, wide, 0, to, -wide, 0, to], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
}

const boulder = () => (rock ??= lump(1, 'pit-rock', 0.3, 2));
let rock: THREE.BufferGeometry | undefined;
const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#8c7a6e', roughness: 0.95, flatShading: true });
const armMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTint: { value: new THREE.Color() }, uTime: { value: 0 }, uA: { value: 0 }, uNoise: { value: noiseTexture() } },
  vertexShader: 'varying vec2 vUvw; varying vec3 vN; varying vec3 vV; void main() { vUvw = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform vec3 uTint; uniform float uTime, uA; uniform sampler2D uNoise; varying vec2 vUvw; varying vec3 vN; varying vec3 vV; void main() { float n = texture2D(uNoise, vec2(vUvw.x * .7 + uTime * .3, vUvw.y * 1.4 - uTime * .9)).g; float e = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(mix(uTint, vec3(1.), smoothstep(.5, .8, n) * .8 + e * .3), uA * (.35 + .5 * n + .5 * e)); }',
});
const FLAME_VERTEX = 'varying vec2 vUvw; varying float vSeed; attribute float seed; uniform float uTime; void main() { vUvw = uv; vSeed = seed; vec4 o = instanceMatrix * vec4(0., 0., 0., 1.); vec4 m = modelViewMatrix * o; float k = length(instanceMatrix[0].xyz); m.xy += vec2(position.x, position.y) * k; gl_Position = projectionMatrix * m; }';
export const flameMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uNoise: { value: noiseTexture() }, uCold: { value: 0 } }, vertexShader: FLAME_VERTEX,
  fragmentShader: 'uniform float uTime, uA, uCold; uniform sampler2D uNoise; varying vec2 vUvw; varying float vSeed; void main() { vec2 p = vec2((vUvw.x - .5) * 2., vUvw.y); float n = texture2D(uNoise, vec2(p.x * .22 + vSeed, p.y * .3 - uTime * .75)).g - .5; p.x += n * 1.1 * p.y; float w = .62 * sqrt(max(0., p.y * 1.5 + .03)) * (1. - p.y); float d = abs(p.x) / max(w, .02); float a = smoothstep(1., .35, d) * smoothstep(0., .06, p.y); vec3 c = mix(vec3(1., .22, .03), vec3(1., .72, .2), smoothstep(.9, .3, d + p.y * .6)); c = mix(c, vec3(1., .96, .75), smoothstep(.45, .1, d + p.y * .5)); if (uCold > .5) c = c.bgr * vec3(.8, .75, 1.1); gl_FragColor = vec4(c * a * uA * 1.5, a * uA); }',
});
const flameShape = () => {
  const g = new THREE.PlaneGeometry(1, 1.5).translate(0, 0.72, 0) as THREE.BufferGeometry;
  return g;
};
/** Flames standing at these places. */
export function Flames({ at, size = 0.8, power, cold = false }: { at: readonly (readonly [number, number, number?])[]; size?: number; power: () => number; cold?: boolean }) {
  const { mesh, material } = useMemo(() => {
    const g = flameShape(), material = flameMaterial();
    material.uniforms.uCold!.value = cold ? 1 : 0;
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from(at, (_, i) => (i * 0.37) % 1), 1));
    const mesh = new THREE.InstancedMesh(g, material, at.length), o = new THREE.Object3D();
    at.forEach(([x, z, y = 0], i) => {
      o.position.set(x, y, z);
      o.scale.setScalar(size * (0.75 + ((i * 7) % 5) * 0.12));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return { mesh, material };
  }, [at, size, cold]);
  useEffect(() => () => {
    mesh.geometry.dispose();
    material.dispose();
    mesh.dispose();
  }, [mesh, material]);
  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = clock.elapsedTime;
    material.uniforms.uA!.value = power();
    mesh.visible = power() > 0.01;
  });
  return <primitive object={mesh} dispose={null} />;
}
/** Where the flames of a fire stand. */
function hearths(s: ZoneShape): [number, number][] {
  const out: [number, number][] = [];
  if (s.s === 'disc') for (let i = 0, n = s.r < 1 ? 3 : 9; i < n; i++) { const a = i * 2.4, d = s.r * 0.82 * Math.sqrt((i + 0.4) / n); out.push([Math.sin(a) * d, Math.cos(a) * d]); }
  else if (s.s === 'cone') for (let i = 0; i < 12; i++) { const d = s.r * Math.sqrt((i + 0.8) / 12.5), a = (((i * 0.618) % 1) * 2 - 1) * s.half * 0.85; out.push([Math.sin(a) * d, Math.cos(a) * d]); }
  else if (s.s === 'line') for (let i = 0, n = Math.ceil(s.long * 1.6); i < n; i++) out.push([(((i * 0.618) % 1) - 0.5) * s.wide * 0.8, ((i + 0.5) / n) * s.long]);
  return out;
}

function OneDanger({ d, sparks, calm }: { d: Danger; sparks: Sparks; calm: boolean }) {
  const own = d.by < HEROES, s = d.shape;
  const { shape, material } = useMemo(() => ({
    shape: sheet(s),
    material: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        uEdge: { value: new THREE.Color(own ? '#ffd06a' : '#ff3a1c') }, uTint: { value: new THREE.Color(INSIDE[d.look]) }, uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uFill: { value: 0 }, uAfter: { value: 0 }, uLook: { value: LOOK_ID[d.look] ?? 9 },
        uStay: { value: (d.ends - d.lands) / 1000 }, uKind: { value: { disc: 0, cone: 1, line: 2, wave: 3, sweep: 2 }[s.s] },
        uSize: { value: s.s === 'disc' ? new THREE.Vector4(s.r) : s.s === 'cone' ? new THREE.Vector4(s.r, s.half) : s.s === 'line' ? new THREE.Vector4(s.long, s.wide) : s.s === 'wave' ? new THREE.Vector4(s.r, s.speed) : new THREE.Vector4(s.r, s.wide) },
      },
    }),
  }), [d, own, s]);
  const arm = useMemo(() => (s.s === 'sweep' || s.s === 'wave' ? armMaterial() : null), [s]);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
    arm?.dispose();
  }, [shape, material, arm]);
  const turning = useRef<THREE.Group>(null), body = useRef<THREE.Mesh>(null), falling = useRef<THREE.Mesh>(null);
  const landed = useRef(false);
  const fires = useMemo(() => (d.look === 'fire' && d.ends - d.lands > 300 ? hearths(s) : null), [d, s]);
  const burning = useRef(0);
  const drops = d.look === 'stone' && s.s === 'disc' && d.lands - d.born > 500;
  useFrame(({ clock }) => {
    const now = performance.now(), u = material.uniforms, after = (now - d.lands) / 1000, stay = (d.ends - d.lands) / 1000;
    u.uTime!.value = clock.elapsedTime;
    u.uFill!.value = Math.min(1, (now - d.born) / Math.max(1, d.lands - d.born));
    u.uAfter!.value = Math.max(0, after);
    burning.current = after < 0 ? 0 : Math.min(1, after * 6) * Math.max(0, Math.min(1, (stay - after) * 3));
    if (turning.current && s.s === 'sweep') turning.current.rotation.y = s.yaw + Math.max(0, after) * s.spin;
    if (arm && body.current) {
      arm.uniforms.uTime!.value = clock.elapsedTime;
      (arm.uniforms.uTint!.value as THREE.Color).set(INSIDE[d.look]);
      if (s.s === 'sweep') {
        arm.uniforms.uA!.value = after < 0 ? 0.25 * u.uFill!.value : Math.min(1, (stay - after) * 3);
        body.current.position.y = after < 0 ? -0.5 + 0.5 * u.uFill!.value : 0;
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
        {s.s === 'sweep' && arm && (
          <mesh ref={body} material={arm} position={[0, 0, s.r / 2]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}><capsuleGeometry args={[s.wide * 0.36, s.r - s.wide * 0.6, 6, 14]} /></mesh>
        )}
        {fires && <Flames at={fires} size={own ? 0.5 : 0.85} power={() => burning.current} />}
      </group>
      {s.s === 'wave' && arm && <mesh ref={body} material={arm} renderOrder={5} frustumCulled={false}><cylinderGeometry args={[1, 1.06, 0.62, 64, 1, true]} /></mesh>}
      {drops && <mesh ref={falling} geometry={boulder()} material={stoneMaterial} scale={s.s === 'disc' ? s.r * 0.5 : 0.8} castShadow />}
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
    for (const [id, d] of p.dangers) if (now > d.ends + 340) p.dangers.delete(id);
    const next = [...p.dangers.keys()].join(',');
    if (next !== ids) setIds(next);
  });
  return <>{ids.split(',').map((id) => { const d = p.dangers.get(Number(id)); return id && d ? <OneDanger key={id} d={d} sparks={sparks} calm={calm} /> : null; })}</>;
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
