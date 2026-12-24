import { townNow } from '../townClock';
import { GameIcon } from './GameIcon';
import { EMBLEM_ICON, type ClanEmblem } from '@towncoded/shared';
import type { ClanWar, WarSide } from '../api';
import { duration, fmt, useLang } from '../i18n';

/** This week's clan war (live, capped time) and last week's result. */
export function WarCard({ war, tag }: { war?: ClanWar; tag: string }) {
  const { t, lang } = useLang();
  const w = t.war;
  if (!war) return null;
  const hours = (m: number) => `${fmt(Math.floor(m / 60), lang)} h ${String(m % 60).padStart(2, '0')}`;
  const side = (s: WarSide, live: boolean) => {
    if (!s.opponent) return <p className="faint" style={{ margin: 0 }}>{w.bye}</p>;
    const total = Math.max(1, s.us + s.them);
    return (
      <div className="stack" style={{ gap: 6 }}>
        <div className="row" style={{ justifyContent: 'space-between', fontWeight: 800 }}>
          <span>[{tag}] {hours(s.us)}</span>
          <span>
            {hours(s.them)} {EMBLEM_ICON[s.opponent.emblem as ClanEmblem] ?? '🎌'} [{s.opponent.tag}]
          </span>
        </div>
        <div className="war-bar" role="img" aria-label={`${hours(s.us)} - ${hours(s.them)}`}>
          <span style={{ width: `${(s.us / total) * 100}%` }} />
          <span style={{ width: `${(s.them / total) * 100}%`, background: s.opponent.color }} />
        </div>
        {!live && <p style={{ margin: 0 }}>{s.won == null ? w.draw : s.won ? `🏆 ${w.won}` : w.lost}</p>}
      </div>
    );
  };
  return (
    <div className="panel card stack" style={{ gap: 10, marginBottom: 16 }}>
      <h3 style={{ margin: 0 }}><GameIcon name="attack"/> {w.title}</h3>
      {war.now ? side(war.now, true) : <p className="faint" style={{ margin: 0 }}>{w.none}</p>}
      {war.now && <p className="faint" style={{ margin: 0, fontSize: 12 }}>{w.note(duration(war.endsAt - townNow(), lang))}</p>}
      {war.last && (
        <>
          <b style={{ fontSize: 14 }}>{w.lastWeek}</b>
          {side(war.last, false)}
        </>
      )}
    </div>
  );
}
