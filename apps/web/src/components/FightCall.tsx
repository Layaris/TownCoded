import { WalkSign } from './WalkSign';
import { useEffect, useRef, useState } from 'react';
import { RULES, fightPrize, type FightAsk, type FightBoard, type FightGain } from '@towncoded/shared';
import { ApiError } from '../api';
import { duration, useLang } from '../i18n';
import { navigate } from '../router';
import { play } from '../sfx';
import { StylePicker, fightAct } from './FightStyles';
import { MoveMaker } from './MoveMaker';
import { PracticeLevels } from './Practice';
import { StakePick } from './Stakes';
import './fight.css';

type News = FightGain | { type: 'fight_ask'; ask: FightAsk } | { type: 'fight_answer'; id: number; how: 'yes' | 'no' | 'gone' | 'other'; name: string; island: number };

/** Somebody challenged this human: a card on any page, with half a minute to answer. */
export function FightCall() {
  const { t } = useLang();
  const w = t.fight;
  const [call, setCall] = useState<(FightAsk & { until: number }) | null>(null);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<News>).detail;
      if (m.type === 'fight_ask') {
        setCall({ ...m.ask, until: performance.now() + m.ask.left });
        setLeft(Math.ceil(m.ask.left / 1000));
        setError('');
        play('mission');
      } else if (m.type === 'fight_answer') {
        setCall((c) => (c?.id === m.id ? null : c));
        // Both go to the island and start walking; other open tabs stay where they are.
        if (m.how === 'yes' && document.visibilityState === 'visible') {
          if (location.pathname === `/world/${m.island}` || (location.pathname === '/world' && m.island === 1)) window.dispatchEvent(new Event('tc-walk'));
          else navigate(`/world/${m.island}#walk`);
        }
      }
    };
    window.addEventListener('tc-fight', hear);
    return () => window.removeEventListener('tc-fight', hear);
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
  if (!call) return null;
  const title = call.stake ? w.callsFor(call.from.name, call.stake) : w.calls(call.from.name);
  const answer = async (yes: boolean) => {
    setBusy(true);
    try {
      await fightAct(call.to.handle, { step: yes ? 'yes' : 'no', ask_id: call.id });
      setCall(null);
    } catch (e) {
      setError(e instanceof ApiError ? w.errors[e.code] ?? t.common.error : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="fight-call" role="alertdialog" aria-label={title}>
      <b>⚔️ {title}</b>
      <p>{error || (call.stake ? w.callHelpFor(call.stake, fightPrize(call.stake)) : w.callHelp)}</p>
      <div className="row">
        <button className="walk-gold" disabled={busy} onClick={() => void answer(true)}>{w.accept} · {left}</button>
        <button disabled={busy} onClick={() => void answer(false)}>{w.refuse}</button>
      </div>
    </section>
  );
}

/** Sends challenges and says how they went. Shared by the button near a player, the list and the rematch. */
export function useChallenge(handle: string) {
  const { t } = useLang();
  const w = t.fight;
  const [sent, setSent] = useState<{ id: number; name: string; stake: number } | null>(null);
  const [note, setNote] = useState('');
  const latest = useRef(sent);
  latest.current = sent;
  /** The last challenge answered: on a slow phone the answer can be read before the server's word that it was sent. */
  const answered = useRef(0);
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<News>).detail;
      if (m.type !== 'fight_answer') return;
      answered.current = m.id;
      if (m.id !== latest.current?.id) return;
      setSent(null);
      // `other`: they answered with another sum, and that call is already on the screen.
      if (m.how === 'no' || m.how === 'gone') setNote(m.how === 'no' ? w.saidNo(m.name) : w.noAnswer(m.name));
    };
    window.addEventListener('tc-fight', hear);
    return () => window.removeEventListener('tc-fight', hear);
  }, [w]);
  // The answer can get lost with the line: nobody waits longer than the challenge lives.
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setSent(null), RULES.fight.askMs + 2000);
    return () => clearTimeout(id);
  }, [sent]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(''), 5000);
    return () => clearTimeout(id);
  }, [note]);
  const ask = async (to: string, stake = 0) => {
    setNote('');
    try {
      const { ask: a } = await fightAct<{ ask: FightAsk }>(handle, { step: 'ask', to, ...(stake ? { stake } : {}) });
      if (a.to.handle === to && a.id !== answered.current) setSent({ id: a.id, name: a.to.name, stake: a.stake ?? 0 });
    } catch (e) {
      setNote(e instanceof ApiError ? w.errors[e.code] ?? t.common.error : t.common.error);
    }
  };
  const cancel = () => {
    if (sent) void fightAct(handle, { step: 'no', ask_id: sent.id }).catch(() => undefined);
    setSent(null);
  };
  return { sent, note, ask, cancel };
}

/** Who can be challenged now, and the ranking of the week. */
export function FightPanel({ handle, onAsk, onStart, onClose }: { handle: string; onAsk: (to: string, stake: number) => void; onStart: () => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const w = t.fight;
  const [view, setView] = useState<FightBoard | null>(null);
  const [error, setError] = useState(false);
  const [stake, setStake] = useState(0);
  const load = () => void fightAct<FightBoard>(handle, { step: 'view' }).then(setView).catch(() => setError(true));
  useEffect(load, [handle]);
  const row = (r: FightBoard['board'][number], place?: number) => (
    <li key={r.handle} className={r.handle === handle ? 'mine' : undefined} value={place}><span>{r.name}</span><b>{r.wins}<small> – {r.losses}</small></b></li>
  );
  return (
    <section className="walk-card fight-panel" aria-label={w.title}>
      <button className="fight-close" aria-label={w.close} onClick={onClose}><WalkSign of="close" /></button>
      <h2>⚔️ {w.title}</h2>
      <p>{w.intro}</p>
      {view && view.here.length > 0 && <h3>{w.stake.title}</h3>}
      {view && view.here.length > 0 && <StakePick purse={view.purse} value={stake} onPick={setStake} />}
      <h3>{w.here}</h3>
      {error ? <p role="alert">{t.common.error}</p> : !view ? <p>…</p> : view.here.length ? (
        <ul className="fight-here">
          {view.here.map((p) => <li key={p.handle}><span>{p.name}</span><button className="walk-gold" disabled={p.busy} onClick={() => onAsk(p.handle, stake)}>{p.busy ? w.busy : stake ? `${w.challenge} · ${w.stake.ki(stake)}` : w.challenge}</button></li>)}
        </ul>
      ) : <p>{w.alone}</p>}
      {!error && <button className="fight-reload" onClick={load}>{w.reload}</button>}
      {view && <h3>👺 {w.practice.title}</h3>}
      {view && <PracticeLevels handle={handle} view={view.practice} onStart={onStart} />}
      {view && <h3>{w.styles.title}</h3>}
      {view && <StylePicker handle={handle} mine={view.mine} onWear={(mine) => setView((v) => v && { ...v, mine })} />}
      {view && <h3>{w.move.title}</h3>}
      {view && <MoveMaker handle={handle} mine={view.mine} onWear={(mine) => setView((v) => v && { ...v, mine })} />}
      <h3>{w.week}</h3>
      {view && (view.board.length ? (
        <>
          <ol>{view.board.map((r) => row(r))}{view.me && !view.board.some((r) => r.handle === handle) && row(view.me, view.board.length + 1)}</ol>
          <p><small>{w.ends(duration(view.endsAt - Date.now(), lang))}</small></p>
        </>
      ) : <p>{w.empty}</p>)}
    </section>
  );
}
