import { useEffect, useState } from 'react';
import { RULES, crowdPrize, type FightPurse, type Side } from '@towncoded/shared';
import { ApiError } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { liveFights, useFights } from '../three/fights';
import { fightAct } from './FightStyles';
import { KiOutcome, bets, paidBet, seenPaid, useBets } from './Stakes';
import { WalkSign } from './WalkSign';

/** Before a duel starts: who wins? And after it, how the bet went. `me`: the spirit of this page. */
export function CrowdBets({ me }: { me: string }) {
  const { t } = useLang();
  const w = t.fight.crowd;
  useFights();
  useBets();
  const live = liveFights().find((l) => l.f.crowd && (l.f.phase === 'wait' || l.f.phase === 'pick') && !l.f.who.some((x) => x.handle === me));
  const id = live?.f.id;
  const mine = id != null ? bets.get(id) : undefined;
  const [purse, setPurse] = useState<FightPurse | null>(null);
  const [stake, setStake] = useState<number>(RULES.fight.crowd.steps[1]);
  const [hushed, setHushed] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (id == null) return;
    setError('');
    setPurse(null);
    play('mission');
    let off = false;
    void fightAct<{ purse: FightPurse }>(me, { step: 'purse' }).then((r) => !off && setPurse(r.purse), () => undefined);
    return () => void (off = true);
  }, [id, me]);
  useEffect(() => {
    if (!live) return;
    const tick = () => setLeft(live.f.phase === 'pick' ? Math.max(0, Math.ceil((live.until - performance.now()) / 1000)) : 0);
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [live, live?.f.phase]);
  const over = paidBet();
  useEffect(() => {
    if (!over) return;
    if (over.payout > over.stake) play('levelup');
    const timer = setTimeout(() => seenPaid(over), 7000);
    return () => clearTimeout(timer);
  }, [over]);
  if (over)
    return (
      <section className="fight-bets" role="status">
        <b>{over.back ? w.back : over.payout ? w.won : w.lost}</b>
        <KiOutcome news={over} />
      </section>
    );
  if (!live || id == null || hushed === id || purse?.lock) return null;
  const on = live.f.crowd!;
  const most = purse ? Math.min(purse.ki, purse.left) : Infinity;
  const put = async (side: Side) => {
    setBusy(true);
    try {
      await fightAct(me, { step: 'bet', fight: id, side, stake });
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? t.fight.errors[e.code] ?? t.common.error : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  const [a, b] = live.f.who;
  return (
    <section className="fight-bets" aria-label={w.title(a.name, b.name)}>
      <button className="fight-bets-close" aria-label={t.fight.close} onClick={() => setHushed(id)}><WalkSign of="close" /></button>
      <b>⚔️ {w.title(a.name, b.name)}</b>
      <p role="status">{error || (mine ? w.mine(mine.stake, live.f.who[mine.side].name) : w.ask)}{left > 0 && ` ${w.left(left)}`}</p>
      {!mine && (
        <div className="fight-stake" role="group" aria-label={w.how}>
          {RULES.fight.crowd.steps.map((ki) => <button key={ki} aria-pressed={stake === ki} disabled={ki > most} onClick={() => setStake(ki)}>{ki}</button>)}
        </div>
      )}
      <div className="fight-sides">
        {([0, 1] as const).map((s) => {
          const bet = mine ? (mine.side === s ? mine.stake : 0) : stake;
          return (
            <button key={s} aria-pressed={mine?.side === s} disabled={busy || !!mine || stake > most} onClick={() => void put(s)}>
              <b>{live.f.who[s].name}</b>
              <small>{w.on(on[s])}</small>
              {bet > 0 && <small>{on[s ? 0 : 1] ? w.brings(crowdPrize(bet, on[s] + (mine ? 0 : bet), on[s ? 0 : 1])) : w.alone}</small>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Under the bars of a duel: our own bet on it. */
export function MyBet({ id, names }: { id: number; names: [string, string] }) {
  const w = useLang().t.fight.crowd;
  useBets();
  const bet = bets.get(id);
  return bet ? <p className="fight-mine">{w.mine(bet.stake, names[bet.side])}</p> : null;
}
