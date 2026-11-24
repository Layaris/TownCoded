import { useEffect, useState } from 'react';
import { RULES } from '@towncoded/shared';
import { api, ApiError, type Activities } from '../api';
import { duration, useLang } from '../i18n';

/** Fishing at the island edge and a garden bed: small things to do from the phone. */
export function ActivitiesPanel({ handle, onChange }: { handle: string; onChange: () => void }) {
  const { t, lang } = useLang();
  const a = t.activities;
  const [data, setData] = useState<Activities | null>(null);
  const [casting, setCasting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const load = () => api.get<Activities>(`/session/activities/${handle}`).then(setData).catch(() => setData(null));
  useEffect(() => {
    void load();
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [handle]);

  const act = async (body: Record<string, unknown>, done: (r: Record<string, unknown>) => string) => {
    setMsg(null);
    try {
      const r = await api.post<Record<string, unknown>>('/session/act', { handle, ...body });
      setMsg(done(r));
      await load();
      onChange();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };
  const cast = async () => {
    setCasting(true);
    // A short wait while the float bobs: the catch itself is decided by the server.
    await new Promise((r) => setTimeout(r, 1600));
    await act({ action: 'fish' }, (r) => (r.legendary ? a.legendary(Number(r.ki)) : a.caught(a.fishNames[Number(r.tier)] ?? '', Number(r.ki))));
    setCasting(false);
  };

  if (!data) return <p className="faint">{t.common.loading}</p>;
  const waitFish = Math.max(0, data.fish.nextAt - now);
  const g = data.garden;
  const growing = g.readyAt != null && g.readyAt > now;
  const pct = g.plantedAt != null && g.readyAt != null ? Math.min(100, ((now - g.plantedAt) / (g.readyAt - g.plantedAt)) * 100) : 0;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="panel" style={{ padding: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>🎣 {a.fishing}</b>
          <span className="faint" style={{ fontSize: 12 }}>{a.fishLeft(data.fish.left, RULES.fishPerDay)}</span>
        </div>
        <div className={`fishing-water${casting ? ' casting' : ''}`} aria-hidden="true">
          <span className="float">🎐</span>
        </div>
        <button className="btn small primary" disabled={casting || data.fish.left === 0 || waitFish > 0} onClick={cast}>
          {casting ? a.waiting : waitFish > 0 ? a.rest(duration(waitFish, lang)) : data.fish.left === 0 ? a.tomorrow : a.cast}
        </button>
      </div>
      <div className="panel" style={{ padding: 12 }}>
        <b>🌱 {a.garden}</b>
        {g.plantedAt == null ? (
          <div className="stack" style={{ gap: 6, marginTop: 6 }}>
            <p className="faint" style={{ margin: 0, fontSize: 13 }}>{a.plantHint(RULES.gardenSeedCost, RULES.gardenHours)}</p>
            <button className="btn small primary" onClick={() => act({ action: 'garden', step: 'plant' }, () => a.planted)}>
              {a.plant(RULES.gardenSeedCost)}
            </button>
          </div>
        ) : (
          <div className="stack" style={{ gap: 6, marginTop: 6 }}>
            <div className="bar">
              <span style={{ width: `${pct}%` }} />
            </div>
            <button className="btn small primary" disabled={growing} onClick={() => act({ action: 'garden', step: 'harvest' }, (r) => a.harvested(Number(r.ki)))}>
              {growing ? a.growing(duration(g.readyAt! - now, lang)) : `🥕 ${a.harvest}`}
            </button>
          </div>
        )}
      </div>
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}
