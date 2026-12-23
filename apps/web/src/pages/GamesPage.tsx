import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ALBUM_BY_ID, RULES } from '@towncoded/shared';
import { api, ApiError, type SessionInfo } from '../api';
import { duration, fmt, useLang, type Lang } from '../i18n';
import { askConfirm } from '../components/ConfirmHost';
import { GameIcon, type GameIconName } from '../components/GameIcon';
import { Modal } from '../components/Modal';
import { Hint } from '../components/Hint';
import { CARP_ICON, RPS_ICON, markSeen, showMoves, type Outcome } from '../components/gameOutcomes';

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
    from?: Named & { total?: number };
    to?: Named & { total?: number };
    ki?: number;
  }[];
  recent: { game: string; handle: string; name: string; stake: number; payout: number; pick: string; at: number }[];
  board?: { players: number; bets: number; staked: number; won: number; rows: BoardRow[]; me: BoardRow | null };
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
    attacks?: { aimed: number; random: number };
    attackTargets?: Named[];
    bj?: { tables: BjTable[]; open: BjTable[] };
    outcomes?: Outcome[];
  } | null;
}

interface BjTable {
  id: number;
  status: string;
  stake: number;
  invited: boolean;
  from: Named | null;
  to: Named | null;
  you: 'dealer' | 'player' | null;
  dealer: { cards: number[]; hidden: number; total: number };
  player: { cards: number[]; total: number };
  yourTurn: boolean;
  turnAt: number;
  expiresAt: number;
  outcome: 'won' | 'lost' | 'draw' | null;
  ki: number | null;
}

const shrineIcons: Record<string, GameIconName> = {
  attack: 'attack', race: 'carps', duel: 'duel', rps: 'fox', dice: 'dice', lottery: 'lotto', crate: 'crate', ai: 'robot',
};

/** Render the deck's shared card IDs directly, with a localized label for readers. */
function Hand({ cards, hidden = 0, total, label }: { cards: number[]; hidden?: number; total: number; label: string }) {
  const { t } = useLang();
  return (
    <div className="bj-hand">
      <b className="bj-hand-label">{label}</b>
      <div className="bj-cards">
        {cards.map((c) => (
          <img key={c} className="bj-card" width={68} height={96} src={`/assets/carte/${c}.svg`} alt={t.spend.cardName(c)} />
        ))}
        {Array.from({ length: hidden }, (_, i) => (
          <img key={`back-${i}`} className="bj-card" width={68} height={96} src="/assets/carte/dorso.svg" alt={t.spend.cardBack} />
        ))}
        {cards.length > 0 && <b className="bj-total" aria-label={t.spend.bjTotal(total)}>{total}</b>}
      </div>
    </div>
  );
}

interface BoardRow {
  place: number;
  handle: string;
  name: string;
  bets: number;
  wins: number;
  staked: number;
  won: number;
  net: number;
  best: number;
  mine: boolean;
}
const BOARD_SORTS = ['net', 'bets', 'staked', 'best'] as const;
type BoardSort = (typeof BOARD_SORTS)[number];
const signed = (n: number, lang: Lang) => `${n > 0 ? '+' : ''}${fmt(n, lang)}`;

/** Every player's lifetime totals in the shrine games, sortable; the viewer's row is highlighted (and shown if off the list). */
function GamblersBoard({ board, x, lang, cut }: { board: NonNullable<Games['board']>; x: ReturnType<typeof useLang>['t']['games']; lang: Lang; cut: string }) {
  const [sort, setSort] = useState<BoardSort>('net');
  const rows = [...board.rows].sort((a, b) => b[sort] - a[sort] || a.place - b.place);
  const c = x.boardCols;
  const cell = { padding: '4px 6px', textAlign: 'right' as const, whiteSpace: 'nowrap' as const };
  return (
    <div className="panel stack" style={{ padding: 12, gap: 8, fontSize: 13 }} id="board">
      <b><GameIcon name="trophy"/> {x.boardTitle}</b>
      <span className="faint">{x.boardIntro(board.players, board.bets, fmt(board.staked, lang), fmt(board.won, lang), cut)}</span>
      {board.rows.length === 0 ? (
        <span className="faint">{x.noHistory}</span>
      ) : (
        <>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {BOARD_SORTS.map((k) => (
              <button key={k} className={`btn small${sort === k ? ' primary' : ''}`} aria-pressed={sort === k} onClick={() => setSort(k)}>
                {x.boardSort[k]}
              </button>
            ))}
          </div>
          {board.me && <span>⭐ {x.boardYou(board.me.place)}</span>}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead>
                <tr className="faint">
                  <th style={{ ...cell, textAlign: 'left' }}>#</th>
                  <th style={{ ...cell, textAlign: 'left' }}>{c.player}</th>
                  <th style={cell}>{c.net}</th>
                  <th style={cell}>{c.bets}</th>
                  <th style={cell}>{c.wins}</th>
                  <th style={cell}>{c.staked}</th>
                  <th style={cell}>{c.won}</th>
                  <th style={cell}>{c.best}</th>
                </tr>
              </thead>
              <tbody>
                {[...rows, ...(board.me && !rows.some((r) => r.mine) ? [board.me] : [])].map((r) => (
                  <tr key={r.handle} style={r.mine ? { background: 'var(--accent-soft, rgba(255, 200, 0, 0.15))', fontWeight: 600 } : undefined}>
                    <td style={{ ...cell, textAlign: 'left' }}>{r.place}</td>
                    <td style={{ ...cell, textAlign: 'left' }}>
                      <a href={`/a/${r.handle}`}>{r.name}</a>
                    </td>
                    <td style={{ ...cell, color: r.net > 0 ? 'var(--good, #2a8a3a)' : r.net < 0 ? 'var(--bad, #c0392b)' : undefined }}>{signed(r.net, lang)}</td>
                    <td style={cell}>{fmt(r.bets, lang)}</td>
                    <td style={cell}>{fmt(r.wins, lang)}</td>
                    <td style={cell}>{fmt(r.staked, lang)}</td>
                    <td style={cell}>{fmt(r.won, lang)}</td>
                    <td style={cell}>{r.best > 0 ? `+${fmt(r.best, lang)}` : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {board.players > board.rows.length && <span className="faint">{x.boardMore(board.players - board.rows.length)}</span>}
        </>
      )}
    </div>
  );
}

const RPS = ['rock', 'paper', 'scissors'] as const;
const QUICK = [10, 20, 50, 100];
const pct = (p: number) => `${Math.round(p * 1000) / 10}%`;
/** A ticking countdown: "2g 03:14:05" / "2d 03:14:05" style, days only when there are any. */
const countdown = (ms: number, lang: Lang) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86_400);
  const two = (v: number) => String(v).padStart(2, '0');
  const hms = `${two(Math.floor((sec % 86_400) / 3600))}:${two(Math.floor((sec % 3600) / 60))}:${two(sec % 60)}`;
  return d > 0 ? `${d}${lang === 'it' ? 'g' : 'd'} ${hms}` : hms;
};
/** One stake per game: quick buttons and a number field (the minimum is the rules' minimum bet). */
function Stake({ value, onChange, label, disabled, left }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean; /** What can still be staked today. */ left?: number }) {
  const { t } = useLang();
  const min = RULES.games.minBet;
  // Said here, before the button: it does not answer to a stake too small, and one too large comes back refused.
  const why = disabled || left == null ? '' : left < min ? t.games.stakeDone : Number(value) < min ? t.games.stakeMin(min) : Number(value) > left ? t.games.stakeMax(left) : '';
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
      {why && <small role="status" style={{ flexBasis: '100%' }}>{why}</small>}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="panel stack shrine-game">
      <h2 className="shrine-section-heading">
        {(id === 'bj' || shrineIcons[id]) && <GameIcon name={id === 'bj' ? 'blackjack' : shrineIcons[id]!} />}
        {title}
      </h2>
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
  const [stakes, setStakes] = useState<Record<string, string>>({});
  const [carp, setCarp] = useState<string>(g.raceCarps[0]);
  const [raceDay, setRaceDay] = useState(0);
  const [rival, setRival] = useState(() => new URLSearchParams(location.search).get('vs') ?? '');
  const [duelGame, setDuelGame] = useState<'dice' | 'rps'>('dice');
  const [duelPick, setDuelPick] = useState<string>('rock');
  const [bjTo, setBjTo] = useState('');
  const [attackTarget, setAttackTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const load = (h: string | null) =>
    api
      .get<Games>(h ? `/session/games/${h}` : '/games')
      .then((d) => {
        setData(d);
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
  // A challenge arrived or was answered elsewhere (the floating ⚔️ button, another tab): show the current lists, so a
  // stale challenge never stays on the page and answers with "already over".
  useEffect(() => {
    if (!handle) return;
    const again = () => void load(handle);
    window.addEventListener('tc-notice', again);
    window.addEventListener('tc-games', again);
    return () => {
      window.removeEventListener('tc-notice', again);
      window.removeEventListener('tc-games', again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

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
      // Reloads this page and the floating challenge button (an answered challenge must leave it at once).
      window.dispatchEvent(new Event('tc-games'));
    } catch (e) {
      const text = e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error;
      setMsg(text);
      setPopup(text);
      // A race closed or a lock changed meanwhile: show the current options.
      if (e instanceof ApiError && (e.code === 'race_closed' || e.code === 'bad_race' || e.code === 'games_locked')) {
        setRaceDay(0);
        void load(handle);
      }
    } finally {
      setBusy(false);
    }
  };
  const play = (body: Record<string, unknown>, confirm?: string) => act({ action: 'play', ...body }, outcome, confirm);
  const attackText = (r: Record<string, unknown>) => {
    const target = (r.target as Named | undefined)?.name ?? '';
    return r.hit ? x.attackHit(target, fmt(Number(r.stolen), lang)) : x.attackMiss(target);
  };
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
  const bj = me?.bj ?? { tables: [], open: [] };
  const sp = t.spend;
  /** What a blackjack step says: the result when the hand ended, else the table's state. */
  const bjText = (r: Record<string, unknown>) => {
    const tb = r.table as BjTable | undefined;
    if (!tb) return '✓';
    if (tb.status === 'done' && tb.outcome) {
      markSeen([`bj:${tb.id}`]);
      return tb.outcome === 'won' ? sp.bjWon(tb.ki ?? 0) : tb.outcome === 'draw' ? sp.bjDraw(tb.ki ?? 0) : sp.bjLost;
    }
    return `🃏 ${tb.you === 'dealer' ? sp.bjTotal(tb.dealer.total) : sp.bjTotal(tb.player.total)} · ${tb.yourTurn ? sp.bjWaitingYou : (sp.bjStatus[tb.status] ?? tb.status)}`;
  };

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1 className="shrine-title"><GameIcon name="shrine" /> {x.title}</h1>
          <p className="dim" style={{ margin: '6px 0 0', maxWidth: 720 }}>
            {x.intro}
          </p>
        </div>
      </div>

      <div className="stack" style={{ gap: 12 }}>
        <div className="panel stack shrine-rules">
          <b><GameIcon name="rules" /> {x.howTitle}</b>
          <ol style={{ margin: '2px 0 0', paddingLeft: 20 }}>
            {x.how().map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <nav className="shrine-shortcuts" aria-label={x.title}>
            {Object.entries(x.jump).map(([id, label]) => (
              <a key={id} className="btn small" href={`#${id}`}>
                {shrineIcons[id] && <GameIcon name={shrineIcons[id]} />}
                {shrineIcons[id] ? label.slice(label.indexOf(' ') + 1) : label}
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
                <b style={{ fontSize: 26, fontVariantNumeric: 'tabular-nums' }}>{countdown(me.lock.unlocksAt - now, lang)}</b>
                {me.lock.tasksLeft > 0 && <span>{x.countdownTasks(me.lock.tasksLeft)}</span>}
              </div>
            ) : (
              me.lock.tasksLeft > 0 && <b style={{ fontSize: 18 }}>⏳ {x.countdownOnlyTasks(me.lock.tasksLeft)}</b>
            )}
            <span>{x.lockedBig(me.lock.unlocksAt ? when(me.lock.unlocksAt) : null, me.lock.tasksLeft)}</span>
          </div>
        )}
        {me && !me.lock && (
          <span style={{ fontSize: 14 }}>
            <GameIcon name="target"/> {x.todayLeft(me.staked, g.dailyCap)}
            <Hint text={t.hintsUi.games} />
          </span>
        )}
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
        {crateWon && (
          <Modal title={x.crateOpened} onClose={() => setCrateWon(null)}>
            {(() => {
              const f = ALBUM_BY_ID.get(crateWon.species);
              return (
                <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 8, padding: '8px 0' }}>
                  <span aria-hidden="true" style={{ fontSize: 64, lineHeight: 1 }}>{f?.icon ?? '🐟'}</span>
                  <b style={{ fontSize: 20 }}>{f?.name[lang] ?? crateWon.species}</b>
                  {f && <span className="faint">{x.crateTier[Math.min(f.tier, x.crateTier.length - 1)]}</span>}
                  {crateWon.isNew && <span className="ki"><GameIcon name="glow"/> {x.crateNew}</span>}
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
            {/* Two columns on a desktop; on a phone they follow each other in this same order. */}
            <div className="shrine-cols">
            <div className="stack">
            <Section id="race" title={x.race}>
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
              <Stake value={stakeOf('race')} onChange={setStake('race')} label={x.stake} disabled={!canPlay} left={me?.left} />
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

            <Section id="duel" title={x.duelTitle}>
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
              <Stake value={stakeOf('duel')} onChange={setStake('duel')} label={x.stake} disabled={!canPlay} left={me?.left} />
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

            <Section id="bj" title={sp.bjTitle}>
              <span className="faint" style={{ fontSize: 13 }}>{sp.bjIntro(pct(g.houseCut), g.bjTurnMinutes, g.bjHours)}</span>
              <label className="row" style={{ gap: 6, alignItems: 'center', fontSize: 13, flexWrap: 'wrap' }}>
                {sp.bjInvite}
                <select className="input" style={{ width: 'auto', minWidth: 180 }} value={bjTo} disabled={!canPlay} onChange={(e) => setBjTo(e.target.value)}>
                  <option value="">{sp.bjAnyone}</option>
                  {rivals.map((r) => (
                    <option key={r.handle} value={r.handle}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <Stake value={stakeOf('bj')} onChange={setStake('bj')} label={x.stake} disabled={!canPlay} left={me?.left} />
              <button
                className="btn primary"
                style={{ alignSelf: 'flex-start' }}
                disabled={off || n('bj') < g.minBet}
                onClick={() => void act({ action: 'bj', step: 'create', to: bjTo || undefined, stake: n('bj') }, bjText)}
              >
                {sp.bjOpen(n('bj'))}
              </button>
              {why}
              {bj.tables.length > 0 && (
                <div className="stack" style={{ gap: 8 }}>
                  <b style={{ fontSize: 13 }}>{sp.bjYourTables}</b>
                  {bj.tables.map((tb) => {
                    const other = tb.you === 'dealer' ? tb.to : tb.from;
                    const invitedMe = tb.status === 'open' && tb.you === 'player';
                    return (
                      <div key={tb.id} className="panel stack" style={{ padding: 10, gap: 6, ...(tb.yourTurn || invitedMe ? { outline: '2px solid var(--accent, #e0a100)' } : {}) }}>
                        <span style={{ fontSize: 13 }}>
                          {invitedMe ? sp.bjInvitedBy(tb.from?.name ?? '', tb.stake) : `${other?.name ?? sp.bjAnyone} · ${fmt(tb.stake, lang)} Ki · `}
                          {!invitedMe && <b>{tb.yourTurn ? sp.bjWaitingYou : (sp.bjStatus[tb.status] ?? tb.status)}</b>}
                          {tb.status === 'open' && !invitedMe && ` · ${duration(tb.expiresAt - now, lang)}`}
                        </span>
                        <div className="bj-felt">
                          <Hand cards={tb.dealer.cards} hidden={tb.dealer.hidden} total={tb.dealer.total} label={tb.you === 'dealer' ? sp.bjYou : sp.bjDealer(tb.from?.name ?? '')} />
                          {(tb.player.cards.length > 0 || tb.you === 'player') && (
                            <Hand cards={tb.player.cards} total={tb.player.total} label={tb.you === 'player' ? sp.bjYou : (tb.to?.name ?? '')} />
                          )}
                        </div>
                        {tb.status === 'done' && tb.outcome && (
                          <b>{tb.outcome === 'won' ? sp.bjWon(tb.ki ?? 0) : tb.outcome === 'draw' ? sp.bjDraw(tb.ki ?? 0) : sp.bjLost}</b>
                        )}
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          {tb.yourTurn && (
                            <>
                              <button className="btn primary bj-action" disabled={busy} onClick={() => void act({ action: 'bj', step: 'hit', table_id: tb.id }, bjText)}>
                                {sp.bjHit}
                              </button>
                              <button className="btn bj-action" disabled={busy} onClick={() => void act({ action: 'bj', step: 'stand', table_id: tb.id }, bjText)}>
                                {sp.bjStand}
                              </button>
                            </>
                          )}
                          {invitedMe && (
                            <>
                              <button
                                className="btn small primary"
                                disabled={off}
                                onClick={() => void act({ action: 'bj', step: 'join', table_id: tb.id }, bjText, x.duelConfirm(tb.from?.name ?? '', sp.bjTitle, tb.stake))}
                              >
                                {sp.bjJoin(tb.stake)}
                              </button>
                              <button className="btn small" disabled={busy} onClick={() => void act({ action: 'bj', step: 'decline', table_id: tb.id }, (r) => sp.bjDeclined(Number(r.fee ?? 0)), sp.bjDeclineConfirm(tb.from?.name ?? '', Math.ceil(tb.stake * g.bjSnubFee)))}>
                                {sp.bjDecline}
                              </button>
                            </>
                          )}
                          {tb.you === 'dealer' && (tb.status === 'dealing' || tb.status === 'open') && (
                            <button className="btn small" disabled={busy} onClick={() => void act({ action: 'bj', step: 'cancel', table_id: tb.id }, () => sp.bjCancelled(tb.stake), sp.bjCancelConfirm(tb.stake))}>
                              {sp.bjCancel}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="stack" style={{ gap: 6 }}>
                <b style={{ fontSize: 13 }}>{sp.bjOpenTables}</b>
                {bj.open.length === 0 && <span className="faint" style={{ fontSize: 13 }}>{sp.bjNoOpen}</span>}
                {bj.open.map((tb) => (
                  <div key={tb.id} className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div className="bj-felt"><Hand cards={tb.dealer.cards} hidden={tb.dealer.hidden} total={tb.dealer.total} label={sp.bjDealer(tb.from?.name ?? '')} /></div>
                    <button
                      className="btn small primary"
                      disabled={off}
                      onClick={() => void act({ action: 'bj', step: 'join', table_id: tb.id }, bjText, x.duelConfirm(tb.from?.name ?? '', sp.bjTitle, tb.stake))}
                    >
                      {sp.bjJoin(tb.stake)}
                    </button>
                  </div>
                ))}
              </div>
            </Section>

            </div>
            <div className="stack">
            <Section id="rps" title={x.rps}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.rpsAbout(pct(data.odds.rps.win), pct(data.odds.rps.draw), data.odds.rps.pays.toFixed(2), data.odds.rps.drawPays.toFixed(2))}
              </span>
              <Stake value={stakeOf('rps')} onChange={setStake('rps')} label={x.stake} disabled={!canPlay} left={me?.left} />
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {RPS.map((p) => (
                  <button key={p} className="btn small primary" disabled={off || n('rps') < g.minBet} onClick={() => void play({ game: 'rps', pick: p, stake: n('rps') })}>
                    {x.rpsPick[p]}
                  </button>
                ))}
              </div>
              {why}
            </Section>

            <Section id="dice" title={x.dice}>
              <span className="faint" style={{ fontSize: 13 }}>
                {data.odds.dice.open ? x.diceAbout(pct(data.odds.dice.win), data.odds.dice.pays.toFixed(2)) : x.diceClosed}
              </span>
              {data.odds.dice.open && (
                <>
                  <Stake value={stakeOf('dice')} onChange={setStake('dice')} label={x.stake} disabled={!canPlay} left={me?.left} />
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

            <Section id="attack" title={x.attackTitle}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.attackAbout(g.attack.aimed, g.attack.random, Math.round(g.houseCut * 100))}
              </span>
              {me?.attacks && <span style={{ fontSize: 13 }}>{x.attackLeft(me.attacks.aimed, me.attacks.random)}</span>}
              <div className="shrine-attack-actions">
                <select className="input" value={attackTarget} disabled={off} onChange={(e) => setAttackTarget(e.target.value)} aria-label={x.attackPick}>
                  <option value="">{x.attackPick}</option>
                  {(me?.attackTargets ?? []).map((r) => (
                    <option key={r.handle} value={r.handle}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <button
                  className="btn small primary"
                  disabled={off || !attackTarget || (me?.attacks?.aimed ?? 0) <= 0}
                  onClick={() => {
                    const name = me?.attackTargets?.find((r) => r.handle === attackTarget)?.name ?? attackTarget;
                    void act({ action: 'attack', kind: 'aimed', target: attackTarget }, attackText, x.attackConfirmAimed(name, g.attack.aimed.cost, pct(g.attack.aimed.chance), fmt(g.attack.aimed.max, lang)));
                  }}
                >
                  <GameIcon name="target" /> {x.attackAimed(g.attack.aimed.cost)}
                </button>
              </div>
              <button
                className="btn small"
                style={{ alignSelf: 'flex-start' }}
                disabled={off || (me?.attacks?.random ?? 0) <= 0}
                onClick={() => void act({ action: 'attack', kind: 'random' }, attackText, x.attackConfirmRandom(g.attack.random.cost, pct(g.attack.random.chance), fmt(g.attack.random.max, lang)))}
              >
                <GameIcon name="dice" /> {x.attackRandom(g.attack.random.cost)}
              </button>
              {why}
            </Section>

            <Section id="lottery" title={x.lottery}>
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

            <Section id="crate" title={x.crate}>
              <span className="faint" style={{ fontSize: 13 }}>
                {x.crateAbout(g.crateKi, data.odds.crate.tiers.map(pct).join(' / '))}
              </span>
              <button className="btn small primary" style={{ alignSelf: 'flex-start' }} disabled={off} onClick={() => void play({ game: 'crate' }, x.confirmCrate(g.crateKi))}>
                {x.openCrate(g.crateKi)}
              </button>
              {why}
            </Section>

            {handle && me && (
              <Section id="ai" title={x.aiTitle}>
                <span className="faint" style={{ fontSize: 13 }}>{x.aiAbout}</span>
                <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
                  {x.aiLabel}
                  <select className="input" style={{ width: 'auto' }} value={me.aiCap} onChange={(e) => void setAi(Number(e.target.value))}>
                    {[...new Set([0, 50, 100, 200, 500, g.aiCapMax])].map((c) => (
                      <option key={c} value={c}>
                        {c === 0 ? x.aiNever : x.aiUpTo(c)}
                      </option>
                    ))}
                  </select>
                </label>
                {me.aiCap > 0 && <span className="faint" style={{ fontSize: 13 }}>{x.aiToday(me.aiStaked, me.aiCap)}</span>}
              </Section>
            )}

            </div>
            </div>

            {data.board && <GamblersBoard board={data.board} x={x} lang={lang} cut={pct(g.houseCut)} />}

            <div className="shrine-cols">
            <div className="panel stack" style={{ padding: 12, gap: 4, fontSize: 13 }}>
              <b><GameIcon name="rules"/> {x.history}</b>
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
                    : r.game === 'bj'
                      ? sp.bjResultLine(
                          r.from?.name ?? '',
                          r.from?.total ?? 0,
                          r.to?.name ?? '',
                          r.to?.total ?? 0,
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
            </div>
          </>
        )}
      </div>
    </div>
  );
}
