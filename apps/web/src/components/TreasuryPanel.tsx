import { GameIcon } from './GameIcon';
import { useState } from 'react';
import { RULES, WORK_BY_ID } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { askConfirm } from './ConfirmHost';

interface Treasury {
  treasury: number;
  days: number;
  sources: { kind: string; ki: number }[];
  spent: { kind: string; ki: number }[];
  donors: { handle: string; name: string; ki: number }[];
  appeal: { by: string; handle: string; work: string; share: number; goal: number; raised: number; endsAt: number } | null;
  work: { id: string; cost: number; funded: number } | null;
}

/**
 * The island treasury in the open: where its Ki came from, where they went, who gave most, and the open appeal.
 * A resident (`me`) can open an appeal: only a share is chosen, no text.
 */
export function TreasuryPanel({ island, me }: { island: number; me: string | null }) {
  const { t, lang } = useLang();
  const x = t.treasury;
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Treasury | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () =>
    api
      .get<Treasury>(`/islands/${island}/treasury`)
      .then(setData)
      .catch(() => setData(null));
  const toggle = () => {
    if (!open) void load();
    setOpen(!open);
  };
  const ask = async (share: number) => {
    setMsg(null);
    if (!(await askConfirm(x.askConfirm(share * 100)))) return;
    try {
      await api.post('/session/act', { handle: me, action: 'appeal', share });
      setMsg(x.asked);
      void load();
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    }
  };
  const label = (kind: string) => x.kinds[kind] ?? kind;
  return (
    <div className="stack" style={{ gap: 6, marginTop: 8 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn small" onClick={toggle} aria-expanded={open}>
          <GameIcon name="rules"/> {x.open}
        </button>
        <a className="btn small" href={`/diary/${island}`}>
          📮 {t.diary.open}
        </a>
        <a className="btn small" href="/games">
          <GameIcon name="shrine"/> {t.games.open}
        </a>
      </div>
      {open && !data && <p className="dim" style={{ margin: 0 }}>{t.common.loading}</p>}
      {open && data && (
        <div className="panel stack" style={{ padding: 12, gap: 8, fontSize: 13 }}>
          <div>
            <b>{x.inTitle(data.days)}</b>
            <p style={{ margin: '2px 0 0' }}>
              {data.sources.length ? data.sources.map((s) => `${label(s.kind)} ${fmt(s.ki, lang)} Ki`).join(' · ') : <span className="faint">{x.nothing}</span>}
            </p>
          </div>
          <div>
            <b>{x.outTitle(data.days)}</b>
            <p style={{ margin: '2px 0 0' }}>
              {data.spent.length ? data.spent.map((s) => `${label(s.kind)} ${fmt(s.ki, lang)} Ki`).join(' · ') : <span className="faint">{x.nothing}</span>}
            </p>
          </div>
          <div>
            <b>{x.donors}</b>
            {data.donors.length ? (
              <ol style={{ margin: '2px 0 0', paddingLeft: 20 }}>
                {data.donors.map((d) => (
                  <li key={d.handle}>
                    <a href={`/a/${d.handle}`}>{d.name}</a> · <span className="ki">{fmt(d.ki, lang)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="faint" style={{ margin: 0 }}>{x.nothing}</p>
            )}
          </div>
          <div>
            <b>📣 {x.appeal}</b>
            {data.appeal ? (
              <>
                <p style={{ margin: '2px 0 0' }}>
                  {x.appealBy(data.appeal.by, WORK_BY_ID.get(data.appeal.work)?.name[lang] ?? data.appeal.work, data.appeal.goal)}
                </p>
                <div className="bar small" style={{ marginTop: 4 }}>
                  <span style={{ width: `${Math.min(100, (data.appeal.raised / Math.max(1, data.appeal.goal)) * 100)}%` }} />
                </div>
                <span className="faint">
                  {x.raised(Math.min(data.appeal.raised, data.appeal.goal), data.appeal.goal)} · {x.ends(duration(data.appeal.endsAt - Date.now(), lang))}
                </span>
              </>
            ) : (
              <p className="faint" style={{ margin: '2px 0 0' }}>{x.noAppeal(RULES.appealHours)}</p>
            )}
            {me && !data.appeal && data.work && (
              <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                {RULES.appealShares.map((share) => (
                  <button key={share} className="btn small" onClick={() => void ask(share)}>
                    {x.ask(share * 100)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {msg && <span className="dim">{msg}</span>}
        </div>
      )}
    </div>
  );
}
