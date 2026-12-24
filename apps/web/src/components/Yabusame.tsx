import { townNow } from '../townClock';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RIDE_MS, RULES, doneAt, isMountKind, townWeek, type RideResult, type SoloView, type WorldSnapshot } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { ready } from '../audio/mixer';
import { useLang } from '../i18n';
import { fightSound, isleSound, togetherSound } from '../sfx';
import { setPace } from '../sound';
import { arrowSounds, YabusameScene } from '../three/YabusameScene';
import { setAlone } from '../three/alone';
import { newGallop, onGallop, type Gallop } from '../three/yabusame';
import { calm, SoloBoard, SoloGoals } from './Solo';
import { WalkSign } from './WalkSign';
import './solo.css';

const R = RULES.yabusame;
/** An arrow asked for a moment too early waits for the bow; much too early it is only a slip of the finger. */
const EARLY_MS = 240;
interface Pop { id: number; x: number; y: number; got: number; ring: number }

/** Archery from the saddle: the panel before, the screen of the gallop, the points after. In place of the island, that waits. */
export default function Yabusame({ handle, world, onClose }: { handle: string; world: WorldSnapshot; onClose: () => void }) {
  const { t } = useLang();
  const w = t.ride;
  const agent = world.agents.find((a) => a.handle === handle);
  const [view, setView] = useState<SoloView | null>(null);
  const [week, setWeek] = useState(() => townWeek(townNow()));
  const [g, setG] = useState<Gallop>(() => newGallop(week));
  const [phase, setPhase] = useState<'menu' | 'on' | 'sent' | 'done'>('menu');
  const [result, setResult] = useState<RideResult | null>(null);
  const [error, setError] = useState('');
  const [drawn, setDrawn] = useState(false);
  const [count, setCount] = useState(0);
  const [pops, setPops] = useState<Pop[]>([]);
  const cross = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), alive = useRef(true);
  const held = useRef(new Set<string>());
  const words = useRef(w);
  words.current = w;
  const [lite] = useState(() => {
    try {
      return localStorage.getItem('tc_quality') === 'lite';
    } catch {
      return false;
    }
  });
  const lent = !isMountKind(agent?.mount);

  useEffect(() => {
    alive.current = true;
    setAlone('ride');
    void ready('fight', 'together', 'isle');
    api.post<SoloView>('/session/act', { action: 'ride', handle, step: 'view' }).then((v) => {
      if (!alive.current) return;
      setView(v);
      // The clock of this device may live in another week: the ring is the one of the server.
      setWeek((old) => (old === v.week ? old : v.week));
    }).catch(() => alive.current && setError(words.current.offline));
    return () => {
      alive.current = false;
      setAlone('');
      setPace('still', true);
    };
  }, [handle]);
  useEffect(() => setG((old) => (old.ride.week === week ? old : newGallop(week))), [week]);

  const start = useCallback(() => {
    const next = newGallop(week);
    next.phase = 'ready';
    setG(next);
    setResult(null);
    setError('');
    setPops([]);
    setPhase('on');
  }, [week]);

  const send = useCallback((done: Gallop) => {
    setPhase('sent');
    api.post<RideResult>('/session/act', { action: 'ride', handle, step: 'finish', week: done.ride.week, arrows: done.arrows }).then((r) => {
      if (!alive.current) return;
      setView(r);
      setResult(r);
      setPhase('done');
      if (r.record) isleSound('found');
    }, (e: unknown) => {
      if (!alive.current) return;
      setError(e instanceof ApiError && e.code === 'ride_week' ? words.current.newWeek : words.current.error);
      setPhase('done');
    });
  }, [handle]);

  const now = useRef({ g, phase, onClose, start, send });
  now.current = { g, phase, onClose, start, send };
  useEffect(() => onGallop((e) => {
    if (e.k === 'drum') {
      setCount(e.n);
      togetherSound('taiko', 0.9, e.n);
    } else if (e.k === 'go') {
      setCount(0);
      fightSound('gong', 0.7);
      setPace('run');
    } else if (e.k === 'end') now.current.send(now.current.g);
    else {
      arrowSounds(e);
      const { hit } = e.loosed, { aim } = now.current.g;
      if (!hit) return;
      const pop = { id: Math.random(), x: aim.x, y: aim.y, got: hit.got, ring: hit.ring };
      setTimeout(() => alive.current && setPops((old) => [...old.slice(-3), pop]), 140);
    }
  }), []);

  const loose = () => {
    const { g: at, phase: p } = now.current;
    if (p === 'on' && at.phase === 'go' && at.t - at.shot > R.drawMs - EARLY_MS) at.loose = true;
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const { phase: p, onClose: close, g: at } = now.current;
      if (e.code === 'Escape') p === 'on' ? (at.phase = 'wait', setPhase('menu'), setCount(0)) : close();
      else if (p !== 'on') return;
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        if (!e.repeat) loose();
      } else if (/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(e.code)) held.current.add(e.code);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: KeyboardEvent) => void held.current.delete(e.code);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  // The sign of the aim follows without drawing the page again; keys and sticks push it.
  useEffect(() => {
    let frame = 0, last = performance.now(), trigger = false;
    const tick = (at: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (at - last) / 1000), { g: now1 } = now.current, k = held.current;
      last = at;
      const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
      const axis = (i: number) => { const v = pad?.axes[i] ?? 0; return Math.abs(v) < 0.16 ? 0 : v; };
      const on = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0);
      const x = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA') + axis(0) + axis(2), y = on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS') - axis(1) - axis(3);
      if (x || y) {
        now1.aim.x = Math.max(-0.96, Math.min(0.96, now1.aim.x + x * dt * 1.25));
        now1.aim.y = Math.max(-0.9, Math.min(0.9, now1.aim.y + y * dt * 1.35));
      }
      const pull = !!pad?.buttons[7]?.pressed;
      if (pull && !trigger) loose();
      trigger = pull;
      const el = cross.current;
      if (el) {
        el.style.left = `${(now1.aim.x + 1) * 50}%`;
        el.style.top = `${(1 - now1.aim.y) * 50}%`;
        const ready1 = Math.max(0, Math.min(1, (now1.t - now1.shot) / R.drawMs));
        el.style.setProperty('--draw', String(ready1));
        el.toggleAttribute('data-ready', ready1 >= 1);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const point = (e: React.PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    g.aim.x = Math.max(-0.98, Math.min(0.98, ((e.clientX - box.left) / box.width) * 2 - 1));
    g.aim.y = Math.max(-0.95, Math.min(0.95, 1 - ((e.clientY - box.top) / box.height) * 2));
  };
  if (!agent) return null;
  const card = phase !== 'on';
  return (
    <div className="solo ride" ref={stage} data-on={phase === 'on' || undefined} onPointerMove={point} onPointerDown={(e) => {
      if (phase !== 'on' || (e.target as HTMLElement).closest('button')) return;
      point(e);
      loose();
    }} onContextMenu={(e) => e.preventDefault()}>
      <YabusameScene key={g.ride.week} g={g} world={world} agent={agent} lent={lent} lite={lite} onReady={() => setDrawn(true)} />
      {drawn ? <i className="solo-veil" data-lift="true" /> : <i className="solo-veil" />}
      {phase === 'on' && (
        <>
          <Score g={g} />
          <button className="solo-leave" aria-label={w.stop} title={w.stop} onClick={() => {
            g.phase = 'wait';
            setPhase('menu');
            setCount(0);
          }}><WalkSign of="close" /></button>
          {count > 0 && <b key={count} className="solo-count">{count}</b>}
          {pops.map((p) => (
            <span key={p.id} className="solo-pop" data-ring={p.ring} style={{ left: `${(p.x + 1) * 50}%`, top: `${(1 - p.y) * 50}%` }} onAnimationEnd={() => setPops((old) => old.filter((o) => o !== p))}>
              +{p.got}{p.ring === 2 && <small>{w.heart}</small>}
            </span>
          ))}
          <div ref={cross} className="ride-cross" aria-hidden="true" />
        </>
      )}
      {card && drawn && (
        <section className="walk-card solo-card" role="dialog" aria-modal="true" aria-label={w.title}>
          <button className="fight-close" aria-label={t.isle.close} onClick={onClose}><WalkSign of="close" /></button>
          {phase === 'menu' && (
            <>
              <h2>{w.title}</h2>
              <p>{w.how}</p>
              <p><small>{w.keys}</small></p>
              {lent && <p><small>{w.lent}</small></p>}
              <SoloGoals goals={R.goals} best={view?.best ?? 0} />
              <SoloBoard view={view} handle={handle} name={agent.name} />
            </>
          )}
          {phase === 'sent' && <><h2>{g.count.points}</h2><p>{w.saving}</p></>}
          {phase === 'done' && (
            <>
              <h2 className="solo-total">{g.count.points}<small>{t.solo.points}</small></h2>
              <p>{w.tally(g.count.hit.size, g.ride.targets.length, g.count.hearts, g.count.streak)}</p>
              {result && <p><b>{result.first && result.board.length > 1 ? t.solo.first : result.record ? t.solo.record : t.solo.again(result.best)}</b></p>}
              {result && result.got > 0 && <p className="isle-got"><i className="isle-coin" /> {t.isle.got(result.got)}</p>}
              {result && result.later > 0 && <p><small>{t.solo.later(result.later)}</small></p>}
              {error && <p role="alert">{error}</p>}
              <SoloGoals goals={R.goals} best={view?.best ?? 0} />
              <SoloBoard view={view} handle={handle} name={agent.name} />
            </>
          )}
          {error && phase === 'menu' && <p role="alert">{error}</p>}
          <div className="row">
            {phase !== 'sent' && <button className="walk-gold" ref={calm} onClick={start}>{phase === 'done' ? w.again : w.start}</button>}
            <button onClick={onClose}>{t.walk.stroll}</button>
          </div>
        </section>
      )}
    </div>
  );
}

/** Points, row and lap: drawn again a few times a second, alone. */
function Score({ g }: { g: Gallop }) {
  const { t } = useLang();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 90);
    return () => clearInterval(id);
  }, []);
  const lap = Math.min(R.laps, Math.floor(doneAt(Math.max(0, Math.min(g.t, RIDE_MS - 1))) / g.ride.lap) + 1);
  return (
    <div className="solo-score">
      <b key={g.count.points}>{g.count.points}</b>
      <small>{t.ride.lap(lap, R.laps)}</small>
      <i style={{ scale: `${Math.max(0, Math.min(1, g.t / RIDE_MS))} 1` }} />
      {g.count.row > 1 && <em key={g.count.row}>{t.ride.row(g.count.row)}</em>}
    </div>
  );
}
