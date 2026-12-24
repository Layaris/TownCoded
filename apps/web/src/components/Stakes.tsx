import { townNow } from '../townClock';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { RULES, fightPrize, type FightBetNews, type FightKiNews, type FightPurse } from '@towncoded/shared';
import { duration, useLang } from '../i18n';

/** Ki to put on a duel: a few sums, only those this player can afford today. */
export function StakePick({ purse, value, onPick }: { purse: FightPurse; value: number; onPick: (ki: number) => void }) {
  const { t, lang } = useLang();
  const w = t.fight.stake;
  const most = Math.min(purse.ki, purse.left);
  if (purse.lock) return <p className="fight-stake-how">{w.locked(purse.lock.tasks, purse.lock.at ? duration(purse.lock.at - townNow(), lang) : '')}</p>;
  return (
    <>
      <div className="fight-stake" role="group" aria-label={w.title}>
        {[0, ...RULES.fight.stake.steps].map((ki) => (
          <button key={ki} aria-pressed={value === ki} disabled={ki > most} onClick={() => onPick(ki)}>{ki || w.none}</button>
        ))}
      </div>
      <p className="fight-stake-how">{value ? w.how(value, fightPrize(value)) : w.free}<small>{purse.left < RULES.fight.stake.steps.at(-1)! && purse.left <= purse.ki ? w.left(purse.left) : w.have(purse.ki)}</small></p>
    </>
  );
}

/** What happened to this player's Ki on the duel `id`, once it is over. */
export function useFightKi(id: number | undefined): FightKiNews | null {
  const [news, setNews] = useState<FightKiNews | null>(null);
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<{ type: string }>).detail;
      if (m.type === 'fight_ki' && !(m as FightKiNews).crowd) setNews(m as FightKiNews);
    };
    window.addEventListener('tc-fight', hear);
    return () => window.removeEventListener('tc-fight', hear);
  }, []);
  return news && news.id === id ? news : null;
}

export function KiOutcome({ news }: { news: FightKiNews }) {
  const w = useLang().t.fight.stake;
  const gain = news.payout - news.stake;
  return <p className="fight-won-ki" data-lost={gain < 0}>{news.back ? w.back(news.stake) : gain > 0 ? w.won(gain) : w.lost(-gain)}</p>;
}

// ---------------------------------------------------------------------------
// Bets of who watches.

/** Our bets on the duels going on, told by the server; heard from the first moment, before any card is on the screen. */
export const bets = new Map<number, FightBetNews>();
let paid: FightKiNews | null = null;
/** How our last bet went, until it has been shown. */
export const paidBet = () => paid;
export const seenPaid = (news: FightKiNews) => {
  if (paid === news) paid = null;
  bets.delete(news.id);
  changed();
};
const ears = new Set<() => void>();
let turn = 0;
const changed = () => {
  turn++;
  for (const f of ears) f();
};
if (typeof window !== 'undefined')
  window.addEventListener('tc-fight', (e) => {
    const m = (e as CustomEvent<{ type: string }>).detail;
    if (m.type === 'fight_bet') bets.set((m as FightBetNews).id, m as FightBetNews);
    else if (m.type === 'fight_ki' && (m as FightKiNews).crowd) paid = m as FightKiNews;
    else return;
    changed();
  });
const listen = (f: () => void) => {
  ears.add(f);
  return () => void ears.delete(f);
};
/** Draws again when a bet of ours is taken or paid. */
export const useBets = () => useSyncExternalStore(listen, () => turn);
