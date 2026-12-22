import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { SKY_FISH_BY_ID, type WorldSnapshot } from '@towncoded/shared';
import { useLang } from '../i18n';
import { shoreSound } from '../sfx';
import { HAND } from './OfudaRig';
import { sign } from './TogetherFx';
import { dot, ease, flatRing, paint, useOwn, type Vec } from './fightShapes';
import { isleMaterial } from './isleShapes';
import { SHOWN, hands, lines, onShore, useShore, type Line } from './shore';
import { Creature } from './Creature';
import { creatureFor } from './creature';
import { SoftGraphic } from './GraphicAppear';
import { HomeModel } from './HomeModel';
import { graphicsAssets } from './graphics';
import { chestModel, floatModel, heldSize, moundModel, spadeModel, stallModel } from './shoreShapes';
import { useReducedMotion } from './useReducedMotion';
import { V, glowTexture } from './voxel';
import { stallSpot } from './walkGround';
import { aside, hearing, walkers } from './walkers';

const seconds = () => performance.now() / 1000;
const none = () => null;
/** Height of the water in the pool. */
const WATER = 0.1;

interface Hole {
  id: number;
  born: number;
  handle: string;
  x: number;
  z: number;
  chest: boolean;
}
let serial = 0;
/** Seconds a hole and an open chest stay. */
const STAYS = { hole: 22, chest: 9 };

/** The bait stall, the lines in the water and the holes in the ground. */
export function ShoreFx({ world, light }: { world: WorldSnapshot; light: boolean }) {
  useShore();
  const stall = useMemo(() => stallSpot(world), [world.island.id, world.island.rings]);
  const [holes, setHoles] = useState<Hole[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (f: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        f();
      }, ms);
      timers.add(id);
    };
    const off = onShore((m) => {
      const w = walkers.get(m.handle);
      const near = w ? Math.max(0.08, hearing(w.x, w.z)) : 0.2, side = w ? aside(w.x, w.z) : 0;
      if (m.type === 'line') {
        if (m.how === 'cast') {
          later(() => shoreSound('cast', near, 0, side), 330);
          later(() => shoreSound('plop', near, 0, side), 900);
        } else if (m.how === 'bite') shoreSound('bite', near, 0, side);
        else if (m.how === 'tug') shoreSound('tug', near, m.n, side);
        else if (m.how === 'ok') shoreSound('ok', near, 0, side);
        else if (m.how === 'slip') shoreSound('slip', near, 0, side);
        else if (m.how === 'catch') shoreSound('catch', near, SKY_FISH_BY_ID.get(m.fish)?.tier ?? 0, side);
        else if (m.how === 'lost') shoreSound('lost', near, 0, side);
        return;
      }
      let [x, z] = m.at;
      // In front of the feet, not under them; a chest near by comes out where it was.
      if (w && (!m.chest || Math.hypot(w.x - x, w.z - z) < 0.75)) [x, z] = [w.x + Math.sin(w.yaw) * 0.72, w.z + Math.cos(w.yaw) * 0.72];
      else if (w) w.yaw = Math.atan2(x - w.x, z - w.z);
      const id = ++serial;
      setHoles((l) => [...l.slice(-13), { id, born: seconds(), handle: m.handle, x, z, chest: !!m.chest }]);
      later(() => setHoles((l) => l.filter((h) => h.id !== id)), STAYS.hole * 1000);
      [180, 860].forEach((ms) => later(() => shoreSound('dig', near, 0, side), ms));
      if (m.chest) later(() => shoreSound('chest', Math.max(near, 0.3), 0, side), 1350);
    });
    return () => {
      off();
      timers.forEach(clearTimeout);
    };
  }, []);
  return (
    <>
      <group name="Bait stall" position={[stall.x, 0, stall.z]} rotation-y={stall.ry}>
        <SoftGraphic fallback={<mesh geometry={stallModel()} material={isleMaterial()} castShadow={!light} receiveShadow dispose={null} raycast={none} />}>
          <HomeModel url={`${graphicsAssets}/attivita/bait_stall.glb`} name="bait-stall" shadows={!light} night />
        </SoftGraphic>
      </group>
      {[...lines.values()].map((l) => <Rod key={`${l.handle}:${l.born}`} line={l} world={world} />)}
      {holes.map((h) => <Dug key={h.id} hole={h} />)}
    </>
  );
}

// ---------------------------------------------------------------------------
// The rod, the line and the fish

const RINGS = 9, SIDES = 5;
/** A thin tapered cane, bent again at each frame. */
function cane(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3));
  const index: number[] = [];
  for (let i = 0; i < RINGS - 1; i++)
    for (let s = 0; s < SIDES; s++) {
      const [a, b] = [i * SIDES + s, i * SIDES + ((s + 1) % SIDES)];
      index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  g.setIndex(index);
  return g;
}
const THREAD = 14;
const from = new THREE.Vector3(), ahead = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), tip = new THREE.Vector3(), spot = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), to = new THREE.Vector3();
const LONG = 1.75;

function Rod({ line, world }: { line: Line; world: WorldSnapshot }) {
  const { lang } = useLang();
  const calm = useReducedMotion();
  const rod = useRef<THREE.Mesh>(null);
  const float = useRef<THREE.Group>(null);
  const fish = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const drops = useRef<THREE.Group>(null);
  const call = useRef<THREE.Sprite>(null);
  const [shape] = useState(cane);
  const [thread] = useState(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(THREAD * 3), 3));
    const m = new THREE.LineBasicMaterial({ color: '#f4fbff', transparent: true, opacity: 0.85 });
    const l = new THREE.Line(g, m);
    l.frustumCulled = false;
    l.raycast = none;
    return l;
  });
  const m = useOwn(() => ({
    cane: new THREE.MeshStandardMaterial({ color: '#b8823f', roughness: 0.6, side: THREE.DoubleSide }), a: paint('#e8ffff', 0.8), b: paint('#e8ffff', 0.8), drop: paint('#dff6ff', 0.95),
  }));
  const [shout] = useState(() => new THREE.SpriteMaterial({ map: sign('!'), color: '#ffd84a', transparent: true, depthTest: false, toneMapped: false }));
  useEffect(() => () => {
    shape.dispose();
    thread.geometry.dispose();
    (thread.material as THREE.Material).dispose();
    shout.dispose();
  }, [shape, thread, shout]);
  const held = line.fish && SKY_FISH_BY_ID.get(line.fish.id);
  const name = world.agents.find((a) => a.handle === line.handle)?.name ?? '';

  useFrame(() => {
    const w = walkers.get(line.handle);
    const arm = hands.get(line.handle);
    const shown = !!w && !!arm && Math.abs(w.y) < 1;
    for (const o of [rod.current, float.current, fish.current, rings.current, drops.current, call.current, thread]) if (o) o.visible = shown;
    if (!w || !arm || !shown || !rod.current || !float.current) return;
    const now = seconds();
    const t = now - line.born;
    const s = now - line.since;
    const { state } = line;
    arm.updateWorldMatrix(true, false);
    // The soft spirits have their own hand; the simple ones end where the arm does.
    if (arm.name === 'rightArm') from.copy(HAND);
    else from.set(0, -3.4 * V, 0);
    from.applyMatrix4(arm.matrixWorld);
    ahead.set(line.at.x - w.x, 0, line.at.z - w.z).normalize();
    side.set(ahead.z, 0, -ahead.x);
    const casting = t < 0.95;
    // How far up it points: back over the shoulder, thrown ahead, then resting; pulled up when the fish comes.
    const throwing = casting ? THREE.MathUtils.clamp((t - 0.42) / 0.16, 0, 1) : 1;
    const back = casting ? Math.min(1, t / 0.3) * (1 - throwing) : 0;
    const pulled = state === 'up' ? 1 - ease(s / 0.5) : state === 'rest' ? Math.max(0, 1 - s / 0.45) : 0;
    const angle = 0.72 + back * 1.7 + pulled * 0.6;
    up.copy(ahead).multiplyScalar(Math.cos(angle)).setY(Math.sin(angle));
    // What the fish does to it.
    const hard = state === 'tug' ? 0.95 + Math.sin(now * 34) * 0.07 : state === 'bite' ? 0.45 + Math.sin(now * 26) * 0.1 : state === 'rest' ? 0.4 + Math.sin(now * 5) * 0.06 : 0.08;

    // The float: in the air during the throw, then on the water, pulled down when something has it.
    const land = THREE.MathUtils.clamp((t - 0.5) / 0.42, 0, 1);
    const swim = state === 'tug' ? 0.42 : state === 'rest' ? 0.22 : 0;
    const dip = state === 'bite' ? 0.13 + Math.abs(Math.sin(now * 13)) * 0.1 : state === 'tug' ? 0.3 : state === 'rest' ? 0.14 : 0;
    const drift = now * (state === 'tug' ? 5.2 : 1.9) + line.born;
    spot.set(line.at.x + Math.sin(drift) * swim * 1.2, WATER + 0.03 + (calm ? 0 : Math.sin(now * 2.6) * 0.018) - dip, line.at.z + Math.cos(drift * 0.8) * swim * 0.8);

    const { position } = shape.attributes as { position: THREE.BufferAttribute };
    for (let i = 0; i < RINGS; i++) {
      const k = i / (RINGS - 1);
      p.copy(from).addScaledVector(up, (k * 1.12 - 0.12) * LONG);
      // The end leans towards the water, more the harder it is pulled.
      const bend = k * k * hard * 0.75;
      p.addScaledVector(ahead, bend * 0.55).setY(p.y - bend * 0.8);
      if (i === RINGS - 1) tip.copy(p);
      const r = 0.032 * (1 - k * 0.8);
      q.crossVectors(side, up);
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        position.setXYZ(i * SIDES + j, p.x + (side.x * Math.cos(a) + q.x * Math.sin(a)) * r, p.y + (side.y * Math.cos(a) + q.y * Math.sin(a)) * r, p.z + (side.z * Math.cos(a) + q.z * Math.sin(a)) * r);
      }
    }
    position.needsUpdate = true;
    shape.computeVertexNormals();

    if (casting && land < 1) {
      // Hanging from the end of the rod, then flying to its place.
      to.copy(tip).setY(tip.y - 0.25);
      spot.lerpVectors(to, spot, land).setY(spot.y + Math.sin(land * Math.PI) * 0.7);
    }
    const g = fish.current;
    if (state === 'up' && g && held) {
      // Out of the water, over the head, into the hands.
      const fly = Math.min(1, s / 0.72);
      const size = heldSize(held.id);
      to.set(w.x, w.y + 2.12 + size * 0.12 + (s > 0.75 && s < 2 ? Math.abs(Math.sin((s - 0.75) * 7.5)) * 0.16 : 0), w.z);
      g.position.lerpVectors(spot, to, ease(fly)).setY(THREE.MathUtils.lerp(WATER, to.y, ease(fly)) + Math.sin(fly * Math.PI) * 1.1);
      const flap = Math.sin(now * (fly < 1 ? 30 : 12)) * (fly < 1 ? 0.35 : 0.12);
      g.rotation.set(fly < 1 ? -1.1 * (1 - fly) : 0, w.yaw + Math.PI / 2 + flap + (calm ? 0 : Math.max(0, s - 0.9) * 1.1), 0, 'YXZ');
      g.scale.setScalar(size * Math.min(1, 0.35 + fly) * (s > SHOWN - 0.25 ? Math.max(0.01, (SHOWN - s) / 0.25) : 1));
      spot.copy(g.position);
    }
    float.current.visible = state !== 'up';
    float.current.position.copy(spot);
    float.current.rotation.set(state === 'tug' ? Math.sin(now * 20) * 0.5 : 0, 0, state === 'bite' ? Math.sin(now * 22) * 0.35 : Math.sin(now * 1.8) * 0.12);
    if (rod.current) rod.current.visible = state !== 'up' || s < 0.5;

    const pts = thread.geometry.attributes.position as THREE.BufferAttribute;
    const slack = state === 'wait' ? 0.42 : state === 'bite' ? 0.12 : 0.02;
    for (let i = 0; i < THREAD; i++) {
      const k = i / (THREAD - 1);
      p.lerpVectors(tip, spot, k);
      pts.setXYZ(i, p.x, p.y - Math.sin(k * Math.PI) * slack + (i === THREAD - 1 && state !== 'up' ? 0.1 : 0), p.z);
    }
    pts.needsUpdate = true;
    thread.visible = state !== 'up' || s < 0.6;

    // Rings on the water: when the float lands, then wherever the fish pulls.
    const beat = state === 'wait' ? (t < 2.4 ? (t - 0.92) / 1.1 : ((now * 0.32) % 1) * 1.3) : ((now * (state === 'tug' ? 1.9 : 1.1)) % 1);
    rings.current?.children.forEach((r, i) => {
      const k = beat - i * 0.32;
      r.visible = state !== 'up' ? k > 0 && k < 1 : s < 0.7;
      const out = state === 'up' ? s / 0.7 + i * 0.2 : k;
      r.scale.setScalar(0.1 + ease(out) * (state === 'wait' ? 0.42 : state === 'up' ? 1 : 0.62));
      r.position.set(state === 'up' ? line.at.x : spot.x, WATER + 0.012, state === 'up' ? line.at.z : spot.z);
      ((r as THREE.Mesh).material as THREE.Material).opacity = 0.75 * Math.max(0, 1 - out);
    });
    const spray = state === 'up' ? s / 0.75 : state === 'tug' ? (now * 2.1) % 1 : state === 'bite' ? (now * 1.7) % 1 : 2;
    drops.current?.children.forEach((d, i) => {
      d.visible = spray < 1;
      const a = i * 2.4, far = (0.18 + (i % 3) * 0.12) * (state === 'up' ? 1.7 : 1);
      d.position.set(line.at.x + Math.sin(drift) * swim * 1.2 * (state === 'up' ? 0 : 1) + Math.cos(a) * far * spray, WATER + Math.sin(spray * Math.PI) * (0.25 + (i % 4) * 0.13) * (state === 'up' ? 1.9 : 1), line.at.z + Math.sin(a) * far * spray);
      d.scale.setScalar(0.085 * (1 - spray * 0.7));
    });
    if (call.current) {
      const now2 = state === 'bite' || state === 'tug';
      call.current.visible = now2;
      call.current.position.set(spot.x, 1.05, spot.z);
      call.current.scale.setScalar(0.72 * Math.min(1, s * 9) * (1 + Math.sin(now * 16) * 0.08));
      shout.color.set(state === 'tug' ? '#ff7a5c' : '#ffd84a');
    }
  });
  return (
    <>
      <mesh ref={rod} geometry={shape} material={m.cane} frustumCulled={false} raycast={none} visible={false} />
      <primitive object={thread} dispose={null} />
      <group ref={float} visible={false}>
        <group scale={0.85}>
          <SoftGraphic fallback={<mesh geometry={floatModel()} material={isleMaterial()} dispose={null} raycast={none} />}>
            <HomeModel url={`${graphicsAssets}/attivita/fishing_float.glb`} name="fishing-float" shadows={false} night />
          </SoftGraphic>
        </group>
      </group>
      <group ref={rings}>{[m.a, m.b].map((x, i) => <mesh key={i} geometry={flatRing} material={x} raycast={none} />)}</group>
      <group ref={drops}>{Array.from({ length: 9 }, (_, i) => <mesh key={i} geometry={dot} material={m.drop} raycast={none} />)}</group>
      <sprite ref={call} material={shout} raycast={none} visible={false} renderOrder={5} />
      {held && line.fish && (
        <group ref={fish}>
          <SoftGraphic key={held.id} fallback={null}>
            <Creature look={creatureFor(`fish:${held.id}`)!} pet={false} castShadow receiveShadow={false} />
          </SoftGraphic>
          <Shine at={{ x: 0, y: 0, z: 0 }} color={['#d9f6ff', '#ffe9a8', '#ffd1f2', '#ffd15c'][held.tier]!} size={1.6 + held.tier * 0.35} />
          <Html position={[0, 0.62, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
            <span className="shore-name" data-tier={held.tier}><b>{held.name[lang]}</b> {line.fish.size} cm<small>{name}</small></span>
          </Html>
        </group>
      )}
    </>
  );
}

function Shine({ at, color, size }: { at: Vec; color: string; size: number }) {
  return (
    <sprite position={[at.x, at.y, at.z]} scale={size} raycast={none}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </sprite>
  );
}

// ---------------------------------------------------------------------------
// Holes and the chest

function Dug({ hole }: { hole: Hole }) {
  const mound = useRef<THREE.Mesh>(null);
  const spade = useRef<THREE.Mesh>(null);
  const clods = useRef<THREE.Group>(null);
  const chest = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Mesh>(null);
  const coins = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Sprite>(null);
  const m = useOwn(() => ({ earth: new THREE.MeshStandardMaterial({ color: '#7d5439', roughness: 1 }), coin: new THREE.MeshStandardMaterial({ color: '#ffd15c', emissive: '#c98a1c', emissiveIntensity: 0.6, roughness: 0.35 }) }));
  const parts = hole.chest ? chestModel() : null;
  useFrame(() => {
    const t = seconds() - hole.born;
    const w = walkers.get(hole.handle);
    if (mound.current) {
      mound.current.scale.setScalar(Math.max(0.01, ease((t - 0.25) / 1.1)) * (1 - ease((t - STAYS.hole + 1.2) / 1.2)));
      mound.current.position.y = -0.02;
    }
    if (spade.current) {
      spade.current.visible = t < 1.4 && !!w;
      if (w && spade.current.visible) {
        const k = (t % 0.7) / 0.7;
        const low = k < 0.45 ? ease(k / 0.45) : 1 - ease((k - 0.55) / 0.45);
        spade.current.position.set(THREE.MathUtils.lerp(w.x, hole.x, 0.72), 0.38 - low * 0.3, THREE.MathUtils.lerp(w.z, hole.z, 0.72));
        spade.current.rotation.set(-0.42 - (1 - low) * 0.35, Math.atan2(hole.x - w.x, hole.z - w.z), 0, 'YXZ');
      }
    }
    clods.current?.children.forEach((c, i) => {
      const k = (t - 0.3 - (i % 2) * 0.68 - (i % 5) * 0.03) / 0.6;
      c.visible = k > 0 && k < 1;
      const a = i * 2.4;
      const far = 0.35 + (i % 4) * 0.2;
      c.position.set(Math.cos(a) * far * k, 0.05 + Math.sin(k * Math.PI) * (0.4 + (i % 3) * 0.25), Math.sin(a) * far * k);
      c.scale.setScalar(0.1 + (i % 3) * 0.045);
    });
    if (!chest.current || !lid.current) return;
    const out = ease((t - 1.15) / 0.55);
    const end = 1 - ease((t - STAYS.chest + 0.5) / 0.5);
    chest.current.visible = out > 0 && end > 0.01;
    chest.current.position.y = -0.55 + out * 0.6 + Math.max(0, Math.sin(Math.min(1, (t - 1.15) / 0.7) * Math.PI)) * 0.35;
    chest.current.scale.setScalar(Math.max(0.01, end));
    lid.current.rotation.x = -1.95 * ease((t - 1.75) / 0.4);
    coins.current?.children.forEach((c, i) => {
      const k = (t - 1.9 - i * 0.05) / 0.9;
      c.visible = k > 0 && k < 1;
      const a = i * 2.4, far = 0.5 + (i % 3) * 0.22;
      c.position.set(Math.cos(a) * far * k, 0.45 + Math.sin(k * Math.PI * 0.9) * (0.7 + (i % 3) * 0.25) - k * 0.35, Math.sin(a) * far * k);
      c.rotation.set(t * 9 + i, t * 7, 0);
    });
    if (glow.current) (glow.current.material as THREE.SpriteMaterial).opacity = 0.75 * ease((t - 1.8) / 0.3) * end;
  });
  const w = walkers.get(hole.handle);
  const ry = w ? Math.atan2(w.x - hole.x, w.z - hole.z) : 0;
  return (
    <>
      <mesh ref={spade} geometry={spadeModel()} material={isleMaterial()} dispose={null} raycast={none} />
      <group position={[hole.x, 0, hole.z]}>
        <mesh ref={mound} geometry={moundModel()} material={isleMaterial()} dispose={null} raycast={none} receiveShadow />
        <group ref={clods}>{Array.from({ length: 12 }, (_, i) => <mesh key={i} geometry={dot} material={m.earth} raycast={none} />)}</group>
        {parts && (
          <group ref={chest} rotation-y={ry}>
            <mesh geometry={parts.low} material={isleMaterial()} dispose={null} raycast={none} castShadow />
            <mesh ref={lid} geometry={parts.lid} material={isleMaterial()} dispose={null} raycast={none} position={[0, 0.37, -0.25]} castShadow />
            <group ref={coins}>{Array.from({ length: 10 }, (_, i) => <mesh key={i} geometry={coin} material={m.coin} raycast={none} />)}</group>
            <sprite ref={glow} position={[0, 0.6, 0]} scale={2.6} raycast={none}>
              <spriteMaterial map={glowTexture()} color="#ffd56a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
          </group>
        )}
      </group>
    </>
  );
}
const coin = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 14);
