import { gripAfter, rebound, rocksOf, skidOf, type FightMove, type FighterInfo, type Shot } from './combat.js';
import { CLASS_SKILLS, bodyOf, classOf, type FightClass, type SkillId } from './classes.js';
import { other, type Fight, type FightEvent, type Side } from './fight.js';
import { landOf, polar } from './ground.js';
import { RULES } from './rules.js';
import { GRAVITY, JUMP, STROLL_MOVE, type StrollStep } from './stroll.js';
import { type FightStyle } from './styles.js';

/**
 * The tengu master: the opponent moved by the game in a practice duel. He plays with the same buttons as a person, inside
 * the same `Fight`: he sees a move only after his reaction time, walks, is pushed and falls like everybody. Pure: it is
 * given the clock and the dice, so tests can replay a duel.
 */

export const PRACTICE_LEVELS = ['easy', 'medium', 'hard', 'legend'] as const;
export type PracticeLevel = (typeof PRACTICE_LEVELS)[number];
export const practiceLevel = (id: unknown): PracticeLevel | null => PRACTICE_LEVELS.find((l) => l === id) ?? null;

/** The five masters in the order they are shown, from the calmest to the quickest. Each one fights with the class it is named after. */
export const MASTERS = ['samurai', 'miko', 'oni', 'onmyoji', 'ninja'] as const satisfies readonly FightClass[];
/** Who waits on the mat: a level of the tengu, or one of the five. */
export type Rival = PracticeLevel | FightClass;
export const rivalOf = (id: unknown): Rival | null => practiceLevel(id) ?? classOf(id);

/** The mat where the master waits: between two plots, at the edge of the square. */
export const DOJO = polar(180, 7.6);

/** No spirit has a handle like this, so the master of a duel is never taken for a player. */
const MASTER = '~tengu-';
export const isMaster = (handle: string) => handle.startsWith(MASTER);

/** Weapon and special of each level: looks only. */
const DRESS: Record<PracticeLevel, { style: FightStyle; aura: string | null }> = {
  easy: { style: 'bokken', aura: null },
  medium: { style: 'fan', aura: 'aura_petals' },
  hard: { style: 'spear', aura: 'aura_azure' },
  legend: { style: 'beads', aura: 'aura_crimson' },
};
/** The five: weapon, special and name. Their class is no secret. */
const FIVE: Record<FightClass, { name: string; style: FightStyle; aura: string | null }> = {
  samurai: { name: 'Musashi', style: 'bokken', aura: 'aura_golden' },
  miko: { name: 'Kikuri', style: 'beads', aura: 'aura_petals' },
  oni: { name: 'Shuten', style: 'spear', aura: 'aura_crimson' },
  onmyoji: { name: 'Seimei', style: 'fan', aura: 'aura_azure' },
  ninja: { name: 'Kotaro', style: 'fists', aura: 'aura_abyss' },
};
export const fiveOf = (cls: FightClass) => FIVE[cls];
export const masterOf = (rival: Rival, id: number): FighterInfo => {
  const cls = classOf(rival);
  return cls ? { handle: `${MASTER}${cls}-${id}`, cls, ...FIVE[cls] } : { handle: `${MASTER}${id}`, name: 'Tengu', ...DRESS[rival as PracticeLevel] };
};
/** Which of the five a master is, from the handle. Null: the tengu. */
export const masterClass = (handle: string): FightClass | null => classOf(/^~tengu-([a-z]+)-/.exec(handle)?.[1]);

const EDGE = 0.55;
const RADIUS = 0.34;
/** Directions he considers at each step. */
const WAYS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 8), z: Math.sin((i * Math.PI) / 8) }));

interface Skill {
  react: readonly [number, number];
  rest: readonly [number, number];
  guard: number;
  dodge: number;
  punish: number;
  care: number;
  combo: number;
  shoot: number;
  pace: number;
  gift?: number;
}
export const rivalSkill = (rival: Rival): Skill & { tokens: number; xp: number } => {
  const cls = classOf(rival);
  return cls ? RULES.fight.masters[cls] : RULES.fight.practice.levels[rival as PracticeLevel];
};
interface Plan {
  at: number;
  do: () => void;
}

export class Sparring {
  private x = 0;
  private y = 0;
  private z = 0;
  vx = 0;
  private vy = 0;
  vz = 0;
  private yaw = 0;
  /** Thrown by a blow until then: no steering. */
  private hurt = 0;
  /** Milliseconds of sliding left after a push. */
  private skid = 0;
  private slide = 0;
  private slideAgain = 0;
  private side: 1 | -1 = 1;
  private turnAt = 0;
  /** Not before this he starts an attack. */
  private attackAt = 0;
  private combo = 0;
  /** Until when he comes close to strike. */
  private hunt = 0;
  private strikeAt = 0;
  /** Until when he keeps out of reach of a charged blow. */
  private wary = 0;
  /** Until when he stays far, where there is time for the aura and the shots. */
  private apart = 0;
  /** Energy at which he puts the aura out. */
  private enough = 0;
  /** Small shots still to throw. */
  private volley = 0;
  /** When he lets the big shot go. */
  private loose = 0;
  private thinkAt = 0;
  /** This attack may start with a run-up. */
  private leaps = false;
  /** When he thinks again of his class. */
  private giftAt = 0;
  /** Seals of the other one, as he has seen them. */
  private traps = new Map<number, { x: number; z: number }>();
  /** His hands are slower than the rules allow. */
  private handsAt = 0;
  private plans: Plan[] = [];
  private last: number;
  private sent = 0;
  private round = 0;
  /** The other one has the guard up, as far as he has noticed. */
  private shut = false;
  private readonly skill: Skill;
  private readonly land: (x: number, z: number) => boolean;
  private readonly solids: { x: number; z: number; r: number }[];

  constructor(private readonly fight: Fight, private readonly me: Side, rival: Rival, now: number, private readonly random: () => number = Math.random) {
    this.skill = rivalSkill(rival);
    fight.who[me].sharp = true;
    this.land = landOf(fight.island, fight.rings);
    this.solids = rocksOf(fight.island);
    this.last = now;
  }

  private get self() {
    return this.fight.who[this.me];
  }
  private get foe() {
    return this.fight.who[other(this.me)];
  }
  private luck = (k: number) => this.random() < k;
  private between = ([a, b]: readonly [number, number] | readonly number[]) => a! + (b! - a!) * this.random();
  private later(ms: number, what: () => void, now: number) {
    this.plans.push({ at: now + ms, do: what });
  }

  /** Everything the duel says. Blows on him count at once; what the other one does is noticed a moment later. */
  hear(e: FightEvent, now: number): void {
    const F = RULES.fight, k = this.skill;
    if (e.k === 'end') this.plans = [];
    else if (e.k === 'leap' && e.who === this.me) Object.assign(this, { x: e.x, z: e.z, y: 0, vx: 0, vy: 0, vz: 0 });
    else if (e.k === 'zone' && e.who !== this.me) {
      if (e.what === 'seal' && this.luck(k.care)) this.later(this.between(k.react), () => this.traps.set(e.id, e), now);
    } else if (e.k === 'unzone') this.traps.delete(e.id);
    else if (e.k === 'skill' && e.who !== this.me) this.answerSkill(e.s, now);
    else if (e.k === 'warp' && e.who === this.me) [this.x, this.y, this.z, this.vx, this.vz] = [e.x, 0, e.z, 0, 0];
    else if (e.k === 'hit' && e.who === this.me) {
      if (e.push[0] || e.push[1]) [this.vx, this.vz] = [e.push[0], e.push[1]];
      if (e.push[2] && this.y > -0.5) this.vy = e.push[2];
      if (e.stun && e.how !== 'parry' && e.how !== 'dodge') {
        this.hurt = now + (e.how === 'hit' || e.push[0] || e.push[1] ? e.stun : 0);
        if (e.how === 'hit') this.slide = this.combo = this.strikeAt = this.volley = this.loose = 0;
      }
      // After a blow he comes back, sooner or later.
      if (e.how === 'hit') this.attackAt = Math.max(this.attackAt, now + e.stun + this.between(k.rest) * 0.4);
      if (e.how === 'hit' && (e.blow === 'fast' || e.blow === 'bolt') && this.luck(k.guard)) this.later(e.stun + 20, () => this.shield(this.last), now);
      if (e.how === 'parry' && this.luck(k.punish)) this.later(this.between(k.react) * 0.6, () => this.punish(this.last), now);
      if (e.how === 'dodge' && this.luck(k.punish)) this.later(this.between(k.react), () => this.punish(this.last), now);
    } else if (e.k === 'hit' && e.how === 'hit' && this.far() > 3.5 && this.luck(k.shoot)) {
      // Thrown far away: time for the energy.
      this.apart = now + 2600;
    } else if (e.k === 'shot' && e.who !== this.me) this.answerShot(e.blow, this.far() / e.speed * 1000, now);
    else if (e.k === 'move' && e.who === this.me) {
      if (!e.rush) return;
      // The run-up is the same as anybody's.
      const far = this.far() || 1, dash = Math.min(30, (far - 1.1) * 15);
      this.vx += ((this.foe.x - this.x) / far) * dash;
      this.vz += ((this.foe.z - this.z) / far) * dash;
    } else if (e.k === 'miss' && e.who !== this.me) {
      if (this.luck(k.punish)) this.later(this.between(k.react), () => this.punish(this.last), now);
    } else if (e.k === 'move' && e.who !== this.me) {
      const seen = this.between(k.react);
      if (e.m === 'guard') this.later(seen, () => (this.shut = true), now);
      else if (e.m === 'drop') this.later(seen, () => (this.shut = false), now);
      else {
        this.shut = false;
        if (e.m === 'fast' && this.luck(k.guard)) this.later(seen, () => this.far() < 3.2 && this.shield(this.last), now);
        else if (e.m === 'charge') {
          // A samurai with energy waits for it with the mirror.
          this.later(seen, () => (this.self.own === 'samurai' && this.luck(k.punish * 0.4) && this.far() < 3 && this.free(this.last) ? this.press('art', this.last) : this.answerCharge(this.last)), now);
        }
        else if (e.m === 'aura' || e.m === 'gather') this.later(seen, () => this.disturb(this.last), now);
        else if (e.m === 'special') {
          // The slide keeps him safe only for a moment: he waits for the right one.
          const wait = Math.max(seen, (e.n ?? F.special.windup / 1000) * 1000 - this.between([90, F.dodgeMs - 60]));
          if (this.luck(k.dodge)) this.later(wait, () => this.far() < F.special.reach + 1.5 && (this.dash(this.last) || this.shield(this.last)), now);
          else if (this.luck(k.guard)) this.later(seen, () => this.shield(this.last), now);
        }
      }
    }
  }

  private far = () => Math.hypot(this.foe.x - this.x, this.foe.z - this.z);
  private free = (now: number) => now >= this.self.stunned && now >= this.self.busy && now >= this.hurt && !this.slide;
  private press(move: FightMove, now: number) {
    this.fight.act(this.me, move, now);
  }
  private shield(now: number) {
    if (!this.free(now) || this.self.guard != null) return;
    this.combo = this.strikeAt = this.volley = this.loose = 0;
    this.press('guard', now);
    if (this.self.guard == null) return;
    const up = this.self.guard;
    this.later(this.between([450, 1000]), () => this.self.guard === up && this.press('drop', this.last), now);
    // Then it is his turn.
    this.attackAt = Math.min(this.attackAt, now + 1100);
  }
  /** A charged blow is coming: hit first, get out of reach, or slide away. */
  private answerCharge(now: number) {
    if (this.foe.charge == null || !this.free(now)) return;
    const far = this.far();
    if (far < RULES.fight.fast.reach && this.luck(this.skill.punish)) return this.begin(now, 1);
    this.combo = 0;
    if (this.luck(this.skill.dodge)) this.wary = now + 1300;
    if (far < 3.4 && this.luck(this.skill.dodge * 0.7)) this.later(this.between([120, 420]), () => this.dash(this.last), now);
    else this.attackAt = Math.max(this.attackAt, now + 700);
  }
  /** The other one stands there gathering energy: a shot from here, or a blow from near. */
  private disturb(now: number) {
    if ((this.foe.lit == null && this.foe.gather == null) || !this.free(now)) return;
    const far = this.far(), k = this.skill;
    if (far > 3 && this.self.ki >= RULES.fight.bolt.ki && this.luck(k.shoot)) this.volley = Math.max(this.volley, 1 + Math.floor(this.random() * 2));
    else if (this.luck(k.punish)) this.begin(now, k.combo);
  }
  /** An ability of the other one: he jumps the stamp, and does not strike a mirror. */
  private answerSkill(s: SkillId, now: number) {
    const S = RULES.fight.skills, k = this.skill, seen = this.between(k.react);
    if (s === 'quake' && this.luck(k.dodge)) this.later(Math.max(seen, S.quake.windup - 170), () => this.free(this.last) && this.y === 0 && (this.quiet(this.last), (this.vy = JUMP)), now);
    else if (s === 'mirror' && this.luck(k.punish)) {
      this.later(seen, () => {
        this.combo = 0;
        this.attackAt = Math.max(this.attackAt, now + S.mirror.ms + 60);
      }, now);
    } else if ((s === 'slash' || s === 'bell' || s === 'shadow') && this.luck(k.guard)) this.later(seen, () => this.shield(this.last), now);
  }
  /** His own two abilities, when they make sense from here. True when he used one. */
  private gift(now: number, far: number): boolean {
    const me = this.self, foe = this.foe, S = RULES.fight.skills;
    if (!me.own || now < this.giftAt) return false;
    this.giftAt = now + 260 + this.random() * 640;
    if (!this.luck(this.skill.gift ?? 0.25 + this.skill.punish * 0.6)) return false;
    const can = [0, 1].map((i) => now >= me.rests[i as 0 | 1] && me.ki >= S[CLASS_SKILLS[me.own!][i as 0 | 1]].ki);
    const use = (move: 'skill' | 'art', then?: () => void) => {
      this.press(move, now);
      then?.();
      return true;
    };
    switch (me.own) {
      case 'ninja':
        if (can[0] && far > 2 && far < S.shadow.reach - 0.5) return use('skill', () => (this.begin(now, this.skill.combo), (this.handsAt = me.busy)));
        return !!can[1] && far > 3 && (foe.gather != null || foe.charge != null || me.hp < 45) && use('art');
      case 'samurai':
        if (can[0] && far > 1.4 && far < S.slash.reach - 0.6 && now > foe.dodged + 500) return use('skill');
        return !!can[1] && far < 3 && now >= foe.busy && this.luck(0.3) && use('art');
      case 'onmyoji':
        if (can[1] && far > 2.6) return use('art');
        return !!can[0] && far < 5 && use('skill', () => (this.wary = now + 1500));
      case 'oni':
        if (can[0] && far < 3) return use('skill');
        return !!can[1] && far < 3.6 && use('art', () => this.begin(now + S.stone.busy, this.skill.combo));
      case 'miko':
        if (can[1] && me.hp < 86 && far > 2.2) return use('art');
        return !!can[0] && far < 3.3 && this.luck(0.6) && use('skill');
    }
  }
  /** Something flies at him: a slide, a jump over it, or the guard; the best of them send it back. */
  private answerShot(blow: Shot, ms: number, now: number) {
    const F = RULES.fight, k = this.skill;
    const seen = this.between(k.react) * 0.8;
    if (seen > ms) return;
    const at = (before: number, what: () => void) => this.later(Math.max(seen, ms - before), what, now);
    if (blow === 'bolt' && this.luck(k.dodge * 0.4)) return at(this.between([260, 420]), () => this.free(this.last) && this.y === 0 && (this.quiet(this.last), (this.vy = JUMP)));
    if (this.luck(k.dodge * (blow === 'blast' ? 0.9 : 0.3))) return at(this.between([120, F.dodgeMs - 120]), () => this.dash(this.last) || this.shield(this.last));
    if (this.luck(k.guard)) at(this.between([90, 240 + k.react[0]!]), () => this.shield(this.last));
  }
  /** Lets go of the energy he was holding. */
  private quiet(now: number) {
    if (this.self.lit != null || this.self.gather != null) this.press('relax', now);
    this.volley = this.loose = 0;
  }
  /** The other one is open: a charged blow if there is time, quick ones otherwise. */
  private punish(now: number) {
    if (!this.free(now)) return;
    if (this.far() > 4.5) return void (this.self.ki >= RULES.fight.blast.ki && this.luck(this.skill.shoot) && this.swell(now));
    if (this.self.ki >= RULES.fight.ki && this.foe.stunned - now > 300) return this.press('special', now);
    if (this.foe.stunned - now > 520) return this.wind(now, this.foe.stunned - now - 150);
    this.begin(now, this.skill.combo);
  }
  private begin(now: number, blows: number) {
    this.combo = blows;
    this.volley = this.apart = 0;
    this.leaps = this.luck(0.25 + this.skill.punish * 0.6);
    this.hunt = now + 1600;
  }
  /** Starts the big shot. */
  private swell(now: number) {
    this.press('gather', now);
    if (this.self.gather != null) this.loose = now + RULES.fight.blast.holdMs + 30 + this.random() * 350;
  }
  /** Starts a charged blow, to let go after `ms`. */
  private wind(now: number, ms: number) {
    this.press('charge', now);
    if (this.self.charge == null) return;
    this.strikeAt = now + Math.max(RULES.fight.strike.holdMs + 40, ms);
    this.hunt = this.strikeAt + 600;
  }

  /** Slides to where there is ground: sideways or away. */
  private dash(now: number): boolean {
    if (!this.free(now) || now < this.slideAgain || this.y !== 0) return false;
    const { speed, seconds, cooldown } = RULES.stroll.slide;
    const long = RULES.stroll.speed * seconds * (1 + (speed - 1) / 2) + 0.6;
    const away = { x: (this.x - this.foe.x) / (this.far() || 1), z: (this.z - this.foe.z) / (this.far() || 1) };
    const ways = WAYS.filter((w) => [0.25, 0.5, 0.75, 1].every((k) => this.open(this.x + w.x * long * k, this.z + w.z * long * k)))
      .map((w) => ({ w, k: w.x * away.x + w.z * away.z + this.random() * 0.9 }))
      .sort((a, b) => b.k - a.k);
    if (!ways[0]) return false;
    this.yaw = Math.atan2(ways[0].w.x, ways[0].w.z);
    this.slide = seconds;
    this.slideAgain = now + cooldown * 1000;
    this.combo = this.strikeAt = this.volley = this.loose = 0;
    this.press('dodge', now);
    return true;
  }
  /** Ground with nothing on it, and a little more ground around. */
  private open(x: number, z: number): boolean {
    const far = Math.hypot(x, z) || 1;
    return this.land(x + (x / far) * EDGE, z + (z / far) * EDGE) && this.solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + RADIUS + 0.1);
  }

  /** Lets time pass. Returns a position when there is one to show. */
  tick(now: number): StrollStep | null {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const { phase, round } = this.fight;
    if (phase === 'over') return null;
    if (phase === 'ready' && this.round !== round) {
      // A new round: back to the place the duel has given him.
      this.round = round;
      const { x, z } = this.self;
      Object.assign(this, { x, z, y: 0, vx: 0, vy: 0, vz: 0, hurt: 0, slide: 0, slideAgain: 0, combo: 0, strikeAt: 0, hunt: 0, wary: 0, apart: 0, volley: 0, loose: 0, thinkAt: 0, handsAt: 0, giftAt: 0, traps: new Map(), shut: false, plans: [] });
      this.attackAt = now + RULES.fight.readyMs + this.between(this.skill.rest) * 0.6;
    }
    if (phase === 'go') {
      for (let i; (i = this.plans.findIndex((p) => p.at <= now)) >= 0; ) this.plans.splice(i, 1)[0]!.do();
      this.decide(now);
    }
    this.move(now, dt, phase === 'go');
    if (now - this.sent < RULES.fight.sendMs) return null;
    this.sent = now;
    const at: StrollStep = [Math.round(this.x * 100), Math.round(this.z * 100), Math.round(this.y * 100), Math.round(this.yaw * 100), ...(this.slide ? [STROLL_MOVE.slide] : [])] as StrollStep;
    this.fight.step(this.me, at, now);
    return at;
  }

  private decide(now: number) {
    const F = RULES.fight, k = this.skill, me = this.self;
    const far = this.far();
    if (me.charge != null) {
      // Lets go when the other one is there, or when he has waited enough.
      if (now >= this.strikeAt && (far < F.strike.reach - 0.2 || now > this.strikeAt + 700)) {
        this.press('strike', now);
        this.strikeAt = 0;
        this.rest(now);
      }
      return;
    }
    if (me.gather != null) {
      // Somebody already on him: better let go now.
      if (now >= this.loose || (far < 2.4 && this.luck(0.15))) {
        this.press('blast', now);
        this.rest(now);
      }
      return;
    }
    if (me.lit != null) {
      if (me.ki >= this.enough || far < 3.1 || this.combo > 0 || this.volley > 0) this.press('relax', now);
      return;
    }
    if (!this.free(now) || me.guard != null) return;
    if (this.volley > 0) {
      if (now < this.handsAt) return;
      this.press('bolt', now);
      this.volley = me.ki < F.bolt.ki ? 0 : this.volley - 1;
      this.handsAt = me.busy + this.random() * k.react[0]!;
      if (!this.volley) this.rest(now);
      return;
    }
    if (this.combo > 0) {
      if (now > this.hunt) return this.rest(now);
      if (far > F.fast.reach + (this.leaps ? F.lunge.far - 0.3 : -0.25) || now < this.handsAt) return;
      // Knocking on a raised guard is a waste: better a blow that breaks it.
      if (this.shut && this.luck(k.punish * 0.5)) {
        this.combo = 0;
        return this.wind(now, this.between([460, 760]));
      }
      this.press('fast', now);
      this.combo--;
      // Every hand is a little uneven, the untrained ones more.
      this.handsAt = me.busy + this.random() * k.react[0]! * 0.35;
      if (!this.combo) this.rest(now);
      return;
    }
    if (this.gift(now, far)) return;
    if (this.think(now, far)) return;
    if (now < this.attackAt) return;
    if (me.ki >= F.ki && far < F.special.reach - 1.2 && this.luck(0.5)) {
      this.press('special', now);
      return this.rest(now);
    }
    if (this.luck(0.28) && far < 5) return this.wind(now, this.between([F.strike.holdMs + 60, F.strike.fullMs]));
    this.begin(now, 1 + Math.floor(this.random() * k.combo + 0.35 * (k.combo - 1)));
  }
  /** Now and then, with room around: gather energy, or use it from here. True when he is doing it. */
  private think(now: number, far: number): boolean {
    const F = RULES.fight, k = this.skill, ki = this.self.ki;
    if (now < this.thinkAt) return false;
    this.thinkAt = now + 260 + this.random() * 520;
    if (far < 3.6 || !this.luck(k.shoot)) return false;
    const pressed = this.foe.gather != null || this.foe.charge != null;
    if (ki >= F.blast.ki && far > 4.2 && this.luck(0.4)) {
      this.swell(now);
      return true;
    }
    if (ki >= F.bolt.ki && ki < F.ki && this.luck(0.45)) {
      this.volley = 1 + Math.floor(this.random() * 3);
      return true;
    }
    if (ki >= F.ki || pressed) return false;
    if (far < 4.6) {
      this.apart = now + 1500;
      return false;
    }
    this.enough = Math.min(F.ki, ki + 22 + this.random() * 60);
    this.press('aura', now);
    return true;
  }
  private rest(now: number) {
    this.combo = 0;
    this.attackAt = now + this.between(this.skill.rest);
  }

  private move(now: number, dt: number, go: boolean) {
    const F = RULES.fight, k = this.skill;
    const hurt = now < this.hurt;
    const flying = this.y > 0 || this.vy > 0 || this.y < 0;
    let wish = { x: 0, z: 0 };
    if (go && !hurt && !flying && !this.slide && this.self.lit == null && now >= this.self.stunned) wish = this.steer(now);
    const pace = RULES.stroll.speed * k.pace * F.pace * bodyOf(this.self.own).pace * (this.self.guard != null ? F.slowGuard : this.self.charge != null || this.self.gather != null ? F.slowCharge : now < this.self.busy ? F.slowBusy : 1);
    if (this.slide && !hurt) {
      const { speed, seconds } = RULES.stroll.slide;
      const dash = RULES.stroll.speed * (1 + (speed - 1) * (this.slide / seconds));
      [this.vx, this.vz] = [Math.sin(this.yaw) * dash, Math.cos(this.yaw) * dash];
      this.slide = Math.max(0, this.slide - dt);
    } else {
      this.slide = 0;
      this.skid = hurt ? skidOf(this) : Math.max(0, this.skid - dt * 1000);
      const grip = Math.min(1, dt * (hurt ? F.drag : gripAfter(this.skid, flying ? 5 : 14)));
      this.vx += (wish.x * pace - this.vx) * grip;
      this.vz += (wish.z * pace - this.vz) * grip;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (this.y > -0.5)
      for (const s of this.solids) {
        const d = Math.hypot(this.x - s.x, this.z - s.z), gap = s.r + RADIUS;
        if (d >= gap || d < 0.001) continue;
        const nx = (this.x - s.x) / d, nz = (this.z - s.z) / d;
        [this.x, this.z] = [s.x + nx * gap, s.z + nz * gap];
        if (hurt) rebound(this, nx, nz);
      }
    const ground = this.land(this.x, this.z);
    if (this.y || this.vy > 0 || !ground) {
      const before = this.y;
      this.vy -= GRAVITY * dt;
      this.y = Math.max(-20, this.y + this.vy * dt);
      if (ground && before >= -0.05 && this.y <= 0) this.y = this.vy = 0;
    }
    if (!this.slide && this.far() > 0.05) this.yaw = Math.atan2(this.foe.x - this.x, this.foe.z - this.z);
  }

  /** Where to walk: close when he attacks, around the other one when he waits, never off the edge. */
  private steer(now: number): { x: number; z: number } {
    const far = this.far() || 0.01;
    const to = { x: (this.foe.x - this.x) / far, z: (this.foe.z - this.z) / far };
    if (now > this.turnAt) {
      this.turnAt = now + 900 + this.random() * 1800;
      if (this.luck(0.5)) this.side = this.side === 1 ? -1 : 1;
    }
    const attack = this.combo > 0 || this.self.charge != null;
    const want = attack ? 1.45 : now < this.apart ? 6.5 : now < this.wary ? 4.6 : 3.3;
    const pull = Math.max(-1, Math.min(1, (far - want) * 1.4));
    if (attack && Math.abs(far - want) < 0.25) return { x: 0, z: 0 };
    const aim = { x: to.x * pull - to.z * this.side * (attack ? 0 : 0.55), z: to.z * pull + to.x * this.side * (attack ? 0 : 0.55) };
    let best = { x: 0, z: 0 };
    let most = 0;
    // The nearer the shore, the more he wants to be on the inner side of the other one.
    const out = Math.hypot(this.x, this.z) || 1;
    const shore = [1.6, 3, 4.4].filter((d) => !this.land(this.x * (1 + d / out), this.z * (1 + d / out))).length / 3;
    for (const w of WAYS) {
      if (!this.open(this.x + w.x * 0.7, this.z + w.z * 0.7)) continue;
      if ([...this.traps.values()].some((t) => Math.hypot(t.x - this.x - w.x * 0.9, t.z - this.z - w.z * 0.9) < RULES.fight.skills.seal.r + 0.2)) continue;
      const k = w.x * aim.x + w.z * aim.z - shore * this.skill.care * 1.3 * ((w.x * this.x + w.z * this.z) / out);
      if (k > most) [best, most] = [w, k];
    }
    const long = Math.min(1, most * 1.6);
    return { x: best.x * long, z: best.z * long };
  }
}
