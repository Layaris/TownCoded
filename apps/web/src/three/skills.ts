import { useSyncExternalStore } from 'react';
import { CLASS_SKILLS, RULES, bodyOf, type FightClass, type FightClassNews, type FightEvent, type SkillId, type ZoneKind } from '@towncoded/shared';
import { type Bout, inPit, myFight, seats, steered } from './fights';
import { dropTail } from './duelMotion';
import { walkers } from './walkers';

/**
 * The secret classes of the duels as this page knows them: our own class (told to nobody else), when its two abilities
 * come back, and what the abilities of anybody have left on the ground.
 */

export const CLASS_COLORS: Record<FightClass, string> = { ninja: '#a58bff', samurai: '#79b8ff', onmyoji: '#6fe0cf', oni: '#ff8b73', miko: '#ffd06b' };
export const CLASS_LIGHTS: Record<FightClass, string> = { ninja: '#e6dcff', samurai: '#e8f6ff', onmyoji: '#dcfff8', oni: '#ffe0b8', miko: '#fff6d2' };
export const ownerOf = (s: SkillId) => (Object.keys(CLASS_SKILLS) as FightClass[]).find((c) => CLASS_SKILLS[c].includes(s))!;

/** The class of this page's spirit in the duel `id`. `rests`: performance.now() when each ability is ready again. */
const mine = { id: 0, cls: null as FightClass | null, rests: [0, 0] as [number, number], asked: null as null | { which: 0 | 1; at: number } };
function hearClass(n: FightClassNews) {
  // Said again when a page is opened again: what is resting goes on resting.
  if (mine.id !== n.id) Object.assign(mine, { id: n.id, rests: [0, 0], asked: null });
  mine.cls = n.cls;
}
if (typeof window !== 'undefined')
  window.addEventListener('tc-fight', (e) => {
    const m = (e as CustomEvent<{ type: string }>).detail;
    if (m.type === 'fight_class') hearClass(m as FightClassNews);
  });
export const myClass = (): FightClass | null => {
  const pit = inPit();
  if (pit) return pit.me == null ? null : pit.who[pit.me]?.cls ?? null;
  return mine.cls && myFight()?.f.id === mine.id ? mine.cls : null;
};
/** A new floor of the pagoda: what was resting is ready again. */
export const freshSkills = () => void Object.assign(mine, { rests: [0, 0], asked: null });
export const myPace = () => bodyOf(myClass()).pace;
/** What an ability of ours says right now: 0 ready, above 0 the share of the rest still to wait. */
export function restOf(which: 0 | 1): number {
  const cls = myClass();
  return cls ? Math.max(0, (mine.rests[which] - performance.now()) / RULES.fight.skills[CLASS_SKILLS[cls][which]].restMs) : 0;
}
/** The ability can be used, as far as this page knows. */
export function canCast(which: 0 | 1, ki: number, far: number): SkillId | null {
  const cls = myClass();
  if (!cls) return null;
  const id = CLASS_SKILLS[cls][which];
  if (ki < RULES.fight.skills[id].ki || performance.now() < mine.rests[which]) return null;
  return id === 'shadow' && far > RULES.fight.skills.shadow.reach ? null : id;
}
/** Only the energy is missing. */
export function lacks(which: 0 | 1, ki: number): boolean {
  const cls = myClass();
  return !!cls && performance.now() >= mine.rests[which] && ki < RULES.fight.skills[CLASS_SKILLS[cls][which]].ki;
}
export function asked(which: 0 | 1, id: SkillId) {
  mine.rests[which] = performance.now() + RULES.fight.skills[id].restMs;
  mine.asked = { which, at: performance.now() };
}
/** The server said nothing about it: it did not happen, the key works again. */
export function forgive() {
  if (!mine.asked || performance.now() - mine.asked.at < 800) return;
  mine.rests[mine.asked.which] = 0;
  mine.asked = null;
}

export interface Zone {
  key: string;
  what: ZoneKind;
  by: string;
  x: number;
  z: number;
  /** performance.now(). */
  born: number;
  until: number;
}
export const zones = new Map<string, Zone>();
let hidden = '';
let version = 0;
const watchers = new Set<() => void>();
const changed = () => {
  version++;
  watchers.forEach((f) => f());
};
const listen = (f: () => void) => (watchers.add(f), () => void watchers.delete(f));
export const useZones = () => (useSyncExternalStore(listen, () => version), [...zones.values()]);
export function clearZones(fight: number) {
  for (const k of [...zones.keys()]) if (k.startsWith(`${fight}:`)) zones.delete(k);
  changed();
}

const inSmoke = (z: Zone, p?: { x: number; z: number }) => !!p && z.what === 'smoke' && Math.hypot(z.x - p.x, z.z - p.z) < RULES.fight.skills.smoke.r;
export const inAnySmoke = (p: { x: number; z: number }) => [...zones.values()].some((z) => inSmoke(z, p));
/** Whoever walks on this page stands in this cloud too: it sees through it. */
export function meIn(z: Zone): boolean {
  const me = steered();
  return !!me && inSmoke(z, walkers.get(me));
}
/** Who cannot be seen now, looked up once a frame. */
export function lookIntoSmoke() {
  const names = !zones.size ? '' : [...seats].filter(([h, at]) => h !== steered() && [...zones.values()].some((z) => inSmoke(z, at) && !meIn(z))).map(([h]) => h).join(',');
  if (names === hidden) return;
  hidden = names;
  changed();
}
export const isVeiled = (handle: string) => !!hidden && hidden.split(',').includes(handle);
export const useVeiled = (handle: string) => useSyncExternalStore(listen, () => isVeiled(handle));

/** Spirits just taken elsewhere: they are drawn there at once, without crossing the space between. */
const leapt = new Map<string, number>();
export const hasLeapt = (handle: string) => performance.now() - (leapt.get(handle) ?? -1e9) < 160;

/** Called for everything the server says of a duel, before the effects hear it. */
export function hearSkill(live: Bout, e: FightEvent) {
  const now = performance.now();
  const id = live.duel?.f.id ?? 0;
  if (e.k === 'skill' && e.who === live.me) mine.asked = null;
  else if (e.k === 'leap') {
    const who = live.who[e.who]!.handle;
    if (!e.ms) leapt.set(who, now);
    dropTail(who);
    const w = walkers.get(who);
    if (w && !w.local) Object.assign(w, { x: e.x, z: e.z, y: 0 });
  } else if (e.k === 'zone') {
    zones.set(`${id}:${e.id}`, { key: `${id}:${e.id}`, what: e.what, by: live.who[e.who]!.handle, x: e.x, z: e.z, born: now, until: now + e.ms });
    changed();
  } else if (e.k === 'unzone') {
    zones.delete(`${id}:${e.id}`);
    changed();
  } else if (e.k === 'end') {
    mine.rests = [0, 0];
    clearZones(id);
  }
}
