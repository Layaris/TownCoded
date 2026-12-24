import { townNow } from '../townClock';
import { Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { ITEM_BY_ID, type AgentView, type WorldSnapshot } from '@towncoded/shared';
import type { Interior } from '../api';
import { nextCall, petVoice } from '../petVoice';
import { useTheme } from '../theme';
import { Aquarium } from './Aquarium';
import { boardGeometry, type Matter } from './boards';
import { Character } from './Character';
import { ClanCourtyardModel } from './ClanCourtyardModel';
import { ExtensionRoom } from './ExtensionRoom';
import { enableMeshopt } from './gltf';
import { GraphicAsset } from './GraphicAsset';
import { graphicAsset } from './graphics';
import { BACK, DOOR, FRONT, FURNITURE, HALL, SCALE, SLOPE, WALL, clearRooms, climbed, floorAt, hold, isOut, landing, roomAt, stepAt, type HomePlan, type PlanFloor, type PlanRoom, type Rect } from './homePlan';
import { HomeGarden } from './HomeGarden';
import { homeOf } from './indoors';
import { KittenFx } from './KittenFx';
import { heldPose, strike } from './together';
import { interiorScale } from './InteriorStage';
import { decorParts, petParts } from './models';
import { paintMaterial } from './painted';
import { RoomSky } from './RoomSky';
import { useReducedMotion } from './useReducedMotion';
import { Vox } from './Vox';
import { glowMaterial, type Part } from './voxel';
import { RADIUS, advance, startSlide, turn, type Body, type Steering } from './walkGround';
import { hearing, useWalkers, walkers } from './walkers';
import { Washitsu } from './Washitsu';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';

/** Around the middle of a piece, in tiles: what the spirit bumps into. Never more than what its place reserves. */
export const reachOf = (item: string, extension: boolean): number => {
  const pet = ITEM_BY_ID.get(item)?.slot === 'pet';
  const parts = () => (pet ? petParts(item) : decorParts(item));
  const wide = Math.max(...parts().flatMap(([x, , z, w, , d]) => [Math.abs(x), Math.abs(z), Math.abs(x + w), Math.abs(z + d)])) / 8;
  return Math.max(0.2, wide * interiorScale(item, parts, extension, pet) * FURNITURE * 0.92);
};

export interface HomeWalkProps {
  data: Interior;
  plan: HomePlan;
  world: WorldSnapshot;
  handle: string;
  /** The spirit steered here, as the walk sees it. */
  body: Body;
  steering: MutableRefObject<Steering>;
  /** Index of the floor shown. */
  floor: number;
  /** Nobody moves: a door is closing, a dialog is open. */
  still: boolean;
  /** A dialog covers the rooms: nothing is drawn. */
  paused: boolean;
  lite: boolean;
  onReady: () => void;
  onOut: () => void;
  onNear: (door: boolean) => void;
  onStairs: (to: number) => void;
}

/** The inside of a home on foot. Everything the island does for a walk is done here too, with walls instead of a shore. */
export function HomeWalk(props: HomeWalkProps) {
  const { data, plan, world, handle, lite, floor } = props;
  const { theme } = useTheme();
  const lamp = data.studio?.style.lamp ?? 'auto';
  const night = lamp === 'auto' ? theme === 'dark' : lamp !== 'daylight';
  const f = plan.floors[floor] ?? plan.floors[0]!;
  /** The room of the spirit steered here: its front wall is not drawn. */
  const room = useRef(-1);
  const glow = useRef<THREE.PointLight>(null);
  return (
    <Canvas shadows={lite ? false : { type: THREE.PCFShadowMap }} dpr={[1, lite ? 1.25 : 2]} frameloop={props.paused ? 'never' : 'always'} camera={{ fov: 42, near: 0.2, far: 160, position: [plan.start.x, 6, plan.start.z + 9] }}>
      <Release />
      <DeepPicture on={!lite} />
      <RoomSky night={night} />
      <hemisphereLight args={lamp === 'moon' ? ['#c4d3f1', '#948b90', 1.14] : night ? ['#c3c2d6', '#96806f', 0.92] : ['#fff2dc', '#b2b9b1', 1.5]} />
      <Sun key={floor} f={f} color={lamp === 'lantern' ? '#ffca93' : night ? '#c1d4f7' : '#ffffff'} intensity={lamp === 'moon' ? 0.86 : night ? 0.62 : 1.7} />
      <pointLight ref={glow} intensity={lamp === 'lantern' ? 24 : lamp === 'moon' ? 7 : night ? 20 : 6} distance={lamp === 'moon' ? 12 : 15} color={lamp === 'moon' ? '#9abfff' : night ? '#ffbd76' : '#ffcf7a'} />
      <GraphicAsset key={floor} fallback={<Shell plan={plan} f={f} room={room} plain />}>
        <Shell plan={plan} f={f} room={room} />
        {f.rooms.map((r) => <Room key={r.id ?? 'main'} r={r} data={data} night={night} />)}
        <Ready onReady={props.onReady} />
      </GraphicAsset>
      {f === plan.floors[0] && <Suspense fallback={null}><HomeGarden f={f} door={plan.door.x} season={world.season.theme} night={night} lite={lite} /></Suspense>}
      {/* Before the people: on a new floor the spirit has already been moved when they look at who is there. */}
      <HomeRig {...props} room={room} glow={glow} />
      <KittenFx me={handle} f={f} />
      <Suspense fallback={null}>
        <People plan={plan} floor={floor} world={world} data={data} me={handle} />
      </Suspense>
    </Canvas>
  );
}

/** Says once that the rooms are on the screen, a couple of frames after their models have come. */
function Ready({ onReady }: { onReady: () => void }) {
  const left = useRef(3);
  useFrame(() => {
    if (left.current > 0 && --left.current === 0) onReady();
  });
  return null;
}

function Sun({ f, color, intensity }: { f: PlanFloor; color: string; intensity: number }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const [target] = useState(() => new THREE.Object3D());
  const x = (f.x0 + f.x1) / 2, half = (f.x1 - f.x0) / 2 + 5;
  useEffect(() => {
    const cam = light.current!.shadow.camera;
    Object.assign(cam, { left: -half, right: half, top: 12, bottom: -10, near: 1, far: 60 });
    cam.updateProjectionMatrix();
  }, [half]);
  return (
    <>
      <primitive object={target} position={[x, 0, f.z + 1.5]} />
      <directionalLight ref={light} target={target} position={[x + 9, 22, f.z + 16]} color={color} intensity={intensity} castShadow shadow-normalBias={0.03} shadow-mapSize={[2048, 2048]} />
    </>
  );
}

function Room({ r, data, night }: { r: PlanRoom; data: Interior; night: boolean }) {
  const calm = useReducedMotion();
  const fish = r.fish ? data.aquarium ?? [] : [];
  return (
    <>
      <group position={[r.x, r.id ? -0.035 * SCALE : 0, r.z]} scale={SCALE}>
        {r.id ? <ExtensionRoom id={r.id} motion={!calm} night={night} /> : <Washitsu cols={r.cols} color="#d9a066" hasFish={fish.length > 0} night={night} />}
        {fish.length > 0 && <Aquarium fish={fish} x={r.id ? -0.48 : -r.width / SCALE / 2 + 0.83} builtIn={!!r.id} pick={() => {}} />}
        {!r.id && r.slots > 0 && data.studio?.trophy && (
          <group position={[r.width / SCALE / 2 - 0.47, 0.04, 1.28]} scale={0.56}>
            <GraphicAsset fallback={null}><ClanCourtyardModel piece="trophy" night={night} /></GraphicAsset>
          </group>
        )}
      </group>
      {r.items.map((it) => {
        const pet = ITEM_BY_ID.get(it.item)?.slot === 'pet';
        const parts = () => (pet ? petParts(it.item) : decorParts(it.item));
        const seen = <Vox key={it.slot} model={`${pet ? 'pet' : 'decor'}:${it.item}:in`} parts={parts} rotation={[0, (it.turn * Math.PI) / 2, 0]} position={[it.x, 0, it.z]} scale={interiorScale(it.item, parts, !!r.id, pet) * FURNITURE} />;
        return pet ? <PetTalk key={it.slot} id={it.item} x={it.x} z={it.z}>{seen}</PetTalk> : seen;
      })}
    </>
  );
}

/** A pet at home speaks now and then to whoever is in the room. */
function PetTalk({ id, x, z, children }: { id: string; x: number; z: number; children: ReactNode }) {
  const at = useRef<THREE.Group>(null);
  const next = useRef(performance.now() / 1000 + 1 + Math.random() * 5);
  useFrame(() => {
    const now = performance.now() / 1000;
    if (now < next.current || !at.current) return;
    next.current = now + nextCall();
    at.current.getWorldPosition(spoken);
    petVoice(id, hearing(spoken.x, spoken.z) * 0.8);
  });
  return <><group ref={at} position={[x, 0, z]} />{children}</>;
}
const spoken = new THREE.Vector3();

// ---------------------------------------------------------------------------
// What joins the rooms: corridor, stairs, sliding doors, the way out

const wood = paintMaterial(THREE.FrontSide, true);
const TIMBER = '#6b422e', PLASTER = '#e3d3b0', RAIL = '#87553b', PAPER = '#fbf3e0', PANEL = '#c5925f';
const PLANKS = ['#c48f5c', '#bd8856', '#ca9865', '#b88350'];
const SLATE = ['#8f928a', '#a9aba0'], RUG = ['#a94a3a', '#c9694f'], NOREN = '#3f5f8a', TILES = ['#41586b', '#38505f', '#4a6377'];
const matterOf = (color: string): Matter => (color === PAPER ? 'washi' : color === PLASTER ? 'plaster' : SLATE.includes(color) ? 'stone' : TILES.includes(color) ? 'glaze' : color === NOREN || RUG.includes(color) ? 'cloth' : 'wood');
const built = new Map<string, THREE.BufferGeometry>();
/** Kept for the next visit, like the voxel models. */
function boards(key: string, build: () => readonly Part[]): THREE.BufferGeometry {
  let geometry = built.get(key);
  if (!geometry) built.set(key, geometry = boardGeometry(build(), matterOf, SCALE));
  return geometry;
}
const LEAF = 3.1;
/** How deep the stairs going down are drawn. */
const PIT = 4.3;

function hall(f: PlanFloor, porch: number | null): Part[] {
  const w = f.x1 - f.x0, z0 = f.z + FRONT, parts: Part[] = [
    [f.x0, -0.34, z0, w, 0.24, HALL + 0.2, TIMBER],
    [f.x0 - 0.05, -0.12, z0 + HALL + 0.02, w + 0.1, 0.14, 0.2, RAIL],
  ];
  const rows = 6, deep = HALL / rows;
  for (let i = 0; i < rows; i++)
    for (let x = f.x0 - (i % 3) * 1.3, n = i; x < f.x1; x += 3.9, n++) {
      const a = Math.max(x, f.x0), b = Math.min(x + 3.9, f.x1);
      parts.push([a, -0.1, z0 + i * deep, b - a - 0.02, 0.1, deep - 0.02, PLANKS[(n * 3 + i) % 4]!]);
    }
  if (porch != null) {
    const z = z0 + HALL + 0.22;
    parts.push([porch - 1.55, -0.46, z, 3.1, 0.36, 1.7, '#8f928a'], [porch - 1.4, -0.1, z, 2.8, 0.08, 1.55, '#a9aba0'], [porch - 0.85, 0.001, z0 + HALL - 0.95, 1.7, 0.03, 0.8, '#a94a3a'], [porch - 0.75, 0.02, z0 + HALL - 0.85, 1.5, 0.02, 0.6, '#c9694f']);
    for (const s of [-1, 1]) parts.push([porch + s * 1.5 - 0.17, -0.1, z + 1.05, 0.34, 0.16, 0.34, TIMBER], [porch + s * 1.5 - 0.19, 0.74, z + 1.03, 0.38, 0.08, 0.38, TIMBER], ...[-1, 1].flatMap((a) => [-1, 1].map((b): Part => [porch + s * 1.5 + a * 0.14 - 0.02, 0, z + 1.22 + b * 0.14 - 0.02, 0.04, 0.76, 0.04, TIMBER])));
  }
  else
    // Upstairs: the roof of the floor below, and nothing hanging under the corridor.
    for (let i = 0; i < 5; i++)
      for (let x = f.x0 - 0.4, n = i; x < f.x1 + 0.4; x += 0.75, n++)
        parts.push([x, -0.5 - i * 0.24, z0 + HALL + 0.1 + i * 0.44, 0.72, 0.2, 0.52, TILES[n % 3]!]);
  return parts;
}

/** A wall like those of the rooms: plaster over boards, a rail between the two and one up high. */
const plastered = ({ x0, z0, x1, z1 }: Rect): Part[] => [
  [x0, -0.1, z0, x1 - x0, WALL + 0.1, z1 - z0, PLASTER],
  ...boarded(x0 - 0.03, z0 - 0.03, x1 - x0 + 0.06, z1 - z0 + 0.06),
  [x0 - 0.04, 0, z0 - 0.04, x1 - x0 + 0.08, 0.12, z1 - z0 + 0.08, TIMBER],
  [x0 - 0.05, 3.54, z0 - 0.05, x1 - x0 + 0.1, 0.12, z1 - z0 + 0.1, RAIL],
  [x0 - 0.05, 0.72, z0 - 0.05, x1 - x0 + 0.1, 0.08, z1 - z0 + 0.1, RAIL],
  [x0 - 0.06, WALL - 0.12, z0 - 0.06, x1 - x0 + 0.12, 0.24, z1 - z0 + 0.12, TIMBER],
];

/** Upright boards, side by side along a wall. */
function boarded(x: number, z: number, w: number, d: number): Part[] {
  const long = Math.max(w, d), n = Math.max(1, Math.round(long / 0.34)), step = long / n;
  return Array.from({ length: n }, (_, i): Part => (w > d ? [x + i * step + 0.004, 0, z, step - 0.008, 0.72, d, PANEL] : [x, 0, z + i * step + 0.004, w, 0.72, step - 0.008, PANEL]));
}

function frame(f: PlanFloor): Part[] {
  const parts = f.built.flatMap(plastered);
  const edges = new Set([...f.rooms.flatMap((r) => [r.x - r.width / 2, r.x + r.width / 2]), f.x1]);
  for (const x of edges) parts.push([x - 0.13, -0.1, f.z + FRONT - 0.13, 0.26, WALL + 0.24, 0.26, TIMBER]);
  for (const r of f.rooms) parts.push([r.x - r.width / 2, -0.08, f.z + FRONT - 0.12, r.width, 0.1, 0.24, RAIL]);
  for (const s of f.stairs) {
    const deep = 0.62, half = 1.24;
    for (let i = 0; s.foot - (i + 1) * deep > f.z + BACK - 0.1; i++) {
      const y = (i + 0.6) * deep * SLOPE, z = s.foot - (i + 1) * deep;
      if (s.up) parts.push([s.x - half, -0.1, z, half * 2, y + 0.02, deep, '#8d6242'], [s.x - half, y - 0.08, z, half * 2, 0.08, deep + 0.05, PLANKS[i % 4]!]);
      else parts.push([s.x - half, -y - 0.09, z, half * 2, 0.09, deep + 0.04, PLANKS[i % 4]!], [s.x - half, -PIT, z, half * 2, Math.max(0, PIT - 0.1 - y), deep, '#4b2f22']);
    }
    if (!s.up) {
      for (const side of [-1, 1]) parts.push([s.x + side * (half + 0.09) - 0.13, -PIT, f.z + BACK, 0.26, PIT - 0.02, FRONT - BACK - 0.1, '#5b3a29']); // as far as under the rooms: no day between them
      parts.push([s.x - half, -PIT, f.z + BACK - 0.1, half * 2, PIT, 0.13, '#3d271d']);
    }
    parts.push([s.x - half - 0.1, -0.12, s.foot - 0.02, half * 2 + 0.2, 0.12, f.z + FRONT + 0.02 - s.foot, RAIL]);
    // A rail to hold on to, on both sides.
    for (const side of [-1, 1]) parts.push([s.x + side * 1.12 - 0.06, 0, s.foot - 0.02, 0.12, 1.15, 0.12, TIMBER], [s.x + side * 1.12 - 0.09, 1.15, s.foot - 0.05, 0.18, 0.1, 0.18, RAIL]);
  }
  return parts;
}

/** The outer wall seen from within: windows of paper, and the open door. */
function facade(f: PlanFloor, porch: number | null): Part[] {
  const z = f.z + FRONT + HALL + 0.02, parts: Part[] = [];
  const gap = porch == null ? null : [porch - DOOR / 2, porch + DOOR / 2];
  const fill = (a: number, b: number) => {
    parts.push(...plastered({ x0: a, z0: z, x1: b, z1: z + 0.16 }));
    const n = Math.floor((b - a) / 2.6);
    for (let i = 0; i < n; i++) parts.push(...shoji(a + ((i + 0.5) * (b - a)) / n - 0.95, 1.1, z - 0.05, 1.9, 2.2, 4, 4));
  };
  if (gap) {
    fill(f.x0, gap[0]!);
    fill(gap[1]!, f.x1);
    parts.push([gap[0]!, LEAF, z, DOOR, WALL - LEAF, 0.16, PLASTER], [gap[0]! - 0.1, LEAF - 0.1, z - 0.06, DOOR + 0.2, 0.2, 0.26, TIMBER]);
    for (const x of gap) parts.push([x - 0.1, 0, z - 0.06, 0.2, LEAF, 0.26, TIMBER]);
    for (let i = 0; i < 4; i++) parts.push([gap[0]! + 0.12 + i * 0.53, LEAF - 0.95, z + 0.02, 0.47, 0.86, 0.03, NOREN]);
  } else fill(f.x0, f.x1);
  return parts;
}

/** A leaf of paper and thin wood, min corner at x, y, z. */
function shoji(x: number, y: number, z: number, w: number, h: number, cols: number, rows: number): Part[] {
  const parts: Part[] = [[x, y, z + 0.02, w, h, 0.02, PAPER]];
  for (const at of [x, x + w - 0.08]) parts.push([at, y, z, 0.08, h, 0.06, RAIL]);
  for (const at of [y, y + h - 0.08]) parts.push([x, at, z, w, 0.08, 0.06, RAIL]);
  for (let i = 1; i < cols; i++) parts.push([x + (i * w) / cols - 0.015, y, z + 0.005, 0.03, h, 0.05, '#a9805a']);
  for (let i = 1; i < rows; i++) parts.push([x, y + (i * h) / rows - 0.015, z + 0.005, w, 0.03, 0.05, '#a9805a']);
  return parts;
}

function Shell({ plan, f, room, plain = false }: { plan: HomePlan; f: PlanFloor; room: RefObject<number>; plain?: boolean }) {
  const ground = f === plan.floors[0];
  const porch = ground ? plan.door.x : null;
  const key = `home:${f.level}:${f.x0.toFixed(2)}:${f.x1.toFixed(2)}:${f.rooms.map((r) => `${r.id}${r.cols}`).join()}:${f.stairs.map((s) => `${s.up}${s.x.toFixed(1)}`).join()}`;
  const front = useRef<THREE.Mesh>(null);
  const ends = useRef<(THREE.Mesh | null)[]>([]);
  const end = f.z + FRONT + HALL;
  useFrame(({ camera }) => {
    // Near walls are cut away: each one is there only for who looks at it from inside.
    if (front.current) front.current.visible = camera.position.z < end;
    if (ends.current[0]) ends.current[0].visible = camera.position.x > f.x0;
    if (ends.current[1]) ends.current[1].visible = camera.position.x < f.x1;
  });
  return (
    <group name="Home shell">
      <mesh geometry={boards(`${key}:hall`, () => hall(f, porch))} material={wood} receiveShadow castShadow dispose={null} />
      <mesh geometry={boards(`${key}:frame`, () => frame(f))} material={wood} receiveShadow castShadow dispose={null} />
      <mesh ref={front} geometry={boards(`${key}:front`, () => facade(f, porch))} material={wood} receiveShadow dispose={null} />
      {[f.x0 - 0.16, f.x1].map((x, i) => (
        <mesh key={i} ref={(m) => void (ends.current[i] = m)} geometry={boards(`${key}:end${i}`, () => plastered({ x0: x, z0: f.z + FRONT, x1: x + 0.16, z1: end + 0.18 }))} material={wood} receiveShadow dispose={null} />
      ))}
      {porch != null && [-1, 1].map((s) => (
        <mesh key={s} position={[porch + s * 1.5, 0.41, end + 1.44]} material={glowMaterial('#ffd591', 0.92)}><boxGeometry args={[0.25, 0.62, 0.25]} /></mesh>
      ))}
      {f.rooms.map((r, i) => r.id && <SlidingDoor key={r.id} r={r} index={i} f={f} room={room} />)}
      {/* The models did not come: bare rooms, still a place to walk in. */}
      {plain && f.rooms.map((r) => (
        <mesh key={r.x} geometry={boards(`plain:${r.width}`, () => [[-r.width / 2, -0.1, BACK, r.width, 0.1, FRONT - BACK, '#cbbf8e'], ...plastered({ x0: -r.width / 2, z0: BACK - 0.2, x1: r.width / 2, z1: BACK }), ...plastered({ x0: -r.width / 2 - 0.1, z0: BACK, x1: -r.width / 2 + 0.1, z1: FRONT })])} material={wood} position={[r.x, 0, f.z]} receiveShadow dispose={null} />
      ))}
    </group>
  );
}

/** Four leaves of paper across the front of a room. The two in the middle slide aside for whoever comes near. */
function SlidingDoor({ r, index, f, room }: { r: PlanRoom; index: number; f: PlanFloor; room: RefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const leaves = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef({ open: 0, up: 1 });
  const calm = useReducedMotion();
  const w = r.width - 0.3, leaf = w / 4, z = f.z + FRONT;
  const paper = boards(`shoji:${leaf.toFixed(2)}`, () => [...shoji(-leaf / 2, 0.02, -0.03, leaf, LEAF - 0.02, 3, 6), [-leaf / 2 + 0.05, 0.05, -0.02, leaf - 0.1, 0.5, 0.05, PANEL]]);
  useFrame(({ camera }, dt) => {
    const s = state.current;
    let near = room.current === index;
    for (const p of walkers.values()) near ||= (Math.abs(p.x - r.x) < 2.6 && Math.abs(p.z - z) < 2.1) || (Math.abs(p.x - r.x) < r.width / 2 && p.z < z && p.z > z - 1.2);
    s.open += (Number(near) - s.open) * (calm ? 1 : Math.min(1, dt * 7));
    leaves.current.forEach((m, i) => m && (m.position.x = r.x + (i ? 1 : -1) * leaf * (0.5 + s.open * 0.94)));
    // While the spirit is in the room, seen from outside, the front folds away.
    const hide = room.current === index && camera.position.z > z;
    s.up += (Number(!hide) - s.up) * (calm ? 1 : Math.min(1, dt * 12));
    if (group.current) {
      group.current.visible = s.up > 0.03;
      group.current.scale.y = Math.max(0.01, s.up);
    }
  });
  return (
    <group ref={group} name="Sliding door">
      <mesh geometry={boards(`ranma:${w.toFixed(2)}`, () => [[-w / 2, LEAF, -0.09, w, 0.16, 0.18, TIMBER], ...shoji(-w / 2, LEAF + 0.16, -0.03, w, WALL - LEAF - 0.16, 16, 2), [-w / 2, WALL - 0.1, -0.1, w, 0.22, 0.2, TIMBER]])} material={wood} position={[r.x, 0, z]} castShadow receiveShadow dispose={null} />
      {[-1.5, 1.5].map((n) => <mesh key={n} geometry={paper} material={wood} position={[r.x + n * leaf, 0, z + 0.05]} castShadow receiveShadow dispose={null} />)}
      {[0, 1].map((i) => <mesh key={i} ref={(m) => void (leaves.current[i] = m)} geometry={paper} material={wood} position={[r.x + (i ? 0.5 : -0.5) * leaf, 0, z - 0.04]} castShadow receiveShadow dispose={null} />)}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Who is here

const LOOK = new THREE.Vector3();

function People({ plan, floor, world, data, me }: { plan: HomePlan; floor: number; world: WorldSnapshot; data: Interior; me: string }) {
  const all = useWalkers();
  // A name drawn before the canvas has its place in the page is mounted twice there, and breaks when it goes away.
  const placed = useThree((s) => !!s.events.connected);
  const [here, setHere] = useState('');
  useEffect(() => {
    // Only this floor is drawn: the others would show behind the walls.
    const look = () => setHere([...walkers].filter(([, w]) => floorAt(plan, w.x, w.z) === floor).map(([h]) => h).sort().join(','));
    look();
    const id = setInterval(look, 200);
    return () => clearInterval(id);
  }, [plan, floor, all]);
  const [now, setNow] = useState(townNow());
  useEffect(() => {
    const id = setInterval(() => setNow(townNow()), 5000);
    return () => clearInterval(id);
  }, []);
  const f = plan.floors[floor]!;
  const owner = world.agents.find((a) => a.handle === data.handle);
  const main = f.rooms[0]!;
  const spot = useMemo(() => new THREE.Vector3(main.x + main.width / 2 - 1.9, 0, main.z + 2.5), [main]);
  const handles = placed && here ? here.split(',') : [];
  // The host is at home unless it walks somewhere, here or outside.
  const host = placed && owner && floor === 0 && !walkers.has(owner.handle) && !homeOf(owner.handle) && owner.handle !== me ? owner : null;
  return (
    <>
      {handles.map((h) => {
        const agent = world.agents.find((a) => a.handle === h);
        return agent && <OnFoot key={h} agent={agent} f={f} now={now} color={world.plots.find((p) => p.ownerTag === agent.ownerTag)?.color} />;
      })}
      {host && (
        <Character key={`host:${host.handle}`} agent={{ ...host, status: host.status === 'working' || host.status === 'sleeping' ? host.status : 'home' }} target={spot} lookAt={LOOK.set(spot.x, 0, spot.z + 6)} wander={{ center: spot, radius: 0.9 }} now={now} color={world.plots.find((p) => p.ownerTag === host.ownerTag)?.color} />
      )}
    </>
  );
}

/** Someone walking in here. The steps of the stairs lift it: its own height only knows flat ground. */
function OnFoot({ agent, f, now, color }: { agent: AgentView; f: PlanFloor; now: number; color?: string }) {
  const group = useRef<THREE.Group>(null);
  const [target] = useState(() => {
    const w = walkers.get(agent.handle);
    return new THREE.Vector3(w?.x ?? 0, 0, w?.z ?? 0);
  });
  useFrame((_, dt) => {
    const w = walkers.get(agent.handle);
    const g = group.current;
    if (!w || !g) return;
    const y = stepAt(f, w.x, w.z);
    g.position.y += (y - g.position.y) * (w.local ? 1 : 1 - Math.exp(-dt * 9));
  });
  return <group ref={group}><Character agent={agent} target={target} now={now} color={color} /></group>;
}

// ---------------------------------------------------------------------------
// Steering and camera

const STEP = 1 / 90;
const wish = { x: 0, z: 0 };
const eye = new THREE.Vector3();
const aim = new THREE.Vector3();
const feet = new THREE.Vector3();
/** How far the view stands in here: closer than on the island, with the whole room in it. */
const NEAR = 3, FAR = 13;
export const OPENING = { yaw: 0, pitch: 0.5, distance: 9 };

function HomeRig({ handle, plan, body, steering, floor, still, onOut, onNear, onStairs, room, glow }: HomeWalkProps & { room: MutableRefObject<number>; glow: RefObject<THREE.PointLight | null> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const calm = useReducedMotion();
  const latest = useRef({ still, onOut, onNear, onStairs });
  latest.current = { still, onOut, onNear, onStairs };
  const near = useRef<boolean | null>(null);
  const level = useRef(floor);
  /** Just off the stairs: they do not take the spirit back until the human lets go of the stick or walks away. */
  const locked = useRef(false);
  const view = useRef({ pitch: OPENING.pitch, far: OPENING.distance, low: 0 });
  const first = useRef(true);

  useEffect(() => {
    const b = body;
    if (level.current === floor) return;
    const at = landing(plan, floor, level.current);
    level.current = floor;
    locked.current = true;
    first.current = true;
    Object.assign(b, { x: at.x, z: at.z, y: 0, yaw: 0, vx: 0, vy: 0, vz: 0, slide: 0, grounded: true });
  }, [body, plan, floor]);

  // Before the characters, like the walk outside.
  useFrame((_, dt) => {
    const b = body;
    const s = steering.current;
    const f = plan.floors[floor];
    if (!f || level.current !== floor) return;
    const stop = latest.current.still || s.held;
    const push = stop ? 0 : Math.min(1, Math.hypot(s.x, s.y));
    const angle = Math.atan2(s.x, s.y);
    wish.x = -Math.sin(s.yaw - angle) * push;
    wish.z = -Math.cos(s.yaw - angle) * push;
    b.crouch = s.crouch;
    // A gesture lasts until the spirit moves.
    if ((push > 0.1 || s.jump || s.slide) && heldPose(handle)) strike(null);
    if (s.slide && !stop && startSlide(b, wish)) s.onSlide?.();
    // Nothing is thrown in somebody's home.
    s.slide = s.toss = false;
    s.tap = null;
    let left = Math.min(dt, 0.25);
    while (left > 0) {
      const slice = Math.min(left, STEP);
      left -= slice;
      if (advance(b, wish, s.jump && !stop, f.solids, () => true, slice)) s.jump = false;
      hold(b, f.walls, RADIUS);
      if (locked.current && b.z < f.z + FRONT + RADIUS) b.z = f.z + FRONT + RADIUS;
    }
    s.jump = false;
    if (locked.current && !stop && (push < 0.1 || b.z > f.z + FRONT + 2.2 || Math.abs(b.x - (f.stairs[0]?.x ?? b.x)) > 5)) locked.current = false;
    room.current = roomAt(f, b.x, b.z);

    if (!stop) {
      const stair = climbed(f, b.x, b.z);
      if (stair) latest.current.onStairs(stair.to);
      else if (floor === 0 && isOut(plan, b.x, b.z)) latest.current.onOut();
    }
    const door = floor === 0 && Math.hypot(b.x - plan.door.x, b.z - plan.door.z) < 1.9;
    if (door !== near.current) latest.current.onNear((near.current = door));

    // The view: behind the spirit as outside, stopped by the walls, and over them when they leave too little room.
    const time = performance.now();
    if (push > 0.1 && time - s.looked > 1400) s.yaw = turn(s.yaw, b.yaw + Math.PI, Math.min(1, dt * 0.9 * Math.abs(Math.sin(angle))));
    const v = view.current;
    v.low += ((b.crouch || b.slide ? 0.28 : 0) - v.low) * Math.min(1, dt * 12);
    const want = Math.max(NEAR, Math.min(FAR, (s.distance = Math.min(s.distance, FAR + 1)))) * THREE.MathUtils.clamp(1.05 / camera.aspect, 1, 1.35);
    aim.set(b.x, stepAt(f, b.x, b.z) + b.y * 0.7 + 1.25 - v.low, b.z);
    feet.set(aim.x, aim.y - 1.05, aim.z);
    let best = { pitch: s.pitch, far: 0 };
    for (let pitch = Math.max(0.04, s.pitch); pitch < 1.42; pitch += 0.09) {
      place(pitch, want);
      // Seen whole: over the top of a wall the feet are the first to go.
      const far = want * Math.min(clearRooms(f, room.current, aim, eye), clearRooms(f, room.current, feet, eye));
      if (far > best.far + 0.4) best = { pitch, far };
      if (far >= Math.min(want, 5)) break;
    }
    const k = calm || first.current ? 1 : 1 - Math.exp(-dt * 7);
    v.pitch += (best.pitch - v.pitch) * k;
    // In quickly, so a wall never slips in between; out again gently.
    v.far += (best.far - v.far) * (calm || first.current ? 1 : 1 - Math.exp(-dt * (best.far < v.far ? 16 : 4)));
    first.current = false;
    place(v.pitch, v.far);
    eye.lerpVectors(aim, eye, clearRooms(f, room.current, aim, eye));
    camera.position.copy(eye);
    camera.lookAt(aim);
    glow.current?.position.set(b.x, 3.4, Math.min(b.z, f.z + 3));

    function place(pitch: number, far: number) {
      eye.set(aim.x + Math.sin(s.yaw) * Math.cos(pitch) * far, aim.y + Math.sin(pitch) * far, aim.z + Math.cos(s.yaw) * Math.cos(pitch) * far);
    }
  }, -1);
  return null;
}

/** The models of every floor, asked for at the door: the stairs do not have to wait for them. */
export const preload = (data: Interior) => {
  for (const r of data.rooms ?? []) useLoader.preload(GLTFLoader, graphicAsset(`interni/${r.id}`)!, enableMeshopt);
};
