import { RankNeed } from './RankNeed';
import { GameIcon } from './GameIcon';
import { play } from '../sfx';
import { useEffect, useState } from 'react';
import { RANKS, RULES } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';

interface StarterView {
  open: boolean;
  steps: { id: string; reward: number; done: boolean; claimed: boolean }[];
  mentor: { handle: string; name: string; done: boolean } | null;
  apprentices: { handle: string; name: string; level: number; done: boolean }[];
}

/** First-day path (steps with a small Ki gift), the spirit's mentor and, for veterans, their apprentices. */
export function StarterPanel({ handle, onChange, go, onReady, refresh }: {
  go: (id: string) => void;
  handle: string;
  onChange: () => void;
  /** How many steps are done and wait for their gift. */
  onReady?: (gifts: number) => void;
  /** Loads again when it changes. */
  refresh?: unknown;
}) {
  const { t } = useLang();
  const w = t.welcomeUi;
  const [data, setData] = useState<StarterView | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api.get<StarterView>(`/session/starter/${handle}`).then((d) => {
    setData(d);
    onReady?.(d.open ? d.steps.filter((s) => s.done && !s.claimed).length : 0);
  }).catch(() => setData(null));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, refresh]);
  if (!data) return null;
  const allClaimed = data.steps.every((s) => s.claimed);
  const progress = t.progression;
  const claim = async (step: string, ki: number) => {
    setMsg(null);
    try {
      await api.post('/session/act', { handle, action: 'starterClaim', step, stamp: !data.open });
      play('mission');
      setMsg(ki ? w.got(ki) : progress.stamped);
      await load();
      onChange();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };
  return (
    <div className="manage starter-panel">
      {!data.open && <details>
        <summary>{progress.archive} · {data.steps.filter(s => s.claimed).length}/{data.steps.length}</summary>
        {allClaimed ? <p>{w.allDone}</p> : <p>{progress.late}</p>}
        {data.steps.map(s => <div key={s.id} className="row" style={{justifyContent:'space-between',flexWrap:'wrap',margin:'5px 0'}}>
          <span>{s.claimed && '✓ '}{w.steps[s.id]}</span>
          {!s.claimed && <button className="btn small" onClick={() => s.done ? void claim(s.id,0) : go(s.id)}>{s.done ? progress.stamp : t.vive.go}</button>}
        </div>)}
      </details>}
      {data.open && !allClaimed && (
        <>
          <b><GameIcon name="compass"/> {w.title}</b>
          <span className="faint" style={{ fontSize: 12 }}>{w.intro(RULES.starterDays)}</span>
          {data.steps.map((s) => (
            <div key={s.id} className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
              <span>
                {s.claimed ? '✅' : s.done ? '🎁' : '⬜'} {w.steps[s.id] ?? s.id}
              </span>
              {s.claimed ? (
                <span className="faint" style={{ fontSize: 12 }}>{w.claimed}</span>
              ) : s.done ? (
                <button className="btn small primary" onClick={() => claim(s.id, s.reward)}>
                  {w.claim(s.reward)}
                </button>
              ) : (
                <button className="btn small" onClick={()=>go(s.id)}>{t.vive.go} · {s.reward} Ki →</button>
              )}
            </div>
          ))}
        </>
      )}
      {data.open && allClaimed && <b><GameIcon name="compass"/> {w.allDone}</b>}
      {(data.open || data.mentor) && (
        <div className="stack" style={{ gap: 2 }}>
          <b>🎓 {w.mentorTitle}</b>
          <span style={{ fontSize: 13 }}>
            {data.mentor ? (data.mentor.done ? w.mentorDone : w.mentorIs(data.mentor.name)) : w.mentorNone}
          </span>
          {!data.mentor?.done && (
            <span className="faint" style={{ fontSize: 12 }}><RankNeed level={RULES.mentorGoalLevel}>{w.mentorHint(RANKS[RULES.mentorGoalLevel]!.title, RULES.mentorReward, RULES.apprenticeReward)}</RankNeed></span>
          )}
        </div>
      )}
      {data.apprentices.length > 0 && (
        <div className="stack" style={{ gap: 2 }}>
          <b>🌿 {w.apprentices}</b>
          {data.apprentices.map((x) => (
            <a key={x.handle} href={`/a/${x.handle}`}>
              {x.done ? '✅' : '🌱'} {x.name} · {RANKS[x.level]?.title}
            </a>
          ))}
        </div>
      )}
      {msg && <span className="dim">{msg}</span>}
    </div>
  );
}
