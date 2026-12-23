import { useEffect, useState } from 'react';
import type { GameView, IsleGameKind } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { navigate } from '../router';
import { play as sound } from '../sfx';
import './fight.css';
import './isle.css';

export const isleAct = <T,>(handle: string, body: Record<string, unknown>) => api.post<T>('/session/act', { action: 'isle', handle, ...body });
export const ICON: Record<IsleGameKind, string> = { tag: '👹', hide: '🙈', hill: '🚩', bomb: '🎆', ghost: '👻' };
export const useWhy = () => {
  const { t } = useLang();
  return (e: unknown) => (e instanceof ApiError ? t.isle.errors[e.code] ?? t.common.error : t.common.error);
};

type Call = { type: 'game_call'; g: GameView; from: string | null; me: string };

/** The hunt is open until the ghost is caught: its card stays longer than the count to the start. */
const CALL_MS = 45_000;

/** Somebody on the island opens a game, or a ghost has been seen: a card on any page, until the game begins. */
export function IsleCall() {
  const { t } = useLang();
  const w = t.isle;
  const why = useWhy();
  const [heard, setHeard] = useState<GameView | null>(null);
  const [call, setCall] = useState<(Call & { until: number }) | null>(null);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<Call>).detail;
      const ms = m.g.kind === 'ghost' ? CALL_MS : m.g.left;
      setCall({ ...m, until: performance.now() + ms });
      setLeft(Math.ceil(ms / 1000));
      setError('');
      sound('mission');
    };
    // Told by the island when it is on this page: the drawing code stays out of the first download.
    const follow = (e: Event) => setHeard((e as CustomEvent<GameView>).detail);
    window.addEventListener('tc-game', hear);
    window.addEventListener('tc-play', follow);
    return () => {
      window.removeEventListener('tc-game', hear);
      window.removeEventListener('tc-play', follow);
    };
  }, []);
  useEffect(() => {
    if (!call) return;
    const tick = () => {
      const s = Math.ceil((call.until - performance.now()) / 1000);
      setLeft(s);
      if (s <= 0) setCall(null);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [call]);
  // Seen from the island itself: the game has begun, or this player is in it already.
  const g0 = call && heard?.id === call.g.id ? heard : null;
  const late = !!g0 && (g0.phase === 'over' || (g0.phase !== 'gather' && g0.kind !== 'ghost') || g0.who.some((p) => p.handle === call!.me && !p.out));
  useEffect(() => {
    if (late) setCall(null);
  }, [late]);
  if (!call || late) return null;
  const { g } = call;
  const answer = async (yes: boolean) => {
    setBusy(true);
    try {
      await isleAct(call.me, yes ? { step: 'join', id: g.id } : { step: 'no' });
      setCall(null);
      if (!yes) return;
      if (location.pathname === `/world/${g.island}` || (location.pathname === '/world' && g.island === 1)) window.dispatchEvent(new Event('tc-walk'));
      else navigate(`/world/${g.island}#walk`);
    } catch (e) {
      if (yes) setError(why(e));
      else setCall(null);
    } finally {
      setBusy(false);
    }
  };
  const title = g.kind === 'ghost' ? w.callGhost : g.night ? w.callNight : w.call(call.from ?? '', w.names[g.kind] ?? '');
  return (
    <section className="fight-call isle-call" data-kind={g.night ? 'night' : g.kind} role="alertdialog" aria-label={title}>
      <b>{g.night && g.kind !== 'ghost' ? '🎉' : ICON[g.kind]} {title}</b>
      <p>{error || (g.night && g.kind !== 'ghost' ? w.nightHow : w.how[g.kind])}</p>
      <div className="row">
        <button className="walk-gold" disabled={busy} onClick={() => void answer(true)}>{w.play} · {left}</button>
        <button disabled={busy} onClick={() => void answer(false)}>{w.notNow}</button>
      </div>
    </section>
  );
}
