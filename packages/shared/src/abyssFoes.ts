import { type AbyssFloor, type FoeKind, type FoePose } from './abyss.js';
import { burst, type AbyssRun, type Foe, type Script } from './abyssRun.js';
import { RULES } from './rules.js';

/**
 * Who lives in the first five floors, and what happens on each one. Every foe has one thing that hurts and one way to
 * beat it. A script yields the milliseconds it waits; `r.pace` makes all of them quicker in the nightmare.
 */

const A = RULES.abyss;
/** Strikes, waiting less when everything is faster. */
const w = (r: AbyssRun, ms: number) => ms / r.pace;

/** Walks to a player until it is within `near`; gives back who, or null. */
export function* chase(r: AbyssRun, f: Foe, near: number, pace = 1, most = 4000): Generator<number, number | null, void> {
  for (const end = r.now + most; r.now < end; ) {
    const i = r.prey(f);
    if (i == null) {
      r.halt(f);
      yield 300;
      continue;
    }
    if (r.far(f, i) <= near) {
      r.halt(f);
      return i;
    }
    f.goal = { who: i, keep: near * 0.85, pace };
    f.eyes = i;
    yield 90;
  }
  return null;
}
/** Goes round a player at a distance, waiting for its turn to strike. */
export function* circle(r: AbyssRun, f: Foe, i: number, far: number, ms: number): Script {
  const side = f.mind.side ??= r.chance(0.5) ? 1 : -1;
  for (const end = r.now + ms; r.now < end; ) {
    const p = r.who[i]!, a = Math.atan2(f.f.x - p.x, f.f.z - p.z) + side * 0.5;
    const x = p.x + Math.sin(a) * far, z = p.z + Math.cos(a) * far;
    if (!f.high && !r.land(x, z)) f.mind.side = -side;
    f.goal = { x, z, keep: 0.2, pace: 0.7 };
    yield 260;
  }
  r.halt(f);
}
const show = (r: AbyssRun, f: Foe, p: FoePose) => r.pose(f, p);

/** Breathes a cone of fire ahead, and does not turn while it burns: get behind it. */
function* lantern(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 3);
  if (i == null) return;
  if (!r.turn(f, 2600)) return yield* circle(r, f, i, 3.6, 700);
  r.halt(f, r.way(f, i));
  show(r, f, 'wind');
  r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.9, yaw: f.yaw, half: 0.52 }, 'fire', 850, { damage: A.foes.lantern.damage, push: 3, lift: 0, stun: 260 }, { stay: 1150, every: 560 });
  yield w(r, 850);
  show(r, f, 'hit');
  yield 1200;
  show(r, f, 'idle');
  yield w(r, r.between(900, 1700));
}

/** Jumps on the head of who it looks at; stuck in the boards when it lands. */
function* umbrella(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 5.2);
  if (i == null) return;
  if (!r.turn(f, 1900)) return yield* circle(r, f, i, 4.6, 600);
  r.halt(f, r.way(f, i));
  show(r, f, 'wind');
  yield w(r, 420);
  const p = r.who[i]!;
  let { x, z } = p;
  if (!r.land(x, z)) ({ x, z } = f.f);
  const from = { x: f.f.x, z: f.f.z }, ms = w(r, 760);
  r.zone(f, { s: 'disc', x, z, r: 1.55 }, 'slam', 760, { damage: A.foes.umbrella.damage, push: 8, lift: 2.2, stun: 420, heavy: true });
  show(r, f, 'hit');
  f.high = true;
  const start = r.now;
  while (r.now - start < ms) {
    const k = Math.min(1, (r.now - start) / ms);
    Object.assign(f.f, { x: from.x + (x - from.x) * k, z: from.z + (z - from.z) * k });
    f.y = Math.sin(k * Math.PI) * 3;
    yield 40;
  }
  Object.assign(f.f, { x, z });
  f.high = false;
  f.y = 0;
  // Its foot is in the wood.
  r.expose(f, 1250);
}

/** Follows, gets close, swells and bursts. From afar it bursts among its friends. */
function* wisp(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 1.35);
  if (i == null) return;
  show(r, f, 'wind');
  r.halt(f);
  r.zone(f, { s: 'disc', x: f.f.x, z: f.f.z, r: 1.9 }, 'fire', 640, { damage: A.foes.wisp.damage, push: 9, lift: 2.4, stun: 420, heavy: true }, { tied: false });
  yield w(r, 640);
  burst(r, f, -1, false);
}

/** A big blade and a shield in front: only a charged blow opens it, or a hand from behind. */
function* armour(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 2.5);
  if (i == null) return;
  if (!r.turn(f, 2400)) return yield* circle(r, f, i, 3, 600);
  const blows = r.chance(0.45) ? 2 : 1;
  for (let n = 0; n < blows; n++) {
    r.halt(f, r.way(f, i));
    show(r, f, 'wind');
    r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.1, yaw: f.yaw, half: 0.85 }, 'slash', n ? 520 : 780, { damage: A.foes.armour.damage, push: 8, lift: 1.6, stun: 420, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 1700) });
    yield w(r, n ? 520 : 780);
    show(r, f, 'hit');
    yield 260;
  }
  yield w(r, 700);
  show(r, f, 'idle');
  f.eyes = i;
  yield w(r, r.between(500, 1100));
}

/** Stays high, throws feathers that push towards the edge. A perfect guard gives them back. */
function* crow(r: AbyssRun, f: Foe): Script {
  while (f.y < 2.5) {
    f.high = true;
    f.y = Math.min(2.6, f.y + 0.16);
    yield 50;
  }
  const i = r.prey(f);
  if (i == null) return void (yield 400);
  // It looks for the side from which its feathers push into the void.
  const p = r.who[i]!;
  let best = r.between(0, 6.28), near = Infinity;
  for (let a = 0; a < 6.28; a += 0.52) {
    let d = 0;
    while (d < 7 && r.land(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d)) d += 0.7;
    if (d < near) [best, near] = [a, d];
  }
  const way = best + Math.PI + r.between(-0.5, 0.5);
  f.goal = { x: p.x + Math.sin(way) * 5.5, z: p.z + Math.cos(way) * 5.5, keep: 0.4, pace: 1 };
  yield w(r, r.between(1100, 1800));
  r.halt(f);
  f.eyes = i;
  yield w(r, 350);
  if (!r.turn(f, 700) || r.heroes[i]!.state !== 'up') return void (yield 500);
  show(r, f, 'wind');
  yield w(r, 480);
  show(r, f, 'hit');
  r.combat.shoot(f.slot, 'bolt', p, r.now, 0.72);
  yield 300;
  show(r, f, 'idle');
  yield w(r, r.between(300, 900));
}

/** A small spider of the weaver: runs, bites, runs away. */
function* spider(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 1.5);
  if (i == null) return;
  if (!r.turn(f, 700)) return yield* circle(r, f, i, 3, 500);
  r.halt(f, r.way(f, i));
  show(r, f, 'wind');
  r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 1.9, yaw: f.yaw, half: 0.7 }, 'claw', 460, { damage: A.foes.spider.damage, push: 3, lift: 0, stun: 240 });
  yield w(r, 460);
  show(r, f, 'hit');
  yield 250;
  yield* circle(r, f, i, 3.6, w(r, r.between(900, 1600)));
}

/** Looks like one of the players. Blows of the hands, like theirs. */
function* double(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 1.9);
  if (i == null) return;
  if (!r.turn(f, 900)) return yield* circle(r, f, i, 3.2, 600);
  for (let n = 0; n < 2; n++) {
    r.halt(f, r.way(f, i));
    show(r, f, 'wind');
    r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 2.2, yaw: f.yaw, half: 0.6 }, 'claw', 430, { damage: A.foes.double.damage, push: 4, lift: 0, stun: 260 }, { then: (_, how) => how === 'parry' && r.daze(f, 900) });
    yield w(r, 430);
    show(r, f, 'hit');
    yield 220;
  }
  yield* circle(r, f, i, 3.4, w(r, r.between(900, 1700)));
}

/** The red one: a club, near. Furious alone. */
function* red(r: AbyssRun, f: Foe): Script {
  const fury = f.mind.rage ? A.twins.rage : 1;
  const i = yield* chase(r, f, r.chance(0.35) ? 7 : 2.9, fury);
  if (i == null) return;
  const { damage } = A.twins, far = r.far(f, i);
  r.halt(f, r.way(f, i));
  if (far > 4) {
    // Head down, straight ahead: against a pillar it hurts itself.
    show(r, f, 'wind2');
    const yaw = f.yaw, long = 9;
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 2.1 }, 'slam', 900 / fury, { damage, push: 13, lift: 3, stun: 560, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 420 });
    yield w(r, 900 / fury);
    show(r, f, 'hit2');
    if (yield* rush(r, f, yaw, long, 17)) return r.expose(f, 2400);
    yield w(r, 900 / fury);
    return show(r, f, 'idle');
  }
  const blows = f.mind.rage ? 3 : r.chance(0.5) ? 2 : 1;
  for (let n = 0; n < blows; n++) {
    r.halt(f, r.way(f, i));
    show(r, f, 'wind');
    const ms = (n ? 560 : 820) / fury;
    r.zone(f, { s: 'disc', x: f.f.x + Math.sin(f.yaw) * 2, z: f.f.z + Math.cos(f.yaw) * 2, r: 2.1 }, 'slam', ms, { damage, push: 10, lift: 3, stun: 520, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 1900) });
    yield w(r, ms);
    show(r, f, 'hit');
    yield 280;
  }
  yield w(r, 900 / fury);
  show(r, f, 'idle');
  yield w(r, r.between(400, 900) / fury);
}
/** The blue one: boulders from afar, a stamp that shakes the boards. */
function* blue(r: AbyssRun, f: Foe): Script {
  const fury = f.mind.rage ? A.twins.rage : 1;
  const i = yield* chase(r, f, f.mind.rage ? 6 : 8.5, fury);
  if (i == null) return;
  r.halt(f, r.way(f, i));
  if (r.far(f, i) < 3.6 || r.chance(0.3)) {
    show(r, f, 'wind2');
    r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 0.8, speed: 7, max: 9 }, 'stone', 850 / fury, { damage: 11, push: 7, lift: 3.4, stun: 460, heavy: true });
    yield w(r, 850 / fury);
    show(r, f, 'hit2');
    yield w(r, 1300 / fury);
    return show(r, f, 'idle');
  }
  const n = 1 + Number(r.chance(0.5)) + Number(!!f.mind.rage);
  for (let k = 0; k < n; k++) {
    const p = r.who[i]!;
    r.halt(f, r.way(f, i));
    show(r, f, 'wind');
    r.zone(f, { s: 'disc', x: p.x, z: p.z, r: 1.9 }, 'stone', 1050 / fury, { damage: 13, push: 9, lift: 2.6, stun: 480, heavy: true });
    yield w(r, 460 / fury);
    show(r, f, 'hit');
    yield w(r, 420 / fury);
  }
  show(r, f, 'idle');
  // Never far from its brother, never next to the players.
  const p = r.who[i]!, a = Math.atan2(f.f.x - p.x, f.f.z - p.z) + r.between(-0.8, 0.8);
  f.goal = { x: p.x + Math.sin(a) * 7, z: p.z + Math.cos(a) * 7, keep: 0.5, pace: 1.1 * fury };
  yield w(r, r.between(900, 1500) / fury);
}

/** Runs straight on. True when it ends against a pillar. */
export function* rush(r: AbyssRun, f: Foe, yaw: number, long: number, speed: number): Generator<number, boolean, void> {
  let left = long;
  let before = r.now;
  while (left > 0) {
    yield 45;
    const d = Math.min(left, ((r.now - before) / 1000) * speed);
    before = r.now;
    left -= d;
    const x = f.f.x + Math.sin(yaw) * d, z = f.f.z + Math.cos(yaw) * d;
    if (!r.land(x + Math.sin(yaw) * f.r * 0.6, z + Math.cos(yaw) * f.r * 0.6)) return false;
    if (r.map.posts.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + f.r * 0.7)) return true;
    Object.assign(f.f, { x, z });
  }
  return false;
}

export const BRAINS: Record<keyof typeof A.foes | 'red' | 'blue', (r: AbyssRun, f: Foe) => Script> = { lantern, umbrella, wisp, armour, crow, spider, double, red, blue };

// ---------------------------------------------------------------------------
// Floors

/** Sends foes a few at a time, from the doors far from the players. */
function* send(r: AbyssRun, list: readonly FoeKind[], every = 650, near: number = Math.min(A.near, 3 + r.party)): Script {
  r.toCome += list.length;
  for (const kind of list) {
    while (r.standing().length >= near) yield 250;
    const [x, z] = farDoor(r);
    r.spawn(kind, x + r.between(-0.6, 0.6), z + r.between(-0.6, 0.6));
    r.toCome--;
    yield w(r, every);
  }
}
function farDoor(r: AbyssRun): [number, number] {
  const up = r.up();
  const list = r.map.doors.filter(([x, z]) => r.land(x, z)).map((d) => ({ d, far: Math.min(...up.map((i) => Math.hypot(r.who[i]!.x - d[0], r.who[i]!.z - d[1]))) }));
  const good = list.filter((o) => o.far > 4);
  return (good.length ? r.pick(good) : list.sort((a, b) => b.far - a.far)[0] ?? { d: [r.map.start.x, r.map.start.z] as [number, number] }).d;
}
function* empty(r: AbyssRun): Script {
  while (r.standing().length || r.toCome) yield 200;
}
/** The same list for one, longer for more. */
const many = (r: AbyssRun, list: FoeKind[]): FoeKind[] => {
  const n = Math.round(list.length * (1 + A.crowd * (r.party - 1)));
  return Array.from({ length: n }, (_, i) => list[i % list.length]!);
};

function* lanterns(r: AbyssRun): Script {
  for (const wave of [['lantern', 'lantern', 'wisp'], ['umbrella', 'lantern', 'umbrella', 'wisp'], ['armour', 'lantern', 'umbrella', 'wisp', 'wisp'], ['umbrella', 'armour', 'lantern', 'wisp']] as FoeKind[][]) {
    r.say({ k: 'word', what: 'wave' });
    yield* send(r, many(r, wave));
    yield* empty(r);
    yield 900;
  }
}
function* bridges(r: AbyssRun): Script {
  const goal = r.map.goal!;
  // Somebody waits on every isle; crows come for who stands still.
  const guards: FoeKind[] = ['lantern', 'umbrella', 'armour', 'umbrella'];
  r.map.doors.forEach(([x, z], i) => {
    r.spawn(guards[i]!, x, z);
    if (r.party > 2) r.spawn('wisp', x + 1, z);
  });
  let next = r.now + w(r, 3500);
  for (;;) {
    const up = r.up();
    if (up.length && up.every((i) => Math.hypot(r.who[i]!.x - goal.x, r.who[i]!.z - goal.z) < goal.r)) return;
    if (r.now > next && r.standing().filter((f) => f.kind === 'crow').length < 1 + Math.ceil(r.party / 2)) {
      next = r.now + w(r, r.between(7000, 10_000));
      const p = r.who[r.pick(up)]!;
      r.spawn('crow', p.x + r.pick([-6, 6]), p.z - 5);
    }
    yield 200;
  }
}
function* twins(r: AbyssRun): Script {
  const [a, b] = [r.spawn('red', ...r.map.doors[0]!), r.spawn('blue', ...r.map.doors[1]!)];
  for (;;) {
    yield 150;
    const here = r.standing().filter((f) => f === a || f === b);
    if (!here.length) return;
    for (const f of here) {
      const alone = r.up().length <= 1;
      if (!f.mind.down || alone || r.now - f.mind.down < A.twins.together) continue;
      // Its twin still stands: it gets up again.
      f.mind.down = 0;
      Object.assign(f, { veiled: false, stun: r.now + 700, wake: r.now + 700, pose: 'rise' });
      f.f.hp = Math.round(f.max * A.twins.back);
      f.brain = BRAINS[f.kind as 'red'](r, f);
      r.say({ k: 'hp', slot: f.slot, hp: f.f.hp });
      r.say({ k: 'word', what: 'rise' });
    }
  }
}
function* dark(r: AbyssRun): Script {
  const kinds: FoeKind[] = ['wisp', 'lantern', 'armour', 'wisp', 'umbrella', 'spider'];
  let n = 0, next = r.now + 1500;
  while (r.fires.size < r.map.fires!.length) {
    const most = Math.min(A.near, 1 + r.fires.size + r.party);
    if (r.now > next && r.standing().length < most) {
      const [x, z] = farDoor(r);
      r.spawn(kinds[n++ % kinds.length]!, x, z);
      next = r.now + w(r, 3400);
    }
    yield 200;
  }
  yield* empty(r);
}
function* parade(r: AbyssRun): Script {
  const total = A.parade + A.paradeMore * (r.party - 1);
  // Lighter at the start, everybody at the end.
  const march: FoeKind[] = ['wisp', 'spider', 'lantern', 'spider', 'umbrella', 'wisp', 'spider', 'crow', 'lantern', 'spider', 'armour', 'umbrella', 'spider', 'wisp'];
  yield* send(r, Array.from({ length: total }, (_, i) => march[i % march.length]!), 520, Math.min(A.near + 1, 4 + r.party));
  yield* empty(r);
}
export const FLOOR_SCRIPTS: Record<Exclude<AbyssFloor, 'boss'>, (r: AbyssRun) => Script> = { lanterns, bridges, twins, dark, parade };
