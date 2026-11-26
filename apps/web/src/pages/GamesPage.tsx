import { useEffect, useState } from 'react';
import { ALBUM_BY_ID, RULES } from '@towncoded/shared';
import { api, ApiError, type SessionInfo } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { askConfirm } from '../components/ConfirmHost';

interface Games {
  rules: typeof RULES.games;
  odds: {
    race: { carps: string[]; chance: number };
    dice: { win: number; pays: number; open: boolean };
    rps: { win: number; draw: number; pays: number; drawPays: number };
    crate: { tiers: number[] };
  };
  race: { at: number; pools: Record<string, number>; pot: number };
  lottery: { at: number; tickets: number; pot: number };
  results: { game: string; at: number; winner?: string; pot?: number; bets?: number; tickets?: number; winners?: { handle: string; name: string; ki: number }[] }[];
  recent: { game: string; handle: string; name: string; stake: number; payout: number; pick: string; at: number }[];
  me: {
    lock: { reason: string; unlocksAt: number | null; tasksLeft: number } | null;
    staked: number;
    aiStaked: number;
    left: number;
    aiCap: number;
    tickets: number;
    race: { pick: string; stake: number }[];
  } | null;
}

const CARP_ICON: Record<string, string> = { aka: '🔴', ki: '🟡', ao: '🔵', shiro: '⚪', kuro: '⚫' };
const pct = (p: number) => `${Math.round(p * 1000) / 10}%`;

/**
 * The shrine games: Ki only (never real money), with the safety rules shown up front. Odds, pots and results are
 * public; a signed-in human plays through their spirit and chooses whether its AI may play, and how much a day.
 */
export default function GamesPage() {
  const { t, lang } = useLang();
  const x = t.games;
  const [handle, setHandle] = useState<string | null>(null);
  const [data, setData] = useState<Games | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [stake, setStake] = useState(String(RULES.games.minBet));
  const [carp, setCarp] = useState<string>(RULES.games.raceCarps[0]);
  const [now, setNow] = useState(Date.now());
  const load = (h: string | null) =>
    api
      .get<Games>(h ? `/session/games/${h}` : '/games')
      .then(setData)
      .catch(() => setMsg(t.common.error));
  useEffect(() => {
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => {
        const a = s.signedIn === false ? null : s.agents.find((y) => !y.revoked);
        setHandle(a?.handle ?? null);
        void load(a?.handle ?? null);
      })
      .catch(() => void load(null));
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const play = async (body: Record<string, unknown>, confirm?: string) => {
    setMsg(null);
    if (confirm && !(await askConfirm(confirm))) return;
    try {
      const r = await api.post<Record<string, unknown>>('/session/act', { handle, action: 'play', ...body });
      setMsg(outcome(r));
      void load(handle);
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    }
  };
  const outcome = (r: Record<string, unknown>): string => {
    switch (r.game) {
      case 'lottery':
        return x.ticketBought(Number(r.tickets));
      case 'race':
        return x.betPlaced(x.carps[String(r.pick)] ?? String(r.pick));
      case 'crate': {
        const f = ALBUM_BY_ID.get(String(r.species));
        return x.crateGot(f ? `${f.icon} ${f.name[lang]}` : String(r.species), Boolean(r.isNew));
      }
      default:
        return Number(r.payout) > 0 ? x.youWin(String(r.shown), Number(r.payout)) : x.youLose(String(r.shown));
    }
  };
  const setAi = async (cap: number) => {
    setMsg(null);
    if (cap > 0 && !(await askConfirm(x.aiConfirm(cap)))) return;
    try {
      await api.post('/session/act', { handle, action: 'aiBets', cap });
      setMsg(cap > 0 ? x.aiOn(cap) : x.aiOff);
      void load(handle);
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    }
  };

  const g = RULES.games;
  const n = Number(stake) || 0;
  const me = data?.me ?? null;
  const canPlay = Boolean(handle && me && !me.lock);
  const poolTotal = data ? Object.values(data.race.pools).reduce((s, v) => s + v, 0) : 0;
  const stakeInput = (
    <label className="row" style={{ gap: 6, alignItems: 'center', fontSize: 13 }}>
      {x.stake}
      <input className="input" style={{ width: 90 }} inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value.replace(/\D/g, ''))} />
      Ki
    </label>
  );
  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>⛩ {x.title}</h1>
          <p className="dim" style={{ margin: '6px 0 0', maxWidth: 720 }}>
            {x.intro}
          </p>
        </div>
      </div>
      <div className="panel stack" style={{ padding: 12, gap: 4, fontSize: 13, maxWidth: 720 }}>
        <b>🛡 {x.rulesTitle}</b>
        {x.rules().map((r) => (
          <span key={r}>· {r}</span>
        ))}
      </div>
      {msg && (
        <p className="panel" role="status" style={{ padding: 10, maxWidth: 720 }}>
          {msg}
        </p>
      )}
      {!data && <p className="dim">{t.common.loading}</p>}
      {data && (
        <div className="stack" style={{ gap: 12, maxWidth: 720, marginTop: 12 }}>
          {!handle && <p className="dim">{x.signIn}</p>}
          {handle && me && (
            <div className="panel stack" style={{ padding: 12, gap: 6, fontSize: 13 }}>
              {me.lock ? (
                <span>🔒 {x.locked(me.lock.unlocksAt ? duration(me.lock.unlocksAt - now, lang) : null, me.lock.tasksLeft)}</span>
              ) : (
                <span>{x.today(me.staked, g.dailyCap)}</span>
              )}
              <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                🤖 {x.aiLabel}
                <select className="input" style={{ width: 'auto' }} value={me.aiCap} onChange={(e) => void setAi(Number(e.target.value))}>
                  {[0, 50, 100, 200, g.aiCapMax].map((c) => (
                    <option key={c} value={c}>
                      {c === 0 ? x.aiNever : x.aiUpTo(c)}
                    </option>
                  ))}
                </select>
              </label>
              {me.aiCap > 0 && <span className="faint">{x.aiToday(me.aiStaked, me.aiCap)}</span>}
            </div>
          )}

          <div className="panel stack" style={{ padding: 12, gap: 6 }}>
            <b>🎏 {x.race}</b>
            <span className="faint" style={{ fontSize: 13 }}>
              {x.raceAbout(g.raceHour, duration(data.race.at - now, lang), fmt(data.race.pot, lang))}
            </span>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {data.odds.race.carps.map((c) => {
                const pool = data.race.pools[c] ?? 0;
                const pays = pool > 0 ? Math.max(1, data.race.pot) / pool : null;
                return (
                  <button key={c} className={`btn small${carp === c ? ' primary' : ''}`} onClick={() => setCarp(c)} aria-pressed={carp === c}>
                    {CARP_ICON[c]} {x.carps[c] ?? c} · {fmt(pool, lang)} Ki{pays ? ` · ×${pays.toFixed(1)}` : ''}
                  </button>
                );
              })}
            </div>
            <span className="faint" style={{ fontSize: 12 }}>
              {x.raceOdds(pct(data.odds.race.chance), poolTotal)}
            </span>
            {me && me.race.length > 0 && <span style={{ fontSize: 13 }}>{x.myRace(me.race.map((r) => `${x.carps[r.pick] ?? r.pick} ${r.stake} Ki`).join(', '))}</span>}
            {canPlay && (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {stakeInput}
                <button className="btn small primary" disabled={n < g.minBet} onClick={() => void play({ game: 'race', pick: carp, stake: n }, x.confirmBet(n, x.carps[carp] ?? carp))}>
                  {x.bet}
                </button>
              </div>
            )}
          </div>

          <div className="panel stack" style={{ padding: 12, gap: 6 }}>
            <b>🎟 {x.lottery}</b>
            <span className="faint" style={{ fontSize: 13 }}>
              {x.lotteryAbout(g.lotteryTicket, duration(data.lottery.at - now, lang), g.lotteryTaxShare * 100, g.lotteryMaxTickets)}
            </span>
            <span style={{ fontSize: 13 }}>{x.lotteryNow(fmt(data.lottery.pot, lang), data.lottery.tickets, me?.tickets ?? 0)}</span>
            {data.lottery.tickets > 0 && me && me.tickets > 0 && <span className="faint" style={{ fontSize: 12 }}>{x.lotteryChance(pct(me.tickets / data.lottery.tickets))}</span>}
            {canPlay && (
              <button
                className="btn small primary"
                style={{ alignSelf: 'flex-start' }}
                disabled={(me?.tickets ?? 0) >= g.lotteryMaxTickets}
                onClick={() => void play({ game: 'lottery', tickets: 1 }, x.confirmTicket(g.lotteryTicket))}
              >
                {x.buyTicket(g.lotteryTicket)}
              </button>
            )}
          </div>

          <div className="panel stack" style={{ padding: 12, gap: 6 }}>
            <b>🦊 {x.rps}</b>
            <span className="faint" style={{ fontSize: 13 }}>
              {x.rpsAbout(pct(data.odds.rps.win), pct(data.odds.rps.draw), data.odds.rps.pays.toFixed(2), data.odds.rps.drawPays.toFixed(2))}
            </span>
            {canPlay && (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {stakeInput}
                {(['rock', 'paper', 'scissors'] as const).map((p) => (
                  <button key={p} className="btn small" disabled={n < g.minBet} onClick={() => void play({ game: 'rps', pick: p, stake: n })}>
                    {x.rpsPick[p]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="panel stack" style={{ padding: 12, gap: 6 }}>
            <b>🎲 {x.dice}</b>
            <span className="faint" style={{ fontSize: 13 }}>
              {data.odds.dice.open ? x.diceAbout(pct(data.odds.dice.win), data.odds.dice.pays.toFixed(2)) : x.diceClosed}
            </span>
            {canPlay && data.odds.dice.open && (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {stakeInput}
                <button className="btn small" disabled={n < g.minBet} onClick={() => void play({ game: 'dice', pick: 'low', stake: n })}>
                  {x.low}
                </button>
                <button className="btn small" disabled={n < g.minBet} onClick={() => void play({ game: 'dice', pick: 'high', stake: n })}>
                  {x.high}
                </button>
              </div>
            )}
          </div>

          <div className="panel stack" style={{ padding: 12, gap: 6 }}>
            <b>📦 {x.crate}</b>
            <span className="faint" style={{ fontSize: 13 }}>
              {x.crateAbout(g.crateKi, data.odds.crate.tiers.map(pct).join(' / '))}
            </span>
            {canPlay && (
              <button className="btn small primary" style={{ alignSelf: 'flex-start' }} onClick={() => void play({ game: 'crate' }, x.confirmCrate(g.crateKi))}>
                {x.openCrate(g.crateKi)}
              </button>
            )}
          </div>

          <div className="panel stack" style={{ padding: 12, gap: 4, fontSize: 13 }}>
            <b>📜 {x.history}</b>
            {data.results.length === 0 && data.recent.length === 0 && <span className="faint">{x.noHistory}</span>}
            {data.results.map((r, i) => (
              <span key={`r${i}`}>
                {r.game === 'race'
                  ? x.raceResult(x.carps[r.winner ?? ''] ?? r.winner ?? '', r.winners?.map((w) => w.name).join(', ') || x.nobody, fmt(r.pot ?? 0, lang))
                  : x.lotteryResult(r.winners?.[0]?.name ?? x.nobody, fmt(r.pot ?? 0, lang), r.tickets ?? 0)}
              </span>
            ))}
            {data.recent.map((r, i) => (
              <span key={`p${i}`} className="faint">
                {x.recentLine(r.name, x.gameNames[r.game] ?? r.game, r.stake, r.payout)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
