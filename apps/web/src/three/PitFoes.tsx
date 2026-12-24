import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { CHAMPIONS, RULES, YOKAI, type AgentView, type FoeKind } from '@towncoded/shared';
import { isSmall, type Descent, type FoeSeen } from './abyss';
import { Character } from './Character';
import { CreatureBody, creatureFor } from './creature';
import { FOE_SCALE, FoeMind } from './foeMotion';
import { seats } from './fights';
import { enableMeshopt } from './gltf';
import type { Build } from './petRig';
import { foeCoat } from './pitCoat';
import { boulderMaterial, boulderShape } from './pitBlows';
import { noiseTexture } from './townLight';

/** Whoever lives in the pagoda, drawn where the server says and moving by itself. */

const BOSSES = new Set<string>(YOKAI.map((y) => y.id));
const isLord = (kind: FoeKind) => BOSSES.has(kind) || kind in RULES.abyss.next.lords;
export const modelOf = (kind: FoeKind) => creatureFor(BOSSES.has(kind) ? `yokai:${kind}` : kind === 'red' || kind === 'blue' ? `foe:oni_${kind}` : `foe:${kind}`);
/** Asked for while the players are still at the gate. */
export const preloadFoes = (kinds: readonly FoeKind[]) => kinds.forEach((k) => { const m = modelOf(k); if (m) useLoader.preload(GLTFLoader, m.url, enableMeshopt); });

/** How high the bar hangs over it. */
const TALL: Partial<Record<FoeKind, number>> = { lantern: 1.7, umbrella: 1.75, wisp: 1.3, armour: 2.1, crow: 1.2, spider: 0.95, double: 2, red: 3.6, blue: 3.6, jelly: 1.95, drowned: 2.05, shark: 2.45, shell: 1.95, bones: 1.95, weasel: 1.75, cloth: 1.8, tree: 3, wheel: 2.1, statue: 2.6, thunder: 1.95, rat: 1.7, fugu: 1.75, well: 2.3, drum: 2.1, octopus: 3.9, rider: 3.8, fujin: 4.1 };

const barShape = new THREE.PlaneGeometry(1, 0.13);
const barMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, uniforms: { uLeft: { value: 1 }, uGhost: { value: 1 }, uA: { value: 0 }, uTint: { value: new THREE.Color('#ff5d48') } },
  vertexShader: 'varying vec2 vUvw; void main() { vUvw = uv; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * vec2(1.05, 1.); gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform float uLeft, uGhost, uA; uniform vec3 uTint; varying vec2 vUvw; void main() { vec2 q = (vUvw - .5) * vec2(1.05, .13), b = abs(q) - vec2(.46, .0); float d = length(max(b, 0.)) - .055; float w = fwidth(d); float all = smoothstep(w, -w, d), in1 = smoothstep(w, -w, d + .018); vec3 c = vec3(.05, .03, .06); float x = vUvw.x; vec3 full = uTint * (.85 + .4 * vUvw.y); c = mix(c, vec3(1., .92, .8), in1 * step(x, uGhost)); c = mix(c, full, in1 * step(x, uLeft)); gl_FragColor = vec4(c, all * uA * .92); }',
});
function Bar({ f, y }: { f: FoeSeen; y: number }) {
  const material = useMemo(() => {
    const m = barMaterial();
    if (f.kind === 'blue') (m.uniforms.uTint!.value as THREE.Color).set('#5d9bff');
    return m;
  }, [f]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    const u = material.uniforms, left = Math.max(0, f.hp / f.max);
    u.uLeft!.value = left;
    u.uGhost!.value = Math.max(left, u.uGhost!.value - dt * 0.6);
    const on = left < 0.999 && !f.dead && f.pose !== 'hide';
    u.uA!.value += ((on ? 1 : 0) - u.uA!.value) * Math.min(1, dt * 9);
  });
  return <mesh geometry={barShape} material={material} position={[0, y, 0]} renderOrder={9} frustumCulled={false} />;
}

const shade = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: {}, vertexShader: 'varying vec2 vUvw; void main() { vUvw = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec2 vUvw; void main() { float a = smoothstep(1., .1, length(vUvw - .5) * 2.); gl_FragColor = vec4(0., 0., .02, a * .55); }',
});
/** Under a lord the boards smoke with its own colour; more when it is hurt to the quick. Never red and never with a border: those are the blows. */
const lordShade = (tint: string) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uRage: { value: 0 }, uTint: { value: new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), 0.12) }, uNoise: { value: noiseTexture() } }, vertexShader: shade.vertexShader,
  fragmentShader: /* glsl */ `uniform float uTime, uRage; uniform vec3 uTint; uniform sampler2D uNoise; varying vec2 vUvw;
    void main() {
      vec2 p = (vUvw - .5) * 2.; float r = length(p), a = atan(p.x, p.y) / 6.2831853, dark = smoothstep(.62, .06, r) * .6;
      float n = texture2D(uNoise, vec2(a * 2. + uTime * .03, r * .55 - uTime * .10)).r * .6 + texture2D(uNoise, vec2(a * 5. - uTime * .05, r * .9 - uTime * .17)).g * .4;
      float smoke = smoothstep(.42, .78, n + .16 * uRage) * smoothstep(1., .55, r) * smoothstep(.2, .6, r) * (.24 + .42 * uRage);
      gl_FragColor = vec4(mix(vec3(0., 0., .02), uTint, smoke / max(.001, smoke + dark)), min(.9, smoke + dark * (1. - smoke)));
      #include <colorspace_fragment>
    }`,
});
const shadeShape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function Sculpted({ f, lite, rim }: { f: FoeSeen; lite: boolean; rim: string }) {
  const look = modelOf(f.kind)!;
  const { scene, asset } = useLoader(GLTFLoader, look.url, enableMeshopt);
  const body = useMemo(() => new CreatureBody(scene, (asset.extras as { build: Build }).build, { tint: null, castShadow: !lite, receiveShadow: true }), [scene, asset, lite]);
  const mind = useMemo(() => new FoeMind(body, f.kind), [body, f.kind]);
  const coat = useMemo(() => foeCoat(body, rim, isSmall(f.kind) ? 0.75 : 1, !isSmall(f.kind) || CHAMPIONS.includes(f.kind)), [body, rim, f.kind]);
  useEffect(() => () => {
    coat.dispose();
    body.dispose();
  }, [body, coat]);
  const lord = isLord(f.kind), smoke = useMemo(() => (lord ? lordShade(rim) : null), [lord, rim]);
  useEffect(() => () => smoke?.dispose(), [smoke]);
  const place = useRef<THREE.Group>(null), sway = useRef<THREE.Group>(null), ground = useRef<THREE.Mesh>(null);
  const life = useRef({ stride: 0, speed: 0, falls: 0 });
  const size = FOE_SCALE[f.kind] ?? 1, big = !isSmall(f.kind);
  const boulder = f.kind === 'blue' ? boulderShape() : null;
  const held = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    const now = performance.now(), { at, to } = f, l = life.current, g = place.current!, s = sway.current!;
    const k = 1 - Math.exp(-dt * 13), px = at.x, pz = at.z;
    if (Math.hypot(to.x - at.x, to.z - at.z) > 5) Object.assign(at, { x: to.x, z: to.z });
    at.x += (to.x - at.x) * k;
    at.z += (to.z - at.z) * k;
    at.y += (to.y - at.y) * (1 - Math.exp(-dt * 16));
    at.yaw += (THREE.MathUtils.euclideanModulo(to.yaw - at.yaw + Math.PI, Math.PI * 2) - Math.PI) * (1 - Math.exp(-dt * 11));
    const moved = dt > 0 ? Math.hypot(at.x - px, at.z - pz) / dt : 0;
    l.speed += (Math.min(9, moved) - l.speed) * Math.min(1, dt * 10);
    l.stride += (l.speed * dt * 2.6) / Math.max(0.8, big ? size * 0.9 : size);
    if (!f.dead) seats.set(f.handle, { x: at.x, y: at.y, z: at.z, yaw: at.yaw });
    const o = mind.move({ pose: f.dead ? 'down' : f.pose, t: (now - f.since) / 1000, now: now / 1000, dt, speed: l.speed, stride: l.stride, hurt: Math.max(0, 1 - (now - f.hurt) / 220), seed: f.slot * 1.7 });
    let here = o.here, sink = 0, gone = 0;
    if (f.dead) {
      const t = (now - f.dead.at) / 1000;
      if (f.dead.how === 'fall') sink = 9 * t * t;
      else if (f.dead.how === 'burst') here *= Math.max(0, 1 + t * 3 - t * t * 40);
      // It burns away from the edges, like paper.
      else gone = Math.max(0, t - (big ? 0.5 : 0.1)) * (big ? 0.85 : 1.6);
    } else gone = 1 - (now - f.born) / (big ? 1100 : 600);
    coat.set(gone, Math.max(0, 1 - (now - f.hurt) / 200));
    g.position.set(at.x, at.y - sink, at.z);
    g.rotation.y = at.yaw;
    g.visible = here > 0.01 && gone < 1;
    s.position.set(0, o.y * size, o.z);
    s.rotation.set(o.lean, o.turn, o.roll);
    s.scale.set(size * o.wide * here, size * o.tall * here, size * o.wide * here);
    body.detail(lite && !big);
    if (ground.current) {
      ground.current.position.y = -at.y + sink + 0.02;
      ground.current.scale.setScalar(Math.max(0.01, (lord ? 5.4 : big ? 3 : 1.35) * here * (1 - Math.max(0, gone)) * Math.max(0.3, 1 - at.y * 0.14)));
      ground.current.visible = f.kind !== 'umibozu' && !sink && f.pose !== 'hide';
    }
    if (smoke) {
      smoke.uniforms.uTime!.value = now / 1000;
      smoke.uniforms.uRage!.value += ((f.hp < f.max / 2 ? 1 : 0) - smoke.uniforms.uRage!.value) * Math.min(1, dt * 2);
    }
    if (held.current) held.current.visible = f.pose === 'wind' && !f.dead;
  });
  return (
    <group ref={place}>
      <group ref={sway}>
        <primitive object={body.root} dispose={null} />
        {boulder && <mesh ref={held} geometry={boulder} material={boulderMaterial()} scale={0.55} position={[0, 2.5, 0.2]} visible={false} castShadow />}
      </group>
      <mesh ref={ground} geometry={shadeShape} material={smoke ?? shade} renderOrder={1} />
      {(isSmall(f.kind) || f.kind === 'red' || f.kind === 'blue' || CHAMPIONS.includes(f.kind)) && <Bar f={f} y={TALL[f.kind] ?? 2} />}
    </group>
  );
}

const tails = () => (tailShape ??= new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.02, -0.25], [0, 0.22, -0.42], [0, 0.45, -0.36], [0, 0.6, -0.42]].map((p) => new THREE.Vector3(...(p as [number, number, number])))), 18, 0.045, 7));
let tailShape: THREE.BufferGeometry | undefined;
const fur = new THREE.MeshStandardMaterial({ color: '#4a3a58', roughness: 0.9, emissive: '#6a3aa0', emissiveIntensity: 0.4 });

/** The cat of the ghosts takes the look of a player: the real one keeps its two tails. */
function Double({ f, agent }: { f: FoeSeen; agent: AgentView }) {
  const [target] = useState(() => new THREE.Vector3(f.to.x, 0, f.to.z));
  const own = useMemo(() => ({ ...agent, handle: f.handle, name: agent.name, status: 'home' as const, mount: null, steed: undefined } as AgentView), [agent, f.handle]);
  const tag = useRef<THREE.Group>(null), pair = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    const k = 1 - Math.exp(-dt * 12);
    f.at.x += (f.to.x - f.at.x) * k;
    f.at.z += (f.to.z - f.at.z) * k;
    f.at.y = f.to.y;
    f.at.yaw = f.to.yaw;
    if (!f.dead) seats.set(f.handle, { ...f.at });
    tag.current?.position.set(f.at.x, f.at.y, f.at.z);
    if (tag.current) tag.current.rotation.y = f.at.yaw;
    pair.current?.children.forEach((o, i) => o.rotation.set(0, (i ? 1 : -1) * 0.35 + Math.sin(clock.elapsedTime * 3 + i) * 0.2, 0));
  });
  return (
    <>
      {!f.dead && <Character agent={own} target={target} now={Date.now()} showLabel={false} />}
      <group ref={tag}>
        {f.real && !f.dead && <group ref={pair} position={[0, 0.5, -0.12]}>{[0, 1].map((i) => <mesh key={i} geometry={tails()} material={fur} />)}</group>}
        <Bar f={f} y={2} />
      </group>
    </>
  );
}

export function Foes({ p, agents, lite, rim }: { p: Descent; agents: readonly (AgentView | undefined)[]; lite: boolean; rim: string }) {
  const [, look] = useState('');
  useFrame(() => {
    const now = performance.now();
    if (p.fallen.some((f) => now - f.dead!.at > 1900)) p.fallen = p.fallen.filter((f) => now - f.dead!.at <= 1900);
    look([...p.foes.values(), ...p.fallen].map((f) => `${f.slot}:${f.born}`).join());
  });
  // Those who fall stay the same drawing: they are not made again.
  return (
    <>
      {[...p.foes.values(), ...p.fallen].map((f) => (
        <Suspense key={`${f.slot}:${f.born}`} fallback={null}>
          {f.kind === 'double' ? agents[f.like ?? 0] && <Double f={f} agent={agents[f.like ?? 0]!} /> : <Sculpted f={f} lite={lite} rim={rim} />}
        </Suspense>
      ))}
    </>
  );
}
