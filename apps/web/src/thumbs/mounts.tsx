// Development-only page (not part of the production build): one mount with its rider, moving, on an empty meadow.
//   /mounts.html?kind=fox_celestial&act=run&view=side   used by scripts/mounts/film.mjs for pictures and videos.
// With `film` the clock is stopped: window.frame(seconds) draws one instant.
import { Suspense, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, advance, useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { DEFAULT_LOOK, type AgentView } from '@towncoded/shared';
import { Character } from '../three/Character';
import { takeAfar } from '../three/painted';
import { enableMeshopt } from '../three/gltf';
import { walkers, type Walk } from '../three/walkers';

const query = new URLSearchParams(location.search);
const kind = query.get('kind') ?? 'fox_celestial';
const act = query.get('act') ?? 'idle';
const view = query.get('view') ?? 'quarter';
const film = query.has('film');
const dist = Number(query.get('dist') ?? 7);
let now = 0;
if (film) performance.now = () => now * 1000;

declare global {
  interface Window {
    frame?: (seconds: number) => void;
    ready?: boolean;
  }
}

const agent: AgentView = {
  handle: 'rider', name: '', model: 'other', level: 1, tasks: 0, hours: 0, ki: 0, founderNo: null, archetype: 'saver', trade: null,
  workshop: null, look: { ...DEFAULT_LOOK, hair: 'bob' }, outfit: null, head: null, accessory: null, aura: null, trail: null, mount: kind, status: 'home', since: 0,
  island: null, plot: null, ownerTag: null, emote: null, emoteUntil: 0, glowUntil: 0, cheers: 0, clan: query.has('banner') ? { tag: 'KUMO', color: '#2f6fd0', emblem: '' } : null, badges: 0, stars: 0, streak: 0, visit: null, ais: [],
  steed: { kind, stage: query.get('stage') ?? 'adult', saddle: query.get('saddle') ?? undefined, bells: query.has('bells'), banner: query.has('banner') },
} as unknown as AgentView;
const walk: Walk = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, local: true, seen: 0, cloud: true };
walkers.set('rider', walk);
const center = new THREE.Vector3();

/** What the mount does, moment by moment. */
function script(t: number, dt: number) {
  const w = walk as Walk & { vy?: number; twice?: boolean };
  let speed = 0, turn = 0;
  if (act === 'walk') speed = 1.6;
  if (act === 'trot') speed = 4;
  if (act === 'run' || act === 'jump' || act === 'leap') speed = 8.2;
  if (act === 'turn') [speed, turn] = [6.5, 1.6];
  if (act === 'fly') {
    // Up, down and around: what a dragon does best.
    [speed, turn] = [7, Math.sin(t * 0.9) * 1.3];
    const y = 1.6 - Math.cos(t * 0.8) * 1.5;
    w.y = y;
  }
  if (act === 'show') {
    // Standing, walk, run, jump, curve, stop.
    speed = t < 2 ? 0 : t < 4.4 ? 1.7 : t < 11.4 ? 8.2 : 0;
    turn = t > 8.2 && t < 11 ? 1.5 : 0;
  }
  const s = w.speed + (speed - w.speed) * Math.min(1, dt * 4);
  w.speed = Math.abs(s) < 0.02 ? 0 : s;
  w.yaw += turn * dt;
  w.x += Math.sin(w.yaw) * w.speed * dt;
  w.z += Math.cos(w.yaw) * w.speed * dt;
  const leap = ((act === 'jump' || act === 'leap') && t % 1.9 < dt) || (act === 'show' && [6.2, 9.4].some((at) => t >= at && t - dt < at));
  if (leap && w.y <= 0) w.vy = 7.2;
  // The second jump of the blue lion, on the way down.
  w.flap = Math.max(0, (w.flap ?? 0) - dt);
  if (act === 'leap' && w.vy !== undefined && w.vy < -1 && !w.twice) [w.vy, w.flap, w.twice] = [6.6, 0.4, true];
  if (w.vy !== undefined) {
    w.vy -= 18 * dt;
    w.y += w.vy * dt;
    if (w.y <= 0) {
      w.y = 0;
      w.vy = undefined;
      w.twice = false;
    }
  }
}

const aim = new THREE.Vector3();
const VIEWS: Record<string, [number, number]> = { side: [Math.PI / 2, 0.16], quarter: [0.75, 0.24], front: [0.12, 0.14], back: [Math.PI - 0.5, 0.3], top: [0.8, 0.9], turnaround: [0, 0.2] };

function Director() {
  const smooth = useRef(new THREE.Vector3());
  useFrame(({ camera }, dt) => {
    const t = film ? now : performance.now() / 1000;
    script(t, Math.min(dt, 0.1));
    let [a, p] = VIEWS[view] ?? VIEWS.quarter!;
    if (view === 'turnaround') a = t * 0.8;
    if (act === 'show') a = 1.25 - t * 0.12;
    else if (act !== 'turn' && act !== 'fly') a += walk.yaw;
    smooth.current.lerp(aim.set(walk.x, 1.25 + walk.y * 0.85, walk.z), 1 - Math.exp(-dt * 12));
    aim.set(walk.x, smooth.current.y, walk.z);
    camera.position.set(aim.x + Math.sin(a) * Math.cos(p) * dist, aim.y + Math.sin(p) * dist, aim.z + Math.cos(a) * Math.cos(p) * dist);
    camera.lookAt(aim);
  }, -2);
  return null;
}

const rand = (i: number, n: number) => Math.abs(Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1;
/** The side of the square of meadow that repeats without end. */
const FIELD = 44;

function Grass({ count, color, tall }: { count: number; color: [string, string]; tall: number }) {
  const mesh = useMemo(() => {
    // Three blades from one point, each bent outwards.
    const g = new THREE.BufferGeometry();
    const p: number[] = [], n: number[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a), w = 0.022;
      const at = (h: number, out: number, side: number) => p.push(c * out - s * side, h, s * out + c * side);
      at(0, 0.01, -w); at(0, 0.01, w); at(0.12, 0.045, -w * 0.7);
      at(0, 0.01, w); at(0.12, 0.045, w * 0.7); at(0.12, 0.045, -w * 0.7);
      at(0.12, 0.045, -w * 0.7); at(0.12, 0.045, w * 0.7); at(0.22, 0.12, 0);
      for (let i = 0; i < 9; i++) n.push(0, 1, 0);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), count);
    const m = new THREE.Matrix4(), from = new THREE.Color(color[0]), to = new THREE.Color(color[1]), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const h = tall * (0.55 + rand(i, 1) * 0.8);
      m.makeRotationY(rand(i, 0) * 6).scale(new THREE.Vector3(h * 1.1, h, h * 1.1)).setPosition((rand(i, 2) - 0.5) * FIELD, 0, (rand(i, 3) - 0.5) * FIELD);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.lerpColors(from, to, rand(i, 4)));
    }
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
  }, [count, color, tall]);
  return <primitive object={mesh} />;
}
const GREEN: [string, string] = ['#7eae52', '#b3d377'], FLOWER: [string, string] = ['#f6b6cf', '#fff3f7'];
const TREES = ['ambiente/round_tree-v4', 'ambiente/pine-v4', 'luoghi/lantern-post-v3', 'luoghi/greater-torii-v6'].map((n) => `/assets/towncoded-3d-v1/${n}.glb`);
const SIZE = [3.6, 4.6, 2.3, 5.2];

function Woods() {
  const models = useLoader(GLTFLoader, TREES, enableMeshopt);
  const group = useMemo(() => {
    const g = new THREE.Group();
    const fit = models.map(({ scene }, i) => {
      takeAfar(scene);
      const box = new THREE.Box3().setFromObject(scene);
      const k = SIZE[i]! / (box.max.y - box.min.y);
      return { scene, k, y: -box.min.y * k };
    });
    for (let i = 0; i < 26; i++) {
      const f = fit[i % 13 === 12 ? 3 : i % 5 === 4 ? 2 : i % 2]!;
      const o = f.scene.clone(true);
      // The road in the middle stays free.
      const side = i % 2 ? 1 : -1;
      const x = side * (6.5 + rand(i, 7) * (FIELD / 2 - 8));
      o.position.set(x, f.y * (0.8 + rand(i, 8) * 0.4), (rand(i, 9) - 0.5) * FIELD);
      o.scale.setScalar(f.k * (0.8 + rand(i, 8) * 0.4));
      o.rotation.y = rand(i, 10) * 6;
      o.traverse((m) => void (m.castShadow = false));
      g.add(o);
    }
    return g;
  }, [models]);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    // Nothing stands between the camera and the mount.
    const reach = Math.hypot(camera.position.x - walk.x, camera.position.z - walk.z) + 1.5;
    for (const o of group.children) {
      o.getWorldPosition(at);
      o.visible = Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > reach;
    }
  });
  return <primitive object={group} />;
}

function Meadow() {
  const sun = useRef<THREE.DirectionalLight>(null);
  const tiles = useRef<THREE.Group>(null);
  const sky = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 256);
    for (const [at, color] of [[0, '#5fa9df'], [0.36, '#a9d6f0'], [0.5, '#fdeedd'], [0.56, '#e6eccf'], [1, '#a9cf83']] as const) g.addColorStop(at, color);
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useFrame(() => {
    // The meadow has no end: the squares move on under the paws.
    tiles.current!.position.set(Math.round(walk.x / FIELD) * FIELD, 0, Math.round(walk.z / FIELD) * FIELD);
    sun.current!.position.set(walk.x + 5, 9, walk.z + 5);
    sun.current!.target.position.set(walk.x, 0, walk.z);
    sun.current!.target.updateMatrixWorld();
  });
  return (
    <>
      <fog attach="fog" args={['#dfeed2', 20, 58]} />
      <hemisphereLight args={['#fff6e6', '#a9bd8a', 1.5]} />
      <directionalLight ref={sun} color="#fff0d8" intensity={2.1} castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={0.02} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
      <directionalLight position={[-6, 4, -7]} color="#cfe0ff" intensity={0.7} />
      <group position-y={-2}>
        <Sky map={sky} />
      </group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color="#97c264" roughness={1} />
      </mesh>
      <group ref={tiles}>
        {[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => (
          <group key={`${i}${j}`} position={[i * FIELD, 0, j * FIELD]}>
            <Grass count={i || j ? 2600 : 9000} color={GREEN} tall={1} />
            <Grass count={i || j ? 60 : 260} color={FLOWER} tall={0.8} />
            <Suspense fallback={null}><Woods /></Suspense>
          </group>
        )))}
      </group>
    </>
  );
}

function Sky({ map }: { map: THREE.Texture }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => void ref.current!.position.copy(camera.position));
  return (
    <mesh ref={ref} renderOrder={-1}>
      <sphereGeometry args={[400, 24, 32]} />
      <meshBasicMaterial map={map} side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Ready() {
  useFrame(({ scene }) => {
    window.ready = !!scene.getObjectByName('body');
  });
  return null;
}

createRoot(document.getElementById('root')!).render(
  <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={1} frameloop={film ? 'never' : 'always'} camera={{ fov: 30, far: 900 }} gl={{ preserveDrawingBuffer: true }}>
    <Director />
    <Meadow />
    <Ready />
    <Suspense fallback={null}>
      <Character agent={agent} target={center} showLabel={false} now={0} />
    </Suspense>
  </Canvas>,
);
window.frame = (seconds) => {
  now = seconds;
  advance(seconds);
};
