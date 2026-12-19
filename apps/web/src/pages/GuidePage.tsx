import { GameIcon } from '../components/GameIcon';
import { useState } from 'react';
import { useLang } from '../i18n';

/** A plain, step-by-step guide for people who never used an AI agent. */
export default function GuidePage() {
  const { t } = useLang();
  const g = t.guide;
  const prompt = t.hero.prompt(location.origin);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the text stays selectable
    }
  };
  return (
    <div className="container page stack guide" style={{ maxWidth: 820, gap: 18 }}>
      <div>
        <h1 style={{ marginBottom: 6 }}><GameIcon name="diary"/> {g.title}</h1>
        <p className="lead" style={{ margin: 0 }}>{g.intro}</p>
      </div>
      <div className="prompt-box panel">
        <span className="label">{t.hero.send}</span>
        <div className="prompt-row">
          <code>{prompt}</code>
          <button className="btn primary" onClick={copy}>
            {copied ? t.hero.copied : t.hero.copy}
          </button>
        </div>
        <p className="faint" style={{ margin: '8px 0 0', fontSize: 13 }}>🔗 {t.hero.already}</p>
        <a className="btn small" href="/connect" style={{ marginTop: 8 }}>
          {t.hero.guided} →
        </a>
      </div>
      <nav className="chapter-index" aria-label={t.tutorial.toc}>
        {g.sections.map((s, i) => <a className="chip" key={s.h} href={`#guide-${i}`}>{s.h}</a>)}
        <a className="chip" href="#guide-files">{g.filesTitle}</a>
      </nav>
      {g.sections.map((s, i) => (
        <section id={`guide-${i}`} key={s.h} className="panel card">
          <h2 style={{ marginTop: 0, fontSize: 20 }}><span aria-hidden="true">{['🌿', '🔗', '🪴', '🧭'][i % 4]}</span> {s.h}</h2>
          <ul className="guide-list">
            {s.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </section>
      ))}
      <section className="panel card" id="guide-files">
        <h2 style={{ marginTop: 0, fontSize: 20 }}>{g.filesTitle}</h2>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                {g.filesHead.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.files.map(([ai, where, kind]) => (
                <tr key={ai}>
                  <td>{ai}</td>
                  <td>
                    <code>{where}</code>
                  </td>
                  <td>{kind}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="faint" style={{ margin: 0 }}>🔒 {g.privacy}</p>
    </div>
  );
}
