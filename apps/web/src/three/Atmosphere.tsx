import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { TOWN_TIMEZONE, YOKAI, type RaidView, type SeasonTheme, type Weather } from '@towncoded/shared';
import { cloudParts, yokaiParts } from './models';
import { glowTexture } from './voxel';
import { Vox } from './Vox';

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
}

/** Background, fog and lights following the town clock and weather. */
export function Atmosphere({ hour, weather, season }: AtmosphereProps) {
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const flash = useRef(0);
  const n = nightAmount(hour);
  const sky = useMemo(() => skyColor(hour, weather), [hour, weather]);
  const fogDensity = weather?.kind === 'fog' ? 0.022 : weather?.kind === 'rain' || weather?.kind === 'storm' ? 0.012 : 0.006;

  useMemo(() => {
    scene.background = sky.clone();
    scene.fog = new THREE.FogExp2(sky.clone(), fogDensity);
  }, [scene, sky, fogDensity]);

  useFrame((_, dt) => {
    // Lightning during storms.
    if (weather?.kind === 'storm') {
      if (Math.random() < dt * 0.15) flash.current = 1;
      flash.current = Math.max(0, flash.current - dt * 3);
    } else flash.current = 0;
    if (hemi.current) hemi.current.intensity = 1.0 + (1 - n) * 0.25 + flash.current * 2.5;
  });

  // Sun (or moon) direction: rises in the east, sets in the west.
  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const sunPos: [number, number, number] = n < 0.95 ? [Math.cos(sunAngle) * 40, Math.max(8, Math.sin(sunAngle) * 45), 18] : [-20, 35, -25];
  const sunColor = n > 0.95 ? '#9fb4ff' : n > 0 ? '#ffc29a' : '#fff6e5';

  return (
    <>
      <hemisphereLight ref={hemi} args={[n > 0.5 ? '#8f9ee8' : '#dff3ff', season === 'yuki' ? '#cfd8e6' : n > 0.5 ? '#3d4a6b' : '#5f7d4a', 1.1]} />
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
    if (!p) return;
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

export function WeatherFx({ weather, season, night }: { weather: Weather | null; season: SeasonTheme; night: number }) {
  const kind = weather?.kind ?? 'clear';
  const area: [number, number, number] = [46, 26, 46];
  return (
    <group>
      {(kind === 'rain' || kind === 'storm') && <Particles count={kind === 'storm' ? 1600 : 1000} color="#a9c8ff" size={0.09} area={area} fall={18} opacity={0.6} />}
      {(kind === 'snow' || (season === 'yuki' && kind !== 'rain' && kind !== 'storm')) && <Particles count={700} color="#ffffff" size={0.16} area={area} fall={1.4} drift={0.8} />}
      {season === 'sakura' && kind !== 'rain' && kind !== 'storm' && <Particles count={260} color="#ffb7c5" size={0.16} area={area} fall={0.9} drift={1.4} />}
      {season === 'momiji' && kind !== 'rain' && kind !== 'storm' && <Particles count={200} color="#ff7a3d" size={0.17} area={area} fall={1.1} drift={1.6} />}
      {season === 'matsuri' && night > 0.5 && <Particles count={120} color="#fff08a" size={0.35} area={[40, 6, 40]} fall={0} drift={0.6} glow />}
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
  const def = YOKAI.find((y) => y.id === raid.yokai) ?? YOKAI[0];
  useFrame(() => {
    const t = performance.now() / 1000;
    if (ref.current) {
      ref.current.position.y = 13 + Math.sin(t * 0.7) * 1.2;
      ref.current.rotation.y = Math.sin(t * 0.3) * 0.35;
    }
  });
  if (raid.defeatedAt) return null;
  const pct = Math.max(0, 100 - Math.floor((raid.damage / raid.hp) * 100));
  return (
    <group ref={ref} position={[-6, 13, -30]}>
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
