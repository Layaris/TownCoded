import { whyNot } from '../why';
import { lazy, Suspense, useEffect, useState } from 'react';
import { ALBUM_BY_ID, WORK_BY_ID, YOKAI } from '@towncoded/shared';
import { api } from '../api';
import { albumArt } from '../albumArt';
import { useLang, type Lang } from '../i18n';

const IslandHistory = lazy(() => import('../components/IslandHistory'));

interface Postcard {
  week: number;
  from: number;
  closed: boolean;
  fish?: { tier: number; species: string; handle: string; name: string };
  newcomers?: number;
  works?: string[];
  order?: boolean;
  raid?: string;
  home?: { handle: string; name: string; votes: number };
}
interface Diary {
  island: number;
  name: string;
  postcards: Postcard[];
  history?: import('../components/IslandHistory').HistoryData;
}

const dateText = (ms: number, lang: Lang) => new Date(ms).toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-US', { day: 'numeric', month: 'long' });

/** An island's diary: one postcard a week with game facts only (names, fish, works), easy to share. */
export default function DiaryPage({ island }: { island: number }) {
  const { t, lang } = useLang();
  const x = t.diary;
  const [memory, open] = useState(false);
  const [data, setData] = useState<Diary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    setError(null);
    // An answer for the island we just left is dropped.
    let current = true;
    api
      .get<Diary>(`/islands/${island}/diary`)
      .then((d) => current && setData(d))
      .catch((e) => current && setError(whyNot(e, t)));
    return () => {
      current = false;
    };
  }, [island, t]);

  const share = async () => {
    const url = `${location.origin}/diary/${island}`;
    try {
      if (navigator.share) await navigator.share({ title: data ? x.title(data.name) : 'TownCoded', url });
      else {
        await navigator.clipboard.writeText(url);
        setMsg(x.copied);
      }
    } catch {
      // The person closed the share sheet: nothing to do.
    }
  };

  const lines = (p: Postcard): string[] => {
    const out: string[] = [];
    if (p.fish) {
      const f = ALBUM_BY_ID.get(p.fish.species);
      out.push(x.fish(p.fish.name, f ? `${f.icon} ${f.name[lang]}` : p.fish.species));
    }
    if (p.newcomers) out.push(x.newcomers(p.newcomers));
    if (p.works?.length) out.push(x.works(p.works.map((w) => WORK_BY_ID.get(w)?.name[lang] ?? w).join(', ')));
    if (p.order) out.push(x.order);
    if (p.raid) out.push(x.raid(YOKAI.find((y) => y.id === p.raid)?.name[lang] ?? p.raid));
    if (p.home) out.push(x.home(p.home.name, p.home.votes));
    return out;
  };

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{data ? x.title(data.name) : `📮 ${x.open}`}</h1>
          <p className="dim" style={{ margin: '6px 0 0', maxWidth: 680 }}>
            {x.intro}
          </p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <a className="btn small" href={`/world/${island}`}>
            {x.back}
          </a>
          <button className="btn small" onClick={() => void share()}>
            {x.share}
          </button>
        </div>
      </div>
      {msg && <p className="faint" role="status">{msg}</p>}
      {error && <p className="dim">{error}</p>}
      {!data && !error && <p className="dim">{t.common.loading}</p>}
      {data?.history && <section className="panel card" style={{ marginBottom: 18 }}>
        <button className="btn" aria-expanded={memory} onClick={() => open(!memory)}>{t.memorial.title}</button>
        {memory && <Suspense fallback={<p>{t.common.loading}</p>}>
          <IslandHistory key={data.island} island={data.island} history={data.history} />
        </Suspense>}
      </section>}
      {data?.postcards.some(p=>p.fish || p.home) && <section className="panel card" style={{marginBottom:18}}>
        <h2 style={{margin:0}}>{t.atlas.museum}</h2>
        <p>{t.atlas.museumHint}</p>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))',gap:12}}>
          {data.postcards.map(p=>{
            const species = p.fish && ALBUM_BY_ID.get(p.fish.species);
            if (!species && !p.home) return null;
            return <article key={p.week} style={{borderRadius:16,background:'#174547',color:'#fff6df',padding:14}}>
              <b style={{color:'#ffdc99'}}>{dateText(p.from,lang)}</b>
              {p.fish && species && <>
                <img loading="lazy" style={{display:'block',objectFit:'contain',width:'100%'}} height="104" alt="" src={albumArt(species.id)}/>
                <div>{species.name[lang]}</div>
                <a style={{color:'#ffdc99'}} href={'/a/'+p.fish.handle}>{p.fish.name}</a>
              </>}
              {p.home && <p>{x.home(p.home.name,p.home.votes)}</p>}
            </article>;
          })}
        </div>
      </section>}
      {data && data.postcards.length === 0 && <p className="dim">{x.empty}</p>}
      {data && (
        <div className="stack" style={{ gap: 12, maxWidth: 680 }}>
          {data.postcards.map((p) => {
            const l = lines(p);
            return (
              <div key={p.week} className="panel stack" style={{ padding: 14, gap: 6 }}>
                <b>
                  {x.week(dateText(p.from, lang))}
                  {!p.closed && <span className="faint"> · {x.open_}</span>}
                </b>
                {l.length ? l.map((s) => <span key={s}>{s}</span>) : <span className="faint">{x.quiet}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
