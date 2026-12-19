import { Ceremony } from './Celebrations';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { TOWN_TIMEZONE, YOKAI, type RaidView, type SeasonTheme, type Weather } from '@towncoded/shared';
import { cloudParts, yokaiParts } from './models';
import { glowTexture } from './voxel';
import { Vox } from './Vox';
import { detailedGraphics } from './graphics';
import { DioramaRain } from './DioramaRain';
import { SeasonalDrift } from './SeasonalDrift';
import { useReducedMotion } from './useReducedMotion';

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

const SKY = {
  day: new THREE.Color('#8fd3ff'),
  dusk: new THREE.Color('#ff9e7a'),
  night: new THREE.Color('#0d1030'),
  storm: new THREE.Color('#5d6475'),
};

const SKY_VERTEX = `
  varying vec3 direction;
  void main() {
    direction = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = `
  uniform vec3 horizon;
  uniform vec3 zenith;
  uniform vec3 cloudSea;
  varying vec3 direction;
  void main() {
    float altitude = normalize(direction).y;
    vec3 color = mix(horizon, zenith, smoothstep(-0.04, 0.72, altitude));
    color = mix(color, cloudSea, smoothstep(0.0, 0.7, -altitude));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function skyColor(hour: number, weather: Weather | null): THREE.Color {
  const n = nightAmount(hour);
  const c = new THREE.Color();
  const twilight = 1 - Math.abs(n - 0.5) * 2;
  c.copy(SKY.day).lerp(SKY.night, n);
  if (n > 0 && n < 1) c.lerp(SKY.dusk, twilight * 0.55);
  if (weather && (weather.kind === 'rain' || weather.kind === 'storm' || weather.kind === 'fog' || weather.kind === 'cloudy')) {
    c.lerp(SKY.storm, weather.kind === 'cloudy' ? 0.25 : 0.5);
  }
  return c;
}

interface AtmosphereProps {
  hour: number;
  weather: Weather | null;
  season: SeasonTheme;
  transparent?: boolean;
}

/** Background, fog and lights following the town clock and weather. */
export function Atmosphere({ hour, weather, season, transparent = false }: AtmosphereProps) {
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const still=useReducedMotion();
  const flash = useRef(0);
  const n = nightAmount(hour);
  const sky = useMemo(() => skyColor(hour, weather), [hour, weather]);
  const palette = useMemo(() => {
    const twilight = Math.sin(n * Math.PI);
    const muted = weather?.kind === 'storm' || weather?.kind === 'rain' || weather?.kind === 'fog';
    const horizon = new THREE.Color('#e3f5ff').lerp(new THREE.Color('#353560'), n);
    horizon.lerp(new THREE.Color('#ffbc9c'), twilight * 0.84);
    const zenith = new THREE.Color('#5b9cf0').lerp(new THREE.Color('#080f29'), n);
    const cloudSea = new THREE.Color('#acc8e8').lerp(new THREE.Color('#141c3d'), n);
    cloudSea.lerp(new THREE.Color('#9d89c3'), twilight * 0.68);
    for (const color of [horizon, zenith, cloudSea]) {
      color.lerp(sky, muted ? 0.7 : weather?.kind === 'cloudy' ? 0.32 : 0);
    }
    return { horizon: { value: horizon }, zenith: { value: zenith }, cloudSea: { value: cloudSea } };
  }, [n, sky, weather?.kind]);
  const shownSky = useRef<null | typeof palette>(null);
  const current = shownSky.current ??= {
    horizon:{value:palette.horizon.value.clone()},zenith:{value:palette.zenith.value.clone()},cloudSea:{value:palette.cloudSea.value.clone()},
  };
  const fogDensity = weather?.kind === 'fog' ? 0.022 : weather?.kind === 'rain' || weather?.kind === 'storm' ? 0.012 : 0.006;

  useMemo(() => {
    scene.background = transparent ? null : sky.clone();
    scene.fog = new THREE.FogExp2(transparent ? sky : palette.horizon.value, fogDensity);
  }, [scene, sky, palette, fogDensity, transparent]);

  useFrame((_, dt) => {
    const blend=still?1:1-Math.exp(-3*dt);
    for(const k of ['horizon','zenith','cloudSea'] as const)
      current[k].value.lerp(palette[k].value,blend);
    if(scene.fog instanceof THREE.FogExp2 && !transparent) scene.fog.color.copy(current.horizon.value);
    // Lightning during storms.
    if (!still && weather?.kind === 'storm') {
      if (Math.random() < dt * 0.15) flash.current = 1;
      flash.current = Math.max(0, flash.current - dt * 3);
    } else flash.current = 0;
    if (hemi.current) hemi.current.intensity = 1.0 + (1 - n) * 0.25 + flash.current * 2.5;
  });

  // Sun (or moon) direction: rises in the east, sets in the west.
  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const sunPos: [number, number, number] = n < 0.95 ? [Math.cos(sunAngle) * 40, Math.max(8, Math.sin(sunAngle) * 45), 18] : [-20, 35, -25];
  const sunColor = new THREE.Color('#fff6e5').lerp(new THREE.Color('#ffc29a'),Math.sin(n*Math.PI))
    .lerp(new THREE.Color('#9fb4ff'),THREE.MathUtils.smoothstep(n,.55,1));

  return (
    <>
      {!transparent && <mesh renderOrder={-100} raycast={() => {}}>
        <sphereGeometry args={[250, 24, 16]} />
        <shaderMaterial
          uniforms={current}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>}
      <hemisphereLight ref={hemi} args={[n > 0.5 ? '#8f9ee8' : '#dff3ff', season === 'yuki' ? '#cfd8e6' : n > 0.5 ? '#3d4a6b' : '#5f7d4a', 1.1]} />
      {transparent && n > .35 && (
        <directionalLight name="Moonlight fill" position={[29, 17, 36]} color="#c5dbff"
          intensity={THREE.MathUtils.smoothstep(n, .35, .95) * .54} />
      )}
      <directionalLight
        ref={sun}
        position={sunPos}
        intensity={n > 0.95 ? 0.9 : 1.6 * (1 - n * 0.5)}
        color={sunColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0008}
      />
      {n > 0.5 && <Stars radius={120} depth={40} count={2500} factor={4} saturation={0.3} fade speed={0.6} />}
    </>
  );
}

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
      <Vox model={`yokai:${def.id}`} parts={() => yokaiParts(def.id, def.color)} scale={2.2} castShadow={false} />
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
