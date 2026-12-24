import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from './Html';
import * as THREE from 'three';
import { RULES, type AbyssBoss, type AgentView, type FoeKind, type WorldSnapshot } from '@towncoded/shared';
import { onPit, type Descent } from './abyss';
import { Character } from './Character';
import { FarDetail } from './FarDetail';
import { FightFx } from './FightFx';
import { seats } from './fights';
import { isleMaterial } from './isleShapes';
import { Dangers, Flames, Gusts, Thread, useCommotion } from './PitDangers';
import { Foes, preloadFoes } from './PitFoes';
import { PitPals } from './PitPals';
import { PitRig, nearest } from './PitRig';
import { ROOM_OF, beamsOf, belowMaterial, belowShape, halosOf, watchersOf, type Keepsake } from './pitAir';
import { ROOM_FOR, SEALS, Sparks, boardsMaterial, boardsOf, moodOf, motesOf, nightMaterial, propMaterial, veil, wallMaterial, wallsShape, type Mood } from './pitLook';
import { sculpted } from './sculpted';
import { ownShadow } from './shadowInk';
import { useReducedMotion } from './useReducedMotion';
import type { Steering } from './walkGround';
import { walkers } from './walkers';
import { DeepPicture } from './DeepPicture';
import { Release } from './Release';
import { isleSound } from '../sfx';

/** The six rooms of the upside-down pagoda, drawn one at a time. The island stands still meanwhile. */
export interface AbyssSceneProps {
  p: Descent;
  world: WorldSnapshot;
  handle: string;
  steering: MutableRefObject<Steering>;
  lite: boolean;
  still: boolean;
  onReady?: () => void;
}

/** Who can be met on each floor: loaded before it is needed. */
const LIVES: readonly (readonly FoeKind[])[] = [['lantern', 'umbrella', 'wisp'], ['crow', 'lantern'], ['red', 'blue'], ['wisp', 'armour'], ['umbrella', 'armour', 'lantern', 'crow', 'wisp'], []];

export function AbyssScene(props: AbyssSceneProps) {
  const { p, lite, world } = props;
  const { boss } = p;
  useEffect(() => preloadFoes([...LIVES[(p.v.floor - 1) % 6]!, ...LIVES[p.v.floor % 6]!, ...((p.v.floor - 1) % 6 > 3 ? [boss, ...(boss === 'jorogumo' ? ['spider' as const] : [])] : [])]), [p.v.floor, boss]);
  return (
    <Canvas
      shadows={lite ? false : { type: THREE.PCFShadowMap }} dpr={[1, lite ? 1.25 : 1.75]} camera={{ fov: 46, near: 0.2, far: 260, position: [0, 6, 18] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
    >
      <Release />
      <DeepPicture on={!props.lite} />
      <FarDetail />
      <Room key={`${p.v.id}:${p.v.floor}`} {...props} boss={boss} />
      <PitRig p={p} handle={props.handle} steering={props.steering} still={props.still} />
      <Suspense fallback={null}>
        <Heroes p={p} world={world} me={props.handle} />
      </Suspense>
      <Suspense fallback={null}>
        <FightFx pit />
      </Suspense>
      <Ready onReady={props.onReady} />
    </Canvas>
  );
}
function Ready({ onReady }: { onReady?: () => void }) {
  const left = useRef(4);
  useFrame(() => {
    if (left.current > 0 && !--left.current) onReady?.();
  });
  return null;
}

/** Whoever is not on this island any more still has a body. */
const stand = (world: WorldSnapshot, h: { handle: string; name: string } | undefined): AgentView | undefined => {
  if (!h) return undefined;
  const own = world.agents.find((a) => a.handle === h.handle), some = own ?? world.agents[0];
  return some && { ...some, handle: h.handle, name: h.name, status: 'home', mount: null };
};

function Room({ p, boss, lite, world }: AbyssSceneProps & { boss: AbyssBoss }) {
  const { plan } = p, calm = useReducedMotion();
  const mood = useMemo(() => moodOf(plan.kind, boss), [plan, boss]);
  const sparks = useMemo(() => new Sparks(), []);
  useCommotion(sparks);
  const copied = useMemo(() => p.v.who.map((h) => stand(world, h)), [world, p.v.id]);
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr), scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.fog = new THREE.Fog(mood.haze, ...mood.fog);
    scene.background = new THREE.Color(mood.low);
    return () => void (scene.fog = null);
  }, [scene, mood]);
  useFrame(({ clock, camera, gl }) => {
    sparks.material.uniforms.uTime!.value = clock.elapsedTime;
    sparks.material.uniforms.uTall!.value = size.height * dpr;
    // Where the spirit is on the screen, for what must not hide it.
    const me = seats.get(p.v.who[p.me]?.handle ?? '');
    if (!me) return;
    const far = AT.set(me.x, me.y + 0.9, me.z).distanceTo(camera.position), tall = gl.domElement.height;
    AT.project(camera);
    veil.uHero.value.set((AT.x * 0.5 + 0.5) * gl.domElement.width, (AT.y * 0.5 + 0.5) * tall, far, tall);
  });
  useEffect(() => () => {
    sparks.shape.dispose();
    sparks.material.dispose();
  }, [sparks]);
  return (
    <>
      <Night mood={mood} />
      <Lights p={p} mood={mood} lite={lite} />
      <Boards p={p} mood={mood} />
      <Below p={p} mood={mood} lite={lite} />
      <Around p={p} mood={mood} lite={lite} />
      <Motes p={p} mood={mood} lite={lite} />
      <Foes p={p} agents={copied} lite={lite} rim={mood.lamps[0]![0]} />
      <Dangers p={p} sparks={sparks} calm={calm} />
      <PitPals sparks={sparks} />
      <Thread p={p} />
      <Gusts p={p} />
      <Aim p={p} />
      {plan.kind === 'dark' && <Lamp p={p} />}
      <points geometry={sparks.shape} material={sparks.material} frustumCulled={false} renderOrder={7} />
    </>
  );
}

const AT = new THREE.Vector3();
const domeShape = new THREE.SphereGeometry(100, 32, 24);
function Night({ mood }: { mood: Mood }) {
  const material = useMemo(() => nightMaterial(mood), [mood]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => void (material.uniforms.uTime!.value = clock.elapsedTime));
  return <mesh geometry={domeShape} material={material} frustumCulled={false} renderOrder={-5} />;
}

/** The same lights in every room: only their colour, place and power change. */
function Lights({ p, mood, lite }: { p: Descent; mood: Mood; lite: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null), lamps = useRef<(THREE.PointLight | null)[]>([]), own = useRef<THREE.PointLight>(null);
  const spots = useMemo((): [number, number, number][] => {
    const { kind, fires } = p.plan;
    if (kind === 'dark') return fires!.map(([x, z]) => [x, 1.9, z]);
    if (kind === 'twins') return [[-8, 3.4, -4], [-8, 3.4, 4.5], [8, 3.4, -4], [8, 3.4, 4.5]];
    if (kind === 'parade') return [[-5.5, 3, -9], [5.5, 3, 9], [5.5, 3, -9], [-5.5, 3, 9]];
    if (kind === 'bridges') return p.plan.slabs.filter((s) => s.r).slice(1, 5).map((s) => [s.x, 3.2, s.z]);
    return [0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2, r = kind === 'boss' ? 9 : 8.6; return [Math.sin(a) * r, 3.6, Math.cos(a) * r]; });
  }, [p.plan]);
  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime, me = seats.get(p.v.who[p.me]?.handle ?? '') ?? p.plan.start;
    const l = sun.current;
    if (l) {
      l.position.set(me.x + 6, 15, me.z + 7);
      l.target.position.set(me.x, 0, me.z);
      l.target.updateMatrixWorld();
    }
    // In the dark each fire that is lit gives the room back a little.
    const lit = p.plan.kind === 'dark' ? p.fires.size / (p.plan.fires?.length || 1) : 1;
    if (hemi.current) hemi.current.intensity += (mood.ambient * (p.plan.kind === 'dark' ? 1 + lit * 4 : 1) - hemi.current.intensity) * Math.min(1, dt * 2);
    lamps.current.forEach((o, i) => {
      if (!o) return;
      const flicker = 1 + Math.sin(t * 7 + i * 2) * 0.05 + Math.sin(t * 17 + i * 5) * 0.03;
      const power = p.plan.kind === 'dark' ? (p.fires.has(i) ? 46 : 0) : mood.lamps[i]![1];
      o.intensity += (power * flicker - o.intensity) * Math.min(1, dt * 6);
    });
    const o = own.current;
    if (o) {
      const lamp = p.lamp, at = lamp && (lamp.by != null ? seats.get(p.v.who[lamp.by]?.handle ?? '') : { x: lamp.x, y: 0, z: lamp.z });
      // Between whoever carries it and the eye, or the back would be all black.
      if (at) o.position.set(at.x, at.y + (lamp.by != null ? 2.3 : 1.1), at.z).addScaledVector(AT.set(camera.position.x - at.x, 0, camera.position.z - at.z).normalize(), lamp.by != null ? 1 : 0.2);
      else o.position.set(me.x, 3, me.z);
      o.intensity += ((at ? 34 * (1 + Math.sin(t * 9) * 0.05) : p.plan.kind === 'dark' ? 8 : 5) - o.intensity) * Math.min(1, dt * 5);
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={[mood.sky, mood.earth, mood.ambient]} />
      <directionalLight ref={sun} color={mood.key} intensity={mood.sun} castShadow={!lite} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-13, 13, 13, -13, 1, 34]} />
      </directionalLight>
      {spots.map((at, i) => <pointLight key={i} ref={(o) => void (lamps.current[i] = o)} position={at} color={mood.lamps[i]![0]} intensity={mood.lamps[i]![1]} distance={17} decay={1.6} />)}
      <pointLight ref={own} color="#ffc27a" intensity={0} distance={13} decay={1.5} />
    </>
  );
}

const wallSize = (mood: Mood): [number, number] => (mood.walls === 2 ? [14, 11] : [16.5, 16.5]);
const wallTones = (mood: Mood): [string, string] => (mood.walls === 2 ? ['#ff6a4a', '#5a86ff'] : mood.walls === 3 ? [mood.lamps[0]![0], mood.lamps[0]![0]] : ['#ffb765', '#ffb765']);

/** The mist or the water under the boards, and what the lord of the bottom keeps around its room. */
function Below({ p, mood, lite }: { p: Descent; mood: Mood; lite: boolean }) {
  const own = p.plan.kind === 'boss' ? ROOM_OF[p.boss] : null, kind = own?.below ?? 'mist', level = own?.level ?? -3.1;
  const { shape, material } = useMemo(() => {
    const [hx, hz] = mood.walls ? wallSize(mood) : [95, 95];
    return { shape: belowShape(hx, hz, mood.walls > 0, kind === 'sea' ? (lite ? 12 : 24) : 1), material: belowMaterial(kind, mood, hx, mood.walls > 0, p.plan.kind === 'boss' ? 11 : p.plan.kind === 'lanterns' ? 12 : 8, lite) };
  }, [p.plan, mood, kind, lite]);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
  }, [shape, material]);
  useFrame(({ clock }) => void (material.uniforms.uTime!.value = clock.elapsedTime));
  return (
    <>
      <mesh geometry={shape} material={material} position-y={level} renderOrder={-1} frustumCulled={false} />
      {own?.things.map((o, i) => <Kept key={`${p.boss}${i}`} thing={o} />)}
    </>
  );
}
/** Eyes in the dark; every fire that is lit sends some of them away. */
function Watchers({ p }: { p: Descent }) {
  const { shape, material } = useMemo(() => watchersOf(26), []);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
  }, [shape, material]);
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  useFrame(({ clock }, dt) => {
    const u = material.uniforms;
    u.uTime!.value = clock.elapsedTime;
    u.uTall!.value = size.height * dpr;
    u.uDark!.value += (1 - p.fires.size / (p.plan.fires?.length || 1) - u.uDark!.value) * Math.min(1, dt);
  });
  return <points geometry={shape} material={material} frustumCulled={false} renderOrder={5} />;
}
/** What joins the pillars up there. Seen from above it opens like they do. */
function Beams({ posts, square, castShadow }: { posts: Descent['plan']['posts']; square: boolean; castShadow: boolean }) {
  const shape = useMemo(() => beamsOf(posts, square ? [[0, 1], [1, 3], [3, 2], [2, 0]] : posts.map((_, i) => [i, (i + 1) % posts.length] as const)), [posts, square]);
  useEffect(() => () => shape.dispose(), [shape]);
  return <mesh geometry={shape} material={propMaterial()} castShadow={castShadow} receiveShadow dispose={null} />;
}
function Kept({ thing }: { thing: Keepsake }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(thing.shape(), propMaterial(true), thing.at.length);
    thing.at.forEach(([x, y, z, k, yaw], i) => m.setMatrixAt(i, put(x, y, z, k, yaw)));
    m.frustumCulled = false;
    ownShadow(m);
    return m;
  }, [thing]);
  useEffect(() => () => {
    mesh.geometry.dispose();
    mesh.dispose();
  }, [mesh]);
  const calm = useReducedMotion(), o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!thing.bobs || calm) return;
    const t = clock.elapsedTime;
    thing.at.forEach(([x, y, z, k, yaw], i) => {
      o.position.set(x, y + Math.sin(t * 0.8 + i * 1.9) * 0.09, z);
      o.rotation.set(Math.sin(t * 0.6 + i) * 0.05, yaw, Math.cos(t * 0.7 + i * 2.3) * 0.05);
      o.scale.setScalar(k);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} dispose={null} />;
}
/** The light in the air around every lantern. */
function Halos({ at, color }: { at: readonly (readonly [number, number, number, number])[]; color: string }) {
  const { shape, material } = useMemo(() => halosOf(at, color), [at, color]);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
  }, [shape, material]);
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = clock.elapsedTime;
    material.uniforms.uTall!.value = size.height * dpr;
  });
  return <points geometry={shape} material={material} frustumCulled={false} renderOrder={5} />;
}

/** The floor: one mesh, its pieces moved by a small picture. */
function Boards({ p, mood }: { p: Descent; mood: Mood }) {
  const { shape, material, state } = useMemo(() => {
    const state = new THREE.DataTexture(new Float32Array(ROOM_FOR * 4), ROOM_FOR, 1, THREE.RGBAFormat, THREE.FloatType);
    return { shape: boardsOf(p.plan, mood), material: boardsMaterial(state, {
      seal: p.plan.kind === 'lanterns' ? 1 : p.plan.kind === 'boss' ? 2 + SEALS.indexOf(p.boss) : 0, wall: mood.walls ? wallSize(mood) : [0, 0], posts: p.plan.posts,
      ...(mood.walls ? { tone: wallTones(mood)[0], other: wallTones(mood)[1] } : { tone: mood.haze, other: mood.haze }),
    }), state };
  }, [p.plan, mood]);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
    state.dispose();
  }, [shape, material, state]);
  useFrame(({ clock }, dt) => {
    const now = performance.now(), data = state.image.data as Float32Array;
    p.plan.slabs.forEach((s, i) => {
      const gone = p.gone.get(s.id), crack = p.cracks.get(s.id), back = p.back.get(s.id), k = i * 4;
      let [down, shake, hot, lean] = [0, 0, 0, 0];
      if (gone !== undefined) {
        const t = (now - gone) / 1000;
        down = Math.min(60, 1.2 * t + 7 * t * t);
        hot = Math.max(0, 1 - t);
        lean = Math.min(0.5, t * 0.45);
      } else if (crack) {
        const t = Math.max(0, Math.min(1, (now - crack.at) / Math.max(1, crack.falls - crack.at)));
        shake = 0.35 + t * 0.9;
        hot = 0.25 + t * 0.9;
        down = 0.05 * t;
      } else if (back) {
        const t = (now - back) / 1000;
        if (t < 0.8) down = 9 * (1 - t / 0.8) ** 3;
        else p.back.delete(s.id);
      }
      data.set([down, shake, hot, lean], k);
    });
    state.needsUpdate = true;
    const u = material.own;
    u.uTime.value = clock.elapsedTime;
    u.uWet.value += ((now < p.wet ? 1 : 0) - u.uWet.value) * Math.min(1, dt * 2);
    u.uRim.value = p.plan.kind === 'dark' ? 0.5 : 0.14;
  });
  return <mesh geometry={shape} material={material} receiveShadow frustumCulled={false} />;
}

/** The same model many times. */
function Many({ model, at, castShadow, sway = 0, far = false }: { model: string; at: readonly THREE.Matrix4[]; castShadow?: boolean; sway?: number; far?: boolean }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(sculpted(model)[far ? 'far' : 'near'], propMaterial(true), at.length);
    at.forEach((o, i) => m.setMatrixAt(i, o));
    m.frustumCulled = false;
    ownShadow(m);
    return m;
  }, [model, at, far]);
  useEffect(() => () => void mesh.dispose(), [mesh]);
  const turn = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({ clock }) => {
    if (!sway) return;
    at.forEach((o, i) => mesh.setMatrixAt(i, turn.makeRotationZ(Math.sin(clock.elapsedTime * 0.9 + i * 1.7) * sway).premultiply(o)));
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} castShadow={castShadow} receiveShadow dispose={null} />;
}
const put = (x: number, y: number, z: number, scale: number | [number, number, number] = 1, yaw = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale));

/** Pillars, lanterns, walls, roofs upside down: what makes each room. */
function Around({ p, mood, lite }: { p: Descent; mood: Mood; lite: boolean }) {
  const { plan } = p, { kind } = plan;
  const set = useMemo(() => {
    const ring = (n: number, r: number, y: number, k: number, from = 0) => Array.from({ length: n }, (_, i) => { const a = from + (i / n) * Math.PI * 2; return put(Math.sin(a) * r, y + (i % 3) * 0.5, Math.cos(a) * r, k); });
    // Other pagodas that hang in the night. In the rooms with walls the storeys below are under the mist.
    const towers = kind === 'bridges' || kind === 'dark' || kind === 'parade' ? [[-34, -48, 1.25], [38, -34, 1], [-44, 22, 0.9], [30, 50, 1.1]].flatMap(([x, z, k]) => [0, 1, 2, 3, 4].map((i) => put(x!, 16 - (i * 6.4 - i * i * 0.45) * k!, z!, [(10 - i * 1.5) * k!, (11 - i * 1.5) * k!, (10 - i * 1.5) * k!], x! * 0.1))) : [];
    const lanterns = kind === 'lanterns' ? ring(12, 13.6, 6.6, 1.35) : kind === 'twins' ? [-9.5, 9.5].flatMap((x) => [-9, 0, 9].map((z) => put(x * (z ? 1 : 1.2), 7.2, z, 1.5))) : kind === 'boss' ? ring(10, 13.2, 6.6, 1.35) : kind === 'bridges' ? plan.slabs.filter((s) => s.r).flatMap((s) => [put(s.x - s.r! * 0.85, 4.6, s.z, 1.15), put(s.x + s.r! * 0.85, 4.6, s.z, 1.15)]) : [];
    return {
      towers, lanterns,
      pillars: kind === 'dark' ? [] : plan.posts.map((o) => put(o.x, 0, o.z, [o.r / 0.5, o.h / 5, o.r / 0.5], o.x)),
      // Poles that hold the lanterns of the islands in the void.
      poles: kind === 'bridges' ? plan.slabs.filter((s) => s.r).flatMap((s) => [put(s.x - s.r! * 0.85, 0, s.z, [0.28, 0.94, 0.28]), put(s.x + s.r! * 0.85, 0, s.z, [0.28, 0.94, 0.28])]) : [],
      braziers: (plan.fires ?? []).map(([x, z]) => put(x, 0, z)),
      arches: kind === 'parade' ? [-13.2, -4.4, 4.4, 13.2].map((z) => put(0, 0, z)) : [],
    };
  }, [kind, plan]);
  const wall = useMemo(() => {
    if (!mood.walls) return null;
    return { shape: wallsShape(...wallSize(mood)), material: wallMaterial(mood, ...wallTones(mood), kind === 'boss' ? 2 + SEALS.indexOf(p.boss) : 0) };
  }, [mood, kind, p.boss]);
  // The heart of each lantern: the model hangs from its cord.
  const halos = useMemo(() => {
    const at = new THREE.Vector3(), k = new THREE.Vector3(), q = new THREE.Quaternion();
    const out = set.lanterns.map((m) => { m.decompose(at, q, k); return [at.x, at.y - 0.85 * k.y, at.z, 2.3 * k.y] as [number, number, number, number]; });
    for (const m of set.arches) { m.decompose(at, q, k); for (const s of [-4.4, 4.4]) out.push([at.x + s, 3.35, at.z, 2.4]); }
    if (kind === 'boss' && ROOM_OF[p.boss].halo) for (const [x, y, z, s] of ROOM_OF[p.boss].things[0]!.at) out.push([x, y + 0.6 * s, z, 1.5 * s]);
    return out;
  }, [set, kind, p.boss]);
  useEffect(() => () => {
    wall?.shape.dispose();
    wall?.material.dispose();
  }, [wall]);
  const angry = useRef(0);
  useEffect(() => onPit((e) => {
    if (e.k === 'word' && (e.what === 'rage' || e.what === 'rise') || e.k === 'phase') angry.current = 1;
    if (e.k === 'fire') isleSound('lit');
  }), []);
  useFrame(({ clock }, dt) => {
    angry.current = Math.max(0, angry.current - dt * 0.35);
    if (wall) {
      wall.material.uniforms.uTime!.value = clock.elapsedTime;
      wall.material.uniforms.uAngry!.value = angry.current;
    }
  });
  const fires = useMemo(() => (plan.fires ?? []).map(([x, z]) => [[x, z, 0.95], [x + 0.14, z + 0.1, 0.9], [x - 0.15, z + 0.05, 0.9]] as const), [plan]);
  return (
    <>
      {wall && <mesh geometry={wall.shape} material={wall.material} renderOrder={-2} />}
      {set.towers.length > 0 && <Many model="abissi/tier" at={set.towers} far />}
      {halos.length > 0 && <Halos at={halos} color={kind === 'parade' ? '#8fb4ff' : p.boss === 'bakeneko' && kind === 'boss' ? '#b89aff' : '#ffb05c'} />}
      {set.lanterns.length > 0 && <Many model="abissi/lantern" at={set.lanterns} sway={0.05} />}
      {set.pillars.length > 0 && <Many model="abissi/pillar" at={set.pillars} castShadow={!lite} />}
      {plan.posts.length > 3 && kind !== 'dark' && <Beams posts={plan.posts} square={kind === 'twins'} castShadow={!lite} />}
      {set.poles.length > 0 && <Many model="abissi/pillar" at={set.poles} castShadow={!lite} />}
      {set.braziers.length > 0 && <Many model="abissi/brazier-v2" at={set.braziers} castShadow={!lite} />}
      {set.arches.length > 0 && <Many model="abissi/arch" at={set.arches} castShadow={!lite} />}
      {fires.map((at, i) => <Flames key={i} at={at} size={1.1} power={() => (p.fires.has(i) ? 1 : 0)} />)}
      {kind === 'dark' && <Watchers p={p} />}
      {plan.goal && <Goal at={plan.goal} />}
      {kind === 'parade' && <Procession />}
    </>
  );
}

/** Cold flames that go by along the procession, on both sides, all night. */
function Procession() {
  const group = useRef<THREE.Group>(null);
  const spots = useMemo(() => Array.from({ length: 13 }, (_, i) => [0, i * 3.4 - 20, 0] as const), []);
  useFrame(({ clock }) => group.current?.children.forEach((g, i) => { g.position.z = ((clock.elapsedTime * 0.5) % 3.4) * (i ? 1 : -1); g.position.y = 1 + Math.sin(clock.elapsedTime + i) * 0.1; }));
  return <group ref={group}>{[-7.4, 7.4].map((x) => <group key={x} position={[x, 1, 0]}><Flames at={spots} size={0.8} power={() => 0.85} cold /></group>)}</group>;
}

const goalMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } }, vertexShader: 'varying vec2 vUvw; void main() { vUvw = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform float uTime; varying vec2 vUvw; void main() { float r = length(vUvw) * 2., a = atan(vUvw.x, vUvw.y); float arms = .5 + .5 * sin(a * 3. + r * 9. - uTime * 2.4); float ring = smoothstep(.06, .0, abs(r - .93)) + .6 * smoothstep(.03, .0, abs(r - .8 - .02 * sin(uTime * 2.))); vec3 c = mix(vec3(.30, .16, .9), vec3(.65, .95, 1.), arms * smoothstep(1., .3, r)); gl_FragColor = vec4(c + ring, max(ring, smoothstep(1., .85, r) * (.35 + .45 * arms))); }',
});
function Goal({ at }: { at: { x: number; z: number; r: number } }) {
  useFrame(({ clock }) => void (goalMaterial.uniforms.uTime!.value = clock.elapsedTime));
  return <mesh position={[at.x, 0.03, at.z]} rotation={[-Math.PI / 2, 0, 0]} material={goalMaterial} renderOrder={1}><planeGeometry args={[at.r * 2, at.r * 2]} /></mesh>;
}

function Motes({ p, mood, lite }: { p: Descent; mood: Mood; lite: boolean }) {
  const { shape, material } = useMemo(() => motesOf(mood, lite ? 90 : 240), [mood, lite]);
  useEffect(() => () => {
    shape.dispose();
    material.dispose();
  }, [shape, material]);
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  useFrame(({ clock }, dt) => {
    const u = material.uniforms, me = seats.get(p.v.who[p.me]?.handle ?? '');
    u.uTime!.value = clock.elapsedTime;
    u.uTall!.value = size.height * dpr;
    if (me) (u.uNear!.value as THREE.Vector3).set(me.x, 0, me.z);
    const g = p.gust && performance.now() < p.gust.until ? p.gust : null;
    if (g) (u.uGust!.value as THREE.Vector2).add(new THREE.Vector2(g.dx * g.force * 3 * dt, g.dz * g.force * 3 * dt));
  });
  return <points geometry={shape} material={material} frustumCulled={false} renderOrder={6} />;
}

/** The lantern of the dark room, on the boards or in somebody's hands. */
function Lamp({ p }: { p: Descent }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, dt) => {
    const m = mesh.current!, l = p.lamp;
    m.visible = !!l;
    if (!l) return;
    const w = l.by != null ? seats.get(p.v.who[l.by]?.handle ?? '') : null;
    if (w) {
      m.position.set(w.x + Math.sin(w.yaw) * 0.42 + Math.cos(w.yaw) * 0.2, w.y + 0.62 + Math.sin(clock.elapsedTime * 6) * 0.02, w.z + Math.cos(w.yaw) * 0.42 - Math.sin(w.yaw) * 0.2);
      m.rotation.z = Math.sin(clock.elapsedTime * 5) * 0.12;
    } else {
      m.position.lerp(new THREE.Vector3(l.x, 0.4 + Math.sin(clock.elapsedTime * 2) * 0.03, l.z), Math.min(1, dt * 12));
      m.rotation.set(0, clock.elapsedTime * 0.4, 0);
    }
  });
  return <mesh ref={mesh} geometry={sculpted('abissi/lamp-v2').near} material={isleMaterial()} scale={1.25} />;
}

const aimMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } }, vertexShader: 'varying vec2 vUvw; void main() { vUvw = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform float uTime; varying vec2 vUvw; void main() { float r = length(vUvw) * 2., a = atan(vUvw.x, vUvw.y) + uTime * .7; float w = fwidth(r) * 1.5; float ring = smoothstep(.05 + w, .05, abs(r - .86)) * step(.35, fract(a / 1.5708)); gl_FragColor = vec4(1., .95, .82, ring * .75); }',
});
/** Which foe the next blow goes to. */
function Aim({ p }: { p: Descent }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = mesh.current!, me = seats.get(p.v.who[p.me]?.handle ?? ''), on = me && p.v.who[p.me]?.state === 'up' && p.v.phase === 'play' ? nearest(p, me, 7) : null;
    m.visible = !!on;
    if (!on) return;
    aimMaterial.uniforms.uTime!.value = clock.elapsedTime;
    m.position.set(on.x, 0.025, on.z);
    m.scale.setScalar(on.r ? 3.4 : 1.7);
  });
  return <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={aimMaterial} renderOrder={1}><planeGeometry args={[1, 1]} /></mesh>;
}

// ---------------------------------------------------------------------------
// The players

const helpMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uLeft: { value: 1 } }, vertexShader: 'varying vec2 vUvw; void main() { vUvw = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform float uTime, uLeft; varying vec2 vUvw; void main() { float r = length(vUvw) * 2., a = atan(vUvw.x, vUvw.y) / 6.2831853 + .5; float w = fwidth(r) * 1.5; float ring = smoothstep(.045 + w, .045, abs(r - .93)); vec3 c = mix(vec3(1., .3, .25), vec3(.55, 1., .75), uLeft); float pulse = smoothstep(.1, .0, abs(r - fract(uTime * .7))) * .5; gl_FragColor = vec4(c, ring * mix(.22, 1., step(a, uLeft)) + (pulse + .12) * step(r, .93)); }',
});
function Heroes({ p, world, me }: { p: Descent; world: WorldSnapshot; me: string }) {
  const agents = useMemo(() => p.v.who.map((h) => stand(world, h)), [world, p.v.id]);
  return <>{p.v.who.map((h, i) => agents[i] && (h.state !== 'out' || walkers.has(h.handle)) && <Hero key={h.handle} p={p} i={i} agent={agents[i]!} own={h.handle === me} />)}</>;
}
function Hero({ p, i, agent, own }: { p: Descent; i: number; agent: AgentView; own: boolean }) {
  const target = useMemo(() => new THREE.Vector3(p.plan.start.x, 0, p.plan.start.z), [p.v.floor]);
  const help = useRef<THREE.Mesh>(null), material = useMemo(helpMaterial, []);
  useEffect(() => () => material.dispose(), [material]);
  const now = useRef(p);
  now.current = p;
  useFrame(({ clock }) => {
    const d = now.current, w = seats.get(agent.handle), m = help.current!, since = d.down.get(i);
    m.visible = since !== undefined && !!w && d.v.who[i]?.state === 'down';
    if (!m.visible) return;
    m.position.set(w!.x, 0.03, w!.z);
    material.uniforms.uTime!.value = clock.elapsedTime;
    material.uniforms.uLeft!.value = Math.max(0, 1 - (performance.now() - since!) / RULES.abyss.down.ms);
  });
  const h = p.v.who[i]!;
  return (
    <>
      <Character agent={agent} target={target} now={Date.now()} showLabel={!own} labelLift={0.2} />
      <mesh ref={help} rotation={[-Math.PI / 2, 0, 0]} scale={RULES.abyss.down.reach * 2} material={material} visible={false} renderOrder={1}><planeGeometry args={[1, 1]} /></mesh>
      {h.state === 'down' && !own && <Follow handle={agent.handle}><Html center zIndexRange={[4, 0]}><span className="pit-help">!</span></Html></Follow>}
    </>
  );
}
function Follow({ handle, children }: { handle: string; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = seats.get(handle);
    if (s) g.current?.position.set(s.x, s.y + 1.5, s.z);
  });
  return <group ref={g}>{children}</group>;
}
