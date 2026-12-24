import { townNow } from '../townClock';
import type { ChallengeRow, ChallengeView } from '../api';
import { duration, useLang } from '../i18n';

/** This week's challenge with friends: what counts, my days, my friends and the top of the town. */
export function ChallengeCard({ c, me }: { c: ChallengeView; me: string }) {
  const { t, lang } = useLang();
  const x = t.challenge;
  const list = (rows: ChallengeRow[]) =>
    rows.length === 0 ? (
      <p className="faint" style={{ margin: 0 }}>{x.nobody}</p>
    ) : (
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {rows.map((r) => (
          <li key={r.handle} style={r.handle === me ? { fontWeight: 700 } : undefined}>
            <a href={`/a/${r.handle}`}>{r.name}</a> · <span className="faint">{x.row(r.days, r.total)}</span>
          </li>
        ))}
      </ol>
    );
  return (
    <div className="panel stack" style={{ padding: 12, gap: 6, fontSize: 13 }}>
      <b>🏅 {x.title}: {x.kinds[c.kind] ?? c.kind}</b>
      <p className="faint" style={{ margin: 0 }}>
        {x.about(c.prizes)} {x.ends(duration(Math.max(0, c.endsAt - townNow()), lang))}
      </p>
      <span>{x.mine(c.mine.days, c.mine.total)}</span>
      {c.friends.length > 1 && (
        <>
          <b style={{ fontSize: 12 }}>{x.friends}</b>
          {list(c.friends)}
        </>
      )}
      <b style={{ fontSize: 12 }}>{x.town}</b>
      {list(c.top)}
    </div>
  );
}
