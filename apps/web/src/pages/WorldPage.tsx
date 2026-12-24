import { townNow } from '../townClock';
import { WalkSign } from '../components/WalkSign';
import { newSky, type SkyMode } from '../three/skyPlay';
import { newSteering, type Door } from '../three/walkGround';
import type { Pose, WorldShutter } from '../three/PhotoCapture';
import { DistrictMap, type MapTarget } from '../components/DistrictMap';
import { aiNames } from '../modelName';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ARCHETYPES, ITEM_BY_ID, PUBLIC_WORKS, RANKS, RULES, TRADES, WORK_BY_ID, YOKAI, islandName, type AgentView, type IslandEvent, type RingTheme, type WorldSnapshot } from '@towncoded/shared';
import { duration, fmt, timeAgo, useLang } from '../i18n';
import { whyNot } from '../why';
import { Guard } from '../components/Guard';
import { setPlaying } from '../playing';
import { workshopLine } from '../components/workshop';
import { navigate, useQuery } from '../router';
import { useWorld } from '../useWorld';
import { api, type Activities, type Leaderboard, type SessionInfo } from '../api';
import { Hint } from '../components/Hint';
import { ChatDock } from '../components/ChatDock';
import { Failed } from '../components/Failed';
import { GameIcon } from '../components/GameIcon';
import { detailedGraphics } from '../three/graphics';
import type { IslandView } from '../three/WorldScene';
import './island-graphics.css';
import './island-bar.css';
import '../components/home-walk.css';
import { TopNav } from '../components/TopNav';
import { OmikujiCard, PLAY_PART, TourLesson, SocialButtons, SurpriseBanner, TipCard, placeHref, useGuide, type GuideTools, type Place } from '../components/Guide';
import { AbyssCalls } from '../components/AbyssHud';
import { FightWatch } from '../components/FightHud';
import { useInPit } from '../three/abyss';
import { useAlone } from '../three/alone';
import { Modal } from '../components/Modal';
import { askNumber } from '../components/ConfirmHost';
import { InteriorPanel } from '../components/InteriorPanel';
import { ActivitiesPanel } from '../components/ActivitiesPanel';
import { StableModal } from '../components/StablePanel';
import { TreasuryPanel } from '../components/TreasuryPanel';
import { RingVote } from '../components/RingVote';
import { DailyMissions, scrollWhenReady } from '../components/DailyMissions';
import { LanternModal, LanternWriter, useLanterns } from '../components/Lanterns';
import { useSfx } from '../sfx';
import { RankGrid } from '../components/Ranks';
import { enrich, RARITY } from '../components/feed';
import { nightAmount } from '../three/Atmosphere';
import { previewHour, previewWeatherKind, skyHour, useViewerSky } from '../viewerSky';
import { useNature } from '../nature';
import { setMood, setSoundPref, soundPref, startAmbient, stopAmbient } from '../sound';

const SkyGames = lazy(() => import('../three/SkyGames'));
const WalkHud = lazy(() => import('../components/WalkHud'));
const AbyssStage = lazy(() => import('../components/AbyssStage'));
const HomeWalkHud = lazy(() => import('../components/HomeWalkHud'));
const WorldScene = lazy(() => import('../three/WorldScene').then((m) => ({ default: m.WorldScene })));

const WEATHER_ICON = { clear: 'sun', cloudy: 'cloudy', fog: 'fog', rain: 'rain', snow: 'snow', storm: 'storm' } as const;
const WEATHER_IT = { clear: 'Sereno', cloudy: 'Nuvoloso', fog: 'Nebbia', rain: 'Pioggia', snow: 'Neve', storm: 'Temporale' };
const SEASON_ICON = { sakura: 'sakura', matsuri: 'paper-lamp', momiji: 'momiji', yuki: 'snow' } as const;


type Spot = { handle: string; name: string; island: number | null; status: string };

export default function WorldPage({ island }: { island: number }) {
  const { t, lang } = useLang();
  const { world, status, clockOffset, online } = useWorld(island);
  // Shareable links: /world?focus=handle opens the island centered on that spirit.
  const [selected, setSelected] = useState<string | null>(() => new URLSearchParams(location.search).get('focus'));
  const [camera, setCamera] = useState<{ view: IslandView }>({ view: 'panorama' });
  const [mapTarget, setMapTarget] = useState<MapTarget | null>(null);
  const selectSpirit = (handle: string | null) => { setMapTarget(null); setSelected(handle); };
  useEffect(() => setMapTarget(null), [island]);
  const { view } = camera;
  const chooseView = (next: IslandView) => {
    if (next === 'panorama') setSelected(null);
    setMapTarget(null);
    setCamera({ view: next });
  };
  const [game, setGame] = useState<SkyMode | null>(null);
  const skyView = useRef(newSky());
  const [flying, setFlying] = useState(false);
  const changeGame = (mode: SkyMode | null) => {
    skyView.current = { ...newSky(), mode: mode ?? 'menu' };
    setGame(mode);
  };
  useEffect(() => setGame(null), [island]);
  const [quiet, setQuiet] = useState(false);
  // Walking: the human steers their own spirit. What the hands do goes through a ref the 3D scene reads.
  const [walking, setWalking] = useState(false);
  const [touring, setTouring] = useState(false);
  /** Taps on Kon in the bar. */
  const [kon, setKon] = useState(0);
  /** The "To do" window opened from a place on foot: only that part of it. */
  const [only, setOnly] = useState(false);
  const steering = useRef(newSteering());
  const [round, setRound] = useState(0);
  const [taken, setTaken] = useState(0);
  const [stableOpen, setStableOpen] = useState(false);
  const [door, setDoor] = useState<Door | null>(null);
  const [finished, setFinished] = useState<{ ms: number; trace: number[] } | null>(null);
  /** Out of a home on foot. `failed`: its rooms could not be shown. */
  const comeOut = (failed?: boolean) => {
    setIndoors(null);
    setOutings((n) => n + 1);
    if (failed) setToast(t.walk.homeError);
  };
  const startWalking = (tour = false) => {
    setTouring(tour);
    steering.current = newSteering();
    setRound(0);
    setTaken(0);
    setDoor(null);
    setFinished(null);
    chooseView('panorama');
    setWalking(true);
  };
  useEffect(() => setWalking(false), [island]);
  useEffect(() => {
    setPlaying(walking || !!game);
    return () => setPlaying(false);
  }, [walking, game]);
  /** The home the spirit is walking in, and how many times it came out of one. */
  const [indoors, setIndoors] = useState<string | null>(null);
  const [outings, setOutings] = useState(0);
  /** Down in the pagoda: the island stands still, and the light comes back when the spirit climbs out. */
  const pit = useInPit();
  const alone = useAlone();
  useEffect(() => {
    if (!pit) return;
    setIndoors(null);
    return () => setOutings((n) => n + 1);
  }, [pit]);
  const leaveHome = useRef<(() => void) | null>(null);
  useEffect(() => {
    // Windows opened by anybody (the gift of the day, a shop) would stay over the walk, and over the duel just accepted.
    if (walking) window.dispatchEvent(new Event('tc-feet'));
    else setIndoors(null);
  }, [walking]);
  const [watching, setWatching] = useState<[string, string] | null>(null);
  useEffect(() => setWatching(null), [island, walking]);
  // A duel was accepted on this page: whatever is open closes and the spirit gets on its feet.
  const toFight = useRef(() => {});
  toFight.current = () => {
    setInside(null);
    setIndoors(null);
    setPlayOpen(false);
    setLanternFocus(undefined);
    setModal(null);
    selectSpirit(null);
    changeGame(null);
    exitPhoto();
    if (!walking) startWalking();
  };
  useEffect(() => {
    const go = () => toFight.current();
    window.addEventListener('tc-walk', go);
    return () => window.removeEventListener('tc-walk', go);
  }, []);
  const filters = { plain: 'none', sunset: 'sepia(.31) saturate(1.32) contrast(1.06)', ink: 'grayscale(1) contrast(1.22)', bloom: 'hue-rotate(-12deg) brightness(1.1) saturate(1.24)' };
  const [filter, setFilter] = useState<keyof typeof filters>('plain');
  const [pose, setPose] = useState<Pose>('idle');
  const [photoError, setPhotoError] = useState(false);
  const shutter: WorldShutter = useRef(null);
  const exitPhoto = () => { setQuiet(false); setPose('idle'); setFilter('plain'); setPhotoError(false); };
  useEffect(() => {
    if (!quiet) return;
    const exit = (e: KeyboardEvent) => { if (e.key === 'Escape') exitPhoto(); };
    window.addEventListener('keydown',exit);
    return () => window.removeEventListener('keydown',exit);
  }, [quiet]);
  const [quality, setQuality] = useState(() => {
    try { return localStorage.getItem('tc_quality') || 'auto'; } catch { return 'auto'; }
  });
  const className = detailedGraphics ? 'world-page diorama-look' : 'world-page';
  const [sound, setSound] = useState(false);
  useEffect(() => () => stopAmbient(), []);
  // Music left on last time: browsers start audio only after a gesture, so it starts on the first tap or key,
  // and until then the button says (and shows) that it is off.
  useEffect(() => {
    if (!soundPref()) return;
    const stop = () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
    function start(e: Event) {
      // The music button itself decides on its own click.
      if ((e.target as Element | null)?.closest?.('[data-sound-toggle]')) return stop();
      stop();
      if (!soundPref()) return;
      setSound(true);
      startAmbient();
    }
    window.addEventListener('pointerdown', start);
    window.addEventListener('keydown', start);
    return stop;
  }, []);
  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    setSoundPref(on);
    if (on) startAmbient();
    else stopAmbient();
  };
  const [modal, setModal] = useState<'districts' | 'leaderboard' | 'ranks' | 'isles' | 'online' | 'raid' | 'event' | null>(null);
  const [mine, setMine] = useState<Spot[]>([]);
  const [myPlotIsland, setMyPlotIsland] = useState<number | null>(null);
  const [followed, setFollowed] = useState<Spot[]>([]);
  /** Everyone this human follows, for the small map of the walk. */
  const [friends, setFriends] = useState<string[]>([]);
  // Many names in a narrow bar: the one of this island is where it can be seen.
  const islandsBar = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = islandsBar.current, here = bar?.querySelector<HTMLElement>('a.active');
    if (bar && here) bar.scrollLeft = here.offsetLeft - (bar.clientWidth - here.offsetWidth) / 2;
  }, [world?.island.id, mine.length, followed.length]);
  useEffect(() => {
    api
      .get<{ signedIn?: false; agents?: Spot[]; following?: Spot[]; plot?: { island: number } | null }>('/session')
      .then((s) => {
        setMine(s.agents ?? []);
        setMyPlotIsland(s.plot?.island ?? null);
        setFollowed((s.following ?? []).slice(0, 6));
        setFriends((s.following ?? []).map((f) => f.handle));
      })
      .catch(() => undefined);
  }, []);
  // ?focus=handle selects that spirit, also when a link (or Back / Forward) changes it on the same island.
  // A manual pick does not touch the address, so it stays until the address changes.
  const focus = useQuery().get('focus');
  const lastFocus = useRef(focus);
  useEffect(() => {
    if (focus === lastFocus.current && focus == null) return;
    lastFocus.current = focus;
    setMapTarget(null);
    setSelected(focus);
  }, [focus, island]);
  // A ?focus= link for a spirit living on another island jumps there.
  useEffect(() => {
    if (!world || !selected || world.agents.some((a) => a.handle === selected)) return;
    api
      .get<{ results: { handle: string; island: number | null }[] }>(`/search?q=${encodeURIComponent(selected)}`)
      .then((r) => {
        const hit = r.results.find((x) => x.handle === selected);
        if (hit?.island && hit.island !== world.island.id) navigate(`/world/${hit.island}?focus=${selected}`, { replace: true });
      })
      .catch(() => undefined);
  }, [world?.island.id, selected]);
  const goTo = (handle: string, isl: number | null) => {
    setModal(null);
    if (isl && isl !== island) navigate(`/world/${isl}?focus=${handle}`);
    else selectSpirit(handle);
  };
  // Walk-in homes: the handle of the spirit whose home is open from inside.
  const [inside, setInside] = useState<string | null>(null);
  // Fishing, garden, missions and lanterns from the island; a dot on the button when something is ready.
  const [playOpen, setPlayOpen] = useState(false);
  const [playStart, setPlayStart] = useState<Place | null>(null);
  const [acts, setActs] = useState<Activities | null>(null);
  const [lanternFocus, setLanternFocus] = useState<number | null | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const [sfx, toggleSfx] = useSfx();
  const myHandle = mine[0]?.handle ?? null;
  const tools = useGuide(!!myHandle);
  const guide = tools.guide;
  useEffect(() => {
    if (!myHandle || playOpen) return;
    api.get<Activities>(`/session/activities/${myHandle}`).then(setActs).catch(() => setActs(null));
  }, [myHandle, playOpen]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  const [sheetOpen, setSheetOpen] = useState(false);
  /** Goes to a feature from a tip, the surprise of the day or the tour. */
  const goPlace = (place: Place, foot = false) => {
    if (PLAY_PART[place]) {
      setOnly(foot);
      setPlayStart(place);
      setPlayOpen(true);
    } else if (place === 'greet') {
      const who = guide?.neighbour;
      if (who) goTo(who, myPlotIsland);
    } else if (place === 'walk' || place === 'tour') {
      if (world?.agents.some((a) => a.handle === myHandle)) startWalking(place === 'tour');
      else if (myPlotIsland && myPlotIsland !== island) navigate(`/world/${myPlotIsland}#${place}`);
    } else if (place === 'ring') {
      if (myPlotIsland != null && myPlotIsland !== island) return navigate(placeHref(place, myPlotIsland));
      setSheetOpen(true);
      scrollWhenReady('.ring-vote');
    } else navigate(placeHref(place));
  };
  /** A home to go into for the daily mission: another spirit of this island with a house (its card has "Enter"). */
  const peekHost = (): string | null =>
    world?.agents.find((a) => a.handle !== myHandle && a.status !== 'visitor' && world.plots.some((p) => p.ownerTag === a.ownerTag))?.handle ?? null;
  // Shortcuts from the daily missions on other pages: #works opens the public work, #peek picks a home to visit.
  const loaded = world?.island.id === island;
  useEffect(() => {
    if (!loaded) return;
    if (location.hash === '#works') {
      setSheetOpen(true);
      scrollWhenReady('#island-works');
    } else if (location.hash === '#ring') {
      setSheetOpen(true);
      scrollWhenReady('.ring-vote');
    } else if (location.hash === '#peek') {
      const h = peekHost();
      if (h) selectSpirit(h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, island]);
  // A tip followed from another page: /world/3#fish, #tour...
  useEffect(() => {
    if (!loaded || !guide) return;
    const place = location.hash.slice(1) as Place;
    if (!PLAY_PART[place] && place !== 'greet' && place !== 'walk' && place !== 'tour') return;
    history.replaceState(null, '', location.pathname + location.search);
    goPlace(place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, island, !!guide]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const serverNow = now + clockOffset;
  const sky = useViewerSky(world?.weather);
  // Birds and crickets, wherever the open air of the island is what one sees.
  useNature(!!world && !game && !pit && !alone && !indoors, { season: world?.season.theme ?? 'sakura', hour: previewHour(new URLSearchParams(location.search)) ?? skyHour(serverNow, sky.mode), weather: sky.weather?.kind });

  if (!world) {
    return (
      <div className={className}>
        <TopNav overlay illustrated={detailedGraphics} hud={<></>} actions={detailedGraphics ? <ChatDock inToolbar /> : undefined} />
        {!detailedGraphics && <ChatDock />}
        <div className="loading">{t.common.loading}</div>
      </div>
    );
  }

  const covered = inside != null || stableOpen || playOpen || lanternFocus !== undefined;
  const canWalk = !!myHandle && world.agents.some((a) => a.handle === myHandle && (a.status !== 'visiting' || a.visit?.island === world.island.id));
  const onFoot = walking && canWalk;
  const chat = detailedGraphics ? <ChatDock inToolbar walking={onFoot && !covered} /> : undefined;
  const agent = selected ? world.agents.find((a) => a.handle === selected) ?? null : null;
  const preview = new URLSearchParams(location.search);
  const overrideHour = previewHour(preview);
  const hour = overrideHour ?? skyHour(serverNow, sky.mode);
  const night = nightAmount(hour);
  setMood({ season: world.season.theme, hour });
  const phase = night >= 1 ? t.world.night : night <= 0 ? t.world.day : hour < 12 ? t.world.dawn : t.world.dusk;
  const clockTime = overrideHour === undefined ? serverNow : Math.round(overrideHour * 60) * 60_000;
  const clock = new Intl.DateTimeFormat(lang, {
    ...(overrideHour !== undefined ? { timeZone: 'UTC' } : sky.mode === 'town' ? { timeZone: 'Europe/Rome' } : {}),
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(clockTime);

  return (
    <div className={className} data-quiet={quiet || !!game || onFoot || !!watching} data-walk={onFoot} data-sky={game === 'moon' ? 'night' : night >= 0.85 ? 'night' : night > 0 ? 'twilight' : 'day'} data-weather={game === 'moon' ? 'moon' : previewWeatherKind(preview) ?? sky.weather?.kind}>
      <div className="world-canvas" style={quiet ? { filter:filters[filter] } : undefined}>
        <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
          <WorldScene
            world={world}
            clockOffset={clockOffset}
            mode="full"
            framing={camera}
            selected={selected}
            landmark={mapTarget}
            onSelect={selectSpirit}
            onIsland={quiet ? undefined : (id) => navigate(`/world/${id}`)}
            onHome={quiet ? undefined : (tag) => {
              const who = world.agents.find((a) => a.ownerTag === tag && a.status !== 'visitor');
              if (who) setInside(who.handle);
            }}
            lang={lang}
            highlight={[...mine, ...followed].map((m) => m.handle)}
            timeMode={sky.mode}
            weather={sky.weather}
            onLantern={(id) => setLanternFocus(id)}
            walk={onFoot ? { handle: myHandle!, steering, round, tour: touring, onDoor: setDoor, onGate: setTaken, onLap: (ms, trace) => setFinished({ ms, trace }) } : undefined}
            watch={onFoot ? null : watching}
            skyView={game ? skyView : undefined}
            flying={flying}
            shutter={quiet || game ? shutter : undefined}
            pose={quiet ? pose : undefined}
            quality={quality}
            paused={covered || (onFoot && (!!indoors || pit || !!alone))}
          />
        </Suspense>
      </div>
      {detailedGraphics && (
        <>
          <div className="diorama-heading">
            <h1>{world.island.name}</h1>
            <div className="island-now">
              <button onClick={sky.toggle} title={sky.mode === 'local' ? t.world.timeLocal : t.world.timeTown}>
                <b>{clock}</b> <span className="lbl">{phase}</span>
                {sky.weather && <span><span role="img" aria-label={lang === 'it' ? WEATHER_IT[sky.weather.kind] : sky.weather.kind}><GameIcon name={WEATHER_ICON[sky.weather.kind]} /></span>{sky.weather.temperatureC}°</span>}
              </button>
              <button onClick={() => setModal('online')} title={`${t.online.title} · ${t.world[status]}`}>
                <span className={`live-dot ${status}`} /> {online ?? '·'} {t.online.short}
              </button>
              <span className="season" title={t.world.season}>
                <GameIcon name={SEASON_ICON[world.season.theme]} /> {t.world.season} {world.season.number}{world.season.multiplier > 1 && ` · Ki ×${world.season.multiplier}`}
              </span>
              {world.festival && (
                <span title={`${t.festival.ends} ${duration(world.festival.endsAt - serverNow, lang)}`}>
                  <GameIcon name="firework" /> {world.festival.id === 'yomise' ? t.festival.yomise : t.festival.matsuri} · {t.festival.bonus(world.festival.bonus)}
                </span>
              )}
            </div>
          </div>
          <div className="diorama-tools" role="group" aria-label={t.world.cameraViews}>
            <button type="button" aria-pressed={view === 'panorama' && !selected && !mapTarget} onClick={() => chooseView('panorama')}>{t.world.panorama}</button>
            <button type="button" aria-pressed={view === 'houses' && !mapTarget} onClick={() => chooseView('houses')}>{t.world.houses}</button>
            {canWalk && <button className="walk-start" onClick={() => startWalking()}>{t.walk.open}</button>}
            <button onClick={()=>setQuiet(true)}>{t.vive.photo}</button>
            <button onClick={() => changeGame('menu')}>{t.skyPlay.open}</button>
          </div>
          {onFoot && <Guard onBroken={() => {
            setWalking(false);
            setToast(t.crash.part);
          }}><Suspense fallback={null}>
            <WalkHud handle={myHandle!} world={world} steering={steering} door={door} taken={taken} finished={finished} friends={friends} covered={covered} indoors={!!indoors} tools={tools} touring={touring} onTour={setTouring} onPlace={(place) => goPlace(place, true)}
              onRound={() => { setTaken(0); setRound((n) => n + 1); }}
              onDoor={(d) => {
                // The tour shows how a home is arranged: there the door still opens the panel.
                if (d.kind === 'home') (touring ? setInside : setIndoors)(d.handle ?? null);
                else if (d.kind === 'fish' || d.kind === 'garden') goPlace(d.kind, true);
                else if (d.kind === 'stable') setStableOpen(true);
                else if (d.kind === 'omikuji') goPlace(d.kind);
                else navigate('/games');
              }}
              onExit={() => (indoors ? leaveHome.current?.() : setWalking(false))} />
          </Suspense></Guard>}
          {onFoot && indoors && <i className="home-back" />}
          {onFoot && indoors && <Guard key={indoors} onBroken={() => comeOut(true)}><Suspense fallback={null}>
            <HomeWalkHud home={indoors} me={myHandle!} world={world} steering={steering} mine={mine.some((m) => m.handle === indoors)} covered={covered} leave={leaveHome}
              onLeave={comeOut}
              onArrange={() => setInside(indoors)} />
          </Suspense></Guard>}
          {onFoot && pit && <i className="home-back" data-pit="true" />}
          {onFoot && pit && <Guard onBroken={() => setToast(t.crash.part)}><Suspense fallback={null}>
            <AbyssStage me={myHandle!} world={world} steering={steering} covered={covered} />
          </Suspense></Guard>}
          {!quiet && !game && !covered && <AbyssCalls me={canWalk || onFoot ? myHandle : null} onGo={() => toFight.current()} />}
          {onFoot && !indoors && !pit && outings > 0 && <i key={outings} className="home-dusk" />}
          {!quiet && !game && !covered && !(onFoot && (indoors || pit)) && <FightWatch me={myHandle} onFoot={onFoot} watching={!!watching} onWatch={setWatching} />}
          {game && <Suspense fallback={<button className="exit-quiet" onClick={() => changeGame(null)}>{t.vive.exit}</button>}>
            <SkyGames onFlying={setFlying} mode={game} change={changeGame} view={skyView} shutter={shutter} island={world.island.id} houses={world.plots.length > 0}/>
          </Suspense>}
          {quiet && <>
            <button className="btn exit-quiet" onClick={exitPhoto}>{t.vive.exit} ×</button>
            <div className="photo-tools">
              <select aria-label={t.camera.subject} value={selected ?? ''} onChange={e => { chooseView('panorama'); selectSpirit(e.target.value || null); }}>
                <option value="">{t.camera.panorama}</option>
                {world.agents.map(a => <option key={a.handle} value={a.handle}>{a.name}</option>)}
              </select>
              <select aria-label={t.camera.pose} disabled={!selected} value={pose} onChange={e => setPose(e.target.value as Pose)}>
                {(['idle','wave','cheer','bow'] as const).map(id => <option key={id} value={id}>{t.camera.pose} · {t.camera[id]}</option>)}
              </select>
              <select aria-label={t.camera.filter} value={filter} onChange={e => setFilter(e.target.value as keyof typeof filters)}>
                {(Object.keys(filters) as (keyof typeof filters)[]).map(id => <option key={id} value={id}>{t.camera.filter} · {t.camera[id]}</option>)}
              </select>
              <button onClick={() => {
                try {
                  const data = shutter.current?.(filters[filter]);
                  if (!data?.startsWith('data:image/')) return setPhotoError(true);
                  const link = document.createElement('a');
                  link.href = data;
                  link.download = `TownCoded-${world.island.id}-${Date.now()}.jpg`;
                  link.click();
                  setPhotoError(false);
                } catch { setPhotoError(true); }
              }}>{t.camera.save}</button>
              {photoError && <span role="alert">{t.studio.unavailable}</span>}
            </div>
          </>}
        </>
      )}
      {!detailedGraphics && <ChatDock />}
      <TopNav
        overlay
        illustrated={detailedGraphics}
        actions={chat}
        hud={
          <>
            {myHandle && (
              <button className="hud-pill" onClick={() => { setOnly(false); setPlayStart(null); setPlayOpen(true); }}>
                <GameIcon name="boost-fish" /> {t.helper.todo}
                {acts && playReady(acts, serverNow) && <span className="dot" role="img" aria-label={t.play.ready} />}
              </button>
            )}
            {guide && (
              <button className="hud-pill hud-today" onClick={() => { setOnly(false); setPlayStart(null); setPlayOpen(true); }} title={`${t.helper.surpriseTitle}: ${t.helper.surprise[guide.surprise]![0]}`}>
                <b>×{RULES.surpriseTimes}</b> <span className="lbl">{t.helper.surprise[guide.surprise]![0]}</span>
              </button>
            )}
            {myHandle && <a className="hud-pill hud-shop" href="/me#shop"><GameIcon name="market" /> {t.helper.shop}</a>}
            <a className="hud-pill lbl" href="/me"><GameIcon name="kimono" /> {t.helper.spirit}</a>
            <button className="hud-pill lbl" onClick={() => setModal('districts')} title={t.life.map}><GameIcon name="map" /> {t.helper.map}</button>
            <button className="hud-pill lbl wide" onClick={() => setModal('leaderboard')}><GameIcon name="trophy" /> {t.world.leaderboard}</button>
            {guide && world.agents.some((a) => a.handle === myHandle) && (
              <button className="hud-pill hud-kon" onClick={() => setKon((n) => n + 1)} title={t.helper.tour.start} aria-label={t.helper.tour.start}>
                <GameIcon name="fox" /> <span className="lbl">{t.helper.tour.start}</span>
              </button>
            )}
            {world.island.event && (
              <button className="hud-pill hud-event" onClick={() => setModal('event')} aria-label={t.events.names[world.island.event.kind]}>
                {t.events.icons[world.island.event.kind]} <span className="lbl">{t.events.names[world.island.event.kind]}</span>
              </button>
            )}
            {world.raid && !world.raid.defeatedAt && (
              <button className="hud-pill" onClick={() => setModal('raid')} title={t.online.raid} aria-label={`${t.online.raid} ${raidPct(world)}%`}>
                <GameIcon name="oni" /> {raidPct(world)}%
              </button>
            )}
          </>
        }
        menu={
          <>
            {myHandle && <a href="/me#shop"><GameIcon name="market" /> {t.helper.shop}</a>}
            <button onClick={() => setModal('districts')}><GameIcon name="map" /> {t.helper.map}</button>
            <button onClick={() => setModal('isles')}><GameIcon name="islands" /> {t.world.islandsBtn(world.islands.length)}</button>
            {mine[0] && <button onClick={() => goTo(mine[0]!.handle, mine[0]!.island)}><GameIcon name="target" /> {t.helper.find}</button>}
            <button onClick={() => setModal('leaderboard')}><GameIcon name="trophy" /> {t.world.leaderboard}</button>
            <button onClick={() => setModal('ranks')}><GameIcon name="rank" /> {t.world.ranks}</button>
            {world.raid?.defeatedAt && <button onClick={() => setModal('raid')}><GameIcon name="oni" /> {t.online.raid}</button>}
          </>
        }
        settings={
          <>
            <button role="switch" aria-checked={sound} data-sound-toggle onClick={toggleSound}><GameIcon name={sound ? 'sound' : 'mute'} /> {t.helper.music}</button>
            <button role="switch" aria-checked={sfx} onClick={toggleSfx}><GameIcon name={sfx ? 'sound' : 'mute'} /> {t.helper.effects}</button>
            <label>
              <GameIcon name="preview" /> {t.helper.graphics}
              <select value={quality} onChange={(e) => { setQuality(e.target.value); try { localStorage.setItem('tc_quality', e.target.value); } catch { /* private browsing */ } }}>
                <option value="auto">Auto</option>
                <option value="lite">{t.vive.lite}</option>
                <option value="high">{t.vive.high}</option>
              </select>
            </label>
          </>
        }
      />

      <aside className={`side${sheetOpen ? ' open' : ''}`}>
        <div className="panel">
          <button className="btn small sheet-toggle" onClick={() => setSheetOpen(!sheetOpen)} aria-expanded={sheetOpen}>
            {t.world.plots(world.island.plotsTaken, world.island.capacity ?? RULES.plotsPerIsland)} · {t.helper.residents(world.agents.length)} {sheetOpen ? '▾' : '▴'}
          </button>
          <div className="island-panel-body">
            <IslandPanel world={world} serverNow={serverNow} />
          </div>
        </div>
        <div className="panel scroll">
          <h3>
            {t.world.residents} · {world.agents.length}
          </h3>
          {world.agents.length === 0 && <p className="dim">{t.world.empty}</p>}
          {world.agents.map((a) => (
            <Resident key={a.handle} agent={a} world={world} selected={selected === a.handle} onClick={() => selectSpirit(a.handle === selected ? null : a.handle)} />
          ))}
          <h3 style={{ marginTop: 16 }}>{t.world.news}</h3>
          <ul className="feed">
            {world.feed.map((e) => {
              const fn = t.feed[e.type];
              if (!fn) return null;
              return (
                <li key={e.id}>
                  <time>{timeAgo(e.at, lang, serverNow)}</time>
                  <span>
                    {e.name && <b>{e.name} </b>}
                    {fn(enrich(e, lang))}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      <nav ref={islandsBar} className="islands-bar panel" aria-label={t.world.islands}>
        <button onClick={() => setModal('isles')}>
          <GameIcon name="islands" /> {t.world.islandsBtn(world.islands.length)}
        </button>
        {mine.map((m) => (
          <button key={m.handle} onClick={() => goTo(m.handle, m.island)} title={t.helper.find}>
            <GameIcon name="target" /> {m.name}
            {m.status === 'working' && <i className="at-work" role="img" aria-label={t.world.status.working} />}
          </button>
        ))}
        {followed.map((m) => (
          <button key={m.handle} onClick={() => goTo(m.handle, m.island)} title={t.social.following}>
            ♥ {m.name}
            {m.status === 'working' && <i className="at-work" role="img" aria-label={t.world.status.working} />}
          </button>
        ))}
        {world.islands.length > 1 && world.islands.length <= 6 &&
          world.islands.map((i) => (
            <a key={i.id} href={`/world/${i.id}`} className={i.id === world.island.id ? 'active' : undefined}>
              {i.name} · {i.population}
            </a>
          ))}
        {world.waiting > 0 && <span className="chip"><GameIcon name="home"/> {t.world.waiting(world.waiting)}</span>}
      </nav>

      {agent && (
        <SelectedCard
          agent={agent}
          hasHome={agent.status !== 'visitor' && world.plots.some((p) => p.ownerTag === agent.ownerTag)}
          mine={agent.handle === myHandle}
          onEnter={() => setInside(agent.handle)}
          onClose={() => setSelected(null)}
        />
      )}
      {playOpen && myHandle && (
        <PlayModal
          handle={myHandle}
          island={world.island.id}
          tools={tools}
          start={playStart}
          only={only && (playStart === 'fish' || playStart === 'garden') ? playStart : null}
          lesson={onFoot && touring}
          onPlace={(place) => {
            if (!PLAY_PART[place]) setPlayOpen(false);
            goPlace(place);
          }}
          onClose={() => {
            setPlayOpen(false);
            void tools.reload();
          }}
          onPeek={() => {
            if (!peekHost()) return t.missions.noHome;
            setPlayOpen(false);
            selectSpirit(peekHost());
          }}
          onDonate={() => {
            // The public work of the spirit's own island: the panel with the donation (the player still confirms it).
            if (myPlotIsland == null) return t.missions.noPlot;
            setPlayOpen(false);
            if (myPlotIsland !== island) return navigate(`/world/${myPlotIsland}#works`);
            setSheetOpen(true);
            scrollWhenReady('#island-works');
          }}
        />
      )}
      {lanternFocus !== undefined && <LanternModal island={world.island.id} focus={lanternFocus} onClose={() => setLanternFocus(undefined)} />}
      {!onFoot && <TipCard tools={tools} blocked={covered || quiet || !!game || !!modal || !!agent} call={kon} onGo={goPlace} />}
      {toast && (
        <div className="world-toast" role="status">
          {toast}
        </div>
      )}
      {stableOpen && myHandle && <StableModal handle={myHandle} onClose={() => setStableOpen(false)} />}
      {inside && (
        <HomeModal
          handle={inside}
          agent={world.agents.find((a) => a.handle === inside) ?? null}
          mine={mine.some((m) => m.handle === inside)}
          visitor={mine[0]?.handle ?? null}
          onClose={() => setInside(null)}
        />
      )}

      {modal === 'leaderboard' && <LeaderboardModal onClose={() => setModal(null)} />}
      {modal === 'online' && <OnlineModal onClose={() => setModal(null)} onPick={goTo} />}
      {modal === 'event' && world.island.event && <EventModal event={world.island.event} spirit={mine[0]?.handle ?? null} onClose={() => setModal(null)} />}
      {modal === 'raid' && world.raid && (
        <Modal title={t.online.raid} onClose={() => setModal(null)}>
          <RaidBar world={world} serverNow={serverNow} />
          <p className="faint" style={{ marginBottom: 0 }}>{t.online.raidHelp}</p>
        </Modal>
      )}
      {modal === 'districts' && <DistrictMap world={world} mine={myHandle} followed={followed.map(f => f.handle)} onClose={() => setModal(null)} onGo={at => {
        setSelected(null); setMapTarget(at); setModal(null);
      }} />}
      {modal === 'isles' && <IslesModal world={world} onClose={() => setModal(null)} onPick={goTo} />}
      {modal === 'ranks' && (
        <Modal title={t.world.ranks} onClose={() => setModal(null)}>
          <p className="dim">{t.ranks.sub}</p>
          <RankGrid />
        </Modal>
      )}
    </div>
  );
}

function IslandPanel({ world, serverNow }: { world: WorldSnapshot; serverNow: number }) {
  const { t, lang } = useLang();
  const isl = world.island;
  const work = isl.work;
  const def = work ? WORK_BY_ID.get(work.id) : null;
  const pct = work ? Math.min(100, (work.funded / work.cost) * 100) : 100;
  const votes = Object.entries(isl.votes).sort((a, b) => b[1] - a[1]);
  return (
    <div>
      <div className="island-head">
        <h2>{t.world.plots(isl.plotsTaken, isl.capacity ?? RULES.plotsPerIsland)}</h2>
        <span className="row" style={{ gap: 6 }}>
          {isl.ascension > 0 && <span className="chip"><GameIcon name="glow"/> {lang === 'it' ? 'Ascensione' : 'Ascension'} {isl.ascension}</span>}
          <CupChip />
        </span>
      </div>
      <div style={{ marginTop: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'baseline', fontSize: 14 }}>
          <span>
            {t.world.building}: <b>{def ? def.name[lang] : t.world.nothing}</b>
            {work && <Hint text={t.worksUi.workHint(work.cost)} />}
          </span>
          {work && <span className="dim">{Math.floor(pct)}%</span>}
        </div>
        {work && (
          <div className="bar" style={{ marginTop: 6 }}>
            <span style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <div className="row" style={{ marginTop: 10, fontSize: 13 }}>
        <span className="chip">
          {t.world.treasury} <span className="ki">{fmt(isl.treasury, lang)}</span>
          <Hint text={t.worksUi.treasuryHint} />
        </span>
        <span className="chip">
          <GameIcon name="shrine"/> {t.world.tax} {RULES.taxRate * 100}% · {t.world.in} {duration(world.tax.nextAt - serverNow, lang)}
          <Hint text={t.worksUi.taxHint(RULES.taxRate * 100, RULES.taxMinBalance)} />
        </span>
      </div>
      <div id="island-works">
        <WorkActions world={world} />
      </div>
      {votes.length > 0 && (
        <div className="row" style={{ marginTop: 8, fontSize: 12 }}>
          {votes.slice(0, 4).map(([id, n]) => (
            <span className="chip" key={id}>
              <GameIcon name="ballot"/> {WORK_BY_ID.get(id)?.name[lang] ?? id} · {n}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function RaidBar({ world, serverNow }: { world: WorldSnapshot; serverNow: number }) {
  const { t, lang } = useLang();
  const raid = world.raid!;
  const def = YOKAI.find((y) => y.id === raid.yokai);
  const left = Math.max(0, raid.hp - raid.damage);
  const pct = raid.defeatedAt ? 0 : (left / raid.hp) * 100;
  return (
    <div className="raid-card">
      <div className="title">
        <span><GameIcon name="oni"/> {def?.name[lang] ?? raid.yokai}</span>
        <span className="dim">{raid.defeatedAt ? t.world.defeated : `${t.world.hp} ${fmt(left, lang)}/${fmt(raid.hp, lang)} · ${duration(raid.endsAt - serverNow, lang)}`}</span>
      </div>
      <div className="bar danger" style={{ marginTop: 6 }}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Resident({ agent, world, selected, onClick }: { agent: AgentView; world: WorldSnapshot; selected: boolean; onClick: () => void }) {
  const { t, lang } = useLang();
  const color = world.plots.find((p) => p.ownerTag === agent.ownerTag)?.color ?? '#ffffff';
  const rank = RANKS[agent.level]!;
  return (
    <div className={`resident${selected ? ' selected' : ''}`} onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onClick()}>
      <span className="swatch" style={{ background: color }} />
      <div>
        <div className="name">
          {agent.clan && <b className="tinted" style={{ ['--tint' as string]: agent.clan.color }}>[{agent.clan.tag}] </b>}
          {agent.name} {agent.founderNo ? <span title="Founder">👑</span> : null}
          {agent.stars > 0 && <span className="kami-stars"> ★{agent.stars}</span>}
        </div>
        <div className="meta">
          <span className="tinted" style={{ ['--tint' as string]: rank.color }}>
            {rank.letter} {rank.title}
          </span>{' '}
          · {fmt(agent.tasks, lang)} {t.agent.tasks}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div className={`status-tag ${agent.status}`}>{t.world.status[agent.status]}</div>
        <div className="ki" style={{ fontSize: 13 }}>
          {fmt(agent.ki, lang)}
        </div>
      </div>
    </div>
  );
}

/** Fishing ready (a cast left and rested) or a harvest waiting. */
function playReady(a: Activities, now: number): boolean {
  return (a.fish.left > 0 && a.fish.nextAt <= now) || (a.garden.readyAt != null && a.garden.readyAt <= now);
}

/** Everything to do from the island without opening "My spirits": missions, fishing, garden, a lantern. */
function PlayModal({ handle, island, tools, start, only, lesson, onPlace, onClose, onPeek, onDonate }: { handle: string; island: number; tools: GuideTools; start: Place | null; only: 'fish' | 'garden' | null; lesson: boolean; onPlace: (place: Place) => void; onClose: () => void; onPeek: () => string | void; onDonate: () => string | void }) {
  const { t } = useLang();
  const [tick, setTick] = useState(0);
  const lanterns = useLanterns(island, tick);
  useEffect(() => {
    if (start && !only && PLAY_PART[start]) scrollWhenReady(`.play-modal ${PLAY_PART[start]}`);
  }, [start, only]);
  const go = (m: string): string | void => {
    if (m === 'fish') return scrollWhenReady('.play-modal .act-fish');
    if (m === 'garden') return scrollWhenReady('.play-modal .act-garden');
    if (m === 'decorate') return navigate('/me');
    if (m === 'peek') return onPeek();
    if (m === 'donate') return onDonate();
  };
  return (
    <Modal title={only ? t.helper.tour[only][0]! : t.helper.todo} onClose={onClose}>
      <div className="stack play-modal" data-only={only ?? undefined} style={{ gap: 12 }}>
        {only && lesson && <TourLesson id={only} tools={tools} onBack={onClose} />}
        {tools.guide && <SurpriseBanner surprise={tools.guide.surprise} now={tools.guide.surpriseNow} onGo={(place) => (PLAY_PART[place] ? scrollWhenReady(`.play-modal ${PLAY_PART[place]}`) : onPlace(place))} />}
        <DailyMissions handle={handle} refresh={tick} onGo={go} />
        <OmikujiCard handle={handle} tools={tools} />
        <ActivitiesPanel handle={handle} onChange={() => {
          setTick((n) => n + 1);
          void tools.reload();
        }} />
        <div className="panel" style={{ padding: 12 }}>
          <b><GameIcon name="paper-lamp"/> {t.lanterns.write}</b>
          <p className="faint" style={{ margin: '4px 0 8px', fontSize: 13 }}>{t.lanterns.tap}</p>
          {lanterns == null ? null : lanterns.canPost ? (
            <LanternWriter handle={handle} onDone={() => setTick((n) => n + 1)} />
          ) : (
            <p className="dim" style={{ margin: 0 }}>{t.lanterns.used}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** A home seen from inside: a room you can turn, with its spirit and familiars; the owner can furnish it. */
function HomeModal({ handle, agent, mine, visitor, onClose }: { handle: string; agent: AgentView | null; mine: boolean; visitor: string | null; onClose: () => void }) {
  const { t } = useLang();
  const [furnish, setFurnish] = useState(false);
  // Going inside someone else's home counts for the daily mission (the server ignores your own home).
  useEffect(() => {
    if (visitor && !mine) api.post('/session/act', { handle: visitor, action: 'peek', target: handle }).catch(() => undefined);
  }, [handle, visitor, mine]);
  return (
    <Modal title={t.interior.homeOf(agent?.name ?? handle)} onClose={onClose}>
      <InteriorPanel handle={handle} agent={agent} walk owner={mine} visitor={visitor} editable={mine && furnish} />
      {mine && !furnish && (
        <button className="btn small primary" style={{ marginTop: 10 }} onClick={() => setFurnish(true)}>
          {t.interior.furnish}
        </button>
      )}
    </Modal>
  );
}

function SelectedCard({ agent, hasHome, mine, onEnter, onClose }: { agent: AgentView; hasHome: boolean; mine: boolean; onEnter: () => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const rank = RANKS[agent.level]!;
  const arche = ARCHETYPES[agent.archetype as keyof typeof ARCHETYPES];
  return (
    <div className="selected-card panel">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>{agent.name}</h3>
        <button className="btn small ghost" onClick={onClose} aria-label={t.world.close}>
          <WalkSign of="close" />
        </button>
      </div>
      <dl className="kv" style={{ marginTop: 8 }}>
        <dt>{t.board.rank}</dt>
        <dd className="tinted" style={{ ['--tint' as string]: rank.color }}>
          {rank.letter} · {rank.title} ({rank.meaning[lang]})
        </dd>
        <dt>{t.agent.ki}</dt>
        <dd className="ki">{fmt(agent.ki, lang)}</dd>
        <dt>{t.agent.tasks}</dt>
        <dd>{fmt(agent.tasks, lang)}</dd>
        {agent.ais.some((k) => k.working) && (
          <>
            <dt>{t.ais.workingNow}</dt>
            <dd>
              <b>⌨️ {aiNames(agent.ais).filter((_, i) => agent.ais[i]!.working).join(', ')}</b>
            </dd>
          </>
        )}
        {agent.ais.length > 0 && (
          <>
            <dt>{t.ais.with}</dt>
            <dd>{aiNames(agent.ais).map((n, i) => `${agent.ais[i]!.working ? '⌨️ ' : agent.ais[i]!.away ? '👀 ' : '💤 '}${n}`).join(', ')}</dd>
          </>
        )}
        {(agent.amulet ?? 0) > 0 && (
          <>
            <dt>🧿</dt>
            <dd>{t.familiar.amulet(agent.amulet!)}</dd>
          </>
        )}
        {arche && (
          <>
            <dt>{t.agent.nature}</dt>
            <dd>{arche.name[lang]}</dd>
          </>
        )}
        {agent.trade && (
          <>
            <dt>{t.agent.trade}</dt>
            <dd>{TRADES[agent.trade]?.[lang]}</dd>
          </>
        )}
        {agent.workshop && (
          <>
            <dt><GameIcon name="forge"/> {t.agent.workshop}</dt>
            <dd>{workshopLine(agent.workshop, t, lang)}</dd>
          </>
        )}
      </dl>
      <div className="row" style={{ marginTop: 12 }}>
        <a className="btn small primary" href={`/a/${agent.handle}`}>
          {t.world.profile}
        </a>
        {hasHome && (
          <button className="btn small" onClick={onEnter}>
            {t.interior.enter}
          </button>
        )}
        {mine ? (
          <>
            <a className="btn small" href="/me#shop">{t.helper.shop}</a>
            <a className="btn small" href="/me#plot">{t.plotUi.open}</a>
          </>
        ) : (
          <>
            <SocialButtons handle={agent.handle} name={agent.name} home={hasHome} />
            <CheerButton handle={agent.handle} />
          </>
        )}
      </div>
    </div>
  );
}

export function CheerButton({ handle }: { handle: string }) {
  const { t } = useLang();
  const [state, setState] = useState<'idle' | 'done' | 'error'>('idle');
  return (
    <button
      className="btn small"
      disabled={state === 'done'}
      onClick={async () => {
        try {
          await api.post(`/cheer/${handle}`);
          setState('done');
        } catch {
          setState('error');
        }
      }}
    >
      {state === 'done' ? t.agent.cheered : `✨ ${t.agent.cheer}`}
    </button>
  );
}

function LeaderboardModal({ onClose }: { onClose: () => void }) {
  const { t, lang } = useLang();
  const b = t.board;
  const [data, setData] = useState<Leaderboard | null>(null);
  const [tab, setTab] = useState<'weekly' | 'allTime' | 'ki' | 'prestige'>('weekly');
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    void api.get<Leaderboard>('/leaderboard').then(setData, () => setFailed(true));
  };
  useEffect(load, []);
  const hours = (m: number) => `${fmt(Math.floor(m / 60), lang)} h ${String(m % 60).padStart(2, '0')}`;
  const rows = data ? (tab === 'ki' || tab === 'prestige' ? null : data[tab]) : null;
  const money = tab === 'prestige' ? (data?.byPrestige ?? []).map((a) => ({ handle: a.handle, name: a.name, n: a.prestige })) : (data?.byKi ?? []).map((a) => ({ handle: a.handle, name: a.name, n: a.ki }));
  return (
    <Modal title={t.world.leaderboard} onClose={onClose}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }} role="tablist">
        {(['weekly', 'allTime', 'ki', 'prestige'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`btn small${tab === k ? ' primary' : ''}`} onClick={() => setTab(k)}>
            {b.tabs[k]}
          </button>
        ))}
      </div>
      <p className="faint" style={{ margin: '0 0 8px', fontSize: 12 }}>
        {tab === 'weekly' ? b.weeklyNote(data?.weekEndsAt ? duration(data.weekEndsAt - townNow(), lang) : '…') : tab === 'allTime' ? b.allTimeNote : tab === 'prestige' ? b.prestigeNote : b.kiNote}
      </p>
      {!data && (failed ? <Failed onRetry={load} /> : <p className="dim">{t.common.loading}</p>)}
      {rows && rows.length === 0 && <p className="faint">{b.empty}</p>}
      {rows && rows.length > 0 && (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>{b.spirit}</th>
                <th>{b.rank}</th>
                <th className="num">{b.time}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a, i) => {
                const r = RANKS[a.level]!;
                return (
                  <tr key={a.handle}>
                    <td>{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td>
                    <td>
                      <a href={`/a/${a.handle}`} onClick={onClose} className={a.aura ? `aura aura-${a.aura}` : undefined} title={a.aura ? RARITY[lang][a.aura] : undefined}>
                        {a.name}
                      </a>
                      {a.aura && <span aria-hidden="true"> {a.aura === 'legendary' ? '🌟' : a.aura === 'epic' ? '✨' : '·'}</span>}
                      {a.aura && i === data?.byTasks.findIndex((x) => x.aura) && <Hint text={t.hintsUi.aura} />}
                    </td>
                    <td className="tinted" style={{ ['--tint' as string]: r.color }}>
                      {r.letter} {r.title}
                    </td>
                    <td className="num">{hours(a.minutes)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && (tab === 'ki' || tab === 'prestige') && (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>{b.spirit}</th>
                <th className="num">{tab === 'prestige' ? b.tabs.prestige : 'Ki'}</th>
              </tr>
            </thead>
            <tbody>
              {money.map((a, i) => (
                <tr key={a.handle}>
                  <td>{i + 1}</td>
                  <td>
                    <a href={`/a/${a.handle}`} onClick={onClose}>
                      {a.name}
                    </a>
                  </td>
                  <td className={`num${tab === 'ki' ? ' ki' : ''}`}>{fmt(a.n, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

/** Map of every island plus a search box: the way around a town of thousands. */
function IslesModal({ world, onClose, onPick }: { world: WorldSnapshot; onClose: () => void; onPick: (handle: string, island: number | null) => void }) {
  const { t, lang } = useLang();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ handle: string; name: string; island: number | null; working: boolean }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    setFailed(false);
    if (q.trim().length < 2) {
      setResults(null);
      return;
    }
    // What was typed before may answer after.
    let current = true;
    const id = setTimeout(() => {
      api
        .get<{ results: { handle: string; name: string; island: number | null; working: boolean }[] }>(`/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => current && setResults(r.results), () => current && setFailed(true));
    }, 300);
    return () => {
      current = false;
      clearTimeout(id);
    };
  }, [q, turn]);
  const islandName = (id: number | null) => world.islands.find((i) => i.id === id)?.name ?? '';
  return (
    <Modal title={t.world.islandsBtn(world.islands.length)} onClose={onClose}>
      <input className="input" autoFocus placeholder={t.world.search} value={q} onChange={(e) => setQ(e.target.value)} />
      {failed && <Failed onRetry={() => setTurn((n) => n + 1)} />}
      {results && !failed && (
        <div className="stack" style={{ marginTop: 10, gap: 6 }}>
          {results.length === 0 && <p className="dim">{t.world.noResults}</p>}
          {results.map((r) => (
            <button key={r.handle} className="btn small" style={{ justifyContent: 'space-between' }} onClick={() => onPick(r.handle, r.island)}>
              <span>
                {r.name} {r.working ? '⌨️' : ''}
              </span>
              <span className="dim">{islandName(r.island)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="isles-grid" style={{ marginTop: 14 }}>
        {world.islands.map((i) => (
          <a key={i.id} href={`/world/${i.id}`} className={`isle-tile${i.id === world.island.id ? ' active' : ''}`} onClick={onClose}>
            <b>{i.name}</b>
            <span className="dim">
              {fmt(i.population, lang)} 🧚
            </span>
          </a>
        ))}
      </div>
    </Modal>
  );
}

function raidPct(world: WorldSnapshot): number {
  const r = world.raid!;
  if (r.defeatedAt) return 0;
  return Math.round((Math.max(0, r.hp - r.damage) / r.hp) * 100);
}

/** Humans on the website now, and when the others were last seen (loaded only when opened). */
function OnlineModal({ onClose, onPick }: { onClose: () => void; onPick: (handle: string, island: number | null) => void }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<{
    count: number;
    online: { handle: string; name: string; island: number | null; working: boolean }[];
    recent: { handle: string; name: string; island: number | null; lastSeen: number }[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    void api.get<typeof data>('/online').then(setData, () => setFailed(true));
  };
  useEffect(load, []);
  return (
    <Modal title={t.online.title} onClose={onClose}>
      {!data && (failed ? <Failed onRetry={load} /> : <p className="faint">{t.common.loading}</p>)}
      {data && (
        <div className="stack" style={{ gap: 10 }}>
          <div>
            <b>
              🟢 {t.online.now} · {data.online.length}
            </b>
            {data.online.length === 0 && <p className="faint" style={{ margin: '4px 0 0' }}>{t.online.nobody}</p>}
            <ul className="online-list">
              {data.online.map((p) => (
                <li key={p.handle}>
                  <button className="linklike" onClick={() => onPick(p.handle, p.island)}>
                    {p.working ? '⌨️' : '🙂'} {p.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <b>🕒 {t.online.recent}</b>
            {data.recent.length === 0 && <p className="faint" style={{ margin: '4px 0 0' }}>{t.online.nobodyRecent}</p>}
            <ul className="online-list">
              {data.recent.map((p) => (
                <li key={p.handle}>
                  <button className="linklike" onClick={() => onPick(p.handle, p.island)}>
                    {p.name}
                  </button>
                  <span className="faint"> · {timeAgo(p.lastSeen, lang)}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="faint" style={{ margin: 0, fontSize: 12 }}>{t.online.note}</p>
        </div>
      )}
    </Modal>
  );
}

/** Residents donate to the public work and vote the next one from the website, through their own spirit. */
function WorkActions({ world }: { world: WorldSnapshot }) {
  const { t, lang } = useLang();
  const w = t.worksUi;
  const [me, setMe] = useState<string | null>(null);
  const [ringMine, setRingMine] = useState<RingTheme | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const isl = world.island;
  useEffect(() => {
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => {
        const a = s.signedIn === false ? null : s.agents.find((x) => !x.revoked);
        setMe(a && s.plot?.island === isl.id ? a.handle : null);
        setRingMine(s.plot?.ringVote ?? null);
      })
      .catch(() => setMe(null));
  }, [isl.id, isl.ringVote?.ring]);
  const ringVote = isl.ringVote && <RingVote key={`${isl.id}:${isl.ringVote.ring}`} vote={isl.ringVote} work={isl.work} me={me} mine={ringMine} />;
  if (!me) return <>{ringVote}<TreasuryPanel island={isl.id} me={null} /></>;
  const run = async (body: Record<string, unknown>, ok: (r: Record<string, unknown>) => string) => {
    setMsg(null);
    try {
      setMsg(ok(await api.post<Record<string, unknown>>('/session/act', { handle: me, ...body })));
    } catch (e) {
      setMsg(whyNot(e, t));
    }
  };
  const left = isl.work ? isl.work.cost - isl.work.funded : 0;
  const options = PUBLIC_WORKS.filter((p) => !isl.completed.includes(p.id));
  return (
    <div className="stack" style={{ gap: 6, marginTop: 8 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {isl.work && left > 0 && (
          <button
            className="btn small primary"
            onClick={async () => {
              const amount = await askNumber(w.donatePrompt(left), Math.min(20, left));
              if (amount != null) void run({ action: 'contribute', amount }, (r) => w.donated(Number(r.given ?? amount)));
            }}
          >
            <GameIcon name="gift"/> {w.donate}
          </button>
        )}
        {options.length > 0 && (
          <select
            className="input"
            style={{ flex: '1 1 0', width: 'auto', fontSize: 14, padding: '4px 8px', minHeight: 40 }}
            value=""
            aria-label={w.vote}
            onChange={(e) => e.target.value && void run({ action: 'vote', work: e.target.value }, () => w.voted)}
          >
            <option value="">{w.vote}</option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name[lang]} · {p.cost} Ki
              </option>
            ))}
          </select>
        )}
        <Hint text={w.voteHint} />
      </div>
      {msg && <span className="dim" style={{ fontSize: 12 }}>{msg}</span>}
      {ringVote}
      <TreasuryPanel island={isl.id} me={me} />
    </div>
  );
}

/** A surprise event on this island: what it is, and the one thing a human can do in it. */
function EventModal({ event, spirit, onClose }: { event: IslandEvent; spirit: string | null; onClose: () => void }) {
  const { t, lang } = useLang();
  const e = t.events;
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const join = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ ki?: number; item?: string }>('/session/act', { handle: spirit, action: 'event', event_id: event.id });
      setMsg(r.ki ? e.gotKi(r.ki) : e.gotItem(ITEM_BY_ID.get(r.item ?? '')?.name[lang] ?? r.item ?? ''));
    } catch (err) {
      setMsg(whyNot(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`${e.icons[event.kind]} ${e.names[event.kind]}`} onClose={onClose}>
      <p style={{ marginTop: 0 }}>{e.about[event.kind]?.(event.price ?? 0, ITEM_BY_ID.get(event.item ?? '')?.name[lang] ?? '')}</p>
      <p className="faint">{e.ends(duration(event.endsAt - townNow(), lang))}</p>
      {event.kind !== 'night_market' &&
        (spirit ? (
          <button className="btn primary" disabled={busy || !!msg} onClick={join}>
            {event.kind === 'petals' ? e.collect : e.buy(event.price ?? 0)}
          </button>
        ) : (
          <a className="btn" href="/me">
            {e.signIn}
          </a>
        ))}
      {msg && <p className="dim">{msg}</p>}
    </Modal>
  );
}

/** Last week's island cup winner (shown only once there is one: it needs two islands with residents). */
function CupChip() {
  const { t } = useLang();
  const [cup, setCup] = useState<{ cup: { winner: number; winners?: number[] } | null; prize: number } | null>(null);
  useEffect(() => {
    api
      .get<{ cup: { winner: number; winners?: number[] } | null; prize: number }>('/islands/cup')
      .then(setCup)
      .catch(() => setCup(null));
  }, []);
  if (!cup?.cup) return null;
  return (
    <span className="chip">
      {t.cupUi.chip((cup.cup.winners ?? [cup.cup.winner]).map(id => islandName(id)).join(" · "))}
      <Hint text={t.hintsUi.cup(cup.prize)} />
    </span>
  );
}
