import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { CLAUDE_HOOK_VERSION, QUEST_BY_ID, RULES } from '@towncoded/shared';
import { api, type Stats } from '../api';
import { fmt, useLang } from '../i18n';

/** This week (missions, consistency, streak) plus personal statistics for one spirit. */
export function StatsPanel({ handle, show, weekTarget }: { handle: string; show: boolean; weekTarget: HTMLElement | null }) {
  const { t, lang } = useLang();
  const [stats, setStats] = useState<Stats | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    api.get<Stats>(`/session/stats/${handle}`).then(setStats).catch(() => setStats(null));
  }, [handle]);
  if (!stats) return show ? <p className="faint">{t.common.loading}</p> : null;
  const w = stats.week;
  const weekPanel = weekTarget && createPortal(
    <div className="panel card stack">
      <div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>{t.week.title}</b>
          <span className="row" style={{ gap: 6 }}>
            <span className="chip">{t.week.days(w.activeDays)}</span>
            {w.streak > 0 && <span className="chip">{t.week.streak(w.streak)}</span>}
          </span>
        </div>
        <div className="days-dots" aria-label={t.week.days(w.activeDays)}>
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className={i < w.activeDays ? 'on' : ''} data-mark={(RULES.consistencyDays as readonly number[]).includes(i + 1) ? '★' : ''} />
          ))}
        </div>
        <p className="faint" style={{ margin: '4px 0 0', fontSize: 12 }}>
          {t.week.consistency}
        </p>
      </div>
      <div>
        <b>{t.week.missions}</b>
        {w.quests.map((q) => {
          const def = QUEST_BY_ID.get(q.id);
          return (
            <div key={q.id} style={{ marginTop: 6 }}>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                <span>
                  {def?.icon} {def?.name[lang] ?? q.id} {q.done && '✅'}
                </span>
                <span className="dim">
                  {q.value}/{q.goal} · <span className="ki">{q.reward}</span>
                </span>
              </div>
              <div className="bar">
                <span style={{ width: `${(q.value / q.goal) * 100}%` }} />
              </div>
            </div>
          );
        })}
        {w.tiers && (
          <div className="stack" style={{ gap: 2, marginTop: 8, fontSize: 12 }}>
            {w.tiers.week.map((tier) => (
              <span key={tier.done} className={tier.reached ? '' : 'faint'}>
                {tier.reached ? '✅' : '🎁'} {t.week.tierWeek(tier.done, tier.ki)}
              </span>
            ))}
            {w.tiers.month.map((tier) => (
              <span key={tier.weeks} className={w.tiers!.monthWeeks >= tier.weeks ? '' : 'faint'}>
                {w.tiers!.monthWeeks >= tier.weeks ? '✅' : '🗓️'} {t.week.tierMonth(Math.min(w.tiers!.monthWeeks, tier.weeks), tier.weeks, tier.ki)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>,
    weekTarget,
  );
  if (!show) return weekPanel;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {weekPanel}
      {stats.flaggedUntil && (
        <div className="stack" style={{ gap: 4 }}>
          <p className="error" style={{ margin: 0 }}>{t.stats.flagged(new Date(stats.flaggedUntil).toLocaleDateString(lang))}</p>
          {stats.flagReason && t.stats.flagReasons[stats.flagReason] && <p className="faint" style={{ margin: 0 }}>{t.stats.flagReasons[stats.flagReason]}</p>}
          {stats.flagAppealed ? (
            <p className="faint" style={{ margin: 0 }}>{t.stats.flagAppealed}</p>
          ) : (
            <button
              className="btn small"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => api.post(`/session/flag-appeal/${handle}`).then(() => setStats({ ...stats, flagAppealed: true })).catch(() => undefined)}
            >
              {t.stats.flagAppeal}
            </button>
          )}
        </div>
      )}
      <div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>{t.stats.perDay}</b>
          <button className="btn small ghost" onClick={() => setTable(!table)} aria-pressed={table}>
            {t.stats.table}
          </button>
        </div>
        {table ? (
          <div className="tbl-wrap" style={{ maxHeight: 220 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t.stats.day}</th>
                  <th className="num">{t.stats.minutes}</th>
                  <th className="num">{t.agent.tasks}</th>
                  <th className="num">Ki</th>
                </tr>
              </thead>
              <tbody>
                {[...stats.days].reverse().map((d) => (
                  <tr key={d.day}>
                    <td>{d.day}</td>
                    <td className="num">{d.minutes}</td>
                    <td className="num">{d.tasks}</td>
                    <td className="num">{d.earned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <DayBars days={stats.days} />
        )}
      </div>
      <div>
        <b>{t.stats.perHour}</b>
        <HourBars hours={stats.hours} />
      </div>
      {stats.credits && (
        <section className="credit-card stack">
          <div className="row"><b>{t.stats.credits}</b>{stats.credits.trial && <span className="credit-trial">{t.finish.trial}</span>}</div>
          <progress max={stats.credits.unlockKi} value={Math.min(stats.credits.timeKiToday, stats.credits.unlockKi)} aria-label={t.stats.credits} />
          <small className="dim">{fmt(stats.credits.timeKiToday, lang)} / {fmt(stats.credits.unlockKi, lang)} Ki</small>
          <p style={{ margin: '4px 0 0', fontSize: 13 }}>{t.stats.creditsToday(fmt(stats.credits.today, lang), fmt(stats.credits.kiToday, lang))}</p>
          <p className="faint" style={{ margin: '2px 0 0', fontSize: 12 }}>
            {stats.credits.trial
              ? t.stats.creditsTrial(new Date(stats.credits.trialEnds ?? Date.now()).toLocaleDateString(lang))
              : stats.credits.timeKiToday < stats.credits.unlockKi
                ? t.stats.creditsLocked(stats.credits.timeKiToday, stats.credits.unlockKi)
                : t.stats.creditsCap(fmt(stats.credits.cap ?? 0, lang))}
          </p>
          {stats.credits.hook != null && stats.credits.hook < CLAUDE_HOOK_VERSION && (
            <p className="faint" style={{ margin: '2px 0 0', fontSize: 12 }}>
              {t.stats.creditsHook}
            </p>
          )}
          <p className="faint" style={{ margin: '2px 0 0', fontSize: 12 }}>
            {t.stats.creditsInfo(stats.credits.unlockKi)}
          </p>
        </section>
      )}
      <p className="dim" style={{ margin: 0, fontSize: 13 }}>
        {t.stats.total}: {fmt(stats.totals.minutes, lang)} {t.stats.minutes} · {fmt(stats.totals.tasks, lang)} {t.agent.tasks}
      </p>
    </div>
  );
}

/** Single series: one hue, thin bars, 2px gaps, native tooltip per bar. */
function DayBars({ days }: { days: Stats['days'] }) {
  const { t } = useLang();
  const byDay = new Map(days.map((d) => [d.day, d]));
  const list: { day: string; minutes: number }[] = [];
  // 84 calendar days ending today in Rome (the server's day keys). Stepping on the calendar, not by 24 hours,
  // so a clock change neither skips nor repeats a day, whatever zone the browser is in.
  const [y, m, dd] = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' }).split('-').map(Number) as [number, number, number];
  for (let i = 83; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1, dd - i)).toISOString().slice(0, 10);
    list.push({ day: d, minutes: byDay.get(d)?.minutes ?? 0 });
  }
  const max = Math.max(60, ...list.map((d) => d.minutes));
  const W = 504;
  const H = 90;
  const bw = W / list.length;
  return (
    <svg className="mini-chart" viewBox={`0 0 ${W} ${H + 14}`} role="img" aria-label={t.stats.perDay}>
      <line x1={0} x2={W} y1={H} y2={H} className="axis" />
      {list.map((d, i) => {
        const h = (d.minutes / max) * (H - 4);
        return (
          <rect key={d.day} x={i * bw + 1} y={H - h} width={Math.max(1, bw - 2)} height={h} rx={Math.min(2, bw / 3)} className="mark">
            <title>{`${d.day}: ${d.minutes} min`}</title>
          </rect>
        );
      })}
      <text x={0} y={H + 12} className="tick">
        {list[0]!.day.slice(5)}
      </text>
      <text x={W} y={H + 12} className="tick" textAnchor="end">
        {list[list.length - 1]!.day.slice(5)}
      </text>
    </svg>
  );
}

function HourBars({ hours }: { hours: number[] }) {
  const { t } = useLang();
  const max = Math.max(1, ...hours);
  const W = 504;
  const H = 60;
  const bw = W / 24;
  return (
    <svg className="mini-chart" viewBox={`0 0 ${W} ${H + 14}`} role="img" aria-label={t.stats.perHour}>
      <line x1={0} x2={W} y1={H} y2={H} className="axis" />
      {hours.map((n, h) => {
        const hh = (n / max) * (H - 4);
        return (
          <rect key={h} x={h * bw + 1} y={H - hh} width={bw - 2} height={hh} rx={3} className="mark">
            <title>{`${String(h).padStart(2, '0')}:00 · ${n}`}</title>
          </rect>
        );
      })}
      {[0, 6, 12, 18].map((h) => (
        <text key={h} x={h * bw + 1} y={H + 12} className="tick">
          {String(h).padStart(2, '0')}
        </text>
      ))}
    </svg>
  );
}
