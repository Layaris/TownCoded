import { townNow } from '../townClock';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RULES, TAIKO_MS, townWeek, type SoloView, type TaikoResult, type WorldSnapshot } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { ready } from '../audio/mixer';
import { useLang } from '../i18n';
import { isleSound, togetherSound } from '../sfx';
import { soundPref, startAmbient, stopAmbient } from '../sound';
import { setAlone } from '../three/alone';
import { newDrumming, onDrum, startSong, stopSong, strike, type Drumming } from '../three/taiko';
import { TaikoScene } from '../three/TaikoScene';
import { calm, SoloBoard, SoloGoals } from './Solo';
import { WalkSign } from './WalkSign';
import './solo.css';
import './taiko.css';

const R = RULES.taiko;
/** Middle of the drum and rim, for two hands on the keyboard. */
const MIDDLE = new Set(['KeyF', 'KeyJ', 'Space', 'ArrowDown']), RIM = new Set(['KeyD', 'KeyK', 'ArrowLeft', 'ArrowRight']);
/** The same on a controller: lower buttons and the cross below, upper ones and the shoulders. */
const PAD_MIDDLE = [0, 2, 13], PAD_RIM = [1, 3, 4, 5, 12];
interface Word { id: number; how: 'perfect' | 'good' | 'wrong' | 'lost' }

/** The taiko in time with the music: the panel before, the song, the points after. In place of the island, that waits. */
export default function Taiko({ handle, world, onClose }: { handle: string; world: WorldSnapshot; onClose: () => void }) {
  const { t } = useLang();
  const w = t.taiko;
  const agent = world.agents.find((a) => a.handle === handle);
  const [view, setView] = useState<SoloView | null>(null);
  const [week, setWeek] = useState(() => townWeek(townNow()));
  const [d, setD] = useState<Drumming>(() => newDrumming(week));
  const [phase, setPhase] = useState<'menu' | 'load' | 'on' | 'sent' | 'done'>('menu');
  const [result, setResult] = useState<TaikoResult | null>(null);
  const [error, setError] = useState('');
  const [drawn, setDrawn] = useState(false);
  const [count, setCount] = useState(0);
  const [word, setWord] = useState<Word | null>(null);
  const face = useRef<HTMLDivElement>(null), alive = useRef(true);
  const words = useRef(w);
  words.current = w;
  const [lite] = useState(() => {
    try {
      return localStorage.getItem('tc_quality') === 'lite';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    alive.current = true;
    setAlone('taiko');
    // The song of the week in place of the music of the island.
    stopAmbient();
    void ready('together', 'isle', 'music');
    api.post<SoloView>('/session/act', { action: 'taiko', handle, step: 'view' }).then((v) => {
      if (!alive.current) return;
      setView(v);
      setWeek((old) => (old === v.week ? old : v.week));
    }).catch(() => alive.current && setError(words.current.offline));
    return () => {
      alive.current = false;
      stopSong();
      setAlone('');
      if (soundPref()) startAmbient();
    };
  }, [handle]);
  useEffect(() => setD((old) => (old.week === week ? old : newDrumming(week))), [week]);

  const start = useCallback(() => {
    const next = newDrumming(week);
    setD(next);
    setResult(null);
    setError('');
    setWord(null);
    setPhase('load');
    void startSong(next).then((ok) => {
      if (!alive.current || (ok && next.phase !== 'on')) return;
      if (!ok) setError(words.current.noSound);
      setPhase(ok ? 'on' : 'menu');
    });
  }, [week]);
  const leave = useCallback(() => {
    now.current.d.phase = 'wait';
    stopSong();
    setPhase('menu');
    setCount(0);
  }, []);
  const send = useCallback((done: Drumming) => {
    setPhase('sent');
    api.post<TaikoResult>('/session/act', { action: 'taiko', handle, step: 'finish', week: done.week, strokes: done.strokes }).then((r) => {
      if (!alive.current) return;
      setView(r);
      setResult(r);
      setPhase('done');
      if (r.record) isleSound('found');
    }, (e: unknown) => {
      if (!alive.current) return;
      setError(e instanceof ApiError && e.code === 'taiko_week' ? words.current.newWeek : words.current.error);
      setPhase('done');
    });
  }, [handle]);

  const now = useRef({ d, phase, onClose, send, leave });
  now.current = { d, phase, onClose, send, leave };
  useEffect(() => onDrum((e) => {
    if (e.k === 'count') {
      setCount(e.n);
      togetherSound('taiko', 0.8, e.n % 2);
    } else if (e.k === 'end') setTimeout(() => alive.current && now.current.phase === 'on' && now.current.send(now.current.d), 900);
    else if (e.k === 'lost') setWord({ id: Math.random(), how: 'lost' });
    else {
      togetherSound('taiko', e.big ? 1 : 0.85, e.rim ? 1 : 0);
      if (e.how) setWord({ id: Math.random(), how: e.how });
      setCount(0);
      const el = face.current;
      if (el) {
        el.dataset.hit = e.rim ? 'rim' : 'skin';
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
      }
    }
  }), []);
  // The last number goes away by itself when the music starts.
  useEffect(() => {
    if (count !== 1) return;
    const id = setTimeout(() => setCount(0), 560);
    return () => clearTimeout(id);
  }, [count]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const { phase: p, onClose: close, d: at } = now.current;
      if (e.code === 'Escape') p === 'on' || p === 'load' ? now.current.leave() : close();
      else if (p !== 'on') return;
      else if (MIDDLE.has(e.code) || RIM.has(e.code)) {
        if (!e.repeat) strike(at, RIM.has(e.code), e.timeStamp);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const hide = () => document.hidden && now.current.phase === 'on' && now.current.leave();
    window.addEventListener('keydown', down, true);
    document.addEventListener('visibilitychange', hide);
    // A controller has no events: read as often as the screen is drawn.
    let frame = 0;
    const held = new Set<number>();
    const pads = () => {
      frame = requestAnimationFrame(pads);
      const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
      if (!pad) return;
      for (const [list, rim] of [[PAD_MIDDLE, false], [PAD_RIM, true]] as const) for (const i of list) {
        if (!pad.buttons[i]?.pressed) held.delete(i);
        else if (!held.has(i)) {
          held.add(i);
          if (now.current.phase === 'on') strike(now.current.d, rim, performance.now());
        }
      }
    };
    frame = requestAnimationFrame(pads);
    return () => {
      window.removeEventListener('keydown', down, true);
      document.removeEventListener('visibilitychange', hide);
      cancelAnimationFrame(frame);
    };
  }, []);

  if (!agent) return null;
  const card = phase !== 'on' && phase !== 'load';
  return (
    <div className="solo taiko" onPointerDown={(e) => {
      if (phase !== 'on' || (e.target as HTMLElement).closest('button')) return;
      // With a finger: inside the skin or outside it. With a mouse: left and right button.
      const box = face.current?.getBoundingClientRect(), touch = e.pointerType !== 'mouse' && !!box?.width;
      const rim = touch ? Math.hypot(e.clientX - (box.left + box.width / 2), e.clientY - (box.top + box.height / 2)) > box.width * 0.31 : e.button === 2;
      strike(d, rim, e.timeStamp);
    }} onContextMenu={(e) => e.preventDefault()}>
      <TaikoScene key={d.week} d={d} world={world} agent={agent} lite={lite} onReady={() => setDrawn(true)} />
      {drawn ? <i className="solo-veil" data-lift="true" /> : <i className="solo-veil" />}
      {!card && (
        <>
          <Lane d={d} />
          <Score d={d} />
          <button className="solo-leave" aria-label={w.stop} title={w.stop} onClick={leave}><WalkSign of="close" /></button>
          {count > 0 && <b key={count} className="solo-count">{count}</b>}
          {word && <b key={word.id} className="taiko-word" data-how={word.how} aria-hidden="true">{w.words[word.how]}</b>}
          <div ref={face} className="taiko-face" aria-hidden="true"><i /></div>
        </>
      )}
      {card && drawn && (
        <section className="walk-card solo-card" role="dialog" aria-modal="true" aria-label={w.title}>
          <button className="fight-close" aria-label={t.isle.close} onClick={onClose}><WalkSign of="close" /></button>
          {phase === 'menu' && (
            <>
              <h2>{w.title}</h2>
              <p>{w.song} <b>{w.songs[d.song.season]}</b></p>
              <p>{w.how}</p>
              <ul className="taiko-signs"><li><i data-of="skin" />{w.skin}</li><li><i data-of="rim" />{w.rim}</li><li><i data-of="big" />{w.big}</li></ul>
              <p><small>{w.keys}</small></p>
              <SoloGoals goals={R.goals} best={view?.best ?? 0} />
              <SoloBoard view={view} handle={handle} name={agent.name} />
            </>
          )}
          {phase === 'sent' && <><h2>{d.count.score.points}</h2><p>{w.saving}</p></>}
          {phase === 'done' && (
            <>
              <h2 className="solo-total">{d.count.score.points}<small>{t.solo.points}</small></h2>
              <p>{w.tally(d.count.score)}</p>
              {result && <p><b>{result.first && result.board.length > 1 ? t.solo.first : result.record ? t.solo.record : t.solo.again(result.best)}</b></p>}
              {result && result.got > 0 && <p className="isle-got"><i className="isle-coin" /> {t.isle.got(result.got)}</p>}
              {result && result.later > 0 && <p><small>{t.solo.later(result.later)}</small></p>}
              <SoloGoals goals={R.goals} best={view?.best ?? 0} />
              <SoloBoard view={view} handle={handle} name={agent.name} />
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="row">
            {phase !== 'sent' && <button className="walk-gold" ref={calm} onClick={start}>{phase === 'done' ? w.again : w.start}</button>}
            <button onClick={onClose}>{t.walk.stroll}</button>
          </div>
        </section>
      )}
    </div>
  );
}

const RED = '#e0452f', BLUE = '#3d8fd6', CREAM = '#fff3da', GOLD = '#ffd34d', INK = '#2a1830';
/** One beat: a drum seen from above. Full with a dark eye for the middle, an open hoop for the rim: colour is not the only sign. */
function token(x: CanvasRenderingContext2D, px: number, py: number, r: number, rim: boolean, big: boolean) {
  const disc = (k: number, color: string) => {
    x.fillStyle = color;
    x.beginPath();
    x.arc(px, py, r * k, 0, Math.PI * 2);
    x.fill();
  };
  disc(1.1, INK);
  disc(1, big ? GOLD : CREAM);
  disc(0.82, rim ? BLUE : RED);
  x.fillStyle = '#ffffff38';
  x.beginPath();
  x.ellipse(px, py - r * 0.36, r * 0.52, r * 0.26, 0, 0, Math.PI * 2);
  x.fill();
  if (rim) {
    disc(0.5, CREAM);
    disc(0.36, '#1f5f9b');
  } else disc(0.27, big ? GOLD : CREAM);
}
/** The lane: beats run to the hoop on the left, and whoever is struck flies up to the points. */
function Lane({ d }: { d: Drumming }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!, x = el.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, flash = { at: -1e4, rim: false, fine: false };
    const off = onDrum((e) => void (e.k === 'stroke' && (flash = { at: performance.now(), rim: e.rim, fine: e.how === 'perfect' || e.how === 'good' })));
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const k = Math.min(2, devicePixelRatio || 1), wide = el.clientWidth, high = el.clientHeight;
      if (el.width !== Math.round(wide * k) || el.height !== Math.round(high * k)) [el.width, el.height] = [Math.round(wide * k), Math.round(high * k)];
      x.setTransform(k, 0, 0, k, 0, 0);
      x.clearRect(0, 0, wide, high);
      const top = high * 0.3, mid = top + (high - top) / 2, r = Math.min(30, (high - top) * 0.29), hoop = Math.max(r * 2.1, wide * 0.15), ahead = Math.max(1500, Math.min(2300, wide * 2.4)), speed = (wide - hoop) / ahead;
      const px = (t: number) => hoop + (t - d.t) * speed;
      const bed = x.createLinearGradient(0, top, 0, high);
      bed.addColorStop(0, '#1b1230e8');
      bed.addColorStop(0.5, '#33203fdd');
      bed.addColorStop(1, '#1b1230e8');
      x.fillStyle = bed;
      x.fillRect(0, top, wide, high - top);
      x.fillStyle = '#e3ba74';
      x.fillRect(0, top, wide, 2);
      x.fillRect(0, high - 2, wide, 2);
      // Bars of the music.
      const bar = 16 * R.stepMs;
      for (let i = Math.max(0, Math.floor((d.t - 900) / bar)); i <= R.bars; i++) {
        const at = px(i * bar);
        if (at > wide) break;
        if (at < 0) continue;
        x.fillStyle = '#ffffff30';
        x.fillRect(at - 1, top + 4, 2, high - top - 8);
      }
      // The hoop, that answers to the hand.
      const since = performance.now() - flash.at, lit = Math.max(0, 1 - since / 190);
      if (lit > 0) {
        const g = x.createRadialGradient(hoop, mid, r * 0.4, hoop, mid, r * 2.2);
        g.addColorStop(0, flash.fine ? '#fff0b0' : '#ffffff70');
        g.addColorStop(0.45, flash.rim ? '#58b4ff90' : '#ff7a4a90');
        g.addColorStop(1, '#00000000');
        x.globalAlpha = lit;
        x.fillStyle = g;
        x.fillRect(hoop - r * 2.2, top, r * 4.4, high - top);
        x.globalAlpha = 1;
      }
      x.lineWidth = 3;
      x.strokeStyle = '#fff3da';
      x.beginPath();
      x.arc(hoop, mid, r * (1.12 + lit * 0.1), 0, Math.PI * 2);
      x.stroke();
      x.lineWidth = 1.5;
      x.strokeStyle = '#fff3da70';
      x.beginPath();
      x.arc(hoop, mid, r * 0.62, 0, Math.PI * 2);
      x.stroke();
      // From the last to the first: the nearest is on top.
      for (let i = d.beats.length - 1; i >= 0; i--) {
        const b = d.beats[i]!, how = d.count.how[i], at = px(b.t), size = r * (b.big ? 1.32 : 0.94);
        if (at > wide + size * 1.2) continue;
        if (how === 'perfect' || how === 'good') {
          const f = (d.t - (d.at[i] ?? b.t)) / (still ? 160 : 420);
          if (f > 1) continue;
          x.globalAlpha = 1 - f * f;
          token(x, hoop + (still ? 0 : f * wide * 0.3), mid - (still ? 0 : Math.sin(f * Math.PI * 0.62) * (mid - r)), size * (1 - f * 0.35), b.rim, b.big);
        } else {
          if (at < -size) break;
          x.globalAlpha = how ? 0.32 : 1;
          token(x, at, mid, size, b.rim, b.big);
        }
        x.globalAlpha = 1;
      }
    };
    draw();
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [d]);
  return <canvas ref={canvas} className="taiko-lane" aria-hidden="true" />;
}

/** Points, row and how much of the song is left: drawn again a few times a second, alone. */
function Score({ d }: { d: Drumming }) {
  const { t } = useLang();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 90);
    return () => clearInterval(id);
  }, []);
  const { points } = d.count.score;
  return (
    <div className="solo-score">
      <b key={points}>{points}</b>
      <i style={{ scale: `${Math.max(0, Math.min(1, d.t / TAIKO_MS))} 1` }} />
      {d.count.row > 4 && <em key={d.count.row}>{t.ride.row(d.count.row)}</em>}
    </div>
  );
}
