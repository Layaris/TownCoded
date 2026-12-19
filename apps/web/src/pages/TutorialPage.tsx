import { GameIcon } from '../components/GameIcon';
import { RankGrid } from '../components/Ranks';
import { useState } from 'react';
import { useLang } from '../i18n';

/** The detailed game tutorial (homes, items, market, pets...). Keep it in sync with the rules: see AGENTS.md. */
export default function TutorialPage() {
  const { t } = useLang();
  const tu = t.tutorial;
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const match = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const sections = tu.sections
    .map((s) => (words.length === 0 || match(s.h) ? s : { ...s, items: s.items.filter(match) }))
    .filter((s) => words.length === 0 || match(s.h) || s.items.length > 0);
  return (
    <div className="container page tutorial" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <h1><GameIcon name="diary"/> {tu.title}</h1>
      </div>
      <p className="dim">{tu.intro}</p>
      <input
        className="input"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.tutorialUi.search}
        aria-label={t.tutorialUi.search}
        style={{ marginBottom: 12 }}
      />
      {sections.length === 0 && <p className="dim">{t.tutorialUi.none}</p>}
      <nav className="panel card chapter-index" aria-label={tu.toc} style={{ marginBottom: 16 }}>
        <b>{tu.toc}</b>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {sections.map((s) => (
            <a key={s.id} className="chip" href={`#${s.id}`}>
              {s.icon} {s.h}
            </a>
          ))}
        </div>
      </nav>
      {sections.map((s) => (
        <section key={s.id} id={s.id} className="panel card" style={{ marginBottom: 12, scrollMarginTop: 80 }}>
          <h2 style={{ marginTop: 0 }}>
            {s.icon} {s.h}
          </h2>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.55 }}>
            {s.items.map((it, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                {it}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="panel card"><h2>{t.ranks.title}</h2><RankGrid /></section>
      <p className="faint" style={{ fontSize: 13 }}>{tu.updated}</p>
    </div>
  );
}
