import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RULES, type SkillId } from '@towncoded/shared';
import { clock, onFight, seats, steered } from './fights';
import { CLASS_COLORS, CLASS_LIGHTS, lookIntoSmoke, meIn, ownerOf, useZones, type Zone } from './skills';
import { TAU, beam, dot, ease, flatRing, haloPaint, paint, pillarMaterial, puffPaint, rock, shard, square, star, stoneMaterial, thinRing, useOwn } from './fightShapes';
import { classSound } from '../classSfx';
import { aside, hearing } from './walkers';
import { useReducedMotion } from './useReducedMotion';
import { glowTexture } from './voxel';
import { paperTexture } from './SpecialFx';

/** What the ten abilities of the classes look like. Colours are those of the class, whatever the aura is. */

const S = RULES.fight.skills;
const none = () => null;
const pose = new THREE.Object3D();
const rnd = (i: number, k = 0) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

type At = { x: number; y: number; z: number };
type Burst = { id: number; born: number; s: SkillId | 'sprung'; part: 'cast' | 'leap'; who: string; at: At; to?: At };
const LONG: Partial<Record<Burst['s'], number>> = { mirror: S.mirror.ms / 1000, quake: (S.quake.windup + 900) / 1000, bell: 1.15, stone: S.stone.ms / 1000, slash: 0.6, shadow: 0.7, sprung: S.seal.ms ? 0.95 : 0 };
let serial = 0;

export function ClassFx({ pit = false }) {
  const calm = useReducedMotion();
  const list = useZones();
  const [bursts, setBursts] = useState<Burst[]>([]);
  const live = useRef(bursts);
  live.current = bursts;
  useFrame(() => {
    lookIntoSmoke();
    const old = (b: Burst) => clock.t - b.born > (LONG[b.s] ?? 0);
    if (live.current.some(old)) setBursts((l) => l.filter((b) => !old(b)));
  }, -2);
  useEffect(() => onFight(({ who, me, e, pit: down }) => {
    if (!!down !== pit) return;
    const add = (b: Omit<Burst, 'id' | 'born'>) => setBursts((l) => [...l.slice(-12), { ...b, id: ++serial, born: clock.t }]);
    if (e.k === 'end') return setBursts([]);
    if (e.k !== 'skill' && e.k !== 'leap' && e.k !== 'unzone' && e.k !== 'zone') return;
    const f = e.k === 'unzone' ? null : who[e.who];
    const seat = f && seats.get(f.handle);
    const near = (x: number, z: number) => (me != null ? 1 : hearing(x, z) * 0.7);
    if (e.k === 'skill' && f && seat) {
      classSound(e.s, near(seat.x, seat.z), aside(seat.x, seat.z));
      if (LONG[e.s] && e.s !== 'slash') add({ s: e.s, part: 'cast', who: f.handle, at: { ...seat } });
    } else if (e.k === 'leap' && f && seat) {
      if (e.s === 'slash') classSound('dash', near(seat.x, seat.z), aside(seat.x, seat.z));
      add({ s: e.s, part: 'leap', who: f.handle, at: { ...seat }, to: { x: e.x, y: 0, z: e.z } });
    } else if (e.k === 'zone' && e.what === 'smoke') classSound('cloud', near(e.x, e.z), aside(e.x, e.z));
  }), [pit]);
  // A seal that was sprung leaves its place before the effect is told: it is remembered here.
  const seals = useRef(new Map<string, Zone>());
  for (const z of list) if (z.what === 'seal') seals.current.set(z.key, z);
  useEffect(() => onFight(({ me, duel, e, pit: down }) => {
    if (!!down !== pit) return;
    if (e.k !== 'unzone') return;
    const key = `${duel?.f.id ?? 0}:${e.id}`, z = seals.current.get(key);
    seals.current.delete(key);
    if (!z || !e.sprung) return;
    classSound('sprung', me != null ? 1 : hearing(z.x, z.z) * 0.7, aside(z.x, z.z));
    setBursts((l) => [...l, { id: ++serial, born: clock.t, s: 'sprung', part: 'cast', who: z.by, at: { x: z.x, y: 0, z: z.z } }]);
  }), [pit]);
  return (
    <group name="Classes">
      {list.map((z) => (z.what === 'smoke' ? <Smoke key={z.key} zone={z} calm={calm} /> : z.what === 'seal' ? <Seal key={z.key} zone={z} /> : <Circle key={z.key} zone={z} calm={calm} />))}
      {bursts.map((b) =>
        b.s === 'shadow' ? <Shadow key={b.id} {...b} />
        : b.s === 'slash' ? <Flash key={b.id} {...b} />
        : b.s === 'mirror' ? <Mirror key={b.id} {...b} />
        : b.s === 'quake' ? <Quake key={b.id} {...b} />
        : b.s === 'stone' ? <Stone key={b.id} {...b} />
        : b.s === 'bell' ? <Bell key={b.id} {...b} />
        : b.s === 'sprung' ? <Sprung key={b.id} {...b} /> : null,
      )}
    </group>
  );
}

const tone = (s: SkillId) => [CLASS_COLORS[ownerOf(s)], CLASS_LIGHTS[ownerOf(s)]] as const;

const WISPS = 26, FEATHERS = 18;
/** A crow's feather: a dark blade with its spine and a few cuts in the vane, bent a little. */
const feather = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  for (const [x, y] of [[0.05, -0.34], [0.12, -0.24], [0.09, -0.2], [0.15, 0.02], [0.115, 0.04], [0.13, 0.22], [0.05, 0.42], [0, 0.5], [-0.05, 0.36], [-0.085, 0.14], [-0.06, 0.12], [-0.09, -0.1], [-0.07, -0.28], [-0.02, -0.36]] as const) s.lineTo(x, y);
  const g = new THREE.ShapeGeometry(s, 1), at = g.attributes.position!;
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getY(i) ** 2 * 0.35 + Math.abs(at.getX(i)) * 0.35);
  g.computeVertexNormals();
  return g;
})();
/** Gone in a roll of dark smoke that closes on itself, back in another that opens and lets out the feathers of a crow. */
function Shadow({ born, part, at, to }: Burst) {
  const [color, light] = tone('shadow');
  const wisps = useRef<THREE.InstancedMesh>(null);
  const feathers = useRef<THREE.InstancedMesh>(null);
  const eye = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({
    dark: smokeMaterial(), glow: haloPaint(color, 0.9), ring: paint(light, 0.9),
    feather: new THREE.MeshStandardMaterial({ color: '#1c1630', emissive: color, emissiveIntensity: 0.12, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide }),
  }));
  const c = to ?? at;
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    const t = clock.t - born, p = Math.min(1, t / LONG.shadow!), leaves = part === 'cast';
    const far = leaves ? 0.95 * (1 - ease(p * 1.5)) + 0.08 : 0.25 + ease(p * 1.4) * 0.95;
    m.dark.uniforms.t!.value = t * 2;
    m.dark.uniforms.a!.value = Math.min(1, p * 9) * (1 - ease((p - 0.35) / 0.65)) * 1.05;
    for (let i = 0; wisps.current && i < WISPS; i++) {
      // Rolls that go round the body, the lower ones wider, like smoke of a ball thrown at the feet.
      const a = i * 2.4 + p * (leaves ? 5 : -2.4), h = (i / WISPS) * 1.9;
      const r = far * (0.55 + rnd(i, 2) * 0.6) * (1.25 - h * 0.28);
      pose.position.set(Math.cos(a) * r, 0.12 + h * (leaves ? 1 - p * 0.35 : 1) + (leaves ? 0 : p * 0.35), Math.sin(a) * r);
      pose.rotation.set(0, -a, 0.5);
      pose.scale.set(1, 0.85, 1).multiplyScalar((0.32 + rnd(i, 3) * 0.26) * (leaves ? 1 - p * 0.45 : 0.6 + ease(p * 1.5) * 0.7));
      pose.updateMatrix();
      wisps.current.setMatrixAt(i, pose.matrix);
    }
    if (wisps.current) wisps.current.instanceMatrix.needsUpdate = true;
    for (let i = 0; feathers.current && i < FEATHERS; i++) {
      // Thrown out, then they fall slowly, turning.
      const k = ease(p * 1.3), a = i * 2.4 + p * 1.6, out = 0.35 + k * (0.7 + rnd(i, 5) * 0.9);
      pose.position.set(Math.cos(a) * out, 0.5 + rnd(i, 6) * 1.2 + k * 0.5 - p * p * 0.9, Math.sin(a) * out);
      pose.rotation.set(rnd(i, 7) * 3 + p * 5, a, rnd(i, 8) * 6 + p * 4);
      pose.scale.setScalar((0.3 + rnd(i, 9) * 0.22) * Math.min(1, p * 7) * (1 - ease((p - 0.72) / 0.28)));
      pose.updateMatrix();
      feathers.current.setMatrixAt(i, pose.matrix);
    }
    if (feathers.current) feathers.current.instanceMatrix.needsUpdate = true;
    if (eye.current) {
      eye.current.quaternion.copy(camera.quaternion);
      eye.current.scale.setScalar(2.6 + p * 1.6);
    }
    ring.current?.scale.setScalar(leaves ? 1.5 * (1 - p) + 0.05 : 0.3 + ease(p) * 1.8);
    m.glow.opacity = Math.max(0, 0.75 - p);
    m.ring.opacity = Math.max(0, 0.9 - p * 1.1);
  });
  return (
    <group position={[c.x, c.y, c.z]}>
      <mesh ref={eye} geometry={square} material={m.glow} position-y={1} raycast={none} />
      <instancedMesh ref={feathers} args={[feather, m.feather, FEATHERS]} frustumCulled={false} raycast={none} />
      <instancedMesh ref={wisps} args={[puff, m.dark, WISPS]} frustumCulled={false} renderOrder={9} raycast={none} />
      <mesh ref={ring} geometry={flatRing} material={m.ring} position-y={0.06} raycast={none} />
    </group>
  );
}

/** A thin sheet, one tile long towards +z, sharp at both ends. */
const sheet = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0.5, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0.5, 0, 0, 1], 3))
  .setAttribute('soft', new THREE.Float32BufferAttribute([1, 0, 0, 0.8, 0, 0.8, 0, 0.8, 1, 0, 0, 0.8], 2));
/** The line of the lightning cut: it stays in the air a moment, then opens and falls apart in petals of light. */
function Flash({ born, at, to }: Burst) {
  const [color, light] = tone('slash');
  const g = useRef<THREE.Group>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ core: paint('#ffffff'), edge: paint(color, 0.85), floor: paint(light, 0.8), bits: paint(light) }));
  const end = to ?? at;
  const long = Math.max(0.6, Math.hypot(end.x - at.x, end.z - at.z)), yaw = Math.atan2(end.x - at.x, end.z - at.z);
  useFrame(() => {
    const t = clock.t - born, p = Math.min(1, t / LONG.slash!);
    const [core, edge, flat, floor] = g.current!.children as THREE.Mesh[];
    const run = ease(t / 0.12) * (long + 1.2), thin = Math.max(0.001, 1 - ease((t - 0.1) / 0.42));
    core!.scale.set(1, 0.17 * thin, run);
    edge!.scale.set(1, 0.6 * thin, run);
    flat!.scale.set(1, 0.7 * thin, run);
    floor!.scale.set(1, 0.42 * thin, run);
    m.edge.opacity = 0.85 * (1 - p);
    m.floor.opacity = 0.7 * (1 - p);
    for (let i = 0; bits.current && i < 20; i++) {
      const k = Math.max(0, t - 0.04 - rnd(i) * 0.1);
      pose.position.set((rnd(i, 1) - 0.5) * k * 5, 1 + (rnd(i, 2) - 0.35) * k * 4 - 3 * k * k, rnd(i) * long);
      pose.rotation.set(k * 9, i, k * 7);
      pose.scale.set(1.1, 0.25, 1.6).multiplyScalar((0.4 + rnd(i, 3)) * (1 - p));
      pose.updateMatrix();
      bits.current.setMatrixAt(i, pose.matrix);
    }
    if (bits.current) bits.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at.x, at.y, at.z]} rotation-y={yaw}>
      <group ref={g}>
        <mesh geometry={sheet} material={m.core} position={[0, 1, -0.6]} renderOrder={12} raycast={none} />
        <mesh geometry={sheet} material={m.edge} position={[0, 1, -0.6]} rotation-z={0.5} renderOrder={11} raycast={none} />
        <mesh geometry={sheet} material={m.edge} position={[0, 1, -0.6]} rotation-z={Math.PI / 2} raycast={none} />
        <mesh geometry={sheet} material={m.floor} position={[0, 0.07, -0.6]} rotation-z={Math.PI / 2} raycast={none} />
      </group>
      <instancedMesh ref={bits} args={[shard, m.bits, 20]} frustumCulled={false} raycast={none} />
    </group>
  );
}

const disc = new THREE.CircleGeometry(1, 40);
/** A round mirror held in front: it lights up, turns, and is gone when the time is over or a blow has come. */
function Mirror({ born, who, at }: Burst) {
  const [color, light] = tone('mirror');
  const g = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ glass: paint(light, 0.4), rim: paint(color), line: paint('#ffffff', 0.85), glow: paint(color, 0.8, glowTexture()) }));
  useFrame(() => {
    const seat = seats.get(who) ?? { ...at, yaw: 0 };
    const t = clock.t - born, p = t / LONG.mirror!;
    if (!g.current) return;
    g.current.position.set(seat.x + Math.sin(seat.yaw) * 0.75, seat.y + 1.02, seat.z + Math.cos(seat.yaw) * 0.75);
    g.current.rotation.y = seat.yaw;
    g.current.scale.setScalar(Math.max(0.001, ease(t / 0.1) * (1 - Math.max(0, p - 0.85) / 0.15)) * 0.82);
    if (spin.current) spin.current.rotation.z = t * 2.4;
    m.line.opacity = 0.35 + 0.5 * Math.abs(Math.sin(t * 9));
    m.glass.opacity = 0.28 + 0.16 * Math.sin(t * 14);
  });
  return (
    <group ref={g}>
      <mesh geometry={disc} material={m.glass} raycast={none} />
      <mesh geometry={thinRing} material={m.rim} scale={1.08} raycast={none} />
      <mesh geometry={square} material={m.glow} scale={3.4} position-z={-0.05} raycast={none} />
      <group ref={spin} position-z={0.02}>
        {[0, 1, 2, 3].map((i) => <mesh key={i} geometry={shard} material={m.rim} position={[Math.cos((i / 4) * TAU) * 1.08, Math.sin((i / 4) * TAU) * 1.08, 0]} rotation-z={(i / 4) * TAU} scale={[2.4, 1.5, 1]} raycast={none} />)}
        <mesh geometry={square} material={m.line} rotation-z={0.7} position={[0.18, 0.12, 0]} scale={[1.35, 0.1, 1]} raycast={none} />
        <mesh geometry={square} material={m.line} rotation-z={0.7} position={[0.02, -0.1, 0]} scale={[1.6, 0.04, 1]} raycast={none} />
      </group>
    </group>
  );
}

/** Drawn once, in white: the paint of the ability gives the colour. */
const drawn = new Map<string, THREE.Texture>();
function sign(kind: 'seal' | 'circle' | 'cracks'): THREE.Texture {
  const known = drawn.get(kind);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.translate(256, 256);
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = g.lineJoin = 'round';
  g.shadowColor = '#fff';
  g.shadowBlur = 12;
  const round = (r: number, w: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
  };
  if (kind === 'cracks') {
    // Ground split open: a dark lip, fire inside, white where it is deepest; every crack throws out smaller ones.
    const [fire, white] = tone('quake'), lines: { at: [number, number][]; wide: number }[] = [];
    const split = (a: number, r: number, end: number, wide: number, seed: number, x = Math.cos(a) * r, y = Math.sin(a) * r) => {
      const at: [number, number][] = [[x, y]];
      for (let j = 0, gone = 0; gone < end; j++) {
        const step = 11 + rnd(seed + j, 3) * 12, bend = a + (rnd(seed + j, 2) - 0.5) * 1.15;
        x += Math.cos(bend) * step;
        y += Math.sin(bend) * step;
        gone += step;
        at.push([x, y]);
        if (wide > 5 && j > 1 && rnd(seed + j, 6) < 0.42) split(a + (rnd(seed + j, 7) < 0.5 ? -1 : 1) * (0.5 + rnd(seed + j, 8) * 0.5), 0, (end - gone) * 0.5, wide * 0.5, seed + j * 31 + 7, x, y);
      }
      lines.push({ at, wide });
    };
    for (let i = 0; i < 11; i++) split((i / 11) * TAU + rnd(i) * 0.35, 10, 140 + rnd(i, 4) * 85, 13, i * 97);
    for (const [ink, k, glow] of [['rgba(38,18,14,.85)', 1.75, 0], [fire, 0.95, 10], [white, 0.34, 4]] as const) {
      g.fillStyle = ink;
      g.shadowColor = fire;
      g.shadowBlur = glow;
      for (const { at, wide } of lines) for (let j = 1; j < at.length; j++) {
        const [x0, y0] = at[j - 1]!, [x1, y1] = at[j]!, d = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / d, ny = (x1 - x0) / d;
        const w0 = wide * k * (1 - (j - 1) / (at.length - 1)) * 0.5, w1 = wide * k * (1 - j / (at.length - 1)) * 0.5;
        g.beginPath();
        g.moveTo(x0 + nx * w0, y0 + ny * w0);
        g.lineTo(x1 + nx * w1, y1 + ny * w1);
        g.lineTo(x1 - nx * w1, y1 - ny * w1);
        g.lineTo(x0 - nx * w0, y0 - ny * w0);
        g.fill();
        g.beginPath();
        g.arc(x0, y0, w0, 0, TAU);
        g.fill();
      }
    }
  } else {
    round(236, 9);
    round(204, 3);
    if (kind === 'seal') {
      g.lineWidth = 6;
      g.beginPath();
      for (let i = 0; i <= 5; i++) {
        const a = ((i * 2) / 5) * TAU - Math.PI / 2;
        g.lineTo(Math.cos(a) * 200, Math.sin(a) * 200);
      }
      g.stroke();
      round(66, 4);
    } else {
      round(120, 3);
      // Petals of a lotus.
      g.lineWidth = 5;
      for (let i = 0; i < 8; i++) {
        g.save();
        g.rotate((i / 8) * TAU);
        g.beginPath();
        g.moveTo(0, -58);
        g.quadraticCurveTo(46, -128, 0, -196);
        g.quadraticCurveTo(-46, -128, 0, -58);
        g.stroke();
        g.restore();
      }
    }
    // Short strokes between the two rings, like writing.
    for (let i = 0; i < 40; i++) {
      g.save();
      g.rotate((i / 40) * TAU);
      g.fillRect(-2, -228, 3 + rnd(i) * 7, 4);
      g.fillRect(-1, -227, 3, 8 + rnd(i, 1) * 9);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  drawn.set(kind, t);
  return t;
}
const floor = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
/** Seconds since it was laid down, and how much of it is there: it grows, stays, fades. */
const ageOf = (z: Zone) => {
  const now = performance.now(), t = (now - z.born) / 1000, left = (z.until - now) / 1000;
  return [t, Math.min(ease(t / 0.35), Math.max(0, Math.min(1, left / 0.4)))] as const;
};

function Seal({ zone }: { zone: Zone }) {
  const [color, light] = tone('seal');
  const g = useRef<THREE.Group>(null);
  const own = zone.by === steered();
  const m = useOwn(() => ({ sign: paint(color, 1, sign('seal')), glow: paint(color, 0.4, glowTexture()), wall: pillarMaterial(color, light) }));
  useFrame(() => {
    const [t, k] = ageOf(zone);
    if (!g.current) return;
    const [mark, glow, wall] = g.current.children as THREE.Mesh[];
    mark!.rotation.y = t * 0.5;
    mark!.scale.setScalar(S.seal.r * (1.6 - 0.6 * Math.min(1, t / 0.3)) * Math.max(0.001, k));
    glow!.scale.setScalar(S.seal.r * 1.7);
    // Its owner sees it well; the other one has to look at the ground.
    m.sign.opacity = k * (own ? 0.95 : 0.6) * (0.8 + 0.2 * Math.sin(t * 4));
    m.glow.opacity = k * (own ? 0.4 : 0.2);
    wall!.visible = t < 0.7;
    m.wall.uniforms.t!.value = clock.t;
    m.wall.uniforms.a!.value = Math.max(0, 0.9 - t * 1.4);
  });
  return (
    <group ref={g} position={[zone.x, 0, zone.z]}>
      <mesh geometry={floor} material={m.sign} position-y={0.075} raycast={none} />
      <mesh geometry={floor} material={m.glow} position-y={0.06} raycast={none} />
      <mesh geometry={beam} material={m.wall} scale={[S.seal.r, 0.9, S.seal.r]} raycast={none} />
    </group>
  );
}

const strip = new THREE.PlaneGeometry(0.2, 0.62);
/** Stepped on: a column of light and paper charms that close around whoever is inside. */
function Sprung({ born, at }: Burst) {
  const [color, light] = tone('seal');
  const g = useRef<THREE.Group>(null);
  const papers = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ wall: pillarMaterial(color, light), sign: paint(light, 1, sign('seal')), paper: paint('#ffffff', 1, paperTexture()) }));
  useFrame(() => {
    const t = clock.t - born, p = Math.min(1, t / LONG.sprung!);
    const [wall, mark] = g.current!.children as THREE.Mesh[];
    wall!.scale.set(S.seal.r * (1 - p * 0.45), 3.4 * ease(t / 0.18), S.seal.r * (1 - p * 0.45));
    mark!.scale.setScalar(S.seal.r * (1 + ease(t / 0.2) * 0.35));
    mark!.rotation.y = t * 5;
    m.wall.uniforms.t!.value = clock.t;
    m.wall.uniforms.a!.value = 1.2 * (1 - p);
    m.sign.opacity = 1 - p;
    for (let i = 0; papers.current && i < 12; i++) {
      const a = (i / 12) * TAU + t * 3.2, far = 1.5 - 0.85 * ease(t / 0.3);
      pose.position.set(Math.sin(a) * far, 0.45 + (i % 3) * 0.55, Math.cos(a) * far);
      pose.rotation.set(0, a, 0.12 * Math.sin(t * 20 + i));
      pose.scale.setScalar(Math.min(1, t * 9) * (1 - Math.max(0, p - 0.7) / 0.3));
      pose.updateMatrix();
      papers.current.setMatrixAt(i, pose.matrix);
    }
    if (papers.current) papers.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at.x, 0, at.z]}>
      <group ref={g}>
        <mesh geometry={beam} material={m.wall} raycast={none} />
        <mesh geometry={floor} material={m.sign} position-y={0.08} raycast={none} />
      </group>
      <instancedMesh ref={papers} args={[strip, m.paper, 12]} frustumCulled={false} raycast={none} />
    </group>
  );
}

function Circle({ zone, calm }: { zone: Zone; calm: boolean }) {
  const [color, light] = tone('circle');
  const g = useRef<THREE.Group>(null);
  const motes = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ sign: paint(color, 1, sign('circle')), glow: paint(color, 0.45, glowTexture()), wall: pillarMaterial(color, light), mote: paint(light) }));
  useFrame(() => {
    const [t, k] = ageOf(zone);
    if (!g.current) return;
    const [mark, glow, wall] = g.current.children as THREE.Mesh[];
    mark!.rotation.y = -t * 0.35;
    mark!.scale.setScalar(S.circle.r * Math.max(0.001, k));
    glow!.scale.setScalar(S.circle.r * 1.6);
    wall!.scale.set(S.circle.r * 0.97, 1.5 * k + 0.01, S.circle.r * 0.97);
    m.sign.opacity = k * 0.95;
    m.glow.opacity = k * (0.35 + 0.12 * Math.sin(t * 5));
    m.wall.uniforms.t!.value = clock.t * 0.5;
    m.wall.uniforms.a!.value = 0.55 * k;
    for (let i = 0; motes.current && i < 16; i++) {
      const p = (t * (0.35 + rnd(i) * 0.3) + rnd(i, 1)) % 1, a = rnd(i, 2) * TAU + p, far = Math.sqrt(rnd(i, 3)) * S.circle.r * 0.92;
      pose.position.set(Math.cos(a) * far, 0.1 + p * 2, Math.sin(a) * far);
      pose.rotation.set(t * 2, i, 0.78);
      pose.scale.setScalar(k * Math.sin(p * Math.PI) * (0.6 + rnd(i, 4) * 0.7));
      pose.updateMatrix();
      motes.current.setMatrixAt(i, pose.matrix);
    }
    if (motes.current) motes.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={g} position={[zone.x, 0, zone.z]}>
      <mesh geometry={floor} material={m.sign} position-y={0.075} raycast={none} />
      <mesh geometry={floor} material={m.glow} position-y={0.06} raycast={none} />
      <mesh geometry={beam} material={m.wall} raycast={none} />
      {!calm && <instancedMesh ref={motes} args={[shard, m.mote, 16]} frustumCulled={false} raycast={none} />}
    </group>
  );
}

const PUFFS = 64;
const LUMPS = `
  float hh(vec3 p){ return fract(sin(dot(p, vec3(41.3,289.1,97.7)))*4375.85); }
  float nn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float lumps(vec3 p){ return nn(p)*.65+nn(p*2.1)*.35; }`;
const puff = new THREE.IcosahedronGeometry(1, 3);
/** Soft rolls of smoke with a light side and a dark side. It is `useVeiled` that hides who is inside, not the paint. */
const smokeMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { a: { value: 1 }, t: { value: 0 } },
    vertexShader: `uniform float t; varying vec3 n, w; varying float h, f; ${LUMPS}
      void main(){
        vec4 p = instanceMatrix*vec4(position,1.); n = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        p.xyz += n*(lumps(p.xyz*1.5 - vec3(0.,t*.5,0.))-.45)*.55;
        w = p.xyz; h = p.y; vec4 v = modelViewMatrix*p; f = abs(dot(normalize(normalMatrix*mat3(instanceMatrix)*normal), normalize(-v.xyz))); gl_Position = projectionMatrix*v; }`,
    fragmentShader: `uniform float a, t; varying vec3 n, w; varying float h, f; ${LUMPS}
      void main(){
        // Small rolls on the big ones: the light finds folds everywhere.
        vec3 q = w*2.3 - vec3(0.,t*.9,0.);
        float l = lumps(q);
        vec3 fold = vec3(lumps(q+vec3(.12,0.,0.)), lumps(q+vec3(0.,.12,0.)), lumps(q+vec3(0.,0.,.12)))-l;
        float day = .5+.5*dot(normalize(normalize(n)-fold*3.2), normalize(vec3(.45,.8,.3)));
        day = clamp(day*(.62+.6*l),0.,1.);
        float roll = smoothstep(.15,.95,day);
        vec3 c = mix(vec3(.035,.025,.075), vec3(.27,.22,.42), roll);
        c = mix(c, vec3(.6,.54,.78), smoothstep(.7,1.,day)*.75) * (.82+.1*clamp(h,0.,2.4));
        // Every roll melts at its edges into the next one.
        gl_FragColor = vec4(c, a*.9*smoothstep(.12,.8,f+(l-.5)*.6));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
function Smoke({ zone, calm }: { zone: Zone; calm: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ smoke: smokeMaterial() }));
  const shape = useMemo(() => Array.from({ length: PUFFS }, (_, i) => {
    // The first ones make the shell, close enough that nothing is seen between them; the rest fill the top.
    const ring = i < 26 ? 0 : i < 46 ? 1 : 2, of = [26, 20, 18][ring]!, k = i - [0, 26, 46][ring]!;
    const a = (k / of) * TAU * (ring === 2 ? 2.4 : 1) + rnd(i) * 0.12, far = [S.smoke.r - 0.35, S.smoke.r - 0.8, (k / of) * 1.9][ring]!;
    return { a, far, y: [0.55, 1.5, 2.15][ring]! + rnd(i, 1) * 0.25, r: [0.86, 0.92, 1][ring]! + rnd(i, 2) * 0.2 };
  }), []);
  const own = useRef(0);
  useFrame(({ camera }, dt) => {
    const [t, k] = ageOf(zone);
    // Who is inside, or whose eyes are, sees through.
    const through = meIn(zone) || Math.hypot(camera.position.x - zone.x, camera.position.y - 1, camera.position.z - zone.z) < S.smoke.r + 0.9;
    own.current += ((through ? 1 : 0) - own.current) * Math.min(1, dt * 10);
    const a = THREE.MathUtils.lerp(1, 0.16, own.current) * Math.min(1, k * 1.3);
    m.smoke.uniforms.a!.value = a;
    m.smoke.uniforms.t!.value = calm ? 0 : t;
    const grow = 0.25 + 0.75 * ease(t / 0.4), roll = calm ? 0 : t;
    shape.forEach((s, i) => {
      const w = s.a + roll * 0.12;
      pose.position.set(Math.cos(w) * s.far * grow, s.y * grow + Math.sin(roll * 1.4 + i) * 0.07, Math.sin(w) * s.far * grow);
      pose.scale.setScalar(s.r * grow * (0.94 + 0.06 * Math.sin(roll * 2 + i * 1.7)));
      pose.rotation.set(0, i, 0);
      pose.updateMatrix();
      mesh.current?.setMatrixAt(i, pose.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[puff, m.smoke, PUFFS]} position={[zone.x, 0, zone.z]} frustumCulled={false} renderOrder={9} raycast={none} />;
}

/** The foot comes down: cracks full of light, stones thrown up in rings, the wave that throws away who did not jump. */
function Quake({ born, who, at }: Burst) {
  const [color, light] = tone('quake');
  const root = useRef<THREE.Group>(null);
  const g = useRef<THREE.Group>(null);
  const stones = useRef<THREE.InstancedMesh>(null);
  const dust = useRef<THREE.InstancedMesh>(null);
  const placed = useRef(false);
  const m = useOwn(() => ({ cracks: paint('#ffffff', 1, sign('cracks')), one: paint(light), two: paint(color, 0.8), glow: paint(color, 0.8, glowTexture()), rock: stoneMaterial('#8f8378', color, 1), dust: puffPaint('#ead8bd', 0.7) }));
  useFrame(() => {
    const t = clock.t - born - S.quake.windup / 1000;
    if (!root.current) return;
    root.current.visible = t > 0;
    if (t <= 0) return;
    if (!placed.current) {
      placed.current = true;
      const s = seats.get(who) ?? at;
      root.current.position.set(s.x, 0, s.z);
    }
    const p = Math.min(1, t / 0.9), R = RULES.fight.quake.reach;
    const [cracks, one, two, glow] = g.current!.children as THREE.Mesh[];
    cracks!.scale.setScalar(R * (0.35 + 0.7 * ease(t / 0.22)));
    one!.scale.setScalar(R * (0.15 + 1.05 * ease(t / 0.4)));
    two!.scale.setScalar(R * (0.1 + 0.85 * ease(t / 0.55)));
    glow!.scale.setScalar(R * 1.5);
    m.cracks.opacity = 1 - p * p;
    m.one.opacity = Math.max(0, 1 - t / 0.45);
    m.two.opacity = Math.max(0, 0.8 - t / 0.6);
    m.glow.opacity = Math.max(0, 0.9 - t / 0.35);
    m.dust.opacity = Math.max(0, 0.7 - p * 0.75);
    m.rock.heat.value = 1.5 * (1 - p) ** 1.5;
    for (let i = 0; stones.current && i < 30; i++) {
      const ring = i % 3, k = Math.max(0, t - ring * 0.07), a = (i / 30) * TAU + ring * 0.4, far = 0.9 + ring * 1 + k * 1.4;
      pose.position.set(Math.cos(a) * far, Math.max(-0.4, 0.05 + k * (4 + rnd(i) * 2.4) - 9.5 * k * k), Math.sin(a) * far);
      pose.rotation.set(k * 7 * rnd(i, 1), i, k * 5);
      pose.scale.setScalar(k > 0 ? (0.22 + rnd(i, 2) * 0.34) * (1 - p * 0.5) : 0);
      pose.updateMatrix();
      stones.current.setMatrixAt(i, pose.matrix);
    }
    for (let i = 0; dust.current && i < 18; i++) {
      const a = (i / 18) * TAU, far = 0.7 + ease(p * 1.2) * (R - 0.5);
      pose.position.set(Math.cos(a) * far, 0.2 + p * 0.5 * rnd(i), Math.sin(a) * far);
      pose.rotation.set(0, i, 0);
      pose.scale.setScalar(0.5 + p * 0.9 * (0.5 + rnd(i, 1)));
      pose.updateMatrix();
      dust.current.setMatrixAt(i, pose.matrix);
    }
    if (stones.current) stones.current.instanceMatrix.needsUpdate = true;
    if (dust.current) dust.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root} visible={false}>
      <group ref={g}>
        <mesh geometry={floor} material={m.cracks} position-y={0.07} raycast={none} />
        <mesh geometry={flatRing} material={m.one} position-y={0.1} raycast={none} />
        <mesh geometry={flatRing} material={m.two} position-y={0.08} raycast={none} />
        <mesh geometry={floor} material={m.glow} position-y={0.06} raycast={none} />
      </group>
      <instancedMesh ref={stones} args={[rock, m.rock, 30]} frustumCulled={false} raycast={none} />
      <instancedMesh ref={dust} args={[dot, m.dust, 18]} frustumCulled={false} raycast={none} />
    </group>
  );
}

/** Plates of rock that close on the body and stay there, with embers between them. */
function Stone({ born, who }: Burst) {
  const [color, light] = tone('stone');
  const g = useRef<THREE.Group>(null);
  const plates = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({ rock: stoneMaterial('#8d7f78', color, 1), ring: paint(color, 0.9), glow: haloPaint(light, 0.5) }));
  useFrame(({ camera }) => {
    const seat = seats.get(who);
    if (!g.current || !seat) return;
    const t = clock.t - born, p = t / LONG.stone!, out = Math.max(0, (p - 0.9) / 0.1);
    g.current.position.set(seat.x, seat.y, seat.z);
    m.rock.heat.value = 0.9 + 0.5 * Math.sin(t * 8) + 2 * Math.max(0, 1 - t * 3);
    for (let i = 0; plates.current && i < 18; i++) {
      const row = Math.floor(i / 6), a = ((i % 6) / 6) * TAU + row * 0.5 + t * (row % 2 ? 1.1 : -0.9), far = [0.62, 0.72, 0.6][row]! + 1.2 * (1 - ease(t / 0.22)) + out * 1.1;
      pose.position.set(Math.sin(a) * far, [0.38, 0.9, 1.42][row]! - out * 0.8, Math.cos(a) * far);
      pose.rotation.set(0.15, a, rnd(i) * 1.2);
      pose.scale.set(0.34, 0.42, 0.15).multiplyScalar((0.75 + rnd(i, 1) * 0.35) * (1 - out));
      pose.updateMatrix();
      plates.current.setMatrixAt(i, pose.matrix);
    }
    if (plates.current) plates.current.instanceMatrix.needsUpdate = true;
    if (ring.current) ring.current.scale.setScalar(0.95 + 0.06 * Math.sin(t * 8));
    m.ring.opacity = 0.85 * (1 - out);
    const halo = g.current.children[2] as THREE.Mesh;
    halo.quaternion.copy(camera.quaternion);
    m.glow.opacity = Math.max(0, 0.8 - t * 2.4) + 0.12 * (1 - out);
  });
  return (
    <group ref={g}>
      <instancedMesh ref={plates} args={[rock, m.rock, 18]} frustumCulled={false} raycast={none} />
      <mesh ref={ring} geometry={flatRing} material={m.ring} position-y={0.06} raycast={none} />
      <mesh geometry={square} material={m.glow} position-y={0.95} scale={3} raycast={none} />
    </group>
  );
}

const bell = new THREE.LatheGeometry([[0.02, 1.64], [0.16, 1.63], [0.32, 1.58], [0.47, 1.49], [0.59, 1.36], [0.67, 1.2], [0.71, 1.05], [0.74, 0.9], [0.8, 0.42], [0.92, 0.14], [1.02, 0], [0.94, -0.02]].map(([x, y]) => new THREE.Vector2(x!, y!)), 32);
const ghostMaterial = (color: string, light: string) =>
  new THREE.ShaderMaterial({
    uniforms: { a: { value: 1 }, color: { value: new THREE.Color(color) }, light: { value: new THREE.Color(light) } },
    vertexShader: 'varying vec3 n, e; varying float h; void main(){ h=position.y; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform float a; uniform vec3 color, light; varying vec3 n, e; varying float h;
      void main(){
        float edge = 1.-abs(dot(normalize(n), normalize(e)));
        float band = smoothstep(.03,.0,abs(h-.42)) + smoothstep(.03,.0,abs(h-.55)) + smoothstep(.04,.0,abs(h-1.2)) + smoothstep(.05,.0,abs(h-.04));
        gl_FragColor = vec4(mix(color, light, clamp(pow(edge,1.6)+band*.7,0.,1.)), a*clamp(.16+pow(edge,1.8)*.95+band*.6,0.,1.));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
/** A great bell of light around the miko rings once: the wave pushes everybody away and puts out shots and seals. */
function Bell({ born, who, at }: Burst) {
  const [color, light] = tone('bell');
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const waves = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ bell: ghostMaterial(color, light), w0: paint(light), w1: paint(color), w2: paint(light), star: paint('#ffffff') }));
  useFrame(({ camera }) => {
    const t = clock.t - born, hit = RULES.fight.bell.windup / 1000, k = Math.max(0, t - hit), R = RULES.fight.bell.reach;
    const s = seats.get(who) ?? at;
    if (!root.current || !body.current || !waves.current) return;
    if (t < hit + 0.05) root.current.position.set(s.x, s.y, s.z);
    body.current.position.y = 0.05 + (1 - ease(t / hit)) * 1.5;
    body.current.rotation.z = k ? Math.sin(k * 17) * 0.17 * Math.exp(-k * 3) : 0;
    body.current.scale.setScalar(1.28 + 0.12 * ease(k / 0.12));
    m.bell.uniforms.a!.value = Math.min(1, t * 8) * Math.max(0, 1 - k / 0.85);
    waves.current.children.forEach((w, i) => {
      const p = Math.min(1, Math.max(0, k - i * 0.13) / 0.5);
      w.visible = p > 0 && p < 1;
      w.scale.setScalar(0.6 + ease(p) * R);
      [m.w0, m.w1, m.w2][i]!.opacity = (1 - p) * 0.95;
    });
    const spark = root.current.children[2] as THREE.Mesh;
    spark.quaternion.copy(camera.quaternion);
    spark.scale.setScalar(k ? 2.2 * Math.max(0.001, 1 - k / 0.2) : 0.001);
  });
  return (
    <group ref={root}>
      <mesh ref={body} geometry={bell} material={m.bell} renderOrder={10} raycast={none} />
      <group ref={waves}>
        {[m.w0, m.w1, m.w2].map((w, i) => <mesh key={i} geometry={flatRing} material={w} position-y={[0.12, 0.7, 1.25][i]!} raycast={none} />)}
      </group>
      <mesh geometry={star} material={m.star} position-y={1.1} renderOrder={12} raycast={none} />
    </group>
  );
}

/** The sheet a little spirit is cut from: head, sleeves, skirt with its cuts, folds of the paper, a charm written in red, two eyes. */
const dollPaper = (() => {
  let made: THREE.Texture | null = null;
  return () => {
    if (made) return made;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 288;
    const g = c.getContext('2d')!;
    const cut = new Path2D();
    cut.moveTo(110, 92);
    for (const [x, y] of [[94, 100], [16, 104], [10, 176], [34, 170], [58, 182], [84, 166], [88, 190], [60, 278], [84, 270], [102, 282], [128, 270], [154, 282], [172, 270], [196, 278], [168, 190], [172, 166], [198, 182], [222, 170], [246, 176], [240, 104], [162, 100], [146, 92]] as const) cut.lineTo(x, y);
    cut.bezierCurveTo(196, 66, 182, 8, 128, 8);
    cut.bezierCurveTo(74, 8, 60, 66, 110, 92);
    g.save();
    g.clip(cut);
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 0, 256, 288);
    // Fibres of the paper, then its folds: one side of each in the light and one in the shade.
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = i % 3 ? 'rgba(196,176,140,.20)' : 'rgba(255,255,255,.7)';
      g.beginPath();
      const x = rnd(i) * 256, y = rnd(i, 1) * 288;
      g.moveTo(x, y);
      g.lineTo(x + (rnd(i, 2) - 0.5) * 34, y + (rnd(i, 3) - 0.5) * 34);
      g.stroke();
    }
    const fold = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, wide: number, dark: number) => {
      const f = g.createLinearGradient(x0, y0, x0 + nx * wide, y0 + ny * wide);
      f.addColorStop(0, `rgba(96,92,132,${dark})`);
      f.addColorStop(1, 'rgba(96,92,132,0)');
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.lineTo(x1 + nx * wide, y1 + ny * wide);
      g.lineTo(x0 + nx * wide, y0 + ny * wide);
      g.fill();
    };
    fold(128, 96, 128, 288, 1, 0, 44, 0.34);
    fold(88, 98, 84, 190, -1, 0, 40, 0.36);
    fold(168, 98, 172, 190, 1, 0, 40, 0.42);
    fold(70, 188, 186, 188, 0, 1, 30, 0.28);
    fold(100, 90, 156, 90, 0, 1, 18, 0.42);
    // The charm: a red sun and its writing, and the five-pointed star of the onmyoji over the heart.
    g.strokeStyle = g.fillStyle = '#c2301f';
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 4.5;
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = ((i * 2) / 5) * TAU - Math.PI / 2;
      g.lineTo(128 + Math.cos(a) * 25, 134 + Math.sin(a) * 25);
    }
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(128, 134, 30, 0, TAU);
    g.stroke();
    for (const [x, y, w, h] of [[110, 178, 36, 6], [125, 170, 6, 66], [108, 196, 40, 6], [112, 214, 6, 24], [138, 214, 6, 24], [106, 240, 44, 6], [30, 122, 5, 34], [42, 128, 16, 5], [42, 142, 16, 5], [221, 122, 5, 34], [198, 128, 16, 5], [198, 142, 16, 5]] as const) g.fillRect(x, y, w, h);
    // Two brush strokes for eyes, a dot on the forehead.
    g.strokeStyle = '#221a2c';
    g.lineWidth = 6;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + s * 12, 54);
      g.quadraticCurveTo(128 + s * 24, 62, 128 + s * 35, 50);
      g.stroke();
    }
    g.beginPath();
    g.arc(128, 30, 6, 0, TAU);
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(120,235,215,.95)';
    g.lineWidth = 3;
    g.stroke(cut);
    made = new THREE.CanvasTexture(c);
    made.colorSpace = THREE.SRGBColorSpace;
    made.anisotropy = 4;
    return made;
  };
})();
/** Folded, not flat: a crease down the middle, the sleeves back, the skirt blown behind. */
const doll = (() => {
  const g = new THREE.PlaneGeometry(1.0, 1.125, 8, 8), at = g.attributes.position!;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i);
    at.setZ(i, -Math.abs(x) * (y > 0.24 ? 0.12 : 0.42) - Math.max(0, -y) ** 1.6 * 0.35);
  }
  return g;
})();
/** The breath behind it: one long blade of light. */
const breath = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.3, 0, 0, 0, 0.02, 0, 0.3, 0, 0, 0, 0, -1.7], 3)).setAttribute('soft', new THREE.Float32BufferAttribute([1, 0, 0, 0.5, 1, 0, 1, 0], 2));
breath.setIndex([0, 1, 3, 1, 2, 3]);
/** One of the paper spirits, flying at the place of its shot. */
export function PaperSpirit({ at }: { at: () => { x: number; z: number; dx: number; dz: number; t: number } }) {
  const [color, light] = tone('paper');
  const g = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ paper: paint('#ffffff', 1, dollPaper()), glow: paint(color, 0.6, glowTexture()), breath: paint(light, 0.7) }));
  useFrame(({ camera }) => {
    const s = at();
    if (!g.current) return;
    g.current.position.set(s.x, 1.02 + Math.sin(s.t * 7) * 0.12, s.z);
    g.current.rotation.set(0.42, Math.atan2(s.dx, s.dz), Math.sin(s.t * 9) * 0.3, 'YXZ');
    g.current.scale.setScalar(Math.min(1, 0.3 + s.t * 4) * 1.05);
    const [body, halo] = g.current.children as THREE.Mesh[];
    // The sleeves beat like wings.
    body!.scale.set(0.9 + 0.1 * Math.sin(s.t * 22), 1, 1 + 0.9 * Math.sin(s.t * 22));
    halo!.quaternion.copy(g.current.quaternion).invert().multiply(camera.quaternion);
  });
  return (
    <group ref={g}>
      <mesh geometry={doll} material={m.paper} renderOrder={11} raycast={none} />
      <mesh geometry={square} material={m.glow} scale={1.7} raycast={none} />
      <mesh geometry={breath} material={m.breath} position={[0, 0.02, -0.12]} rotation-x={-0.42} renderOrder={10} raycast={none} />
    </group>
  );
}
