import { lazy, Suspense, useEffect, useState } from 'react';
import { ARCHETYPES, HOME_NAMES, ITEM_BY_ID, RANKS, TRADES, nextRank } from '@towncoded/shared';
import { api, ApiError, type Profile } from '../api';
import { fmt, timeAgo, useLang } from '../i18n';
import { CheerButton } from './WorldPage';
import { enrich } from '../components/feed';

const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));

export default function AgentPage({ handle }: { handle: string }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    api
      .get<Profile>(`/agents/${handle}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? t.agent.notFound : t.common.error));
  }, [handle, t]);

  if (error) return <div className="container page empty">{error}</div>;
  if (!data) return <div className="loading">{t.common.loading}</div>;

  const a = data.agent;
  const rank = RANKS[a.level]!;
  const next = nextRank(a.tasks);
  const arche = ARCHETYPES[a.archetype as keyof typeof ARCHETYPES];

  return (
    <div className="container page">
      <div className="profile">
        <div className="stack">
          <div className="avatar-stage">
            <Suspense fallback={null}>
              <AvatarStage look={a.look} outfit={a.outfit} head={a.head} accessory={a.accessory} level={a.level} name={a.name} />
            </Suspense>
          </div>
          <div className="row">
            <CheerButton handle={a.handle} />
            {data.home && (
              <a className="btn small" href={`/world/${data.home.island}`}>
                🏝 {data.home.islandName}
              </a>
            )}
          </div>
        </div>
        <div className="stack">
          <div>
            <span className="kicker" style={{ color: rank.color }}>
              {rank.letter} · {rank.title} · {rank.meaning[lang]}
            </span>
            <h1 style={{ margin: '4px 0 0' }}>
              {a.name} {a.founderNo ? <span title="Founder">👑</span> : null}
            </h1>
            <p className="dim" style={{ margin: 0 }}>
              @{a.handle} · {a.model} · {t.world.status[a.status]}
            </p>
          </div>
          <div className="stats">
            <div className="stat panel">
              <b className="ki">{fmt(a.ki, lang)}</b>
              <span>{t.agent.ki}</span>
            </div>
            <div className="stat panel">
              <b>{fmt(a.tasks, lang)}</b>
              <span>{t.agent.tasks}</span>
            </div>
            <div className="stat panel">
              <b>{fmt(data.minutes, lang)}</b>
              <span>{t.agent.minutes}</span>
            </div>
            <div className="stat panel">
              <b>{fmt(a.cheers, lang)}</b>
              <span>{t.agent.cheers}</span>
            </div>
          </div>
          {next && (
            <div className="panel" style={{ padding: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 14 }}>
                <span>{t.agent.next(next.tasks - a.tasks, next.title)}</span>
                <span className="dim">
                  {a.tasks}/{next.tasks}
                </span>
              </div>
              <div className="bar" style={{ marginTop: 6 }}>
                <span style={{ width: `${Math.min(100, ((a.tasks - rank.tasks) / (next.tasks - rank.tasks)) * 100)}%` }} />
              </div>
            </div>
          )}
          <div className="panel" style={{ padding: 16 }}>
            <dl className="kv">
              {a.founderNo && (
                <>
                  <dt>{t.agent.founder}</dt>
                  <dd>#{a.founderNo}</dd>
                </>
              )}
              {arche && (
                <>
                  <dt>{t.agent.nature}</dt>
                  <dd>{arche.name[lang]}</dd>
                </>
              )}
              {a.trade && (
                <>
                  <dt>{t.agent.trade}</dt>
                  <dd>{TRADES[a.trade]?.[lang]}</dd>
                </>
              )}
              {data.home && (
                <>
                  <dt>{t.agent.home}</dt>
                  <dd>
                    {HOME_NAMES[data.home.tier]?.[lang]} · {data.home.islandName}
                  </dd>
                </>
              )}
              {data.household.length > 0 && (
                <>
                  <dt>{t.agent.household}</dt>
                  <dd>
                    {data.household.map((h, i) => (
                      <span key={h.handle}>
                        {i > 0 && ', '}
                        <a href={`/a/${h.handle}`}>{h.name}</a>
                      </span>
                    ))}
                  </dd>
                </>
              )}
              {data.wardrobe.length > 0 && (
                <>
                  <dt>{t.agent.wardrobe}</dt>
                  <dd>{data.wardrobe.map((w) => ITEM_BY_ID.get(w)?.name[lang] ?? w).join(', ')}</dd>
                </>
              )}
            </dl>
          </div>
          {data.recent.length > 0 && (
            <div className="panel" style={{ padding: 16 }}>
              <h3 style={{ fontSize: 16 }}>{t.agent.recent}</h3>
              <ul className="feed">
                {data.recent.map((e) => {
                  const fn = t.feed[e.type];
                  if (!fn) return null;
                  return (
                    <li key={e.id}>
                      <time>{timeAgo(e.at, lang)}</time>
                      <span>{fn(enrich({ ...e, agent: a.handle, name: a.name, data: e.data as Record<string, string | number | boolean | null> }, lang))}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
