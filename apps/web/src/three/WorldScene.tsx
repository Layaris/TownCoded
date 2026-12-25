import { IslandDragon } from './IslandDragon';
import { SkyRig, type SkyRef } from './SkyRig';
import { PhotoCapture, type Pose, type WorldShutter } from './PhotoCapture';
import { WalkRig, WatchRig, type WalkSetup } from './WalkRig';
import { FightFx } from './FightFx';
import { PlaygroundFx, type TossKind } from './PlaygroundFx';
import { Prints } from './Prints';
import { SkyCourse } from './SkyCourse';
import { CourseFx } from './CourseFx';
import { coverOf } from './skyShapes';
import { TogetherFx } from './TogetherFx';
import { ShoreFx } from './ShoreFx';
import { PetsAlong } from './PetsAlong';
import { CraneFx } from './CraneFx';
import { Statue } from './Statue';
import { useWalkers } from './walkers';
import { useIndoors } from './indoors';
import { isGuest, useGuests } from './guests';
import { strings } from '../i18n';
import { recordFrame } from '../renderStats';
import { QuarterGardens } from './QuarterGardens';
import { WaterWeather } from './IslandFalls';
import { seats } from './VillageFair';
import { HomeSpirits } from './PetDetails';
import { CoastalFlock } from './CoastalFlock';
import { useCompact } from '../useCompact';
import { sameProps } from './steady';
import { warmed } from './warm';
import { Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { landOf, type AgentView, type SeasonTheme, type Weather, type WorldSnapshot } from '@towncoded/shared';
import { Character, penned } from './Character';
import { hasStable } from './Stable';
import { DistantIsland, Island, type Resident } from './Island';
import { Atmosphere, Clouds, WeatherFx, Yokai, nightAmount } from './Atmosphere';
import { previewHour, previewWeatherKind, skyHour, type TimeMode } from '../viewerSky';
import { Ceremony } from './Celebrations';
import { FestivalFx } from './Festival';
import { Fireworks } from './Fireworks';
import { play } from '../sfx';
import { Lanterns, Rainbow, SkyFerry } from './SpecialNights';
import { FAIR_Z, MEMORY_STONE, ISLAND_R, RINGS, ringSpot, WORK_PLACES, campSpot, islandReach, plotPlacement, plotToWorld, workSpot } from './layout';
import { homeParts } from './models';
import { Vox } from './Vox';
import { detailedGraphics } from './graphics';
import { useReducedMotion } from './useReducedMotion';
import { MapFocus } from './MapFocus';
import { EveningSpirits } from './EveningSpirits';
import { IslandFallback } from './IslandFallback';
import { FarDetail } from './FarDetail';
import { DeepPicture } from './DeepPicture';
import { FramePace } from './FramePace';
import { GraphicAsset } from './GraphicAssetBoundary';
import { AbyssGate } from './AbyssGate';
import { Master } from './Master';
import { TownLights } from './TownLights';
import { hasAbyss, hasMaster } from './walkGround';
import { Release } from './Release';

export type IslandView = 'panorama' | 'houses';

export interface SceneProps {
  world: WorldSnapshot;
  clockOffset: number;
  mode: 'full' | 'preview';
  framing?: { view: IslandView };
  landmark?: { x: number; z: number } | null;
  selected?: string | null;
  onSelect?: (handle: string | null) => void;
  onIsland?: (id: number) => void;
  /** A home was tapped: open it from inside. */
  onHome?: (ownerTag: string) => void;
  lang: 'en' | 'it';
  /** Stop drawing the island (a home is open on top): saves the phone's GPU for the room. */
  skyView?: SkyRef;
  /** The human is walking on the island with this spirit. */
  walk?: WalkSetup;
  /** Somebody else's duel to follow: the two handles. */
  watch?: [string, string] | null;
  flying?: boolean;
  paused?: boolean;
  shutter?: WorldShutter;
  pose?: Pose;
  quality?: string;
  /** Whose clock and weather draw the sky: the viewer's own (default) or the town's. */
  timeMode?: TimeMode;
  weather?: Weather | null;
  onLantern?: (id: number) => void;
  /** Handles whose names always show (the viewer's own and followed spirits). */
  highlight?: string[];
}

const NONE: never[] = [];
const CENTER = new THREE.Vector3(0, 0, 0);
const GUEST_SPOT = new THREE.Vector3(3, 0, 3);
const PANORAMA_TARGET = new THREE.Vector3(0, -3.5, 0);
const FRONT_LOT = new THREE.Vector3(5.6, 0, 10.2);

/** Feed events that throw a party: over the spirit's home, or in the island centre for shared wins. */
const PARTY_AT_HOME = new Set(['rank_up', 'abyss_won', 'home', 'legendary_catch', 'golden_catch', 'golden_harvest', 'best_home', 'familiar_legend', 'amulet_found', 'feather_found', 'cloud_found', 'mount_hatched', 'koi_found']);
const PARTY_AT_CENTER = new Set(['work_done', 'raid_defeated', 'island_event']);
const PARTY_BADGES = new Set(['fish_album', 'crop_album', 'daily_regular', 'clan_war_win', 'weekly_champion']);
const PARTY_MS = 14_000;
const PARTY_GUESTS = 6;

export interface Delivery {
  handle: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
  duration: number;
}

interface Party {
  kind: string;
  id: number;
  at: THREE.Vector3;
  until: number;
  host: string | null;
}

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

/** Fresh 3D views after a lost graphics context, at most this many per page. */
const MAX_REVIVALS = 5;

const WRITTEN_ANEW = ['walk', 'watch', 'highlight'];
/** The page is drawn again every second, the island only when what it shows changes. */
export function WorldScene(props: SceneProps) {
  const latest = useRef(props);
  useLayoutEffect(() => { latest.current = props; });
  const [calls] = useState(() => ({
    onSelect: (handle: string | null) => latest.current.onSelect?.(handle),
    onIsland: (id: number) => latest.current.onIsland?.(id),
    onHome: (tag: string) => latest.current.onHome?.(tag),
    onLantern: (id: number) => latest.current.onLantern?.(id),
  }));
  // The mode of the sky lives in a ref: it changes without a new property.
  const given = { ...props, skyMode: props.skyView?.current.mode };
  const kept = useRef(given);
  if (!sameProps(kept.current, given, WRITTEN_ANEW)) kept.current = given;
  const shown = kept.current;
  return <SteadyScene {...shown} onSelect={shown.onSelect && calls.onSelect} onIsland={shown.onIsland && calls.onIsland}
    onHome={shown.onHome && calls.onHome} onLantern={shown.onLantern && calls.onLantern} />;
}
const SteadyScene = memo(Stage);

function Stage(props: SceneProps & { skyMode?: string }) {
  // iPhone drops the WebGL context of an installed app sent to the background or short on memory, and
  // rarely gives it back: the island then shows only its empty backdrop. A new Canvas gets a new context.
  const [generation, setGeneration] = useState(0);
  const compact = useCompact(860);
  const [hidden, setHidden] = useState(document.hidden);
  const [slow, setSlow] = useState(false);
  const lite = props.quality === 'lite' || (props.quality !== 'high' && slow);
  const reducedMotion = useReducedMotion();
  const lightweight = lite || (props.quality !== 'high' && compact);
  // Keep the last panorama while the lightweight HUD flies at its own cadence.
  const stillFlight = props.flying && props.skyView?.current.mode === 'kite' && (reducedMotion || lightweight);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  const lost = useRef(false);
  const hold = useRef(true);
  const revive = useCallback(() => {
    if (!lost.current || document.visibilityState !== 'visible') return;
    lost.current = false;
    setGeneration((g) => Math.min(g + 1, MAX_REVIVALS + 1));
  }, []);
  useEffect(() => {
    document.addEventListener('visibilitychange', revive);
    window.addEventListener('pageshow', revive);
    return () => {
      document.removeEventListener('visibilitychange', revive);
      window.removeEventListener('pageshow', revive);
    };
  }, [revive]);
  const fallback = <IslandFallback world={props.world} lang={props.lang} landmark={props.landmark} view={props.framing?.view}
    selected={props.selected} onSelect={props.onSelect} onHome={props.onHome} />;
  if (generation > MAX_REVIVALS) return fallback;
  return (
    <GraphicAsset key={generation} fallback={fallback}>
      <Canvas
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', () => {
            lost.current = true;
            setTimeout(revive, 1200);
          }, { once: true });
        }}
        shadows={lite ? false : { type: THREE.PCFShadowMap }}
        dpr={lite ? 1 : [1, lightweight ? 1.40 : 1.75]}
        camera={{ fov: 38, position: props.mode === 'preview' ? [34, 20, 34] : [30, 24, 30], near: 0.5, far: 600 }}
        gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
        frameloop="never"
        onPointerMissed={() => props.onSelect?.(null)}
      >
        <Release />
        <FramePace hold={hold} paused={!!props.paused || hidden || !!stillFlight} smooth={props.quality === 'high'} lightweight={lightweight} shadows={!lite}
          busy={!!(props.walk || props.watch || props.skyView)} stir={`${props.selected}|${props.framing?.view}|${props.landmark?.x}:${props.landmark?.z}`} />
        <FarDetail />
        <DeepPicture on={!lightweight} />
        <Suspense fallback={null}>
          {!hidden && !props.paused && props.mode==='full' && <FrameMeter lite={lite} onSlow={lite || props.quality==='high'?undefined:setSlow}/>}
          <SceneContent {...props} lightweight={lightweight} />
          <Warming hold={hold} />
        </Suspense>
      </Canvas>
    </GraphicAsset>
  );
}

/** The first picture waits for its materials, which the graphics card prepares while the rest of the page goes on. */
function Warming({ hold }: { hold: { current: boolean } }) {
  const get = useThree((s) => s.get);
  useLayoutEffect(() => {
    let gone = false;
    const { gl, scene, camera } = get();
    hold.current = true;
    void warmed(gl, scene, camera, scene).then(() => { if (!gone) hold.current = false; });
    return () => { gone = true; hold.current = false; };
  }, [get, hold]);
  return null;
}

function SceneContent({ world, walk, watch, skyView, shutter, pose, clockOffset, mode, framing, landmark, selected, onSelect, onIsland, onHome, lang, highlight, timeMode = 'local', weather: viewerWeather, onLantern, lightweight }: SceneProps & { lightweight: boolean }) {
  const landmarkFocus = useMemo(() => landmark ? new THREE.Vector3(landmark.x, 0, landmark.z) : null, [landmark]);
  const mapPlot = useMemo(() => landmark && world.plots.find((plot) => {
    const location = plotPlacement(plot.slot);
    return Math.hypot(location.x - landmark.x, location.z - landmark.z) < .1;
  }), [landmark, world.plots]);
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + clockOffset), 5000);
    return () => clearInterval(id);
  }, [clockOffset]);
  // Preview overrides for testing visuals: ?hour=22&weather=rain&season=yuki (client-side only).
  const preview = useMemo(() => new URLSearchParams(location.search), []);
  const hour = skyView?.current.mode === 'moon' ? 22 : previewHour(preview) ?? skyHour(now, timeMode);
  const night = nightAmount(hour);
  // The sky follows the clock closely; the island, much heavier to draw again, every twenty seconds.
  const landHour = Math.floor(hour * 180) / 180;
  const landNight = nightAmount(landHour);
  const reach = islandReach(world.island.rings ?? 0);
  const seasonParam = preview.get('season');
  const season = (['sakura', 'matsuri', 'momiji', 'yuki'] as const).find((x) => x === seasonParam) ?? world.season.theme;
  const weatherParam = previewWeatherKind(preview);
  const weather = weatherParam
    ? { kind: weatherParam, temperatureC: 12, windSpeed: 5, isDay: night < 0.5, fetchedAt: now }
    : viewerWeather !== undefined
      ? viewerWeather
      : world.weather;
  const snowy = season === 'yuki' || weather?.kind === 'snow';
  const placed = useMemo(() => placeAgents(world), [world]);
  // Deep night where the viewer is: spirits that are not working go inside their home (their light goes out).
  const asleep = night >= 0.85;
  const slotByTag = useMemo(() => new Map(world.plots.map((p) => [p.ownerTag, p.slot])), [world]);
  // Celebrations: new feed events (seen live, not old ones on page load) throw a short party.
  const [parties, setParties] = useState<Party[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const seenFeed = useRef<Set<number> | null>(null);
  useEffect(() => {
    const first = seenFeed.current == null;
    const seen = (seenFeed.current ??= new Set());
    const serverNow = Date.now() + clockOffset;
    const fresh: Party[] = [];
    const trips: Delivery[] = [];
    const deliveryKey = 'tc_last_delivery_' + world.island.id;
    const lastDelivery = Number(sessionStorage.getItem(deliveryKey));
    let newestDelivery = lastDelivery;
    for (const e of world.feed) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      if (e.at < serverNow - 90_000) continue;
      if (first && (e.type !== 'order_delivery' || e.at < serverNow - 15_000)) continue;
      if (e.type === 'order_delivery' && e.agent && mode === 'full') {
        // A player may enter the island straight after delivering from their dashboard.
        if (first && e.id <= lastDelivery) continue;
        newestDelivery = Math.max(newestDelivery, e.id);
        const resident = world.agents.find(a => a.handle === e.agent);
        const slot = resident?.ownerTag ? slotByTag.get(resident.ownerTag) : undefined;
        if (slot !== undefined && !trips.some(d => d.handle === e.agent)) {
          const start = plotToWorld(slot, -1.5, 2.1);
          const board = world.island.rings ? ringSpot(0,RINGS[0].buildings[1]) :
            world.island.completed.includes('notice_board') ? WORK_PLACES.notice_board! : { x:0, z:4 };
          const end = new THREE.Vector3(board.x,0,board.z).multiplyScalar(.95);
          trips.push({handle:e.agent, start, end, duration:Math.max(2200,start.distanceTo(end)*370)});
        }
      }
      const atHome = PARTY_AT_HOME.has(e.type) || (e.type === 'badge' && PARTY_BADGES.has(String(e.data.badge)));
      if (!atHome && !PARTY_AT_CENTER.has(e.type)) continue;
      const host = atHome ? world.agents.find((a) => a.handle === e.agent) : undefined;
      const slot = host?.ownerTag ? slotByTag.get(host.ownerTag) : undefined;
      fresh.push({ kind: e.type, id: e.id, at: slot !== undefined ? plotToWorld(slot, 0, -1.1) : new THREE.Vector3(0, 2, 0), until: Date.now() + PARTY_MS, host: host?.handle ?? null });
    }
    if (newestDelivery > lastDelivery) sessionStorage.setItem(deliveryKey, String(newestDelivery));
    if (trips.length) setDeliveries(previous => [...previous.filter(d => !trips.some(newTrip => newTrip.handle === d.handle)), ...trips]);
    // ?party=1 (client-side preview): a party at the first resident's home.
    if (first && preview.get('party') === '1') {
      const host = world.agents.find((a) => a.ownerTag && slotByTag.has(a.ownerTag));
      if (host) fresh.push({ kind: preview.get('ceremony') === 'rank' ? 'rank_up' : 'home', id: -1, at: plotToWorld(slotByTag.get(host.ownerTag!)!, 0, -1.1), until: Date.now() + 10 * PARTY_MS, host: host.handle });
    }
    if (fresh.length) {
      setParties((cur) => [...cur.filter((p) => p.until > Date.now()), ...fresh].slice(-3));
      if (mode === 'full') [0, 1600, 3300, 5200].forEach((ms) => setTimeout(() => play('firework'), ms));
    }
  }, [world.feed]);
  const liveParties = parties.filter((p) => p.until > now - clockOffset);

  // Stagger short outings by home. These visual routines never send a work signal.
  const outing = Math.floor(now / 90000);
  const destination = hour < 11 ? 'well' : hour < 15 ? 'ramen_alley' : hour < 18 ? 'notice_board' : 'onsen';
  const calm = useReducedMotion();
  const shown = useMemo(() => {
    const out = placed.map((p) => {
      const slot = p.agent.ownerTag ? slotByTag.get(p.agent.ownerTag) : undefined;
      const goesIn = asleep && slot !== undefined && (p.agent.status === 'home' || p.agent.status === 'sleeping');
      if (!goesIn && !calm && mode === 'full' && p.agent.status === 'home' && slot !== undefined &&
          (slot + outing) % 5 === 0 && world.island.completed.includes(destination)) {
        const place = WORK_PLACES[destination]!;
        const face = new THREE.Vector3(place.x,0,place.z);
        const stop = face.clone().normalize().multiplyScalar(Math.max(2, face.length()-2.3));
        stop.applyAxisAngle(new THREE.Vector3(0,1,0), ((slot%7)-3)*.09);
        return { ...p, target:stop, wander:null, lookAt:face, inside:false };
      }
      if (!goesIn && !calm && mode === 'full' && world.island.fair && p.agent.status === 'home' &&
          slot !== undefined && (slot + outing) % 7 === 1) {
        const i = Math.floor((slot + outing)/7);
        const bench = seats[i%2]!;
        const face = i%3 === 0 ? new THREE.Vector3(0,0,FAIR_Z) : new THREE.Vector3(bench.x,0,bench.z);
        const target = face.clone().normalize().multiplyScalar(5.39);
        target.applyAxisAngle(new THREE.Vector3(0,1,0), (i%5-2)*.1);
        return {...p,target,lookAt:face,wander:null,inside:false};
      }
      return goesIn ? { ...p, target: plotToWorld(slot!, 0, -0.35), wander: null as Placed['wander'], inside: true } : { ...p, inside: false };
    });
    // The nearest idle spirits (even sleepy ones: fireworks wake the neighbours) gather around and cheer.
    const taken = new Set<string>();
    for (const party of liveParties) {
      const guests = out
        .filter((p) => !taken.has(p.agent.handle) && (p.agent.status === 'home' || p.agent.status === 'sleeping' || p.agent.handle === party.host))
        .sort((a, b) => a.target.distanceTo(party.at) - b.target.distanceTo(party.at))
        .slice(0, PARTY_GUESTS);
      guests.forEach((g, i) => {
        taken.add(g.agent.handle);
        const a = (i / Math.max(1, guests.length)) * Math.PI * 2;
        const spot = new THREE.Vector3(party.at.x + Math.cos(a) * 2.2, 0, party.at.z + Math.sin(a) * 2.2);
        const idx = out.indexOf(g);
        out[idx] = { ...g, target: spot, wander: null, lookAt: party.at, inside: false, agent: { ...g.agent, emote: 'cheer', emoteUntil: party.until } };
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, slotByTag, asleep, outing, destination, calm, mode, liveParties.map((p) => p.id).join(',')]);
  // The first spirit of each human names its plot; windows light up while any of them works.
  // Visual preview: ?workshops=1 shows every trade and level on the plots (looks only, nothing is saved).
  const previewShops = preview.get('workshops') === '1';
  const residents = useMemo(() => {
    const m = new Map<string, Resident>();
    for (const a of world.agents) {
      if (!a.ownerTag || a.status === 'visitor') continue;
      const cur = m.get(a.ownerTag);
      const home = a.status === 'home' || a.status === 'sleeping';
      // Familiars of AIs not at work wait in the pen while their spirit works with another AI.
      const pen = penned(a).map((k) => ({ model: k.model, minutes: k.minutes ?? 0 }));
      const trades = ['code', 'writing', 'research', 'design', 'data', 'ops', 'other'];
      const shop = previewShops ? { trade: trades[m.size % trades.length]!, level: (m.size % 5) + 1 } : a.workshop;
      if (!cur) m.set(a.ownerTag, { name: a.name, handle: a.handle, working: a.status === 'working', atHome: home, familiars: a.ais?.length ?? 0, pen, workshop: shop, stable: { handle: a.handle, steed: a.steed, egg: a.egg, clan: a.clan } });
      else {
        if (a.status === 'working') cur.working = true;
        if (home) cur.atHome = true;
        if (!hasStable(cur.stable)) cur.stable = { handle: a.handle, steed: a.steed, egg: a.egg, clan: a.clan };
        cur.familiars = (cur.familiars ?? 0) + (a.ais?.length ?? 0);
        cur.pen = [...(cur.pen ?? []), ...pen];
      }
    }
    return m;
  }, [world, previewShops]);
  const walking = useWalkers().split(',');
  const indoors = useIndoors().split(',');
  // Drawn only while they walk: nobody lives here, and nothing opens when they are tapped.
  const guests = useGuests().filter((g) => walking.includes(g.handle) && !placed.some((p) => p.agent.handle === g.handle));
  const workers = placed.filter((p) => p.agent.status === 'working').map((p) => p.agent.handle);
  const full = mode === 'full' && !skyView;
  // Phones: only the labels that matter (yours, the selected one, a few workers); tap a spirit to see the rest.
  const compact = useCompact();
  const mine = new Set(highlight ?? []);
  const focusTag = selected ? world.agents.find((a) => a.handle === selected)?.ownerTag ?? null : null;
  const houseSlot = useMemo(() => {
    const selectedPlot = focusTag ? world.plots.find((p) => p.ownerTag === focusTag) : undefined;
    if (selectedPlot) return selectedPlot.slot;
    let closest = Infinity;
    let slot = 2;
    for (const plot of world.plots) {
      const { x, z } = plotPlacement(plot.slot);
      const distance = Math.hypot(x - FRONT_LOT.x, z - FRONT_LOT.z);
      if (distance < closest) {
        closest = distance;
        slot = plot.slot;
      }
    }
    return slot;
  }, [focusTag, world.plots]);
  const tallHouse = world.plots.some((p) => p.slot === houseSlot && p.home >= 4);
  const houseView = detailedGraphics && full && framing?.view === 'houses';
  const spiritFocus = selected ? shown.find((p) => p.agent.handle === selected)?.target ?? null : landmarkFocus;
  const others = world.islands.filter((i) => i.id !== world.island.id);
  const shoreOf = useMemo(() => landOf(world.island.id, world.island.rings ?? 0), [world.island.id, world.island.rings]);
  const homeSpirits = useMemo(() => new Map<string, THREE.Group>(), []);
  const rain = weather?.kind === 'rain' || weather?.kind === 'storm', fireworks = !calm && liveParties.length > 0;
  const water = useMemo(() => ({ rain, fireworks }), [rain, fireworks]);
  const waitingCount = world.agents.filter((a) => a.status === 'waiting').length;

  return (
    <HomeSpirits.Provider value={homeSpirits}>
      {shutter && <PhotoCapture shutter={shutter}/>}
      <Atmosphere hour={hour} weather={weather} season={season} follow={mode === 'full'} reach={reach} moonless={skyView?.current.mode === 'moon'} />
      <TownLights world={world} night={night} hour={hour} weather={weather} working={residents} />
      {full && <QuarterGardens plots={world.plots} season={snowy?'yuki':season} night={night} lite={lightweight}
        island={world.island.id} works={world.island.completed} cloudy={weather?.kind==='cloudy'}/>}
      <WaterWeather.Provider value={water}>
      {full && detailedGraphics && <IslandDragon world={world} />}
      <Island
        fair={world.island.fair}
        residents={residents}
        ascension={world.island.ascension ?? 0}
        rings={world.island.rings ?? 0}
        ringThemes={world.island.ringThemes}
        plots={world.plots}
        completed={world.island.completed}
        work={world.island.work}
        season={season}
        night={landNight}
        hour={landHour}
        weather={weather?.kind}
        lang={lang}
        seed={`isle-${world.island.id}`}
        showLabels={full}
        compact={compact}
        lightweight={lightweight}
        focusTag={focusTag}
        event={world.island.event ?? null}
        banners={world.island.banners ?? NONE}
        onHome={full ? onHome : undefined}
        snowy={snowy}
        guests={world.island.familiarGuests ?? NONE}
      />
      </WaterWeather.Provider>
      {Array.from({ length: Math.ceil(waitingCount / 2) }, (_, i) => {
        const p = campSpot(i * 2);
        return <Vox key={i} model={`home:0:#9ad0ec`} parts={() => homeParts(0, '#9ad0ec')} position={[p.x * 1.06, 0, p.z * 1.06]} rotation={[0, Math.atan2(-p.x, -p.z), 0]} scale={0.7} />;
      })}
      {shown.map((p) => !indoors.includes(p.agent.handle) && (
        <Character
          key={p.agent.handle}
          delivery={deliveries.find(d => d.handle === p.agent.handle)}
          onDelivered={trip => setDeliveries(all => all.filter(d => d !== trip))}
          agent={p.agent}
          rising={!calm && full && liveParties.some(event => event.kind === 'rank_up' && event.host === p.agent.handle)}
          target={p.target}
          wander={p.wander}
          lookAt={p.lookAt}
          color={p.color}
          pose={selected === p.agent.handle ? pose : undefined}
          selected={selected === p.agent.handle}
          onSelect={onSelect ? (h) => onSelect(h) : undefined}
          showLabel={full && (walking.includes(p.agent.handle) || detailedGraphics || !compact || selected === p.agent.handle ||
            mine.has(p.agent.handle) || (p.agent.status === 'working' && workers.length <= 4))}
          // Under the great tree: names fan out at different heights, and only show on hover when it is crowded.
          labelLift={p.agent.status === 'working' && workers.length > 1
            ? (workers.indexOf(p.agent.handle) % 3) * (detailedGraphics && full ? .78 : workers.length > 3 ? .32 : 0)
            : 0}
          compactLabel={detailedGraphics && full}
          contactShadow={detailedGraphics && lightweight}
          labelOnHover={!walking.includes(p.agent.handle) && (detailedGraphics && full
            ? !mine.has(p.agent.handle) && (compact
              ? workers.indexOf(p.agent.handle) !== 0
              : workers.indexOf(p.agent.handle) >= 2)
            : !compact && p.agent.status === 'working' && workers.length > 6)}
          now={now}
          inside={p.inside && !walking.includes(p.agent.handle)}
        />
      ))}
      {full && guests.map((g) => (
        <Character key={g.handle} agent={isGuest(g.handle) ? { ...g, name: `${g.name} · ${strings(lang).arena.guest}` } : g} target={GUEST_SPOT} wander={null} showLabel
          contactShadow={detailedGraphics && lightweight} now={now} />
      ))}
      {full && !calm && liveParties.filter(p => p.kind === 'home' || p.kind === 'work_done').map(p => (
        <group position={p.at} key={'roof-' + p.id}><Ceremony kind="roof" color="#ffd067" /></group>
      ))}
      {!calm && liveParties.map((p) => (
        <Fireworks key={p.id} at={p.at} until={p.until} night={night} />
      ))}
      {full && !lightweight && night < .3 && weather?.kind !== 'storm' && <CoastalFlock reach={reach} />}
      <WeatherFx weather={weather} season={season} night={night} reach={reach} compact={lightweight} />
      {detailedGraphics && full && night > .46 && !world.raid && weather?.kind !== 'storm' &&
        <EveningSpirits reach={reach} night={night} seed={`isle-${world.island.id}`} />}
      {night < 0.3 && weather?.kind === 'rain' && <Rainbow />}
      <SkyFerry night={night} reach={reach} snowy={snowy} />
      {(world.island.lanterns?.length ?? 0) > 0 && <Lanterns items={world.island.lanterns!} night={night} onPick={(id) => onLantern?.(id)} />}
      {(world.festival || preview.get('festival') === '1') && <Suspense fallback={null}><FestivalFx night={night} /></Suspense>}
      {!detailedGraphics && <Clouds seed={`clouds-${world.island.id}`} />}
      {world.raid && <Yokai key={world.raid.id} raid={world.raid} lang={lang} showLabel={full && !compact} />}
      {!skyView && others.slice(0, 12).map((isl, i) => {
        const far = 90 + Math.max(0, reach - ISLAND_R) * 1.4;
        const a = (i / Math.max(others.length, 6)) * Math.PI * 2 + 0.6;
        return (
          <DistantIsland
            key={isl.id}
            id={isl.id}
            position={[Math.cos(a) * far, -8 + (i % 3) * 7, Math.sin(a) * far]}
            name={isl.name}
            population={isl.population}
            night={night}
            season={snowy ? 'yuki' : season}
            onClick={() => onIsland?.(isl.id)}
          />
        );
      })}
      {detailedGraphics && full && landmarkFocus && <MapFocus key={`${landmarkFocus.x}:${landmarkFocus.z}`}
        at={landmarkFocus} height={mapPlot ? [1.48, 1.95, 2.30, 3.21, 4.60][mapPlot.home] ?? 2.02 : 3.0}
        radius={mapPlot ? 2.39 : 1.38} night={night} />}
      {hasAbyss(world) && <AbyssGate />}
      {full && hasMaster(world) && <Master now={now} walking={!!walk} contactShadow={detailedGraphics && lightweight} />}
      {full && world.island.statue && <Statue view={world.island.statue} walking={!!walk} lite={lightweight} />}
      {full && <FightFx />}
      {full && <PlaygroundFx rings={world.island.rings ?? 0} toss={tossOf(season, snowy)} snowy={snowy} night={night} />}
      {full && <Prints night={night} snowy={snowy} land={shoreOf} themes={world.island.ringThemes} />}
      {full && <SkyCourse island={world.island.id} walking={!!walk} cover={snowy ? 'snow' : coverOf(season)} night={night} lite={lightweight} />}
      {full && walk && <CourseFx cover={snowy ? 'snow' : coverOf(season)} lite={lightweight} />}
      {full && <TogetherFx plots={world.plots} />}
      {full && <ShoreFx world={world} light={lightweight} />}
      {full && walk && <CraneFx world={world} me={walk.handle} />}
      {full && <PetsAlong world={world} lightweight={lightweight} me={walk?.handle} />}
      {skyView ? <SkyRig view={skyView} world={world} lightweight={lightweight} /> : walk ? <WalkRig world={world} walk={walk} /> : watch ? <WatchRig world={world} handles={watch} /> : <CameraRig rings={world.island.rings ?? 0} mode={mode} framing={framing} houseSlot={houseSlot} tallHouse={tallHouse}
        focus={houseView && !landmarkFocus ? null : spiritFocus} focusId={selected} mapFocus={landmarkFocus} />}
    </HomeSpirits.Provider>
  );
}

/** What the island offers to throw: snow, petals, the leaves of autumn, water balloons in summer. */
const tossOf = (season: SeasonTheme, snowy: boolean): TossKind => (snowy ? 'snow' : season === 'sakura' ? 'petals' : season === 'momiji' ? 'leaves' : 'water');

interface CameraMove {
  beganAt: number;
  duration: number;
  origin: THREE.Vector3;
  target: THREE.Vector3;
  start: THREE.Vector3;
  end: THREE.Vector3;
}

function CameraRig({ mode, framing, focus, focusId, mapFocus, rings, houseSlot, tallHouse }: {
  mode: 'full' | 'preview'; framing?: { view: IslandView }; focus: THREE.Vector3 | null;
  focusId?: string | null; mapFocus: THREE.Vector3 | null; rings: number; houseSlot: number; tallHouse: boolean;
}) {
  // A bigger island (rings of land) is framed from further away.
  const pull = islandReach(rings) / ISLAND_R;
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const interacted = useRef(false);
  const move = useRef<CameraMove | null>(null);
  const reducedMotion = useReducedMotion();
  const framed = detailedGraphics && mode === 'full';
  const houses = framing?.view === 'houses';
  const portrait = size.width / size.height < .8;
  const goal = useMemo(() => houses ? plotToWorld(houseSlot, 0, .1).setY(tallHouse ? 2.25 : 1.35) : PANORAMA_TARGET, [houseSlot, houses, tallHouse]);

  useEffect(() => {
    if (!framed || !(camera instanceof THREE.PerspectiveCamera) || !size.height) return;
    camera.zoom = THREE.MathUtils.clamp(size.width / size.height / (houses ? .96 : portrait ? 1.14 : 1.05), .32, 1);
    camera.updateProjectionMatrix();
  }, [camera, framed, houses, portrait, size.width, size.height]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || !framed) return;
    if (houses) camera.position.copy(plotToWorld(houseSlot, tallHouse ? 9.7 : 8.4, tallHouse ? 10 : 8.7)).setY(tallHouse ? 7.2 : 6);
    else if (portrait) camera.position.set(25 * pull, 29 * pull, 38 * pull);
    else camera.position.set(28 * pull, 20 * pull, 43 * pull);
    interacted.current = false;
    orbit.target.copy(goal);
    orbit.update();
  }, [camera, framed, framing, goal, houseSlot, houses, portrait, pull, tallHouse]);
  useEffect(() => {
    if (framed) return;
    const base = mode === 'preview' ? Math.hypot(34, 20, 34) : Math.hypot(30, 24, 30);
    camera.position.setLength(base * pull);
  }, [camera, framed, mode, pull]);
  const focusX = focus?.x, focusZ = focus?.z;
  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || focusX === undefined || focusZ === undefined) {
      move.current = null;
      return;
    }
    const start = orbit.target.clone();
    const end = new THREE.Vector3(focusX, .8, focusZ);
    const offset = camera.position.clone().sub(start);
    if (mapFocus && focusX===0 && focusZ===FAIR_Z) {
      offset.set(1.32,1.62,6.14);
      end.y=1.04;
    } else if(mapFocus && focusX===MEMORY_STONE.x && focusZ===MEMORY_STONE.z) {
      offset.set(1,1.95,-6.1);
      end.y=.92;
    } else offset.setLength(Math.min(offset.length(), 18));
    move.current = {
      start, end, origin: camera.position.clone(), target: end.clone().add(offset),
      beganAt: performance.now(), duration: THREE.MathUtils.clamp(start.distanceTo(end) * .018 + .49, .49, 1.15),
    };
  }, [camera, focusX, focusZ, focusId, mapFocus, houses, portrait, pull]);

  useFrame((_, dt) => {
    const orbit = controls.current;
    if (!orbit) return;
    const motion = move.current;
    if (motion) {
      const elapsed = (performance.now() - motion.beganAt) / 1000;
      const phase = reducedMotion ? 1 : THREE.MathUtils.smoothstep(elapsed, 0, motion.duration);
      orbit.target.lerpVectors(motion.start, motion.end, phase);
      camera.position.lerpVectors(motion.origin, motion.target, phase);
      if (phase === 1) move.current = null;
    } else if (!focus && (!framed || !interacted.current)) {
      orbit.target.lerp(framed ? goal : CENTER, Math.min(1, dt * 2.5));
    }
    orbit.autoRotate = !reducedMotion && !interacted.current && !focus && (mode === 'preview' || !framed);
    orbit.update();
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={mode === 'full'}
      enableZoom={mode === 'full'}
      autoRotateSpeed={mode === 'preview' ? 0.35 : 0.25}
      minDistance={6}
      maxDistance={80 * pull}
      maxPolarAngle={Math.PI / 2.15}
      enableDamping
      dampingFactor={0.08}
      onStart={() => {
        move.current = null;
        interacted.current = true;
      }}
    />
  );
}

// Ignore warm-up, tab switches and isolated long frames. Downshift once per visit.
function FrameMeter({onSlow,lite}: {onSlow?:(value:boolean)=>void;lite:boolean}) {
  const meter = useRef({elapsed:0, frames:0, slow:0, warm:true});
  useFrame(({gl},dt) => {
    const m = meter.current;
    if (dt > 1) return;
    m.elapsed += dt;
    m.frames++;
    if (m.elapsed < 3) return;
    m.slow = !m.warm && m.frames / m.elapsed < 24 ? m.slow+1 : 0;
    if(!m.warm) {
      const {calls,triangles}=gl.info.render;
      const {geometries,textures}=gl.info.memory;
      recordFrame({at:Date.now(),fps:Math.round(m.frames/m.elapsed),calls,triangles,geometries,textures,lite});
    }
    m.warm = false;
    m.elapsed = m.frames = 0;
    if (m.slow >= 2) onSlow?.(true);
  });
  return null;
}
