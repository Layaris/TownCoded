import { Failed } from '../components/Failed';
import { GameIcon } from '../components/GameIcon';
import { useEffect, useState } from 'react';
import { ITEMS } from '@towncoded/shared';
import { api } from '../api';
import { useLang } from '../i18n';

interface Found {
  results: { handle: string; name: string; island: number | null; working: boolean }[];
  clans?: { tag: string; name: string; color: string }[];
}

/** Site-wide search: spirits and clans from the server, items from the catalog (no request needed). */
export default function SearchPage() {
  const { t, lang } = useLang();
  const s = t.searchUi;
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const query = q.trim();
  useEffect(() => {
    if (query.length < 2) return setFound(null);
    // A short pause while typing keeps requests few (the search is rate limited).
    // What was typed before may answer after.
    let current = true;
    setFailed(false);
    const id = setTimeout(() => {
      void api.get<Found>(`/search?q=${encodeURIComponent(query)}`).then((r) => current && setFound(r), () => current && setFailed(true));
      history.replaceState(null, '', `${location.pathname}?q=${encodeURIComponent(query)}`);
    }, 300);
    return () => {
      current = false;
      clearTimeout(id);
    };
  }, [query, turn]);
  const items = query.length < 2 ? [] : ITEMS.filter((i) => i.name[lang].toLowerCase().includes(query.toLowerCase())).slice(0, 12);
  const none = query.length >= 2 && found && found.results.length === 0 && (found.clans?.length ?? 0) === 0 && items.length === 0;
  return (
    <div className="container page" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <h1><GameIcon name="preview"/> {s.title}</h1>
      </div>
      <input className="input" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.placeholder} aria-label={s.placeholder} />
      {query.length > 0 && query.length < 2 && <p className="faint">{s.tooShort}</p>}
      {failed ? <Failed onRetry={() => setTurn((n) => n + 1)} /> : none && <p className="dim">{s.none}</p>}
      {found && found.results.length > 0 && (
        <section className="panel card" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>{s.spirits}</h3>
          <ul className="search-list">
            {found.results.map((r) => (
              <li key={r.handle}>
                <a href={`/a/${r.handle}`}>
                  {r.working ? '⌨️' : '🏡'} {r.name}
                </a>{' '}
                <span className="faint">@{r.handle}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {found?.clans && found.clans.length > 0 && (
        <section className="panel card" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>{s.clans}</h3>
          <ul className="search-list">
            {found.clans.map((c) => (
              <li key={c.tag}>
                <a href={`/clans/${c.tag}`}>
                  <b className="tinted" style={{ ['--tint' as string]: c.color }}>[{c.tag}]</b> {c.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {items.length > 0 && (
        <section className="panel card" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>{s.items}</h3>
          <ul className="search-list">
            {items.map((i) => (
              <li key={i.id}>
                <span className="swatch" style={{ background: i.color, width: 12, height: 12, display: 'inline-block', marginRight: 6 }} aria-hidden="true" />
                {i.name[lang]} <span className="faint">· {i.price > 0 ? `${i.price} Ki` : s.notInShop}</span>{' '}
                {i.tradable && <a href="/market">{s.market}</a>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
