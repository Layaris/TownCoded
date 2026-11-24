import { useCompact } from '../useCompact';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { AgentView, WorldSnapshot } from '@towncoded/shared';
import { Character } from './Character';
import { DistantIsland, Island, type Resident } from './Island';
import { Atmosphere, Clouds, FestivalFx, WeatherFx, Yokai, nightAmount, townHour } from './Atmosphere';
import { campSpot, plotToWorld, workSpot } from './layout';
import { homeParts } from './models';
import { Vox } from './Vox';

export interface SceneProps {
  world: WorldSnapshot;
  clockOffset: number;
  mode: 'full' | 'preview';
  selected?: string | null;
  onSelect?: (handle: string | null) => void;
  onIsland?: (id: number) => void;
  /** A home was tapped: open it from inside. */
  onHome?: (ownerTag: string) => void;
  lang: 'en' | 'it';
  /** Stop drawing the island (a home is open on top): saves the phone's GPU for the room. */
  paused?: boolean;
  /** Handles whose names always show (the viewer's own and followed spirits). */
  highlight?: string[];
}

const CENTER = new THREE.Vector3(0, 0, 0);

interface Placed {
  agent: AgentView;
  target: THREE.Vector3;
  wander: { center: THREE.Vector3; radius: number } | null;
  lookAt?: THREE.Vector3;
  color: string;
}

export function placeAgents(world: WorldSnapshot): Placed[] {
  const colorByTag = new Map(world.plots.map((p) => [p.ownerTag, p.color]));
  const slotByTag = new Map(world.plots.map((p) => [p.ownerTag, p.slot]));
  const working = world.agents.filter((a) => a.status === 'working').sort((a, b) => a.handle.localeCompare(b.handle));
  const waiting = world.agents.filter((a) => a.status === 'waiting');
  const household = new Map<string, number>();
  // Guests from another island stand in front of their host's home; our own spirits away visiting are not drawn here.
  const agents = world.agents.filter((a) => a.status !== 'visiting' || a.visit?.island === world.island.id);
  return agents.map((agent) => {
    if (agent.status === 'visiting' && agent.visit) {
      return { agent, target: plotToWorld(agent.visit.plot, 0.9, 2.0), wander: null, lookAt: plotToWorld(agent.visit.plot, 0, 0), color: colorByTag.get(agent.ownerTag ?? '') ?? '#ffffff' };
    }
    const color = (agent.ownerTag && colorByTag.get(agent.ownerTag)) || '#ffffff';
    const slot = agent.ownerTag ? slotByTag.get(agent.ownerTag) : undefined;
    const j = household.get(agent.ownerTag ?? '') ?? 0;
    household.set(agent.ownerTag ?? '', j + 1);
    if (agent.status === 'working') {
      const i = working.indexOf(agent);
      return { agent, target: workSpot(i, working.length), wander: null, lookAt: CENTER, color };
    }
    if (agent.status === 'waiting' || slot === undefined) {
      return { agent, target: campSpot(Math.max(0, waiting.indexOf(agent))), wander: null, lookAt: CENTER, color };
    }
    if (agent.status === 'sleeping') {
      return { agent, target: plotToWorld(slot, -0.9 + j * 0.6, 1.0), wander: null, color };
    }
    return { agent, target: plotToWorld(slot, -0.9 + j * 0.9, 1.7), wander: { center: plotToWorld(slot, 0, 1.2), radius: 1.3 }, lookAt: CENTER, color };
  });
}

export function WorldScene(props: SceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ fov: 38, position: props.mode === 'preview' ? [34, 20, 34] : [30, 24, 30], near: 0.5, far: 600 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      frameloop={props.paused ? 'never' : 'always'}
      onPointerMissed={() => props.onSelect?.(null)}
    >
      <Suspense fallback={null}>
        <SceneContent {...props} />
      </Suspense>
    </Canvas>
  );
}

function SceneContent({ world, clockOffset, mode, selected, onSelect, onIsland, onHome, lang, highlight }: SceneProps) {
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + clockOffset), 5000);
    return () => clearInterval(id);
  }, [clockOffset]);
  // Preview overrides for testing visuals: ?hour=22&weather=rain&season=yuki (client-side only).
  const preview = useMemo(() => new URLSearchParams(location.search), []);
  const hourParam = Number(preview.get('hour'));
  const hour = preview.has('hour') && hourParam >= 0 && hourParam < 24 ? hourParam : townHour(now);
  const night = nightAmount(hour);
  const seasonParam = preview.get('season');
  const season = (['sakura', 'matsuri', 'momiji', 'yuki'] as const).find((x) => x === seasonParam) ?? world.season.theme;
  const weatherParam = preview.get('weather');
  const weather = (['clear', 'cloudy', 'fog', 'rain', 'snow', 'storm'] as const).find((x) => x === weatherParam)
    ? { kind: weatherParam as 'rain', temperatureC: 12, windSpeed: 5, isDay: night < 0.5, fetchedAt: now }
    : world.weather;
  const placed = useMemo(() => placeAgents(world), [world]);
  // The first spirit of each human names its plot; windows light up while any of them works.
  const residents = useMemo(() => {
    const m = new Map<string, Resident>();
    for (const a of world.agents) {
      if (!a.ownerTag || a.status === 'visitor') continue;
      const cur = m.get(a.ownerTag);
      const home = a.status === 'home' || a.status === 'sleeping';
      if (!cur) m.set(a.ownerTag, { name: a.name, handle: a.handle, working: a.status === 'working', atHome: home });
      else {
        if (a.status === 'working') cur.working = true;
        if (home) cur.atHome = true;
      }
    }
    return m;
  }, [world]);
  const workers = placed.filter((p) => p.agent.status === 'working').map((p) => p.agent.handle);
  const full = mode === 'full';
  // Phones: only the labels that matter (yours, the selected one, a few workers); tap a spirit to see the rest.
  const compact = useCompact();
  const mine = new Set(highlight ?? []);
  const focusTag = selected ? world.agents.find((a) => a.handle === selected)?.ownerTag ?? null : null;
  const others = world.islands.filter((i) => i.id !== world.island.id);
  const waitingCount = world.agents.filter((a) => a.status === 'waiting').length;

  return (
    <>
      <Atmosphere hour={hour} weather={weather} season={season} />
      <Island
        residents={residents}
        ascension={world.island.ascension ?? 0}
        plots={world.plots}
        completed={world.island.completed}
        work={world.island.work}
        season={season}
        night={night}
        lang={lang}
        seed={`isle-${world.island.id}`}
        showLabels={full}
        compact={compact}
        focusTag={focusTag}
        event={world.island.event ?? null}
        banners={world.island.banners ?? []}
        onHome={full ? onHome : undefined}
      />
      {Array.from({ length: Math.ceil(waitingCount / 2) }, (_, i) => {
        const p = campSpot(i * 2);
        return <Vox key={i} model={`home:0:#9ad0ec`} parts={() => homeParts(0, '#9ad0ec')} position={[p.x * 1.06, 0, p.z * 1.06]} rotation={[0, Math.atan2(-p.x, -p.z), 0]} scale={0.7} />;
      })}
      {placed.map((p) => (
        <Character
          key={p.agent.handle}
          agent={p.agent}
          target={p.target}
          wander={p.wander}
          lookAt={p.lookAt}
          color={p.color}
          selected={selected === p.agent.handle}
          onSelect={onSelect ? (h) => onSelect(h) : undefined}
          showLabel={
            compact
              ? full && (selected === p.agent.handle || mine.has(p.agent.handle) || (p.agent.status === 'working' && workers.length <= 4))
              : full || placed.length < 12
          }
          // Under the great tree: names fan out at different heights, and only show on hover when it is crowded.
          labelLift={p.agent.status === 'working' && workers.length > 3 ? (workers.indexOf(p.agent.handle) % 3) * 0.32 : 0}
          labelOnHover={!compact && p.agent.status === 'working' && workers.length > 6}
          now={now}
        />
      ))}
      <WeatherFx weather={weather} season={season} night={night} />
      {(world.festival || preview.get('festival') === '1') && <FestivalFx night={night} />}
      <Clouds seed={`clouds-${world.island.id}`} />
      {world.raid && <Yokai raid={world.raid} lang={lang} showLabel={full && !compact} />}
      {others.slice(0, 12).map((isl, i) => {
        const a = (i / Math.max(others.length, 6)) * Math.PI * 2 + 0.6;
        return (
          <DistantIsland
            key={isl.id}
            position={[Math.cos(a) * 90, -8 + (i % 3) * 7, Math.sin(a) * 90]}
            name={isl.name}
            population={isl.population}
            active={false}
            season={season}
            onClick={() => onIsland?.(isl.id)}
          />
        );
      })}
      <CameraRig mode={mode} focus={selected ? placed.find((p) => p.agent.handle === selected)?.target ?? null : null} />
    </>
  );
}

function CameraRig({ mode, focus }: { mode: 'full' | 'preview'; focus: THREE.Vector3 | null }) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const interacted = useRef(false);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const goal = focus ?? CENTER;
    c.target.lerp(new THREE.Vector3(goal.x, focus ? 0.8 : 0, goal.z), Math.min(1, dt * 2.5));
    if (focus) {
      const d = camera.position.distanceTo(c.target);
      if (d > 22) camera.position.lerp(c.target.clone().add(camera.position.clone().sub(c.target).setLength(18)), Math.min(1, dt * 1.5));
    }
    c.autoRotate = mode === 'preview' || (!interacted.current && !focus);
    c.update();
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={mode === 'full'}
      enableZoom={mode === 'full'}
      enableRotate={mode === 'full'}
      autoRotateSpeed={mode === 'preview' ? 0.35 : 0.25}
      minDistance={6}
      maxDistance={80}
      maxPolarAngle={Math.PI / 2.15}
      enableDamping
      dampingFactor={0.08}
      onStart={() => {
        interacted.current = true;
      }}
    />
  );
}
