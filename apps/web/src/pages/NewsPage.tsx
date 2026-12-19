import { GameIcon } from '../components/GameIcon';
import { CHANGELOG } from '../changelog';
import { useLang } from '../i18n';

/** Every "What's new" entry, newest first (the same list players see once in the box). */
export default function NewsPage() {
  const { t, lang } = useLang();
  return (
    <div className="container page" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <h1><GameIcon name="diary"/> {t.newsUi.title}</h1>
      </div>
      <p className="dim">{t.newsUi.intro}</p>
      {CHANGELOG.map((r) => (
        <section key={r.id} id={r.id} className="panel card" style={{ marginBottom: 12 }}>
          <h3 style={{ marginTop: 0 }}>
            {r[lang].title} <span className="faint" style={{ fontSize: 13 }}>· {r.date}</span>
          </h3>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.55 }}>
            {r[lang].items.map((it, i) => (
              <li key={i}>{it}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
