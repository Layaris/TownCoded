import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RULES, SHAPES, hideProps, type GameView, type Shape, type TossMessage } from '@towncoded/shared';
import { isleSound } from '../sfx';
import { SPECIALS } from './fightStyles';
import { Around } from './FightFx';
import { TAU, dot, ease, flatRing, paint, shard, square, thinRing, useOwn, type Vec } from './fightShapes';
import { bombModel, crownModel, ghostModel, hillMesh, isleMaterial, oniModel, shapeModel, shine } from './isleShapes';
import { ghost, moundScale, mounds, onPlay, rise, useGame } from './playground';
import { aside, hearing, walkers } from './walkers';
import { glowTexture } from './voxel';
import { flakes } from './Prints';
import { shake, steered } from './fights';
import { Creature } from './Creature';
import { creatureFor } from './creature';
import { SoftGraphic } from './GraphicAppear';

export type TossKind = 'snow' | 'petals' | 'leaves' | 'water';
const pose = new THREE.Object3D();
const none = () => null;

type Fx =
  | { id: number; born: number; kind: 'flight'; m: TossMessage }
  | { id: number; born: number; kind: 'splash'; at: Vec }
  | { id: number; born: number; kind: 'bloom'; at: Vec }
  | { id: number; born: number; kind: 'burst'; at: Vec; color: string; light: string; words?: string };
type NewFx<T = Fx> = T extends Fx ? Omit<T, 'id' | 'born'> : never;
let serial = 0;
const seconds = () => performance.now() / 1000;

/** Everything of the games on foot that stands on the island or flies over it. Empty while nobody plays. */
export function PlaygroundFx({ rings, toss, snowy, night }: { rings: number; toss: TossKind; snowy: boolean; night: number }) {
  const play = useGame();
  const g = play?.g;
  const [list, setList] = useState<Fx[]>([]);
  // Asked for while the players gather: who hides must never be an empty place on somebody's page.
  const kind = g?.kind;
  useEffect(() => {
    if (kind === 'hide') SHAPES.forEach(shapeModel);
    if (kind === 'hill') hillMesh(snowy);
    if (kind === 'bomb') bombModel();
  }, [kind, snowy]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (f: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t);
        f();
      }, ms);
      timers.add(t);
    };
    const add = (fx: NewFx, ms: number) => {
      const id = ++serial;
      setList((l) => [...l.slice(-30), { ...fx, id, born: seconds() } as Fx]);
      later(() => setList((l) => l.filter((f) => f.id !== id)), ms);
    };
    const place = (handle?: string) => {
      const w = handle ? walkers.get(handle) : undefined;
      return w ? { x: w.x, y: w.y + rise(w.x, w.z), z: w.z } : null;
    };
    const near = (at: Vec | null) => (at ? Math.max(0.12, hearing(at.x, at.z)) : 0.3);
    const side = (at: Vec | null) => (at ? aside(at.x, at.z) : 0);
    /** Throws of this page still in the air. */
    const thrown = new Set<number>();
    const off = onPlay((n) => {
      if (n.k === 'toss') {
        if (n.m.from === steered()) {
          thrown.add(n.m.id);
          later(() => thrown.delete(n.m.id), n.m.ms + 3000);
        }
        const [x, y, z] = n.m.to;
        add({ kind: 'flight', m: n.m }, n.m.ms + 40);
        isleSound('toss', near({ x: n.m.at[0], y: 0, z: n.m.at[2] }), aside(n.m.at[0], n.m.at[2]));
        later(() => {
          add({ kind: 'splash', at: { x, y: Math.max(y, 0.1) + rise(x, z), z } }, 900);
          isleSound('splat', near({ x, y, z }), aside(x, z));
        }, n.m.ms);
        return;
      }
      if (n.k === 'splat') {
        // Whoever threw it sees that it struck: a miss only leaves its splash on the grass.
        const at = place(n.m.who);
        if (at && thrown.delete(n.m.id)) {
          add({ kind: 'burst', at, color: '#ffd15c', light: '#fff6d8', words: '!' }, 900);
          isleSound('tag', 0.7, side(at));
        }
        return;
      }
      if (n.k !== 'game' || !n.e) return;
      const { e } = n;
      const { who } = n.play.g;
      if (e.k === 'tag') {
        const at = place(who[e.who]?.handle);
        if (at) add({ kind: 'burst', at, color: '#ff5a4d', light: '#ffd9a0' }, 900);
        isleSound('tag', near(at), side(at));
      } else if (e.k === 'found' || e.k === 'wrong' || e.k === 'nothing') {
        const at = e.k === 'found' ? place(who[e.who]?.handle) : place(who[e.by]?.handle);
        if (at && e.k === 'found') add({ kind: 'burst', at, color: '#ffd15c', light: '#fff6d8', words: '!' }, 1100);
        isleSound(e.k === 'found' ? 'found' : 'wrong', near(at), side(at));
      } else if (e.k === 'shape') {
        const at = place(who[e.who]?.handle);
        if (at) add({ kind: 'burst', at, color: '#f7efe0', light: '#ffffff' }, 800);
      } else if (e.k === 'veil') {
        add({ kind: 'burst', at: { x: e.x, y: 0.3, z: e.z }, color: '#7fe3ff', light: '#ffffff' }, 1000);
        isleSound('veil', 1);
      } else if (e.k === 'move') isleSound('move', 0.8);
      else if (e.k === 'lit') {
        const at = place(who[e.who]?.handle);
        if (at) add({ kind: 'burst', at: { ...at, y: at.y + 1.2 }, color: '#ffb347', light: '#fff3b0' }, 900);
        isleSound('lit', near(at), side(at));
      } else if (e.k === 'boom') {
        const at = place(who[e.who]?.handle) ?? { x: e.x, y: 0, z: e.z };
        add({ kind: 'burst', at, color: '#ff7a3c', light: '#fff3b0' }, 900);
        add({ kind: 'bloom', at }, 3200);
        flakes('puff', 12, at.x, at.y + 0.8, at.z, 0.8, 1.6);
        isleSound('boom', Math.max(0.5, near(at)), side(at));
        const [mine] = [...walkers].find(([, w]) => w.local) ?? [];
        const close = hearing(at.x, at.z);
        if (mine && close > 0.2) shake.power = Math.max(shake.power, 0.5 * close);
      }
    });
    return () => {
      off();
      timers.forEach(clearTimeout);
    };
  }, []);
  const on = g && (g.phase === 'ready' || g.phase === 'hide' || g.phase === 'go') ? g : null;
  return (
    <group name="Island games">
      {on?.kind === 'hide' && <Decoys key={on.id} g={on} until={play!.until} rings={rings} />}
      {(on?.kind === 'hill' || mounds.length > 0) && <Hills snowy={snowy} g={on?.kind === 'hill' ? on : null} />}
      {on?.kind === 'hill' && on.who.map((w, i) => !w.out && (
        <Around key={w.handle} handle={w.handle} style={SPECIALS[w.aura ?? ''] ?? SPECIALS.none!} full={() => on.phase === 'go' && (on.ki[i] ?? 0) >= RULES.fight.ki} />
      ))}
      {on?.kind === 'ghost' && on.ghost && <Ghost veils={on.ghost.veils} night={night} />}
      {list.map((f) => (f.kind === 'flight' ? <Flight key={f.id} {...f} toss={toss} /> : f.kind === 'bloom' ? <Bloom key={f.id} {...f} /> : f.kind === 'splash' ? <Burst key={f.id} {...f} {...SPLASH[toss]} small /> : <Burst key={f.id} {...f} />))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Hide and seek

/** The false lanterns and bushes. One that was looked into is gone. Now and then who hides gives a glint away. */
function Decoys({ g, until, rings }: { g: GameView; until: number; rings: number }) {
  const props = useMemo(() => hideProps(g.id, g.island, rings), [g.id, g.island, rings]);
  const root = useRef<THREE.Group>(null);
  const born = useRef(performance.now());
  const latest = useRef({ g, until });
  latest.current = { g, until };
  const glints = useRef<(THREE.Mesh | null)[]>([]);
  const said = useRef(-1);
  const m = useOwn(() => ({ glint: paint('#fff3b0', 0.95, glowTexture()) }));
  useFrame(({ camera }) => {
    const now = performance.now();
    root.current?.children.forEach((c, i) => {
      if (i >= props.length) return;
      const gone = latest.current.g.open.includes(i);
      const goal = gone ? 0 : ease((now - born.current - i * 30) / 420);
      const k = gone ? Math.max(0, c.scale.x - 0.08) : goal;
      c.scale.setScalar(Math.max(0.0001, k));
      c.visible = k > 0.01;
    });
    // One glint every so often, for a moment, on each spirit still hidden: also the most patient ones can be found.
    const { hintMs, ms } = RULES.isle.hide;
    const t = latest.current.g.phase === 'go' ? ms - (latest.current.until - now) : 0;
    const turn = Math.floor(t / hintMs);
    const k = turn > 0 ? (t % hintMs) / 1300 : 2;
    latest.current.g.who.forEach((p, i) => {
      const mesh = glints.current[i];
      if (!mesh) return;
      const w = walkers.get(p.handle);
      mesh.visible = k < 1 && !!p.shape && !p.out && !!w;
      if (!mesh.visible || !w) return;
      mesh.position.set(w.x, w.y + 1.1 + k * 0.5, w.z);
      mesh.quaternion.copy(camera.quaternion);
      mesh.rotateZ(k * 2);
      mesh.scale.setScalar(1.5 * Math.sin(Math.PI * k));
    });
    if (turn > 0 && turn !== said.current) isleSound('hint', 0.8);
    said.current = turn;
  });
  return (
    <group>
      <group ref={root}>
        {props.map((p, i) => <mesh key={i} geometry={shapeModel(p.shape)} material={isleMaterial()} position={[p.x, 0, p.z]} rotation-y={p.yaw} scale={0.0001} castShadow receiveShadow dispose={null} raycast={none} />)}
      </group>
      {g.who.map((p, i) => <mesh key={p.handle} ref={(o) => void (glints.current[i] = o)} geometry={square} material={m.glint} visible={false} renderOrder={12} raycast={none} />)}
    </group>
  );
}

/** What a hidden spirit looks like: the same thing as the decoys, hopping when it moves. */
export function Disguise({ shape, mine, handle }: { shape: Shape; mine: boolean; handle: string }) {
  const mesh = useRef<THREE.Mesh>(null);
  const born = useRef(performance.now());
  const hop = useRef({ t: 0, x: 0, z: 0 });
  const m = useOwn(() => ({ ring: paint('#ffe7a0', 0.8) }));
  useEffect(() => void (born.current = performance.now()), [shape]);
  useFrame((_, dt) => {
    const o = mesh.current;
    const w = walkers.get(handle);
    if (!o || !w) return;
    const h = hop.current;
    const moved = Math.hypot(w.x - h.x, w.z - h.z);
    // Speed of the others is not known: any change of place in the last moments makes it hop.
    if (moved > 0.02) Object.assign(h, { x: w.x, z: w.z, t: Math.max(h.t, 0.24) });
    h.t = Math.max(0, h.t - dt);
    const beat = h.t > 0 ? Math.abs(Math.sin(performance.now() / 95)) : 0;
    const pop = ease((performance.now() - born.current) / 260);
    o.position.y = beat * 0.17;
    o.scale.set((0.6 + pop * 0.4) * (1 - beat * 0.06), (0.6 + pop * 0.4) * (1 + beat * 0.09), (0.6 + pop * 0.4) * (1 - beat * 0.06));
    o.rotation.z = beat ? Math.sin(performance.now() / 190) * 0.07 : 0;
  });
  return (
    <group name="Disguise">
      <mesh ref={mesh} geometry={shapeModel(shape)} material={isleMaterial()} castShadow receiveShadow dispose={null} raycast={none} />
      {mine && <mesh geometry={flatRing} material={m.ring} position-y={0.04} scale={0.72} raycast={none} />}
    </group>
  );
}

/** Held over the head: a firework shell. The nearer it is to going off, the faster it swells, reddens and spits sparks. */
export function BombSign({ y }: { y: number }) {
  const g = useRef<THREE.Group>(null);
  const spark = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const beat = useRef({ t: 0, last: 0, drop: 0 });
  const heat = useGame()?.g.bomb?.heat ?? 0;
  const m = useOwn(() => ({ ring: paint('#ff7a3c', 0.8), glow: paint('#ff5a3c', 0.5, glowTexture()), spark: paint('#fff3b0', 1, glowTexture()) }));
  useFrame(({ camera }, dt) => {
    const o = g.current;
    if (!o?.parent) return;
    const b = beat.current;
    b.t += dt * [1.6, 2.6, 4.4, 8][heat]!;
    const k = Math.exp(-(b.t % 1) * 4);
    if (Math.floor(b.t) !== b.last) {
      b.last = Math.floor(b.t);
      const at = o.getWorldPosition(tmp);
      isleSound('fuse', Math.max(0.15, hearing(at.x, at.z)), aside(at.x, at.z));
    }
    o.position.y = y + 0.3 + k * 0.05;
    o.rotation.set(0, performance.now() / 700, Math.sin(b.t * 6.28) * 0.05 * (1 + heat));
    o.scale.setScalar(1 + k * (0.05 + heat * 0.05));
    o.parent.getWorldQuaternion(pose.quaternion);
    pose.quaternion.invert().multiply(camera.quaternion);
    if (halo.current) {
      halo.current.position.y = o.position.y;
      halo.current.quaternion.copy(pose.quaternion);
      halo.current.scale.setScalar(1.7 + k * (0.4 + heat * 0.35));
    }
    m.glow.opacity = 0.25 + heat * 0.12 + k * 0.25;
    if (spark.current) {
      // On the tip of the fuse, that shortens.
      const tip = o.localToWorld(tmp.set(0.17 - heat * 0.04, 0.63 - heat * 0.045, 0));
      if ((b.drop += dt) > 0.07) {
        b.drop = 0;
        flakes('spark', 1 + heat, tip.x, tip.y, tip.z, 0.04, 0.8);
      }
      o.parent.worldToLocal(tip);
      spark.current.position.copy(tip);
      spark.current.quaternion.copy(pose.quaternion);
      spark.current.scale.setScalar(0.42 + Math.random() * 0.22);
    }
    if (ring.current) {
      const p = b.t % 1;
      ring.current.scale.setScalar(0.5 + p * 0.65);
      m.ring.opacity = 0.85 * (1 - p);
    }
  });
  return (
    <>
      <group ref={g} position-y={y}>
        <mesh geometry={bombModel()} material={isleMaterial()} dispose={null} raycast={none} castShadow />
      </group>
      <mesh ref={halo} geometry={square} material={m.glow} raycast={none} />
      <mesh ref={spark} geometry={square} material={m.spark} renderOrder={6} raycast={none} />
      <mesh ref={ring} geometry={flatRing} material={m.ring} position-y={0.05} raycast={none} />
    </>
  );
}
const tmp = new THREE.Vector3();

const FLOWER = ['#ff6b5e', '#ffd15c', '#7fe3ff', '#ff9fd0', '#a8f08a'];
const PETALS = 90;
/** The firework itself: a rocket goes up with whoever was thrown, and opens over the roofs. */
function Bloom({ born, at }: { born: number; at: Vec }) {
  const bits = useRef<THREE.InstancedMesh>(null);
  const face = useRef<THREE.Mesh>(null);
  const high = 7.5, rise = 0.6;
  const m = useOwn(() => ({ bits: paint('#ffffff'), glow: paint('#fff3b0', 0.9, glowTexture()) }));
  const petals = useMemo(() => {
    const inner = FLOWER[Math.floor(Math.random() * FLOWER.length)]!, outer = FLOWER[Math.floor(Math.random() * FLOWER.length)]!;
    return Array.from({ length: PETALS }, (_, i) => {
      // Even on a ball: a flower that is round from every side.
      const small = i % 3 === 0, y = 1 - (2 * (i + 0.5)) / PETALS, a = i * 2.39996, r = Math.sqrt(1 - y * y), v = small ? 3.2 : 6.4;
      return { x: Math.cos(a) * r * v, y: y * v, z: Math.sin(a) * r * v, c: new THREE.Color(small ? '#fff3b0' : i % 2 ? inner : outer), late: Math.random() * 0.4 };
    });
  }, []);
  useEffect(() => petals.forEach((p, i) => bits.current?.setColorAt(i, p.c)), [petals]);
  useFrame(({ camera }) => {
    const mesh = bits.current;
    if (!mesh) return;
    const t = seconds() - born, up = Math.min(1, t / rise), o = t - rise;
    const top = at.y + 1 + (high - 1) * (1 - (1 - up) ** 2);
    petals.forEach((p, i) => {
      if (o < 0) {
        // A tail of sparks behind the rocket.
        const k = i / PETALS;
        pose.position.set(at.x + Math.sin(i * 4) * k * 0.25, top - k * 1.7, at.z + Math.cos(i * 4) * k * 0.25);
        pose.scale.setScalar(0.2 * (1 - k));
      } else {
        const go = (1 - Math.exp(-2.1 * o)) / 2.1;
        pose.position.set(at.x + p.x * go, top + p.y * go - 0.75 * o * o, at.z + p.z * go);
        const left = Math.max(0, 1 - (o + p.late) / 2.4);
        pose.scale.setScalar(0.26 * left * (o > 1.1 ? 0.55 + Math.random() * 0.9 : 1));
      }
      pose.rotation.set(0, 0, 0);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (!face.current) return;
    face.current.position.set(at.x, top, at.z);
    face.current.quaternion.copy(camera.quaternion);
    face.current.scale.setScalar(o < 0 ? 0.9 : 3 + o * 9);
    m.glow.opacity = o < 0 ? 0.9 : Math.max(0, 0.9 - o * 2.4);
  });
  return (
    <group>
      <instancedMesh ref={bits} args={[dot, m.bits, PETALS]} frustumCulled={false} raycast={none} />
      <mesh ref={face} geometry={square} material={m.glow} raycast={none} />
    </group>
  );
}

/** Over the head of who has it, or seeks: the face of an oni. A crown for the champion of the week. */
export function HeadSign({ kind, y }: { kind: 'oni' | 'crown'; y: number }) {
  const g = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({ ring: paint('#ff5a4d', 0.8), glow: paint(kind === 'oni' ? '#ff6a4d' : '#ffd66b', kind === 'oni' ? 0.5 : 0.28, glowTexture()) }));
  useFrame(({ camera }) => {
    if (!g.current?.parent) return;
    const t = performance.now() / 1000;
    g.current.position.y = y + Math.sin(t * (kind === 'oni' ? 5 : 1.8)) * (kind === 'oni' ? 0.05 : 0.025);
    // The mask always looks at whoever looks; the crown turns slowly.
    if (kind === 'oni') {
      g.current.parent.getWorldQuaternion(pose.quaternion);
      g.current.quaternion.copy(pose.quaternion.invert()).multiply(camera.quaternion);
    } else g.current.rotation.y = t * 0.5;
    if (ring.current) {
      const k = (t * 1.3) % 1;
      ring.current.scale.setScalar(0.5 + k * 0.65);
      m.ring.opacity = 0.85 * (1 - k);
    }
  });
  return (
    <>
      <group ref={g} position-y={y}>
        <mesh geometry={kind === 'oni' ? oniModel() : crownModel()} material={isleMaterial()} scale={kind === 'oni' ? 0.92 : 1.05} dispose={null} raycast={none} />
        {kind === 'oni' && <mesh geometry={square} material={m.glow} scale={1.5} position-z={-0.12} raycast={none} />}
      </group>
      {kind === 'oni' && <mesh ref={ring} geometry={flatRing} material={m.ring} position-y={0.05} raycast={none} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// King of the hill

function Hills({ snowy, g }: { snowy: boolean; g: GameView | null }) {
  const [, again] = useState(0);
  const root = useRef<THREE.Group>(null);
  const crown = useRef<THREE.Mesh>(null);
  const m = useOwn(() => ({ ring: paint('#ffd15c', 0.9), idle: paint('#ffffff', 0.5) }));
  const r = RULES.isle.hill.r;
  const taken = g?.hill?.on != null;
  useFrame(() => {
    const now = performance.now();
    root.current?.children.forEach((c, i) => {
      const hill = mounds[i];
      if (hill) c.scale.set(1, Math.max(0.001, moundScale(hill, now)), 1);
      if (hill) c.visible = moundScale(hill, now) > 0.01;
    });
    if (crown.current) crown.current.scale.setScalar(r * (0.92 + Math.sin(now / 160) * (taken ? 0.05 : 0.015)));
    // Hills that have gone down are forgotten.
    const left = mounds.filter((h) => !h.gone || now - h.gone < 800);
    if (left.length !== mounds.length) {
      mounds.splice(0, mounds.length, ...left);
      again((n) => n + 1);
    }
  });
  return (
    <group>
      <group ref={root}>
        {mounds.map((h) => <mesh key={h.born} geometry={hillMesh(snowy)} material={isleMaterial()} position={[h.x, 0, h.z]} scale={[1, 0.001, 1]} castShadow receiveShadow dispose={null} raycast={none} />)}
      </group>
      {g?.hill && <mesh ref={crown} geometry={flatRing} material={taken ? m.ring : m.idle} position={[g.hill.x, 0.62, g.hill.z]} raycast={none} />}
    </group>
  );
}

// ---------------------------------------------------------------------------
// The ghost

const flame = new THREE.ConeGeometry(0.11, 0.36, 10).translate(0, 0.1, 0);
function Ghost({ veils, night }: { veils: number; night: number }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const fires = useRef<THREE.InstancedMesh>(null);
  const trail = useRef<THREE.InstancedMesh>(null);
  const at = useRef({ x: ghost.x, z: ghost.z, yaw: ghost.yaw, seen: 0, puffs: [] as Vec[], next: 0 });
  const m = useOwn(() => ({
    body: shine(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, transparent: true, opacity: 0.9 })),
    halo: paint('#8fe6ff', 0.5, glowTexture()), fire: paint('#7fe3ff', 0.85), trail: paint('#c9f4ff', 0.35),
  }));
  useEffect(() => {
    isleSound('spook', 1);
  }, []);
  useFrame(({ camera }, dt) => {
    const o = root.current;
    if (!o || !body.current) return;
    const p = at.current;
    const now = performance.now();
    if (ghost.jumped !== p.seen) Object.assign(p, { x: ghost.x, z: ghost.z, yaw: ghost.yaw, seen: ghost.jumped, puffs: [] });
    const k = 1 - Math.exp(-dt * 9);
    p.x += (ghost.x - p.x) * k;
    p.z += (ghost.z - p.z) * k;
    p.yaw += Math.atan2(Math.sin(ghost.yaw - p.yaw), Math.cos(ghost.yaw - p.yaw)) * Math.min(1, dt * 8);
    const t = now / 1000;
    const up = 0.22 + Math.sin(t * 2.6) * 0.1;
    o.position.set(p.x, rise(p.x, p.z), p.z);
    // It comes back out of nothing after each touch.
    const show = ease((now - p.seen) / 700);
    body.current.position.y = up;
    // It peeks over its shoulder at whoever chases it.
    body.current.rotation.set(0.2, p.yaw + Math.sin(t * 1.7) * 0.5, Math.sin(t * 3.4) * 0.07);
    body.current.scale.set(show, show * (1 + Math.sin(t * 5.2) * 0.03), show);
    m.body.opacity = 0.9 * show;
    if (halo.current) {
      halo.current.quaternion.copy(camera.quaternion);
      halo.current.position.y = up + 0.8;
      halo.current.scale.setScalar(3.6 + Math.sin(t * 3) * 0.25);
      m.halo.opacity = (0.28 + night * 0.4) * show;
    }
    // One flame for each veil it still has.
    if (fires.current) {
      for (let i = 0; i < RULES.isle.ghost.maxVeils; i++) {
        const a = (i / Math.max(1, veils)) * TAU + t * 1.6;
        pose.position.set(Math.sin(a) * 0.85, up + 0.85 + Math.sin(t * 3 + i * 2) * 0.13, Math.cos(a) * 0.85);
        pose.rotation.set(0, 0, Math.sin(t * 9 + i) * 0.2);
        pose.scale.setScalar(i < veils ? show * (0.9 + Math.sin(t * 13 + i * 3) * 0.12) : 0);
        pose.updateMatrix();
        fires.current.setMatrixAt(i, pose.matrix);
      }
      fires.current.instanceMatrix.needsUpdate = true;
    }
    if (!trail.current) return;
    if (now > p.next) {
      p.next = now + 90;
      p.puffs = [{ x: p.x, y: now, z: p.z }, ...p.puffs].slice(0, 12);
    }
    for (let i = 0; i < 12; i++) {
      const puff = p.puffs[i];
      const age = puff ? (now - puff.y) / 1100 : 1;
      pose.position.set((puff?.x ?? 0) - p.x, 0.35 + age * 0.4, (puff?.z ?? 0) - p.z);
      pose.rotation.set(0, 0, 0);
      pose.scale.setScalar(Math.max(0, (1 - age) * 0.5));
      pose.updateMatrix();
      trail.current.setMatrixAt(i, pose.matrix);
    }
    trail.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root} name="Island ghost">
      <group ref={body}>
        <SoftGraphic fallback={<mesh geometry={ghostModel()} material={m.body} castShadow dispose={null} raycast={none} />}>
          <Creature look={creatureFor('isle:ghost')!} pet={false} castShadow receiveShadow={false} />
        </SoftGraphic>
      </group>
      <mesh ref={halo} geometry={square} material={m.halo} raycast={none} />
      <instancedMesh ref={fires} args={[flame, m.fire, RULES.isle.ghost.maxVeils]} frustumCulled={false} raycast={none} />
      <instancedMesh ref={trail} args={[dot, m.trail, 12]} frustumCulled={false} raycast={none} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Things thrown

const petal = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.1);
  s.bezierCurveTo(-0.1, -0.02, -0.08, 0.09, -0.015, 0.1);
  s.lineTo(0, 0.075);
  s.lineTo(0.015, 0.1);
  s.bezierCurveTo(0.08, 0.09, 0.1, -0.02, 0, -0.1);
  return new THREE.ShapeGeometry(s);
})();
const leaf = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * TAU, r = i % 2 ? 0.05 : 0.125;
    if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else s.moveTo(0, r);
  }
  return new THREE.ShapeGeometry(s);
})();
const SPLASH: Record<TossKind, { color: string; light: string; bit: THREE.BufferGeometry }> = {
  snow: { color: '#ffffff', light: '#e4f3ff', bit: dot },
  petals: { color: '#ff9fc0', light: '#ffd9e6', bit: petal },
  leaves: { color: '#ef7a3c', light: '#ffc36b', bit: leaf },
  water: { color: '#6cc9f5', light: '#e2f8ff', bit: dot },
};
const FLOCK = 14;

function Flight({ m: { at, to, ms, from }, born, toss }: { m: TossMessage; born: number; toss: TossKind }) {
  const root = useRef<THREE.Group>(null);
  const flock = useRef<THREE.InstancedMesh>(null);
  const solid = toss === 'snow' || toss === 'water';
  const m = useOwn(() => ({ ball: new THREE.MeshStandardMaterial({ color: toss === 'snow' ? '#ffffff' : '#5fbdf0', roughness: toss === 'snow' ? 0.9 : 0.2, emissive: toss === 'snow' ? '#c9ddf0' : '#2a7fb5', emissiveIntensity: 0.35 }), bits: paint(SPLASH[toss].color, 0.95), light: paint(SPLASH[toss].light, 0.8) }));
  // It leaves from where the hand is drawn, which can be a step away from where the server had it.
  const start = useMemo(() => {
    const w = walkers.get(from);
    return w && Math.hypot(w.x - at[0], w.z - at[2]) < 1.5 ? { x: w.x, y: w.y + 1.25 + rise(w.x, w.z), z: w.z } : { x: at[0], y: at[1], z: at[2] };
  }, []);
  const end = to[1] + rise(to[0], to[2]);
  useFrame(() => {
    if (!root.current) return;
    const p = Math.min(1, ((seconds() - born) * 1000) / ms);
    const arc = 0.35 + Math.hypot(to[0] - start.x, to[2] - start.z) * 0.07;
    root.current.position.set(start.x + (to[0] - start.x) * p, start.y + (end - start.y) * p + 4 * p * (1 - p) * arc, start.z + (to[2] - start.z) * p);
    root.current.rotation.set(p * 9, p * 5, 0);
    if (!flock.current) return;
    for (let i = 0; i < FLOCK; i++) {
      const a = i * 2.4, r = solid ? 0.12 + p * 0.12 : 0.12 + 0.2 * ((i * 0.37) % 1) + p * 0.14;
      pose.position.set(Math.sin(a) * r, Math.cos(a * 1.7) * r, Math.cos(a) * r);
      pose.rotation.set(a + p * 12, a * 2, p * 9);
      pose.scale.setScalar(solid ? 0.12 : 1.3);
      pose.updateMatrix();
      flock.current.setMatrixAt(i, pose.matrix);
    }
    flock.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root}>
      {solid && <mesh geometry={dot} material={m.ball} scale={toss === 'snow' ? 0.5 : [0.46, 0.54, 0.46]} castShadow raycast={none} />}
      <instancedMesh ref={flock} args={[SPLASH[toss].bit, m.bits, FLOCK]} frustumCulled={false} raycast={none} />
    </group>
  );
}

/** A puff that opens: a hit, a change of shape, a touch. */
function Burst({ born, at, color, light, words, bit = shard, small }: { born: number; at: Vec; color: string; light: string; words?: string; bit?: THREE.BufferGeometry; small?: boolean }) {
  const bits = useRef<THREE.InstancedMesh>(null);
  const face = useRef<THREE.Group>(null);
  const n = small ? 20 : 26;
  const m = useOwn(() => ({ bits: paint(color), ring: paint(light, 0.9), glow: paint(light, 0.7, glowTexture()) }));
  const flight = useMemo(() => Array.from({ length: n }, () => {
    const a = Math.random() * TAU, v = 1.4 + Math.random() * 2.6;
    return { x: Math.cos(a) * v, y: 0.6 + Math.random() * 3, z: Math.sin(a) * v, s: 0.6 + Math.random() * 0.9, turn: Math.random() * 9 };
  }), [n]);
  const k = bit === dot ? 0.2 : bit === shard ? 1.2 : 1.1;
  useFrame(({ camera }) => {
    const t = seconds() - born, p = Math.min(1, t / 0.85);
    if (face.current) {
      face.current.quaternion.copy(camera.quaternion);
      const [ring, halo] = face.current.children as THREE.Mesh[];
      ring!.scale.setScalar(0.2 + ease(p * 1.4) * (small ? 0.9 : 1.5));
      halo!.scale.setScalar(small ? 1.7 : 3);
    }
    m.ring.opacity = Math.max(0, 0.9 - p * 1.6);
    m.glow.opacity = Math.max(0, 0.7 - p * 1.8);
    if (!bits.current) return;
    flight.forEach((f, i) => {
      const go = (1 - Math.exp(-3.4 * t)) / 3.4;
      pose.position.set(f.x * go, f.y * go - 2.2 * t * t, f.z * go);
      pose.rotation.set(f.turn * t, f.turn, f.turn * t * 0.6);
      pose.scale.setScalar(f.s * k * (1 - p));
      pose.updateMatrix();
      bits.current!.setMatrixAt(i, pose.matrix);
    });
    bits.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at.x, at.y + (small ? 0 : 0.8), at.z]}>
      <group ref={face}>
        <mesh geometry={thinRing} material={m.ring} position-z={0.3} raycast={none} />
        <mesh geometry={square} material={m.glow} position-z={0.25} raycast={none} />
      </group>
      <instancedMesh ref={bits} args={[bit, m.bits, n]} frustumCulled={false} raycast={none} />
      {words && <Html position={[0, 1.3, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[34, 31]}><b className="fight-number" data-big="true">{words}</b></Html>}
    </group>
  );
}
