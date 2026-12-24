import { townNow } from '../townClock';
import { WalkSign } from './WalkSign';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import {
  ISLE_GAMES, ITEM_BY_ID, OPEN_GAMES, RULES,
  type GamePlayer, type GameView, type IsleBoardView, type IsleGameKind, type IsleRow,
  type WorldSnapshot } from '@towncoded/shared';
import { duration, monthName, useLang } from '../i18n';
import { ready } from '../audio/mixer';
import { fightSound, play as sound } from '../sfx';
import { sayWord, useFights } from '../three/fights';
import { ghost, myGame, onPlay, useGame, type Play } from '../three/playground';
import type { Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';
import { ICON, isleAct, useWhy } from './IsleCall';
import { Compass } from './Compass';
import { Explore } from './Shore';
import { ShopThumb } from './ShopThumb';
import './fight.css';
import { CourseTab } from './Courses';
import './isle.css';

/** Seconds left in the phase, read again a few times a second. */
function useLeft(play: Play | null): number {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!play) return;
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [!play]);
  return play ? Math.max(0, Math.ceil((play.until - performance.now()) / 1000)) : 0;
}

/** Best first: in tag the one who had it least, elsewhere the most points. Whoever left is last. */
function placed(g: GameView): { p: GamePlayer; i: number }[] {
  const all = g.who.map((p, i) => ({ p, i }));
  const left = (x: { p: GamePlayer }) => Number(x.p.score < 0);
  if (g.kind === 'hide') return all.sort((a, b) => left(a) - left(b) || Number(b.i === g.it) - Number(a.i === g.it) || Number(a.p.out) - Number(b.p.out) || b.p.score - a.p.score);
  return all.sort((a, b) => Number(a.p.out) - Number(b.p.out) || (g.kind === 'tag' ? a.p.score - b.p.score : b.p.score - a.p.score));
}

/** Who can still be touched by the one who has it, nearest first. */
function nearest(g: GameView, handle: string) {
  const me = walkers.get(handle);
  let best: { x: number; z: number } | null = null, far = Infinity;
  for (const p of g.who) {
    const o = p.out || p.handle === handle ? undefined : walkers.get(p.handle);
    const d = o && me ? Math.hypot(o.x - me.x, o.z - me.z) : Infinity;
    if (o && d < far) [best, far] = [o, d];
  }
  return best;
}
/** Seconds before something that comes back every `every` milliseconds of the game; null while it is far, or when the game ends first. */
function soonAgain(g: GameView, left: number, every: number, warn = 5): number | null {
  if (g.phase !== 'go') return null;
  const s = left % (every / 1000);
  // Games last a whole number of these turns, so the last one is the end itself.
  return s > 0 && s <= warn && left > warn ? s : null;
}

type Shout = { id: number; text: string; sub?: string; tone?: string; ms: number };

/**
 * Everything written on the screen about the games on foot: who is coming, the time and the points, whose turn it is,
 * the one button that game needs, and the result. Nothing at all while nobody plays.
 */
export function IsleHud({ handle, steering, onAgain, onError }: { handle: string; steering: MutableRefObject<Steering>; onAgain: (kind: IsleGameKind) => void; onError: (text: string) => void }) {
  const { t } = useLang();
  const w = t.isle;
  const why = useWhy();
  useFights();
  const play = useGame();
  const kind = play?.g.kind;
  useEffect(() => void (kind && ready('isle', ...(kind === 'hill' ? (['fight', 'special'] as const) : []))), [kind]);
  const left = useLeft(play);
  const [over, setOver] = useState<GameView | null>(null);
  const [shout, setShout] = useState<Shout | null>(null);
  const serial = useRef(0);
  const g = play?.g ?? null;
  const at = g ? g.who.findIndex((p) => p.handle === handle) : -1;
  const mine = myGame();
  const nameOf = (i: number | null | undefined) => (i == null ? '' : g?.who[i]?.name ?? '');

  /** Who had it last: when that player goes home it lands on somebody else, who must hear it. */
  const had = useRef<number | null>(null);
  const say = (text: string, sub?: string, tone?: string, ms = 1700) => setShout({ id: ++serial.current, text, sub, tone, ms });
  useEffect(() => {
    if (!shout) return;
    const timer = setTimeout(() => setShout((s) => (s === shout ? null : s)), shout.ms);
    return () => clearTimeout(timer);
  }, [shout]);

  // What each phase asks of this player, said once in big letters.
  const phase = g?.phase;
  const role = !g || at < 0 ? '' : g.it === at ? 'it' : 'other';
  useEffect(() => {
    // Whoever was found, or went up with the bomb, sees how it ended too: only those who left (less than zero points) do not.
    if (!g || at < 0 || (g.who[at]!.out && (phase !== 'over' || g.who[at]!.score < 0))) return;
    if (phase === 'over') {
      setOver(g);
      setShout(null);
      return sound(g.end?.winners.includes(at) ? 'levelup' : 'mission');
    }
    setOver(null);
    if (phase === 'ready') {
      if (g.kind === 'tag') role === 'it' ? say(w.youHaveIt, w.countThen, 'red', 3600) : say(w.run, w.hasIt(nameOf(g.it)), 'sky', 3600);
      else if (g.kind === 'bomb') role === 'it' ? say(w.bombYou, w.bombWait, 'red', 3600) : say(w.run, w.bombHas(nameOf(g.it)), 'sky', 3600);
      else if (g.kind === 'hill') say(w.toTheHill, w.hillHow, 'gold', 3600);
      else if (g.kind === 'ghost') say(w.ghostHere, w.ghostHow(g.ghost?.of ?? RULES.isle.ghost.veils), 'sky', 3600);
    }
    if (phase === 'hide' && role === 'other') say(w.hideNow, w.hideHow, 'sky', 4200);
    if (phase === 'go') {
      if (g.kind === 'hide') say(role === 'it' ? w.seekNow : w.stayStill, role === 'it' ? w.seekHow : w.seekerOut(nameOf(g.it)), role === 'it' ? 'red' : 'gold', 2600);
      else say(w.go, undefined, 'gold', 900);
      fightSound('gong');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.id, phase, at >= 0]);

  useEffect(() => onPlay((n) => {
    if (n.k !== 'game') return;
    const before = had.current;
    had.current = n.play.g.it;
    if (!n.e) return;
    const { e, play: { g } } = n;
    const me = g.who.findIndex((p) => p.handle === handle);
    if (me < 0) return;
    const name = (i: number) => g.who[i]?.name ?? '';
    if (e.k === 'gone' && g.it === me && before !== me && (g.kind === 'tag' || g.kind === 'bomb')) return say(g.kind === 'bomb' ? w.bombYou : w.youHaveIt, g.kind === 'bomb' ? w.bombPass : w.passIt, 'red');
    if (e.k === 'boom') {
      const lives = g.bomb?.lives[e.who] ?? 0;
      const none = g.who.filter((p) => !p.out).length < 2;
      if (!none) say(e.who === me ? w.boomYou : w.boom(name(e.who)), e.out ? (e.who === me ? w.bombOut : w.bombGone) : w.livesLeft(lives), e.who === me ? 'red' : 'gold', 2000);
      return;
    }
    if (e.k === 'lit') return e.who === me ? say(w.bombYou, w.bombPass, 'red') : say(w.bombLit, w.bombHas(name(e.who)), 'sky', 1500);
    if (e.k === 'tag' && g.kind === 'bomb') return e.who === me ? say(w.bombYou, w.bombPass, 'red', 1200) : say(e.by === me ? w.passed : w.bombHas(name(e.who)), undefined, e.by === me ? 'gold' : 'sky', 900);
    if (e.k === 'tag') e.who === me ? say(w.youHaveIt, w.passIt, 'red') : say(e.by === me ? w.passed : w.nowIt(name(e.who)), undefined, e.by === me ? 'gold' : 'sky', 1200);
    if (e.k === 'found') say(e.who === me ? w.foundYou : e.by === me ? w.foundOne(name(e.who)) : w.foundOne(name(e.who)), undefined, e.who === me ? 'red' : 'gold', 1500);
    if (e.k === 'wrong' && e.by === me) say(w.wrong, undefined, 'red', 1200);
    if (e.k === 'nothing' && e.by === me) say(w.nothing, undefined, 'sky', 900);
    if (e.k === 'move') say(w.moved, undefined, 'gold', 1500);
    if (e.k === 'veil' && g.phase === 'go') say(e.who === me ? w.veilYou : w.veilOf(name(e.who)), w.veilsLeft(g.ghost?.veils ?? 0), 'sky', 1500);
  }), [handle, w]);

  const act = (step: string, more: Record<string, unknown> = {}) => void isleAct(handle, { step, ...more }).catch((e: unknown) => onError(why(e)));

  if (over && !mine && g?.phase !== 'gather') return <Result g={over} handle={handle} onAgain={onAgain} onClose={() => setOver(null)} />;
  if (!play || !g || g.phase === 'over') return null;
  const inside = at >= 0 && !g.who[at]!.out;

  if (g.phase === 'gather')
    return (
      <section className="isle-lobby" data-night={g.night} aria-live="polite">
        <b>{g.night ? w.nightGame : `${ICON[g.kind]} ${w.names[g.kind]}`}<em>{left}</em></b>
        <p>{g.night ? w.nightHow : w.how[g.kind]}</p>
        <ul>{g.who.map((p) => <li key={p.handle} data-me={p.handle === handle}>{p.name}</li>)}</ul>
        <div className="row">
          {inside ? (
            <>
              {g.who.length > 1 && !g.night && g.kind !== 'ghost' && <button className="walk-gold" onClick={() => act('begin')}>{w.begin}</button>}
              <button onClick={() => act('leave')}>{w.leave}</button>
            </>
          ) : <button className="walk-gold" onClick={() => act('join', { id: g.id })}>{w.join}</button>}
        </div>
        {inside && g.who.length < 2 && !g.night && <small role="status">{w.alone}</small>}
      </section>
    );

  const blind = inside && role === 'it' && g.phase === 'hide';
  const hidden = g.who.filter((p, i) => i !== g.it && !p.out).length;
  const hop = g.kind === 'hill' ? soonAgain(g, left, RULES.isle.hill.moveMs) : null;
  const glint = g.kind === 'hide' ? soonAgain(g, left, RULES.isle.hide.hintMs) : null;
  /** It is up to this player to touch somebody: the arrow shows the nearest. */
  const chasing = inside && role === 'it' && (g.kind === 'tag' || g.kind === 'bomb');
  const chips = placed(g).filter(({ p, i }) => !(p.out && g.kind !== 'hide' && g.kind !== 'bomb') && !(g.kind === 'hide' && i === g.it)).slice(0, 6);
  return (
    <>
      {blind && (
        <div className="isle-blind" role="status">
          <b key={left}>{left}</b>
          <p>{w.blind}</p>
        </div>
      )}
      <section className="isle-bar" data-kind={g.kind} data-watch={!inside} aria-label={w.names[g.kind]}>
        <div className="isle-clock" data-last={g.phase === 'go' && left <= 10}><span aria-hidden="true">{ICON[g.kind]}</span>{g.phase === 'ready' ? '–' : left}{inside && (g.kind === 'ghost' || g.kind === 'hill' || chasing) && <Compass handle={handle} steering={steering} to={() => (g.kind === 'hill' ? g.hill : chasing ? nearest(g, handle) : ghost)} />}</div>
        {g.kind === 'bomb' && <p className="isle-fuse" data-heat={g.it == null ? 0 : g.bomb?.heat} aria-hidden="true"><i /><i /><i /><i /></p>}
        {g.kind === 'ghost' && g.ghost
          ? <p className="isle-veils" aria-label={w.veilsLeft(g.ghost.veils)}>{Array.from({ length: g.ghost.of }, (_, i) => <i key={i} data-on={i < g.ghost!.veils} />)}</p>
          : g.kind === 'hide' && <p className={glint ? 'isle-soon' : undefined}>{glint ? w.glintIn(glint) : w.stillHidden(hidden)}</p>}
        {hop != null && <p className="isle-soon">{w.movesIn(hop)}</p>}
        <ul>
          {chips.map(({ p, i }) => (
            <li key={p.handle} data-me={p.handle === handle} data-it={(g.kind === 'tag' || g.kind === 'bomb') && g.it === i} data-top={g.kind === 'hill' && g.hill?.on === i} data-out={p.out}>
              <span>{p.name}</span>{g.kind === 'hide' ? null : g.kind === 'bomb' ? <b aria-label={w.livesLeft(g.bomb?.lives[i] ?? 0)}>{'❤️'.repeat(g.bomb?.lives[i] ?? 0)}</b> : <b>{g.kind === 'hill' ? `${p.score}/${RULES.isle.hill.goal}` : g.kind === 'tag' ? `${p.score} s` : p.score}</b>}
            </li>
          ))}
        </ul>
        {!inside && at < 0 && <small>{w.watching}</small>}
        {g.kind === 'ghost' && at < 0 && <button className="walk-gold" onClick={() => act('join', { id: g.id })}>{w.join}</button>}
      </section>
      {shout && !blind && (
        <div className="fight-voice" aria-live="polite">
          <div className="fight-shout isle-shout" key={shout.id} data-tone={shout.tone}><b>{shout.text}</b>{shout.sub && <small>{shout.sub}</small>}</div>
        </div>
      )}
      {inside && g.kind === 'hide' && role === 'it' && g.phase === 'go' && <button className="walk-door walk-gold" onClick={() => sayWord('{"g":"grab"}')}>{w.lookInside}<kbd>E</kbd></button>}
      {inside && g.kind === 'hide' && role === 'other' && <button className="walk-door walk-gold" onClick={() => sayWord('{"g":"shape"}')}>{w.changeShape}<kbd>Q</kbd></button>}
      {at >= 0 && g.who[at]!.out && (g.kind === 'hide' || g.kind === 'bomb') && <p className="walk-hint" role="status">{g.kind === 'bomb' ? w.outBomb : w.outHide}</p>}
    </>
  );
}

function Result({ g, handle, onAgain, onClose }: { g: GameView; handle: string; onAgain: (kind: IsleGameKind) => void; onClose: () => void }) {
  const { t } = useLang();
  const w = t.isle;
  const at = g.who.findIndex((p) => p.handle === handle);
  const won = g.end?.winners.includes(at);
  const got = g.end?.tokens?.[at] ?? 0;
  // Played to the end, but nobody ever stood alone on top.
  const none = g.kind === 'hill' && !!g.end && !g.end.off && !g.end.winners.length;
  const off = !g.end || g.end.off || !g.end.winners.length;
  const names = (g.end?.winners ?? []).map((i) => g.who[i]?.name).filter(Boolean).join(', ');
  return (
    <section className="walk-card fight-card isle-result" aria-live="polite">
      <h2>{off ? (g.kind === 'ghost' ? w.escaped : none ? w.noWinner : w.off) : won ? w.won : w.winner(names)}</h2>
      {off && g.kind !== 'ghost' && <p>{none ? w.noWinnerWhy : g.who.some((p) => p.out) ? w.offLeft : w.offWhy}</p>}
      {got > 0 ? <p className="isle-got"><i className="isle-coin" /> {w.got(got)}{g.night && <small>{w.double}</small>}</p> : !off && <p><small>{w.capped}</small></p>}
      {g.who.length > 0 && !(off && g.kind !== 'ghost' && !none) && (
        <ol>
          {placed(g).slice(0, 8).map(({ p, i }) => (
            <li key={p.handle} className={i === at ? 'mine' : undefined}><span>{g.end?.winners.includes(i) ? '🏆 ' : ''}{p.name}</span><b>{p.score < 0 ? w.gone : g.kind === 'hide' && i === g.it ? w.found(p.score) : g.kind === 'ghost' ? w.veils(p.score) : g.kind === 'bomb' ? '❤️'.repeat(g.bomb?.lives[i] ?? 0) || '💥' : `${p.score} s`}</b></li>
          ))}
        </ol>
      )}
      {g.kind === 'tag' && !off && <p><small>{w.tagScore}</small></p>}
      <div className="row">
        {g.kind !== 'ghost' && !g.night && <button className="walk-gold" onClick={() => {
          onClose();
          onAgain(g.kind);
        }}>{w.again}</button>}
        <button onClick={onClose}>{t.walk.stroll}</button>
      </div>
    </section>
  );
}

/** Start a game, see the ranking of the week and spend the tokens. */
export function IslePanel({ handle, world, steering, onStart, onBasket, onSolo, onClose }: { onSolo: (what: 'ride' | 'taiko') => void; handle: string; world: WorldSnapshot; steering: MutableRefObject<Steering>; onBasket: () => void; onStart: (kind: IsleGameKind) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  const w = t.isle;
  const why = useWhy();
  const champ = world.island.statue?.champion, lead = world.island.statue?.lead;
  const play = useGame();
  const on = !!play && play.g.phase !== 'over';
  const [view, setView] = useState<IsleBoardView | null>(null);
  const [tab, setTab] = useState<'play' | 'courses' | 'explore' | 'week' | 'shop'>('play');
  const [kind, setKind] = useState<IsleGameKind | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => void isleAct<IsleBoardView>(handle, { step: 'view' }).then(setView).catch((e: unknown) => setNote(why(e))), [handle]);
  const buy = async (item: string) => {
    if (asking !== item) return setAsking(item);
    setAsking(null);
    try {
      const v = await isleAct<IsleBoardView>(handle, { step: 'buy', item });
      setView((old) => ({ ...v, here: old?.here ?? 0 }));
      setNote(w.bought(ITEM_BY_ID.get(item)?.name[lang] ?? ''));
      sound('levelup');
    } catch (e) {
      setNote(why(e));
    }
  };
  const rows: IsleRow[] = view ? (kind ? view.games[kind] : view.board) : [];
  const row = (r: IsleRow, place?: number) => (
    <li key={r.handle} className={r.handle === handle ? 'mine' : undefined} value={place}><span>{r.name}</span><b>{r.points}<small> {w.wins(r.wins)}</small></b></li>
  );
  return (
    <section className="walk-card fight-panel isle-panel" aria-label={w.title}>
      <button className="fight-close" aria-label={w.close} onClick={onClose}><WalkSign of="close" /></button>
      <h2>{w.title}</h2>
      {view && <p className="isle-purse"><i className="isle-coin" /> <b>{view.tokens.have}</b> {w.tokens} <small>{w.today(view.tokens.today, view.tokens.cap)}</small></p>}
      {view?.nightUntil && view.nightUntil > townNow() && <p className="isle-night">{w.nightOn(duration(view.nightUntil - townNow(), lang))}</p>}
      <div className="isle-tabs" role="tablist">
        {(['play', 'courses', 'explore', 'week', 'shop'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => {
          setTab(x);
          setNote('');
          setAsking(null);
        }}>{w.tabs[x]}</button>)}
      </div>
      {note && <p role="status" className="isle-note">{note}</p>}
      {tab === 'play' && (
        <>
          <ul className="isle-games">
            {OPEN_GAMES.map((k) => (
              <li key={k}>
                <span aria-hidden="true">{ICON[k]}</span>
                <div><b>{w.names[k]}</b><p>{w.how[k]}</p></div>
                <button className="walk-gold" disabled={on} onClick={() => onStart(k)}>{w.start}</button>
              </li>
            ))}
          </ul>
          <p><small>{on ? w.oneAtATime : view ? w.calls(view.here) : '…'}</small></p>
          <p><small>{w.surprises}</small></p>
          <h3>{t.solo.title}</h3>
          <ul className="isle-games">
            <li>
              <span aria-hidden="true">🏹</span>
              <div><b>{t.ride.title}</b><p>{t.ride.short}</p></div>
              <button className="walk-gold" disabled={on} onClick={() => onSolo('ride')}>{w.start}</button>
            </li>
            <li>
              <span aria-hidden="true">🥁</span>
              <div><b>{t.taiko.title}</b><p>{t.taiko.short}</p></div>
              <button className="walk-gold" disabled={on} onClick={() => onSolo('taiko')}>{w.start}</button>
            </li>
          </ul>
        </>
      )}
      {tab === 'courses' && <CourseTab handle={handle} world={world} steering={steering} onClose={onClose} />}
      {tab === 'explore' && view && <Explore handle={handle} world={world} treasure={view.treasure} onBasket={onBasket} />}
      {tab === 'week' && view && (
        <>
          <p className="isle-champion">👑 {view.champion ? w.champion(view.champion.name) : w.noChampion}</p>
          {world.island.statue && <p className="isle-statue"><b>🏆 {champ ? w.statue.of(champ.name, monthName(champ.month, lang)) : w.statue.waiting}</b> {lead ? `${w.statue.lead(lead.name, lead.points)}.` : w.statue.open} <small>{w.statue.how}</small></p>}
          <div className="isle-tabs isle-kinds" role="group" aria-label={w.tabs.week}>
            <button aria-pressed={!kind} onClick={() => setKind(null)}>{w.all}</button>
            {ISLE_GAMES.map((k) => <button key={k} aria-pressed={kind === k} aria-label={w.names[k]} title={w.names[k]} onClick={() => setKind(k)}>{ICON[k]}</button>)}
          </div>
          {kind && <p><small>{w.names[kind]}</small></p>}
          {rows.length ? <ol>{rows.map((r) => row(r))}{!kind && view.me && !rows.some((r) => r.handle === handle) && row(view.me)}</ol> : <p>{w.nobody}</p>}
          <p><small>{w.points(RULES.isle.points.play, RULES.isle.points.win)} {w.ends(duration(view.endsAt - townNow(), lang))}</small></p>
        </>
      )}
      {tab === 'shop' && view && (
        <>
          <p><small>{w.shopHow}</small></p>
          <ul className="isle-shop">
            {view.shop.map((s) => {
              const def = ITEM_BY_ID.get(s.id);
              const short = s.tokens - view.tokens.have;
              return (
                <li key={s.id}>
                  <ShopThumb id={s.id} color={def?.color ?? '#888'} label={def?.name[lang] ?? s.id} />
                  <b>{def?.name[lang]}</b>
                  <button className={s.owned || short > 0 ? undefined : 'walk-gold'} disabled={s.owned || short > 0} onClick={() => void buy(s.id)}>
                    {s.owned ? w.owned : asking === s.id ? w.sure : <><i className="isle-coin" /> {s.tokens}</>}
                  </button>
                  {!s.owned && short > 0 && <small>{w.missing(short)}</small>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
