import { Ceremony } from './Celebrations';
import { useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { TOWN_TIMEZONE, YOKAI, type RaidView, type SeasonTheme, type Weather } from '@towncoded/shared';
import { cloudParts, yokaiParts } from './models';
import { glowTexture } from './voxel';
import { Vox } from './Vox';
import type { PetAct } from './petMotion';
import { detailedGraphics } from './graphics';
import { DioramaRain } from './DioramaRain';
import { SeasonalDrift } from './SeasonalDrift';
import { useReducedMotion } from './useReducedMotion';
import { SkyDome } from './SkyDome';
import { skyLight } from './skyLight';
import { ISLAND_R } from './layout';

/** Hour of day (fractional) in the town's time zone. */
export function townHour(now: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TOWN_TIMEZONE, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(now));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h + m / 60;
}

/** 0 = full day, 1 = deep night, smooth around dawn (6-8) and dusk (18-20). */
export function nightAmount(hour: number): number {
  if (hour >= 8 && hour <= 18) return 0;
  if (hour >= 20 || hour <= 5) return 1;
  if (hour > 5 && hour < 8) return 1 - (hour - 5) / 3;
  return (hour - 18) / 2;
}

interface AtmosphereProps {
  hour: number;
  weather: Weather | null;
  /** The island is on show: shadows follow the camera. The preview of the home page keeps them still. */
  follow?: boolean;
  /** Something else draws the moon (the shadow game of the sky). */
  moonless?: boolean;
  /** How far the land goes from the middle. */
  reach?: number;
  season: SeasonTheme;
}

const SHADOW_AWAY = 60;
const facing = new THREE.Vector3();
const middle = new THREE.Vector3();
const across = new THREE.Vector3();
const along = new THREE.Vector3();

/** Sky, fog and lights following the town clock and weather. The numbers are in skyLight.ts. */
export function Atmosphere({ hour, weather, season, follow = false, moonless = false, reach = ISLAND_R }: AtmosphereProps) {
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const still = useReducedMotion();
  const flash = useRef(0);
  const lightning = useRef(0);
  const ready = useRef(false);
  const n = nightAmount(hour);
  const kind = weather?.kind;
  const light = useMemo(() => {
    const now = skyLight(hour, kind ? { kind } : null);
    // Snow on the ground throws light back up.
    if (season === 'yuki' || kind === 'snow') now.below.lerp(new THREE.Color('#c9d6ee').multiplyScalar(1 - n * .55), .7);
    return now;
  }, [hour, kind, season, n]);
  // A bigger island is seen from further away: the air must not hide it.
  const fogDensity = (kind === 'fog' ? 0.022 : kind === 'rain' || kind === 'storm' ? 0.012 : 0.0052) * Math.min(1, ISLAND_R / reach);

  useMemo(() => {
    scene.background = null;
    scene.fog = new THREE.FogExp2(light.low.clone().lerp(light.horizon, .5), fogDensity);
    // Only the density needs a new fog: its colour is blended below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, fogDensity]);

  useFrame(({ camera }, dt) => {
    const key = sun.current, sky = hemi.current, soft = fill.current;
    if (!key || !sky || !soft) return;
    const blend = still || !ready.current ? 1 : 1 - Math.exp(-3 * dt);
    ready.current = true;
    if (scene.fog instanceof THREE.FogExp2) scene.fog.color.lerp(fogColor.copy(light.low).lerp(light.horizon, .5), blend);
    // Lightning during storms.
    if (!still && kind === 'storm') {
      if (Math.random() < dt * 0.15) flash.current = 1;
      flash.current = Math.max(0, flash.current - dt * 3);
    } else flash.current = 0;
    sky.color.lerp(light.above, blend);
    sky.groundColor.lerp(light.below, blend);
    sky.intensity = THREE.MathUtils.lerp(sky.intensity - lightning.current, light.ambient, blend);
    lightning.current = flash.current * 2.5;
    sky.intensity += lightning.current;
    key.color.lerp(light.key, blend);
    key.intensity = THREE.MathUtils.lerp(key.intensity, light.keyPower, blend);
    soft.color.lerp(light.fill, blend);
    soft.intensity = THREE.MathUtils.lerp(soft.intensity, light.fillPower, blend);
    soft.position.set(-light.keyAt.x, light.keyAt.y * .5 + 8, -light.keyAt.z);

    // The picture of the shadows covers what the camera looks at: close up it is small, so the edges are clean.
    facing.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    let half = Math.max(26, reach + 3);
    middle.set(0, 0, 0);
    if (follow) {
      const away = facing.y < -.05 ? Math.min(60, camera.position.y / -facing.y) : 60;
      const near = Math.min(away, 13);
      if (away < 34 || camera.position.length() < 24) {
        half = away < 16 || camera.position.y < 5 ? 12.5 : 20;
        middle.copy(camera.position).addScaledVector(facing, Math.max(near, Math.min(away, half * .9))).setY(0);
      }
    }
    // Moves in steps of one texel, or the edges of the shadows would swim.
    const length = light.keyAt.length();
    const texel = (half * 2) / key.shadow.mapSize.x;
    along.copy(light.keyAt).divideScalar(length);
    across.set(along.z, 0, -along.x).normalize();
    facing.crossVectors(along, across);
    const u = Math.round(middle.dot(across) / texel) * texel, v = Math.round(middle.dot(facing) / texel) * texel;
    target.position.copy(across).multiplyScalar(u).addScaledVector(facing, v).addScaledVector(along, middle.dot(along));
    target.updateMatrixWorld();
    key.position.copy(target.position).addScaledVector(along, SHADOW_AWAY);
    const lens = key.shadow.camera;
    if (lens.right !== half) {
      lens.left = lens.bottom = -half;
      lens.right = lens.top = half;
      lens.updateProjectionMatrix();
    }
  }, -1);

  return (
    <>
      <SkyDome light={light} night={n} still={still} moonless={moonless} />
      {/* The number of lights never changes: a new one would rebuild every material of the island. */}
      <hemisphereLight ref={hemi} />
      <directionalLight name="Luce di riempimento" ref={fill} />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
        shadow-radius={2.2}
      />
      {n > 0.5 && <Stars radius={120} depth={40} count={2500} factor={4} saturation={0.3} fade speed={still ? 0 : 0.6} />}
    </>
  );
}
const fogColor = new THREE.Color();

// ---------------------------------------------------------------------------
// Particles: rain, snow, sakura petals, fireflies, autumn leaves.

interface ParticleProps {
  count: number;
  color: string;
  size: number;
  area: [number, number, number];
  fall: number;
  drift?: number;
  glow?: boolean;
  opacity?: number;
}

function Particles({ count, color, size, area, fall, drift = 0, glow, opacity = 0.9 }: ParticleProps) {
  const ref = useRef<THREE.Points>(null);
  const reduced = useReducedMotion();
  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * area[0];
      positions[i * 3 + 1] = Math.random() * area[1];
      positions[i * 3 + 2] = (Math.random() - 0.5) * area[2];
      seeds[i] = Math.random() * 100;
    }
    return { positions, seeds };
  }, [count, area]);

  useFrame((_, dtRaw) => {
    const p = ref.current;
    if (!p || reduced) return;
    const dt = Math.min(dtRaw, 0.1);
    const arr = p.geometry.attributes.position!.array as Float32Array;
    const t = performance.now() / 1000;
    for (let i = 0; i < count; i++) {
      const s = seeds[i]!;
      arr[i * 3 + 1]! -= fall * dt * (0.7 + (s % 1) * 0.6);
      if (drift) {
        arr[i * 3]! += Math.sin(t * 0.8 + s) * drift * dt;
        arr[i * 3 + 2]! += Math.cos(t * 0.6 + s) * drift * dt;
      }
      if (fall === 0) arr[i * 3 + 1] = (area[1] / 2) * (0.5 + 0.5 * Math.sin(t * 0.4 + s)) + 0.5;
      if (arr[i * 3 + 1]! < -2) {
        arr[i * 3 + 1] = area[1];
        arr[i * 3] = (Math.random() - 0.5) * area[0];
        arr[i * 3 + 2] = (Math.random() - 0.5) * area[2];
      }
    }
    p.geometry.attributes.position!.needsUpdate = true;
  });

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={size}
        sizeAttenuation
        transparent
        opacity={opacity}
        depthWrite={false}
        map={glow ? glowTexture() : null}
        blending={glow ? THREE.AdditiveBlending : THREE.NormalBlending}
      />
    </points>
  );
}

const WEATHER_AREA: [number, number, number] = [46, 26, 46];
const FIREFLY_AREA: [number, number, number] = [40, 6, 40];

function RainStreaks({ storm, windSpeed }: { storm: boolean; windSpeed: number }) {
  const ref = useRef<THREE.LineSegments>(null);
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const count = storm ? 1050 : 720;
  const fallSpeed = storm ? 26 : 19;
  const drift = 2 + THREE.MathUtils.clamp(windSpeed / 5, 0, 10) + (storm ? 3 : 0);
  const { positions, lengths } = useMemo(() => {
    const positions = new Float32Array(count * 6);
    const lengths = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const offset = i * 6;
      const x = (Math.random() - .5) * WEATHER_AREA[0];
      const y = Math.random() * WEATHER_AREA[1];
      const z = (Math.random() - .5) * WEATHER_AREA[2];
      const length = (storm ? .48 : .35) + Math.random() * .35;
      lengths[i] = length;
      positions.set([x, y, z, x - length * drift / fallSpeed, y + length, z], offset);
    }
    return { positions, lengths };
  }, [count, drift, fallSpeed, storm]);

  useFrame((_, delta) => {
    if (!ref.current || reducedMotion.matches) return;
    const dt = Math.min(delta, .065);
    const halfWidth = WEATHER_AREA[0] / 2;
    for (let i = 0; i < count; i++) {
      const offset = i * 6;
      const length = lengths[i]!;
      let x = positions[offset]! + drift * dt;
      let y = positions[offset + 1]! - fallSpeed * dt * (.82 + length * .36);
      if (x > halfWidth) x -= WEATHER_AREA[0];
      if (y < -2) y += WEATHER_AREA[1] + 2;
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 3] = x - length * drift / fallSpeed;
      positions[offset + 4] = y + length;
    }
    ref.current.geometry.attributes.position!.needsUpdate = true;
  });

  return (
    <lineSegments ref={ref} name="Weather rain streaks" frustumCulled={false} raycast={() => {}}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} usage={THREE.DynamicDrawUsage} />
      </bufferGeometry>
      <lineBasicMaterial color="#c1e0ff" transparent opacity={storm ? .46 : .32} depthWrite={false} />
    </lineSegments>
  );
}

export function WeatherFx({ weather, season, night, reach, compact }: {
  weather: Weather | null; season: SeasonTheme; night: number; reach: number; compact: boolean;
}) {
  const kind = weather?.kind ?? 'clear';
  const wet = kind === 'rain' || kind === 'storm';
  const snow = kind === 'snow' || (season === 'yuki' && !wet);
  const wind = weather?.windSpeed ?? 0;
  const seasonal = snow ? 'snow' : wet ? null : season === 'sakura' ? 'petals' : season === 'momiji' ? 'leaves'
    : season === 'matsuri' && night > .5 ? 'fireflies' : null;
  return (
    <group>
      {wet && (detailedGraphics
        ? <DioramaRain storm={kind === 'storm'} windSpeed={wind} reach={reach} night={night} />
        : <RainStreaks storm={kind === 'storm'} windSpeed={wind} />)}
      {detailedGraphics ? seasonal && <SeasonalDrift kind={seasonal} reach={reach} compact={compact} night={night} wind={wind} /> : <>
        {seasonal === 'snow' && <Particles count={700} color="#fff" size={.16} area={WEATHER_AREA} fall={1.4} drift={.8} />}
        {seasonal === 'petals' && <Particles count={260} color="#ffb7c5" size={.16} area={WEATHER_AREA} fall={.9} drift={1.4} />}
        {seasonal === 'leaves' && <Particles count={200} color="#ff7a3d" size={.17} area={WEATHER_AREA} fall={1.1} drift={1.6} />}
        {seasonal === 'fireflies' && <Particles count={120} color="#fff08a" size={.35} area={FIREFLY_AREA} fall={0} drift={.6} glow />}
      </>}
    </group>
  );
}

// ---------------------------------------------------------------------------

export function Clouds({ count = 9, seed = 'sky' }: { count?: number; seed?: string }) {
  const ref = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        r: 28 + ((i * 37) % 30),
        a: (i / count) * Math.PI * 2,
        y: -10 + ((i * 53) % 24),
        s: 0.8 + ((i * 17) % 10) / 10,
        speed: 0.004 + ((i * 7) % 5) * 0.0015,
      })),
    [count],
  );
  useFrame(() => {
    const t = performance.now() / 1000;
    ref.current?.children.forEach((c, i) => {
      const k = clouds[i]!;
      const a = k.a + t * k.speed;
      c.position.set(Math.cos(a) * k.r, k.y, Math.sin(a) * k.r);
    });
  });
  return (
    <group ref={ref}>
      {clouds.map((c, i) => (
        <Vox key={i} model={`cloud:${seed}:${i % 4}`} parts={() => cloudParts(`${seed}${i % 4}`)} scale={c.s * 1.6} castShadow={false} receiveShadow={false} />
      ))}
    </group>
  );
}

/** It stays in the sky: the tengu keeps his wings open. */
const aloft: RefObject<PetAct> = { current: { air: true } };

export function Yokai({ raid, lang, showLabel }: { raid: RaidView; lang: 'en' | 'it'; showLabel: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const calm = useReducedMotion();
  const arrival = useRef(0);
  const def = YOKAI.find((y) => y.id === raid.yokai) ?? YOKAI[0];
  useFrame((_, dt) => {
    const t = performance.now() / 1000;
    if (ref.current && !calm) {
      const descent = Math.max(0, 1 - (arrival.current += Math.min(.12, dt)) / 2);
      ref.current.position.y = 13 + Math.sin(t * 0.7) * 1.2 + 9 * descent ** 3;
      ref.current.rotation.y = Math.sin(t * 0.3) * 0.35;
    }
  });
  if (raid.defeatedAt) return null;
  const pct = Math.max(0, 100 - Math.floor((raid.damage / raid.hp) * 100));
  return (
    <group ref={ref} position={[-6, 13, -30]}>
      {!calm && <Ceremony kind="portal" color={def.color} />}
      <Vox model={`yokai:${def.id}`} parts={() => yokaiParts(def.id, def.color)} scale={2.2} castShadow={false} act={aloft} />
      {showLabel && (
        <Html position={[0, 6.5, 0]} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
          <div className="label3d" style={{ transform: 'none' }}>
            <span className="tag" style={{ background: 'rgba(120,10,40,.85)' }}>
              👹 {def.name[lang]} · {pct}%
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Festivals: lantern strings around the plaza and fireworks after dark.

const LANTERN_COLORS = ['#ff6b6b', '#ffd166', '#ff9f1c', '#f72585', '#ffffff'];

export function FestivalFx({ night }: { night: number }) {
  const lanterns = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2;
        const sag = Math.abs(Math.sin(i * 0.5)) * 0.5;
        return { x: Math.cos(a) * 6.6, z: Math.sin(a) * 6.6, y: 3.2 - sag, c: LANTERN_COLORS[i % LANTERN_COLORS.length]! };
      }),
    [],
  );
  return (
    <group>
      {lanterns.map((l, i) => (
        <group key={i} position={[l.x, l.y, l.z]}>
          <mesh>
            <boxGeometry args={[0.28, 0.36, 0.28]} />
            <meshBasicMaterial color={l.c} toneMapped={false} />
          </mesh>
          {night > 0.3 && (
            <sprite scale={[1.1, 1.1, 1]}>
              <spriteMaterial map={glowTexture()} color={l.c} transparent opacity={0.55 * night} depthWrite={false} blending={THREE.AdditiveBlending} />
            </sprite>
          )}
        </group>
      ))}
      {night > 0.5 && <Fireworks />}
    </group>
  );
}

const BURSTS = 5;
const SPARKS = 70;

function Fireworks() {
  const ref = useRef<THREE.Points>(null);
  const state = useMemo(() => {
    const positions = new Float32Array(BURSTS * SPARKS * 3);
    const colors = new Float32Array(BURSTS * SPARKS * 3);
    const vel = new Float32Array(BURSTS * SPARKS * 3);
    const bursts = Array.from({ length: BURSTS }, (_, b) => ({ born: -10 - b, x: 0, y: 0, z: 0 }));
    return { positions, colors, vel, bursts };
  }, []);

  useFrame(() => {
    const p = ref.current;
    if (!p) return;
    const t = performance.now() / 1000;
    const { positions, colors, vel, bursts } = state;
    const color = new THREE.Color();
    bursts.forEach((b, bi) => {
      let age = t - b.born;
      if (age > 2.2 + bi * 0.3) {
        // Launch a new burst somewhere above the island.
        b.born = t;
        age = 0;
        b.x = (Math.random() - 0.5) * 30;
        b.y = 14 + Math.random() * 8;
        b.z = (Math.random() - 0.5) * 30;
        color.set(LANTERN_COLORS[Math.floor(Math.random() * LANTERN_COLORS.length)]!);
        for (let i = 0; i < SPARKS; i++) {
          const k = (bi * SPARKS + i) * 3;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(2 * Math.random() - 1);
          const sp = 3 + Math.random() * 2;
          vel[k] = Math.sin(ph) * Math.cos(th) * sp;
          vel[k + 1] = Math.cos(ph) * sp;
          vel[k + 2] = Math.sin(ph) * Math.sin(th) * sp;
          colors[k] = color.r;
          colors[k + 1] = color.g;
          colors[k + 2] = color.b;
        }
      }
      const fade = Math.max(0, 1 - age / 1.8);
      for (let i = 0; i < SPARKS; i++) {
        const k = (bi * SPARKS + i) * 3;
        positions[k] = b.x + vel[k]! * age;
        positions[k + 1] = b.y + vel[k + 1]! * age - 1.6 * age * age;
        positions[k + 2] = b.z + vel[k + 2]! * age;
        if (fade <= 0) positions[k + 1] = -999;
      }
    });
    p.geometry.attributes.position!.needsUpdate = true;
    p.geometry.attributes.color!.needsUpdate = true;
  });

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[state.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[state.colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.5} vertexColors transparent depthWrite={false} map={glowTexture()} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}
