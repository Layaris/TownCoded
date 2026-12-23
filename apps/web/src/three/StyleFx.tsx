import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { type FightStyle } from '@towncoded/shared';
import { acts, clock, seats } from './fights';
import { type Special } from './fightStyles';
import { TAU, beam, bladeMaterial, crescent, ease, emberPaint, flatRing, paint, pillarMaterial, square, sweep, thinRing, useOwn, type Vec } from './fightShapes';
import { glowTexture } from './voxel';

/** The trails of the weapons. Same times and same reach as bare hands: only what is seen changes. The colours are the aura's. */
type Armed = Exclude<FightStyle, 'fists'>;
const pose = new THREE.Object3D();
const none = () => null;

// A long thin diamond pointing ahead: the thrust of a spear.
const needle = (() => {
  const g = new THREE.BufferGeometry();
  const w = 0.13, at: number[] = [], uv: number[] = [];
  for (const [x, y] of [[1, 0], [0, 1]] as const) {
    const tri = (p: number[][]) => p.forEach(([k, side, z]) => (at.push(x * side! * w * k!, y * side! * w * k!, z!), uv.push(z!, Math.abs(side! * k!))));
    tri([[0, 0, 0], [1, 1, 0.72], [0, 0, 1]]);
    tri([[0, 0, 0], [0, 0, 1], [1, -1, 0.72]]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
})();
const needleMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { p: { value: 0 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float p; uniform vec3 color, light; varying vec2 v;
      void main(){
        float core = 1.-v.y;
        float a = smoothstep(p*1.3-.55, p*1.3, v.x) * (.35+.65*core) * (1.-smoothstep(.6,1.,p));
        if(a<.01) discard;
        gl_FragColor = vec4(mix(color, light, smoothstep(.35,.95,core)), a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
const pearl = new THREE.IcosahedronGeometry(0.12, 2);
const leaf = new THREE.CircleGeometry(0.11, 5).scale(1, 0.45, 1);
/** Prayer beads of light: amber with a pale heart. */
const amber = () => ({ bead: emberPaint('#ffa52e', 1), heart: emberPaint('#fff3cf', 1), halo: emberPaint('#ff7a2a', 0.5) });

function Beads({ m, count, place }: { m: ReturnType<typeof amber>; count: number; place: (i: number, o: THREE.Object3D) => void }) {
  const parts = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  useFrame(() => {
    for (let i = 0; i < count; i++) {
      pose.rotation.set(0, 0, 0);
      place(i, pose);
      const size = pose.scale.x;
      parts.forEach((r, k) => {
        if (!r.current) return;
        pose.scale.setScalar(size * [1.15, 0.6, 2.1][k]!);
        pose.updateMatrix();
        r.current.setMatrixAt(i, pose.matrix);
      });
    }
    for (const r of parts) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {[m.bead, m.heart, m.halo].map((x, k) => <instancedMesh key={k} ref={parts[k]} args={[pearl, x, count]} renderOrder={k === 1 ? 9 : 8} frustumCulled={false} raycast={none} />)}
    </>
  );
}

/** A quick blow. `n` is its place in the chain: 0 and 1, then 2, the one that throws. */
export function StyleSlash({ born, life, handle, n, style, arm }: { born: number; life: number; handle: string; n: number; style: Special; arm: Armed }) {
  const g = useRef<THREE.Group>(null);
  const last = n === 2;
  const m = useOwn(() => ({ blade: bladeMaterial(style.color, style.light), echo: bladeMaterial(style.light, '#ffffff'), tip: needleMaterial(style.color, '#ffffff'), ring: paint(style.light, 0.9), leaf: paint(style.light, 0.95), ...amber() }));
  const rings = useRef<THREE.Group>(null);
  const leaves = useRef<THREE.InstancedMesh>(null);
  const COUNT = arm === 'fan' ? (last ? 22 : 10) : 0;
  useFrame(() => {
    const seat = seats.get(handle);
    if (!g.current || !seat) return;
    const p = (clock.t - born) / life;
    g.current.position.set(seat.x, seat.y, seat.z);
    g.current.rotation.set(0, seat.yaw + (last && arm !== 'fan' ? 0.6 - p * 2.4 : last ? -p * 7 : 0), 0);
    m.blade.uniforms.p!.value = p;
    m.echo.uniforms.p!.value = Math.max(0, p * 1.15 - 0.15);
    m.tip.uniforms.p!.value = p;
    m.ring.opacity = Math.max(0, 0.9 - p);
    rings.current?.children.forEach((r, i) => {
      r.scale.setScalar(0.1 + ease(p * 1.4 - i * 0.12) * (0.34 + i * 0.14));
      r.position.z = 0.9 + i * 0.5 + p * 0.5;
    });
    if (!leaves.current) return;
    for (let i = 0; i < COUNT; i++) {
      const a = (last ? (i / COUNT) * TAU : -1.2 + (i / COUNT) * 2.4) + p * (n === 1 ? -1.6 : 1.6);
      const r = 0.9 + ease(p) * (0.7 + (i % 3) * 0.25);
      pose.position.set(Math.sin(a) * r, 0.8 + (i % 4) * 0.16 + p * 0.3, Math.cos(a) * r);
      pose.rotation.set(i + p * 9, a, i * 2 + p * 7);
      pose.scale.setScalar(Math.sin(Math.PI * Math.min(1, 0.15 + p * 0.85)));
      pose.updateMatrix();
      leaves.current.setMatrixAt(i, pose.matrix);
    }
    leaves.current.instanceMatrix.needsUpdate = true;
  });
  const cut = (key: number, y: number, turn: [number, number, number], size: number, flip = false, echo = false, round = false) => (
    <mesh key={key} geometry={round ? sweep : crescent} material={echo ? m.echo : m.blade} position-y={y} rotation={turn} scale={[flip ? -size : size, size, size]} raycast={none} />
  );
  return (
    <group ref={g}>
      {arm === 'bokken' && (last
        ? [cut(0, 1, [0.1, 0, 0.12], 1.9, true, false, true), cut(1, 1.03, [0.1, 0, 0.12], 1.62, true, true, true)]
        : n === 0 ? [cut(0, 1, [0, 0, -Math.PI / 2 + 0.28], 1.75), cut(1, 1, [0, 0, -Math.PI / 2 + 0.28], 1.5, false, true)] : [cut(0, 0.95, [0.04, 0, 0.12], 1.75, true), cut(1, 0.95, [0.04, 0, 0.12], 1.5, true, true)])}
      {arm === 'fan' && [0.62, 0.95, 1.28].map((y, i) => cut(i, y, [0.05 - i * 0.12, last ? (i * TAU) / 3 : 0, (n === 1 ? -1 : 1) * (0.3 - i * 0.16)], (last ? 1.8 : 1.45) - i * 0.16, n === 1, i === 1))}
      {arm === 'fan' && <instancedMesh ref={leaves} args={[leaf, m.leaf, COUNT]} frustumCulled={false} raycast={none} />}
      {arm === 'spear' && (last
        ? [cut(0, 0.85, [0.05, 0, 0.05], 2.25, true, false, true), cut(1, 0.95, [0.05, 0.2, 0.05], 1.95, true, true, true), cut(2, 0.75, [0.05, -0.2, 0.05], 1.95, true, true, true)]
        : <>
            <mesh geometry={needle} material={m.tip} position={[n ? -0.12 : 0.12, n ? 1.2 : 0.95, 0.35]} rotation-x={n ? -0.08 : 0} scale={[1.5, 1.5, 2.1]} raycast={none} />
            <group ref={rings} position={[n ? -0.12 : 0.12, n ? 1.2 : 0.95, 0]}>
              {[0, 1, 2].map((i) => <mesh key={i} geometry={thinRing} material={m.ring} raycast={none} />)}
            </group>
          </>)}
      {arm === 'beads' && <Beads m={m} count={last ? 20 : 12} place={(i, o) => {
        const p = (clock.t - born) / life;
        if (last) {
          const a = (i / 20) * TAU, r = 0.7 + ease(p * 1.2) * 1.15;
          o.position.set(Math.sin(a) * r, 0.95 + Math.sin(a * 2 + p * 6) * 0.14, Math.cos(a) * r);
          o.scale.setScalar((i % 5 ? 0.85 : 1.35) * (1 - Math.max(0, p - 0.6) * 2.4));
          return;
        }
        // One after the other along the arc of the whip, or straight out of the palm.
        const k = Math.min(1, Math.max(0, p * 2.1 - i * 0.055));
        if (n === 0) o.position.set(0.25 - k * 0.2, 1.95 - ease(k) * 1.05 + Math.sin(k * Math.PI) * 0.15, 0.25 + Math.sin(k * 1.6) * 1.55);
        else {
          const a = i * 0.9 + p * 7;
          o.position.set(-0.1 + Math.cos(a) * 0.3 * k, 1.05 + Math.sin(a) * 0.3 * k, 0.5 + k * (0.7 + i * 0.06));
        }
        o.scale.setScalar(Math.max(0.001, (i % 5 ? 0.8 : 1.2) * Math.min(1, k * 4) * (1 - Math.max(0, p - 0.65) * 2.8)));
      }} />}
    </group>
  );
}

/** A charged blow let go: what leaves the weapon. */
export function StyleWave({ born, life, at, yaw, power, style, arm }: { born: number; life: number; at: Vec; yaw: number; power: number; style: Special; arm: Armed }) {
  const g = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ one: bladeMaterial(style.color, style.light), two: bladeMaterial(style.light, '#ffffff'), beam: pillarMaterial(style.color, style.light), core: pillarMaterial(style.light, '#ffffff'), ring: paint(style.light, 0.95), wide: paint(style.color, 0.7), crack: paint(style.light, 0.95), glow: paint(style.color, 0.8, glowTexture()), leaf: paint(style.light, 0.95), ...amber() }));
  const leaves = useRef<THREE.InstancedMesh>(null);
  const cracks = useMemo(() => Array.from({ length: 5 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (0.06 + Math.random() * 0.12), z: 0.5 + i * 0.52, turn: (Math.random() - 0.5) * 0.9, long: 0.5 + Math.random() * 0.3 })), []);
  useFrame(({ camera }) => {
    const t = clock.t - born, p = t / life;
    if (!g.current) return;
    const by = (name: string) => g.current!.getObjectByName(name);
    const out = reach(power);
    m.one.uniforms.p!.value = m.two.uniforms.p!.value = Math.min(1, 0.3 + t / 0.46);
    m.ring.opacity = Math.max(0, 0.95 - p * 1.4);
    m.wide.opacity = Math.max(0, 0.7 - p);
    m.crack.opacity = Math.max(0, 1 - p * 1.1);
    m.glow.opacity = Math.max(0, 0.85 - t / 0.4);
    by('ring')?.scale.setScalar(0.3 + ease(p * 1.3) * (1.9 + power * 1.6));
    by('wide')?.scale.setScalar(0.3 + ease(p) * (1.4 + power));
    const glow = by('glow');
    if (glow) {
      glow.quaternion.copy(g.current.quaternion).invert().multiply(camera.quaternion);
      glow.scale.setScalar(2.6 + power * 2);
    }
    const blade = by('blade');
    if (blade) {
      blade.position.z = ease(t / 0.4) * out;
      blade.scale.setScalar(1.15 + power * 0.8 + t * 0.8);
    }
    by('cracks')?.children.forEach((c, i) => c.scale.set(1, 1, ease((t - i * 0.035) / 0.12) + 0.001));
    const gust = by('gust');
    if (gust) {
      gust.position.z = 0.6 + ease(t / 0.6) * out;
      gust.children.forEach((c, i) => {
        const open = 0.35 + i * 0.2 + power * 0.25;
        c.rotation.y = t * (16 - i) + i * 1.4;
        c.scale.setScalar(open * (0.5 + ease(t / 0.2) * 0.8));
        c.position.x = Math.sin(t * 9 + i) * 0.07 * i;
      });
    }
    const lance = by('lance');
    if (lance) {
      const open = ease(t / 0.08) * (1 - ease((t - 0.16) / 0.4));
      lance.scale.set((0.34 + power * 0.22) * open + 0.001, (2.6 + power * 2) * ease(t / 0.12) + 0.001, (0.34 + power * 0.22) * open + 0.001);
      for (const x of [m.beam, m.core]) {
        x.uniforms.t!.value = t;
        x.uniforms.a!.value = Math.min(1, open * 1.3);
      }
      by('hoops')?.children.forEach((h, i) => {
        h.position.z = 0.9 + i * (0.7 + power * 0.4) + t;
        h.scale.setScalar(0.12 + ease((t - i * 0.04) / 0.3) * (0.5 + power * 0.3 - i * 0.06));
      });
    }
    const seal = by('seal');
    if (seal) {
      seal.position.z = 0.7 + ease(t / 0.45) * out * 0.8;
      seal.rotation.z = t * 5;
      seal.scale.setScalar(0.3 + ease(t / 0.22) * (0.75 + power * 0.5));
    }
    if (!leaves.current) return;
    for (let i = 0; i < 26; i++) {
      const y = (i % 9) / 9, a = i * 2.4 + t * (13 - y * 4), r = (0.3 + y * 0.85 + power * 0.3) * (0.5 + ease(t / 0.2) * 0.7);
      pose.position.set(Math.sin(a) * r, 0.15 + y * 1.9, 0.6 + ease(t / 0.6) * out + Math.cos(a) * r);
      pose.rotation.set(a * 2, i, t * 11 + i);
      pose.scale.setScalar(1.25 * Math.max(0.001, 1 - p));
      pose.updateMatrix();
      leaves.current.setMatrixAt(i, pose.matrix);
    }
    leaves.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={g} position={[at.x, at.y, at.z]} rotation-y={yaw}>
      <mesh name="ring" geometry={flatRing} material={m.ring} position-y={0.07} raycast={none} />
      <mesh name="wide" geometry={flatRing} material={m.wide} position-y={0.05} raycast={none} />
      <mesh name="glow" geometry={square} material={m.glow} position={[0, 1, 0.5]} raycast={none} />
      {arm === 'bokken' && (
        <>
          <group name="blade" position-y={1}>
            <mesh geometry={crescent} material={m.one} rotation-z={-Math.PI / 2} raycast={none} />
            <mesh geometry={crescent} material={m.two} rotation-z={-Math.PI / 2} position-z={-0.16} scale={0.86} raycast={none} />
            <mesh geometry={crescent} material={m.one} rotation-z={-Math.PI / 2 + 0.5} position-z={-0.3} scale={0.72} raycast={none} />
          </group>
          <group name="cracks">
            {cracks.map((c, i) => (
              <group key={i} position={[c.x, 0.045, c.z]} rotation-y={c.turn}>
                <mesh geometry={square} material={m.crack} rotation-x={-Math.PI / 2} scale={[0.09, c.long + 0.2, 1]} raycast={none} />
              </group>
            ))}
          </group>
        </>
      )}
      {arm === 'fan' && (
        <>
          <group name="gust">
            {Array.from({ length: 7 }, (_, i) => (
              <group key={i} position-y={0.12 + i * 0.3}>
                <mesh geometry={crescent} material={i % 2 ? m.two : m.one} rotation-z={0.1} raycast={none} />
                <mesh geometry={crescent} material={i % 2 ? m.one : m.two} rotation={[0, Math.PI, 0.08]} scale={0.86} raycast={none} />
              </group>
            ))}
          </group>
          <instancedMesh ref={leaves} args={[leaf, m.leaf, 26]} frustumCulled={false} raycast={none} />
        </>
      )}
      {arm === 'spear' && (
        <>
          <group name="lance" position={[0, 1, 0.3]} rotation-x={Math.PI / 2}>
            <mesh geometry={beam} material={m.beam} raycast={none} />
            <mesh geometry={beam} material={m.core} scale={[0.45, 1.08, 0.45]} raycast={none} />
          </group>
          <group name="hoops" position-y={1}>
            {[0, 1, 2, 3].map((i) => <mesh key={i} geometry={thinRing} material={m.ring} raycast={none} />)}
          </group>
        </>
      )}
      {arm === 'beads' && (
        <>
          <group name="seal" position-y={1.05}>
            <mesh geometry={thinRing} material={m.ring} raycast={none} />
            <mesh geometry={thinRing} material={m.ring} scale={0.72} raycast={none} />
            {[0, 1].map((k) => (
              <group key={k} rotation-z={(k * Math.PI) / 4}>
                {[0, 1, 2, 3].map((i) => <mesh key={i} geometry={square} material={m.crack} position={[Math.sin((i * TAU) / 4) * 0.51, Math.cos((i * TAU) / 4) * 0.51, 0]} rotation-z={-(i * TAU) / 4} scale={[1.02, 0.03, 1]} raycast={none} />)}
              </group>
            ))}
          </group>
          <Beads m={m} count={24} place={(i, o) => {
            const t = clock.t - born, p = t / life;
            const a = (i / 24) * TAU + t * 6, r = (0.55 + power * 0.4) * (0.4 + ease(t / 0.22)) + ease((t - 0.42) / 0.35) * 1.3;
            o.position.set(Math.sin(a) * r, 1.05 + Math.cos(a) * r, 0.7 + ease(t / 0.45) * reach(power) * 0.8);
            o.scale.setScalar(Math.max(0.001, (i % 6 ? 1.05 : 1.7) * (1 - Math.max(0, p - 0.55) * 2.2)));
          }} />
        </>
      )}
    </group>
  );
}
/** How far ahead it goes. */
const reach = (power: number) => 1.7 + power * 1.6;

/** The big beads that wake up around whoever fights with them: turning in front on guard, tightening on a charge. */
export function BeadHalo({ handle }: { handle: string }) {
  const m = useOwn(amber);
  const root = useRef<THREE.Group>(null);
  const seen = useRef({ k: 0, guard: 0 });
  useFrame((_, dt) => {
    const seat = seats.get(handle);
    if (!root.current || !seat) return;
    root.current.position.set(seat.x, seat.y, seat.z);
    root.current.rotation.y = seat.yaw;
    const act = acts.get(handle)?.m;
    const s = seen.current;
    const awake = act === 'charge' || act === 'guard' || act === 'special' || act === 'aura' || act === 'gather';
    s.k += ((awake ? 1 : 0) - s.k) * Math.min(1, dt * 12);
    s.guard += ((act === 'guard' ? 1 : 0) - s.guard) * Math.min(1, dt * 14);
    root.current.visible = s.k > 0.02;
  });
  return (
    <group ref={root} visible={false}>
      <Beads m={m} count={16} place={(i, o) => {
        const act = acts.get(handle);
        const { k, guard } = seen.current;
        const t = clock.t;
        const full = act?.m === 'charge' || act?.m === 'aura' ? Math.min(1, (t - act.at) / 1.15) : 0;
        const a = (i / 16) * TAU + t * (2.4 + full * 9);
        const r = 1.05 - full * 0.25;
        // Around the waist, or upright in front as a shield.
        o.position.set(Math.sin(a) * r, THREE.MathUtils.lerp(0.95 + Math.sin(a * 2 + t * 3) * 0.12, 1.02 + Math.cos(a) * r * 0.85, guard), THREE.MathUtils.lerp(Math.cos(a) * r, 0.95, guard));
        o.scale.setScalar(Math.max(0.001, k * (i % 4 ? 0.8 : 1.25) * (1 + full * 0.4)));
      }} />
    </group>
  );
}
