import { whyNot } from '../why';
import { lazy, Suspense, useEffect, useState } from 'react';
import { familiarFor, familiarStage, type GraveyardView, type TombView } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang, type Lang } from '../i18n';
import { useQuery } from '../router';
import { modelName } from '../modelName';
import { useCompact } from '../useCompact';
import { Guard } from '../components/Guard';

const GraveyardStage = lazy(() => import('../three/GraveyardStage').then((m) => ({ default: m.GraveyardStage })));

type Units = { min: (n: number) => string; h: (n: number) => string; day: (n: number) => string };

/** "3 days", "5 h" or "12 min": the coarsest unit that fits. */
export function spanText(ms: number, u: Units): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return u.min(min);
  if (min < 24 * 60) return u.h(Math.round(min / 60));
  return u.day(Math.floor(min / (24 * 60)));
}

function workedText(minutes: number, u: Units): string {
  if (minutes < 60) return u.min(minutes);
  const h = minutes / 60;
  return u.h(h < 10 ? Math.round(h * 10) / 10 : Math.round(h));
}

const dateText = (ms: number, lang: Lang) => new Date(ms).toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });

/** The familiar graveyard: familiars of unlinked AIs, world-wide or of one spirit (`?spirit=handle`). */
export default function GraveyardPage() {
  const { t, lang } = useLang();
  const g = t.graveyard;
  const spirit = useQuery().get('spirit') ?? '';
  const [data, setData] = useState<GraveyardView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const compact = useCompact();

  useEffect(() => {
    setData(null);
    setError(null);
    setSelected(null);
    api
      .get<GraveyardView>(`/graveyard${spirit ? `?spirit=${encodeURIComponent(spirit)}` : ''}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? t.agent.notFound : whyNot(e, t)));
  }, [spirit, t]);

  const name = (tomb: TombView) => tomb.label ?? modelName(tomb.model);
  const picked = data?.tombs.find((x) => x.id === selected) ?? null;

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>🪦 {data?.spirit ? g.of(data.spirit.name) : g.title}</h1>
          <p className="dim" style={{ margin: '6px 0 0', maxWidth: 680 }}>
            {g.intro}
          </p>
          {spirit && (
            <p style={{ margin: '8px 0 0' }}>
              <a href="/graveyard">← {g.all}</a>
            </p>
          )}
        </div>
      </div>
      {error && <div className="panel empty">{error}</div>}
      {!error && !data && <p className="dim">{t.common.loading}</p>}
      {data && (
        <>
          <div className="graveyard-stage">
            <Guard><Suspense fallback={null}>
              <GraveyardStage tombs={data.tombs} selected={selected} onSelect={setSelected} labels={name} cols={compact ? 3 : 6} />
            </Suspense></Guard>
          </div>
          {data.tombs.length > 0 && (
            <p className="faint" style={{ fontSize: 13, margin: '6px 0 12px' }}>
              {g.tap}
            </p>
          )}
          {picked && <Tomb tomb={picked} lang={lang} highlight />}
          {data.tombs.length === 0 ? (
            <div className="panel empty">{g.empty}</div>
          ) : (
            <div className="grid-3" style={{ marginTop: 12 }}>
              {data.tombs.map((tomb) => (
                <button key={tomb.id} type="button" className="panel tomb-card" aria-pressed={selected === tomb.id} onClick={() => setSelected(tomb.id)}>
                  <Tomb tomb={tomb} lang={lang} />
                </button>
              ))}
            </div>
          )}
          {data.total > data.tombs.length && (
            <p className="dim" style={{ marginTop: 12 }}>
              {g.more(data.total - data.tombs.length)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Tomb({ tomb, lang, highlight = false }: { tomb: TombView; lang: Lang; highlight?: boolean }) {
  const { t } = useLang();
  const g = t.graveyard;
  const f = familiarFor(tomb.model);
  const stage = t.familiar.stages[familiarStage(tomb.minutes)];
  const body = (
    <div className="stack" style={{ gap: 4, textAlign: 'left' }}>
      <b style={{ fontSize: 16 }}>
        {t.familiar.icon[f.species] ?? '✨'} {f.name[lang]} <span className="faint">· {stage}</span>
      </b>
      <span>
        🤖 <b>{tomb.label ?? modelName(tomb.model)}</b>
        {tomb.label && <span className="faint"> · {modelName(tomb.model)}</span>}
      </span>
      <span className="dim" style={{ fontSize: 13 }}>
        {g.familiarOf}{' '}
        <a href={`/a/${tomb.spirit.handle}`} onClick={(e) => e.stopPropagation()}>
          {tomb.spirit.name}
        </a>
      </span>
      <span style={{ fontSize: 13 }}>
        🕯️ {dateText(tomb.bornAt, lang)} – {tomb.diedAt ? dateText(tomb.diedAt, lang) : g.unknown}
        {tomb.diedAt && <> · {g.stayed(spanText(tomb.diedAt - tomb.bornAt, g.units))}</>}
      </span>
      <span style={{ fontSize: 13 }}>⏱️ {g.worked(workedText(tomb.minutes, g.units))}</span>
    </div>
  );
  return highlight ? <div className="panel tomb-picked">{body}</div> : body;
}
