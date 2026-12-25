import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  EYE_COLORS, GUEST_AURAS, GUEST_HEADS, GUEST_OUTFITS, HAIR_COLORS, HAIR_STYLES, ITEM_BY_ID, SKIN_TONES, checkName, readGuest, roomOf, type ArenaBody, type ArenaPlayer, type GuestMade,
} from '@towncoded/shared';
import { api, type SessionInfo } from '../api';
import { ConfirmHost } from '../components/ConfirmHost';
import { GameIcon } from '../components/GameIcon';
import type { GuideTools } from '../components/Guide';
import WalkHud from '../components/WalkHud';
import { WalkSign } from '../components/WalkSign';
import { useLang } from '../i18n';
import { navigate } from '../router';
import { useWorld } from '../useWorld';
import { skyHour } from '../viewerSky';
import { useArena, type Hello } from '../three/arena';
import { useFights, myFight } from '../three/fights';
import { nightAmount } from '../three/Atmosphere';
import { newSteering } from '../three/walkGround';
import { walkers } from '../three/walkers';
import { WorldScene } from '../three/WorldScene';
import { LookPickers } from './ClaimPage';
import '../components/fight.css';
import './island-graphics.css';
import './trial.css';
import './duel.css';

const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));
/** The guide of the real game talks to the server: here it does nothing. */
const quiet = { guide: null, act: async () => ({}), reload: async () => undefined } as unknown as GuideTools;
const webgl = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};
const some = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const chance = (): GuestMade => ({
  name: '',
  look: { hair: some(HAIR_STYLES.filter((h) => h !== 'bald')), hairColor: some(HAIR_COLORS), eyes: some(EYE_COLORS), skin: some(SKIN_TONES), beard: 'none' },
  worn: { outfit: some(GUEST_OUTFITS), head: some(GUEST_HEADS), aura: some(GUEST_AURAS) },
});
/** Only for this visit: closing the browser forgets it. */
const KEPT = 'tc_guest';
const kept = (): GuestMade | null => {
  try {
    return readGuest(JSON.parse(sessionStorage.getItem(KEPT) ?? 'null'));
  } catch {
    return null;
  }
};

/** Duels for fun, open to whoever has no spirit: a body for the time of a visit, a friend with the link, and the fights of the island. */
export default function DuelPage() {
  const { t } = useLang();
  const [can3d] = useState(webgl);
  // Read once: what comes after `#` is the word of a friend, `ask` the challenge a player has just accepted on
  // the island, `with` the guest they met there and want to challenge.
  const [first] = useState(() => ({ room: roomOf(location.hash.slice(1).toUpperCase()), ask: new URLSearchParams(location.search).get('ask'), with: new URLSearchParams(location.search).get('with') }));
  const [hello, setHello] = useState<Hello | null>(() => (first.ask || first.with ? { member: 1 } : null));
  const making = !hello || !can3d;
  useEffect(() => {
    document.body.classList.toggle('town-paper', making);
    return () => document.body.classList.remove('town-paper');
  }, [making]);
  if (!can3d)
    return (
      <div className="trial-plain">
        <p>{t.arena.no3d}</p>
        <a className="btn primary" href="/">{t.trial.exit}</a>
      </div>
    );
  return hello ? <Ring hello={hello} first={first} onBack={() => setHello(null)} /> : <Maker invited={!!first.room} onDone={setHello} />;
}

/** The borrowed body: name, hair, clothes, aura. A signed-in human may come with their own spirit. */
function Maker({ invited, onDone }: { invited: boolean; onDone: (h: Hello) => void }) {
  const { t, lang } = useLang();
  const w = t.arena;
  const [made, setMade] = useState<GuestMade>(() => kept() ?? chance());
  const [mine, setMine] = useState('');
  const ok = checkName(made.name).ok;
  useEffect(() => {
    api.get<SessionInfo & { signedIn?: false }>('/session').then((s) => s.signedIn !== false && setMine(s.agents[0]?.name ?? '')).catch(() => undefined);
  }, []);
  const wear = (more: Partial<GuestMade['worn']>) => setMade((m) => ({ ...m, worn: { ...m.worn, ...more } }));
  const nameOf = (id: string | null) => (id ? ITEM_BY_ID.get(id)?.name[lang] ?? id : w.nothing);
  const picks = <T extends string | null>(label: string, list: readonly T[], value: T, onPick: (v: T) => void) => (
    <div className="field">
      {label}
      <div className="picker">{list.map((id) => <button type="button" key={id ?? '-'} aria-pressed={id === value} onClick={() => onPick(id)}>{nameOf(id)}</button>)}</div>
    </div>
  );
  return (
    <main className="container page duel-make">
      <a className="btn small ghost" href="/">← TownCoded</a>
      <div className="page-head">
        <h1>{invited ? w.invited : w.title}</h1>
        <p className="dim">{w.intro}</p>
      </div>
      {mine && (
        <div className="panel card duel-mine">
          <span>{w.haveOne(mine)}</span>
          <button type="button" className="btn primary" onClick={() => onDone({ member: 1 })}>{w.enterAs(mine)}</button>
        </div>
      )}
      <div className="profile">
        <div className="avatar-stage">
          <Suspense fallback={null}><AvatarStage look={made.look} outfit={made.worn.outfit} head={made.worn.head} aura={made.worn.aura} level={0} /></Suspense>
        </div>
        <form className="panel card stack" onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          try {
            sessionStorage.setItem(KEPT, JSON.stringify(made));
          } catch {
            // private window: made again next time
          }
          onDone({ guest: made });
        }}>
          <label className="field">
            {w.name}
            <input className="input" value={made.name} maxLength={24} autoComplete="off" onChange={(e) => setMade({ ...made, name: e.target.value })} />
            <small>{made.name.trim().length > 1 && !ok ? w.badName : w.nameHint}</small>
          </label>
          <div className="row">
            <button className={`btn ${mine ? '' : 'primary'}`} type="submit" disabled={!ok}><GameIcon name="duel" /> {w.enter}</button>
            <button className="btn" type="button" onClick={() => setMade((m) => ({ ...chance(), name: m.name }))}><GameIcon name="dice" /> {w.chance}</button>
          </div>
          {picks(w.outfit, GUEST_OUTFITS, made.worn.outfit, (outfit) => wear({ outfit }))}
          {picks(w.head, GUEST_HEADS, made.worn.head, (head) => wear({ head }))}
          {picks(w.aura, GUEST_AURAS, made.worn.aura, (aura) => wear({ aura }))}
          <LookPickers look={made.look} onChange={(look) => setMade({ ...made, look })} />
        </form>
      </div>
      <p className="faint center">{w.fun}</p>
    </main>
  );
}

/** In: the server says who we are and on which island. */
function Ring({ hello, first, onBack }: { hello: Hello; first: Parameters<typeof useArena>[1]; onBack: () => void }) {
  const { t } = useLang();
  const w = t.arena;
  const arena = useArena(hello, first);
  const { me, line } = arena;
  const nameNo = arena.no === 'name';
  useEffect(() => {
    if (nameNo) onBack();
  }, [nameNo]);
  if (me) return <Isle arena={arena} me={me} />;
  return (
    <div className="trial-plain">
      <p role="status">{line === 'shut' ? w.shut : line === 'elsewhere' ? w.elsewhere : arena.no ? w.no[arena.no] : t.common.loading}</p>
      {(line !== 'opening' || arena.no) && <button className="btn primary" onClick={onBack}>{w.retry}</button>}
      <a className="btn" href="/">{t.trial.exit}</a>
    </div>
  );
}

/** The island itself, with everybody on it: walking, meeting, challenging, fighting. */
function Isle({ arena, me }: { arena: ReturnType<typeof useArena>; me: ArenaBody }) {
  const { t, lang } = useLang();
  const w = t.arena;
  const { call, sent, line } = arena;
  const { world, clockOffset } = useWorld(arena.island);
  useFights();
  const live = myFight();
  const dueling = !!live && live.f.phase !== 'over';
  const steering = useRef(newSteering());
  const [folded, setFolded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (dueling) arena.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueling]);
  // On a phone the card hides the island: the first steps put it away, its title stays there.
  useEffect(() => {
    if (!matchMedia('(max-width:700px)').matches) return;
    let from: { x: number; z: number } | null = null;
    const id = setInterval(() => {
      const at = walkers.get(me.handle);
      if (at) from ??= { x: at.x, z: at.z };
      if (!at || !from || Math.hypot(at.x - from.x, at.z - from.z) < 1.5) return;
      setFolded(true);
      clearInterval(id);
    }, 400);
    return () => clearInterval(id);
  }, [me.handle]);
  const link = `${location.origin}/duel#${arena.room}`;
  // The address holds our own invitation: copied from the bar of the browser it works too, and a reload does not answer an old challenge.
  useEffect(() => {
    if (arena.room) history.replaceState(null, '', `/duel#${arena.room}`);
  }, [arena.room]);
  useEffect(() => {
    if (!call) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((call.until - performance.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [call]);
  const invite = async () => {
    // On a phone the sheet of the system: straight into the chat with the friend.
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share({ title: 'TownCoded', text: w.shareText, url: link }).catch(() => undefined);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // The link is written there anyway.
    }
  };
  const exit = () => navigate(me.guest ? '/' : '/world');
  /** From the lawn: the answer is read in the card. */
  const dare = (handle: string) => {
    setFolded(false);
    arena.again(handle);
  };
  if (!world)
    return (
      <div className="trial-plain">
        <p role="status">{t.common.loading}</p>
        <a className="btn" href="/">{t.trial.exit}</a>
      </div>
    );
  const night = nightAmount(skyHour(Date.now() + clockOffset, 'local'));
  const list = (title: string, players: ArenaPlayer[], isle: boolean) => players.length > 0 && (
    <>
      <h3>{title}</h3>
      <ul className="fight-here">
        {players.map((p) => (
          <li key={p.handle}>
            <span>{p.name}{p.guest && <small> · {w.guest}</small>}</span>
            <button className="walk-gold" disabled={p.busy || !!sent} onClick={() => arena.ask(p, isle)}>{p.busy ? w.busy : t.fight.challenge}</button>
          </li>
        ))}
      </ul>
    </>
  );
  const card = () =>
    dueling ? null : (
      <section className="duel-card" data-folded={folded} aria-label={w.title}>
        <button className="duel-fold" aria-expanded={!folded} onClick={() => setFolded((v) => !v)}><b>⚔️ {w.title}</b><WalkSign of={folded ? 'down' : 'close'} /></button>
        {!folded && (
          <div className="duel-body">
            {line !== 'open' && <p role="alert">{line === 'elsewhere' ? w.elsewhere : line === 'shut' ? w.shut : w.lost}</p>}
            {sent ? (
              <p role="status">{sent.coming ? w.coming(sent.to.name) : t.fight.sent(sent.to.name)} <button onClick={arena.cancel}>{t.fight.cancel}</button></p>
            ) : arena.said ? (
              <p role="status">{arena.said.how === 'no' ? t.fight.saidNo(arena.said.name) : t.fight.noAnswer(arena.said.name)}</p>
            ) : arena.no ? <p role="status">{w.no[arena.no]}</p> : null}
            <h3>{w.friend}</h3>
            <p>{w.friendHow}</p>
            <code className="duel-link">{link.replace(/^https?:\/\//, '')}</code>
            <button className="walk-gold" onClick={() => void invite()}>{copied ? w.copied : w.invite}</button>
            {list(w.here, arena.here, false)}
            {list(w.isle, arena.isle, true)}
            {!arena.here.length && !arena.isle.length && <p>{w.alone}</p>}
            <p><small>{w.fun}</small></p>
          </div>
        )}
      </section>
    );
  return (
    <>
    {/* What asks for an answer stays out of the island: there everything is hidden while walking. */}
    <div className="world-page diorama-look trial-page duel-page" data-walk data-quiet data-sky={night >= 0.85 ? 'night' : night > 0 ? 'twilight' : 'day'} data-weather={world.weather?.kind}>
      <div className="world-canvas">
        <WorldScene world={world} clockOffset={clockOffset} mode="full" lang={lang} timeMode="local" weather={world.weather} highlight={[me.handle]}
          walk={{ handle: me.handle, steering, round: 0, tour: false, onDoor: () => undefined, onGate: () => undefined, onLap: () => undefined }} />
      </div>
      <WalkHud handle={me.handle} world={world} steering={steering} door={null} taken={0} finished={null} friends={[]} covered={false} tools={quiet}
        touring={false} onTour={() => undefined} onPlace={() => undefined} onDoor={() => undefined} onRound={() => undefined} onExit={exit}
        demo={{ card, corner: me.guest ? <a className="duel-own" href="/connect">{t.trial.mine}</a> : null, again: dare }} />
    </div>
      <ConfirmHost />
      {call && !dueling && (
        <section className="fight-call" role="alertdialog" aria-label={t.fight.calls(call.from.name)}>
          <b>⚔️ {t.fight.calls(call.from.name)}</b>
          <p>{w.fun}</p>
          <div className="row">
            <button className="walk-gold" onClick={() => arena.answer(call.id, true)}>{t.fight.accept} · {left}</button>
            <button onClick={() => arena.answer(call.id, false)}>{t.fight.refuse}</button>
          </div>
        </section>
      )}
    </>
  );
}
