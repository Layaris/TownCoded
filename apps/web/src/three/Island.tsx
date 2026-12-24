import { Noren } from './Embroidery';
import { onStage } from './onStage';
import { PAINTS } from '@towncoded/shared';
import { ZenGarden } from './ZenGarden';
import { Suspense, memo, useContext, useState } from 'react';
import { nextCall, petVoice } from '../petVoice';
import { useWalkers, walkers, hearing } from './walkers';
import { HomeSpirits, PetCoat, YoungPet, PetCharmMesh, PawTrail } from './PetDetails';
import { STICKER_BY_ID, type PetLook } from '@towncoded/shared';
import { useLayoutEffect } from 'react';
import { treeGrowth } from './treeGrowth';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { Html } from './Html';
import * as THREE from 'three';
import {
  COLLECTION_BY_ID, ITEM_BY_ID, RULES, WORK_BY_ID, familiarFor, familiarStage, type FamiliarGuest, type IslandEvent, type PlotView,
  type RingTheme, type SeasonTheme, type WeatherKind, type WorkView,
} from '@towncoded/shared';
import type { PetAct } from './petMotion';
import { turn } from './walkGround';
import {
  DECOR_SPOTS, bannerParts, decorParts, eventParts, familiarParts, gardenParts, homeParts, penParts, petParts, snowCap, treeParts,
  workParts,
} from './models';
import {
  ISLAND_R, LANTERN_POSTS, islandReach, isletLocal, plotPlacement, plotToWorld, polar, stableLocal, treeSpots, workPlace,
} from './layout';
import { Terrain } from './Terrain';
import { DioramaLand, DioramaModel } from './Diorama';
import { detailedGraphics } from './graphics';
import { Creature } from './Creature';
import { creatureFor } from './creature';
import { LanternPool } from './MachiyaLight';
import { Ascension } from './Ascension';
import { ContactShadow } from './ContactShadow';
import { SoftGraphic } from './GraphicAppear';
import { Stable, hasStable, type StableGuest } from './Stable';
import { RingLands } from './Rings';
import { RingGardens } from './RingGardens';
import { thatchedHut } from './thatchedHut';
import { V, glowTexture, mistTexture, type Part } from './voxel';
import { Vox } from './Vox';
import { Workshop } from './Workshop';
import { PlazaTree } from './PlazaTree';
import { Landmark } from './Landmarks';
import { useReducedMotion } from './useReducedMotion';
import { HorizonVillage } from './HorizonVillage';
import { ConstructionMarker } from './ConstructionMarker';
import { Hint } from '../components/Hint';
import { strings } from '../i18n';

/** Who lives on each plot (by owner tag): shown on the name sign, lit windows while working. */
export interface Resident {
  name: string;
  handle: string;
  working: boolean;
  /** A spirit of this human stands at home: its own name label already marks the plot. */
  atHome: boolean;
  /** How many AIs (familiars) the spirit has: with 2 or more a pen stands next to the home. */
  familiars?: number;
  /** Familiars waiting in the pen while their spirit works with another AI. */
  pen?: { model: string; minutes: number }[];
  /** Trade workshop next to the home (level 1+ only). */
  workshop?: { trade: string; level: number } | null;
  /** What lives in the stable. */
  stable?: StableGuest;
}

import { poolIce } from './stillWater';
import { VillageSquare } from './VillageFair';
interface IslandProps {
  fair?: import('@towncoded/shared').FairView;
  residents?: Map<string, Resident>;
  ascension: number;
  /** Rings of land grown around the island (0 to 2). */
  rings?: number;
  ringThemes?: (RingTheme | null)[];
  plots: PlotView[];
  completed: string[];
  work: WorkView | null;
  season: SeasonTheme;
  night: number;
  hour: number;
  weather?: WeatherKind;
  lang: 'en' | 'it';
  seed: string;
  showLabels: boolean;
  /** Phones: plot signs and site labels only for the selected spirit's plot; the island work label is in the panel. */
  compact?: boolean;
  lightweight?: boolean;
  focusTag?: string | null;
  /** Surprise event happening now, and banners of last week's winning clans living here. */
  event?: IslandEvent | null;
  banners?: { tag: string; color: string; emblem: string }[];
  /** Tapping a home opens it from inside (by owner tag). */
  onHome?: (ownerTag: string) => void;
  /** Winter or snowing where the viewer is: snow rests on the roofs. */
  snowy?: boolean;
  /** Familiars of friends visiting homes on this island. */
  guests?: FamiliarGuest[];
}

export const Island = memo(Land);
function Land({ fair, residents, ascension, rings = 0, ringThemes, plots, completed, work, season, night, hour, weather, lang, seed, showLabels, compact = false, lightweight = false, focusTag = null, event = null, banners = [], onHome, snowy = false, guests = [] }: IslandProps) {
  const done = useMemo(() => new Set(completed), [completed]);
  const surface = snowy ? 'yuki' : season;
  useEffect(() => { poolIce.value = surface === 'yuki' ? 1 : 0; }, [surface]);
  const spirit = treeGrowth(completed, residents?.values() ?? []);
  const plotKey = plots.map((p) => `${p.slot}:${p.color}:${p.home}`).join('|');
  // No grass where something is being built either.
  const site = work && work.id !== 'stone_paths' && work.id !== 'paper_lanterns' ? work.id : undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stablePlots = useMemo(() => plots, [plotKey]);

  return (
    <group>
      {detailedGraphics
        ? <DioramaLand works={completed} site={site} themes={ringThemes} hour={hour} weather={weather} lite={lightweight} season={season} plots={stablePlots} paved={done.has('stone_paths')} seed={seed} night={night} rings={rings} winter={snowy} />
        : <Terrain season={season} plots={stablePlots} paved={done.has('stone_paths')} seed={seed} />}
      <RingLands rings={rings} themes={ringThemes} island={Number(seed.replace(/\D/g, ''))} season={surface} night={night} lite={lightweight} />
      {detailedGraphics && rings > 0 && <RingGardens rings={rings} themes={ringThemes} season={surface} seed={seed} paved={done.has('stone_paths')} />}
      <group scale={.94+.014*spirit.level}>
        <GreatTree season={surface} night={night} />
      </group>
      <SoftGraphic fallback={null}>
        <VillageSquare trade={spirit.trade} fair={fair} works={done.size} night={night} accent={spirit.color} wishes={spirit.level} treeSize={.94+.014*spirit.level} snowy={surface === 'yuki'} />
      </SoftGraphic>
      <Scenery season={surface} seed={seed} />
      {plots.map((p) => (
        <Plot
          inWorld
          key={p.slot}
          plot={p}
          economize={lightweight && p.ownerTag !== focusTag}
          season={season}
          night={night}
          resident={residents?.get(p.ownerTag)}
          showLabel={showLabels && (!compact || p.ownerTag === focusTag)}
          showName={!detailedGraphics || p.ownerTag === focusTag || Boolean(p.spotlight)}
          onHome={onHome}
          snowy={snowy}
          guests={guests.filter((g) => g.slot === p.slot)}
          seed={seed}
        />
      ))}
      <Works done={done} night={night} rings={rings} snowy={snowy} />
      {work && <Construction work={work} lang={lang} showLabel={showLabels && !compact} rings={rings} night={night} snowy={snowy} />}
      {ascension > 0 && <Ascension autumn={season === 'momiji' && !snowy} level={ascension} reach={islandReach(rings)} night={night} />}
      {banners.map((b, i) => {
        const at = polar(45 + (i - 1) * 25, 7.9); // in front of the default camera, between the lanterns
        return <Vox key={b.tag} model={`banner:${b.color}`} parts={() => bannerParts(b.color)} position={[at.x, 0, at.z]} rotation={[0, at.ry, 0]} scale={1.6} />;
      })}
      {event && <EventScene event={event} night={night} snowy={snowy} />}
    </group>
  );
}

/** Surprise events: petals fall over the whole island, or a stall / the travelling spirit appears in the plaza. */
function EventScene({ event, night, snowy }: { event: IslandEvent; night: number; snowy: boolean }) {
  const reducedMotion = useReducedMotion();
  const stall = polar(70, 4.6);
  const traveler = polar(200, 4.8);
  if (event.kind === 'petals') {
    if (reducedMotion) return null;
    return (
      <>
        <Sparkles count={320} scale={[ISLAND_R * 1.6, 12, ISLAND_R * 1.6]} position={[0, 6, 0]} size={16} speed={0.35} color="#ff9fbf" />
        <Sparkles count={120} scale={[ISLAND_R * 1.2, 6, ISLAND_R * 1.2]} position={[0, 3, 0]} size={22} speed={0.25} color="#ffd1dc" />
      </>
    );
  }
  const kind = event.kind;
  const at = kind === 'night_market' ? stall : traveler;
  return (
    <group position={[at.x, 0, at.z]} rotation={[0, at.ry, 0]}>
      <Landmark id={kind} night={night} snowy={snowy}
        fallback={<Vox original model={`event:${kind}`} parts={() => eventParts(kind)} />} />
      {detailedGraphics && kind === 'traveler' && <Suspense fallback={null}><Creature look={creatureFor('host:traveler')!} pet={false} castShadow receiveShadow /></Suspense>}
      {detailedGraphics && <LanternPool at={[0, .028, .81]} night={night} width={kind === 'night_market' ? 2.5 : 1.6} />}
      {!reducedMotion && <Sparkles count={kind === 'night_market' ? 12 : 8} scale={[2.4, 2, 2.05]}
        position={[0, 1.5, 0]} size={3.25} speed={.38} color={kind === 'night_market' ? '#ffd58c' : '#cbbbdc'} />}
    </group>
  );
}

function GreatTree({ season, night }: { season: SeasonTheme; night: number }) {
  const fallback = <Vox original model={`great-tree:${season}`} parts={() => treeParts('sakura', season, 'giant')} position={[0, 0, 0]} />;
  if (!detailedGraphics) return fallback;
  return <SoftGraphic fallback={fallback}><PlazaTree season={season} night={night} /></SoftGraphic>;
}

function Scenery({ season, seed }: { season: SeasonTheme; seed: string }) {
  const trees = useMemo(() => treeSpots(seed), [seed]);
  return (
    <group>
      {trees.map((t, i) => (
        <Vox key={i} model={`tree:${t.kind}:${season}`} parts={() => treeParts(t.kind, season, 'medium')} position={[t.x, 0, t.z]} scale={t.s} rotation={[0, i, 0]} />
      ))}
    </group>
  );
}

const sight = new THREE.Frustum(), lens = new THREE.Matrix4(), lot = new THREE.Sphere();
/**
 * Lots far away, or that cannot be seen at all, are drawn as simple blocks. The whole lot counts and not only its middle: who
 * walks beside a house has its walls in front of the eyes even when its centre is behind them.
 */
function useSimpleDecor(slot: number, enabled: boolean, center: THREE.Vector3, lite:boolean) {
  const [simple, setSimple] = useState(enabled);
  const checkAt = useRef(0);
  // The first look is generous: a lot on the edge between the two starts with its real things.
  const looked = useRef(false);
  useFrame(({ camera, clock }) => {
    if (!enabled || clock.elapsedTime < checkAt.current) return;
    const dist = camera.position.distanceToSquared(center);
    // Quick to come back: who turns around must not catch it still made of blocks.
    checkAt.current = clock.elapsedTime + (simple ? .09 : .44);
    lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    lot.center.set(center.x, 3, center.z);
    lot.radius = simple ? 11 : 13;
    const offscreen = !sight.setFromProjectionMatrix(lens).intersectsSphere(lot);
    const near = simple && looked.current;
    looked.current = true;
    const next = offscreen || dist > (lite ? near ? 58 : 65 : near ? 92 : 104) ** 2;
    if (simple !== next) setSimple(next);
  });
  useLayoutEffect(() => {
    checkAt.current = 0;
    if (!enabled) setSimple(false);
    else checkAt.current = (slot % 6) * .085;
  }, [enabled,slot]);
  return enabled && simple;
}

export function Plot({
  inWorld = false,
  plot,
  economize = false,
  season,
  night,
  resident,
  showLabel,
  showName = true,
  onHome,
  snowy = false,
  guests = [],
  seed,
}: {
  inWorld?: boolean;
  /** Of the island: where its trees are. Without it the stable is not drawn (previews of the plot alone). */
  seed?: string;
  plot: PlotView;
  economize?: boolean;
  season: SeasonTheme;
  night: number;
  resident?: Resident;
  showLabel: boolean;
  showName?: boolean;
  onHome?: (ownerTag: string) => void;
  snowy?: boolean;
  guests?: FamiliarGuest[];
}) {
  const place = plotPlacement(plot.slot);
  const home = plotToWorld(plot.slot, 0, -1.1);
  // Shop and garden previews recenter the plot. Its original world position
  // is off camera there, even when the house fills the frame.
  const simple = useSimpleDecor(plot.slot, detailedGraphics && inWorld, home, economize);
  const sign = plotToWorld(plot.slot, 1.9, 2.1);
  useWalkers();
  const { along } = plot;
  const petSpots = plot.decor.filter(d => d.spot < RULES.islet.firstSpot && ITEM_BY_ID.get(d.item)?.slot === 'pet');
  const pond = plot.decor.find(d => d.item === 'koi_pond' && d.spot < RULES.islet.firstSpot);
  const atSpot = (spot?: number) => {
    const xy = spot == null ? undefined : DECOR_SPOTS[spot];
    return xy && plotToWorld(plot.slot, xy[0], xy[1]);
  };
  const hasWorkshop = (resident?.workshop?.level ?? 0) > 0;
  // Windows light up while the spirit works; at dusk and dawn the household is awake with the light on,
  // in deep night the spirits sleep inside and the light goes out.
  const lit = resident?.working ? 1 : plot.home > 0 && night > 0.4 && night < 0.85 ? night : 0;
  const enter = onHome ? (event: import('@react-three/fiber').ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onHome(plot.ownerTag);
  } : undefined;
  const paint = PAINTS[plot.paint as keyof typeof PAINTS] || plot.color;
  const parts = () => {
    const original = detailedGraphics && plot.home === 1 ? thatchedHut(paint) : homeParts(plot.home, paint);
    return snowy ? snowCap(original) : original;
  };
  const machiya = detailedGraphics && plot.home === 3;
  const styledHome = detailedGraphics && (plot.home === 0 || plot.home === 2);
  const fallback = (
    <Vox
      original={styledHome || simple}
      model={`home:${plot.home}:${paint}${snowy ? ':snow' : ''}`}
      parts={parts}
      position={home}
      night={night}
      rotation={[0, place.ry, 0]}
      onClick={enter}
      onPointerOver={enter ? () => (document.body.style.cursor = 'pointer') : undefined}
      onPointerOut={enter ? () => (document.body.style.cursor = '') : undefined}
    />
  );
  return (
    <group>
      {styledHome && !simple ? (
        <SoftGraphic fallback={fallback}>
          <DioramaModel
            name={plot.home === 0 ? 'tent' : 'minka'}
            size={plot.home === 0 ? [1.75, 1.6, 1.75] : [3.22, 2.34, 2.66]}
            position={home}
            ry={place.ry}
            accent={paint}
            night={night}
            lit={lit > 0}
            snowy={snowy}
            onClick={enter}
          />
        </SoftGraphic>
      ) : fallback}
      {plot.stitch?.curtain && <group position={home} rotation={[0,place.ry,0]}><group position={[0,0,plot.home===0?1.03:1.48]}><Noren pattern={plot.stitch}/></group></group>}
      {machiya && <LanternPool at={[home.x, .025, home.z]} night={night} width={3.1} />}
      {machiya && <LanternPool at={plotToWorld(plot.slot, 0, .42).setY(.029)} night={night} width={2.45} strength={.82} />}
      {plot.zen && plot.zen !== 'off' && <group position={plotToWorld(plot.slot, 0, 1.22)} rotation={[0,place.ry,0]}>
        <ZenGarden pattern={plot.zen} />
      </group>}
      {lit > 0 && !machiya && (
        <sprite position={[home.x, 0.9, home.z]} scale={[3, 3, 1]}>
          <spriteMaterial map={glowTexture()} color="#ffcf7a" transparent opacity={Math.min(0.6, 0.35 * lit + (resident?.working ? 0.2 : 0))} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
      {resident?.working && <WorkSmoke at={home} />}
      {plot.build && <HomeSite at={home} ry={place.ry} build={plot.build} showLabel={showLabel && showName} night={night} snowy={snowy} />}
      {(plot.sets?.length ?? 0) > 0 && <SetOrbs at={home} colors={plot.sets!.map((s) => COLLECTION_BY_ID.get(s)?.color ?? '#ffffff')} />}
      {plot.spotlight && <Spotlight at={home} />}
      {guests.length > 0 && <GuestFamiliars slot={plot.slot} ry={place.ry} guests={guests} showLabel={showLabel} />}
      {(resident?.familiars ?? 0) >= 2 && (
        // The trade workshop takes the left front corner when it stands: the pen then moves to the front, by the path.
        <FamiliarPen at={hasWorkshop ? plotToWorld(plot.slot, -0.1, 2.25) : plotToWorld(plot.slot, -1.3, 1.6)} ry={place.ry} familiars={resident?.pen ?? []} />
      )}
      {(plot.garden ?? 0) > 0 && (
        <group position={plotToWorld(plot.slot, 1.5, 1.6)} rotation={[0, place.ry, 0]}>
          <Vox model={`garden:${plot.garden}`} parts={() => gardenParts(plot.garden ?? 0)} />
        </group>
      )}
      {seed && hasStable(resident?.stable) && (
        <Stable at={plotToWorld(plot.slot, ...stableLocal(plot.slot, seed))} ry={place.ry} guest={resident.stable} night={night} light={economize} />
      )}
      {resident?.workshop && resident.workshop.level > 0 && (
        <Workshop trade={resident.workshop.trade} level={resident.workshop.level} at={plotToWorld(plot.slot, -1.5, 1.6)}
          rotation={place.ry} night={night} working={resident.working} snowy={snowy === true} />
      )}
      {/* Name sign in front of the home: always says whose plot it is. */}
      <group position={sign} rotation={[0, place.ry, 0]}>
        {plot.paint === 'gold' && <group position={[0,.97,0]}>
          <mesh><octahedronGeometry args={[.14,0]}/><meshStandardMaterial color="#ffca52" emissive="#ffa31f" emissiveIntensity={.48} metalness={.38} roughness={.28} /></mesh>
          <mesh rotation={[0,0,Math.PI/4]}><torusGeometry args={[.17,.022,5,8]}/><meshStandardMaterial color="#ffde85" emissive="#ffb21d" emissiveIntensity={.29} /></mesh>
        </group>}
        {plot.stickers?.map((sticker, i) => <GuestSeal key={i} sticker={sticker} index={i} />)}
        <Vox model={`sign:${plot.color}`} parts={() => signParts(plot.color)} />
      </group>
      {showLabel && showName && resident && (!resident.atHome || plot.spotlight) && (
        <Html position={[sign.x, 0.95, sign.z]} zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
          <div className="label3d plot-sign">
            <span className="tag">
              <i style={{ background: plot.color }} />
              {plot.spotlight ? '🏆 ' : '🏡 '}
              {resident.name}
              {(plot.homeVotes ?? 0) > 0 && <b style={{ color: '#ffd166' }}>♥{plot.homeVotes}</b>}
            </span>
          </div>
        </Html>
      )}
      {plot.islet && <FlyingIslet slot={plot.slot} ry={place.ry} season={snowy ? 'yuki' : season} night={night} decor={plot.decor.filter((d) => d.spot >= RULES.islet.firstSpot)} />}
      {plot.decor.filter((d) => d.spot < RULES.islet.firstSpot).map((d) => {
        const spot = DECOR_SPOTS[d.spot] ?? DECOR_SPOTS[0]!;
        const pos = plotToWorld(plot.slot, spot[0], spot[1]);
        const item = ITEM_BY_ID.get(d.item);
        const rare = item?.capsule === 'epic' || item?.capsule === 'legendary' ? item.capsule : null;
        // Forged items always sparkle: gold for shiny, violet for mythic (which also float).
        const shiny = !!item?.forgedFrom;
        const mythic = d.item.startsWith('mythic_');
        if (item?.slot === 'pet') {
          // Out for a walk with its human.
          if (along?.spot === d.spot && resident && walkers.has(resident.handle)) return null;
          const idx = petSpots.indexOf(d);
          return <Pet light={economize} key={`${d.item}-${d.spot}`} id={d.item} home={pos} age={d.age ?? 0} night={night} rare={rare}
            owner={resident?.handle} life={d.pet} peer={atSpot(petSpots[idx ^ 1]?.spot)} pond={atSpot(pond?.spot)} snowy={snowy} />;
        }
        const stoneLantern = detailedGraphics && d.item === 'stone_lantern';
        const twinLantern = detailedGraphics && d.item === 'paired_lantern';
        const glows = (!stoneLantern && d.item === 'stone_lantern') || d.item === 'golden_lantern' || d.item === 'arcade_cabinet';
        // Living decorations keep growing for two months.
        const living = d.item === 'sakura_tree' || d.item === 'bamboo' || d.item === 'bonsai';
        const grow = living ? 0.75 + Math.min(1, (d.age ?? 0) / 60) * 0.5 : 1;
        // Rare capsule prizes are drawn bigger, with their own little effect (looks only).
        const scale = grow * (rare === 'legendary' ? 1.7 : rare === 'epic' ? 1.5 : 1);
        if (simple) return <Vox original key={`${d.item}-${d.spot}`} model={`decor:${d.item}:${snowy ? 'yuki' : season}`}
          parts={() => decorParts(d.item, snowy ? 'yuki' : season)} position={pos} rotation={[0, place.ry, 0]} scale={scale} castShadow={false}/>;
        return (
          <group key={`${d.item}-${d.spot}`} name={`decor:${plot.slot}:${d.spot}`}>
            {mythic ? (
              <Floating position={pos} ry={place.ry} scale={scale}>
                <Vox model={`decor:${d.item}:${season}`} parts={() => decorParts(d.item, season)} />
              </Floating>
            ) : d.item === 'golden_maneki' ? (
              <Beckoning position={pos} ry={place.ry} scale={scale}>
                <Vox model={`decor:${d.item}:${season}`} parts={() => decorParts(d.item, season)} />
              </Beckoning>
            ) : (
              <Vox model={`decor:${d.item}:${snowy ? 'yuki' : season}`} parts={() => decorParts(d.item, snowy ? 'yuki' : season)}
                position={pos} rotation={[0, place.ry, 0]} scale={scale} night={night} />
            )}
            {(stoneLantern || twinLantern || (detailedGraphics && d.item === 'golden_lantern')) && (
              <LanternPool at={[pos.x, .024, pos.z]} night={night} width={stoneLantern || twinLantern ? 1.52 : 2.15} />
            )}
            {rare && <Sparkles count={rare === 'legendary' ? 16 : 10} scale={[1.2, 1.4, 1.2]} position={[pos.x, 0.7, pos.z]} size={3} speed={0.4} color={item?.color ?? '#ffd166'} />}
            {shiny && <Sparkles count={mythic ? 20 : 12} scale={[1.1, 1.3, 1.1]} position={[pos.x, 0.7, pos.z]} size={mythic ? 4 : 3.5} speed={0.5} color={mythic ? '#c9a0ff' : '#ffd166'} />}
            {(glows || (d.item === 'spirit_fox_statue' && night > 0.2)) && night > 0.2 && (
              <sprite position={[pos.x, d.item === 'spirit_fox_statue' ? 1 : 0.8, pos.z]} scale={d.item === 'spirit_fox_statue' ? [2.6, 2.6, 1] : [1.8, 1.8, 1]}>
                <spriteMaterial
                  map={glowTexture()}
                  color={d.item === 'arcade_cabinet' ? '#7ee0ff' : d.item === 'spirit_fox_statue' ? '#bfe9ff' : '#ffd27a'}
                  transparent
                  opacity={0.6 * night}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </sprite>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** A home under construction: scaffolding that rises with every finished task, and its progress. */
function HomeSite({ at, ry, build, showLabel, night, snowy }: {
  at: THREE.Vector3; ry: number; build: { tier: number; done: number; need: number }; showLabel: boolean; night: number; snowy: boolean;
}) {
  const pct = Math.min(1, build.done / Math.max(1, build.need));
  const h = 6 + Math.round(pct * 10) * 2;
  const scale = h * V / 1.75;
  return (
    <group position={[at.x, 0, at.z]} rotation={[0, ry, 0]}>
      <group scale-y={scale}>
        <Landmark id="home_scaffold" night={night} snowy={snowy} fallback={
          <Vox original scale-y={1 / scale}
            model={`home-scaffold:${h}`}
            parts={() => {
              const parts: [number, number, number, number, number, number, string][] = [];
              for (const x of [-9, 9]) for (const z of [-8, 8]) parts.push([x - 0.4, 0, z - 0.4, 0.8, h, 0.8, '#c49a50']);
              for (let y = 4; y < h; y += 4) {
                parts.push([-9, y, -8.4, 18, 0.5, 0.8, '#a0703c']);
                parts.push([-9, y, 7.6, 18, 0.5, 0.8, '#a0703c']);
              }
              parts.push([7, 0, 9, 3, 1.5, 2, '#d8b46a'], [7.4, 1.5, 9.3, 2.2, 1, 1.4, '#c49a50']);
              return parts;
            }}
          />
        } />
      </group>
      <ConstructionMarker y={(h + 2) * V + (showLabel ? .98 : .72)} ratio={pct} />
      {showLabel && (
        <Html position={[0, (h + 2) * V, 0]} zIndexRange={[14, 0]} style={{ pointerEvents: 'none' }}>
          <div className="label3d">
            <span className="tag work-label">
              🏗 {Math.floor(pct * 100)}% · {build.done}/{build.need}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** A small wooden sign in the owner's color in front of every home. */
function signParts(color: string): [number, number, number, number, number, number, string][] {
  return [
    [-0.4, 0, -0.4, 0.8, 5, 0.8, '#8d6e4a'],
    [-2.6, 4.2, -0.3, 5.2, 2.6, 0.6, '#c9a66b'],
    [-2.2, 4.6, 0.31, 4.4, 1.8, 0.1, color],
  ];
}

/** The golden maneki-neko greets passers-by: a gentle beckoning sway. */
function Beckoning({ position, ry, scale, children }: { position: THREE.Vector3; ry: number; scale: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    const t = performance.now() / 1000;
    ref.current.rotation.set(Math.max(0, Math.sin(t * 3)) * 0.12, ry + Math.sin(t * 1.5) * 0.15, 0);
  });
  return (
    <group ref={ref} position={position} scale={scale}>
      {children}
    </group>
  );
}

/** Mythic forged items hover above the ground and turn slowly. */
function Floating({ position, ry, scale, children }: { position: THREE.Vector3; ry: number; scale: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    const t = performance.now() / 1000;
    ref.current.position.set(position.x, 0.25 + Math.sin(t * 1.4) * 0.08, position.z);
    ref.current.rotation.set(0, ry + t * 0.4, 0);
  });
  return (
    <group ref={ref} position={position} scale={scale}>
      {children}
    </group>
  );
}

const ISLET_Y = 3.4;

/** Where the islet's decorations stand, in islet-local units (front = +z, toward the home). */
const ISLET_SPOTS: readonly [number, number][] = [
  [-0.6, -0.45],
  [0.6, -0.45],
  [-0.7, 0.55],
  [0.7, 0.55],
];

/** The flying islet: grass on a rocky cone, a path of floating stepping stones from the back of the plot. */
function isletParts(): Part[] {
  const parts: Part[] = [];
  const layers: [number, number, string][] = [
    [14, 2, '#7cc36b'],
    [14, 2, '#8a6a45'],
    [12, 2, '#7d6b5a'],
    [10, 2, '#6f6355'],
    [7, 2, '#655a4f'],
    [4, 2, '#5c5248'],
    [2, 2, '#544b42'],
  ];
  let y = 0;
  for (const [r, h, color] of layers) {
    y -= h;
    for (let z = -r; z < r; z++) {
      const hw = Math.floor(Math.sqrt(r * r - (z + 0.5) ** 2));
      if (hw > 0) parts.push([-hw, y, z, hw * 2, h, 1, color]);
    }
  }
  // A small stone lantern and a tuft of flowers make it read as a garden even when empty.
  parts.push([-11, 0, -3, 2, 1, 2, '#e9f2c9'], [9, 0, 4, 2, 1, 2, '#ffd1e8'], [10, 0, -6, 1, 1, 1, '#fff3a3']);
  return parts;
}
function stoneParts(): Part[] {
  return [
    [-3, -2, -3, 6, 2, 6, '#7d6b5a'],
    [-3, 0, -3, 6, 1, 6, '#7cc36b'],
  ];
}

const isletCover = (season: SeasonTheme) => (season === 'yuki' ? ':snow' : season === 'momiji' ? ':autumn' : '');
function FlyingIslet({ slot, ry, season, night, decor }: { slot: number; ry: number; season: SeasonTheme; night: number; decor: PlotView['decor'] }) {
  const ref = useRef<THREE.Group>(null);
  const [ix, iz] = useMemo(() => isletLocal(slot), [slot]);
  const center = useMemo(() => plotToWorld(slot, ix, iz), [slot, ix, iz]);
  // Stepping stones from the back of the plot up to the islet.
  const stones = useMemo(() => [0.25, 0.5, 0.75].map((f) => ({ at: plotToWorld(slot, ix * f, -2.8 - f * (-2.8 - iz) * 0.62), y: 0.6 + f * 2.4 })), [slot, ix, iz]);
  // High enough that tents of waiting spirits and walking spirits pass underneath.
  useFrame(() => {
    if (ref.current) ref.current.position.y = ISLET_Y + Math.sin(performance.now() / 1250) * 0.12;
  });
  return (
    <group>
      {stones.map((st, i) => (
        <group key={i} position={[st.at.x, st.y, st.at.z]} rotation={[0, ry, 0]}>
          <Vox model={`home-islet-stone${isletCover(season)}`} parts={stoneParts} />
          {detailedGraphics && <LanternPool at={[0, .031, 0]} night={night} width={.71} strength={.72} />}
        </group>
      ))}
      <group ref={ref} position={[center.x, ISLET_Y, center.z]} rotation={[0, ry, 0]}>
        <Vox model={`home-islet${isletCover(season)}`} parts={isletParts} />
        {detailedGraphics && <LanternPool at={[0, .022, 1.27]} night={night} width={.77} strength={.83} />}
        {decor.map((d) => {
          const [lx, lz] = ISLET_SPOTS[d.spot - RULES.islet.firstSpot] ?? ISLET_SPOTS[0]!;
          const pet = ITEM_BY_ID.get(d.item)?.slot === 'pet';
          return pet ? (
            <Vox key={`${d.item}-${d.spot}`} model={`pet:${d.item}`} parts={() => petParts(d.item)} position={[lx, 0, lz]} />
          ) : (
            <Vox key={`${d.item}-${d.spot}`} model={`decor:${d.item}:${season}`} parts={() => decorParts(d.item, season)} position={[lx, 0, lz]} />
          );
        })}
      </group>
    </group>
  );
}

/** Collections complete: colored orbs circling slowly above the home. */
function SetOrbs({ at, colors }: { at: THREE.Vector3; colors: string[] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = performance.now() / 2500;
  });
  return (
    <group ref={ref} position={[at.x, 2.9, at.z]}>
      {colors.flatMap((c, i) =>
        [0, 1].map((k) => {
          const a = ((i * 2 + k) / (colors.length * 2)) * Math.PI * 2;
          return (
            <sprite key={`${i}-${k}`} position={[Math.cos(a) * 1.4, Math.sin(a * 2) * 0.2, Math.sin(a) * 1.4]} scale={[0.7, 0.7, 1]}>
              <spriteMaterial map={glowTexture()} color={c} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
            </sprite>
          );
        }),
      )}
    </group>
  );
}

/** Last week's most beautiful home: a soft beam of light from the sky. */
function Spotlight({ at }: { at: THREE.Vector3 }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }), []);
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    mat.opacity = 0.12 + Math.sin(performance.now() / 900) * 0.04;
  });
  return (
    <group position={[at.x, 0, at.z]}>
      <mesh ref={ref} position={[0, 6, 0]} material={mat}>
        <cylinderGeometry args={[0.6, 2.4, 12, 24, 1, true]} />
      </mesh>
      <Sparkles count={20} scale={[3, 5, 3]} position={[0, 2.5, 0]} size={3} speed={0.3} color="#fff3a3" />
    </group>
  );
}

/** While the spirit works, a little smoke rises from the home. */
function WorkSmoke({ at }: { at: THREE.Vector3 }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = performance.now() / 1000;
    ref.current?.children.forEach((c, i) => {
      const k = (t * 0.3 + i / 4) % 1;
      c.position.set(0.3 + Math.sin(t + i) * 0.15, 2.2 + k * 1.6, 0);
      const { material } = c as THREE.Sprite;
      material.opacity = 0.5 * (1 - k) * Math.min(1, k * 6);
      material.rotation = i * 1.7 + k * (i % 2 ? 1.1 : -1.1);
      c.scale.setScalar(0.4 + k * 0.8);
    });
  });
  return (
    <group ref={ref} position={[at.x, 0, at.z]}>
      {Array.from({ length: 4 }, (_, i) => (
        <sprite key={i}>
          <spriteMaterial map={mistTexture()} color="#e8e8f0" transparent depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

/**
 * The pen next to the home: when the spirit goes to work with one AI, the familiars of its other AIs stay here,
 * strolling inside the fence (koi and wisps hover low), until their own AI works or the spirit comes home.
 */
function FamiliarPen({ at, ry, familiars }: { at: THREE.Vector3; ry: number; familiars: { model: string; minutes: number }[] }) {
  return (
    <group position={at} rotation={[0, ry, 0]}>
      <Vox model="familiar-pen" parts={penParts} />
      {familiars.slice(0, 4).map((f, i) => (
        <PenFamiliar key={`${f.model}-${i}`} model={f.model} minutes={f.minutes} index={i} />
      ))}
    </group>
  );
}

function PenFamiliar({ model, minutes, index }: { model: string; minutes: number; index: number }) {
  const f = familiarFor(model);
  const stage = familiarStage(minutes);
  const scale = [0.6, 0.72, 0.85, 0.95][stage]!;
  // Birds walk in the pen like the others; only the koi and the wisp have no legs.
  const floats = f.species === 'koi' || f.species === 'wisp';
  const ref = useRef<THREE.Group>(null);
  const st = useRef({ x: index % 2 ? 0.3 : -0.3, z: index < 2 ? -0.2 : 0.2, gx: 0, gz: 0, next: 0, phase: index * 1.3 });
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const s = st.current;
    const t = performance.now() / 1000;
    if (t > s.next) {
      s.gx = (Math.random() - 0.5) * 1.0;
      s.gz = (Math.random() - 0.5) * 0.75;
      s.next = t + 5 + Math.random() * 9;
    }
    const dx = s.gx - s.x;
    const dz = s.gz - s.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.04) {
      const step = Math.min(d, 0.5 * Math.min(dt, 0.1));
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
      g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 7));
    }
    g.position.set(s.x, floats ? 0.45 + Math.sin(t * 2 + s.phase) * 0.06 : 0, s.z);
  });
  return (
    <group ref={ref}>
      <Vox model={`familiar:${f.species}:${f.color}${stage === 3 ? ':legend' : ''}`} parts={() => familiarParts(f.species, f.color, stage === 3)} scale={scale} />
    </group>
  );
}

/**
 * Familiars of friends visiting this home: they sniff around in front of it (one may leave with an item).
 * A small "👀" bubble tells whose familiar it is.
 */
function GuestFamiliars({ slot, ry, guests, showLabel }: { slot: number; ry: number; guests: FamiliarGuest[]; showLabel: boolean }) {
  return (
    <group position={plotToWorld(slot, 0.9, 0.3)} rotation={[0, ry, 0]}>
      {guests.slice(0, 3).map((g, i) => (
        <group key={`${g.model}-${g.from}-${i}`} position={[(i - (Math.min(guests.length, 3) - 1) / 2) * 0.7, 0, 0]}>
          <PenFamiliar model={g.model} minutes={g.minutes} index={i} />
          {showLabel && (
            <Html position={[0, 0.9, 0]} center zIndexRange={[11, 0]} style={{ pointerEvents: 'none' }}>
              <div className="label3d">
                <span className="tag">👀 {g.from}</span>
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  );
}

/** Pets grow: small as babies, full size as adults. Rare ones shine (the moon rabbit glows at night). */
function Pet({ id, home, age, night = 0, rare = null, life, owner, peer, pond, snowy, light }: {
  light: boolean;
  id: string; home: THREE.Vector3; age: number; night?: number; rare?: string | null;
  life?: PetLook; owner?: string; peer?: THREE.Vector3; pond?: THREE.Vector3; snowy: boolean;
}) {
  const spirits = useContext(HomeSpirits);
  const trait = life?.trait ?? 'keen';
  const bond = life?.bond ?? 0;
  const youth = 1 - Math.min(1, Math.max(0, age) / RULES.petAdultDays);
  const growth = .6 + .2 * Math.min(1, age / RULES.petYoungDays)
    + .2 * THREE.MathUtils.clamp((age - RULES.petYoungDays) / (RULES.petAdultDays - RULES.petYoungDays), 0, 1);
  const reduced = useReducedMotion();
  const affection = useRef(0);
  const talk = useRef(performance.now() / 1000 + 3 + Math.random() * 20);
  const rabbit = id.includes('rabbit');
  const cat = id === 'neko' || id === 'red_panda';
  const lively = id === 'shiba' || rabbit;
  const personality = { shy: .24, dreamy: 0, playful: 1, keen: .65 }[trait];
  const speed = (lively ? 1.45 : cat ? .76 : 1) * (.8 + personality*.4);
  const ref = useRef<THREE.Group>(null);
  const st = useRef({ goal: home.clone(), pos: home.clone(), next: 0, up: 0 });
  const act = useRef<PetAct>({});
  const flying = id === 'baby_dragon' || id === 'ltd_lucky_crane' || id === 'ltd_uguisu';
  const splash = useRef<THREE.Mesh>(null);
  const drink = useRef(false);
  useFrame((frame, dt) => {
    const g = ref.current;
    if (!g || !onStage(frame,g,4)) return;
    const s = st.current;
    const t = performance.now() / 1000;
    const joy = Math.max(0,affection.current-t);
    // Whoever walks past hears it now and then; asleep it is quiet.
    if (t > talk.current) {
      talk.current = t + nextCall();
      if (night < .68) petVoice(id, hearing(s.pos.x, s.pos.z) * .8, youth > .5);
    }
    const friend = owner && spirits?.get(owner);
    const cycle = (t + Math.abs(home.x)) % (trait === 'playful' ? 14 : 19);
    const greeting = !!friend && cycle < (bond > 0 ? 5 : 2) && friend.position.distanceToSquared(home) < 16;
    const meet = peer && peer.distanceToSquared(home) < 10 && t % 22 < 6 && trait !== 'shy';
    const resting = reduced || (night > .68 && !joy && !id.includes('moon') && !id.includes('kitsune'));
    if (resting) {
      s.goal.copy(home);
      s.next = 0;
      if (reduced) s.pos.copy(home);
    } else if (friend && greeting) {
      s.goal.copy(friend.position).lerp(home, trait === 'shy' ? .54 : .28);
      s.next = t;
    } else if (meet && peer) {
      s.goal.copy(home).lerp(peer, .34);
      s.next = t;
    } else if (pond && pond.distanceToSquared(home) < 10 && cycle > 10 && cycle < 14) {
      s.goal.copy(pond).lerp(home,.35);
      s.next = t;
    } else if (t > s.next) {
      const a = Math.random() * Math.PI * 2;
      const radius = trait === 'shy' ? .62 : trait === 'dreamy' ? .94 : 1.4;
      s.goal.set(home.x + Math.cos(a) * radius, 0, home.z + Math.sin(a) * radius);
      s.next = t + (3 + Math.random() * 5) / speed;
    }
    const dx = s.goal.x - s.pos.x;
    const dz = s.goal.z - s.pos.z;
    const d = Math.hypot(dx, dz);
    const moving = d > 0.05;
    if (moving) {
      const step = Math.min(d, speed * Math.min(dt, 0.1));
      s.pos.x += (dx / d) * step;
      s.pos.z += (dz / d) * step;
      g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
    }
    // It turns to its human or to its friend only when they are behind it: for the rest the head is enough.
    const face = !moving && !resting ? (greeting && friend ? friend.position : meet ? peer : undefined) : undefined;
    const toward = face && Math.atan2(face.x - s.pos.x, face.z - s.pos.z);
    if (toward !== undefined && Math.cos(toward - g.rotation.y) < .6) g.rotation.y = turn(g.rotation.y, toward, Math.min(1, dt * 3));
    drink.current = !!pond && !resting && !moving && s.pos.distanceToSquared(pond) < 1.4;
    if (splash.current) {
      splash.current.visible = drink.current;
      splash.current.scale.setScalar(.14 + (t % 1.2)*.23);
    }
    const sleep = resting && !moving && !reduced;
    s.up += ((flying && !resting ? .9 : 0) - s.up) * Math.min(1, dt * 3);
    act.current.air = s.up > .12;
    act.current.mood = joy ? 'joy' : drink.current ? 'drink' : sleep ? 'asleep' : null;
    act.current.look = toward === undefined ? null : { yaw: toward, up: greeting ? .8 : 0 };
    act.current.eager = greeting ? 1 : 0;
    g.position.set(s.pos.x, s.up, s.pos.z);
  });
  return (
    <>
    {!light && !reduced && !flying && detailedGraphics && <PawTrail pet={ref} snowy={snowy} />}
    {pond && !reduced && <mesh ref={splash} position={[pond.x, .21, pond.z]} rotation={[-Math.PI/2,0,0]} visible={false}>
      <ringGeometry args={[.9,1,18]}/><meshBasicMaterial color="#e0ffff" transparent opacity={.8} depthWrite={false}/>
    </mesh>}
    <group ref={ref} onClick={e=>{
      if (e.delta > 5 || reduced) return;
      e.stopPropagation();
      affection.current = performance.now()/1000 + Math.PI/4;
      petVoice(id, 1, youth > .5);
    }}>
      <PetCoat.Provider value={bond>=RULES.petCharms[3]?2:bond>=RULES.petCharms[2]?1:0}>
      <YoungPet.Provider value={youth}>
        <Vox model={`pet:${id}`} parts={() => petParts(id)} act={act} scale={growth} castShadow={!light} />
      </YoungPet.Provider>
      </PetCoat.Provider>
      {light && !flying && detailedGraphics && <ContactShadow width={.8 * growth} depth={1.05 * growth} />}
      {life && life.charm !== 'none' && <PetCharmMesh charm={life.charm} height={growth * (rabbit ? 1.16 : .92) + .15} />}
      {bond >= RULES.petCharms[2] && <sprite position={[0,.16,0]} scale={[1.3,.46,1]}>
        <spriteMaterial map={glowTexture()} color={bond >= RULES.petCharms[3] ? '#ffd264' : '#a4e7fc'} transparent opacity={.68} blending={THREE.AdditiveBlending} depthWrite={false}/>
      </sprite>}
      {rare && <Sparkles count={8} scale={[0.9, 0.9, 0.9]} position={[0, 0.4, 0]} size={2.5} speed={0.4} color={rare === 'legendary' ? '#e9ecff' : '#ffd166'} />}
      {id === 'moon_rabbit' && night > 0.2 && (
        <sprite position={[0, 0.4, 0]} scale={[1.6, 1.6, 1]}>
          <spriteMaterial map={glowTexture()} color="#d6dcff" transparent opacity={0.7 * night} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
    </group>
    </>
  );
}

const publicWorks = ['well', 'notice_board', 'shrine', 'ramen_alley', 'onsen', 'arcade_hall', 'great_torii', 'sky_pagoda', 'sky_bridge'] as const;

function Works({ done, night, rings, snowy }: { done: Set<string>; night: number; rings: number; snowy: boolean }) {
  return (
    <group>
      {done.has('paper_lanterns') &&
        LANTERN_POSTS.map((p, i) => (
          <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.ry, 0]}>
            <Landmark id="lantern_post" night={night} snowy={snowy}
              fallback={<Vox original model="work:paper_lantern_post" parts={() => workParts('paper_lantern_post')} />} />
            {detailedGraphics && <LanternPool at={[.271, .026, 0]} night={night} />}
            {night > .25 && (
              <sprite position={[.271, .90, 0]} scale={[2.1, 2.1, 1]}>
                <spriteMaterial map={glowTexture()} color="#ffad70" transparent opacity={.56 * night} depthWrite={false} blending={THREE.AdditiveBlending} />
              </sprite>
            )}
          </group>
        ))}
      {publicWorks.map(id => {
        if (!done.has(id)) return null;
        const p = workPlace(id, rings);
        return (
          <group key={id} position={[p.x, p.y ?? 0, p.z]} rotation={[0, p.ry, 0]}>
            <Landmark id={id} night={night} snowy={snowy}
              fallback={<Vox original model={`work:${id}`} parts={() => workParts(id)} />} />
            {detailedGraphics && id === 'shrine' && <LanternPool at={[0, .03, 1.36]} night={night} width={2.6} strength={.77} />}
            {detailedGraphics && id === 'ramen_alley' && <>
              <LanternPool at={[.13, .03, .83]} night={night} width={1.68} strength={.67} />
              <LanternPool at={[1.82, .03, .83]} night={night} width={1.68} strength={.67} />
            </>}
            {id === 'onsen' && <Steam />}
          </group>
        );
      })}
    </group>
  );
}

function Steam() {
  const ref = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  useFrame(({ clock }) => {
    const t = reducedMotion ? 1.4 : clock.elapsedTime;
    ref.current?.children.forEach((cloud, i) => {
      const phase = (t * .17 + i / 5) % 1;
      cloud.position.set(Math.sin(i * 2.1) * .69 + phase * .4, .32 + phase * 1.49, Math.cos(i * 1.7) * .39);
      const { material } = cloud as THREE.Sprite;
      material.opacity = Math.sin(phase * Math.PI) ** .8 * .72;
      material.rotation = i * 1.9 + phase * (i % 2 ? .9 : -.9);
      cloud.scale.set(.42 + phase * .85, .55 + phase * 1.15, 1);
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: 5 }, (_, i) => (
        <sprite key={i} raycast={() => {}}>
          <spriteMaterial map={mistTexture()} color="#eef4f6" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

/** Scaffolding where the island's current public work is being built. */
function Construction({ work, lang, showLabel, rings, night, snowy }: {
  work: WorkView; lang: 'en' | 'it'; showLabel: boolean; rings: number; night: number; snowy: boolean;
}) {
  const hint = strings(lang).worksUi.workHint(work.cost);
  const p = workPlace(work.id, rings);
  const pct = Math.min(100, Math.floor((work.funded / work.cost) * 100));
  const def = WORK_BY_ID.get(work.id);
  const h = 4 + Math.floor((pct / 100) * 10);
  const scaffoldHeight = .50 + h / 21;
  return (
    <group position={[p.x, p.y ?? 0, p.z]} rotation={[0, p.ry, 0]}>
      {work.id !== 'stone_paths' && work.id !== 'paper_lanterns' && (
        <group scale-y={scaffoldHeight}>
          <Landmark id="scaffold" night={night} snowy={snowy} fallback={
            <Vox original scale-y={1 / scaffoldHeight} model={`public-scaffold:${h}`} parts={() => {
              const parts: Part[] = [];
              for (const x of [-6, 6]) for (const z of [-5, 5]) parts.push([x - .4, 0, z - .4, .8, h, .8, '#c49a50']);
              for (let y = 3; y < h; y += 3) {
                parts.push([-6, y, -5.4, 12, .5, .8, '#a0703c']);
                parts.push([-6, y, 4.6, 12, .5, .8, '#a0703c']);
              }
              parts.push([-4, 0, -3, 8, 1.2, 6, '#9a9a92']);
              return parts;
            }} />
          } />
        </group>
      )}
      {showLabel && (
        <Html position={[0, (h + 4) * V, 0]} zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
          <div className="label3d">
            <span className="tag work-label">
              🏗 {def?.name[lang] ?? work.id} · {pct}%{!detailedGraphics && ` · ${work.funded}/${work.cost}`}
              <Hint text={hint} />
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** Small decorative copies of the other islands, floating far away. */
export function DistantIsland({ id, position, name, population, onClick, season, night }: {
  id: number; position: [number, number, number]; name: string; population: number; onClick: () => void; season: SeasonTheme; night: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = position[1] + (reducedMotion ? 0 : Math.sin(clock.elapsedTime * .63 + id) * .45);
  });
  const top = season === 'yuki' ? '#eef3fa' : '#7ccf6a';
  return (
    <group ref={ref} position={position} onClick={(e) => (e.stopPropagation(), onClick())}>
      {detailedGraphics ? <HorizonVillage id={id} population={population} season={season} night={night} /> : <Vox
        model={`mini-island:${season}`}
        parts={() => {
          const p: [number, number, number, number, number, number, string][] = [];
          for (let i = 0; i < 6; i++) {
            const w = 40 - i * 6.5;
            p.push([-w / 2, -i * 4 - 4, -w / 2, w, 4, w, i === 0 ? '#8a6a4a' : '#6e6a7a']);
          }
          p.push([-20, 0, -20, 40, 2, 40, top]);
          p.push([-2, 2, -2, 4, 14, 4, '#6b4f3a'], [-9, 14, -9, 18, 8, 18, season === 'sakura' ? '#ffb7c5' : '#5bbf5f']);
          return p;
        }}
        scale={2}
        castShadow={false}
      />}
      <Html position={[0, detailedGraphics ? 4 : 9, 0]} center zIndexRange={[10, 0]}>
        <button className="chip" style={{ cursor: 'pointer', color: '#fff6df', background: '#203c4cee', borderColor: '#ebc782', boxShadow: '0 2px 6px #1b1b3238' }} onClick={onClick}>
          {name} · {population}
        </button>
      </Html>
    </group>
  );
}

/** Shared enamel pins. Only the ten guestbook designs can allocate a texture. */
const sealMaps = new Map<string, THREE.CanvasTexture>();
function sealTexture(id: string) {
  const existing = sealMaps.get(id);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff1ce';
  ctx.beginPath(); ctx.roundRect(4, 4, 248, 120, 46); ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = id === 'sakura' || id === 'love' ? '#ff779d' : id === 'nya' ? '#edab4c' : '#4fa79c';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#512743';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText(STICKER_BY_ID.get(id)!, 128, 69, 215);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  sealMaps.set(id, texture);
  return texture;
}
function GuestSeal({ sticker, index }: { sticker: string; index: number }) {
  if (!STICKER_BY_ID.has(sticker)) return null;
  return <mesh position={[(index - 1) * .225, .69, .085]} rotation={[0,0,(index-1)*.12]}>
    <planeGeometry args={[.246,.127]} />
    <meshBasicMaterial map={sealTexture(sticker)} alphaTest={.34} side={THREE.DoubleSide}/>
  </mesh>;
}
