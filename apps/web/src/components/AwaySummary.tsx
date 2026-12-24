import { townNow } from '../townClock';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { duration, fmt, useLang } from '../i18n';

interface Away {
  since: number;
  earned: number;
  received: number;
  spent: number;
  tasks: number;
  notices: { type: string; n: number }[];
  build: { tier: number; done: number; need: number } | null;
}

/** Shown after a few hours away: the last visit is remembered in this browser only (no tracking). */
const AWAY_MS = 6 * 3_600_000;

export function AwaySummary({ handle }: { handle: string }) {
  const { t, lang } = useLang();
  const a = t.awayUi;
  const [data, setData] = useState<Away | null>(null);
  useEffect(() => {
    const key = `tc_last_visit_${handle}`;
    let last = 0;
    try {
      last = Number(localStorage.getItem(key) ?? 0);
      localStorage.setItem(key, String(Date.now()));
    } catch {
      return;
    }
    if (!last || Date.now() - last < AWAY_MS) return;
    api
      .get<Away>(`/session/away/${handle}?since=${last}`)
      .then(setData)
      .catch(() => setData(null));
  }, [handle]);
  if (!data) return null;
  const notices = data.notices.reduce((s, n) => s + n.n, 0);
  const lines = [
    data.earned > 0 && a.earned(fmt(data.earned, lang)),
    data.received > 0 && a.received(fmt(data.received, lang)),
    data.spent > 0 && a.spent(fmt(data.spent, lang)),
    data.tasks > 0 && a.tasks(data.tasks),
    notices > 0 && a.notices(notices),
    data.build && a.build(data.build.done, data.build.need),
  ].filter(Boolean) as string[];
  return (
    <div className="panel card stack away-summary" style={{ marginBottom: 16, gap: 6 }} role="status">
      <b>👋 {a.title}</b>
      <span className="dim" style={{ fontSize: 13 }}>{a.since(duration(townNow() - data.since, lang))}</span>
      {lines.length ? (
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <span>{a.nothing}</span>
      )}
      <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setData(null)}>
        {a.close}
      </button>
    </div>
  );
}
