import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { WorldSnapshot } from '@towncoded/shared';
import { api, type Interior } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { myFight, useFights } from '../three/fights';
import { homePlan } from '../three/homePlan';
import { HomeWalk, OPENING, preload, reachOf } from '../three/HomeWalk';
import { enterHome, leaveHome } from '../three/indoors';
import { plotToWorld } from '../three/layout';
import { myGame, useGame } from '../three/playground';
import { useReducedMotion } from '../three/useReducedMotion';
import { callKitten, forgetKitten, hideKitten, useKitten } from '../three/kitten';
import type { Body, Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';

/** How long the door takes to close behind the spirit, and the most anybody waits for the rooms. */
const DOOR_MS = 220;
const PATIENCE_MS = 9000;

export interface HomeWalkHudProps {
  /** Whose home. */
  home: string;
  me: string;
  world: WorldSnapshot;
  steering: MutableRefObject<Steering>;
  mine: boolean;
  /** A dialog covers the rooms. */
  covered: boolean;
  /** Filled here: the way out for Escape and the button of the walk. */
  leave: MutableRefObject<(() => void) | null>;
  onLeave: (failed?: boolean) => void;
  onArrange: () => void;
}

/** A home on foot: the rooms, the dark of the doors between one place and the next, and the few words of the screen. */
export default function HomeWalkHud({ home, me, world, steering, mine, covered, leave, onLeave, onArrange }: HomeWalkHudProps) {
  const { t } = useLang();
  const w = t.walk;
  const calm = useReducedMotion();
  const [data, setData] = useState<Interior | null>(null);
  const [floor, setFloor] = useState(0);
  /** Dark: something is changing behind it. */
  const [dark, setDark] = useState(true);
  const [near, setNear] = useState(false);
  const [lite] = useState(() => {
    try {
      return localStorage.getItem('tc_quality') === 'lite';
    } catch {
      return false;
    }
  });
  const busy = useRef(false);
  const latest = useRef({ onLeave });
  latest.current = { onLeave };

  // Read at the door, and again after the owner has moved something.
  useEffect(() => {
    if (covered) return;
    let on = true;
    api
      .get<Interior>(`/interior/${home}`)
      .then((r) => {
        if (!on) return;
        preload(r);
        setData(r);
      })
      .catch(() => on && !data && latest.current.onLeave(true));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, covered]);
  // Going into someone else's home counts for the daily mission, as from its card (the server ignores your own).
  useEffect(() => {
    play('plant');
    if (!mine) api.post('/session/act', { handle: me, action: 'peek', target: home }).catch(() => undefined);
  }, [home, me, mine]);
  const plan = useMemo(() => data && homePlan(data, reachOf), [data]);

  // The rooms are slow to come: better half a room than the dark.
  useEffect(() => {
    if (!dark || !data) return;
    const id = setTimeout(() => setDark(false), PATIENCE_MS);
    return () => clearTimeout(id);
  }, [dark, data]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const behind = (then: () => void) => {
    if (busy.current) return;
    busy.current = true;
    setDark(true);
    timer.current = setTimeout(() => {
      busy.current = false;
      then();
    }, calm ? 0 : DOOR_MS);
  };

  // The spirit goes in when its rooms are known. Out again it stands in front of this home, with the view it had there.
  const [body, setBody] = useState<Body | null>(null);
  const slot = world.plots.find((p) => p.ownerTag === world.agents.find((a) => a.handle === home)?.ownerTag)?.slot;
  const start = useRef(plan?.start);
  start.current = plan?.start;
  const ready = !!plan;
  useEffect(() => {
    if (!ready) return;
    const s = steering.current;
    const before = { yaw: s.yaw, pitch: s.pitch, distance: s.distance };
    const rest = { slide: false, jump: false, toss: false, tap: null };
    const b: Body = { ...start.current!, y: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, local: true, seen: 0, slow: 0.86 };
    Object.assign(s, OPENING, rest);
    enterHome(me, home, b);
    setBody(b);
    return () => {
      leaveHome(me);
      Object.assign(steering.current, before, rest);
      const out = walkers.get(me) as Body | undefined;
      if (!out?.local || slot == null) return;
      const at = plotToWorld(slot, 0, 1.7), wall = plotToWorld(slot, 0, 0);
      Object.assign(out, { x: at.x, z: at.z, y: 0, yaw: Math.atan2(at.x - wall.x, at.z - wall.z), vx: 0, vy: 0, vz: 0, slide: 0, grounded: true });
    };
  }, [ready, me, home, slot, steering]);
  const goOut = () => behind(() => {
    play('plant');
    onLeave();
  });
  leave.current = goOut;
  useEffect(() => () => void (leave.current = null), [leave]);
  useEffect(() => forgetKitten, []);
  const cat = useKitten()?.news;
  /** Something to call here. */
  const seek = !mine && !!cat && cat.how !== 'mine' && cat.how !== 'done' && cat.how !== 'found';

  // A duel or a game is played on the island.
  useFights();
  useGame();
  const wanted = !!myFight() || !!myGame();
  useEffect(() => {
    if (wanted) latest.current.onLeave();
  }, [wanted]);

  const keys = useRef({ near, covered, goOut, seek });
  keys.current = { near, covered, goOut, seek };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = keys.current;
      if (e.code !== 'KeyE' || e.repeat || !(k.near || k.seek) || k.covered || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('input,select,textarea')) return;
      k.near ? k.goOut() : callKitten();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  const name = world.agents.find((a) => a.handle === home)?.name ?? data?.name ?? home;
  return (
    <>
      <div className="home-walk" aria-hidden="true">
        {data && plan && body && (
          <HomeWalk data={data} plan={plan} world={world} handle={me} body={body} steering={steering} floor={Math.min(floor, plan.floors.length - 1)} still={dark || covered} paused={covered} lite={lite}
            onReady={() => setDark(false)} onNear={setNear} onOut={goOut} onStairs={(to) => behind(() => setFloor(to))} />
        )}
        <div className="home-veil" data-on={dark}><span>{t.interior.homeOf(name)}</span></div>
      </div>
      {!covered && !dark && (
        <div className="home-signs">
          {near && <button className="walk-door walk-gold" onClick={goOut}>{w.goOut}<kbd>E</kbd></button>}
          {mine && (
            <div className="home-tidy">
              <button onClick={onArrange}>🪑 {w.tidy}</button>
              {/* Not on the doormat: a visitor who stands there can only go out, and would never find it. */}
              <button disabled={near} onClick={hideKitten}>🐱 {cat?.how === 'mine' && cat.at ? t.kitten.move : t.kitten.hide}</button>
            </div>
          )}
          {cat && (cat.how !== 'mine' || cat.at) && (
            <p className="home-cat" data-how={cat.how} role="status" key={cat.how === 'found' || cat.how === 'mine' ? cat.how : undefined}>
              {cat.how === 'mine' ? t.kitten.mine(cat.found) : cat.how === 'found' ? <><b>{t.kitten.found}</b> {cat.got ? t.isle.got(cat.got) : t.isle.capped}</> : t.kitten[cat.how]}
            </p>
          )}
          {seek && !near && <button className="walk-door walk-gold" onClick={callKitten}>🐱 {t.kitten.call}<kbd>E</kbd></button>}
        </div>
      )}
    </>
  );
}
