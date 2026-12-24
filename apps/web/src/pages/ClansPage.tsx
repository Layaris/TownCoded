import { whyNot } from '../why';
import { Failed } from '../components/Failed';
import { GameIcon } from '../components/GameIcon';
import { useEffect, useRef, useState } from 'react';
import { EMBLEM_ICON, RANKS, RULES, type ClanEmblem } from '@towncoded/shared';
import { api, ApiError, type ClanDetail, type ClanSummary } from '../api';
import { ClanHall } from '../components/ClanHall';
import { WarCard } from '../components/WarCard';
import { fmt, useLang } from '../i18n';

function Emblem({ emblem, color }: { emblem: string; color: string }) {
  return (
    <span className="clan-emblem" style={{ background: color }}>
      {EMBLEM_ICON[emblem as ClanEmblem] ?? '🎌'}
    </span>
  );
}

export default function ClansPage({ tag }: { tag?: string }) {
  return tag ? <ClanView tag={tag} /> : <ClanList />;
}

function ClanList() {
  const { t, lang } = useLang();
  const [clans, setClans] = useState<ClanSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    void api.get<{ clans: ClanSummary[] }>('/clans').then((r) => setClans(r.clans), () => setFailed(true));
  };
  useEffect(load, []);
  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1><GameIcon name="crest"/> {t.clans.title}</h1>
          <p className="dim" style={{ margin: '6px 0 0', maxWidth: 640 }}>
            {t.clans.sub}
          </p>
        </div>
      </div>
      {!clans && (failed ? <Failed onRetry={load} /> : <p className="dim">{t.common.loading}</p>)}
      {clans && clans.length === 0 && <div className="panel empty">
        <b>{t.clans.none}</b>
        <p style={{ margin: '8px auto 0', maxWidth: 620 }}>{t.clans.how}</p>
      </div>}
      {clans && clans.length > 0 && (
        <div className="panel tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>Clan</th>
                <th className="num">{t.clans.members}</th>
                <th className="num">{t.clanHall.board}</th>
                <th className="num">
                  {t.clans.week} ({t.clans.minutes})
                </th>
              </tr>
            </thead>
            <tbody>
              {clans.map((c, i) => (
                <tr key={c.tag}>
                  <td>{i + 1}</td>
                  <td>
                    <a href={`/clans/${c.tag}`} className="row" style={{ gap: 8 }}>
                      <Emblem emblem={c.emblem} color={c.color} />
                      <b>[{c.tag}]</b> {c.name}
                    </a>
                    {c.level != null && <span className="chip" style={{ marginLeft: 6 }}>{t.clanHall.level(c.level)}</span>}
                    {c.firstClan && <span title={t.clanHall.firstClan}> 🏯</span>}
                    <span className="chip" style={{ marginLeft: 6 }}>
                      {c.open ? (lang === 'it' ? 'aperto' : 'open') : lang === 'it' ? '🔒 privato' : '🔒 private'}
                    </span>
                  </td>
                  <td className="num">
                    {c.members}/{RULES.clanMaxMembers}
                  </td>
                  <td className="num">
                    {t.clanHall.score(c.score ?? 0)} · {t.clanHall.active(c.active ?? 0)}
                  </td>
                  <td className="num">{fmt(c.minutes, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {clans && clans.length > 0 && <p className="faint" style={{ marginTop: 16, fontSize: 14 }}>{t.clans.how}</p>}
    </div>
  );
}

function ClanView({ tag }: { tag: string }) {
  const { t, lang } = useLang();
  const [clan, setClan] = useState<ClanDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the answer of the latest request for the clan in the address counts (Back, or answers out of order).
  const loadNo = useRef(0);
  const load = () => {
    const no = ++loadNo.current;
    return api
      .get<ClanDetail>(`/clans/${tag}`)
      .then((c) => {
        if (no !== loadNo.current) return;
        setError(null);
        setClan(c);
      })
      .catch((e) => {
        if (no !== loadNo.current) return;
        // A refresh of the clan on screen that fails keeps it; a clan that cannot be opened shows the error.
        if (e instanceof ApiError && e.status === 404) {
          setClan(null);
          setError(t.clans.notFound);
        } else setError((prev) => prev ?? whyNot(e, t));
      });
  };
  useEffect(() => {
    setClan(null);
    setError(null);
    void load();
    return () => {
      loadNo.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tag]);
  if (!clan && error)
    return (
      <div className="container page empty">
        {error}
        {error !== t.clans.notFound && (
          <p>
            <button className="btn small" onClick={() => void load()}>
              {t.common.retry}
            </button>
          </p>
        )}
      </div>
    );
  if (!clan || clan.tag.toUpperCase() !== tag.toUpperCase()) return <div className="loading">{t.common.loading}</div>;
  return (
    <div className="container page">
      <div className="page-head">
        <div className="row">
          <Emblem emblem={clan.emblem} color={clan.color} />
          <h1>
            [{clan.tag}] {clan.name}
          </h1>
        </div>
        <span className="chip">{clan.open ? (lang === 'it' ? 'aperto a tutti' : 'open to all') : lang === 'it' ? '🔒 su invito del capo' : '🔒 leader approves'}</span>
      </div>
      <WarCard war={clan.war} tag={clan.tag} />
      <div className="stats">
        <div className="stat panel">
          <b>
            {clan.members.length}/{RULES.clanMaxMembers}
          </b>
          <span>{t.clans.members}</span>
        </div>
        <div className="stat panel">
          <b>{fmt(clan.minutes, lang)}</b>
          <span>
            {t.clans.week} · {t.clans.minutes}
          </span>
        </div>
        {!clan.open && (
          <div className="stat panel">
            <b>{clan.pending}</b>
            <span>{lang === 'it' ? 'richieste in attesa' : 'pending requests'}</span>
          </div>
        )}
      </div>
      <div className="panel tbl-wrap">
        <table className="tbl">
          <tbody>
            {clan.members.map((m) => {
              const r = RANKS[m.level]!;
              return (
                <tr key={m.handle}>
                  <td>
                    <a href={`/a/${m.handle}`}>{m.name}</a> {m.handle === clan.leader && <span className="chip"><GameIcon name="rank"/> {t.clans.leader}</span>}
                  </td>
                  <td className="tinted" style={{ ['--tint' as string]: r.color }}>
                    {r.letter} {r.title}
                    {m.stars > 0 && ` ★${m.stars}`}
                  </td>
                  <td className="num">
                    {fmt(m.tasks, lang)} {t.agent.tasks}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 16 }}>
        <ClanHall clan={clan} onChange={() => void load()} />
      </div>
      <p className="faint" style={{ marginTop: 16, fontSize: 14 }}>
        {clan.members.length >= RULES.clanMaxMembers ? t.clans.full : t.clans.join(clan.tag, clan.open)} {t.clans.wait}
      </p>
    </div>
  );
}
