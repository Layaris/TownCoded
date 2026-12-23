import { useEffect, useState } from 'react';
import type { ArenaCall } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { navigate } from '../router';
import { play } from '../sfx';
import './fight.css';

/** Somebody without a spirit would like to fight: a card on any page. Never import three here, it is in the first bundle. */
export function GuestCall() {
  const { t } = useLang();
  const w = t.arena;
  const [call, setCall] = useState<(NonNullable<ArenaCall['ask']> & { until: number }) | null>(null);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const hear = (e: Event) => {
      const { ask } = (e as CustomEvent<ArenaCall>).detail;
      setError('');
      setCall(ask && { ...ask, until: performance.now() + ask.left });
      if (!ask) return;
      setLeft(Math.ceil(ask.left / 1000));
      play('mission');
    };
    window.addEventListener('tc-arena', hear);
    return () => window.removeEventListener('tc-arena', hear);
  }, []);
  useEffect(() => {
    if (!call) return;
    const id = setInterval(() => {
      const s = Math.ceil((call.until - performance.now()) / 1000);
      setLeft(s);
      if (s <= 0) setCall(null);
    }, 500);
    return () => clearInterval(id);
  }, [call]);
  if (!call) return null;
  const answer = async (yes: boolean) => {
    setBusy(true);
    try {
      await api.post('/session/duel', { ask_id: call.id, yes });
      setCall(null);
      if (yes) navigate(`/duel?ask=${call.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? t.fight.errors[e.code] ?? t.common.error : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="fight-call" role="alertdialog" aria-label={w.calls(call.from.name)}>
      <b>⚔️ {w.calls(call.from.name)}</b>
      <p>{error || w.callHelp}</p>
      <div className="row">
        <button className="walk-gold" disabled={busy} onClick={() => void answer(true)}>{t.fight.accept} · {left}</button>
        <button disabled={busy} onClick={() => void answer(false)}>{t.fight.refuse}</button>
      </div>
    </section>
  );
}
