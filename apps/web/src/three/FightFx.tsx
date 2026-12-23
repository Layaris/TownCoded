import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { HEROES, RULES, heavy, type FightStyle } from '@towncoded/shared';
import { acts, clock, energyOf, inPit, liveFights, onFight, onHill, runClock, seats, setCalm, useFights } from './fights';
import { SPECIALS, specialFor, type Special } from './fightStyles';
import { SpecialFx } from './SpecialFx';
import { Aura, BOOM, Boom, DASH, Dash, Shots } from './AuraFx';
import { DODGE, SKID, SLAM, Skid, Slam, Slip, ghostMaterial, windMaterial } from './DodgeFx';
import { onSlam } from './duelMotion';
import { ClassFx } from './ClassFx';
import { useVeiled } from './skills';
import { BeadHalo, StyleSlash, StyleWave } from './StyleFx';
import { TAU, airPaint, beam, bladeMaterial, crescent, dot, ease, emberPaint, flatRing, haloPaint, paint, pillarMaterial, puffPaint, shard, square, star, thinRing, useOwn, type Vec } from './fightShapes';
import { fightSound, specialSound } from '../sfx';
import { energySound } from '../auraSfx';
import { aside, hearing } from './walkers';
import { useReducedMotion } from './useReducedMotion';
import { glowTexture } from './voxel';

type Fx =
  | { id: number; born: number; kind: 'slash'; handle: string; n: number; style: Special; arm: FightStyle }
  | { id: number; born: number; kind: 'spark'; at: Vec; size: number; style: Special; words?: string; tone?: string }
  | { id: number; born: number; kind: 'wave'; at: Vec; yaw: number; power: number; style: Special; arm: FightStyle }
  | { id: number; born: number; kind: 'boom'; at: Vec; size: number; style: Special }
  | { id: number; born: number; kind: 'dash'; handle: string; style: Special }
  | { id: number; born: number; kind: 'parry'; at: Vec }
  | { id: number; born: number; kind: 'slip'; handle: string; style: Special }
  | { id: number; born: number; kind: 'skid'; handle: string }
  | { id: number; born: number; kind: 'slam'; at: Vec; hard: number }
  | { id: number; born: number; kind: 'fall'; at: Vec }
  | { id: number; born: number; kind: 'special'; from: string; to: string; style: Special; lands: number };
type NewFx<T = Fx> = T extends Fx ? Omit<T, 'id' | 'born'> : never;
const LIFE: Record<Fx['kind'], number> = { slash: 0.26, spark: 0.62, wave: 0.8, parry: 0.7, slip: DODGE, skid: SKID, slam: SLAM, fall: 2.4, special: 2.1, boom: BOOM, dash: DASH };
const life = (f: Fx) => LIFE[f.kind] + (f.kind === 'special' ? f.lands - RULES.fight.special.windup / 1000 : 0);
let serial = 0;
const pose = new THREE.Object3D();
const way = new THREE.Vector3(), AHEAD = new THREE.Vector3(0, 0, 1);
const hide = new THREE.Matrix4().makeScale(0, 0, 0);

/** Everything that flashes during a duel. Mounted on every full view of an island, idle until somebody fights; `pit`: down in the pagoda. */
export function FightFx({ pit = false }: { pit?: boolean }) {
  useFights();
  const calm = useReducedMotion();
  useEffect(() => setCalm(calm), [calm]);
  const [list, setList] = useState<Fx[]>([]);
  const live = useRef(list);
  live.current = list;
  useFrame((_, dt) => {
    if (!pit && !liveFights().length && !live.current.length && !acts.size) return;
    runClock(dt);
    if (live.current.some((f) => clock.t - f.born > life(f))) setList((l) => l.filter((f) => clock.t - f.born <= life(f)));
  }, -3);
  useEffect(() => onFight(({ who: all, me, duel, pit: down, e }) => {
    if (!!down !== pit) return;
    /** Of the many blows down there, only one's own are counted aloud. */
    const loud = !!duel || (pit && 'by' in e && 'who' in e && (e.by === me || e.who === me));
    const add = (...fx: NewFx[]) => setList((l) => [...l.slice(-24), ...fx.map((f) => ({ ...f, id: ++serial, born: clock.t }) as Fx)]);
    const heard = seats.get(all[0]!.handle);
    const near = me != null ? 1 : heard ? hearing(heard.x, heard.z) * 0.7 : 0;
    if (e.k === 'end') {
      if (e.how === 'fall') {
        add({ kind: 'fall', at: { x: e.x, y: 0, z: e.z } });
        fightSound('fall', near);
      } else if (e.how === 'hp') fightSound('ko', near);
      return;
    }
    if (e.k === 'gone') {
      const s = SPECIALS[all[e.who]?.aura ?? ''] ?? SPECIALS.none!;
      const at = { x: e.x, y: 1, z: e.z };
      const by = me != null ? 1 : hearing(e.x, e.z) * 0.7;
      // One that dies of tiredness just fades.
      if (e.how === 'far') return add({ kind: 'spark', at, size: 0.4, style: s });
      if (e.blow === 'blast') add({ kind: 'boom', at, size: 1.1, style: s });
      else add({ kind: 'spark', at, size: 0.8, style: s });
      return energySound(e.how === 'clash' ? 'clash' : e.blow === 'blast' ? 'boom' : 'burst', by, aside(e.x, e.z));
    }
    if (e.k === 'warp' || e.k === 'glow' || e.k === 'shot') return;
    // The abilities have their own effects (ClassFx).
    if (e.k === 'skill' || e.k === 'leap' || e.k === 'zone' || e.k === 'unzone' || e.k === 'mend') return;
    const who = all[e.who];
    if (!who) return;
    const style = SPECIALS[who.aura ?? ''] ?? SPECIALS.none!;
    const seat = seats.get(who.handle);
    if (!seat) return;
    const side = aside(seat.x, seat.z);
    if (e.k === 'move') {
      if (e.m === 'fast') {
        if (e.rush) {
          add({ kind: 'dash', handle: who.handle, style });
          energySound('rush', near, side);
        }
        add({ kind: 'slash', handle: who.handle, n: e.n ?? 0, style, arm: who.style });
        fightSound(e.n === 2 ? 'kick' : 'swing', near, who.style, side);
      } else if (e.m === 'strike' && e.n) {
        setTimeout(() => {
          const now = seats.get(who.handle);
          if (now) add({ kind: 'wave', at: { ...now }, yaw: now.yaw, power: e.n!, style, arm: who.style });
        }, RULES.fight.strike.windup * 0.8);
        fightSound('strike', near, who.style, side);
      } else if (e.m === 'special') {
        const lands = e.n ?? RULES.fight.special.windup / 1000;
        const far = (h: string) => Math.hypot((seats.get(h)?.x ?? 99) - seat.x, (seats.get(h)?.z ?? 99) - seat.z);
        const to = all.filter((o, i) => (pit ? i < HEROES !== e.who < HEROES && seats.has(o.handle) : o !== who)).sort((a, b) => far(a.handle) - far(b.handle))[0];
        if (to) add({ kind: 'special', from: who.handle, to: to.handle, style: specialFor(who), lands });
        specialSound(specialFor(who), near, side, lands);
      } else if (e.m === 'charge') fightSound('charge', near, 'fists', side);
      else if (e.m === 'bolt' || e.m === 'gather' || e.m === 'blast') energySound(e.m, near, side);
      else if (e.m === 'dodge') add({ kind: 'slip', handle: who.handle, style });
      return;
    }
    if (e.k === 'miss') return;
    const by = all[e.by];
    const chest = { x: seat.x, y: seat.y + 1.05, z: seat.z };
    const hers = e.blow === 'special' ? specialFor(by) : SPECIALS[by?.aura ?? ''] ?? SPECIALS.none!;
    if (e.how === 'hit') {
      add({ kind: 'spark', at: chest, size: { fast: 0.75, third: 1.25, strike: 1.7, special: 2.3, bolt: 0.85, blast: 1.7, paper: 0.8, slash: 1.5, mirror: 1.8, seal: 1.1, quake: 1.6, bell: 1.2 }[e.blow], style: hers, words: loud ? `-${Math.round(e.damage)}` : undefined });
      if (Math.hypot(e.push[0], e.push[1]) > 6) add({ kind: 'skid', handle: who.handle });
      if (e.blow === 'blast') add({ kind: 'boom', at: chest, size: 1.25, style: hers });
      if (e.shot) return energySound(e.blow === 'blast' ? 'boom' : 'burst', near, side);
      fightSound(e.blow === 'fast' ? 'hit' : 'smash', near, e.blow === 'special' ? 'fists' : by?.style, side);
    } else if (e.how === 'block') {
      add({ kind: 'spark', at: chest, size: 0.6, style: SPECIALS.none!, words: loud ? `-${Math.round(e.damage)}` : undefined, tone: 'block' });
      fightSound(heavy(e.blow) ? 'break' : 'block', near, 'fists', side);
    } else if (e.how === 'parry') {
      add({ kind: 'parry', at: chest });
      fightSound('parry', near, 'fists', side);
    }
  }), []);
  useEffect(() => onSlam((_, at, hard) => {
    setList((l) => [...l.slice(-24), { id: ++serial, born: clock.t, kind: 'slam', at, hard }]);
    fightSound('block', hearing(at.x, at.z) * Math.min(1, 0.35 + hard * 0.05), 'fists', aside(at.x, at.z));
  }), []);
  return (
    <group name="Duel">
      {(liveFights().some((l) => l.f.phase !== 'over') || onHill()) && <Warm />}
      {liveFights().filter((l) => l.f.phase !== 'wait').flatMap((l) => l.f.who.map((w) => <Seen key={`${l.f.id}:${w.handle}`} handle={w.handle}><Around handle={w.handle} style={SPECIALS[w.aura ?? ''] ?? SPECIALS.none!} full={() => l.f.phase === 'go' && l.f.ki[l.f.who[0].handle === w.handle ? 0 : 1] >= RULES.fight.ki} /></Seen>))}
      {[...liveFights().filter((l) => l.f.phase !== 'wait').flatMap((l) => l.f.who), ...(onHill()?.who ?? [])].filter((w) => w.style === 'beads').map((w) => <Seen key={`beads:${w.handle}`} handle={w.handle}><BeadHalo handle={w.handle} /></Seen>)}
      {liveFights().filter((l) => l.f.phase !== 'wait').flatMap((l) => l.f.who.map((w) => <Seen key={`aura:${l.f.id}:${w.handle}:${w.aura}`} handle={w.handle}><Aura handle={w.handle} style={SPECIALS[w.aura ?? ''] ?? SPECIALS.none!} calm={calm} /></Seen>))}
      {pit && inPit()?.who.slice(0, HEROES).filter((w) => w.handle).map((w) => <Around key={`pit:${w.handle}`} handle={w.handle} style={SPECIALS[w.aura ?? ''] ?? SPECIALS.none!} full={() => (energyOf(w.handle)?.ki ?? 0) >= 1} />)}
      {pit && inPit()?.who.slice(0, HEROES).filter((w) => w.handle).map((w) => <Aura key={`pit:${w.handle}:${w.aura}`} handle={w.handle} style={SPECIALS[w.aura ?? ''] ?? SPECIALS.none!} calm={calm} />)}
      <Shots calm={calm} pit={pit} />
      <ClassFx pit={pit} />
      {list.map((f) =>
        f.kind === 'slash' ? (f.arm === 'fists' ? <Slash key={f.id} {...f} /> : <StyleSlash key={f.id} {...f} arm={f.arm} life={LIFE.slash} />)
        : f.kind === 'spark' ? <Spark key={f.id} {...f} calm={calm} />
        : f.kind === 'wave' ? (f.arm === 'fists' ? <Wave key={f.id} {...f} /> : <StyleWave key={f.id} {...f} arm={f.arm} life={LIFE.wave} />)
        : f.kind === 'fall' ? <Fall key={f.id} {...f} />
        : f.kind === 'special' ? <SpecialFx key={f.id} born={f.born} lands={f.lands} from={f.from} to={f.to} style={f.style} calm={calm} />
        : f.kind === 'boom' ? <Boom key={f.id} {...f} />
        : f.kind === 'dash' ? <Dash key={f.id} {...f} />
        : f.kind === 'parry' ? <Parry key={f.id} {...f} />
        : f.kind === 'slip' ? <Slip key={f.id} {...f} calm={calm} />
        : f.kind === 'skid' ? <Skid key={f.id} {...f} calm={calm} /> : <Slam key={f.id} {...f} />,
      )}
    </group>
  );
}

/** What burns around a spirit goes with it into the smoke. */
function Seen({ handle, children }: { handle: string; children: ReactNode }) {
  return <group visible={!useVeiled(handle)}>{children}</group>;
}

// ---------------------------------------------------------------------------
// Blows

const TILT = [[0.42, 0.25, 0.95], [-0.42, 0.1, 1.2], [0.05, 0, 0.62]] as const;
function Slash({ born, handle, n, style }: Extract<Fx, { kind: 'slash' }>) {
  const g = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ blade: bladeMaterial(style.color, style.light) }));
  useFrame(() => {
    const seat = seats.get(handle);
    if (!g.current || !seat) return;
    const p = (clock.t - born) / LIFE.slash;
    g.current.position.set(seat.x, seat.y + TILT[n]![2], seat.z);
    g.current.rotation.set(0, seat.yaw + (n === 2 ? 1 - p * 3.2 : 0), 0);
    m.blade.uniforms.p!.value = p;
  });
  const size = n === 2 ? 1.75 : 1.35;
  return (
    <group ref={g}>
      <mesh geometry={crescent} material={m.blade} rotation={[TILT[n]![1], 0, TILT[n]![0]]} scale={[n === 1 ? -size : size, size, size]} raycast={() => null} />
    </group>
  );
}

function Spark({ born, at, size, style, words, tone, calm }: Extract<Fx, { kind: 'spark' }> & { calm: boolean }) {
  const face = useRef<THREE.Group>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const count = Math.round(8 + size * 10);
  const m = useOwn(() => ({ star: airPaint('#fffbe8'), color: airPaint(style.color), ring: airPaint(style.light, 0.9), glow: haloPaint(style.color, 0.8), bits: paint(style.light) }));
  const flight = useMemo(() => Array.from({ length: count }, () => {
    const a = Math.random() * TAU, u = Math.random() * 1.5 - 0.35, v = (2.4 + Math.random() * 4) * (0.6 + size * 0.45);
    return { x: Math.cos(a) * v, y: u * v, z: Math.sin(a) * v, s: 0.5 + Math.random() * 1.1 };
  }), [count, size]);
  const spin = useMemo(() => Math.random() * TAU, []);
  useFrame(({ camera }) => {
    const t = clock.t - born;
    const p = t / LIFE.spark;
    if (face.current) {
      face.current.quaternion.copy(camera.quaternion);
      const [a, b, ring, halo] = face.current.children as THREE.Mesh[];
      const pop = size * (0.35 + ease(t / 0.09) * 0.85);
      a!.scale.setScalar(pop * Math.max(0.001, 1 - t / 0.2));
      b!.scale.setScalar(pop * 1.32 * Math.max(0.001, 1 - t / 0.26));
      a!.rotation.z = spin + t * 1.5;
      b!.rotation.z = spin + 0.3 - t;
      ring!.scale.setScalar(size * (0.2 + ease(p * 1.5) * 1.5));
      halo!.scale.setScalar(size * 3.4);
    }
    m.ring.opacity = Math.max(0, 0.9 - p * 1.7);
    m.glow.opacity = Math.max(0, 0.75 - t / 0.3);
    if (!bits.current) return;
    flight.forEach((f, i) => {
      const k = (1 - Math.exp(-3.2 * t)) / 3.2;
      pose.position.set(f.x * k, f.y * k - 3.4 * t * t, f.z * k);
      // Streaks that point where they fly, long while they are fast.
      const slow = Math.exp(-3.2 * t);
      way.set(f.x * slow, f.y * slow - 6.8 * t, f.z * slow);
      const v = way.length();
      pose.quaternion.setFromUnitVectors(AHEAD, way.divideScalar(v || 1));
      pose.scale.set(1, 1, 1 + v * 0.42).multiplyScalar(Math.max(0, f.s * (1 - p)));
      pose.updateMatrix();
      bits.current!.setMatrixAt(i, pose.matrix);
    });
    bits.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at.x, at.y, at.z]}>
      <group ref={face}>
        <mesh geometry={star} material={m.star} rotation-z={spin} position-z={0.5} renderOrder={12} raycast={() => null} />
        <mesh geometry={star} material={m.color} rotation-z={spin + 0.3} position-z={0.48} renderOrder={11} raycast={() => null} />
        <mesh geometry={thinRing} material={m.ring} position-z={0.46} raycast={() => null} />
        <mesh geometry={square} material={m.glow} position-z={0.4} raycast={() => null} />
      </group>
      {!calm && <instancedMesh ref={bits} args={[shard, m.bits, count]} frustumCulled={false} raycast={() => null} />}
      {words && <Html position={[0, 1.15, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[34, 31]}><b className="fight-number" data-tone={tone} data-big={size > 1.2}>{words}</b></Html>}
    </group>
  );
}

/** The charged blow: a blade of air ahead, rings on the ground, dust. */
function Wave({ born, at, yaw, power, style }: Extract<Fx, { kind: 'wave' }>) {
  const blade = useRef<THREE.Mesh>(null);
  const one = useRef<THREE.Mesh>(null);
  const two = useRef<THREE.Mesh>(null);
  const dust = useRef<THREE.InstancedMesh>(null);
  const m = useOwn(() => ({ blade: bladeMaterial(style.color, style.light), one: paint(style.light, 0.95), two: paint(style.color, 0.7), dust: puffPaint('#f3e6cd', 0.75) }));
  useFrame(() => {
    const t = clock.t - born;
    const p = t / LIFE.wave;
    const reach = 1.6 + power * 1.5;
    if (blade.current) {
      blade.current.position.set(0, 0.95, ease(t / 0.35) * reach);
      blade.current.scale.setScalar(0.9 + power * 0.7 + t * 1.2);
      m.blade.uniforms.p!.value = Math.min(1, 0.35 + t / 0.42);
    }
    one.current?.scale.setScalar(0.4 + ease(p * 1.4) * (2.4 + power * 1.8));
    two.current?.scale.setScalar(0.3 + ease(p * 1.1) * (1.6 + power * 1.3));
    m.one.opacity = Math.max(0, 0.95 - p * 1.5);
    m.two.opacity = Math.max(0, 0.7 - p);
    m.dust.opacity = Math.max(0, 0.75 - p * 0.9);
    if (!dust.current) return;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + (i % 3) * 0.2;
      const far = 0.6 + ease(p) * (1.7 + (i % 4) * 0.35 + power);
      pose.position.set(Math.sin(a) * far, 0.16 + p * (0.3 + (i % 3) * 0.2), Math.cos(a) * far);
      pose.rotation.set(i, i * 2, 0);
      pose.scale.setScalar((0.34 + (i % 5) * 0.09) * (0.5 + p) * (1 - p * 0.6) * (0.8 + power * 0.6));
      pose.updateMatrix();
      dust.current.setMatrixAt(i, pose.matrix);
    }
    dust.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at.x, at.y, at.z]} rotation-y={yaw}>
      <mesh ref={blade} geometry={crescent} material={m.blade} rotation-z={Math.PI / 2 - 0.25} raycast={() => null} />
      <mesh ref={one} geometry={flatRing} material={m.one} position-y={0.07} raycast={() => null} />
      <mesh ref={two} geometry={flatRing} material={m.two} position-y={0.05} raycast={() => null} />
      <instancedMesh ref={dust} args={[dot, m.dust, 16]} frustumCulled={false} raycast={() => null} />
    </group>
  );
}

function Parry({ born, at }: Extract<Fx, { kind: 'parry' }>) {
  const g = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ star: airPaint('#fffef2'), ring: airPaint('#ffd25e', 0.95), wide: airPaint('#8ff0ff', 0.8), glow: haloPaint('#ffe7a0', 0.9) }));
  useFrame(({ camera }) => {
    const t = clock.t - born, p = t / LIFE.parry;
    if (!g.current) return;
    g.current.quaternion.copy(camera.quaternion);
    const [a, r, w, h] = g.current.children as THREE.Mesh[];
    a!.scale.set(2.6 * ease(t / 0.08), 2.6 * ease(t / 0.08), 1).multiplyScalar(Math.max(0.001, 1 - t / 0.42));
    a!.rotation.z = t * 1.6;
    r!.scale.setScalar(0.3 + ease(p * 1.3) * 2.1);
    w!.scale.setScalar(0.2 + ease(p) * 3);
    h!.scale.setScalar(5.5);
    m.ring.opacity = Math.max(0, 0.95 - p * 1.2);
    m.wide.opacity = Math.max(0, 0.8 - p);
    m.glow.opacity = Math.max(0, 0.9 - t / 0.4);
  });
  return (
    <group ref={g} position={[at.x, at.y, at.z]}>
      <mesh geometry={star} material={m.star} position-z={0.6} renderOrder={12} raycast={() => null} />
      <mesh geometry={thinRing} material={m.ring} position-z={0.55} raycast={() => null} />
      <mesh geometry={thinRing} material={m.wide} position-z={0.5} raycast={() => null} />
      <mesh geometry={square} material={m.glow} position-z={0.4} raycast={() => null} />
    </group>
  );
}

/**
 * Every paint of a duel, kept ready from before the first blow to the end. Without it the browser prepares each one the first
 * time it is needed, and again every time the last effect that used it is over: a hitch right at the blow.
 */
function Warm() {
  const g = useRef<THREE.Group>(null);
  const seen = useRef(0);
  const m = useOwn(() => ({
    plain: paint('#ffffff', 0), map: paint('#ffffff', 0, glowTexture()), blade: bladeMaterial('#ffffff', '#ffffff'), pillar: pillarMaterial('#ffffff', '#ffffff'),
    halo: haloPaint('#ffffff', 0), air: airPaint('#ffffff', 0), ember: emberPaint('#ffffff', 0), puff: puffPaint('#ffffff', 0), stone: new THREE.MeshLambertMaterial({ transparent: true, opacity: 0, flatShading: true }), ghost: ghostMaterial('#ffffff', '#ffffff'), wind: windMaterial('#ffffff', '#ffffff'),
  }));
  const [skin] = useState(() => {
    const bone = new THREE.Bone();
    const geometry = shard.clone();
    const n = geometry.getAttribute('position').count;
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
    const mesh = new THREE.SkinnedMesh(geometry, m.ghost);
    mesh.bind(new THREE.Skeleton([bone]));
    mesh.frustumCulled = false;
    mesh.raycast = () => null;
    return mesh;
  });
  useEffect(() => () => {
    skin.geometry.dispose();
    skin.skeleton.dispose();
  }, [skin]);
  // Drawn, too small to be seen, for two frames: then they are only kept.
  useFrame(() => {
    if (g.current) g.current.visible = ++seen.current < 4;
  });
  return (
    <group ref={g} scale={0.0001} position-y={-3}>
      {[m.plain, m.map, m.halo, m.air, m.blade, m.pillar, m.wind].map((x, i) => <mesh key={i} geometry={square} material={x} frustumCulled={false} raycast={() => null} />)}
      {[m.plain, m.map, m.puff, m.ember, m.stone].map((x, i) => <instancedMesh key={i} args={[square, x, 1]} frustumCulled={false} raycast={() => null} />)}
      <primitive object={skin} dispose={null} />
    </group>
  );
}

/** Off the island: a column of light rises where the spirit went over the edge. */
function Fall({ born, at }: Extract<Fx, { kind: 'fall' }>) {
  const g = useRef<THREE.Group>(null);
  const m = useOwn(() => ({ pillar: pillarMaterial('#ff6f91', '#fff4d6'), core: pillarMaterial('#ffd36b', '#ffffff'), ring: paint('#fff0c9', 0.95), glow: paint('#ffb3c4', 0.9, glowTexture()) }));
  useFrame(({ camera }) => {
    const t = clock.t - born - 0.12, p = Math.max(0, t / (LIFE.fall - 0.12));
    if (!g.current) return;
    g.current.visible = t > 0;
    const [wide, core, ring, ring2, halo] = g.current.children as THREE.Mesh[];
    const open = ease(t / 0.16) * (1 - ease((p - 0.45) / 0.55));
    wide!.scale.set(1.9 * open + 0.01, 34, 1.9 * open + 0.01);
    core!.scale.set(0.85 * open + 0.01, 40, 0.85 * open + 0.01);
    for (const x of [m.pillar, m.core]) {
      x.uniforms.t!.value = t;
      x.uniforms.a!.value = 0.95 * Math.min(1, open * 1.4);
    }
    ring!.scale.setScalar(0.4 + ease(p * 1.6) * 5.5);
    ring2!.scale.setScalar(0.4 + ease(p * 1.1) * 3.4);
    m.ring.opacity = Math.max(0, 0.95 - p * 1.6);
    halo!.quaternion.copy(camera.quaternion);
    halo!.scale.setScalar(11 * open + 0.01);
    m.glow.opacity = Math.max(0, 0.9 - p * 1.4);
  });
  const down = -13;
  return (
    <group ref={g} position={[at.x, 0, at.z]} visible={false}>
      <mesh geometry={beam} material={m.pillar} position-y={down} raycast={() => null} />
      <mesh geometry={beam} material={m.core} position-y={down} raycast={() => null} />
      <mesh geometry={flatRing} material={m.ring} position-y={0.2} raycast={() => null} />
      <mesh geometry={flatRing} material={m.ring} position-y={1.4} raycast={() => null} />
      <mesh geometry={square} material={m.glow} position-y={0.8} raycast={() => null} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// What stays around a fighter: the raised guard, the energy of a charge, the glow of a ready special

const shell = new THREE.SphereGeometry(1, 28, 18, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.2, Math.PI * 0.58);
const shellMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: 0 }, flash: { value: 0 }, color: { value: new THREE.Color('#58c7e8') }, light: { value: new THREE.Color('#f2feff') } },
    vertexShader: 'varying vec2 v; varying vec3 n, e; void main(){ v=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    // Waves of the sea, the old pattern of armour linings: circles over circles.
    fragmentShader: `uniform float t, a, flash; uniform vec3 color, light; varying vec2 v; varying vec3 n, e;
      float scale(vec2 p){
        p.y*=2.; float best=0.;
        for(int k=0;k<3;k++){
          float row=floor(p.y)-float(k)+1.;
          vec2 c=vec2(floor(p.x+.5*mod(row,2.))+.5-.5*mod(row,2.), row);
          float d=length((p-c)*vec2(1.,.5))*2.;
          if(d<1.05){ best=.35+.65*step(.55,fract(d*2.6)); break; }
        }
        return best;
      }
      void main(){
        float edge = pow(1.-abs(dot(normalize(n), normalize(e))), 1.6);
        float line = scale(v*vec2(8.,5.));
        float side = min(min(v.x,1.-v.x)*1.5, min(v.y,1.-v.y));
        float rim = smoothstep(.0,.16,side);
        // A light runs over it, and all of it when it is hit.
        float run = smoothstep(.12,.0,abs(fract(v.y*.7+v.x*.4-t*.55)-.5));
        float k = a*rim*(.16+.34*line+edge*.4+run*.22+smoothstep(.2,.02,side)*.5 + flash*.6);
        gl_FragColor = vec4(mix(color, light, clamp(line*.45+flash*.8+run*.4+edge*.3,0.,1.)), clamp(k,0.,.95));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });

const GATHER = 26;
export function Around({ handle, style, full: charged }: { handle: string; style: Special; full: () => boolean }) {
  const root = useRef<THREE.Group>(null);
  const shield = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Group>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const flash = useRef(0);
  const up = useRef(0);
  const m = useOwn(() => ({ shield: shellMaterial(), ring: paint(style.color, 0.9), light: paint(style.light, 0.95), glow: haloPaint(style.color, 0.6) }));
  useEffect(() => onFight(({ who, e }) => {
    if (e.k === 'hit' && e.how === 'block' && who[e.who]?.handle === handle) flash.current = 1;
  }), [handle]);
  useFrame(({ camera }, dt) => {
    const seat = seats.get(handle);
    if (!root.current || !seat) return;
    root.current.position.set(seat.x, seat.y, seat.z);
    root.current.rotation.y = seat.yaw;
    const act = acts.get(handle);
    const t = act ? clock.t - act.at : 0;
    const guarding = act?.m === 'guard';
    flash.current *= Math.exp(-dt * 7);
    up.current += ((guarding ? 1 : 0) - up.current) * Math.min(1, dt * (guarding ? 24 : 12));
    if (shield.current) {
      shield.current.visible = up.current > 0.03;
      shield.current.scale.setScalar(1.22 * (0.75 + 0.25 * up.current) * (1 + flash.current * 0.08));
      Object.assign(m.shield.uniforms.t!, { value: clock.t });
      m.shield.uniforms.a!.value = up.current * 0.9;
      m.shield.uniforms.flash!.value = flash.current;
    }
    // Charging: sparks run to the fist, rings tighten on the ground. A full special breathes softly.
    const charging = act?.m === 'charge';
    const full = charging ? Math.min(1, t / (RULES.fight.strike.fullMs / 1000)) : 0;
    const ready = charged();
    if (ring.current) {
      ring.current.visible = charging || ready;
      const [a, b] = ring.current.children as THREE.Mesh[];
      const k = (clock.t * (charging ? 2.2 : 0.8)) % 1;
      a!.scale.setScalar(charging ? 1.9 - k * 1.3 : 0.5 + k * 0.7);
      b!.scale.setScalar(charging ? 0.72 + full * 0.35 + Math.sin(clock.t * 30) * 0.03 * full : 0.8);
      m.ring.opacity = charging ? 0.25 + k * 0.7 : 0.75 * (1 - k);
      m.light.opacity = charging ? 0.35 + full * 0.6 : 0.55;
    }
    if (halo.current) {
      halo.current.visible = charging || ready;
      halo.current.quaternion.copy(root.current.quaternion).invert().multiply(camera.quaternion);
      halo.current.position.set(charging ? -0.45 : 0, 1, charging ? -0.35 : 0);
      halo.current.scale.setScalar(charging ? 0.6 + full * 2.1 + Math.sin(clock.t * 34) * 0.14 * full : 2.6 + Math.sin(clock.t * 5) * 0.2);
      m.glow.opacity = charging ? 0.55 + full * 0.4 : 0.3;
    }
    if (!bits.current) return;
    bits.current.visible = charging || ready;
    if (!bits.current.visible) return;
    for (let i = 0; i < GATHER; i++) {
      if (!charging && i > 11) {
        bits.current.setMatrixAt(i, hide);
        continue;
      }
      const seedling = (i * 0.618) % 1;
      const k = (clock.t * (charging ? 1.7 : 0.55) + seedling) % 1;
      const a = i * 2.4 + (charging ? k * 2.6 : clock.t);
      const r = charging ? (1 - k) * 1.9 + 0.12 : 0.75;
      const y = charging ? THREE.MathUtils.lerp(((i * 0.37) % 1) * 2.1, 1, k) : k * 2.1;
      pose.position.set(Math.cos(a) * r + (charging ? -0.45 * k : 0), y, Math.sin(a) * r - (charging ? 0.35 * k : 0));
      pose.rotation.set(a, k * 5, 0);
      pose.scale.setScalar((charging ? 0.45 + full * 0.65 : 0.5) * Math.sin(Math.PI * Math.min(1, k * 1.1)));
      pose.updateMatrix();
      bits.current.setMatrixAt(i, pose.matrix);
    }
    bits.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root}>
      <mesh ref={shield} geometry={shell} material={m.shield} position={[0, 0.98, 0.05]} visible={false} raycast={() => null} />
      <group ref={ring} visible={false} position-y={0.05}>
        <mesh geometry={flatRing} material={m.ring} raycast={() => null} />
        <mesh geometry={flatRing} material={m.light} raycast={() => null} />
      </group>
      <mesh ref={halo} geometry={square} material={m.glow} visible={false} raycast={() => null} />
      <instancedMesh ref={bits} args={[shard, m.light, GATHER]} frustumCulled={false} visible={false} raycast={() => null} />
    </group>
  );
}
