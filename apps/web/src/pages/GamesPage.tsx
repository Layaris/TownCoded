import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ALBUM_BY_ID, RULES } from '@towncoded/shared';
import { api, ApiError, type SessionInfo } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { askConfirm } from '../components/ConfirmHost';
import { Modal } from '../components/Modal';

interface Named {
  handle: string;
  name: string;
}
interface Games {
  rules: typeof RULES.games;
  odds: {
    race: { carps: string[]; chance: number };
    dice: { win: number; pays: number; open: boolean };
    rps: { win: number; draw: number; pays: number; drawPays: number };
    crate: { tiers: number[] };
  };
  race: { at: number; pools: Record<string, number>; pot: number };
  races?: { at: number; pools: Record<string, number>; pot: number }[];
  lottery: { at: number; tickets: number; pot: number };
  results: {
    game: string;
    at: number;
    winner?: string | null;
    pot?: number;
    bets?: number;
    tickets?: number;
    winners?: { handle: string; name: string; ki: number }[];
    kind?: string;
    shown?: string;
    from?: Named;
    to?: Named;
    ki?: number;
  }[];
  recent: { game: string; handle: string; name: string; stake: number; payout: number; pick: string; at: number }[];
  me: {
    lock: { reason: string; unlocksAt: number | null; tasksLeft: number } | null;
    staked: number;
    aiStaked: number;
    left: number;
    aiCap: number;
    tickets: number;
    race: { at?: number; pick: string; stake: number }[];
    duels?: {
      incoming: { id: number; game: string; stake: number; from: Named; expiresAt: number }[];
      outgoing: { id: number; game: string; stake: number; to: Named; pick: string; expiresAt: number }[];
    };
    rivals?: Named[];
    outcomes?: Outcome[];
  } | null;
}

/** A bet settled away from the player's click (see the engine's gameOutcomes): shown once as a popup. */
interface Outcome {
  key: string;
  kind: string;
  at: number;
  game?: string;
  rival?: string;
  status?: string;
  result?: string;
  shown?: string;
  stake: number;
  ki: number;
  pick?: string;
  winner?: string;
  tickets?: number;
}
const SEEN_KEY = 'tc-game-outcomes-seen';
const seenOutcomes = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};
const markSeen = (keys: string[]) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...keys, ...seenOutcomes()])].slice(0, 300)));
  } catch {
    // Private mode: the popup may come back on the next visit, which is harmless.
  }
};

const CARP_ICON: Record<string, string> = { aka: '🔴', ki: '🟡', ao: '🔵', shiro: '⚪', kuro: '⚫' };
const RPS_ICON: Record<string, string> = { rock: '✊', paper: '✋', scissors: '✌️' };
const RPS = ['rock', 'paper', 'scissors'] as const;
const QUICK = [10, 20, 50, 100];
const pct = (p: number) => `${Math.round(p * 1000) / 10}%`;
/** A ticking countdown: "2g 03:14:05" / "2d 03:14:05" style, days only when there are any. */
const countdown = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86_400);
  const two = (v: number) => String(v).padStart(2, '0');
  const hms = `${two(Math.floor((sec % 86_400) / 3600))}:${two(Math.floor((sec % 3600) / 60))}:${two(sec % 60)}`;
  return d > 0 ? `${d}d ${hms}` : hms;
};
/** "rock-scissors" → "✊ – ✌️", "5-3" → "🎲 5 – 3". */
const showMoves = (game: string, shown: string) => {
  const [x, y] = shown.split('-');
  return game === 'rps' ? `${RPS_ICON[x ?? ''] ?? x} – ${RPS_ICON[y ?? ''] ?? y}` : `🎲 ${x} – ${y}`;
};

/** One stake per game: quick buttons and a number field (the minimum is the rules' minimum bet). */
function Stake({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  return (
    <div className="row" style={{ gap: 4, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
      <span>{label}</span>
      {QUICK.map((q) => (
        <button key={q} type="button" className={`btn small${value === String(q) ? ' primary' : ''}`} disabled={disabled} onClick={() => onChange(String(q))} aria-pressed={value === String(q)}>
          {q}
        </button>
      ))}
      <input
        className="input"
        style={{ width: 72 }}
        inputMode="numeric"
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      />
      Ki
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="panel stack" style={{ padding: 12, gap: 8, scrollMarginTop: 80 }}>
      <b>{title}</b>
      {children}
    </section>
  );
}

/**
 * The shrine games: Ki only (never real money), with the safety rules shown up front. Odds, pots and results are
 * public. A signed-in human bets through their spirit (the carp race up to a few evenings ahead), challenges another
 * player one to one, and separately chooses whether its AI may play, and how much a day.
 */
export default function GamesPage() {
  const { t, lang } = useLang();
  const x = t.games;
  const g = RULES.games;
  const [handle, setHandle] = useState<string | null>(null);
  const [data, setData] = useState<Games | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  // The crate result also opens a popup: the status line sits at the top of the page, far from the crate button.
  const [crateWon, setCrateWon] = useState<{ species: string; isNew: boolean } | null>(null);
  // Every result opens a popup, so the player always learns how a bet ended wherever they are on the page.
  const [popup, setPopup] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [stakes, setStakes] = useState<Record<string, string>>({});
  const [carp, setCarp] = useState<string>(g.raceCarps[0]);
  const [raceDay, setRaceDay] = useState(0);
  const [rival, setRival] = useState(() => new URLSearchParams(location.search).get('vs') ?? '');
  const [duelGame, setDuelGame] = useState<'dice' | 'rps'>('dice');
  const [duelPick, setDuelPick] = useState<string>('rock');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const load = (h: string | null) =>
    api
      .get<Games>(h ? `/session/games/${h}` : '/games')
      .then((d) => {
        setData(d);
        const seen = new Set(seenOutcomes());
        setOutcomes((d.me?.outcomes ?? []).filter((o) => !seen.has(o.key)));
        // Arrived from a profile's "challenge" link: jump to the challenge box once it is drawn.
        if (location.hash === '#duel') requestAnimationFrame(() => document.getElementById('duel')?.scrollIntoView({ block: 'start' }));
      })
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
  // Coming back to the tab loads again: a challenge answered or a race drawn meanwhile shows its popup.
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible' && handle) void load(handle);
    };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [handle]);
  const outcomeLine = (o: Outcome): string => {
    const game = x.duelGames[o.game ?? ''] ?? o.game ?? '';
    switch (o.kind) {
      case 'duel':
        if (o.status === 'declined') return x.outDuelDeclined(o.rival ?? '', game, o.ki);
        if (o.status === 'expired') return x.outDuelExpired(o.rival ?? '', game, o.ki);
        return `⚔️ ${x.duelResult(o.result ?? '', showMoves(o.game ?? '', o.shown ?? ''), o.ki, o.rival ?? '')}`;
      case 'race': {
        const carp = `${CARP_ICON[o.winner ?? ''] ?? ''} ${x.carps[o.winner ?? ''] ?? o.winner ?? ''}`;
        return o.ki > 0 ? x.outRaceWon(carp, o.ki) : x.outRaceLost(carp, o.stake);
      }
      case 'lottery':
        return o.ki > 0 ? x.outLotteryWon(o.ki) : x.outLotteryLost(o.tickets ?? 1);
      default: {
        if (o.game === 'crate') {
          const f = ALBUM_BY_ID.get(o.pick ?? '');
          return x.outAiCrate(f ? `${f.icon} ${f.name[lang]}` : (o.pick ?? ''));
        }
        return x.outAi(x.gameNames[o.game ?? ''] ?? game, o.stake, o.ki);
      }
    }
  };

  const stakeOf = (game: string) => stakes[game] ?? String(g.minBet);
  const setStake = (game: string) => (v: string) => setStakes((s) => ({ ...s, [game]: v }));
  const n = (game: string) => Number(stakeOf(game)) || 0;

  const act = async (body: Record<string, unknown>, done: (r: Record<string, unknown>) => string, confirm?: string) => {
    setMsg(null);
    if (busy || (confirm && !(await askConfirm(confirm)))) return;
    setBusy(true);
    try {
      const r = await api.post<Record<string, unknown>>('/session/act', { handle, ...body });
      const text = done(r);
      setMsg(text);
      if (r.game !== 'crate') setPopup(text);
      void load(handle);
    } catch (e) {
      const text = e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error;
      setMsg(text);
      setPopup(text);
      // A race closed or a lock changed meanwhile: show the current options.
      if (e instanceof ApiError && (e.code === 'race_closed' || e.code === 'bad_race' || e.code === 'locked')) {
        setRaceDay(0);
        void load(handle);
      }
    } finally {
      setBusy(false);
    }
  };
  const play = (body: Record<string, unknown>, confirm?: string) => act({ action: 'play', ...body }, outcome, confirm);
  const when = (at: number) => new Date(at).toLocaleString(lang, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  // "Tonight / Tomorrow / Day after" from the calendar day of the race in Rome, not from its place in the list:
  // after tonight's race the first one open is tomorrow's.
  const romeDay = (ms: number) => Date.parse(`${new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' })}T00:00:00Z`);
  const raceAhead = (at: number) => Math.max(0, Math.round((romeDay(at) - romeDay(now)) / 86_400_000));
  const raceLabel = (at: number) => x.raceDay(raceAhead(at), new Date(at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }));
  const outcome = (r: Record<string, unknown>): string => {
    switch (r.game) {
      case 'lottery':
        return x.ticketBought(Number(r.tickets));
      case 'race':
        return x.betPlacedFor(x.carps[String(r.pick)] ?? String(r.pick), raceLabel(Number(r.raceAt)));
      case 'crate': {
        setCrateWon({ species: String(r.species), isNew: Boolean(r.isNew) });
        const f = ALBUM_BY_ID.get(String(r.species));
        return x.crateGot(f ? `${f.icon} ${f.name[lang]}` : String(r.species), Boolean(r.isNew));
      }
      default: {
        // A draw at rock-paper-scissors gives the stake back (less the cut): not a win.
        const shown = r.game === 'rps' ? (x.rpsPick[String(r.shown) as keyof typeof x.rpsPick] ?? String(r.shown)) : String(r.shown);
        if (r.game === 'rps' && r.shown === r.pick) return x.youDraw(shown, Number(r.payout));
        return Number(r.payout) > 0 ? x.youWin(shown, Number(r.payout)) : x.youLose(shown);
      }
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

  const me = data?.me ?? null;
  // The time lock ended while the page was open (or in the background): ask the server, which also checks the tasks.
  const unlocksAt = me?.lock?.unlocksAt ?? null;
  const reloadedFor = useRef<number | null>(null);
  useEffect(() => {
    if (unlocksAt == null || now < unlocksAt || reloadedFor.current === unlocksAt) return;
    reloadedFor.current = unlocksAt;
    void load(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, unlocksAt]);
  const canPlay = Boolean(handle && me && !me.lock);
  const off = !canPlay || busy;
  const why = !canPlay && <span className="faint" style={{ fontSize: 12 }}>{handle ? x.lockedShort : x.signInShort}</span>;
  const races = data ? data.races ?? [data.race] : [];
  const shownRace = races[Math.min(raceDay, races.length - 1)];
  const poolTotal = shownRace ? Object.values(shownRace.pools).reduce((s, v) => s + v, 0) : 0;
  const rivals = me?.rivals ?? [];
  const rivalName = rivals.find((r) => r.handle === rival)?.name ?? rival;
  const duels = me?.duels ?? { incoming: [], outgoing: [] };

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

      <div className="stack" style={{ gap: 12, maxWidth: 720 }}>
        <div className="panel stack" style={{ padding: 12, gap: 4, fontSize: 14 }}>
          <b>👉 {x.howTitle}</b>
          <ol style={{ margin: '2px 0 0', paddingLeft: 20 }}>
            {x.how().map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <nav className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }} aria-label={x.title}>
            {Object.entries(x.jump).map(([id, label]) => (
              <a key={id} className="btn small" href={`#${id}`}>
                {label}
              </a>
            ))}
          </nav>
        </div>

        {!data && <p className="dim">{t.common.loading}</p>}
        {data && !handle && <p className="panel" style={{ padding: 10, margin: 0 }}>{x.signIn}</p>}
        {me?.lock && (
          <div className="panel stack" role="status" style={{ padding: 12, gap: 6, fontSize: 14, borderColor: '#e0a96d' }}>
            {me.lock.unlocksAt && me.lock.unlocksAt > now ? (
              <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span>⏳ {x.countdown}</span>
                <b style={{ fontSize: 26, fontVariantNumeric: 'tabular-nums' }}>{countdown(me.lock.unlocksAt - now)}</b>
                {me.lock.tasksLeft > 0 && <span>{x.countdownTasks(me.lock.tasksLeft)}</span>}
              </div>
            ) : (
              me.lock.tasksLeft > 0 && <b style={{ fontSize: 18 }}>⏳ {x.countdownOnlyTasks(me.lock.tasksLeft)}</b>
            )}
            <span>{x.lockedBig(me.lock.unlocksAt ? when(me.lock.unlocksAt) : null, me.lock.tasksLeft)}</span>
          </div>
        )}
        {me && !me.lock && <span style={{ fontSize: 14 }}>🎯 {x.todayLeft(me.staked, g.dailyCap)}</span>}
        {popup && !crateWon && (
          <Modal title={`⛩ ${x.resultTitle}`} onClose={() => setPopup(null)}>
            <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 12, padding: '8px 0' }}>
              <p style={{ margin: 0, fontSize: 17 }}>{popup}</p>
              <button className="btn primary" onClick={() => setPopup(null)}>
                {t.world.close}
              </button>
            </div>
          </Modal>
        )}
        {!popup && !crateWon && outcomes.length > 0 && (
          <Modal
            title={`⛩ ${x.outTitle}`}
            onClose={() => {
              markSeen(outcomes.map((o) => o.key));
              setOutcomes([]);
            }}
          >
            <ul className="stack" style={{ gap: 8, margin: 0, paddingLeft: 18 }}>
              {outcomes.slice(0, 10).map((o) => (
                <li key={o.key}>{outcomeLine(o)}</li>
              ))}
            </ul>
            {outcomes.length > 10 && <p className="faint">{x.outMore(outcomes.length - 10)}</p>}
            <button
              className="btn primary"
              style={{ alignSelf: 'center', marginTop: 8 }}
              onClick={() => {
                markSeen(outcomes.map((o) => o.key));
                setOutcomes([]);
              }}
            >
              {x.crateOk}
            </button>
          </Modal>
        )}
        {crateWon && (
          <Modal title={`📦 ${x.crateOpened}`} onClose={() => setCrateWon(null)}>
            {(() => {
              const f = ALBUM_BY_ID.get(crateWon.species);
              return (
                <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 8, padding: '8px 0' }}>
                  <span aria-hidden="true" style={{ fontSize: 64, lineHeight: 1 }}>{f?.icon ?? '🐟'}</span>
                  <b style={{ fontSize: 20 }}>{f?.name[lang] ?? crateWon.species}</b>
                  {f && <span className="faint">{x.crateTier[Math.min(f.tier, x.crateTier.length - 1)]}</span>}
                  {crateWon.isNew && <span className="ki">✨ {x.crateNew}</span>}
                  <span className="dim" style={{ fontSize: 13 }}>{x.crateWhere}</span>
                  <button className="btn primary" onClick={() => setCrateWon(null)}>
                    {x.crateOk}
                  </button>
                </div>
              );
            })()}
          </Modal>
        )}
        {msg && (
          <p className="panel" role="status" style={{ padding: 10, margin: 0 }}>
            {msg}
          </p>
        )}

        {duels.incoming.length > 0 && (
          <div className="panel stack" style={{ padding: 12, gap: 8, borderColor: '#e0a96d' }}>
            <b>{x.duelIncomingTitle}</b>
            {duels.incoming.map((d) => {
              const game = x.duelGames[d.game] ?? d.game;
              const answer = (pick: string | null) =>
                act({ action: 'duelAnswer', duel_id: d.id, accept: true, pick }, (r) =>
                  x.duelResult(String(r.result), showMoves(d.game, String(r.shown)), Number(r.payout), d.from.name),
                );
              return (
                <div key={d.id} className="stack" style={{ gap: 6, fontSize: 14 }}>
                  <span>{x.duelIncoming(d.from.name, game, d.stake, duration(d.expiresAt - now, lang))}</span>
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {d.game === 'rps' ? (
                      <>
                        <span>{x.duelAnswerWith}</span>
                        {RPS.map((p) => (
                          <button key={p} className="btn small primary" disabled={off} onClick={() => void answer(p)}>
                            {x.rpsPick[p]}
                          </button>
                        ))}
                      </>
                    ) : (
                      <button className="btn small primary" disabled={off} onClick={() => void answer(null)}>
                        {x.duelAcceptDice(d.stake)}
                      </button>
                    )}
                    <button className="btn small" disabled={busy} onClick={() => void act({ action: 'duelAnswer', duel_id: d.id, accept: false }, () => x.duelDeclined)}>
                      {x.duelDecline}
                    </button>
                  </div>
                </div>
              );
            })}
            {why}
          </div>
        )}

        {data && (
          <>
            <Section id="race" title={`🎏 ${x.race}`}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.raceAbout(g.raceHour, duration(data.race.at - now, lang), fmt(data.race.pot, lang))}
              </span>
              {races.length > 1 && (
                <div className="stack" style={{ gap: 4 }}>
                  <span style={{ fontSize: 13 }}>{x.raceAhead(races.length - 1)}</span>
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    {races.map((r, i) => (
                      <button key={r.at} className={`btn small${raceDay === i ? ' primary' : ''}`} onClick={() => setRaceDay(i)} aria-pressed={raceDay === i}>
                        {raceLabel(r.at)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {data.odds.race.carps.map((c) => {
                  const pool = shownRace?.pools[c] ?? 0;
                  const pays = pool > 0 ? Math.max(1, shownRace?.pot ?? 0) / pool : null;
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
              {me && me.race.length > 0 && (
                <span style={{ fontSize: 13 }}>
                  {x.myRace(me.race.map((r) => x.myRaceLine(x.carps[r.pick] ?? r.pick, r.stake, raceLabel(r.at ?? data.race.at))).join(' · '))}
                </span>
              )}
              <Stake value={stakeOf('race')} onChange={setStake('race')} label={x.stake} disabled={!canPlay} />
              <button
                className="btn primary"
                style={{ alignSelf: 'flex-start' }}
                disabled={off || n('race') < g.minBet}
                onClick={() =>
                  void play(
                    // The race the confirmation names (its time): if it closes while the box is open, the server refuses it
                    // instead of moving the bet to the next evening.
                    { game: 'race', pick: carp, stake: n('race'), day: raceDay, raceAt: shownRace?.at ?? data.race.at },
                    `${x.confirmBet(n('race'), x.carps[carp] ?? carp)} (${raceLabel(shownRace?.at ?? data.race.at)})`,
                  )
                }
              >
                {CARP_ICON[carp]} {x.bet} · {x.carps[carp] ?? carp} · {n('race')} Ki
              </button>
              {why}
            </Section>

            <Section id="duel" title={`⚔️ ${x.duelTitle}`}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.duelAbout(g.duelHours, g.houseCut * 100)}
              </span>
              {canPlay && rivals.length === 0 && <span className="faint">{x.duelNoRivals}</span>}
              <label className="row" style={{ gap: 6, alignItems: 'center', fontSize: 13, flexWrap: 'wrap' }}>
                {x.duelRival}
                <select className="input" style={{ width: 'auto', minWidth: 180 }} value={rival} disabled={!canPlay} onChange={(e) => setRival(e.target.value)}>
                  <option value="">{x.duelPickRival}</option>
                  {rival && !rivals.some((r) => r.handle === rival) && <option value={rival}>{rival}</option>}
                  {rivals.map((r) => (
                    <option key={r.handle} value={r.handle}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="row" style={{ gap: 6, alignItems: 'center', fontSize: 13, flexWrap: 'wrap' }}>
                {x.duelGame}
                {(['dice', 'rps'] as const).map((gm) => (
                  <button key={gm} className={`btn small${duelGame === gm ? ' primary' : ''}`} disabled={!canPlay} onClick={() => setDuelGame(gm)} aria-pressed={duelGame === gm}>
                    {x.duelGames[gm]}
                  </button>
                ))}
              </div>
              {duelGame === 'rps' && (
                <div className="row" style={{ gap: 6, alignItems: 'center', fontSize: 13, flexWrap: 'wrap' }}>
                  {x.duelYourPick}
                  {RPS.map((p) => (
                    <button key={p} className={`btn small${duelPick === p ? ' primary' : ''}`} disabled={!canPlay} onClick={() => setDuelPick(p)} aria-pressed={duelPick === p}>
                      {x.rpsPick[p]}
                    </button>
                  ))}
                </div>
              )}
              <Stake value={stakeOf('duel')} onChange={setStake('duel')} label={x.stake} disabled={!canPlay} />
              <button
                className="btn primary"
                style={{ alignSelf: 'flex-start' }}
                disabled={off || !rival || n('duel') < g.minBet}
                onClick={() =>
                  void act(
                    { action: 'duel', to: rival, game: duelGame, stake: n('duel'), pick: duelGame === 'rps' ? duelPick : undefined },
                    () => x.duelSent(rivalName),
                    x.duelConfirm(rivalName, x.duelGames[duelGame] ?? duelGame, n('duel')),
                  )
                }
              >
                {x.duelSend}
              </button>
              {why}
              {duels.outgoing.length > 0 && (
                <div className="stack" style={{ gap: 4, fontSize: 13 }}>
                  <b>{x.duelOutgoingTitle}</b>
                  {duels.outgoing.map((d) => (
                    <div key={d.id} className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>
                        {x.duelOutgoing(d.to.name, x.duelGames[d.game] ?? d.game, d.stake, duration(d.expiresAt - now, lang))}
                        {d.pick ? ` · ${RPS_ICON[d.pick] ?? ''}` : ''}
                      </span>
                      <button className="btn small" disabled={busy} onClick={() => void act({ action: 'duelCancel', duel_id: d.id }, () => x.duelCancelled)}>
                        {x.duelCancel}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section id="rps" title={`🦊 ${x.rps}`}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.rpsAbout(pct(data.odds.rps.win), pct(data.odds.rps.draw), data.odds.rps.pays.toFixed(2), data.odds.rps.drawPays.toFixed(2))}
              </span>
              <Stake value={stakeOf('rps')} onChange={setStake('rps')} label={x.stake} disabled={!canPlay} />
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {RPS.map((p) => (
                  <button key={p} className="btn small primary" disabled={off || n('rps') < g.minBet} onClick={() => void play({ game: 'rps', pick: p, stake: n('rps') })}>
                    {x.rpsPick[p]}
                  </button>
                ))}
              </div>
              {why}
            </Section>

            <Section id="dice" title={`🎲 ${x.dice}`}>
              <span className="faint" style={{ fontSize: 13 }}>
                {data.odds.dice.open ? x.diceAbout(pct(data.odds.dice.win), data.odds.dice.pays.toFixed(2)) : x.diceClosed}
              </span>
              {data.odds.dice.open && (
                <>
                  <Stake value={stakeOf('dice')} onChange={setStake('dice')} label={x.stake} disabled={!canPlay} />
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn small primary" disabled={off || n('dice') < g.minBet} onClick={() => void play({ game: 'dice', pick: 'low', stake: n('dice') })}>
                      {x.low}
                    </button>
                    <button className="btn small primary" disabled={off || n('dice') < g.minBet} onClick={() => void play({ game: 'dice', pick: 'high', stake: n('dice') })}>
                      {x.high}
                    </button>
                  </div>
                  {why}
                </>
              )}
            </Section>

            <Section id="lottery" title={`🎟 ${x.lottery}`}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.lotteryAbout(g.lotteryTicket, duration(data.lottery.at - now, lang), g.lotteryTaxShare * 100, g.lotteryMaxTickets)}
              </span>
              <span style={{ fontSize: 13 }}>{x.lotteryNow(fmt(data.lottery.pot, lang), data.lottery.tickets, me?.tickets ?? 0)}</span>
              {data.lottery.tickets > 0 && me && me.tickets > 0 && <span className="faint" style={{ fontSize: 12 }}>{x.lotteryChance(pct(me.tickets / data.lottery.tickets))}</span>}
              <button
                className="btn small primary"
                style={{ alignSelf: 'flex-start' }}
                disabled={off || (me?.tickets ?? 0) >= g.lotteryMaxTickets}
                onClick={() => void play({ game: 'lottery', tickets: 1 }, x.confirmTicket(g.lotteryTicket))}
              >
                {x.buyTicket(g.lotteryTicket)}
              </button>
              {why}
            </Section>

            <Section id="crate" title={`📦 ${x.crate}`}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.crateAbout(g.crateKi, data.odds.crate.tiers.map(pct).join(' / '))}
              </span>
              <button className="btn small primary" style={{ alignSelf: 'flex-start' }} disabled={off} onClick={() => void play({ game: 'crate' }, x.confirmCrate(g.crateKi))}>
                {x.openCrate(g.crateKi)}
              </button>
              {why}
            </Section>

            {handle && me && (
              <Section id="ai" title={`🤖 ${x.aiTitle}`}>
                <span className="faint" style={{ fontSize: 13 }}>{x.aiAbout}</span>
                <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
                  {x.aiLabel}
                  <select className="input" style={{ width: 'auto' }} value={me.aiCap} onChange={(e) => void setAi(Number(e.target.value))}>
                    {[0, 50, 100, 200, g.aiCapMax].map((c) => (
                      <option key={c} value={c}>
                        {c === 0 ? x.aiNever : x.aiUpTo(c)}
                      </option>
                    ))}
                  </select>
                </label>
                {me.aiCap > 0 && <span className="faint" style={{ fontSize: 13 }}>{x.aiToday(me.aiStaked, me.aiCap)}</span>}
              </Section>
            )}

            <div className="panel stack" style={{ padding: 12, gap: 4, fontSize: 13 }}>
              <b>📜 {x.history}</b>
              {data.results.length === 0 && data.recent.length === 0 && <span className="faint">{x.noHistory}</span>}
              {data.results.map((r, i) => (
                <span key={`r${i}`}>
                  {r.game === 'duel'
                    ? x.duelLine(
                        r.from?.name ?? '',
                        r.to?.name ?? '',
                        x.duelGames[r.kind ?? ''] ?? r.kind ?? '',
                        showMoves(r.kind ?? '', r.shown ?? ''),
                        r.winner ? (r.winner === r.from?.handle ? r.from?.name : r.to?.name) ?? null : null,
                        r.ki ?? 0,
                      )
                    : r.game === 'race'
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

            <div className="panel stack" style={{ padding: 12, gap: 4, fontSize: 13 }}>
              <b>🛡 {x.rulesTitle}</b>
              {x.rules().map((r) => (
                <span key={r}>· {r}</span>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
