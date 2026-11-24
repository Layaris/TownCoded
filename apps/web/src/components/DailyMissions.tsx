import { useEffect, useRef, useState } from 'react';
import { play } from '../sfx';
import { DAILY_MISSION_BY_ID } from '@towncoded/shared';
import { api, type Activities } from '../api';
import { duration, useLang } from '../i18n';

/** Today's three small missions, with a shortcut to where each one is done. */
export function DailyMissions({ handle, refresh, onGo }: { handle: string; refresh: unknown; onGo: (mission: string) => void }) {
  const { t, lang } = useLang();
  const d = t.missions;
  const [data, setData] = useState<Activities['missions'] | null>(null);
  const doneBefore = useRef<number | null>(null);
  useEffect(() => {
    api
      .get<Activities>(`/session/activities/${handle}`)
      .then((r) => {
        // A little bell when a mission gets done while you watch.
        const done = r.missions.list.filter((m) => m.done).length;
        if (doneBefore.current != null && done > doneBefore.current) play('mission');
        doneBefore.current = done;
        setData(r.missions);
      })
      .catch(() => setData(null));
  }, [handle, refresh]);
  if (!data) return null;
  return (
    <div className="panel daily-missions" style={{ padding: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>📅 {d.title}</b>
        <span className="faint" style={{ fontSize: 12 }}>{d.resets(duration(Math.max(0, data.resetsAt - Date.now()), lang))}</span>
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
                <button className="btn small" onClick={() => onGo(m.id)}>
                  {d.go}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>{data.allDone ? d.allDone(data.bonus) : d.bonus(data.bonus)}</p>
    </div>
  );
}
