import { WalkSign } from './WalkSign';
import { useEffect, useState } from 'react';
import { MASTERS, PRACTICE_LEVELS, RULES, classOf, fiveOf, type FightBoard, type FightGain, type PracticeLevel, type PracticeView, type Rival } from '@towncoded/shared';
import { ApiError } from '../api';
import { duration, useLang } from '../i18n';
import { fightAct } from './FightStyles';
import './isle.css';
import './fight.css';

const P = RULES.fight.practice;
/** How a rival is called: a level of the tengu, or one of the five masters. */
const useRival = () => {
  const { t } = useLang();
  return (r: Rival) => {
    const cls = classOf(r);
    return cls ? `${fiveOf(cls).name}, ${t.fight.classes.names[cls]}` : t.fight.practice.levels[r as PracticeLevel];
  };
};

/** The four levels of the tengu master: a tap starts a challenge. Above them, whether this one has a prize. */
export function PracticeLevels({ handle, view, onStart }: { handle: string; view: PracticeView; onStart: () => void }) {
  const { t, lang } = useLang();
  const w = t.fight.practice;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async (level: Rival) => {
    setBusy(true);
    setError('');
    try {
      await fightAct(handle, { step: 'practice', level });
      onStart();
    } catch (e) {
      setError(e instanceof ApiError ? t.fight.errors[e.code] ?? t.common.error : t.common.error);
      setBusy(false);
    }
  };
  const top = view.best ? PRACTICE_LEVELS.indexOf(view.best) : -1;
  const free = !!view.today;
  return (
    <>
      <p className="master-prize" data-free={free || undefined}>
        <b>{free ? w.free : w.prize}</b>
        <span>{view.today ? (view.today.won ? w.wonToday : w.lostToday)(w.levels[view.today.level], duration(view.nextAt - Date.now(), lang)) : w.prizeHow}</span>
      </p>
      <ul className="master-levels">
        {PRACTICE_LEVELS.map((level, i) => (
          <li key={level}>
            <button disabled={busy} onClick={() => void start(level)}>
              <span><b>{w.levels[level]}</b><i aria-hidden="true">{'🔥'.repeat(i + 1)}</i></span>
              {free ? <em><small>{w.noPrize}</small></em> : <em><i className="isle-coin" /> {P.levels[level].tokens} <small>+{P.levels[level].xp} {w.xp}</small></em>}
              {i <= top && <u title={w.beaten} aria-label={w.beaten}>✓</u>}
            </button>
          </li>
        ))}
      </ul>
      <h3>{w.five.title}</h3>
      <p>{view.best ? w.five.intro : w.five.shut}</p>
      <ul className="master-five">
        {MASTERS.map((cls) => {
          const { tokens, xp } = RULES.fight.masters[cls], won = view.beaten.includes(cls);
          return (
            <li key={cls}>
              <button disabled={busy || !view.best} onClick={() => void start(cls)}>
                <span><b>{fiveOf(cls).name}</b><small>{t.fight.classes.names[cls]}</small></span>
                <small>{w.five.how[cls]}</small>
                <em>{won ? <small>✓ {w.beaten}</small> : <><i className="isle-coin" /> {tokens} <small>+{xp} {w.xp}</small></>}</em>
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

/** The card opened by going near the master. */
export function MasterPanel({ handle, onStart, onClose }: { handle: string; onStart: () => void; onClose: () => void }) {
  const { t } = useLang();
  const w = t.fight.practice;
  const [view, setView] = useState<PracticeView | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => void fightAct<FightBoard>(handle, { step: 'view' }).then((v) => setView(v.practice)).catch(() => setError(true)), [handle]);
  return (
    <section className="walk-card fight-panel" aria-label={w.title}>
      <button className="fight-close" aria-label={t.fight.close} onClick={onClose}><WalkSign of="close" /></button>
      <h2>👺 {w.master}</h2>
      <p>{w.intro}</p>
      {error ? <p role="alert">{t.common.error}</p> : !view ? <p>…</p> : <PracticeLevels handle={handle} view={view} onStart={onStart} />}
      <p><small>{w.fair}</small></p>
    </section>
  );
}

/** What a challenge brought, on the card at the end. */
export function PracticePrize({ gain }: { gain: FightGain }) {
  const { t } = useLang();
  const w = t.fight.practice;
  const name = useRival();
  const { level, won, tokens, free } = gain.practice!;
  if (free) return <p>{w.trained(name(level))}</p>;
  return won ? <p className="isle-got"><i className="isle-coin" /> +{tokens} {t.isle.tokens} <small>{name(level)}</small></p> : <p>{classOf(level) ? w.five.retry : w.retry}</p>;
}
