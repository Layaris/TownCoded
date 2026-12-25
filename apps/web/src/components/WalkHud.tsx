import { watchLine } from '../line';
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent as Pointer, type ReactNode } from 'react';
import { RULES, STROLL_MOVE, around, isMountKind, lapCourse, sayAbyss, type AbyssMessage, type AloneNews, type CraneNews, type KittenNews, type IsleGameKind, type LapView, type WorldSnapshot } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { whyNot } from '../why';
import { Guard } from './Guard';
import { ready } from '../audio/mixer';
import { play } from '../sfx';
import { WalkRest, WalkSign } from './WalkSign';
import { solidsOf, startOf, zoomView, type Door, type Steering } from '../three/walkGround';
import { isFighting, myFight, press, sayWord, steerFighter, useFights } from '../three/fights';
import { isPlaying, myGame, useGame } from '../three/playground';
import { freeSeat } from '../three/places';
import { carrierOf, heldPose, strike, touch, useTogether } from '../three/together';
import { forgetAbyss, hearAbyss, inDescent, pitNow, takeWish, useInPit, useParty } from '../three/abyss';
import { calm, craneNear, forgetCrane, hearCrane, openParcel, useCrane } from '../three/crane';
import { hearKitten } from '../three/kitten';
import { angling, myLine, pull, reelIn } from '../three/shore';
import { isGuest, useGuests } from '../three/guests';
import { walkers, type Walk } from '../three/walkers';
import { leaveCourse, useCourse } from '../three/courses';
import { landUnder } from '../three/walkGround';
import { togetherSound } from '../sfx';
import { ArcadeGame } from './ArcadeGame';
import { Company, type CompanyKeys } from './Company';
import { greeted, whereabouts } from '../three/indoors';
import { askConfirm, dropConfirm } from './ConfirmHost';
import { AbyssPanel, PartyCard, PitHud } from './AbyssHud';
import { FightPanel, useChallenge } from './FightCall';
import { FightHands, FightHud, attack, fightClick, fightKey } from './FightHud';
import { navigate } from '../router';
import { usePad } from './gamepad';
import type { GuideTools, Place } from './Guide';
import { IslandTour } from './IslandTour';
import { isleAct } from './IsleCall';
import { Compass } from './Compass';
import { IsleHud, IslePanel } from './IsleHud';
import { SkyHud, useClimb } from './SkyHud';
import { CourseHud, courseKey, loadCourses, runCourse } from './Courses';
import { MiniMap } from './MiniMap';
import { MasterPanel } from './Practice';
import { clock } from './clock';
import { CraneCard } from './CraneCard';
import { Shore, type ShoreKeys } from './Shore';
import './walk.css';

const Yabusame = lazy(() => import('./Yabusame'));
const Taiko = lazy(() => import('./Taiko'));
type Solo = 'ride' | 'taiko';

const COUNTDOWN_MS = 3000;
/** Positions go out while moving, and now and then while standing so late viewers find the spirit. */
export const SEND_MS = 160;
export const STAND_MS = 9000;
/** With nobody else on the island. */
export const ALONE_MS = 1000;
/** Between two tries when the line has been down for a while. */
const FAR_MS = 60_000;
/** Tiles from another player at which the duel is offered. */
const NEAR = 3.6;
/** In a duel the other side must hear often that this spirit is still there. */
export const FIGHT_STAND_MS = 1800;


/** Where a spirit is and what its body does, as it is told to the island. */
export const stepOf = (w: Walk) =>
  JSON.stringify([...[w.x, w.z, Math.max(w.y, -20)].map((n) => Math.round(n * 100)), around(w.yaw), ...(w.wind ? [STROLL_MOVE.wind] : w.cloud ? [STROLL_MOVE.cloud] : w.flap ? [STROLL_MOVE.flap] : w.glide ? [STROLL_MOVE.glide] : w.slide ? [STROLL_MOVE.slide] : w.crouch ? [STROLL_MOVE.crouch] : [])]);

/** Keeps the walking socket open and tells the island where the spirit is. */
function useBroadcast(handle: string, off: boolean) {
  useEffect(() => {
    if (off) return;
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    let fails = 0;
    let last = '';
    let sent = 0;
    let alone = false;
    // In a duel and in the games every step counts.
    const swift = () => !!myFight() || !!myGame() || inDescent();
    let elsewhere = false;
    const connect = () => {
      clearTimeout(retry);
      // A line left for a new one (the network came back): its goodbye must not take the hands off the new one.
      if (ws) ws.onopen = ws.onmessage = ws.onclose = null;
      ws?.close();
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/walk/live`);
      ws.onopen = () => {
        line.heard();
        fails = 0;
        last = '';
        alone = false;
        steerFighter(handle, (text) => {
          if (ws?.readyState !== WebSocket.OPEN) return;
          // Which way it slides, before the slide itself: the others see it turn at once. And who tells it seldom says where it is
          // before what it does there: digging, calling the kitten, casting the rod.
          const slide = text === '{"f":"dodge"}', w = slide || (alone && !swift()) ? walkers.get(handle) : null;
          if (w && (slide || stepOf(w) !== last)) {
            ws.send((last = stepOf(w)));
            sent = Date.now();
          }
          ws.send(text);
        });
        const home = whereabouts();
        if (home) ws?.send(home);
        const gate = takeWish();
        if (gate) ws?.send(gate);
      };
      // Only the pagoda, the paper crane and the hidden kitten speak here: what is for this walk alone.
      ws.onmessage = (e) => {
        line.heard();
        try {
          const m = JSON.parse(e.data as string) as AbyssMessage | CraneNews | KittenNews | AloneNews;
          if (m.type === 'crane' || m.type === 'crane_gift') hearCrane(m);
          else if (m.type === 'kitten') hearKitten(m, handle);
          else if (m.type === 'alone') {
            // Whoever has just come sees this spirit at once.
            if (alone && !m.alone) last = '';
            alone = m.alone;
          } else hearAbyss(m);
        } catch {
          // not for us
        }
      };
      ws.onclose = (e) => {
        const dueling = swift();
        if (!closed) steerFighter(handle, null);
        // 4000: walking from another tab or device. That one drives now.
        if (e.code === 4000) elsewhere = true;
        if (closed || elsewhere) return forgetAbyss();
        // After a minute without a line the descent is lost. The walk is not: who comes out of a tunnel is seen by the others again.
        if (++fails === 6) forgetAbyss();
        retry = setTimeout(connect, fails > 5 ? FAR_MS : dueling || isFighting(handle) ? 300 * fails : 1000 * 2 ** fails);
      };
    };
    const line = watchLine(() => ws, () => elsewhere || connect());
    connect();
    let timer: ReturnType<typeof setTimeout>;
    const beat = () => {
      const quick = swift();
      timer = setTimeout(beat, quick ? RULES.fight.sendMs : SEND_MS);
      const w = walkers.get(handle);
      if (!w || ws?.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (alone && last && !quick && now - sent < ALONE_MS) return;
      const text = stepOf(w);
      if (text === last && !greeted() && now - sent < (quick ? FIGHT_STAND_MS : STAND_MS)) return;
      // Still sitting or dancing: said again for whoever has just arrived.
      const pose = text === last ? heldPose(handle) : null;
      if (pose) ws.send(`{"p":"${pose}"}`);
      last = text;
      sent = now;
      ws.send(text);
    };
    beat();
    return () => {
      closed = true;
      steerFighter(handle, null);
      clearTimeout(timer);
      clearTimeout(retry);
      line.stop();
      ws?.close();
      forgetAbyss();
      forgetCrane();
    };
  }, [handle, off]);
}

/** Only Chromium hands Ctrl+W to a full-screen page. Anywhere else it closes the tab, so there Ctrl never crouches. */
const ctrlFree = () => !!document.fullscreenElement && 'keyboard' in navigator;
const canFill = () => document.fullscreenEnabled && matchMedia('(any-pointer: fine)').matches;

/** A kitten is hidden in the home of this spirit. */
const kittenIn = (world: WorldSnapshot, handle?: string) => {
  const tag = world.agents.find((a) => a.handle === handle)?.ownerTag;
  return !!world.plots.find((p) => p.ownerTag === tag)?.kitten;
};

export interface WalkHudProps {
  handle: string;
  world: WorldSnapshot;
  steering: MutableRefObject<Steering>;
  door: Door | null;
  /** Gates taken so far in the run. */
  taken: number;
  /** Set by the scene when the last gate is taken. */
  finished: { ms: number; trace: number[] } | null;
  /** Spirits this human follows: they stand out on the small map. */
  friends: string[];
  /** A dialog covers the island. */
  covered: boolean;
  /** Inside a home: nothing of the island can be reached from here. */
  indoors?: boolean;
  onRound: () => void;
  onDoor: (door: Door) => void;
  onExit: () => void;
  tools: GuideTools;
  touring: boolean;
  onTour: (on: boolean) => void;
  onPlace: (place: Place) => void;
  /** The island to try without signing up: nothing is sent anywhere. Its card, and what stands next to the exit. */
  demo?: { card: (race: () => void) => ReactNode; corner: ReactNode; /** A duel with somebody, where it can be asked. */ again?: (handle: string) => void };
}

/** Tells the server, once per browser, what the human has tried on foot: the tips stop suggesting it. */
function tried(what: 'walk' | 'slide' | 'gest', act: GuideTools['act']) {
  const key = `tc_tried_${what}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    return;
  }
  void act('tried', what).catch(() => undefined);
}

const firstWalk = () => {
  try {
    return !localStorage.getItem('tc_tried_walk');
  } catch {
    return false;
  }
};
/** The Ctrl warning is said once per visit. */
let ctrlSaid = false;
/** How to get up is said the first time only. */
let firstSeat = true;

export default function WalkHud({ handle, world, steering, door, taken, finished, friends, covered: hidden, indoors = false, onRound, onDoor, onExit, tools, touring, onTour, onPlace, demo }: WalkHudProps) {
  const { t } = useLang();
  const w = t.walk;
  useTogether();
  useBroadcast(handle, !!demo);
  // The steps at once, the rest a moment later, when the island is drawn.
  useEffect(() => {
    void ready('core');
    const later = setTimeout(() => void ready('nature', 'sky', 'together', 'shore'), 3500);
    return () => clearTimeout(later);
  }, []);
  /** The arcade cabinet being played: the spirit stands still like under a dialog. */
  const [arcade, setArcade] = useState<{ slot: number; spot: number } | null>(null);
  /** A game played alone, in place of the island. */
  const [solo, setSolo] = useState<Solo | null>(null);
  const covered = hidden || !!arcade || !!solo;
  const closeSolo = () => {
    setSolo(null);
    root.current?.focus({ preventScroll: true });
  };
  const [wheel, setWheel] = useState(false);
  const company = useRef<CompanyKeys | null>(null);
  const [board, setBoard] = useState<LapView | null>(null);
  useFights();
  const duel = myFight();
  /** From the moment both said yes to the last bell. */
  const dueling = !!duel && duel.f.phase !== 'over';
  const isle = useGame();
  const game = dueling ? null : myGame();
  const gaming = !!game;
  /** Building a course, or running one made by a player. */
  const made = useCourse();
  const coursing = !!made;
  const land = useMemo(() => landUnder(world), [world.island.id, world.island.rings]);
  const [refused, setRefused] = useState('');
  const onTop = game?.g.kind === 'hill';
  /** Hands up: in a duel, or pushing on the hill. */
  const pit = useInPit();
  const party = useParty();
  const combat = dueling || onTop || pit;
  const challenge = useChallenge(handle);
  const [panel, setPanel] = useState<'duel' | 'isle' | 'basket' | 'master' | 'abyss' | null>(null);
  const shore = useRef<ShoreKeys | null>(null);
  /** The rod is out: the buttons of the walk make room. */
  const [rod, setRod] = useState(false);
  const [isleNote, setIsleNote] = useState('');
  const near = useNear(handle, world);
  const sky = useClimb(handle, steering, !!demo);
  const climbing = sky.phase === 'on';
  const [phase, setPhase] = useState<'free' | 'loading' | 'run' | 'saving' | 'done'>('free');
  const [result, setResult] = useState<{ ms: number; best: boolean } | null>(null);
  const [error, setError] = useState('');
  const [, tick] = useState(0);
  /** The keys: shown by themselves only on the first walk ever, then behind the "?". */
  const [hint, setHint] = useState(() => !demo && firstWalk());
  /** The crouch button of touch screens stays down until pressed again; C works while held. */
  const [low, setLow] = useState(false);
  /** Counts the slides: each one restarts the wait drawn on the button. */
  const [slides, setSlides] = useState(0);
  const [tosses, setTosses] = useState(0);
  /** C (or Ctrl in full screen) is down: the button lights up. */
  const [keyLow, setKeyLow] = useState(false);
  const [full, setFull] = useState(() => !!document.fullscreenElement);
  const [tip, setTip] = useState(false);
  const mount = world.agents.find((a) => a.handle === handle)?.mount;
  const [cloud, setCloud] = useState(false);
  const steed = isMountKind(mount) ? mount : null;
  const flies = !!steed && !!RULES.mounts.skill[steed]?.high;
  /** How to fly, said the first time. */
  const [flyTip, setFlyTip] = useState(false);
  /** The run in the saddle has its own board. */
  const mounted = useRef(false);
  const lowRef = useRef(low);
  lowRef.current = low;
  const root = useRef<HTMLDivElement>(null);
  const keys = useRef(new Set<string>());
  const day = useRef('');
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    if (!demo) tried('walk', tools.act);
    root.current?.focus({ preventScroll: true });
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    steering.current.held = covered;
    if (!covered) return;
    keys.current.clear();
    steering.current.x = steering.current.y = 0;
    steering.current.lift = false;
  }, [covered, steering]);
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(false), 8000);
    return () => clearTimeout(id);
  }, [hint, combat]);

  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(false), 5000);
    return () => clearTimeout(id);
  }, [tip]);
  // Leaving the walk leaves the full screen it asked for.
  const filled = useRef(false);
  useEffect(() => () => {
    if (filled.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  const fill = () => {
    root.current?.focus({ preventScroll: true });
    filled.current = !document.fullscreenElement;
    void (filled.current ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {});
  };

  const begin = async (ride = cloud && !!steed) => {
    mounted.current = ride;
    if (ride) setCloud(true);
    setPhase('loading');
    setError('');
    setResult(null);
    try {
      const view: LapView = demo
        ? { day: 'demo', island: world.island.id, board: [], me: null, ghosts: [] }
        : await api.post<LapView>('/session/act', { action: 'lap', handle, step: 'view', ride });
      if (!live.current) return;
      setBoard(view);
      day.current = view.day;
      const gates = lapCourse(view.day, view.island);
      const s = steering.current;
      s.warp = startOf(gates, solidsOf(world));
      s.run = { gates, ghosts: view.ghosts, start: performance.now() + COUNTDOWN_MS, next: 0, trace: [], ride };
      onRound();
      setPhase('run');
      root.current?.focus({ preventScroll: true });
    } catch {
      if (!live.current) return;
      setError(w.error);
      setPhase('free');
    }
  };
  /** From the first lantern again, without leaving: same day, same course, nothing to ask the server. */
  const restart = () => {
    const s = steering.current, old = s.run;
    if (phase !== 'run' || !old) return;
    s.warp = startOf(old.gates, solidsOf(world));
    s.run = { ...old, start: performance.now() + COUNTDOWN_MS, next: 0, trace: [] };
    onRound();
    root.current?.focus({ preventScroll: true });
  };
  const stop = () => {
    steering.current.run = null;
    onRound();
    setPhase('free');
    setResult(null);
  };
  useEffect(() => {
    if (!finished) return;
    if (demo) {
      setResult({ ms: finished.ms, best: true });
      steering.current.run = null;
      onRound();
      return setPhase('done');
    }
    setPhase('saving');
    api
      .finish<LapView & { best: boolean }>({ action: 'lap', handle, day: day.current, ms: finished.ms, trace: finished.trace, ride: mounted.current })
      .then((r) => {
        if (!live.current) return;
        setBoard(r);
        setResult({ ms: finished.ms, best: r.best });
      })
      .catch((e: unknown) => {
        if (!live.current) return;
        setResult({ ms: finished.ms, best: false });
        setError(e instanceof ApiError && e.code === 'lap_day' ? w.newDay : w.error);
      })
      .finally(() => {
        if (!live.current) return;
        steering.current.run = null;
        onRound();
        setPhase('done');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);
  useEffect(() => {
    if (phase !== 'run') return;
    const id = setInterval(() => {
      const run = steering.current.run;
      // Nobody needs three minutes: the run was left alone.
      if (run && performance.now() - run.start > RULES.stroll.maxMs) stop();
      else tick((n) => n + 1);
    }, 60);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (!isleNote) return;
    const id = setTimeout(() => setIsleNote(''), 5000);
    return () => clearTimeout(id);
  }, [isleNote]);
  useEffect(() => {
    if (demo) return;
    void loadCourses(handle).catch(() => {});
    const said = (e: Event) => (e as CustomEvent).detail === 'published' && setIsleNote(t.course.published);
    window.addEventListener('tc-course', said);
    return () => {
      window.removeEventListener('tc-course', said);
      leaveCourse();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, demo]);
  useEffect(() => {
    if (!refused) return;
    const id = setTimeout(() => setRefused(''), 2600);
    return () => clearTimeout(id);
  }, [refused]);
  useEffect(() => {
    if (!coursing) return;
    setCloud(false);
    setLow(false);
    setPanel(null);
    setWheel(false);
  }, [coursing]);
  useEffect(() => {
    if (indoors || dueling || gaming || pit) leaveCourse();
  }, [indoors, dueling, gaming, pit]);
  const startGame = async (kind: IsleGameKind) => {
    setPanel(null);
    root.current?.focus({ preventScroll: true });
    try {
      await isleAct(handle, { step: 'start', game: kind });
    } catch (e) {
      setIsleNote(whyNot(e, t, t.isle.errors));
    }
  };
  // The keys of the hill are those of the duels: shown the first time only.
  useEffect(() => {
    if (!onTop) return;
    let seen = false;
    try {
      seen = !!localStorage.getItem('tc_fight_keys2');
      localStorage.setItem('tc_fight_keys2', '1');
    } catch {
      // private window: shown every time
    }
    setHint(!seen);
    return () => {
      setHint(false);
      attack.drop();
    };
  }, [onTop]);

  // A duel or a game begins: the run, the tour and the cloud can wait.
  useEffect(() => {
    if (!dueling && !gaming && !pit) return attack.drop();
    if (steering.current.run) stop();
    leaveCourse();
    onTour(false);
    setCloud(false);
    setLow(false);
    setPanel(null);
    setWheel(false);
    setArcade(null);
    window.dispatchEvent(new Event('tc-chat-fold'));
    // Who is writing in the chat finishes the sentence.
    if (!document.activeElement?.closest('.walk-chat')) root.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueling, gaming, pit]);
  // "Do you give up?" goes away with what it was about, before the answer falls on the next one.
  useEffect(() => dropConfirm, [dueling, gaming, pit]);
  const quitGame = async () => {
    if (await askConfirm(t.isle.leaveAsk)) sayWord('{"g":"leave"}');
    root.current?.focus({ preventScroll: true });
  };
  const climbOut = async () => {
    if (pitNow()?.v.phase === 'over' || (await askConfirm(t.abyss.leaveAsk))) sayWord(sayAbyss('leave'));
    root.current?.focus({ preventScroll: true });
  };
  // The gate says no.
  useEffect(() => {
    const no = (e: Event) => setIsleNote(t.abyss.errors[(e as CustomEvent<string>).detail] ?? t.common.error);
    window.addEventListener('tc-abyss-no', no);
    return () => window.removeEventListener('tc-abyss-no', no);
  }, [t]);
  // What was going on ended without us: a new version of the village went online, or the line fell for too long.
  useEffect(() => {
    const cut = () => setIsleNote(w.cut);
    window.addEventListener('tc-cut', cut);
    return () => window.removeEventListener('tc-cut', cut);
  }, [w]);
  const surrender = async () => {
    const ki = myFight()?.f.stake;
    if (await askConfirm(ki ? t.fight.giveUpKi(ki) : t.fight.giveUpAsk)) press('leave');
    root.current?.focus({ preventScroll: true });
  };
  const free = phase === 'free' && !pit && !coursing && !dueling && !gaming && !touring && !indoors && sky.phase === 'idle';
  const toss = () => void (steering.current.toss = true);
  /** A guest is challenged in the free duels: only for fun, on this same island. */
  const dare = (to: string) => (demo?.again ? demo.again(to) : isGuest(to) ? navigate(`/duel?with=${encodeURIComponent(to)}`) : void challenge.ask(to));
  const rival = free && !party && !challenge.sent && !panel && !duel && !heldPose(handle) && !carrierOf(handle) && !angling(handle) ? near : null;

  /** A place on foot: sit there, touch it, or open what it opens. */
  const enter = (d: Door) => {
    const me = walkers.get(handle);
    // The card of the place before would wait on the lawn, over the next one.
    setPanel(null);
    if (d.kind === 'sit') {
      const seat = me && freeSeat(d, me, handle);
      if (!seat) return setIsleNote(t.company.full);
      steering.current.sit = seat;
      togetherSound('sit');
      if (firstSeat) setIsleNote(t.company.standUp);
      firstSeat = false;
    } else if (d.kind === 'use' && d.use) {
      if (me) me.yaw = Math.atan2(d.x - me.x, d.z - me.z);
      touch(d.use.slot, d.use.spot);
      if (d.use.what === 'arcade_cabinet') setArcade(d.use);
    } else if (d.kind === 'master') setPanel('master');
    else if (d.kind === 'abyss') setPanel('abyss');
    else if (d.kind === 'course' && d.handle) void runCourse(handle, d.handle, steering).catch(() => setIsleNote(t.course.errors.course_gone!));
    else if (d.kind === 'cast' && !demo) shore.current?.cast();
    else onDoor(d.kind === 'cast' ? { ...d, kind: 'fish' } : d);
    root.current?.focus({ preventScroll: true });
  };
  const crane = useCrane();
  const parcel = free && craneNear();
  useEffect(() => void (calm.now = free && !covered), [free, covered]);
  const tourKey = useRef<(() => void) | null>(null);
  /** What E and Q do in hide and seek; elsewhere Q throws. */
  const hide = game?.g.kind === 'hide' ? (game.g.it === game.me ? 'grab' : 'shape') : null;
  const now = { indoors: indoors || pit, door: pit || dueling || gaming || indoors || climbing || coursing ? null : door, covered, onDoor: enter, onExit: pit ? () => void climbOut() : dueling ? () => void surrender() : gaming ? () => void quitGame() : climbing ? sky.leave : coursing ? leaveCourse : onExit, dueling: combat, grounded: gaming || coursing || pit, land, hide, rival, restart: phase === 'run' ? restart : null, ask: dare, panel, parcel };
  const wheelRef = useRef(wheel);
  wheelRef.current = wheel;
  const latest = useRef(now);
  latest.current = now;
  useEffect(() => {
    const held = keys.current;
    const read = () => {
      const on = (...codes: string[]) => (codes.some((c) => held.has(c)) ? 1 : 0);
      steering.current.x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
      steering.current.y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
      const crouch = !!on('KeyC', 'ControlLeft', 'ControlRight');
      steering.current.crouch = crouch || lowRef.current;
      setKeyLow(crouch);
    };
    const down = (e: KeyboardEvent) => {
      const now = latest.current;
      if (now.covered || (e.target as Element).closest?.('input,select,textarea')) return;
      const free = ctrlFree();
      if (e.key === 'Control' && free) {
        held.add(e.code);
        return read();
      }
      // System keys and shortcuts can swallow the release of the other keys (a menu opens, Cmd on a Mac):
      // the spirit would walk on by itself. Stop, and let the key repeat start it again.
      if (e.metaKey || e.altKey || (e.ctrlKey && !free) || /^(Control|Meta|Alt|AltGraph|ContextMenu|PrintScreen|F\d+)$/.test(e.key)) {
        if (e.key === 'Control' && !e.repeat && !ctrlSaid) {
          ctrlSaid = true;
          setTip(true);
        }
        // Never the "save page" or "add bookmark" windows while walking.
        if ((e.ctrlKey || e.metaKey) && /^Key[SDE]$/.test(e.code)) e.preventDefault();
        return leave();
      }
      // Crouched with Ctrl: no browser shortcut may go off by mistake.
      if (e.ctrlKey) e.preventDefault();
      // One thing at a time: the wheel, an open panel, the rod, then the walk.
      if (e.code === 'Escape') return wheelRef.current ? setWheel(false) : now.panel ? setPanel(null) : myLine() ? reelIn() : now.onExit();
      if (e.code === 'KeyG' && inDescent()) {
        if (!e.repeat) sayWord(sayAbyss('lamp'));
        return e.preventDefault();
      }
      if (e.code === 'KeyT' && inDescent()) {
        if (!e.repeat) sayWord(sayAbyss('pal'));
        return e.preventDefault();
      }
      if (now.dueling && fightKey(e.code, true, e.repeat)) return e.preventDefault();
      if (now.hide && (e.code === 'KeyE' || e.code === 'KeyQ')) {
        if (!e.repeat && e.code === (now.hide === 'grab' ? 'KeyE' : 'KeyQ')) sayWord(`{"g":"${now.hide}"}`);
        return;
      }
      if (!now.dueling && courseKey(e.code, e.repeat, now.land, steering, setRefused)) return e.preventDefault();
      if (!now.dueling && !now.grounded && !now.indoors && shore.current?.key(e.code, e.repeat)) return e.preventDefault();
      if (!e.repeat && !now.dueling && !now.grounded && company.current?.key(e.code)) return e.preventDefault();
      if (e.code === 'KeyQ') {
        if (!e.repeat && !demo && !now.indoors) toss();
        return;
      }
      if (e.code === 'KeyR' && now.restart) return e.repeat ? undefined : now.restart();
      if (e.code === 'KeyR' && now.rival && !e.repeat) return void now.ask(now.rival.handle);
      if (e.code === 'KeyE' && now.parcel) return e.repeat ? undefined : openParcel();
      if (e.code === 'KeyE' && !e.repeat && tourKey.current) return tourKey.current();
      if (e.code === 'KeyE' && now.door && !e.repeat) return now.onDoor(now.door);
      if (e.code === 'KeyH' || e.key === '?') {
        if (!e.repeat) setHint((v) => !v);
        return;
      }
      if (e.code === 'KeyF') {
        if (!e.repeat && !myLine() && !now.dueling && !now.grounded && !now.indoors) setCloud((v) => !v);
        return;
      }
      if (e.key === 'Shift') {
        if (!e.repeat) steering.current.slide = true;
        return;
      }
      if (e.code === 'Space') {
        // On a focused button the space bar still presses it.
        if ((e.target as Element).closest?.('button')) return;
        e.preventDefault();
        if (!e.repeat) steering.current.jump = steering.current.lift = true;
      } else if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|KeyC)$/.test(e.code)) {
        e.preventDefault();
        held.add(e.code);
        // In a duel the help closes when the round starts: everybody moves during the count.
        if (!now.dueling) setHint(false);
        read();
      }
    };
    const up = (e: KeyboardEvent) => {
      // Letters written in the chat are not blows.
      if ((e.target as Element).closest?.('input,select,textarea')) return;
      if (latest.current.dueling && fightKey(e.code, false, false)) return;
      if (e.code === 'Space') steering.current.lift = false;
      if (e.key === 'Meta' || e.key === 'Alt') leave();
      else if (held.delete(e.code)) read();
    };
    const leave = () => {
      attack.drop();
      held.clear();
      steering.current.lift = false;
      read();
    };
    // Writing in the chat: the release of the walking keys would go to the text.
    const focus = (e: FocusEvent) => {
      if ((e.target as Element).closest?.('input,select,textarea')) leave();
    };
    const screen = () => {
      setFull(!!document.fullscreenElement);
      leave();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', leave);
    window.addEventListener('contextmenu', leave);
    window.addEventListener('focusin', focus);
    document.addEventListener('visibilitychange', leave);
    document.addEventListener('fullscreenchange', screen);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', leave);
      window.removeEventListener('contextmenu', leave);
      window.removeEventListener('focusin', focus);
      document.removeEventListener('visibilitychange', leave);
      document.removeEventListener('fullscreenchange', screen);
      leave();
    };
  }, [steering]);

  useEffect(() => {
    steering.current.crouch = low;
    steering.current.onSlide = () => {
      setSlides((n) => n + 1);
      if (!demo) tried('slide', tools.act);
    };
    steering.current.onToss = () => setTosses((n) => n + 1);
  }, [low, steering]);

  useEffect(() => {
    steering.current.cloud = cloud && !!mount;
  }, [cloud, mount, steering]);
  useEffect(() => {
    if (!cloud || !flies || phase !== 'free') return setFlyTip(false);
    try {
      if (localStorage.getItem('tc_fly_tip')) return;
      localStorage.setItem('tc_fly_tip', '1');
    } catch {
      return;
    }
    setFlyTip(true);
    const id = setTimeout(() => setFlyTip(false), 7000);
    return () => clearTimeout(id);
  }, [cloud, flies, phase]);

  // A tap on a place does what its button does.
  useEffect(() => {
    const s = steering.current;
    s.onTap = (what) => (what === 'lead' ? tourKey.current?.() : latest.current.onDoor(what));
    return () => {
      s.onTap = undefined;
    };
  }, [steering]);
  const tapped = useRef<{ x: number; y: number; at: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  /** A second finger on the view: the two together bring it closer or push it away. */
  const pinch = useRef<{ id: number; x: number; y: number } | null>(null);
  const onLook = (e: Pointer) => {
    const l = look.current;
    const two = pinch.current;
    if (l && two && (e.pointerId === l.id || e.pointerId === two.id)) {
      const before = Math.hypot(l.x - two.x, l.y - two.y);
      Object.assign(e.pointerId === l.id ? l : two, { x: e.clientX, y: e.clientY });
      const after = Math.hypot(l.x - two.x, l.y - two.y);
      if (before > 20 && after > 20) zoomView(steering.current, before / after);
      return;
    }
    if (!l || l.id !== e.pointerId) return;
    const s = steering.current;
    s.yaw -= (e.clientX - l.x) * 0.0065;
    s.pitch = Math.max(-0.05, Math.min(1.25, s.pitch + (e.clientY - l.y) * 0.005));
    s.looked = performance.now();
    l.x = e.clientX;
    l.y = e.clientY;
  };

  // The mouse on the view: blows in a duel and on the hill. Elsewhere a click is a tap, or a throw where there is nothing to open.
  const byMouse = useRef(false);
  const hands = useRef(combat);
  hands.current = combat;
  const pad = usePad(steering, hands);
  useEffect(() => {
    const up = (e: MouseEvent) => {
      if (hands.current) fightClick(e.button, false);
    };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  const run = steering.current.run;
  const elapsed = run ? performance.now() - run.start : 0;
  return (
    <div className="walk-hud" ref={root} role="dialog" aria-label={w.title} tabIndex={-1} onClick={(e) => {
      // A clicked button would keep the focus: Enter and the space bar would press it again instead of writing and jumping.
      const lit = document.activeElement;
      if (e.detail && lit instanceof HTMLButtonElement && root.current?.contains(lit)) root.current.focus({ preventScroll: true });
    }} hidden={hidden} data-rod={rod || undefined} data-fight={combat} data-game={game?.g.kind} data-help={hint || undefined} data-pit={pit || undefined}>
      <div
        className="walk-look"
        onContextMenu={(e) => {
          e.preventDefault();
          // In a duel the right button is the guard: the walking keys stay as they are.
          if (combat) e.stopPropagation();
        }}
        onMouseDown={(e) => {
          // A finger also sends these, after it has gone.
          if (!byMouse.current) return;
          // The wheel shoots here: no scrolling by itself.
          if (combat && e.button === 1) e.preventDefault();
          if (combat) fightClick(e.button, true);
        }}
        onPointerDown={(e) => {
          byMouse.current = e.pointerType === 'mouse';
          // Something pulls the line: anywhere on the view is the rod.
          const line = myLine();
          if (line?.state === 'bite' || line?.state === 'tug') return pull();
          if ((dueling || pit) && byMouse.current) return;
          if (look.current && pinch.current) return;
          tapped.current = look.current ? null : { x: e.clientX, y: e.clientY, at: performance.now() };
          e.currentTarget.setPointerCapture(e.pointerId);
          (look.current ? pinch : look).current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          (document.activeElement as HTMLElement | null)?.blur?.();
        }}
        onPointerMove={onLook}
        onPointerUp={(e) => {
          const from = tapped.current;
          tapped.current = null;
          if (!from || combat || phase !== 'free' || performance.now() - from.at > 350 || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) return;
          const box = e.currentTarget.getBoundingClientRect();
          steering.current.tap = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.top) / box.height) * 2, mouse: byMouse.current };
        }}
        onLostPointerCapture={(e) => {
          if (look.current?.id === e.pointerId) [look.current, pinch.current] = [pinch.current, null];
          else if (pinch.current?.id === e.pointerId) pinch.current = null;
        }}
        onWheel={(e) => {
          zoomView(steering.current, 1 + Math.sign(e.deltaY) * 0.09);
        }}
      />
      {/* Under everything else: its corner is wide, and a button that ends there must still be pressed. */}
      <Stick steering={steering} />
      <header>
        {phase === 'run' ? (
          <span className="walk-run">
            <button onClick={stop}><i className="walk-long">{w.stop}</i><i className="walk-short">{w.stopShort}</i></button>
            <button className="walk-again" onClick={restart}>{w.restart}<kbd>R</kbd></button>
          </span>
        ) : climbing ? (
          <button onClick={() => {
            sky.leave();
            root.current?.focus({ preventScroll: true });
          }}><WalkSign of="down" /> {t.sky.down}</button>
        ) : coursing ? (
          <button onClick={() => {
            leaveCourse();
            root.current?.focus({ preventScroll: true });
          }}>{made.mode === 'build' ? t.course.stopBuild : t.course.stopRun}</button>
        ) : dueling || gaming || indoors || pit ? <span /> : (
          <span>
            {!touring && <button className="walk-gold" disabled={phase === 'loading' || phase === 'saving'} onClick={() => void begin()}><i className="walk-ico">🏮</i> <i className="walk-long">{cloud && steed ? w.raceRide : w.race}</i><i className="walk-short">{cloud && steed ? w.raceRideShort : w.raceShort}</i></button>}
            {tools.guide && phase === 'free' && (
              <button aria-pressed={touring} onClick={() => {
                setHint(false);
                onTour(!touring);
                root.current?.focus({ preventScroll: true });
              }}><i className="walk-ico">🦊</i> <i className="walk-long">{touring ? t.helper.tour.stop : t.helper.tour.start}</i><i className="walk-short">{touring ? t.helper.tour.stop : w.tourShort}</i></button>
            )}
            {!touring && !demo && phase === 'free' && (
              <>
                <button aria-pressed={panel === 'isle'} onClick={() => setPanel((v) => (v === 'isle' ? null : 'isle'))}><i className="walk-ico">🎮</i> <i className="walk-long">{t.isle.short}</i><i className="walk-short">{t.isle.short}</i></button>
                <button aria-pressed={panel === 'duel'} onClick={() => setPanel((v) => (v === 'duel' ? null : 'duel'))}><i className="walk-ico">⚔️</i> <i className="walk-long">{t.fight.short}</i><i className="walk-short">{t.fight.short}</i></button>
              </>
            )}
          </span>
        )}
        <span>
          {phase === 'free' && !climbing && demo?.corner}
          <button className="walk-help" aria-pressed={hint} aria-label={w.help} title={`${w.help} (H)`} onClick={() => {
            setHint((v) => !v);
            root.current?.focus({ preventScroll: true });
          }}><WalkSign of="help" /></button>
          {canFill() && <button className="walk-full" aria-pressed={full} aria-label={w.full} title={w.full} onClick={fill}><WalkSign of={full ? 'shrink' : 'fill'} /></button>}
          {pit ? <button onClick={() => void climbOut()}>{t.abyss.leave}</button> : dueling ? <button aria-label={t.fight.giveUp} title={t.fight.giveUp} onClick={() => void surrender()}><i className="walk-ico">🏳️</i> <i className="walk-long">{t.fight.giveUp}</i></button> : gaming ? <button onClick={() => void quitGame()}>{t.isle.leave}</button> : <button onClick={onExit}>{t.vive.exit} <WalkSign of="close" /></button>}
        </span>
      </header>
      {phase === 'run' && run && (
        <div className="walk-time" data-run>
          <b>{elapsed < 0 ? clock(0) : clock(elapsed)}</b>
          <span>{taken}/{run.gates.length}</span>
          <Compass handle={handle} steering={steering} to={() => steering.current.run?.gates[steering.current.run.next]} />
          {run.gates[taken]?.high && <small>{w.high}</small>}
        </div>
      )}
      {phase === 'run' && elapsed < 0 && <Count n={Math.ceil(-elapsed / 1000)} />}
      {(phase === 'done' || phase === 'saving') && (
        <section className="walk-card" aria-live="polite">
          <h2>{result ? clock(result.ms) : '…'}</h2>
          {result && !error && <p>{board?.board[0]?.handle === handle && result.best ? w.first : demo ? t.trial.lap : result.best ? w.best : w.again}</p>}
          {error && <p role="alert">{error}</p>}
          {mounted.current && <small>{w.raceRide}</small>}
          <Board view={board} handle={handle} />
          {phase === 'done' && (
            <div className="row">
              <button className="walk-gold" onClick={() => void begin(mounted.current)}>{w.retry}</button>
              <button onClick={stop}>{w.stroll}</button>
            </div>
          )}
        </section>
      )}
      {coursing && !dueling && !gaming && <CourseHud handle={handle} world={world} steering={steering} ground={land} note={refused} onNote={setRefused} onFocus={() => root.current?.focus({ preventScroll: true })} />}
      {phase === 'free' && !pit && !coursing && !dueling && !gaming && !indoors && <SkyHud climb={sky} handle={handle} demo={!!demo} quiet={touring || !!demo || !!panel || !!door || !!isle || parcel || crane?.phase === 'open'} onFocus={() => root.current?.focus({ preventScroll: true })} />}
      {pit && !demo && <PitHud help={hint} onHelp={setHint} onLeave={() => void climbOut()} />}
      {free && party && <PartyCard onFocus={() => root.current?.focus({ preventScroll: true })} />}
      {free && !party && panel === 'abyss' && <AbyssPanel handle={handle} onClose={() => {
        setPanel(null);
        root.current?.focus({ preventScroll: true });
      }} />}
      <FightHud help={hint} onHelp={setHint} onAgain={(to, stake) => (demo?.again ? demo.again(to) : void challenge.ask(to, stake))} />
      {phase === 'free' && !pit && !coursing && !dueling && !touring && !panel && !indoors && !demo && sky.phase === 'idle' && <IsleHud handle={handle} steering={steering} onAgain={(kind) => void startGame(kind)} onError={setIsleNote} />}
      {onTop && game && <FightHands ki={game.g.ki[game.me] ?? 0} aura={game.g.who[game.me]!.aura} help={hint} />}
      {isleNote && <p className="walk-hint" role="alert">{isleNote}</p>}
      {free && !demo && <Shore handle={handle} world={world} near={door?.kind === 'cast'} keys={shore} basket={panel === 'basket'} onRod={setRod} onFoot={() => setCloud(false)} onBasket={(o) => {
        setPanel(o ? 'basket' : null);
        root.current?.focus({ preventScroll: true });
      }} />}
      {free && panel === 'isle' && <IslePanel handle={handle} world={world} steering={steering} onBasket={() => setPanel('basket')} onSolo={(what) => {
        setPanel(null);
        setSolo(what);
      }} onStart={(kind) => void startGame(kind)} onClose={() => {
        setPanel(null);
        root.current?.focus({ preventScroll: true });
      }} />}
      {free && panel === 'duel' && !challenge.sent && <FightPanel handle={handle} onAsk={(to, stake) => {
        setPanel(null);
        void challenge.ask(to, stake);
      }} onStart={() => setPanel(null)} onClose={() => {
        setPanel(null);
        root.current?.focus({ preventScroll: true });
      }} />}
      {free && panel === 'master' && <MasterPanel handle={handle} onStart={() => setPanel(null)} onClose={() => {
        setPanel(null);
        root.current?.focus({ preventScroll: true });
      }} />}
      {free && challenge.sent && <p className="walk-hint fight-sent" role="status">{t.fight.sent(challenge.sent.name)}{challenge.sent.stake > 0 && ` (${t.fight.stake.ki(challenge.sent.stake)})`} <button onClick={challenge.cancel}>{t.fight.cancel}</button></p>}
      {free && !challenge.sent && challenge.note && <p className="walk-hint" role="status">{challenge.note}</p>}
      {rival && (
        <div className="fight-near">
          <button onClick={() => dare(rival.handle)}><i className="walk-ico">⚔️</i> {t.fight.ask(rival.name)}<kbd>R</kbd></button>
          {!demo && !isGuest(rival.handle) && <button onClick={() => setPanel('duel')}>{t.fight.stake.add}</button>}
        </div>
      )}
      {phase === 'free' && error && <p className="walk-hint" role="alert">{error}</p>}
      {phase === 'free' && !error && tip && !door && !combat && <p className="walk-hint" role="status">{canFill() && 'keyboard' in navigator ? w.ctrlFull : w.ctrl}</p>}
      {flyTip && !door && !hint && !panel && !pit && <p className="walk-hint" role="status">{w.flyHint}</p>}
      {pad.hello && !hint && !panel && !combat && <p className="walk-hint" role="status">🎮 {w.padHello}</p>}
      {hint && !combat && !panel && (
        <section className="walk-sheet" role="status">
          <dl className="walk-keys">
            {(pad.on ? [...w.pad, ...(mount ? [steed ? w.padMount : w.padCloud] : [])] : [...w.keys, ...(mount ? [steed ? w.keyMount : w.keyCloud] : []), ...(flies ? [w.keyFly] : [])]).map(([key, what]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{what}</dd></div>)}
          </dl>
          <span className="walk-touch">{w.touch}</span>
        </section>
      )}
      {touring && phase === 'free' && (
        <IslandTour handle={handle} world={world} tools={tools} steering={steering} covered={covered} action={tourKey} onPlace={onPlace}
          onEnter={() => onDoor({ id: 'mine', kind: 'home', handle, x: 0, z: 0, r: 0 })} onEnd={() => onTour(false)} />
      )}
      {free && crane && !panel && <CraneCard crane={crane} />}
      {parcel && !panel && <button className="walk-door walk-gold" onClick={openParcel}>🎁 {t.crane.open}<kbd>E</kbd></button>}
      {free && !party && door && !parcel && panel !== 'basket' && !((door.kind === 'master' || door.kind === 'abyss') && panel) && (
        <button className="walk-door walk-gold" onClick={() => enter(door)}>
          {door.kind === 'home'
            ? door.handle === handle ? w.home : `${w.visit(world.agents.find((a) => a.handle === door.handle)?.name ?? '')}${kittenIn(world, door.handle) ? ' 🐱' : ''}`
            : door.kind === 'course' ? t.course.at(door.handle === handle ? null : world.agents.find((a) => a.handle === door.handle)?.name ?? '') : door.kind === 'abyss' ? t.abyss.door : door.kind === 'cast' ? (demo ? w.fish : t.shore.cast) : door.kind === 'fish' ? w.fish : door.kind === 'garden' ? w.garden : door.kind === 'stable' ? t.stable.door : door.kind === 'master' ? t.fight.practice.door : door.kind === 'omikuji' ? t.helper.omikuji : door.kind === 'sit' ? t.company.sit[door.seats?.[0]?.pose ?? 'seat'] : door.use ? t.company.use[door.use.what] : w.games}
          <kbd>E</kbd>
        </button>
      )}
      {phase === 'free' && !pit && !coursing && !dueling && !gaming && !panel && <Company handle={handle} world={world} steering={steering} near={demo || (near && isGuest(near.handle)) ? null : near} rides={!indoors && !demo?.again} onDig={demo || indoors ? undefined : () => shore.current?.dig()} keys={company} open={wheel} onOpen={(o) => {
        if (o) tried('gest', tools.act);
        setWheel(o);
      }} />}
      {arcade && <ArcadeGame handle={handle} {...arcade} onClose={() => {
        setArcade(null);
        strike(null);
        root.current?.focus({ preventScroll: true });
      }} />}
      {solo && (
        <Guard key={solo} onBroken={() => {
          closeSolo();
          setIsleNote(t.crash.part);
        }}>
          <Suspense fallback={<i className="solo-wait" />}>
            {solo === 'ride' ? <Yabusame handle={handle} world={world} onClose={closeSolo} /> : <Taiko handle={handle} world={world} onClose={closeSolo} />}
          </Suspense>
        </Guard>
      )}
      {!combat && !indoors && phase !== 'done' && phase !== 'saving' && !panel && !solo && <MiniMap handle={handle} world={world} steering={steering} friends={friends} />}
      {phase === 'free' && sky.phase === 'idle' && demo?.card(() => void begin())}
      {phase === 'free' && !coursing && !combat && !gaming && (
        <button className="walk-gest" aria-label={t.company.title} title={t.company.title} aria-pressed={wheel} onClick={() => setWheel((v) => !v)}>
          <WalkSign of="gest" />
          <small>{t.company.short}</small>
        </button>
      )}
      {phase !== 'run' && !coursing && !combat && !hide && !demo && !indoors && (
        <button className="walk-toss" data-high={(!!mount && !gaming) || undefined} aria-label={w.toss} title={w.toss} onPointerDown={(e) => {
          e.preventDefault();
          toss();
        }} onClick={(e) => e.detail === 0 && toss()}>
          {tosses > 0 && <WalkRest key={tosses} ms={RULES.isle.toss.restMs} />}
          <WalkSign of="toss" />
          <small>{w.labels.toss}</small>
        </button>
      )}
      {mount && phase !== 'run' && !pit && !coursing && !gaming && !indoors && (
        <button className="walk-cloud" aria-label={steed ? w.mount : w.cloud} title={steed ? w.mount : w.cloud} aria-pressed={cloud} onClick={() => {
          setCloud((v) => !v);
          root.current?.focus({ preventScroll: true });
        }}>
          <WalkSign of={steed ? 'mount' : 'cloud'} />
          <small>{steed ? w.labels.mount : w.labels.cloud}</small>
        </button>
      )}
      {phase !== 'run' && made?.mode !== 'build' && (
        <button
          className="walk-slide"
          aria-label={w.slide}
          title={w.slide}
          onPointerDown={(e) => {
            e.preventDefault();
            steering.current.slide = true;
          }}
          onClick={(e) => {
            if (e.detail === 0) steering.current.slide = true;
          }}
        >
          {slides > 0 && <WalkRest key={slides} ms={RULES.stroll.slide.cooldown * 1000} />}
          <WalkSign of="slide" />
          <small>{w.labels.slide}</small>
        </button>
      )}
      <button className="walk-low" aria-label={w.crouch} aria-pressed={low || keyLow} title={w.crouch} onPointerDown={(e) => {
        if (made?.mode !== 'build') return;
        // Building, it goes down while held.
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        steering.current.crouch = true;
      }} onLostPointerCapture={() => {
        if (made?.mode === 'build') steering.current.crouch = false;
      }} onClick={() => {
        if (made?.mode === 'build') return;
        setLow((v) => !v);
        // Space must jump, not press this button again.
        root.current?.focus({ preventScroll: true });
      }}><WalkSign of="low" /><small>{w.labels.low}</small></button>
      <button
        className="walk-jump"
        aria-label={w.jump}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          steering.current.jump = steering.current.lift = true;
        }}
        onLostPointerCapture={() => {
          steering.current.lift = false;
        }}
        onClick={(e) => {
          // Keyboard and screen readers: a click with no pointer before it.
          if (e.detail === 0) steering.current.jump = true;
        }}
      >
        <WalkSign of="jump" />
        <small>{w.labels.jump}</small>
      </button>
    </div>
  );
}

/** The closest player on foot within a few steps, if a duel can be offered. */
function useNear(handle: string, world: WorldSnapshot) {
  const [near, setNear] = useState<{ handle: string; name: string } | null>(null);
  const guests = useGuests();
  const agents = useRef(world.agents);
  agents.current = guests.length ? [...world.agents, ...guests] : world.agents;
  useEffect(() => {
    const id = setInterval(() => {
      const me = walkers.get(handle);
      const tag = agents.current.find((a) => a.handle === handle)?.ownerTag;
      let best: { handle: string; name: string } | null = null;
      let far = NEAR;
      if (me)
        for (const [h, o] of walkers) {
          const d = Math.hypot(o.x - me.x, o.z - me.z);
          const a = h !== handle && d < far ? agents.current.find((x) => x.handle === h) : undefined;
          if (!a || a.ownerTag === tag || isFighting(h) || isPlaying(h)) continue;
          far = d;
          best = { handle: h, name: a.name };
        }
      setNear((old) => (old?.handle === best?.handle ? old : best));
    }, 300);
    return () => clearInterval(id);
  }, [handle]);
  return near;
}

function Count({ n }: { n: number }) {
  useEffect(() => play('plant'), [n]);
  return <div className="walk-count" key={n}>{n}</div>;
}

function Board({ view, handle }: { view: LapView | null; handle: string }) {
  if (!view?.board.length) return null;
  const mine = view.me && !view.board.some((r) => r.handle === handle) ? view.me : null;
  return (
    <ol>
      {view.board.slice(0, 5).map((r) => (
        <li key={r.handle} className={r.handle === handle ? 'mine' : undefined}><span>{r.name}</span><b>{clock(r.ms)}</b></li>
      ))}
      {mine && <li className="mine" value={view.board.length + 1}><span>{mine.name}</span><b>{clock(mine.ms)}</b></li>}
    </ol>
  );
}

/** A thumb stick for touch screens: the whole left corner listens, and the stick jumps under the thumb wherever it lands. */
function Stick({ steering }: { steering: MutableRefObject<Steering> }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLElement>(null);
  const finger = useRef<number | null>(null);
  const push = (x: number, y: number) => {
    steering.current.x = x;
    steering.current.y = -y;
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const move = (x = 0, y = 0) => {
    if (base.current) base.current.style.transform = x || y ? `translate(${x}px, ${y}px)` : '';
  };
  const follow = (e: Pointer) => {
    if (finger.current !== e.pointerId || !base.current) return;
    const box = base.current.getBoundingClientRect();
    const x = (e.clientX - box.left - box.width / 2) / 44;
    const y = (e.clientY - box.top - box.height / 2) / 44;
    const long = Math.max(1, Math.hypot(x, y));
    push(x / long, y / long);
  };
  return (
    <div
      className="walk-thumb"
      aria-hidden="true"
      onPointerDown={(e) => {
        if (finger.current != null || !base.current) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const box = base.current.getBoundingClientRect();
        const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2;
        // A touch on the drawn stick pushes it as before; anywhere else it comes under the thumb.
        if (Math.hypot(x, y) > box.width / 2) move(x, y);
        follow(e);
      }}
      onPointerMove={follow}
      onLostPointerCapture={() => {
        finger.current = null;
        push(0, 0);
        move();
      }}
    >
      <div className="walk-stick" ref={base}><i ref={knob} /></div>
    </div>
  );
}
