import { WalkSign } from './WalkSign';
import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { Modal } from './Modal';
import { usePlaying } from '../playing';
import { sessionDaily } from '../signedIn';
import { markSeen, outcomeText, RPS_ICON, seenOutcomes, showMoves, type Outcome } from './gameOutcomes';

interface Incoming {
  id: number;
  handle: string;
  spirit: string;
  game: string;
  stake: number;
  from: { handle: string; name: string };
  expiresAt: number;
}

/** A blackjack table open to anyone, dealt by another player. */
interface BjOpen {
  id: number;
  stake: number;
  from: string;
  handle: string;
  spirit: string;
  expiresAt: number;
}

/** A blackjack table waiting for this human: an invitation, or their turn in a hand. */
interface BjWaiting {
  id: number;
  stake: number;
  from: { handle: string; name: string } | null;
  status: string;
  handle: string;
  spirit: string;
}

/** This week's lottery for the daily invitation. */
interface LotteryNudge {
  handle: string;
  at: number;
  pot: number;
  tickets: number;
  max: number;
  ticket: number;
}

const romeToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const NUDGE_KEY = 'tc-lottery-nudge';
const CLOSED_KEY = 'tc-float-closed';
function closedFloats(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * On every page for signed-in humans: a floating button that bobs while challenges wait for an answer (open it,
 * accept or decline right there), and a popup with how bets ended (challenges, races, lottery, the AI's plays),
 * each shown once. It loads on page load, when the tab comes back, and when the live socket says a notice arrived.
 */
export function GameAlerts({ island = false }: { island?: boolean }) {
  const { t, lang } = useLang();
  const x = t.games;
  const playing = usePlaying();
  const [incoming, setIncoming] = useState<Incoming[]>([]);
  const [bj, setBj] = useState<BjWaiting[]>([]);
  const [bjOpen, setBjOpen] = useState<BjOpen[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lottery, setLottery] = useState<LotteryNudge | null>(null);
  const [nudge, setNudge] = useState(false);
  const [nudgeDone, setNudgeDone] = useState<string | null>(null);
  const [closed, setClosed] = useState<string[]>(closedFloats);

  // The shared sign-in probe first (cached for the page): visitors who are not signed in never ask for alerts.
  const load = () =>
    sessionDaily()
      .then((s) =>
        s.signedIn === false
          ? null
          : api.get<{ incoming: Incoming[]; bj?: BjWaiting[]; bjOpen?: BjOpen[]; outcomes: Outcome[]; lottery?: LotteryNudge | null }>('/session/game-alerts'),
      )
      .then((r) => {
        if (!r) return;
        setIncoming(r.incoming ?? []);
        setBj(r.bj ?? []);
        setBjOpen(r.bjOpen ?? []);
        setLottery(r.lottery ?? null);
        const seen = new Set(seenOutcomes());
        setOutcomes((r.outcomes ?? []).filter((o) => !seen.has(o.key)));
      })
      .catch(() => undefined); // signed out or offline: nothing to show

  useEffect(() => {
    void load();
    const again = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('tc-session', again);
    window.addEventListener('tc-notice', again);
    window.addEventListener('tc-games', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.removeEventListener('tc-session', again);
      window.removeEventListener('tc-notice', again);
      window.removeEventListener('tc-games', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, []);

  const answer = async (d: Incoming, accept: boolean, pick: string | null) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.post<Record<string, unknown>>('/session/act', { handle: d.handle, action: 'duelAnswer', duel_id: d.id, accept, pick });
      setResult(accept ? `⚔️ ${x.duelResult(String(r.result), showMoves(d.game, String(r.shown)), Number(r.payout), d.from.name)}` : x.duelDeclined);
    } catch (e) {
      setResult(e instanceof ApiError ? (t.tradeErrors[e.code] ?? e.message) : t.common.error);
    } finally {
      setBusy(false);
      // Reloads this button and the games page if it is open (its list of challenges).
      window.dispatchEvent(new Event('tc-games'));
    }
  };
  // Once a day (Rome), invite the player to the lottery: a few seconds after the page opens, and only when no other
  // dialog is on screen (the daily gift comes first) and the player is not on foot: it would cover a run or a duel.
  useEffect(() => {
    if (playing || !lottery || lottery.tickets >= lottery.max || localStorage.getItem(NUDGE_KEY) === romeToday()) return;
    const id = setInterval(() => {
      if (document.querySelector('.modal-backdrop')) return;
      clearInterval(id);
      if (localStorage.getItem(NUDGE_KEY) === romeToday()) return;
      localStorage.setItem(NUDGE_KEY, romeToday());
      setNudge(true);
    }, 5000);
    return () => clearInterval(id);
  }, [lottery, playing]);
  const buyTicket = async () => {
    if (!lottery || busy) return;
    setBusy(true);
    try {
      const r = await api.post<{ tickets: number }>('/session/act', { handle: lottery.handle, action: 'play', game: 'lottery', tickets: 1 });
      setNudgeDone(x.lotteryNudgeDone(Number(r.tickets)));
      window.dispatchEvent(new Event('tc-games'));
    } catch (e) {
      setNudgeDone(e instanceof ApiError ? (t.tradeErrors[e.code] ?? e.message) : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  // Invitations float around the island page until the player closes them (remembered on this browser).
  const closeFloat = (key: string) => {
    const next = [...closed, key].slice(-200);
    setClosed(next);
    localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
  };
  const floats = island
    ? [
        ...bj.filter((b) => b.status === 'open').map((b) => ({ key: `bj:${b.id}`, text: x.floatBj(b.from?.name ?? '', b.stake), href: '/games#bj' })),
        ...bjOpen.map((b) => ({ key: `bjo:${b.id}`, text: x.floatBjOpen(b.from, b.stake), href: '/games#bj' })),
        ...incoming.map((d) => ({ key: `duel:${d.id}`, text: x.floatDuel(d.from.name, d.stake), href: null as string | null })),
      ].filter((f) => !closed.includes(f.key)).slice(0, 4)
    : [];

  const closeOutcomes = () => {
    markSeen(outcomes.map((o) => o.key));
    setOutcomes([]);
  };

  return (
    <>
      {floats.length > 0 && (
        <div className="float-invites">
          {floats.map((f, i) => (
            <div key={f.key} className={`float-invite float-invite-${i}`} role="status">
              <span>{f.text}</span>
              <span className="row" style={{ gap: 6 }}>
                {f.href ? (
                  <a className="btn small primary" href={f.href}>
                    {x.floatOpen}
                  </a>
                ) : (
                  <button className="btn small primary" onClick={() => setOpen(true)}>
                    {x.floatOpen}
                  </button>
                )}
                <button className="btn small ghost" onClick={() => closeFloat(f.key)} aria-label={x.floatClose}>
                  <WalkSign of="close" />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      {nudge && lottery && !playing && !open && outcomes.length === 0 && (
        <Modal
          title={`🎟 ${x.lotteryNudgeTitle}`}
          onClose={() => {
            setNudge(false);
            setNudgeDone(null);
          }}
        >
          <div className="stack lottery-nudge">
            <GameIcon name="lotto" />
            {nudgeDone ? (
              <p style={{ margin: 0, fontSize: 17 }}>{nudgeDone}</p>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 16 }}>{x.lotteryNudge(fmt(lottery.pot, lang), duration(lottery.at - Date.now(), lang), lottery.ticket)}</p>
                <p className="faint" style={{ margin: 0 }}>{x.lotteryNudgeMine(lottery.tickets, lottery.max)}</p>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button className="btn primary" disabled={busy} onClick={() => void buyTicket()}>
                    {x.lotteryNudgeBuy(lottery.ticket)}
                  </button>
                  <button className="btn" onClick={() => setNudge(false)}>
                    {x.lotteryNudgeLater}
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
      {incoming.length + bj.length + bjOpen.length > 0 && !open && (
        <button className="btn primary duel-fab" onClick={() => setOpen(true)}>
          <GameIcon name={bj.length + bjOpen.length > 0 ? 'blackjack' : 'duel'} />
          {(incoming.length + bj.length > 0 ? x.alertButton(incoming.length + bj.length) : t.spend.bjOpenButton(bjOpen.length))
            .replace(/^\S+\s+/, '')}
        </button>
      )}
      {open && (
        <Modal
          title={`⚔️ ${result ? x.alertResult : x.alertTitle}`}
          onClose={() => {
            setOpen(false);
            setResult(null);
          }}
        >
          {result ? (
            <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 17 }}>{result}</p>
              <button className="btn primary" onClick={() => setResult(null)}>
                {incoming.length > 0 ? x.alertTitle : t.world.close}
              </button>
            </div>
          ) : incoming.length + bj.length + bjOpen.length === 0 ? (
            <p className="faint">{x.noHistory}</p>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {bj.map((b) => (
                <div key={`bj${b.id}`} className="stack game-alert-card">
                  <span>
                    {b.status === 'open' ? t.spend.bjInvitedBy(b.from?.name ?? '', b.stake) : t.spend.bjAlert(b.spirit)}{' '}
                    <span className="faint">({x.alertFor(b.spirit)})</span>
                  </span>
                  <a className="btn small primary" href="/games#bj" onClick={() => setOpen(false)} style={{ alignSelf: 'flex-start' }}>
                    {t.spend.bjGo}
                  </a>
                </div>
              ))}
              {bjOpen.map((b) => (
                <div key={`bjo${b.id}`} className="stack game-alert-card">
                  <span>
                    {t.spend.bjOpenLine(b.from, b.stake, duration(b.expiresAt - Date.now(), lang))}{' '}
                    <span className="faint">({x.alertFor(b.spirit)})</span>
                  </span>
                  <a className="btn small primary" href="/games#bj" onClick={() => setOpen(false)} style={{ alignSelf: 'flex-start' }}>
                    {t.spend.bjSit}
                  </a>
                </div>
              ))}
              {incoming.map((d) => (
                <div key={d.id} className="stack game-alert-card">
                  <span>
                    {x.duelIncoming(d.from.name, x.duelGames[d.game] ?? d.game, d.stake, duration(d.expiresAt - Date.now(), lang))}{' '}
                    <span className="faint">({x.alertFor(d.spirit)})</span>
                  </span>
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    {d.game === 'rps' ? (
                      (['rock', 'paper', 'scissors'] as const).map((p) => (
                        <button key={p} className="btn small primary" disabled={busy} onClick={() => void answer(d, true, p)}>
                          {x.rpsPick[p] ?? RPS_ICON[p]}
                        </button>
                      ))
                    ) : (
                      <button className="btn small primary" disabled={busy} onClick={() => void answer(d, true, null)}>
                        {x.duelAcceptDice(d.stake)}
                      </button>
                    )}
                    <button className="btn small" disabled={busy} onClick={() => void answer(d, false, null)}>
                      {x.duelDecline}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
      {!open && !playing && outcomes.length > 0 && (
        <Modal title={`⛩ ${x.outTitle}`} onClose={closeOutcomes}>
          <ul className="stack shrine-outcomes">
            {outcomes.slice(0, 10).map((o) => (
              <li key={o.key}>{outcomeText(o, x, lang, t.spend)}</li>
            ))}
          </ul>
          {outcomes.length > 10 && <p className="faint">{x.outMore(outcomes.length - 10)}</p>}
          <button className="btn primary" style={{ alignSelf: 'center', marginTop: 8 }} onClick={closeOutcomes}>
            {x.crateOk}
          </button>
        </Modal>
      )}
    </>
  );
}
