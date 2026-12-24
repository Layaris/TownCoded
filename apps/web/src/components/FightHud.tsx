import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CLASS_SKILLS, FIGHT_STYLES, RULES, fightLevel, fightPrize, isMaster, other, type FightGain, type FightView, type Side,
} from '@towncoded/shared';
import { useLang } from '../i18n';
import { ready } from '../audio/mixer';
import { fightSound } from '../sfx';
import { fightOf, hands, kept, liveFights, myFight, onFight, onRefused, power, press, useFights, type Live } from '../three/fights';
import { specialFor, specialOf } from '../three/fightStyles';
import { fightAct, Growth, StyleIcon, wearStyle } from './FightStyles';
import { ClassBadge, ClassPick, SkillButton, SkillMeter, cast } from './ClassPick';
import { myClass } from '../three/skills';
import { classSound } from '../classSfx';
import { PracticePrize } from './Practice';
import { CrowdBets, MyBet } from './CrowdBets';
import { KiOutcome, paidBet, useBets, useFightKi } from './Stakes';
import './fight.css';

/** Names, health, energy, rounds won and the clock. The same for who fights and who watches. */
export function FightBars({ live, small, children }: { live: Live; small?: boolean; children?: ReactNode }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, []);
  // A press without enough energy: the bar trembles, or the key would seem broken.
  const [no, setNo] = useState(0);
  useEffect(() => (live.me == null ? undefined : onRefused(() => setNo((n) => n + 1))), [live.me]);
  const { t } = useLang();
  const { f } = live;
  // Whoever plays reads their own bar on the left.
  const left: Side = live.me ?? 0;
  const seconds = f.phase === 'go' ? Math.max(0, Math.ceil((live.until - performance.now()) / 1000)) : f.phase === 'ready' ? RULES.fight.roundMs / 1000 : 0;
  const half = (s: Side) => (
    <div className="fight-half" data-side={s === left ? 'left' : 'right'}>
      <b><span className="fight-name"><ClassBadge cls={f.who[s].cls ?? (s === live.me ? myClass() : null)} />{f.who[s].name}</span><span className="fight-wins" aria-label={`${f.wins[s]}`}>{[0, 1].map((i) => <i key={i} data-on={f.wins[s] > i} />)}</span></b>
      <div className="fight-hp" data-low={f.hp[s] <= 25}><i style={{ width: `${f.hp[s]}%` }} /><em style={{ width: `${f.hp[s]}%` }} /></div>
      <div className="fight-kis"><div className="fight-ki" key={s === live.me ? no : 0} data-no={s === live.me && no > 0} data-full={f.ki[s] >= RULES.fight.ki} style={{ ['--ki' as string]: specialOf(f.who[s].aura).color }}><i style={{ width: `${f.ki[s]}%` }} /></div>{s === live.me && <SkillMeter ki={f.ki[s]} />}</div>
    </div>
  );
  return (
    <section className="fight-bars" data-small={small} aria-label={`${f.who[left].name} ${f.hp[left]}, ${f.who[other(left)].name} ${f.hp[other(left)]}`}>
      {half(left)}
      <div className="fight-clock" data-last={f.phase === 'go' && seconds <= 10}>{seconds || '–'}{!!f.stake && <small aria-label={`${t.fight.stake.pot}: ${t.fight.stake.ki(fightPrize(f.stake))}`}>{t.fight.stake.ki(fightPrize(f.stake))}</small>}</div>
      {half(other(left))}
      {children}
    </section>
  );
}

type Shout = { id: number; text: string; sub?: string; tone?: string; ms: number };
/** The big words in the middle of the screen, and the band with the name of a special move. */
export function FightVoice({ id }: { id: number }) {
  const { t, lang } = useLang();
  const w = t.fight;
  useFights();
  const live = liveFights().find((l) => l.f.id === id);
  const [shout, setShout] = useState<Shout | null>(null);
  const [cut, setCut] = useState<{ id: number; name: string; who: string; color: string; dark: string; left: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const serial = useRef(0);
  // The voices of the duel come while the two take their places.
  useEffect(() => void ready('fight', 'aura', 'special'), []);
  const say = (text: string, ms = 1100, sub?: string, tone?: string) => setShout({ id: ++serial.current, text, sub, tone, ms });
  const told = useRef(new Set<number>());
  useEffect(() => onFight(({ duel: l, e }) => {
    if (l?.f.id !== id) return;
    // The first ability gives the class away: said once, large.
    if (e.k === 'skill' && !told.current.has(e.who)) {
      told.current.add(e.who);
      const k = w.classes, side = e.who as Side, cls = l.f.who[side].cls;
      say(`${k.skills[e.s][0]}!`, 1700, side === l.me ? k.known(l.f.who[other(side)].name) : cls ? k.is(l.f.who[side].name, k.names[cls]) : undefined, 'sky');
      classSound('reveal', l.me == null ? 0.6 : 1);
    }
    if (e.k === 'hit' && e.how === 'parry') say(e.shot ? w.back : w.parry, 800, undefined, 'gold');
    // Too many blows in a row: from here the hands answer again.
    if (e.k === 'hit' && e.breath && e.who === l.me) say(w.breathe, 700, undefined, 'gold');
    if (e.k === 'hit' && e.how === 'dodge') say(w.dodge, 700, undefined, 'sky');
    if (e.k === 'move' && e.m === 'special') {
      const s = specialFor(l.f.who[e.who as Side]);
      setCut({ id: ++serial.current, name: s.name[lang], who: l.f.who[e.who as Side].name, color: s.color, dark: s.dark, left: e.who === (l.me ?? 0) });
    }
    if (e.k === 'end' && e.how !== 'left') say(e.how === 'fall' ? w.fall : e.how === 'hp' ? 'KO!' : w.time, 3400, e.winner == null ? w.evenRound : w.roundTo(l.f.who[e.winner].name), 'red');
  }), [id, lang]);
  useEffect(() => {
    if (!shout) return;
    const timer = setTimeout(() => setShout((s) => (s === shout ? null : s)), shout.ms);
    return () => clearTimeout(timer);
  }, [shout]);
  useEffect(() => {
    if (!cut) return;
    const timer = setTimeout(() => setCut((c) => (c === cut ? null : c)), 1150);
    return () => clearTimeout(timer);
  }, [cut]);
  const phase = live?.f.phase;
  const round = live?.f.round;
  useEffect(() => {
    if (phase === 'go') {
      say(w.go, 800, undefined, 'gold');
      fightSound('gong');
    }
    if (phase !== 'ready') return setCount(0);
    const timer = setInterval(() => {
      const l = liveFights().find((x) => x.f.id === id);
      setCount(l ? Math.min(3, Math.max(1, Math.ceil((l.until - performance.now()) / 1000))) : 0);
    }, 80);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round]);
  if (!live) return null;
  return (
    <div className="fight-voice" aria-live="polite">
      {phase === 'ready' && count > 0 && <div className="fight-shout" key={`${round}-${count}`} data-tone="gold"><small>{round === RULES.fight.rounds ? w.last : w.round(round!)}</small><b>{count}</b></div>}
      {phase !== 'ready' && shout && <div className="fight-shout" key={shout.id} data-tone={shout.tone} data-long={shout.ms > 2000}><b>{shout.text}</b>{shout.sub && <small>{shout.sub}</small>}</div>}
      {cut && (
        <div className="fight-cut" key={cut.id} data-left={cut.left} style={{ ['--c' as string]: cut.color, ['--d' as string]: cut.dark }}>
          <p><small>{cut.who}</small><b>{cut.name}</b></p>
        </div>
      )}
    </div>
  );
}

const PATHS = {
  hit: 'M6 13.5V8.6a1.6 1.6 0 0 1 3.2 0V6.9a1.6 1.6 0 0 1 3.2 0v.5a1.6 1.6 0 0 1 3.2 0v1a1.6 1.6 0 0 1 3.1.4v5.4c0 3.6-2.4 6-6 6h-1.6C8 20.2 6 17.6 6 13.5Zm3.2-3.6v2.6m3.2-3.4v3.4m3.2-2.9v2.9',
  guard: 'M12 3.5 19 6v5.4c0 4.3-2.8 7.4-7 9.1-4.2-1.7-7-4.8-7-9.1V6Z',
  aura: 'M12 3c.6 3.2 4.9 5.2 4.9 10A4.9 4.9 0 0 1 12 18a4.9 4.9 0 0 1-4.9-5c0-2.1 1-3.4 1.9-4.6.4 1.3 1 1.9 1.7 2.2C10.4 7.9 10.8 5.2 12 3ZM4.5 20.5h15',
  shot: 'M14.5 7.2a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6ZM3 9.5h4.5M2 12h4M3 14.5h4.5',
  special: 'm12 2.8 2.5 6.1 6.6.5-5 4.3 1.6 6.4-5.7-3.5-5.7 3.5 1.6-6.4-5-4.3 6.6-.5Z',
};
const Sign = ({ of }: { of: keyof typeof PATHS }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[of]} /></svg>;

/** A short press is a quick blow, a long one charges: the same for the mouse, the J key and the big button. */
const HOLD_MS = 170;
let holding: ReturnType<typeof setTimeout> | undefined;
export const attack = {
  down() {
    clearTimeout(holding);
    holding = setTimeout(() => {
      holding = undefined;
      kept.charge = true;
      press('charge');
    }, HOLD_MS);
  },
  up() {
    const waited = kept.charge;
    kept.charge = false;
    if (holding !== undefined) {
      clearTimeout(holding);
      holding = undefined;
      press('fast');
    } else if (hands.charge) press('strike');
    // The hands were never free to charge it: a quick one goes.
    else if (waited && !hands.guard) press('fast');
  },
  /** Focus lost, a menu opened: nothing stays pressed. */
  drop() {
    clearTimeout(holding);
    holding = undefined;
    kept.charge = false;
    shoot.drop();
    cast.drop();
    glow(false);
    if (hands.charge) press('strike');
    shield(false);
  },
};
/** A short press throws a small shot, a long one gathers the big one: the F key and its button. */
let gathering: ReturnType<typeof setTimeout> | undefined;
export const shoot = {
  down() {
    clearTimeout(gathering);
    gathering = setTimeout(() => {
      gathering = undefined;
      kept.gather = true;
      press('gather');
    }, HOLD_MS);
  },
  up() {
    const short = gathering !== undefined;
    clearTimeout(gathering);
    gathering = undefined;
    kept.gather = false;
    // Held, but there was not enough energy for the big one: a small one goes.
    press(!short && hands.gather ? 'blast' : 'bolt');
  },
  drop() {
    clearTimeout(gathering);
    gathering = undefined;
    kept.gather = false;
    if (hands.gather) press('relax');
  },
};
/** Holding the aura lit. */
export function glow(on: boolean) {
  power.held = on;
  if (on) press('aura');
  else if (hands.lit) press('relax');
}
/** Holding the guard up: it comes back by itself after a blow. */
export function shield(on: boolean) {
  kept.guard = on;
  press(on ? 'guard' : 'drop');
}
/** The mouse: left strikes, right guards, the wheel shoots. */
export function fightClick(button: number, down: boolean) {
  if (button === 0) (down ? attack.down : attack.up)();
  else if (button === 1) (down ? shoot.down : shoot.up)();
  else if (button === 2) shield(down);
}
/**
 * The keys of a duel. True when the key was one of them. What costs energy is on 1, 2, 3 and 4: the two abilities, the shot
 * (held: the great sphere) and the special. The letters they had before still work, and the controller speaks with those.
 */
export function fightKey(code: string, down: boolean, repeat: boolean): boolean {
  if (!/^(Key[JKLQEFUIR]|Digit[1-4])$/.test(code)) return false;
  if (repeat) return true;
  if (code === 'KeyJ') (down ? attack.down : attack.up)();
  else if (code === 'KeyK') shield(down);
  else if (code === 'KeyE' || code === 'KeyU') glow(down);
  else if (code === 'KeyF' || code === 'KeyI' || code === 'Digit3') (down ? shoot.down : shoot.up)();
  else if (code === 'KeyR') (down ? cast.down : cast.up)();
  else if (code === 'Digit1' || code === 'Digit2') down && press(code === 'Digit1' ? 'skill' : 'art');
  else if (down) press('special');
  return true;
}

/** Bars, words and the three buttons, for the spirit steered from this page. */
export function FightHud({ help, onHelp, onAgain }: { help: boolean; onHelp: (open: boolean) => void; onAgain: (handle: string, stake?: number) => void }) {
  const { t } = useLang();
  const w = t.fight;
  useFights();
  const live = myFight();
  const [over, setOver] = useState<{ f: FightView; me: Side } | null>(null);
  const ended = live?.f.phase === 'over' ? live : null;
  useEffect(() => {
    if (ended) setOver({ f: ended.f, me: ended.me! });
  }, [ended?.f.id]);
  const starting = live && live.f.phase !== 'over' ? live.f.id : null;
  const [gain, setGain] = useState<FightGain | null>(null);
  const ki = useFightKi(over?.f.id);
  useEffect(() => {
    if (!starting) return;
    setOver(null);
    setGain(null);
  }, [starting]);
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<{ type: string }>).detail;
      if (m.type === 'fight_xp') setGain(m as FightGain);
    };
    window.addEventListener('tc-fight', hear);
    return () => window.removeEventListener('tc-fight', hear);
  }, []);
  useEffect(() => () => attack.drop(), []);
  // The keys are shown before the first duel only (again when new ones come: change the name); the "?" of the walk (or H) brings them back.
  const opening = live?.f.phase === 'ready' && live.f.round === 1;
  useEffect(() => {
    if (!opening) return;
    let seen = false;
    try {
      seen = !!localStorage.getItem('tc_fight_keys4');
      localStorage.setItem('tc_fight_keys4', '1');
    } catch {
      // private window: shown every time
    }
    onHelp(!seen);
    return () => onHelp(false);
  }, [opening]);
  if (over && !starting) {
    const rival = over.f.who[other(over.me)];
    const practice = isMaster(rival.handle);
    const won = over.f.end?.winner;
    const mine = over.f.who[over.me];
    const fresh = gain && fightLevel(gain.xp) > fightLevel(gain.xp - gain.gain) ? FIGHT_STYLES[fightLevel(gain.xp) - 1] ?? null : null;
    return (
      <section className="walk-card fight-card" aria-live="polite">
        <h2>{won == null ? (over.f.end?.how === 'left' ? w.off : w.draw) : won === over.me ? w.won : w.lost}</h2>
        <p>{over.f.end?.how === 'left' ? (won === over.me ? w.leftBy(rival.name) : won == null ? w.nobody : w.youLeft) : `${over.f.wins[over.me]} – ${over.f.wins[other(over.me)]} · ${rival.name}`}</p>
        {rival.cls && <p className="class-was"><ClassBadge cls={rival.cls} /> {w.classes.was(rival.name, w.classes.names[rival.cls])}</p>}
        {ki && <KiOutcome news={ki} />}
        {gain?.practice && <PracticePrize gain={gain} />}
        {gain && (gain.gain > 0 ? (
          <>
            <p className="fight-gain">{w.styles.gain(gain.gain)}</p>
            <Growth xp={gain.xp} />
          </>
        ) : !practice && !(over.f.end?.how === 'left' && won !== over.me) && <p><small>{w.styles.enough}</small></p>)}
        {fresh && (
          <p className="fight-fresh"><StyleIcon of={fresh} /><b>{w.styles.unlocked(w.styles.names[fresh])}</b>{gain?.style !== fresh && <button onClick={() => void wearStyle(mine.handle, fresh).then((g) => setGain((v) => v && { ...v, ...g }), () => undefined)}>{w.styles.wear}</button>}</p>
        )}
        <div className="row">
          {!practice && <button className="walk-gold" onClick={() => {
            setOver(null);
            onAgain(rival.handle);
          }}>{w.again}</button>}
          {!practice && !!over.f.stake && <button onClick={() => {
            setOver(null);
            onAgain(rival.handle, over.f.stake);
          }}>{w.stake.again(over.f.stake)}</button>}
          {gain?.practice && <button className="walk-gold" onClick={() => {
            setOver(null);
            void fightAct(mine.handle, { step: 'practice', level: gain.practice!.level }).catch(() => undefined);
          }}>{w.practice.again}</button>}
          <button className={practice && !gain?.practice ? 'walk-gold' : undefined} onClick={() => setOver(null)}>{t.walk.stroll}</button>
        </div>
      </section>
    );
  }
  if (!live || live.me == null || live.f.phase === 'over') return null;
  const me = live.me;
  if (live.f.phase === 'wait') return <p className="walk-hint fight-wait" role="status">{w.waiting(live.f.who[other(me)].name)}</p>;
  if (live.f.phase === 'pick') return <ClassPick live={live} />;
  return (
    <>
      <FightBars live={live} />
      <FightVoice id={live.f.id} />
      <FightHands ki={live.f.ki[me]} aura={live.f.who[me].aura} move={live.f.who[me].move} help={help} ranged />
    </>
  );
}

/** The same lines on a joypad (`HANDS` in gamepad.ts). */
const PAD = ['X', 'X', 'LB', 'B', 'Y', 'RT', 'RB', 'RB', 'LT', 'LT'];

/** The three buttons of the hands, and what the keys do when asked. The same in a duel and on the hill. */
export function FightHands({ ki, aura, move, help, ranged }: { ki: number; aura: string | null; move?: string; help: boolean; ranged?: boolean }) {
  const { t, lang } = useLang();
  const w = t.fight;
  // A button that goes away under the finger never says it was let go: the aura would stay lit in the next round.
  useEffect(() => () => attack.drop(), []);
  const mine = specialOf(aura), special = specialFor({ aura, move });
  const ready = ki >= RULES.fight.ki;
  const cls = ranged ? myClass() : null, k = w.classes;
  const skills = cls ? CLASS_SKILLS[cls].map((s, i) => [i ? k.hold : k.tap, `${i ? k.touchHold : k.touchTap} ${k.button}`, k.skills[s][0]]) : [];
  const lines = ranged ? [...w.legend, ...w.legendFar, ...skills] : w.legend;
  return (
    <>
      {help && (
        <ul className="fight-legend">
          {lines.map(([key, touch, text], i) => <li key={text}><kbd className="fight-pad">{PAD[i]}</kbd><kbd className="fight-mouse">{key}</kbd><kbd className="fight-touch">{touch}</kbd>{text}</li>)}
        </ul>
      )}
      <button className="fight-button fight-hit" aria-label={w.hit} title={w.hitHelp}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          attack.down();
        }}
        onLostPointerCapture={() => attack.up()}
        onClick={(e) => e.detail === 0 && press('fast')}><Sign of="hit" /><small>{w.hit}</small></button>
      <button className="fight-button fight-guard" aria-label={w.guard} title={w.guardHelp}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          shield(true);
        }}
        onLostPointerCapture={() => shield(false)}><Sign of="guard" /><small>{w.guard}</small></button>
      <button className="fight-button fight-special" aria-label={special.name[lang]} title={special.name[lang]} data-ready={ready} style={{ ['--ki' as string]: special.color, ['--full' as string]: `${ki}%` }}
        onPointerDown={(e) => {
          e.preventDefault();
          press('special');
        }}
        onClick={(e) => e.detail === 0 && press('special')}><Sign of="special" /><small>{w.special}</small></button>
      {ranged && (
        <>
          <SkillButton ki={ki} />
          <button className="fight-button fight-aura" aria-label={w.aura} title={w.auraHelp} style={{ ['--ki' as string]: mine.color }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              glow(true);
            }}
            onLostPointerCapture={() => glow(false)}><Sign of="aura" /><small>{w.aura}</small></button>
          <button className="fight-button fight-shot" aria-label={w.shot} title={w.shotHelp} data-empty={ki < RULES.fight.bolt.ki} data-big={ki >= RULES.fight.blast.ki} style={{ ['--ki' as string]: mine.color }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              shoot.down();
            }}
            onLostPointerCapture={() => shoot.up()}
            onClick={(e) => e.detail === 0 && press('bolt')}><Sign of="shot" /><small>{w.shot}</small></button>
        </>
      )}
    </>
  );
}

/** For everybody else on the island (practice is seen on the lawn, without a card): who is fighting, how it goes, and a seat in the front row. */
export function FightWatch({ me, onFoot, watching, onWatch }: { me: string | null; onFoot: boolean; watching: boolean; onWatch: (who: [string, string] | null) => void }) {
  const { t } = useLang();
  useFights();
  const live = liveFights().find((l) => l.f.phase !== 'wait' && l.f.phase !== 'pick' && !isMaster(l.f.who[1].handle) && !l.f.who.some((w) => w.handle === me));
  useBets();
  const playing = onFoot && me != null && !!fightOf(me);
  useEffect(() => {
    if (!live && watching) onWatch(null);
  }, [!live, watching]);
  if (playing) return null;
  // How our bet went takes the place of the bars of a duel that is over.
  if (!live || (me && !watching && live.f.phase === 'over' && paidBet())) return me ? <CrowdBets me={me} /> : null;
  return (
    <>
    {me && <CrowdBets me={me} />}
    <div className="fight-watch" data-walk={onFoot} data-watching={watching}>
      <FightBars live={live} small={!watching}>
        <MyBet id={live.f.id} names={[live.f.who[0].name, live.f.who[1].name]} />
        {!onFoot && <button className="fight-seat" aria-pressed={watching} onClick={() => onWatch(watching ? null : [live.f.who[0].handle, live.f.who[1].handle])}>{watching ? t.fight.stopWatch : t.fight.watch}</button>}
      </FightBars>
      {watching && <FightVoice id={live.f.id} />}
    </div>
    </>
  );
}
