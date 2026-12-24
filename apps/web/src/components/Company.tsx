import { WalkSign } from './WalkSign';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { GESTURES, RULES, type CompanyMessage, type WorldSnapshot } from '@towncoded/shared';
import { useLang } from '../i18n';
import { sayWord } from '../three/fights';
import { carriedBy, carrierOf, poseOf, strike, useTogether } from '../three/together';
import type { Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';
import './company.css';

/** What the walking screen asks of this part when a key goes down: true when the key was for it. */
export interface CompanyKeys {
  key(code: string): boolean;
}
type Wheel = (typeof GESTURES)[number] | 'carry' | 'dig';
const WHEEL: readonly Wheel[] = [...GESTURES, 'carry'];
const ICONS: Record<Wheel, string> = { wave: '👋', five: '🙌', dance: '💃', ground: '🧘', bow: '🙇', carry: '🐒', dig: '⛏️' };

/** Gestures, high fives and rides on the shoulders, for whoever walks. */
export function Company({ handle, world, steering, near, rides = true, onDig, keys, open, onOpen }: {
  handle: string;
  world: WorldSnapshot;
  steering: MutableRefObject<Steering>;
  /** The nearest other player. */
  near: { handle: string; name: string } | null;
  /** False where nobody climbs on anybody: inside the homes. */
  rides?: boolean;
  /** Digging for the treasure, where there is ground to dig. */
  onDig?: () => void;
  keys: MutableRefObject<CompanyKeys | null>;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const { t } = useLang();
  const w = t.company;
  useTogether();
  const [note, setNote] = useState('');
  const [ask, setAsk] = useState<{ handle: string; name: string; until: number } | null>(null);
  const [left, setLeft] = useState(RULES.together.carryAskMs / 1000);
  const hand = useRaised(handle, world);
  const wheel: readonly Wheel[] = [...(rides ? WHEEL : GESTURES), ...(onDig ? (['dig'] as const) : [])];
  const under = carrierOf(handle);
  const rider = carriedBy(handle);
  const nameOf = (h: string) => world.agents.find((a) => a.handle === h)?.name ?? '';
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<CompanyMessage>).detail;
      if (m.type === 'carry_ask') setAsk({ ...m.from, until: performance.now() + RULES.together.carryAskMs });
      else if (m.type === 'carry_no') setNote(w.saidNo(m.name));
    };
    window.addEventListener('tc-company', hear);
    return () => window.removeEventListener('tc-company', hear);
  }, [w]);
  useEffect(() => {
    if (!ask) return;
    const tick = () => {
      const s = Math.ceil((ask.until - performance.now()) / 1000);
      setLeft(s);
      if (s <= 0) setAsk(null);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [ask]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(''), 4500);
    return () => clearTimeout(id);
  }, [note]);
  // The answer came: "asked, wait" would only cover it.
  const met = poseOf(handle)?.pose === 'clap';
  useEffect(() => setNote(''), [under, rider, met]);
  const answer = (yes: boolean) => {
    sayWord(`{"c":"${yes ? 'yes' : 'no'}"}`);
    setAsk(null);
  };
  const climb = () => {
    if (!near) return setNote(w.nobody);
    sayWord(`{"c":"ask","to":"${near.handle}"}`);
    setNote(w.asked(near.name));
  };
  const heave = () => sayWord(`{"c":"throw","a":${Math.round(Math.atan2(Math.sin(steering.current.yaw + Math.PI), Math.cos(steering.current.yaw + Math.PI)) * 100)}}`);
  const down = () => sayWord('{"c":"off"}');
  const pick = (what: Wheel | undefined) => {
    if (!what) return;
    onOpen(false);
    if (what === 'carry') return climb();
    if (what === 'dig') return onDig?.();
    steering.current.sit = null;
    strike(what);
    if (what === 'five' && !hand) setNote(near ? w.fiveWait(near.name) : w.fiveAlone);
  };
  keys.current = {
    key(code) {
      if (ask && (code === 'KeyT' || code === 'KeyG')) return answer(code === 'KeyT'), true;
      if (code === 'KeyT' && !rides) return true;
      if (code === 'KeyT') return under ? down() : rider ? heave() : climb(), true;
      if (code === 'KeyG') {
        if (hand && !open) pick('five');
        else if (!under) onOpen(!open);
        return true;
      }
      const n = /^(?:Digit|Numpad)([1-7])$/.exec(code)?.[1];
      if (!open || !n) return false;
      pick(wheel[Number(n) - 1]);
      return true;
    },
  };
  useEffect(() => () => void (keys.current = null), [keys]);
  return (
    <>
      {ask && (
        <section className="company-ask" role="alertdialog" aria-label={w.asks(ask.name)}>
          <b>🐒 {w.asks(ask.name)}</b>
          <div className="row">
            <button className="walk-gold" onClick={() => answer(true)}>{w.climb} · {left}<kbd>T</kbd></button>
            <button onClick={() => answer(false)}>{t.isle.notNow}</button>
          </div>
        </section>
      )}
      {!ask && (under || rider) && (
        <div className="company-ride">
          {under
            ? <button className="walk-gold" onClick={down}>{w.getDown}<kbd>T</kbd></button>
            : <><button className="walk-gold" onClick={heave}>{w.heave(nameOf(rider!))}<kbd>T</kbd></button><button onClick={down}>{w.putDown}</button></>}
        </div>
      )}
      {!ask && !under && hand && !open && poseOf(handle)?.pose !== 'five' && (
        <button className="company-hand walk-gold" onClick={() => pick('five')}>🙌 {w.fiveWith(hand.name)}<kbd>G</kbd></button>
      )}
      {note && !open && <p className="walk-hint" role="status">{note}</p>}
      {open && (
        <div className="company-wheel" role="menu" aria-label={w.title} onPointerDown={(e) => e.target === e.currentTarget && onOpen(false)}>
          <div>
            {wheel.map((what, i) => (
              <button key={what} role="menuitem" style={{ '--a': `${(i * 360) / wheel.length - 90}deg` } as React.CSSProperties} aria-disabled={what === 'carry' && !near} onClick={() => pick(what)}>
                <span aria-hidden="true">{ICONS[what]}</span>
                <small>{w.names[what]}</small>
                <kbd>{i + 1}</kbd>
              </button>
            ))}
            <button className="company-close" aria-label={t.fight.close} onClick={() => onOpen(false)}><WalkSign of="close" /></button>
          </div>
        </div>
      )}
    </>
  );
}

/** Somebody close by with a hand up, waiting for ours. */
function useRaised(handle: string, world: WorldSnapshot) {
  const [who, setWho] = useState<{ handle: string; name: string } | null>(null);
  const agents = useRef(world.agents);
  agents.current = world.agents;
  useEffect(() => {
    const id = setInterval(() => {
      const me = walkers.get(handle);
      let found: { handle: string; name: string } | null = null;
      if (me)
        for (const [h, o] of walkers) {
          if (h === handle || poseOf(h)?.pose !== 'five' || Math.hypot(o.x - me.x, o.z - me.z) > RULES.together.fiveReach) continue;
          found = { handle: h, name: agents.current.find((a) => a.handle === h)?.name ?? '' };
        }
      setWho((old) => (old?.handle === found?.handle ? old : found));
    }, 250);
    return () => clearInterval(id);
  }, [handle]);
  return who;
}
