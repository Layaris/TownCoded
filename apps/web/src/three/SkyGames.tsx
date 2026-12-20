import { useEffect, useState, useRef, type PointerEvent } from 'react';
import { useLang } from '../i18n';
import { alignment, clamp, launch, fly, readFlight, finish, hz, gates, spacing, startAngles, wind, type SkyMode } from './skyPlay';
import type { SkyRef } from './SkyRig';
import type { WorldShutter } from './PhotoCapture';
import './skyGames.css';

type Props = {
  mode: SkyMode;
  change: (m: SkyMode | null) => void;
  view: SkyRef;
  shutter: WorldShutter;
  island: number;
  houses: boolean;
  onFlying: (active: boolean) => void;
};
export default function SkyGames(props: Props) {
  const { mode, change, shutter } = props;
  const { t } = useLang(),
    s = t.skyPlay;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') change(null);
    };
    window.addEventListener('keydown', close);
    const timer = setInterval(() => {
      setReady(!!shutter.current);
      setError(!document.querySelector('.world-canvas canvas'));
    }, 500);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', close);
    };
  }, [mode, shutter]);
  return (
    <div className="sky-play" ref={panel} role="dialog" aria-label={s.back} tabIndex={-1}>
      <header>
        <button onClick={() => change(mode === 'menu' ? null : 'menu')}>{mode === 'menu' ? s.back : '‹ ' + s.open}</button>
        <button onClick={() => change(null)}>{t.vive.exit} ×</button>
      </header>
      {!ready ? (
        <div role="status" className="sky-card">
          {error ? s.noWebGL : s.loading}
        </div>
      ) : mode === 'menu' ? (
        <div className="sky-card sky-menu">
          <button onClick={() => change('moon')}>
            <span aria-hidden="true">☾</span>
            <strong>{s.moon}</strong>
            <small>{s.aim}</small>
          </button>
          <button onClick={() => change('kite')}>
            <KiteMark />
            <strong>{s.kite}</strong>
            <small>{s.fly}</small>
          </button>
        </div>
      ) : mode === 'moon' ? (
        <MoonGame {...props} />
      ) : (
        <FlightGame {...props} />
      )}
    </div>
  );
}

function MoonGame({ view, shutter, houses, island }: Props) {
  const { t } = useLang(),
    s = t.skyPlay;
  const [level, setLevel] = useState(0);
  const [match, setMatch] = useState(0);
  const [error, setError] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const done = match === 100;
  useEffect(() => {
    const [x, y] = startAngles[level]!;
    Object.assign(view.current, { level, x, y });
    setMatch(alignment(x, y, level));
    setError(false);
  }, [level, view]);
  function move(dx: number, dy: number) {
    if (done) return;
    const v = view.current;
    v.x = clamp(v.x + dx, -0.39, 0.39);
    v.y = clamp(v.y + dy, -0.15, 0.2);
    const result = alignment(v.x, v.y, level);
    if (result === 100) {
      v.x = v.y = 0;
      drag.current = null;
    }
    setMatch(result);
  }
  function save() {
    try {
      const data = shutter.current?.('none');
      if (!data?.startsWith('data:image/')) throw Error();
      const a = document.createElement('a');
      a.href = data;
      a.download = 'TownCoded-' + island + '-' + (level + 1) + '.jpg';
      a.click();
      setError(false);
    } catch {
      setError(true);
    }
  }
  const arrows: Record<string, [string, number, number]> = {
    ArrowLeft: ['←', -0.027, 0],
    ArrowUp: ['↑', 0, 0.024],
    ArrowDown: ['↓', 0, -0.024],
    ArrowRight: ['→', 0.027, 0],
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const a = arrows[e.key];
      if (Object.hasOwn(arrows, e.key) && a) {
        e.preventDefault();
        move(a[1], a[2]);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <>
      <div
        className="sky-field"
        onPointerDown={(e) => {
          if (!done && e.isPrimary) {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          const scale = 1.6 / Math.min(innerHeight, innerWidth * 1.45);
          move((e.clientX - d.x) * scale, (d.y - e.clientY) * scale);
          d.x = e.clientX;
          d.y = e.clientY;
        }}
      >
        {!done && <div className="lunar-target" />}
      </div>
      <div className="sky-status" aria-live="polite">
        {level + 1} / 3 · {[s.tree, houses ? s.roof : s.falls, s.falls][level]} · {match}%
      </div>
      <div className="sky-card sky-bottom">
        <strong>{done ? s.win : s.aim}</strong>
        <div>
          {done ? (
            <>
              <button onClick={save}>{s.save}</button>
              <button onClick={() => setLevel((level + 1) % 3)}>{level === 2 ? s.again : s.next}</button>
            </>
          ) : (
            Object.values(arrows).map(([label, x, y]) => (
              <button key={label} onClick={() => move(x, y)}>
                {label}
              </button>
            ))
          )}
        </div>
        {error && <small role="alert">{t.studio.unavailable}</small>}
      </div>
    </>
  );
}

function KiteMark() {
  return (
    <svg viewBox="0 0 64 80" aria-hidden="true">
      <path d="M31 52 Q8 69 39 78" stroke="#fff1b2" strokeWidth="3" fill="none" />
      <path d="M32 2L60 24L32 56L4 24Z" fill="#ff684d" stroke="#522335" strokeWidth="4" />
      <path d="M32 3V55L58 24Z" fill="#be3446" />
      <path d="M32 3V54M5 24H59M13 33L32 47L51 33" stroke="#ffda82" strokeWidth="2" fill="none" />
      <circle cx="32" cy="24" r="10" fill="#ffefad" />
      <path d="M24 25Q29 21 32 26Q35 21 40 25Q34 25 32 30Z" fill="#8c2a36" />
    </svg>
  );
}
function FlightGame({ view, island, onFlying }: Props) {
  const s = useLang().t.skyPlay;
  const key = 'tc_kite_v1_' + island;
  const [best, setBest] = useState(() => readFlight(key));
  const [fresh, setFresh] = useState(false);
  const [saved, setSaved] = useState(true);
  const held = useRef(false);
  const flight = useRef(launch());
  const [phase, setPhase] = useState<'ready' | 'flying' | 'paused' | 'over'>('ready');
  const [, paint] = useState(0);
  const f = flight.current;
  function pause() {
    held.current = false;
    setPhase('paused');
  }
  function begin() {
    if (phase !== 'paused') {
      flight.current = launch();
      view.current.progress = 0;
      setFresh(false);
    }
    held.current = false;
    setPhase('flying');
  }
  useEffect(() => {
    if (phase !== 'flying') return;
    onFlying(true);
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.altKey && !(e.target instanceof HTMLButtonElement && !e.target.matches('.sky-pull'))) {
        e.preventDefault();
        held.current = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') held.current = false;
    };
    const hide = () => {
      if (document.hidden) pause();
    };
    let frame = 0,
      last = performance.now(),
      debt = 0;
    function update(now: number) {
      debt += (Math.max(0, now - last) * hz) / 1000;
      last = now;
      while (debt >= 1 && f.tick < finish) {
        fly(f, held.current);
        debt--;
      }
      view.current.progress = f.tick / finish;
      paint(f.tick);
      if (f.tick === finish) {
        setPhase('over');
        if (!best || f.score > best.score) {
          const next = { score: f.score, trace: f.trace };
          setFresh(true);
          setBest(next);
          try {
            localStorage.setItem(key, JSON.stringify(next));
            setSaved(true);
          } catch {
            setSaved(false);
          }
        }
      } else frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('blur', pause);
    window.addEventListener('resize', pause);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      onFlying(false);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', pause);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('blur', pause);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [phase, key, f, best, view, onFlying]);
  const crossed = Math.floor(f.tick / spacing);
  const recentGate = gates[crossed - 1];
  const active = phase === 'flying';
  const end = phase === 'over';
  function press(e: PointerEvent<HTMLElement>) {
    if (e.isPrimary) {
      held.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }
  const release = () => {
    held.current = false;
  };
  const controls = { onPointerDown: press, onLostPointerCapture: release, onPointerUp: release, onPointerCancel: release };
  const ghost = best?.trace[Math.floor(f.tick / 6)];
  return (
    <>
      {active && (
        <div className="sky-field" {...controls}>
          {recentGate !== undefined && f.tick % spacing < hz * 0.6 && (
            <span className="wind-result" style={{ top: recentGate * 100 + '%' }}>
              {f.last ? '+' + f.last : '×'}
            </span>
          )}
          {gates.map((y, i) => {
            const x = 24 + ((i + 1) * spacing - f.tick) * 0.47;
            return x < 110 && x > 0 ? <div key={i} style={{ left: x + '%', top: y * 100 + '%' }} className="wind-gate" /> : null;
          })}
          {ghost != null && (
            <div className="wind-kite ghost" style={{ top: ghost + '%' }}>
              <KiteMark />
            </div>
          )}
          <div className="wind-kite" style={{ top: f.y * 100 + '%', transform: 'translate(-50%,-32%) rotate(' + -f.v * 60 + 'deg)' }}>
            <KiteMark />
          </div>
        </div>
      )}
      <div className="sky-status">
        {Math.ceil((finish - f.tick) / hz)} s · {s.score} {f.score} · {f.hits}/{gates.length}{' '}
        {active && (wind(f.tick) < 0 ? '↑' : '↓')}
      </div>
      {active ? (
        <div className="sky-card sky-bottom">
          <div>
            <button className="sky-pull" {...controls}>
              {s.pull}
            </button>
            <button onClick={pause}>{s.pause}</button>
          </div>
        </div>
      ) : (
        <div className="sky-card">
          <strong>{end ? (fresh ? s.record : s.finish) : phase === 'paused' ? s.pause : s.kite}</strong>
          <small>{end ? s.score + ' ' + f.score + ' · ' + f.hits + '/' + gates.length : s.fly}</small>
          {best && (
            <small>
              {s.best} {best.score} · {saved ? (end ? s.local : s.ghost) : s.unavailable}
            </small>
          )}
          <button onClick={begin}>{phase === 'paused' ? s.resume : end ? s.again : s.start}</button>
        </div>
      )}
    </>
  );
}
