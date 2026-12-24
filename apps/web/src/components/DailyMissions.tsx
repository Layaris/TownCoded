import { townNow } from '../townClock';
import { useEffect, useRef, useState } from 'react';
import { play } from '../sfx';
import { DAILY_MISSION_BY_ID } from '@towncoded/shared';
import { api, type Activities } from '../api';
import { duration, useLang } from '../i18n';

/** Scrolls to an element that may still be mounting (a panel opened by the same click): tries for a few seconds. */
export function scrollWhenReady(selector: string, tries = 150): void {
  const el = document.querySelector(selector);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  else if (tries > 0) requestAnimationFrame(() => scrollWhenReady(selector, tries - 1));
}

/**
 * Today's small missions, with a shortcut to where each one is done. `onGo` may answer why a shortcut has no
 * place to go (shown under the list); the shortcut never does the action itself (a donation stays the player's choice).
 */
export function DailyMissions({ handle, refresh, onGo, onData }: {
  handle: string;
  refresh: unknown;
  onGo: (mission: string) => string | void;
  /** The answer just loaded, so the page around can say what is waiting without asking again. */
  onData?: (data: Activities) => void;
}) {
  const { t, lang } = useLang();
  const d = t.missions;
  const [data, setData] = useState<Activities['missions'] | null>(null);
  const doneBefore = useRef<number | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  // The missions change at the server's reset time: load again then (and when the tab comes back after it).
  const [dayTick, setDayTick] = useState(0);
  const resetsAt = data?.resetsAt ?? 0;
  useEffect(() => {
    if (!resetsAt) return;
    const due = () => townNow() >= resetsAt + 1000;
    const wait = Math.min(Math.max(0, resetsAt + 1500 - townNow()), 2 ** 31 - 1);
    const id = setTimeout(() => setDayTick((n) => n + 1), wait);
    const back = () => {
      if (document.visibilityState === 'visible' && due()) setDayTick((n) => n + 1);
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      clearTimeout(id);
      document.removeEventListener('visibilitychange', back);
    };
  }, [resetsAt]);
  useEffect(() => {
    api
      .get<Activities>(`/session/activities/${handle}`)
      .then((r) => {
        // A little bell when a mission gets done while you watch.
        const done = r.missions.list.filter((m) => m.done).length;
        if (doneBefore.current != null && done > doneBefore.current) play('mission');
        doneBefore.current = done;
        setData(r.missions);
        onData?.(r);
      })
      .catch(() => setData(null));
  }, [handle, refresh, dayTick]);
  if (!data) return null;
  return (
    <div className="panel daily-missions" style={{ padding: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>📅 {d.title}</b>
        <span className="faint" style={{ fontSize: 12 }}>{d.resets(duration(Math.max(0, data.resetsAt - townNow()), lang))}</span>
      </div>
      <ul className="mission-list">
        {data.list.map((m) => {
          const q = DAILY_MISSION_BY_ID.get(m.id);
          return (
            <li key={m.id} className={m.done ? 'done' : ''}>
              <span aria-hidden="true">{m.done ? '✅' : q?.icon}</span>
              <span style={{ flex: 1 }}>
                {q?.name[lang] ?? m.id}
                {m.goal > 1 && !m.done && <span className="faint"> · {m.value}/{m.goal}</span>}
              </span>
              {m.done ? (
                <span className="ki" style={{ fontSize: 13 }}>+{m.reward}</span>
              ) : (
                <button className="btn small" onClick={() => setWhy(onGo(m.id) || null)}>
                  {d.go}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {why && <p className="dim" role="status" style={{ margin: 0, fontSize: 13 }}>{why}</p>}
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>{data.allDone ? d.allDone(data.bonus) : d.bonus(data.bonus)}</p>
      {data.week && (
        <p className="faint" style={{ margin: 0, fontSize: 12 }}>
          🗓️ {data.week.done >= data.week.days && data.allDone ? d.weekDone(data.week.prize) : d.week(data.week.done, data.week.days, data.week.prize)}
        </p>
      )}
    </div>
  );
}
