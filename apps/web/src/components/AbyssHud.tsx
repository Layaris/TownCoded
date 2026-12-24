import { townNow } from '../townClock';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ABYSS_FLOORS, FIGHT_CLASSES, ITEM_BY_ID, RULES, YOKAI, abyssWeek, classOf, familiarFor, familiarName, palKind, sayAbyss, type AbyssBoss, type AbyssCard, type AbyssRow, type FightClass, type Ofuda } from '@towncoded/shared';
import { api } from '../api';
import { ready } from '../audio/mixer';
import { classSound } from '../classSfx';
import { abyssSound, usePitSounds } from '../pitSfx';
import { duration, useLang } from '../i18n';
import { whyNot } from '../why';
import { shopThumbPath } from '../shopThumbs';
import { heroSpot, joinGate, onPit, useCalls, useParty, usePit, type Descent, type FoeSeen } from '../three/abyss';
import { onFight, onRefused, sayWord } from '../three/fights';
import { specialFor, specialOf } from '../three/fightStyles';
import { CLASS_COLORS } from '../three/skills';
import { ClassBadge, SkillMeter, lastClass, rememberClass } from './ClassPick';
import { FightHands } from './FightHud';
import { dropConfirm } from './ConfirmHost';
import { WalkSign } from './WalkSign';
import { clock } from './clock';
import './abyss.css';

/** The words of the pagoda on the screen: the gate, the health of everybody, the talismans, the end. The rooms are in `AbyssScene`. */

const act = <T,>(handle: string, body: Record<string, unknown>) => api.post<T>('/session/act', { action: 'abyss', handle, ...body });
const bossName = (id: AbyssBoss, lang: 'en' | 'it') => YOKAI.find((y) => y.id === id)!.name[lang];
const bossTint = (id: AbyssBoss) => YOKAI.find((y) => y.id === id)!.color;
/** The first word is its name; the rest says what it is. */
const short = (name: string) => name.split(/[\s,]/)[0]!;
const seconds = (until: number) => Math.max(0, Math.ceil((until - performance.now()) / 1000));

const SIGNS: Record<Ofuda, string> = {
  echo: 'M7 12a5 5 0 0 1 5-5M4 12a8 8 0 0 1 8-8M12 9.5 15.500 13 12 16.500M15.500 13H9M20 5v14',
  trail: 'M12 3c.8 3.500 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500.3 1.300 1 1.900 1.600 2.100C10.500 8 11 5.500 12 3ZM4 21h16',
  frost: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500',
  glass: 'M12 20C6 16 3.500 12.500 4 8.800 4.500 5 9.500 4 12 8c2.500-4 7.500-3 8 .8.5 3.700-2 7.200-8 11.200ZM12 8l-2 4 3.500 1.500L12 17',
  tea: 'M5 11h12v3a6 6 0 0 1-12 0ZM17 12h2a2 2 0 0 1 0 4h-2.500M8 8c-1-1.500 1-2.500 0-4M12 8c-1-1.500 1-2.500 0-4',
  leech: 'M19 14.500A8 8 0 1 1 10.500 4a6.500 6.500 0 0 0 8.500 10.500ZM16 4.500c1.500 2 2.200 3 2.200 4a2.200 2.200 0 0 1-4.400 0c0-1 .7-2 2.200-4Z',
  heavy: 'M6 10h11a3 3 0 0 1 3 3v2a5 5 0 0 1-5 5H9a4 4 0 0 1-4-4v-5a1 1 0 0 1 1-1ZM9 10V6.500a1.500 1.500 0 0 1 3 0V10M12 10V5.500a1.500 1.500 0 0 1 3 0V10M3 3l2 2M20 3l-2 2',
  spark: 'M13 2.500 5.500 13.500H11L10 21.500 18.500 10H13Z',
  shell: 'M3.500 16a8.500 8.500 0 0 1 17 0ZM12 7.500v8.500M8 9l-1.500 7M16 9l1.500 7M3 19h18',
  wind: 'M3 9h10a2.500 2.500 0 1 0-2.500-2.500M3 13h14a2.500 2.500 0 1 1-2.500 2.500M3 17h6a2 2 0 1 1-2 2',
};
const OfudaSign = ({ of }: { of: Ofuda }) => <svg className="ofuda-sign" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[of]} /></svg>;

/** Redraws a few times a second: bars and clocks. */
function useBeat(ms: number, on = true) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => tick((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms, on]);
}

// ---------------------------------------------------------------------------
// The gate

/** The five classes in a row: the one chosen here is seen by the friends too. */
function Classes({ value, onPick }: { value: FightClass; onPick: (c: FightClass) => void }) {
  const { t } = useLang();
  const w = t.fight.classes;
  return (
    <div className="abyss-classes" role="group" aria-label={t.abyss.pickClass}>
      {FIGHT_CLASSES.map((c) => (
        <button key={c} aria-pressed={c === value} title={w.names[c]} style={{ ['--cls' as string]: CLASS_COLORS[c] }} onClick={() => onPick(c)}>
          <img src={`/assets/classi/${c}-3.webp`} alt="" width={120} height={150} />
          <b>{w.names[c]}</b>
        </button>
      ))}
    </div>
  );
}

/** Waiting at the gate with whoever comes along. */
export function PartyCard({ onFocus }: { onFocus: () => void }) {
  const { t } = useLang();
  const w = t.abyss;
  const party = useParty();
  const [cls, setCls] = useState(lastClass);
  useBeat(500, !!party);
  const id = party?.v.id;
  useEffect(() => {
    if (id == null) return;
    void ready('abyss', 'fight', 'aura', 'special');
    sayWord(`{"c":"${lastClass()}"}`);
  }, [id]);
  if (!party) return null;
  const host = party.me === 0, many = party.v.who.length;
  return (
    <section className="walk-card abyss-party" aria-label={w.party} data-hard={party.v.hard}>
      <h2>{w.title}{party.v.hard && <em>{w.hard}</em>}</h2>
      <ul>
        {party.v.who.map((h, i) => <li key={h.handle}><ClassBadge cls={classOf(h.cls) ?? null} /><b>{h.name}</b>{i === 0 && <small>{w.host}</small>}</li>)}
        {Array.from({ length: RULES.abyss.party - many }, (_, i) => <li key={i} data-empty="true" />)}
      </ul>
      <h3>{w.pickClass}</h3>
      <Classes value={cls} onPick={(c) => {
        setCls(c);
        rememberClass(c);
        sayWord(`{"c":"${c}"}`);
        classSound('picked');
      }} />
      <div className="row">
        {host ? <button className="walk-gold" onClick={() => {
          sayWord(sayAbyss('go'));
          onFocus();
        }}>{many > 1 ? w.go : w.alone}</button> : <span className="abyss-wait">{w.waiting(party.v.who[0]!.name)}</span>}
        <button onClick={() => {
          sayWord(sayAbyss('leave'));
          onFocus();
        }}>{w.giveUp} · {seconds(party.until)}</button>
      </div>
    </section>
  );
}

type Card = AbyssCard & { endsAt: number; shop: { id: string; seals: number; owned: boolean }[] };

/** The panel of the gate: what waits below this week, how many descents are left, prizes, seals and the fastest. */
export function AbyssPanel({ handle, onClose }: { handle: string; onClose: () => void }) {
  const { t, lang } = useLang();
  const w = t.abyss;
  const [card, setCard] = useState<Card | null>(null);
  const [note, setNote] = useState('');
  const [hard, setHard] = useState(false);
  const [tab, setTab] = useState<'go' | 'prizes' | 'shop' | 'best'>('go');
  const [busy, setBusy] = useState(false);
  const why = (e: unknown) => setNote(whyNot(e, t, w.errors));
  useEffect(() => {
    let on = true;
    act<Card>(handle, { step: 'view' }).then((c) => on && setCard(c)).catch((e) => on && why(e));
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);
  const A = RULES.abyss.prize;
  const buy = async (id: string) => {
    setBusy(true);
    try {
      setCard(await act<Card>(handle, { step: 'buy', item: id }));
      setNote(w.bought(ITEM_BY_ID.get(id)?.name[lang] ?? id));
      abyssSound('lift');
    } catch (e) {
      why(e);
    }
    setBusy(false);
  };
  return (
    <section className="walk-card fight-panel abyss-panel" aria-label={w.title} style={card ? { ['--boss' as string]: bossTint(card.boss) } : undefined}>
      <button className="fight-close" aria-label={w.close} onClick={onClose}><WalkSign of="close" /></button>
      <h2>{w.title}</h2>
      {!card ? <p>{note || '…'}</p> : (
        <>
          <div className="abyss-now">
            <img src={`/assets/towncoded-3d-v1/abissi/${card.boss}-1.webp`} alt="" width={132} height={132} />
            <div>
              <small>{w.boss}</small><b>{bossName(card.boss, lang)}</b>
              <small>{w.curse}</small><b className="abyss-curse">{w.curses[card.curse][0]}</b><span>{w.curses[card.curse][1]}</span>
            </div>
          </div>
          <div className="abyss-tabs" role="group" aria-label={w.title}>
            {([['go', t.abyss.short], ['prizes', w.prizes.split(' ')[0]!], ['shop', w.seals(card.seals)], ['best', t.fight.week]] as const).map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => (setTab(id), setNote(''))}>{label}</button>)}
          </div>
          {tab === 'go' && (
            <>
              <p>{w.intro}</p>
              <p className="abyss-left" data-none={card.left <= 0}><b>{card.left > 0 ? w.left(card.left) : w.none}</b> <small>{w.more(card.more)}</small></p>
              <button className="abyss-hard" aria-pressed={hard} disabled={!card.hard} onClick={() => setHard((v) => !v)}><b>{w.hard}</b><small>{card.hard ? w.hardHow : w.hardLocked}</small></button>
              <button className="walk-gold abyss-open" disabled={card.left <= 0} onClick={() => {
                sayWord(sayAbyss(hard ? 'open-hard' : 'open'));
                onClose();
              }}>{w.open}</button>
              <p><small>{w.opening} {w.ends(duration(card.endsAt - townNow(), lang))}</small></p>
            </>
          )}
          {tab === 'prizes' && (
            <>
              <p>{w.prizesHow}</p>
              <ol className="abyss-floors">
                {ABYSS_FLOORS.map((f, i) => <li key={f} data-got={card.paid.includes(i + 1)}><b>{i + 1}</b><span>{w.floors[f][0]}</span><em>{card.paid.includes(i + 1) ? w.taken : `${A.ki[i]} Ki`}</em></li>)}
              </ol>
              <p>{w.boss}: {w.tokens(A.tokens)}, {w.seals(A.seals)} {w.bossPrize} <b>{w.masks(card.masks.length)}</b></p>
              <p>{w.deepPrize}</p>
              <p>{w.hardPrize(A.hardKi, A.hardTokens, A.hardSeals)}{card.hardPaid && ` (${w.taken})`}</p>
            </>
          )}
          {tab === 'shop' && (
            <>
              <p>{w.shopHow} <b>{w.mine(card.seals)}.</b></p>
              <ul className="abyss-shop">
                {card.shop.map((i) => (
                  <li key={i.id}>
                    <img src={shopThumbPath(i.id)} alt="" loading="lazy" width={72} height={72} />
                    <span><b>{ITEM_BY_ID.get(i.id)?.name[lang]}</b><small>{w.seals(i.seals)}</small></span>
                    <button className={i.owned ? undefined : 'walk-gold'} disabled={busy || i.owned || card.seals < i.seals} onClick={() => void buy(i.id)}>{i.owned ? w.owned : w.buy}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {tab === 'best' && ([['solo', card.solo, card.best.solo], ['team', card.team, card.best.team]] as const).map(([k, rows, best]) => (
            <div key={k} className="abyss-best">
              <h3>{w[k]}</h3>
              {rows.length ? <ol>{rows.map((r: AbyssRow) => <li key={r.handles.join()} className={r.handles.includes(handle) ? 'mine' : undefined}><span>{r.names.join(', ')}{r.hard && <em>{w.hard}</em>}</span><b>{clock(r.ms)}</b></li>)}</ol> : <p>{w.empty}</p>}
              {best != null && <p><small>{w.best(clock(best))}</small></p>}
            </div>
          ))}
          {tab === 'best' && (
            <div className="abyss-best">
              <h3>{w.deepBoard}</h3>
              {card.deep.length ? <ol>{card.deep.map((r) => <li key={r.handle} className={r.handle === handle ? 'mine' : undefined}><span>{r.name}</span><b>{w.floor(r.floor)}</b></li>)}</ol> : <p>{w.deepNobody}</p>}
            </div>
          )}
          {note && <p className="abyss-note" role="status">{note}</p>}
        </>
      )}
    </section>
  );
}

/** Somebody on this island is going down: one tap to go with them. */
export function AbyssCalls({ me, onGo }: { me: string | null; onGo: () => void }) {
  const { t } = useLang();
  const w = t.abyss;
  const calls = useCalls();
  const down = usePit(), party = useParty();
  const [no, setNo] = useState<number[]>([]);
  useBeat(500, calls.length > 0);
  const call = calls.find((c) => !no.includes(c.id) && c.until > performance.now() && c.who.length < RULES.abyss.party && !c.who.some((p) => p.handle === me));
  if (!me || !call || down || party) return null;
  const title = w.calls(call.who[0]!.name, call.hard);
  // Outside the page of the island, that on foot hides everything of its own.
  return createPortal(
    <section className="fight-call abyss-call" role="alertdialog" aria-label={title} data-hard={call.hard}>
      <b><GateSign /> {title}</b>
      <p>{w.callHow}</p>
      <div className="row">
        <button className="walk-gold" onClick={() => {
          onGo();
          // Whoever is inside a home comes out first: the gate is on the island.
          setTimeout(() => joinGate(call.id), 350);
        }}>{w.join} · {seconds(call.until)}</button>
        <button onClick={() => setNo((v) => [...v, call.id])}>{w.notNow}</button>
      </div>
    </section>,
    document.body,
  );
}
/** The gate, small: a torii upside down. */
export const GateSign = () => <svg className="abyss-gate" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19.500c6-1.500 12-1.500 18 0M5 15.500h14M7.500 19V4M16.500 19V4M12 15.500v3" /></svg>;

// ---------------------------------------------------------------------------
// Down there

type Shout = { id: number; text: string; sub?: string; tone?: 'gold' | 'sky' | 'red'; ms: number };
/** What happened, large in the middle, one thing at a time. */
function Voice({ p }: { p: Descent }) {
  const { t, lang } = useLang();
  const w = t.abyss;
  const [shout, setShout] = useState<Shout | null>(null);
  const [cut, setCut] = useState<{ id: number; name: string; who: string; color: string; dark: string } | null>(null);
  const serial = useRef(0);
  const say = (text: string, tone?: Shout['tone'], ms = 1300, sub?: string) => setShout({ id: ++serial.current, text, tone, ms, sub });
  useEffect(() => onPit((e, d) => {
    const name = (i: number) => d.v.who[i]?.name ?? '';
    if (e.k === 'word') say(w.words[e.what] ?? '', e.what === 'exposed' || e.what === 'found' || e.what === 'spill' ? 'gold' : 'red');
    else if (e.k === 'phase') say(w.phase(e.n), 'red', 1700);
    else if (e.k === 'unison') say(w.unison, 'sky');
    else if (e.k === 'charm' && e.who === d.me) say(w.charm, 'gold', 1700);
    else if (e.k === 'lift') say(w.lifted(name(e.who)), 'gold', 1400);
    else if (e.k === 'out' && e.who !== d.me) say(w.fell(name(e.who)), 'red', 1300);
  }), [lang]);
  useEffect(() => onFight(({ pit, me, e }) => {
    if (!pit) return;
    if (e.k === 'hit' && e.who === me && e.how === 'parry') say(t.fight.parry, 'gold', 700);
    if (e.k === 'move' && e.m === 'special' && e.who < RULES.abyss.party) {
      const s = specialFor(p.v.who[e.who]);
      if (e.who === me) setCut({ id: ++serial.current, name: s.name[lang], who: p.v.who[e.who]!.name, color: s.color, dark: s.dark });
    }
  }), [p, lang]);
  useEffect(() => {
    if (!shout) return;
    const id = setTimeout(() => setShout((s) => (s === shout ? null : s)), shout.ms);
    return () => clearTimeout(id);
  }, [shout]);
  useEffect(() => {
    if (!cut) return;
    const id = setTimeout(() => setCut((c) => (c === cut ? null : c)), 1150);
    return () => clearTimeout(id);
  }, [cut]);
  return (
    <div className="fight-voice" aria-live="polite">
      {shout && p.v.phase === 'play' && <div className="fight-shout abyss-shout" key={shout.id} data-tone={shout.tone}><b>{shout.text}</b>{shout.sub && <small>{shout.sub}</small>}</div>}
      {cut && <div className="fight-cut" key={cut.id} data-left="true" style={{ ['--c' as string]: cut.color, ['--d' as string]: cut.dark }}><p><small>{cut.who}</small><b>{cut.name}</b></p></div>}
    </div>
  );
}

const Bar = ({ part, low, children, ...rest }: { part: number; low?: boolean; children?: ReactNode; className?: string; style?: CSSProperties }) => {
  const width = `${Math.max(0, Math.min(1, part)) * 100}%`;
  return <div {...rest} className={`abyss-bar ${rest.className ?? ''}`} data-low={low}><em style={{ width }} /><i style={{ width }} />{children}</div>;
};

/** The big one of the floor: its name, its health, and where it changes. */
function Giant({ f, name, steps }: { f: FoeSeen | undefined; name: string; steps?: boolean }) {
  return (
    <div className="abyss-giant" data-gone={!f || undefined}>
      <b>{name}</b>
      <Bar part={f ? f.hp / f.max : 0} className="big">{steps && RULES.abyss.boss.phases.map((k) => <u key={k} style={{ left: `${k * 100}%` }} />)}</Bar>
    </div>
  );
}

function Goal({ p }: { p: Descent }) {
  const { t, lang } = useLang();
  const w = t.abyss;
  const { kind } = p.plan, { boss } = p;
  if (p.v.phase !== 'play') return null;
  const foes = [...p.foes.values()];
  if (kind === 'boss') return <div className="abyss-goal"><Giant f={foes.find((f) => f.kind === boss)} name={bossName(boss, lang)} steps /></div>;
  if (kind === 'twins') return <div className="abyss-goal" data-two="true">{(['red', 'blue'] as const).map((k) => <Giant key={k} f={foes.find((f) => f.kind === k)} name={w.twins[k]!} />)}</div>;
  return (
    <div className="abyss-goal">
      <b className="abyss-count">{kind === 'dark' ? w.fires(p.fires.size, p.plan.fires?.length ?? 0) : kind === 'parade' ? `${w.hold} · ${w.foes(p.v.foes)}` : w.foes(p.v.foes)}</b>
    </div>
  );
}

/** Everybody's health: ours large, the friends' under it. */
function Party({ p }: { p: Descent }) {
  const { t } = useLang();
  const w = t.abyss;
  const me = p.v.who[p.me]!;
  // A press without enough energy: the bar trembles, as in the duels.
  const [no, setNo] = useState(0);
  useEffect(() => onRefused(() => setNo((n) => n + 1)), []);
  const mate = (h: typeof me, i: number) => (
    <li key={h.handle} data-state={h.state}>
      <span><ClassBadge cls={h.cls ?? null} />{h.name}{h.state === 'down' && <b> {Math.max(0, Math.ceil((RULES.abyss.down.ms - (performance.now() - (p.down.get(i) ?? 0))) / 1000))}</b>}</span>
      <Bar part={h.hp / h.max} low={h.hp <= 25} />
    </li>
  );
  return (
    <div className="abyss-team">
      <div className="abyss-me" data-state={me.state}>
        <span className="abyss-name"><ClassBadge cls={me.cls ?? null} /><b>{me.name}</b>{me.charm && <svg className="abyss-charm" viewBox="0 0 24 24" role="img" aria-label={t.abyss.charm}><path d="M8 7h8l2 3v10H6V10ZM12 7V3.500M9.500 4.500 12 7l2.500-2.500M9.500 13h5M9.500 16h5" /></svg>}</span>
        <Bar part={me.hp / me.max} low={me.hp <= 25} className="mine"><small>{me.hp}</small></Bar>
        <div className="fight-kis"><div className="fight-ki" key={no} data-no={no > 0} data-full={p.bout.ki[p.me]! >= RULES.fight.ki} style={{ ['--ki' as string]: specialOf(me.aura).color }}><i style={{ width: `${p.bout.ki[p.me]}%` }} /></div><SkillMeter ki={p.bout.ki[p.me]!} /></div>
        <PalButton p={p} />
        {me.ofuda.length > 0 && <span className="abyss-ofudas">{me.ofuda.map((o, i) => <i key={i} title={`${w.ofuda[o][0]}: ${w.ofuda[o][1]}`}><OfudaSign of={o} /></i>)}</span>}
      </div>
      {p.v.who.length > 1 && <ul>{p.v.who.map((h, i) => (i === p.me ? null : mate(h, i)))}</ul>}
    </div>
  );
}

/** The familiar that came along: one help, then it rests until the next boss is past. */
function PalButton({ p }: { p: Descent }) {
  const { t, lang } = useLang();
  const w = t.abyss, me = p.v.who[p.me]!, pal = me.pal;
  if (!pal) return null;
  const f = familiarFor(pal.model), name = familiarName(pal.model, pal.stage === 3 ? 1e9 : 0, lang), can = !pal.used && me.state === 'up' && p.v.phase === 'play';
  return (
    <button className="abyss-pal" disabled={!can} data-used={pal.used} title={w.palDoes[palKind(pal.model)]} aria-label={`${name}: ${pal.used ? w.palRests : w.palDoes[palKind(pal.model)]}`} style={{ ['--pal' as string]: f.color }} onClick={() => sayWord(sayAbyss('pal'))}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12c3 0 5.500 2.700 5.500 5.300 0 1.900-1.400 2.900-3 2.700-1-.1-1.600-.4-2.500-.4s-1.500.3-2.500.4c-1.600.2-3-.8-3-2.700C6.500 14.700 9 12 12 12Z" /><ellipse cx="5" cy="11" rx="1.900" ry="2.500" /><ellipse cx="9.300" cy="6.300" rx="2" ry="2.700" /><ellipse cx="14.700" cy="6.300" rx="2" ry="2.700" /><ellipse cx="19" cy="11" rx="1.900" ry="2.500" /></svg>
      <b>{name}</b>{pal.used ? <small>{w.palRests}</small> : <><kbd className="fight-mouse">T</kbd><kbd className="fight-pad">R3</kbd></>}
    </button>
  );
}

/** One talisman out of three. The keys 1, 2 and 3 choose too. */
function Pick({ p }: { p: Descent }) {
  const { t } = useLang();
  const w = t.abyss;
  const offer = p.v.offer ?? [];
  const done = !!p.v.who[p.me]?.picked;
  const [sent, setSent] = useState<number | null>(null);
  const choose = (n: number) => {
    if (done || sent != null || !offer[n]) return;
    setSent(n);
    sayWord(sayAbyss(`pick${n}` as 'pick0'));
    abyssSound('pick');
  };
  const latest = useRef(choose);
  latest.current = choose;
  // The same keys were striking a moment ago: a last blow must not choose.
  const since = useRef(performance.now());
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.('input,textarea')) return;
      const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (n < 0) return;
      e.preventDefault();
      if (!e.repeat && performance.now() - since.current > 900) latest.current(n);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const left = Math.max(0, p.until - performance.now());
  return (
    <section className="abyss-pick" aria-label={w.pick}>
      <h2>{w.pick}</h2>
      <p>{done || sent != null ? (p.v.who.length > 1 ? w.picked : '') : w.pickHow}</p>
      <div>
        {offer.map((o, i) => (
          <button key={o} className="ofuda" aria-pressed={sent === i} disabled={done || sent != null} style={{ ['--n' as string]: i }} onClick={() => choose(i)}>
            <OfudaSign of={o} />
            <b>{w.ofuda[o][0]}</b>
            <span>{w.ofuda[o][1]}</span>
            <kbd>{i + 1}</kbd>
          </button>
        ))}
      </div>
      <i className="abyss-time" style={{ ['--part' as string]: left / RULES.abyss.pickMs }} />
    </section>
  );
}

/** The end of a descent: how far, how long, and what was won. */
function End({ p, onLeave }: { p: Descent; onLeave: () => void }) {
  const { t, lang } = useLang();
  useEffect(() => dropConfirm(), []);
  const w = t.abyss;
  const { won, floor } = p.v.end ?? { won: false, floor: p.v.floor }, z = p.prize;
  const deep = !won && floor > 6, wants = p.v.who[p.me]!.picked, left = seconds(p.until);
  const item = z?.item ? ITEM_BY_ID.get(z.item) : null;
  return (
    <section className="walk-card abyss-end" data-won={won} aria-live="polite">
      <h2>{won ? w.won : deep ? w.deepEnd(floor) : w.lost}</h2>
      <p>{deep ? w.deepEndHow : won ? w.wonHow(bossName(p.boss, lang)) : w.lostHow(floor)}</p>
      {!deep && <ol className="abyss-steps" aria-label={w.floor(floor)}>{ABYSS_FLOORS.map((f, i) => <li key={f} data-on={won || i + 1 < floor} data-here={!won && i + 1 === floor} />)}</ol>}
      {won && <p className="abyss-ms">{w.time} <b>{clock(z?.ms ?? p.v.ms)}</b>{z?.best && <em>{w.record}</em>}</p>}
      {won && z && (
        <ul className="abyss-got">
          {z.ki > 0 && <li>{w.gain(z.ki)}</li>}
          {z.tokens > 0 && <li>{w.tokens(z.tokens)}</li>}
          {z.seals > 0 && <li>{w.seals(z.seals)}</li>}
          {!z.ki && !z.tokens && !z.seals && !item && <li data-none="true">{w.nothing}</li>}
        </ul>
      )}
      {item && <p className="abyss-item"><img src={shopThumbPath(item.id)} alt="" width={96} height={96} /><b>{w.newMask(item.name[lang])}</b></p>}
      {z?.help && <p>{w.helped}</p>}
      {won && <p className="abyss-below">{wants ? w.deepWait : w.deepHow}</p>}
      <div className="row">
        {won && !wants && <button className="walk-gold" onClick={() => {
          sayWord(sayAbyss('deep'));
          abyssSound('pick');
        }}>{w.deepGo} · {left}</button>}
        <button className={won ? undefined : 'walk-gold'} onClick={onLeave}>{w.back}</button>
      </div>
    </section>
  );
}

/** Everything on the screen during a descent. */
export function PitHud({ help, onHelp, onLeave }: { help: boolean; onHelp: (open: boolean) => void; onLeave: () => void }) {
  const { t, lang } = useLang();
  const w = t.abyss;
  const p = usePit();
  useBeat(150, !!p);
  useEffect(() => void ready('abyss', 'fight', 'aura', 'special'), []);
  usePitSounds(p);
  // The red of a blow taken, at the edges of the screen.
  const hp = p?.v.who[p.me]?.hp ?? 0, before = useRef(hp);
  const [hurt, setHurt] = useState(0);
  useEffect(() => {
    if (hp < before.current) setHurt((n) => n + 1);
    before.current = hp;
  }, [hp]);
  // The keys are shown the first time only; "?" brings them back.
  const first = p?.v.phase === 'ready' && p.v.floor === 1;
  useEffect(() => {
    if (!first) return;
    let seen = false;
    try {
      seen = !!localStorage.getItem('tc_abyss_keys2');
      localStorage.setItem('tc_abyss_keys2', '1');
    } catch {
      // private window: shown every time
    }
    onHelp(!seen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);
  if (!p) return null;
  const { phase, floor } = p.v, me = p.v.who[p.me]!, kind = p.plan.kind, { boss } = p, { curse } = abyssWeek(p.v.week);
  if (phase === 'over') return <End p={p} onLeave={onLeave} />;
  const holds = p.lamp?.by === p.me, now = performance.now();
  const fallen = p.v.who.findIndex((h, i) => i !== p.me && h.state === 'down');
  const gain = p.gain && now - p.gain.at < 4200 ? p.gain : null;
  const left = seconds(p.until), at = heroSpot(p, p.me);
  const reach = holds || (!!at && !!p.lamp && p.lamp.by == null && Math.hypot(at.x - p.lamp.x, at.z - p.lamp.z) < RULES.abyss.light.reach);
  return (
    <>
      {hurt > 0 && <i key={hurt} className="abyss-hurt" />}
      <Party p={p} />
      <Goal p={p} />
      {phase === 'ready' && (
        <div className="abyss-title" key={floor} data-hard={p.v.hard}>
          <small>{w.floor(floor)}{p.v.hard && ` · ${w.hard}`}</small>
          <h2>{kind === 'boss' ? short(bossName(boss, lang)) : w.floors[kind][0]}</h2>
          <p>{kind === 'boss' ? w.bossHow[boss] : w.floors[kind][1]}</p>
          {floor === 1 && me.pal && <p className="abyss-pal-how">{w.palHow(familiarName(me.pal.model, me.pal.stage === 3 ? 1e9 : 0, lang))} {w.palDoes[palKind(me.pal.model)]}</p>}
          {floor === 1 && <p className="abyss-curse">{w.curses[curse][0]}. {w.curses[curse][1]}</p>}
          {left <= 3 && left > 0 && <b key={left}>{left}</b>}
        </div>
      )}
      {phase === 'pick' && <Pick p={p} />}
      {gain && (gain.prize.ki > 0 || gain.prize.tokens > 0 || gain.prize.deepest) && <p className="abyss-gain" key={gain.at}>{gain.prize.ki > 0 ? w.gain(gain.prize.ki) : gain.prize.tokens > 0 ? `+${w.tokens(gain.prize.tokens)}` : w.deepest}</p>}
      <Voice p={p} />
      {phase === 'play' && me.state === 'down' && <div className="abyss-down"><b>{w.down}</b><span>{w.downHow(Math.max(0, Math.ceil((RULES.abyss.down.ms - (now - (p.down.get(p.me) ?? now))) / 1000)))}</span></div>}
      {phase === 'play' && me.state === 'out' && <div className="abyss-down" data-out="true"><b>{w.out}</b><span>{w.outHow}</span></div>}
      {phase === 'play' && me.state === 'up' && fallen >= 0 && <p className="walk-hint abyss-lift" role="status">{w.lift(p.v.who[fallen]!.name)}</p>}
      {phase === 'play' && me.state === 'up' && kind === 'dark' && reach && (
        <button className="walk-gold abyss-lamp" onClick={() => sayWord(sayAbyss('lamp'))}>{holds ? w.lampDrop : w.lampTake}<kbd className="fight-mouse">G</kbd><kbd className="fight-pad">L3</kbd></button>
      )}
      {phase === 'play' && holds && <p className="walk-hint abyss-lift" role="status">{w.lampFire}</p>}
      {me.state !== 'out' && phase !== 'pick' && <FightHands ki={p.bout.ki[p.me]!} aura={me.aura} move={me.move} help={help} ranged />}
    </>
  );
}
