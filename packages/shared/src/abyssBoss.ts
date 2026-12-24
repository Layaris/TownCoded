import { type AbyssBoss, type AbyssEvent, type NextLord } from './abyss.js';
import { type AbyssRun, type Foe, type Script } from './abyssRun.js';
import { rush } from './abyssFoes.js';
import { LORD_MOVES } from './abyssLords.js';
import { RULES } from './rules.js';

/**
 * The six masters of the last floor, one each week. Three phases: at each one the room loses its outer boards and a new
 * move comes. Each has its own weak moment, and that is when to strike. The nightmare adds the rain of lanterns.
 */

const A = RULES.abyss;
export type Move = (r: AbyssRun, f: Foe, i: number) => Script;
const w = (r: AbyssRun, ms: number) => ms / r.pace;
export const ahead = (f: Foe, far: number, off = 0) => ({ x: f.f.x + Math.sin(f.yaw + off) * far, z: f.f.z + Math.cos(f.yaw + off) * far });
/** How wide the room still is. */
export const roomR = (r: AbyssRun) => (r.gone.has(1) ? 6.4 : r.gone.has(20) ? 8.7 : 11);
/** Keeps a point inside what is left of the room. */
export function inside(r: AbyssRun, x: number, z: number, less = 0.8) {
  const most = roomR(r) - less, far = Math.hypot(x, z);
  return far > most ? { x: (x / far) * most, z: (z / far) * most } : { x, z };
}
/** Walks near a player, for `most` at the longest. */
export function* near(r: AbyssRun, f: Foe, i: number, far: number, most: number, pace = 1): Script {
  for (const end = r.now + w(r, most); r.now < end && r.heroes[i]!.state === 'up' && r.far(f, i) > far; ) {
    f.goal = { who: i, keep: far * 0.85, pace };
    yield 90;
  }
  r.halt(f);
}

// --- kappa: water. A perfect guard makes it bow, and the water on its head spills.

const spill = (r: AbyssRun, f: Foe) => (_: number, how: string) => {
  if (how !== 'parry' || r.now < (f.mind.dry ?? 0)) return;
  f.mind.dry = r.now + 11_000;
  r.say({ k: 'word', what: 'spill' });
  r.expose(f, 4300);
};
const kappaMoves: Record<string, Move> = {
  *claw(r, f, i) {
    yield* near(r, f, i, 2.7, 2600, 1.15);
    for (let n = 0; n < 3; n++) {
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind');
      r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.6, yaw: f.yaw, half: 0.75 }, 'claw', n ? 520 : 720, { damage: 14, push: 6, lift: 1, stun: 380 }, { then: spill(r, f) });
      yield w(r, n ? 520 : 720);
      r.pose(f, 'hit');
      yield w(r, 230);
      if (r.far(f, i) > 2.6) yield* near(r, f, i, 2.6, 350, 1.6);
    }
    yield w(r, 800);
  },
  *roll(r, f, i) {
    // Inside its shell, spinning across the room, twice.
    for (let n = 0; n < 2; n++) {
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind2');
      const yaw = f.yaw, long = 13;
      r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 2.3 }, 'water', n ? 620 : 900, { damage: 18, push: 14, lift: 2.6, stun: 520, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 480 });
      yield w(r, n ? 620 : 900);
      r.pose(f, 'hit2');
      yield* rush(r, f, yaw, long, 19);
      yield w(r, 300);
    }
    r.pose(f, 'idle');
    yield w(r, 1000);
  },
  *spout(r, f, i) {
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind3');
    yield w(r, 520);
    r.pose(f, 'hit3');
    f.mind.shot = 9;
    for (let n = 0; n < 5; n++) {
      r.combat.shoot(f.slot, 'bolt', r.who[i]!, r.now, 0.75);
      yield w(r, 260);
    }
    r.pose(f, 'idle');
    yield w(r, 700);
  },
  *flood(r, f) {
    // The river comes in: slippery boards and low waves to jump.
    r.halt(f);
    r.pose(f, 'wind3');
    r.wet = r.now + 11_000;
    r.say({ k: 'wet', ms: 11_000 });
    yield w(r, 700);
    r.pose(f, 'hit3');
    for (let n = 0; n < 3; n++) {
      r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 1, speed: 6.4, max: 14 }, 'water', 500, { damage: 12, push: 9, lift: 2.4, stun: 400, heavy: true });
      yield w(r, 1050);
    }
    r.pose(f, 'idle');
    yield 500;
  },
};

// --- nurikabe: a wall. Hard in front, soft when it has fallen.

const nurikabeMoves: Record<string, Move> = {
  *slam(r, f, i) {
    yield* near(r, f, i, 3.2, 3200, 0.95);
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind');
    const yaw = f.yaw;
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long: 5.2, wide: 4.6 }, 'slam', 1050, { damage: 26, push: 9, lift: 2.8, stun: 620, heavy: true });
    yield w(r, 1050);
    r.pose(f, 'hit');
    yield 120;
    // Face down on the boards: now.
    r.expose(f, 3000);
  },
  *advance(r, f, i) {
    // It walks, and pushes everything it meets towards the void.
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind2');
    yield w(r, 650);
    r.pose(f, 'hit2');
    const yaw = f.yaw;
    for (let n = 0; n < 5; n++) {
      const p = ahead(f, 0.4);
      r.zone(f, { s: 'line', x: p.x, z: p.z, yaw, long: 2.2, wide: 5.4 }, 'stone', 260, { damage: 7, push: 13, lift: 1.4, stun: 300, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } });
      f.goal = { x: f.f.x + Math.sin(yaw) * 3, z: f.f.z + Math.cos(yaw) * 3, keep: 0.1, pace: 2 };
      yield w(r, 330);
    }
    r.halt(f, yaw);
    r.pose(f, 'idle');
    yield w(r, 900);
  },
  *stones(r, f) {
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 450);
    r.pose(f, 'hit3');
    for (let n = 0; n < 4; n++) {
      for (const i of r.up()) r.zone(f, { s: 'disc', x: r.who[i]!.x, z: r.who[i]!.z, r: 1.6 }, 'stone', 850, { damage: 15, push: 5, lift: 5, stun: 480, heavy: true });
      yield w(r, 560);
    }
    r.pose(f, 'idle');
    yield w(r, 1000);
  },
  *quake(r, f) {
    r.halt(f);
    for (let n = 0; n < 2; n++) {
      r.pose(f, 'wind');
      r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 1, speed: 7.5, max: 13 }, 'stone', 800, { damage: 16, push: 8, lift: 3.4, stun: 460, heavy: true });
      yield w(r, 800);
      r.pose(f, 'hit');
      yield w(r, 500);
    }
    r.pose(f, 'idle');
    yield w(r, 900);
  },
};

// --- bakeneko: a cat with two tails that takes your face.

const bakenekoMoves: Record<string, Move> = {
  *swipe(r, f, i) {
    yield* near(r, f, i, 2.3, 2200, 1.6);
    for (const off of [0, 0.5, -0.5]) {
      r.halt(f, r.way(f, i) + off * 0.4);
      r.pose(f, 'wind');
      r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.3, yaw: f.yaw, half: 0.7 }, 'claw', 470, { damage: 12, push: 5, lift: 0.8, stun: 340 }, { then: (_, how) => how === 'parry' && r.expose(f, 1600) });
      yield w(r, 470);
      r.pose(f, 'hit');
      yield w(r, 170);
      if (r.far(f, i) > 2.4) yield* near(r, f, i, 2.2, 260, 2.2);
    }
    r.pose(f, 'idle');
    yield w(r, 1100);
  },
  *pounce(r, f, i) {
    for (let n = 0; n < 2; n++) {
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind2');
      yield w(r, 380);
      const p = r.who[i]!, to = inside(r, p.x, p.z), from = { x: f.f.x, z: f.f.z }, ms = w(r, 720), start = r.now;
      r.zone(f, { s: 'disc', ...to, r: 2 }, 'claw', 720, { damage: 18, push: 10, lift: 2.8, stun: 500, heavy: true });
      r.pose(f, 'hit2');
      f.high = true;
      while (r.now - start < ms) {
        const k = Math.min(1, (r.now - start) / ms);
        Object.assign(f.f, { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k });
        f.y = Math.sin(k * Math.PI) * 2.6;
        yield 40;
      }
      Object.assign(f.f, to);
      [f.y, f.high] = [0, false];
      yield w(r, 420);
    }
    r.pose(f, 'idle');
    yield w(r, 1000);
  },
  *flames(r, f, i) {
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind3');
    yield w(r, 500);
    r.pose(f, 'hit3');
    f.mind.shot = 8;
    for (let n = 0; n < 6; n++) {
      const a = r.way(f, i) + (n % 2 ? 1 : -1) * 0.35 * (n / 5);
      r.combat.shoot(f.slot, 'bolt', { x: f.f.x + Math.sin(a) * 5, z: f.f.z + Math.cos(a) * 5 }, r.now, 0.68);
      yield w(r, 240);
    }
    r.pose(f, 'idle');
    yield w(r, 800);
  },
  *mask(r, f) {
    // Smoke, and three more spirits in the room. One of them has two tails in its shadow.
    r.halt(f);
    r.pose(f, 'hide');
    yield 500;
    f.veiled = true;
    const up = r.up(), n = 3 + Number(r.party > 2), real = Math.floor(r.between(0, n)), turn = r.between(0, 6.28);
    const made: Foe[] = [];
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2, at = inside(r, Math.sin(a) * 5, Math.cos(a) * 5);
      const d = r.spawn('double', at.x, at.z, { like: up[k % up.length], ...(k === real ? { real: true } : {}) });
      if (d) made.push(d);
    }
    const truth = made[real];
    if (truth) truth.f.hp = truth.max = 9999;
    const end = r.now + 14_000;
    while (r.now < end && truth && r.standing().includes(truth) && truth.f.hp >= 9999 && r.standing().some((o) => made.includes(o) && o !== truth)) yield 120;
    const found = !!truth && r.standing().includes(truth) && truth.f.hp < 9999;
    if (truth) Object.assign(f.f, inside(r, truth.f.x, truth.f.z));
    for (const d of made) r.remove(d, 'gone');
    f.veiled = false;
    r.pose(f, 'idle');
    if (found) {
      r.say({ k: 'word', what: 'found' });
      r.expose(f, 3800);
    } else yield 300;
  },
};

// --- jorogumo: threads. The tie is cut against one of her own legs.

const jorogumoMoves: Record<string, Move> = {
  *legs(r, f, i) {
    yield* near(r, f, i, 3.4, 2800, 1.1);
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind');
    for (const off of [0, 0.7, -0.7, 0]) {
      const p = ahead(f, off ? 2.9 : 2.4, off);
      r.zone(f, { s: 'disc', ...p, r: 1.35 }, 'claw', 620, { damage: 15, push: 7, lift: 1.6, stun: 420, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 1800) });
      yield w(r, 300);
    }
    yield w(r, 330);
    r.pose(f, 'hit');
    yield w(r, 1100);
    r.pose(f, 'idle');
  },
  *web(r, f) {
    // Sticky pools: whoever stays in is slow, and is bitten.
    r.halt(f);
    r.pose(f, 'wind2');
    yield w(r, 420);
    r.pose(f, 'hit2');
    for (let n = 0; n < 2 + r.party; n++) {
      const p = r.who[r.pick(r.up())]!, a = r.between(0, 6.28), d = n ? r.between(1, 3.5) : 0, at = inside(r, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d);
      r.zone(f, { s: 'disc', ...at, r: 1.9 }, 'web', 900, { damage: 6, push: 0, lift: 0, stun: 160 }, { stay: 7000, every: 1000 });
      yield w(r, 220);
    }
    r.pose(f, 'idle');
    yield w(r, 700);
  },
  *tie(r, f) {
    const up = r.up();
    if (r.thread || !up.length) return;
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 650);
    r.pose(f, 'hit3');
    const a = r.pick(up), b = up.length > 1 ? r.pick(up.filter((i) => i !== a)) : null;
    // Alone: tied to a peg on the other side of her.
    const p = r.who[a]!, far = Math.hypot(p.x - f.f.x, p.z - f.f.z) || 1;
    const peg = inside(r, f.f.x - ((p.x - f.f.x) / far) * 3.6 + r.between(-2.5, 2.5), f.f.z - ((p.z - f.f.z) / far) * 3.6 + r.between(-2.5, 2.5));
    r.thread = { a, b, x: Math.round(peg.x * 100) / 100, z: Math.round(peg.z * 100) / 100, until: r.now + 12_000, boss: f };
    r.say({ k: 'thread', a, b, x: r.thread.x, z: r.thread.z, on: true });
    yield w(r, 600);
    r.pose(f, 'idle');
  },
  *brood(r, f) {
    r.halt(f);
    r.pose(f, 'wind2');
    yield w(r, 700);
    r.pose(f, 'hit2');
    for (let n = r.standing().filter((o) => o.kind === 'spider').length; n < 2 + r.party; n++) {
      const a = r.between(0, 6.28), at = inside(r, f.f.x + Math.sin(a) * 2.2, f.f.z + Math.cos(a) * 2.2);
      r.spawn('spider', at.x, at.z);
      yield 200;
    }
    r.pose(f, 'idle');
    yield w(r, 900);
  },
};

// --- tengu: winds, and a dive that leaves his nose in the boards.

const tenguMoves: Record<string, Move> = {
  *dive(r, f, i) {
    r.halt(f);
    r.pose(f, 'wind2');
    yield w(r, 350);
    f.high = true;
    while (f.y < 6) {
      f.y += 0.55;
      yield 40;
    }
    // His shadow follows, then stops: that is where he falls.
    f.goal = { who: i, keep: 0.1, pace: 2.6 };
    yield w(r, 1250);
    r.halt(f);
    const at = inside(r, f.f.x, f.f.z);
    Object.assign(f.f, at);
    r.zone(f, { s: 'disc', ...at, r: 2.5 }, 'wind', 520, { damage: 23, push: 13, lift: 3.4, stun: 600, heavy: true });
    yield w(r, 380);
    r.pose(f, 'hit2');
    while (f.y > 0) {
      f.y = Math.max(0, f.y - 2);
      yield 40;
    }
    f.high = false;
    r.expose(f, 2500);
  },
  *gale(r, f, i) {
    // The fan: everybody towards the void, with blades of air in it.
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind');
    const yaw = f.yaw;
    yield w(r, 650);
    r.pose(f, 'hit');
    r.gust(Math.sin(yaw), Math.cos(yaw), 4, 1900);
    f.mind.shot = 9;
    for (let n = 0; n < 4; n++) {
      const a = yaw + (n - 1.5) * 0.28;
      r.combat.shoot(f.slot, 'bolt', { x: f.f.x + Math.sin(a) * 5, z: f.f.z + Math.cos(a) * 5 }, r.now, 0.7);
      yield w(r, 420);
    }
    r.pose(f, 'idle');
    yield w(r, 900);
  },
  *slash(r, f, i) {
    yield* near(r, f, i, 2.5, 2000, 1.7);
    for (let n = 0; n < 3; n++) {
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind');
      r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.7, yaw: f.yaw, half: 0.8 }, 'slash', n === 2 ? 700 : 480, { damage: n === 2 ? 18 : 12, push: n === 2 ? 14 : 5, lift: n === 2 ? 3 : 0.6, stun: 400, heavy: n === 2 }, { then: (_, how) => how === 'parry' && r.expose(f, 1700) });
      yield w(r, n === 2 ? 700 : 480);
      r.pose(f, 'hit');
      yield w(r, 200);
      if (r.far(f, i) > 2.8) yield* near(r, f, i, 2.6, 260, 2.2);
    }
    r.pose(f, 'idle');
    yield w(r, 1000);
  },
  *whirl(r, f) {
    // Two whirlwinds cross the room.
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 500);
    r.pose(f, 'hit3');
    const R = roomR(r), a = r.between(0, 6.28);
    for (let n = 0; n < 9; n++) {
      for (const side of [0, Math.PI]) {
        const k = 1 - (n / 8) * 2, x = Math.sin(a + side) * R * 0.85 * k, z = Math.cos(a + side) * R * 0.85 * k;
        r.zone(f, { s: 'disc', x: x + Math.cos(a) * (side ? 2.4 : -2.4), z: z - Math.sin(a) * (side ? 2.4 : -2.4), r: 1.7 }, 'wind', 620, { damage: 11, push: 6, lift: 6.5, stun: 520, heavy: true });
      }
      yield w(r, 300);
    }
    r.pose(f, 'idle');
    yield w(r, 800);
  },
};

// --- umibozu: too big for the room. He sweeps it with his arms; his hands stay on the edge afterwards.

/** Where he leans, outside the room. */
const lean = (r: AbyssRun, f: Foe, a: number) => {
  const R = roomR(r) - 1.3;
  Object.assign(f.f, { x: Math.sin(a) * R, z: Math.cos(a) * R });
  [f.yaw, f.goal, f.eyes] = [a + Math.PI, null, null];
  f.mind.at = a;
};
const umibozuMoves: Record<string, Move> = {
  *arm(r, f) {
    // An arm across the whole room, low: jump. Then the hand rests on the boards.
    r.pose(f, 'wind');
    const spin = r.pick([-1, 1]) * 1.7, yaw = f.yaw - Math.sign(spin) * 1.5;
    r.zone(f, { s: 'sweep', x: f.f.x, z: f.f.z, r: roomR(r) * 2, yaw, spin: spin * r.pace, wide: 1.5 }, 'water', 1000, { damage: 19, push: 13, lift: 2.8, stun: 540, heavy: true }, { stay: w(r, 1800) });
    yield w(r, 1000);
    r.pose(f, 'hit');
    yield w(r, 1800);
    r.expose(f, 2600);
  },
  *spheres(r, f) {
    // Slow, heavy: he can only be reached from afar by his own spheres.
    r.pose(f, 'wind2');
    yield w(r, 600);
    r.pose(f, 'hit2');
    f.mind.shot = 15;
    for (let n = 0; n < 4; n++) {
      r.combat.shoot(f.slot, 'blast', r.who[r.pick(r.up())]!, r.now, 0.7);
      yield w(r, 720);
    }

    r.pose(f, 'idle');
    yield w(r, 900);
  },
  *fists(r, f) {
    r.pose(f, 'wind');
    for (let n = 0; n < 4 && r.up().length; n++) {
      const p = r.who[r.pick(r.up())]!, at = inside(r, p.x, p.z, 0.4);
      r.zone(f, { s: 'disc', ...at, r: 2.3 }, 'slam', 880, { damage: 21, push: 9, lift: 2.8, stun: 560, heavy: true });
      yield w(r, 640);
      r.pose(f, n % 2 ? 'wind' : 'hit');
    }
    r.pose(f, 'idle');
    yield w(r, 1100);
  },
  *tide(r, f) {
    r.pose(f, 'wind3');
    yield w(r, 400);
    r.pose(f, 'hit3');
    for (let n = 0; n < 3; n++) {
      r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 1, speed: 7, max: roomR(r) * 2 + 2 }, 'water', 600, { damage: 14, push: 10, lift: 2.6, stun: 420, heavy: true });
      yield w(r, 1150);
    }
    r.pose(f, 'idle');
    yield w(r, 1500);
  },
};

/** The nightmare: lanterns fall from the ceiling. */
const rain: Move = function* (r, f) {
  r.halt(f);
  r.pose(f, 'wind3');
  for (let n = 0; n < 10; n++) {
    const a = r.between(0, 6.28), d = Math.sqrt(r.random01()) * (roomR(r) - 1), p = n % 3 ? null : r.who[r.pick(r.up())];
    r.zone(f, { s: 'disc', x: p?.x ?? Math.sin(a) * d, z: p?.z ?? Math.cos(a) * d, r: 1.5 }, 'curse', 900, { damage: 13, push: 5, lift: 1.6, stun: 380 }, { stay: 900, every: 800 });
    yield 210;
  }
  r.pose(f, 'idle');
  yield w(r, 700);
};

/** Moves of the three phases: each phase keeps the ones before. */
const MOVES: Record<AbyssBoss, { of: Record<string, Move>; at: string[][]; rest: number }> = {
  kappa: { of: kappaMoves, at: [['claw', 'claw', 'roll'], ['spout', 'flood'], ['roll', 'claw']], rest: 700 },
  nurikabe: { of: nurikabeMoves, at: [['slam', 'slam', 'stones'], ['advance', 'slam'], ['quake', 'advance']], rest: 650 },
  bakeneko: { of: bakenekoMoves, at: [['swipe', 'swipe', 'pounce'], ['flames', 'mask'], ['pounce', 'mask']], rest: 650 },
  jorogumo: { of: jorogumoMoves, at: [['legs', 'legs', 'web'], ['tie', 'legs'], ['brood', 'tie']], rest: 700 },
  tengu: { of: tenguMoves, at: [['slash', 'dive', 'gale'], ['dive', 'whirl'], ['gale', 'slash']], rest: 650 },
  umibozu: { of: umibozuMoves, at: [['arm', 'fists', 'arm'], ['spheres', 'arm'], ['tide', 'spheres']], rest: 700 },
};
export const phaseOf = (f: Foe) => (f.f.hp <= f.max * A.boss.phases[1]! ? 2 : f.f.hp <= f.max * A.boss.phases[0]! ? 1 : 0);

export function* bossBrain(r: AbyssRun, f: Foe): Script {
  // Asked for now and not when the file is read: the two files need each other.
  const me = f.kind in LORD_MOVES ? LORD_MOVES[f.kind as NextLord] : MOVES[f.kind as AbyssBoss];
  for (;;) {
    const phase = phaseOf(f);
    if (phase > (f.mind.phase ?? 0)) {
      // The room gets smaller: a moment to run to the middle.
      f.mind.phase = phase;
      r.say({ k: 'phase', n: phase });
      r.halt(f);
      r.pose(f, 'wind3');
      const ring = phase === 1 ? 2 : 1;
      r.crack(r.map.slabs.filter((s) => s.ring === ring).map((s) => s.id), w(r, 3000));
      if (phase === 2 && !r.gone.has(20)) r.crack(r.map.slabs.filter((s) => s.ring === 2).map((s) => s.id), w(r, 2200));
      for (const end = r.now + w(r, 3100); r.now < end; ) {
        if (f.kind !== 'umibozu' && Math.hypot(f.f.x, f.f.z) > 4) f.goal = { x: 0, z: 0, keep: 2, pace: 1.6 };
        yield 100;
      }
      r.pose(f, 'idle');
    }
    if (f.kind === 'umibozu' && (f.mind.at === undefined || r.chance(0.5) || Math.hypot(f.f.x, f.f.z) > roomR(r) - 1)) {
      r.pose(f, 'hide');
      f.veiled = true;
      yield w(r, 650);
      lean(r, f, f.mind.at === undefined ? Math.PI : f.mind.at + r.pick([-1, 1]) * r.between(0.8, 2.2));
      f.veiled = false;
      r.pose(f, 'rise');
      yield w(r, 550);
      r.pose(f, 'idle');
    }
    const i = r.prey(f);
    if (i == null) {
      yield 400;
      continue;
    }
    if (f.kind !== 'umibozu') {
      f.eyes = i;
      f.goal = { who: i, keep: 4, pace: 0.8 };
    }
    yield w(r, me.rest * (phase === 2 ? 0.6 : 1) * r.between(0.7, 1.3));
    if ((r.hard || r.deep) && r.chance(0.18) && f.mind.last !== -1) {
      f.mind.last = -1;
      yield* rain(r, f, i);
      continue;
    }
    const names = me.at.slice(0, phase + 1).flat();
    // Never the same one three times.
    let pick = Math.floor(r.between(0, names.length));
    if (names[pick] === names[f.mind.last ?? -1] && r.chance(0.7)) pick = (pick + 1 + Math.floor(r.between(0, names.length - 1))) % names.length;
    f.mind.last = pick;
    yield* me.of[names[pick]!]!(r, f, r.heroes[i]!.state === 'up' ? i : r.prey(f) ?? i);
  }
}

export function* bossFloor(r: AbyssRun): Script {
  const [x, z] = r.map.doors[0]!;
  const f = r.spawn(r.boss, x, z)!;
  if (f.kind === 'umibozu') lean(r, f, Math.PI);
  while (r.standing().includes(f)) yield 150;
}

/** A master was struck. The bakeneko is unmasked by the first blow on the right one. */
export function bossStruck(r: AbyssRun, f: Foe, e: Extract<AbyssEvent, { k: 'hit' }>) {
  // His own sphere, sent back: that is what hurts the giant.
  if (f.kind === 'umibozu' && e.shot && e.blow === 'blast' && e.how === 'hit' && f.exposed <= r.now) r.expose(f, 2200);
}
