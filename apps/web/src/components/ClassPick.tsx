import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CLASS_SKILLS, FIGHT_CLASSES, RULES, bodyOf, classOf, other, type FightClass, type SkillId } from '@towncoded/shared';
import { useLang } from '../i18n';
import { ready } from '../audio/mixer';
import { classSound } from '../classSfx';
import { hands, press, sayWord, type Live } from '../three/fights';
import { CLASS_COLORS, myClass, restOf } from '../three/skills';
import './classes.css';

/** The secret class of a duel on the screen: the choice before the first round, the badge, the button of the two abilities. */

const ICONS: Record<SkillId, ReactNode> = {
  shadow: <path d="M5 19c2-5 4-7 8-8M13 11l-3-2M13 11l-1 4M16 5a2 2 0 1 0 .1 0M3 8h4M2 12h4M4 16h2" />,
  smoke: <path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.500a4.800 4.800 0 0 1 0 9.500ZM8 21h9" />,
  slash: <path d="M3 21 20 4c0 5-5 11-11 13M3 13l5 1M10 21l1-5M17 13l4 1M15 17l3 3" />,
  mirror: <path d="M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M8 13a5 5 0 0 1 5-5M12 1.500V4M12 20v2.500M1.500 12H4M20 12h2.500" />,
  seal: <path d="M8 3h8v18H8ZM10.500 7h3M12 7v4M10 11h4M10.500 15l3 3M13.500 15l-3 3" />,
  paper: <path d="M12 3 9 7l3 2 3-2ZM12 9v5M6 10l6 1 6-1M12 14l-3 4M12 14l3 4M4 18l-1.500 3M20 18l1.500 3" />,
  quake: <path d="M12 3v8M8.500 8 12 11.500 15.500 8M3 16h4l2-2 2.500 4 2.500-4 2 2h5M6 20.500h12" />,
  stone: <path d="M5 17 7 8l5-4 6 3 2 8-4 5H8ZM7 8l5 3 6-4M12 11l-1 9" />,
  bell: <path d="M7 16V11a5 5 0 0 1 10 0v5l1.500 2h-13ZM10.500 20.500h3M3 7c-1 2-1 5 0 7M21 7c1 2 1 5 0 7" />,
  circle: <path d="M3 16a9 4.500 0 1 0 18 0 9 4.500 0 1 0-18 0M12 12.500C8 10 7.500 7.500 9 6c1.200-1.200 2.500-.5 3 .7.500-1.200 1.800-1.900 3-.7 1.500 1.500 1 4-3 6.500Z" />,
};
export const SkillIcon = ({ of }: { of: SkillId }) => <svg className="skill-icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[of]}</svg>;
/** A class is recognised by its first ability. */
const tone = (cls: FightClass) => ({ ['--cls' as string]: CLASS_COLORS[cls] });

const LAST = 'tc_fight_class';
export const lastClass = (): FightClass => {
  try {
    return classOf(localStorage.getItem(LAST)) ?? 'samurai';
  } catch {
    return 'samurai';
  }
};
export const rememberClass = (cls: FightClass) => {
  try {
    localStorage.setItem(LAST, cls);
  } catch {
    // private window: not remembered
  }
};
/** The choice in hand goes a moment before the time is over, or chance would choose. */
const EARLY_MS = 700;

export function ClassPick({ live }: { live: Live }) {
  const { t } = useLang();
  const w = t.fight.classes;
  const me = live.me!;
  const rival = live.f.who[other(me)].name;
  const [cls, setCls] = useState(lastClass);
  const [sent, setSent] = useState(false);
  const [left, setLeft] = useState(() => live.until - performance.now());
  const latest = useRef(cls);
  latest.current = cls;
  const done = sent || live.f.picked[me];
  const doneNow = useRef(done);
  doneNow.current = done;
  const go = () => {
    if (doneNow.current) return;
    doneNow.current = true;
    setSent(true);
    sayWord(`{"c":"${latest.current}"}`);
    classSound('picked');
    rememberClass(latest.current);
  };
  useEffect(() => {
    void ready('fight', 'aura', 'special');
    const timer = setInterval(() => {
      const now = live.until - performance.now();
      setLeft(now);
      if (now < EARLY_MS) go();
    }, 100);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  // Arrows and numbers choose, Enter confirms: the hands are already on the keys.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (doneNow.current || (e.target instanceof HTMLElement && e.target.closest('input,textarea'))) return;
      const at = FIGHT_CLASSES.indexOf(latest.current), n = FIGHT_CLASSES.length;
      const to = e.code === 'ArrowRight' || e.code === 'KeyD' ? (at + 1) % n : e.code === 'ArrowLeft' || e.code === 'KeyA' ? (at + n - 1) % n : /^Digit[1-5]$/.test(e.code) ? Number(e.code[5]) - 1 : null;
      if (to != null) setCls(FIGHT_CLASSES[to]!);
      else if (e.code !== 'Enter' || (e.target instanceof HTMLElement && e.target.closest('button'))) return;
      else go();
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shown = myClass() ?? cls;
  const body = bodyOf(shown);
  const pct = (n: number) => `${n >= 1 ? '+' : '−'}${Math.abs(Math.round((n - 1) * 100))}%`;
  return (
    <section className="walk-card class-pick" aria-label={w.title} style={tone(shown)} data-done={done}>
      <div className="class-head">
        <div><h2>{w.title}</h2><p>{w.secret(rival)}</p></div>
        <b className="class-time" role="timer" data-last={left < 4000}>{Math.max(0, Math.ceil(left / 1000))}</b>
      </div>
      <div className="class-row" role="group" aria-label={w.title}>
        {FIGHT_CLASSES.map((c) => (
          <button key={c} style={tone(c)} aria-pressed={c === shown} disabled={done} onClick={() => setCls(c)}>
            <img src={`/assets/classi/${c}-2.webp`} alt="" width={240} height={300} />
            <b>{w.names[c]}</b>
          </button>
        ))}
      </div>
      <ul className="class-body">
        {(['life', 'power', 'pace'] as const).map((k) => <li key={k} data-sign={body[k] > 1 ? 'up' : body[k] < 1 ? 'down' : undefined}>{w[k]} <b>{body[k] === 1 ? '=' : pct(body[k])}</b></li>)}
      </ul>
      <ul className="class-skills">
        {CLASS_SKILLS[shown].map((s, i) => (
          <li key={s}>
            <i><SkillIcon of={s} /></i>
            <div>
              <b>{w.skills[s][0]}</b> <kbd className="fight-mouse">{i ? w.hold : w.tap}</kbd><kbd className="fight-touch">{i ? w.touchHold : w.touchTap}</kbd><kbd className="fight-pad">{i ? w.padHold : w.padTap}</kbd> <small>{w.energy(RULES.fight.skills[s].ki)}</small>
              <p>{w.skills[s][1]}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="class-foot">
        <span role="status">{done && live.f.picked[other(me)] && live.f.crowd ? `${t.fight.crowd.wait} ` : done ? w.ready(w.names[shown]) + ' ' : ''}{live.f.picked[other(me)] ? w.chosen(rival) : done ? w.choosing(rival) : ''}</span>
        <button className="walk-gold" disabled={done} onClick={go}>{w.confirm}</button>
      </div>
    </section>
  );
}

/** Next to a name: the class once it is known, a question mark before. */
export function ClassBadge({ cls }: { cls: FightClass | null }) {
  const { t } = useLang();
  const w = t.fight.classes;
  return cls
    ? <span className="class-badge" style={tone(cls)} title={w.names[cls]} aria-label={w.names[cls]}><SkillIcon of={CLASS_SKILLS[cls][0]} /></span>
    : <span className="class-badge" title={w.unknown} aria-label={w.unknown}>?</span>;
}

/** Our two abilities under our energy: lit when they can be used, filling up again while they rest. */
export function SkillMeter({ ki }: { ki: number }) {
  const cls = myClass();
  if (!cls) return null;
  return (
    <span className="skill-meter" style={tone(cls)} aria-hidden="true">
      {CLASS_SKILLS[cls].map((s, i) => <i key={s} data-on={ki >= RULES.fight.skills[s].ki && restOf(i as 0 | 1) <= 0} style={{ ['--rest' as string]: `${Math.round(restOf(i as 0 | 1) * 100)}%` }}><SkillIcon of={s} /></i>)}
    </span>
  );
}

/** A short press uses the first ability, a long one the second: the R key and its button. */
const HOLD_MS = 220;
let holding: ReturnType<typeof setTimeout> | undefined;
export const cast = {
  down() {
    clearTimeout(holding);
    holding = setTimeout(() => {
      holding = undefined;
      press('art');
    }, HOLD_MS);
  },
  up() {
    if (holding === undefined) return;
    clearTimeout(holding);
    holding = undefined;
    press('skill');
  },
  drop() {
    clearTimeout(holding);
    holding = undefined;
    if (hands.next?.move === 'skill' || hands.next?.move === 'art') hands.next = null;
  },
};

export function SkillButton({ ki }: { ki: number }) {
  const { t } = useLang();
  const w = t.fight.classes;
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, []);
  const cls = myClass();
  if (!cls) return null;
  const [a, b] = CLASS_SKILLS[cls];
  const can = (s: SkillId, i: 0 | 1) => ki >= RULES.fight.skills[s].ki && restOf(i) <= 0;
  const label = `${w.skills[a][0]} · ${w.touchHold}: ${w.skills[b][0]}`;
  return (
    <button className="fight-button fight-skill" aria-label={label} title={label} data-on={can(a, 0)} style={{ ...tone(cls), ['--rest' as string]: `${Math.round(restOf(0) * 100)}%` }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        cast.down();
      }}
      onLostPointerCapture={() => cast.up()}
      onClick={(e) => e.detail === 0 && press('skill')}>
      <SkillIcon of={a} /><em data-on={can(b, 1)}><SkillIcon of={b} /></em><small>{w.button}</small>
    </button>
  );
}
