import { RANKS } from '@towncoded/shared';
import { fmt, useLang } from '../i18n';

export function RankGrid() {
  const { t, lang } = useLang();
  return (
    <div className="ranks-table">
      {RANKS.map((r) => (
        <div className="rank-card" key={r.id}>
          <span className="rank-letter" style={{ color: r.color }}>
            {r.letter}
          </span>{' '}
          <b>{r.title}</b>
          <small>{r.meaning[lang]}</small>
          <small>
            {fmt(r.tasks, lang)} {t.ranks.tasks} · {fmt(r.hours, lang)} {t.ranks.hours}
          </small>
        </div>
      ))}
    </div>
  );
}
