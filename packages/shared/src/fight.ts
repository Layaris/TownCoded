import { Combat, believable, fighter, rested, rocksOf, type BlowEvent, type Fighter as Hands, type FighterInfo, type FightMove } from './combat.js';
import { FIGHT_CLASSES, bodyOf, type FightClass } from './classes.js';
import { landOf } from './ground.js';
import { RULES } from './rules.js';
import { type StrollStep } from './stroll.js';
import { type PracticeLevel } from './sparring.js';
import { type FightGrowth } from './styles.js';

/**
 * A duel between two spirits walking on the island. The pages steer and send positions as in any walk; this machine,
 * which runs on the server, keeps rounds, health and who fell off or won; the blows themselves are in `combat.ts`. It
 * knows nothing of sockets or clocks, so tests can drive it.
 */

export type Side = 0 | 1;
export const other = (s: Side): Side => (s ? 0 : 1);

export type RoundEnd = 'hp' | 'fall' | 'time' | 'left';

export type FightEvent = BlowEvent | { k: 'end'; winner: Side | null; how: RoundEnd; /** Where the loser was. */ x: number; z: number };

export interface FightView {
  id: number;
  who: [FighterInfo, FighterInfo];
  /** `wait`: one page is still coming. `pick`: the two choose their class. `pause`: between rounds. */
  phase: 'wait' | 'pick' | 'ready' | 'go' | 'pause' | 'over';
  round: number;
  /** Milliseconds left in this phase. */
  left: number;
  hp: [number, number];
  ki: [number, number];
  wins: [number, number];
  /** Who has already chosen (never what). */
  picked: [boolean, boolean];
  spots: [[number, number], [number, number]];
  end: { winner: Side | null; how: RoundEnd } | null;
  /** Ki each of the two has put on it. */
  stake?: number;
  /** Ki of who watches, on one and on the other. Bets are open during `wait` and `pick`. */
  crowd?: [number, number];
}

export type FightMessage = { type: 'fight'; f: FightView; e?: FightEvent };

interface Fighter extends Hands {
  wins: number;
  /** Off the edge since. */
  off: number | null;
  here: boolean;
  gone: number;
  heard: number;
}

/** Two places five tiles apart, on free ground, as near as possible to where the two spirits are. */
export function fightSpots(island: number, rings: number, near: { x: number; z: number }): [[number, number], [number, number]] {
  const land = landOf(island, rings);
  const solids = rocksOf(island);
  const free = (x: number, z: number) => land(x * 1.09, z * 1.09) && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 0.6);
  let best: [[number, number], [number, number]] = [[2.5, 8], [-2.5, 8]];
  let least = Infinity;
  for (const r of [4.6, 8, 13.8, 14.8, 15.6])
    for (let deg = 0; deg < 360; deg += 8) {
      const a = (deg * Math.PI) / 180;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const side = [-Math.sin(a) * 2.5, Math.cos(a) * 2.5] as const;
      const far = Math.hypot(x - near.x, z - near.z);
      if (far >= least || ![-1, -0.5, 0, 0.5, 1].every((k) => free(x + side[0] * k, z + side[1] * k))) continue;
      least = far;
      const round = (n: number) => Math.round(n * 100) / 100;
      best = [[round(x + side[0]), round(z + side[1])], [round(x - side[0]), round(z - side[1])]];
    }
  return best;
}

export class Fight {
  phase: FightView['phase'] = 'wait';
  round = 1;
  until: number;
  end: FightView['end'] = null;
  readonly who: [Fighter, Fighter];
  private readonly combat: Combat;
  private readonly land: (x: number, z: number) => boolean;
  /** Somebody is watching and may bet: the choice of the class lasts this long, even if both have chosen. */
  openMs = 0;
  private spots: FightView['spots'] = [[0, 0], [0, 0]];

  constructor(
    readonly id: number,
    readonly island: number,
    readonly rings: number,
    a: FighterInfo,
    b: FighterInfo,
    now: number,
    private readonly tell: (view: FightView, event?: FightEvent) => void,
    /** Plots with a home on them. */
    homes: readonly number[] = [],
    /** Tells one side alone its class. Without it nobody chooses and everybody is the same. */
    private readonly whisper?: (side: Side, cls: FightClass) => void,
    private readonly random: () => number = Math.random,
  ) {
    const fresh = (i: FighterInfo): Fighter => ({ ...fighter(i, now), ki: RULES.fight.aura.start, wins: 0, off: null, here: false, gone: now, heard: now });
    this.who = [fresh(a), fresh(b)];
    this.combat = new Combat(this.who, island, rings, {
      ranged: true,
      breath: true,
      early: true,
      homes,
      on: () => this.phase === 'go',
      say: (at, e) => this.say(at, e),
      ko: (_, by, at) => this.finish(by as Side, 'hp', at),
      fell: (who, at) => this.finish(other(who as Side), 'fall', at),
    });
    this.land = landOf(island, rings);
    this.until = now + RULES.fight.joinMs;
  }

  view(now: number): FightView {
    const two = <T>(f: (p: Fighter) => T): [T, T] => [f(this.who[0]), f(this.who[1])];
    return {
      id: this.id,
      // The class goes out only when it is no longer a secret: this is sent to everybody.
      who: two(({ handle, name, aura, style, move, own, shown }) => ({ handle, name, aura, style, ...(move ? { move } : {}), ...(own && (shown || this.phase === 'over') ? { cls: own } : {}) })),
      phase: this.phase,
      round: this.round,
      left: Math.max(0, this.until - now),
      hp: two((p) => Math.ceil(p.hp)),
      ki: two((p) => Math.floor(p.ki)),
      wins: two((p) => p.wins),
      picked: two((p) => !!p.own),
      spots: this.spots,
      end: this.end,
    };
  }
  private say(now: number, event?: FightEvent) {
    this.tell(this.view(now), event);
  }

  /** The page of this side opened its walking socket. */
  arrive(side: Side, now: number) {
    const p = this.who[side];
    p.here = true;
    p.heard = p.seen = now;
    if (this.phase === 'wait' && this.who.every((x) => x.here)) {
      if (!this.whisper) return this.ready(now);
      this.phase = 'pick';
      this.until = now + Math.max(RULES.fight.pickMs, this.openMs);
      this.say(now);
      this.chosen(now);
    } else this.say(now);
    // A page opened again has forgotten it.
    if (p.own) this.whisper?.(side, p.own);
  }
  /** The class of this side, for the whole duel. The first choice counts. */
  pick(side: Side, cls: FightClass, now: number) {
    const p = this.who[side];
    if (p.own || !this.whisper || (this.phase !== 'wait' && this.phase !== 'pick')) return;
    p.own = cls;
    this.whisper(side, cls);
    if (this.phase === 'pick') {
      this.say(now);
      this.chosen(now);
    }
  }
  private chosen(now: number) {
    if (this.phase === 'pick' && this.who.every((p) => p.own) && (!this.openMs || now >= this.until)) this.ready(now);
  }
  /** Its socket closed: it has a few seconds to come back. */
  away(side: Side, now: number) {
    const p = this.who[side];
    p.here = false;
    p.gone = now;
  }

  private ready(now: number) {
    const f = RULES.fight;
    const [a, b] = this.who;
    // Rounds after the first start again from the same places.
    if (this.round === 1 && !this.spots[0][0] && !this.spots[0][1]) this.spots = fightSpots(this.island, this.rings, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    this.phase = 'ready';
    this.until = now + f.readyMs;
    this.end = null;
    this.combat.clear();
    this.who.forEach((p, i) => {
      const [x, z] = this.spots[i]!;
      Object.assign(p, { x, z, y: 0, ...rested(), off: null, seen: now, heard: now });
    });
    this.say(now);
  }

  /** A position from the page. False when the spirit cannot be there: nobody is told. */
  step(side: Side, at: StrollStep, now: number): boolean {
    const p = this.who[side];
    p.heard = now;
    const x = at[0] / 100, z = at[1] / 100, y = at[2] / 100;
    if (this.phase === 'ready' && Math.hypot(x - p.x, z - p.z) > 1.5) return false;
    if (this.phase === 'go' && !this.follows(p, at, now)) return false;
    Object.assign(p, { x, z, y, seen: now });
    if (this.phase !== 'go') return true;
    this.combat.moved(p, now);
    p.off = this.land(x, z) ? null : p.off ?? now;
    if (y < RULES.fight.fallen) this.finish(other(side), 'fall', now);
    return true;
  }

  private follows(p: Fighter, at: StrollStep, now: number): boolean {
    // Just taken elsewhere by an ability: steps sent before that are old.
    if (p.led) {
      if (now < p.led.until && Math.hypot(at[0] / 100 - p.led.x, at[1] / 100 - p.led.z) > 1.6) return false;
      p.led = null;
    }
    return believable(p, at, now, RULES.fight.pace * bodyOf(p.own).pace);
  }

  /** What the player presses. Presses that cannot be done now are simply ignored. */
  act(side: Side, move: FightMove, now: number): void {
    this.who[side].heard = now;
    if (move === 'leave') return this.leave(side, now);
    if (this.phase !== 'go') return;
    this.tick(now);
    if ((this.phase as string) !== 'go') return;
    this.combat.press(side, move, now);
  }

  /** Lets time pass: blows land, rounds end. Called at every message and by a short timer. */
  tick(now: number): void {
    const f = RULES.fight;
    if (this.phase === 'over') return;
    // Who is choosing a class stands still: only a closed page counts there.
    if (this.phase !== 'wait' && !(this.phase === 'pause' && now >= this.until))
      for (const s of [0, 1] as const) {
        const p = this.who[s];
        if ((!p.here && now - p.gone > f.graceMs) || (p.here && this.phase !== 'pick' && now - p.heard > f.silenceMs + f.graceMs)) return this.leave(s, now);
      }
    if (this.phase === 'go') {
      for (const s of [0, 1] as const) {
        const p = this.who[s];
        if (p.off != null && now - p.off > f.airMs) return this.finish(other(s), 'fall', now);
      }
      this.combat.tick(now);
    }
    if (now < this.until) return;
    if (this.phase === 'wait') {
      // Someone never came: nobody wins.
      this.phase = 'over';
      this.end = { winner: null, how: 'left' };
      this.say(now, { k: 'end', winner: null, how: 'left', x: 0, z: 0 });
    } else if (this.phase === 'pick') {
      // Out of time: chance chooses.
      for (const s of [0, 1] as const) if (!this.who[s].own) this.pick(s, FIGHT_CLASSES[Math.floor(this.random() * FIGHT_CLASSES.length)]!, now);
      this.chosen(now);
    } else if (this.phase === 'ready') {
      this.phase = 'go';
      this.until = now + f.roundMs;
      this.say(now);
    } else if (this.phase === 'go') {
      const [a, b] = this.who;
      this.finish(Math.ceil(a.hp) === Math.ceil(b.hp) ? null : a.hp > b.hp ? 0 : 1, 'time', now);
    } else if (this.phase === 'pause') {
      const [a, b] = this.who;
      if (Math.max(a.wins, b.wins) > f.rounds / 2 || this.round >= f.rounds) {
        this.phase = 'over';
        this.until = now;
        this.end = { winner: a.wins === b.wins ? null : a.wins > b.wins ? 0 : 1, how: this.end?.how ?? 'time' };
        this.say(now);
      } else {
        this.round++;
        this.ready(now);
      }
    }
  }

  private finish(winner: Side | null, how: RoundEnd, now: number) {
    if (this.phase !== 'go') return;
    const loser = this.who[winner == null ? 0 : other(winner)];
    if (winner != null) this.who[winner].wins++;
    if (how === 'fall') loser.hp = 0;
    this.phase = 'pause';
    this.combat.clear();
    this.until = now + RULES.fight.pauseMs;
    this.end = { winner, how };
    for (const p of this.who) p.guard = p.charge = p.lit = p.gather = null;
    this.say(now, { k: 'end', winner, how, x: Math.round(loser.x * 100) / 100, z: Math.round(loser.z * 100) / 100 });
  }

  /** Gives up, or never came back. Before the first round starts nobody wins. */
  leave(side: Side, now: number): void {
    if (this.phase === 'over') return;
    const [a, b] = this.who;
    if (this.phase === 'pause' && (Math.max(a.wins, b.wins) > RULES.fight.rounds / 2 || this.round >= RULES.fight.rounds)) {
      // The duel was already decided: closing the page early changes nothing.
      this.until = now;
      return this.tick(now);
    }
    const winner = this.phase === 'wait' || this.phase === 'pick' ? null : other(side);
    this.phase = 'over';
    this.until = now;
    this.end = { winner, how: 'left' };
    this.say(now, { k: 'end', winner, how: 'left', x: this.who[side].x, z: this.who[side].z });
  }
}

export interface FightRow {
  handle: string;
  name: string;
  wins: number;
  losses: number;
}
/** Practice with the tengu master, as this player finds it. */
export interface PracticeView {
  /** The challenge of today, once it is over. */
  today: { level: PracticeLevel; won: boolean } | null;
  /** The hardest level ever won: any of them brings the five masters. */
  best: PracticeLevel | null;
  /** The five masters already beaten: their prize is taken. */
  beaten: FightClass[];
  /** When the next one can start. */
  nextAt: number;
}
export interface FightBoard {
  practice: PracticeView;
  board: FightRow[];
  me: FightRow | null;
  /** This player's experience and style. */
  mine: FightGrowth;
  purse: FightPurse;
  /** When this week's ranking closes. */
  endsAt: number;
  /** Players of the same island with the site open. */
  here: { handle: string; name: string; busy: boolean }[];
}
/** A challenge on its way to the other player's page. */
export interface FightAsk {
  id: number;
  from: { handle: string; name: string };
  to: { handle: string; name: string };
  island: number;
  left: number;
  /** Ki each of the two puts on it. */
  stake?: number;
}
/** What the winner takes when each of the two has put `ki`: their own and the other's, less the cut of the shrine games. */
export const fightPrize = (ki: number) => 2 * ki - Math.ceil(ki * RULES.games.houseCut);
/** What a bet of `mine` would bring back, with `on` Ki in all on the same side and `against` on the other: it changes with the next bets. */
export const crowdPrize = (mine: number, on: number, against: number) => mine + Math.floor(((against - Math.ceil(against * RULES.games.houseCut)) * mine) / Math.max(on, 1));
/** To every page of who has bet on a duel. */
export interface FightBetNews {
  type: 'fight_bet';
  id: number;
  side: Side;
  stake: number;
}
/** To the page of who had Ki on a duel, when it is over. */
export interface FightKiNews {
  type: 'fight_ki';
  id: number;
  stake: number;
  /** What came back: nothing when lost. */
  payout: number;
  /** Their own Ki, given back: nobody won. */
  back: boolean;
  crowd: boolean;
}
/** What a player could put on a duel now. */
export interface FightPurse {
  ki: number;
  /** Before the daily cap of the games. */
  left: number;
  /** Too new for the games: tasks still to do, and when the days are enough. */
  lock?: { tasks: number; at: number | null };
}
