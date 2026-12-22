import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { RULES, medalOf, type ClimbResult, type ClimbView } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { live, newClimb, onClimb, stopClimb, tellClimb, weeks } from '../three/sky';
import type { Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';

const clock = (ms: number) => `${ms >= 60_000 ? Math.floor(ms / 60_000) + ':' : ''}${((ms % 60_000) / 1000).toFixed(2).padStart(ms >= 60_000 ? 5 : 4, '0')}`;
/** The card waits until the bell has been seen swinging. */
const CARD_MS = 1500;

export interface ClimbHud {
  phase: 'idle' | 'on' | 'done';
  view: ClimbView | null;
  result: ClimbResult | null;
  ms: number;
  error: string;
  /** The rock where it starts is a few steps away. */
  near: boolean;
  /** Back on the grass, next to the rock. */
  leave: () => void;
  again: () => void;
  close: () => void;
}

/** The sky course as the screen sees it: the scene says what happens, the server keeps the board. */
export function useClimb(handle: string, steering: MutableRefObject<Steering>, demo = false): ClimbHud {
  const { t } = useLang();
  const words = useRef(t.sky);
  words.current = t.sky;
  const [phase, setPhase] = useState<ClimbHud['phase']>('idle');
  const [view, setView] = useState<ClimbView | null>(null);
  const [result, setResult] = useState<ClimbResult | null>(null);
  const [ms, setMs] = useState(0);
  const [error, setError] = useState('');
  const [near, setNear] = useState(false);
  const alive = useRef(true);
  const asked = useRef(false);

  const load = useCallback(async () => {
    // The trial island never talks to the server.
    if (demo || asked.current) return;
    asked.current = true;
    try {
      const v = await api.post<ClimbView>('/session/act', { action: 'climb', handle, step: 'view' });
      if (!alive.current) return;
      setView(v);
      if (live.sky && live.sky.week !== v.week) {
        // The clock of this device lives in another week: draw the course of the server.
        weeks.said = v.week;
        live.climb = newClimb();
        tellClimb('quit');
      }
    } catch {
      asked.current = false;
    }
  }, [handle, demo]);

  useEffect(() => {
    alive.current = true;
    live.climb = newClimb();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onClimb((e) => {
      if (e === 'start') {
        clearTimeout(timer);
        setResult(null);
        setError('');
        setPhase('on');
        void load();
      } else if (e === 'quit') {
        clearTimeout(timer);
        setPhase('idle');
      } else if (e === 'top') {
        const { ms: time, trace } = live.climb;
        const week = live.sky?.week;
        setMs(time);
        if (demo) {
          timer = setTimeout(() => {
            setPhase('done');
            setResult({ week: week ?? 0, island: 0, board: [], me: null, tokens: { paid: 0, all: 0 }, ever: false, best: true, medal: medalOf(time), got: 0, later: 0, trophy: null });
          }, CARD_MS);
          return;
        }
        const sent = api.post<ClimbResult>('/session/act', { action: 'climb', handle, step: 'finish', week, ms: time, trace });
        // Shown together, and an answer that fails early is not left alone.
        sent.catch(() => undefined);
        timer = setTimeout(() => {
          setPhase('done');
          sent.then((r) => {
            if (!alive.current) return;
            setView(r);
            setResult(r);
          }, (x: unknown) => {
            if (!alive.current) return;
            const newWeek = x instanceof ApiError && x.code === 'climb_week';
            setError(newWeek ? words.current.newWeek : words.current.error);
            if (!newWeek) return;
            weeks.said = null;
            asked.current = false;
          });
        }, CARD_MS);
      }
    });
    return () => {
      alive.current = false;
      off();
      clearTimeout(timer);
      live.climb = newClimb();
    };
  }, [handle, load, demo]);

  useEffect(() => {
    const id = setInterval(() => {
      const me = walkers.get(handle), first = live.sky?.course[0];
      const close = !!me && !!first && !live.away && live.climb.phase === 'idle' && me.y < 0.7 && Math.hypot(me.x - first.x, me.z - first.z) < 4;
      setNear(close);
      if (close) void load();
    }, 300);
    return () => clearInterval(id);
  }, [handle, load]);

  const leave = () => {
    const first = live.sky?.course[0];
    stopClimb();
    setPhase('idle');
    if (!first) return;
    const out = 1 + (first.r + 1.5) / Math.hypot(first.x, first.z);
    steering.current.warp = { x: first.x * out, z: first.z * out, yaw: Math.atan2(-first.x, -first.z) };
  };
  return { phase, view, result, ms, error, near, leave, again: leave, close: () => {
    stopClimb();
    setPhase('idle');
  } };
}

export function SkyHud({ climb, handle, quiet, demo, onFocus }: { climb: ClimbHud; handle: string; quiet: boolean; demo?: boolean; onFocus: () => void }) {
  const { t } = useLang();
  const s = t.sky;
  const { view, result } = climb;
  if (climb.phase === 'on') return <Clock />;
  if (climb.phase === 'done') {
    const rows = view?.board ?? [];
    const mine = view?.me && !rows.slice(0, 5).some((r) => r.handle === handle) ? view.me : null;
    const next = result?.medal === 'finish' ? s.goal.silver(RULES.sky.silverMs / 1000) : result?.medal === 'silver' ? s.goal.gold(RULES.sky.goldMs / 1000) : null;
    return (
      <section className="walk-card sky-end" aria-live="polite">
        {result && <h3>{s.medals[result.medal]}</h3>}
        <h2>{clock(climb.ms)}</h2>
        {result && <p>{demo ? s.trial : result.best ? (rows[0]?.handle === handle && rows.length > 1 ? s.first : s.record) : s.again}</p>}
        {result && result.got > 0 && <p className="sky-got">🎮 {t.isle.got(result.got)}</p>}
        {result && result.later > 0 && <p>{s.later(result.later)}</p>}
        {result?.trophy && <p>🔔 {s.trophy}</p>}
        {next && <p><small>{next}</small></p>}
        {climb.error && <p role="alert">{climb.error}</p>}
        {rows.length > 0 && (
          <ol>
            {rows.slice(0, 5).map((r) => <li key={r.handle} className={r.handle === handle ? 'mine' : undefined}><span>{r.name}</span><b>{clock(r.ms)}</b></li>)}
            {mine && <li className="mine" value={rows.findIndex((r) => r.handle === handle) + 1 || rows.length + 1}><span>{mine.name}</span><b>{clock(mine.ms)}</b></li>}
          </ol>
        )}
        <div className="row">
          <button className="walk-gold" onClick={() => {
            climb.again();
            onFocus();
          }}>{s.retry}</button>
          <button onClick={() => {
            climb.close();
            onFocus();
          }}>{s.stay}</button>
        </div>
      </section>
    );
  }
  if (!climb.near || quiet) return null;
  return (
    <p className="walk-hint sky-near" role="status">
      <b>☁️ {s.name}</b>
      {s.near}
      {view?.me && <small>{s.best(clock(view.me.ms))}</small>}
    </p>
  );
}

/** Its own small part of the screen: it is drawn again many times a second, the rest is not. */
function Clock() {
  const { t } = useLang();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60);
    return () => clearInterval(id);
  }, []);
  const goals = live.sky?.course.flatMap((s, i) => (s.lantern || s.kind === 'top' ? [i] : [])) ?? [];
  const lit = goals.filter((i) => i <= live.climb.back).length;
  return (
    <div className="walk-time" data-sky>
      <b>{clock(live.climb.ms)}</b>
      <span className="sky-lamps" role="img" aria-label={t.sky.lanterns(lit, goals.length)}>{goals.map((i) => <i key={i} data-lit={i <= live.climb.back} />)}</span>
    </div>
  );
}
