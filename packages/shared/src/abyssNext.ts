import { type NextFoe } from './abyss.js';
import { chase, circle, rush } from './abyssFoes.js';
import { angle, type AbyssRun, type Foe, type Script } from './abyssRun.js';
import { type Blow } from './combat.js';
import { RULES } from './rules.js';

/**
 * Who lives in the dungeons to come: the drowned gate, the field of bones, the thunder peak. No floor of the pagoda sends them yet; the tests
 * and `/foes-play.html` do. Same rule as the others: one thing that hurts, one way to beat it. Their lords are in abyssLords.ts.
 */

const N = RULES.abyss.next.foes;
const w = (r: AbyssRun, ms: number) => ms / r.pace;
/** Light blows: a shell and a stone laugh at them. */
const light = (blow: Blow) => blow === 'fast' || blow === 'third' || blow === 'bolt';

// --- The drowned gate

/** Drifts near and discharges all around itself: away from it, then on it while it is empty. */
function* jelly(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 2);
  if (i == null) return;
  if (!r.turn(f, 2600)) return yield* circle(r, f, i, 3.8, 700);
  r.halt(f);
  r.pose(f, 'wind');
  r.zone(f, { s: 'disc', x: f.f.x, z: f.f.z, r: 2.5 }, 'thunder', 950, { damage: N.jelly.damage, push: 4, lift: 1.4, stun: 420 }, { stay: 1300, every: 640 });
  yield w(r, 950);
  r.pose(f, 'hit');
  yield 1350;
  r.expose(f, 1500);
}

/** Throws water that pushes towards the void; then goes under the boards and comes out behind. */
function* drowned(r: AbyssRun, f: Foe): Script {
  let i = yield* chase(r, f, 5.6);
  if (i == null) return;
  if (!r.turn(f, 1900)) return yield* circle(r, f, i, 5, 700);
  const p = r.who[i]!;
  if (r.chance(0.45)) {
    r.halt(f);
    r.pose(f, 'hide');
    yield w(r, 450);
    f.veiled = true;
    yield w(r, 500);
    const a = r.way(f, i), at = [2.4, 1.6, -2.4].map((d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d })).find((o) => r.land(o.x, o.z));
    if (at) Object.assign(f.f, at);
    r.zone(f, { s: 'disc', x: f.f.x, z: f.f.z, r: 1.4 }, 'water', 560, { damage: 5, push: 5, lift: 2.2, stun: 300 });
    yield w(r, 560);
    f.veiled = false;
    f.yaw = r.way(f, i);
    r.pose(f, 'rise');
    yield w(r, 450);
    i = r.prey(f) ?? i;
  }
  r.halt(f, r.way(f, i));
  r.pose(f, 'wind');
  const yaw = f.yaw;
  r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long: 7.2, wide: 1.7 }, 'water', 820, { damage: N.drowned.damage, push: 12, lift: 1.2, stun: 340, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 240 });
  yield w(r, 820);
  r.pose(f, 'hit');
  yield w(r, 650);
  r.pose(f, 'idle');
  yield w(r, r.between(900, 1500));
}

/** The anchor near, the teeth from afar: running, it does not see the pillars. */
function* shark(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, r.chance(0.4) ? 6.5 : 2.7);
  if (i == null) return;
  if (!r.turn(f, 2600)) return yield* circle(r, f, i, 4, 600);
  const { damage } = N.shark;
  r.halt(f, r.way(f, i));
  if (r.far(f, i) > 3.8) {
    r.pose(f, 'wind2');
    const yaw = f.yaw, long = 8.5;
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 1.9 }, 'claw', 860, { damage, push: 11, lift: 2.6, stun: 520, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 420 });
    yield w(r, 860);
    r.pose(f, 'hit2');
    if (yield* rush(r, f, yaw, long, 17)) return r.expose(f, 2400);
    return r.expose(f, 900);
  }
  r.pose(f, 'wind');
  r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.7, yaw: f.yaw, half: 0.95 }, 'slam', 900, { damage, push: 10, lift: 2.6, stun: 500, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 1900) });
  yield w(r, 900);
  r.pose(f, 'hit');
  yield w(r, 850);
  r.pose(f, 'idle');
  yield w(r, r.between(400, 900));
}

/** After a blow it shuts itself in: only a heavy blow opens it, and then it is naked. */
function* shell(r: AbyssRun, f: Foe): Script {
  f.mind.shut = 0;
  const i = yield* chase(r, f, r.chance(0.4) ? 5.5 : 2.3);
  if (i == null) return;
  if (!r.turn(f, 2400)) return yield* circle(r, f, i, 3.4, 600);
  const { damage } = N.shell;
  r.halt(f, r.way(f, i));
  if (r.far(f, i) > 3) {
    f.mind.shut = 1;
    r.pose(f, 'wind2');
    const yaw = f.yaw, long = 7.5;
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 1.8 }, 'stone', 800, { damage, push: 10, lift: 2.4, stun: 460, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 420 });
    yield w(r, 800);
    r.pose(f, 'hit2');
    yield* rush(r, f, yaw, long, 15);
    // Its head is still turning.
    f.mind.shut = 0;
    return r.expose(f, 1300);
  }
  r.pose(f, 'wind');
  r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 2.9, yaw: f.yaw, half: 0.8 }, 'slam', 760, { damage, push: 8, lift: 1.8, stun: 420, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 1700) });
  yield w(r, 760);
  r.pose(f, 'hit');
  yield w(r, 650);
  r.pose(f, 'down');
  f.mind.shut = 1;
  yield w(r, r.between(1500, 2300));
  f.mind.shut = 0;
  r.pose(f, 'idle');
  yield 250;
}

/** It drifts near and swells: spines all around, and then in every direction. Round and hard it laughs at light blows; a heavy one lets all the air out. */
function* fugu(r: AbyssRun, f: Foe): Script {
  f.mind.shut = 0;
  const i = yield* chase(r, f, 2.1);
  if (i == null) return;
  if (!r.turn(f, 2800)) return yield* circle(r, f, i, 3.8, 650);
  r.halt(f, r.way(f, i));
  r.pose(f, 'wind');
  r.zone(f, { s: 'disc', x: f.f.x, z: f.f.z, r: 2.1 }, 'claw', 880, { damage: N.fugu.damage, push: 11, lift: 2.4, stun: 420, heavy: true });
  yield w(r, 880);
  r.pose(f, 'hit');
  f.mind.shut = 1;
  f.mind.shot = 6;
  yield w(r, 260);
  const turn = r.between(0, 0.78);
  for (let n = 0; n < 8; n++) r.combat.shoot(f.slot, 'bolt', { x: f.f.x + Math.sin(turn + n * 0.785) * 4, z: f.f.z + Math.cos(turn + n * 0.785) * 4 }, r.now, 0.5);
  yield w(r, 1700);
  f.mind.shut = 0;
  r.expose(f, 1700);
}

/** The champion of the drowned gate: arms on three sides, then all around, then ink. Out of its ink it is only soft. */
function* octopus(r: AbyssRun, f: Foe): Script {
  const angry = f.f.hp < f.max / 2, i = yield* chase(r, f, r.chance(0.35) ? 7 : 4.4, angry ? 1.35 : 1);
  if (i == null) return;
  const { damage } = N.octopus, turn = (f.mind.turn = (f.mind.turn ?? -1) + 1) % 3;
  r.halt(f, r.way(f, i));
  if (turn === 0) {
    for (let n = 0; n < (angry ? 3 : 2); n++) {
      f.yaw = r.way(f, r.heroes[i]!.state === 'up' ? i : r.prey(f) ?? i);
      r.pose(f, 'wind');
      const ms = n ? 700 : 950;
      for (const off of n % 2 ? [-0.3, 0.3] : [-0.62, 0, 0.62]) r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw: f.yaw + off, long: 6.4, wide: 1.25 }, 'slam', ms, { damage, push: 9, lift: 2.8, stun: 500, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 2800) });
      yield w(r, ms);
      r.pose(f, 'hit');
      yield w(r, 520);
    }
    r.pose(f, 'idle');
    return void (yield w(r, angry ? 500 : 900));
  }
  if (turn === 1) {
    // One arm along the boards, all the way round.
    r.pose(f, 'wind2');
    const spin = r.pick([-1, 1]) * (angry ? 3 : 2.5);
    r.zone(f, { s: 'sweep', x: f.f.x, z: f.f.z, r: 6, yaw: f.yaw - Math.sign(spin) * 1.4, spin: spin * r.pace, wide: 1.1 }, 'slam', 950, { damage: damage - 2, push: 12, lift: 3, stun: 480, heavy: true }, { stay: w(r, 2500) });
    yield w(r, 950);
    r.pose(f, 'hit2');
    yield w(r, 2500);
    r.pose(f, 'idle');
    return void (yield w(r, 700));
  }
  r.pose(f, 'wind3');
  yield w(r, 650);
  r.pose(f, 'hit3');
  for (let n = 0; n < (angry ? 6 : 4) && r.up().length; n++) {
    const p = r.who[r.pick(r.up())]!, a = r.between(0, 6.28), d = n % 2 ? r.between(1.4, 2.6) : 0;
    r.zone(f, { s: 'disc', x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, r: 1.5 }, 'curse', 850, { damage: damage - 7, push: 1, lift: 0, stun: 200 }, { stay: 2600, every: 850 });
    yield w(r, 260);
  }
  yield w(r, 700);
  r.expose(f, 3000);
}

// --- The field of bones

/** A long spear, straight. It gets up again once, unless a heavy blow scatters it. */
function* bones(r: AbyssRun, f: Foe): Script {
  if (f.mind.heap) {
    // Bone after bone, on its feet again.
    f.mind.heap = 0;
    f.f.hp = Math.round(f.max * 0.5);
    r.say({ k: 'hp', slot: f.slot, hp: f.f.hp });
    r.pose(f, 'rise');
    yield 700;
    r.pose(f, 'idle');
  }
  const i = yield* chase(r, f, 3.3);
  if (i == null) return;
  if (!r.turn(f, 1500)) return yield* circle(r, f, i, 4, 600);
  const blows = 1 + Number(r.chance(0.5)) + Number(r.chance(0.25));
  for (let n = 0; n < blows; n++) {
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind');
    const ms = n ? 460 : 680;
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw: f.yaw, long: 4.4, wide: 1 }, 'slash', ms, { damage: N.bones.damage, push: 6, lift: 0.8, stun: 340 }, { then: (_, how) => how === 'parry' && r.expose(f, 1500) });
    yield w(r, ms);
    r.pose(f, 'hit');
    yield w(r, 240);
  }
  yield w(r, 450);
  r.pose(f, 'idle');
  yield* circle(r, f, i, 4, w(r, r.between(600, 1300)));
}

/** Three runs on the wind: it trips, it cuts, and then it has no breath. */
function* weasel(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 5);
  if (i == null) return;
  if (!r.turn(f, 2600)) return yield* circle(r, f, i, 4.6, 500);
  for (let n = 0; n < 3 && r.heroes[i]!.state === 'up'; n++) {
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind');
    const yaw = f.yaw, long = Math.min(8, r.far(f, i) + 2.6), ms = n ? 430 : 640;
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 1.1 }, 'wind', ms, { damage: N.weasel.damage, push: 3, lift: n ? 0.6 : 2.6, stun: n ? 260 : 380 }, { stay: 160 });
    yield w(r, ms);
    r.pose(f, 'hit');
    yield* rush(r, f, yaw, long, 24);
    yield w(r, 130);
  }
  r.expose(f, 1700);
}

/** Up high; it falls on somebody and winds around them. Whoever strikes it sets them free. */
function* cloth(r: AbyssRun, f: Foe): Script {
  while (f.y < 1.7) {
    f.high = true;
    f.y = Math.min(1.8, f.y + 0.14);
    yield 50;
  }
  const i = yield* chase(r, f, 4.8);
  if (i == null) return;
  if (!r.turn(f, 2400)) return yield* circle(r, f, i, 4.6, 600);
  r.halt(f, r.way(f, i));
  r.pose(f, 'wind');
  const yaw = f.yaw, long = Math.min(8, r.far(f, i) + 1.8), from = { x: f.f.x, z: f.f.z };
  let caught = -1;
  r.zone(f, { s: 'line', ...from, yaw, long, wide: 1.3 }, 'wind', 720, { damage: N.cloth.damage, push: 0, lift: 0, stun: 500 }, { stay: 340, then: (who, how) => how === 'hit' && caught < 0 && (caught = who) });
  yield w(r, 720);
  r.pose(f, 'hit');
  f.high = false;
  for (const start = r.now; r.now - start < 340 && caught < 0; ) {
    const k = Math.min(1, (r.now - start) / 340), x = from.x + Math.sin(yaw) * long * k, z = from.z + Math.cos(yaw) * long * k;
    f.y = 1.8 * (1 - k) ** 2;
    if (r.land(x, z)) Object.assign(f.f, { x, z });
    yield 40;
  }
  if (caught >= 0) {
    // A blow of anybody, theirs too, ends this: `daze` starts the script again.
    r.pose(f, 'hit2');
    for (let n = 0; n < 34 && r.heroes[caught]!.state === 'up'; n++) {
      const p = r.who[caught]!;
      if (!r.land(p.x, p.z)) break;
      Object.assign(f.f, { x: p.x, z: p.z });
      f.y = 0.1;
      if (n % 14 === 13) r.hurt(f, caught, { damage: 4, push: 0, lift: 0, stun: 260 });
      yield 50;
    }
  }
  f.y = 0;
  r.expose(f, 1700);
}

/** It hardly walks: its roots come out under the feet of the others. Then it is empty for a while. */
function* tree(r: AbyssRun, f: Foe): Script {
  const i = r.prey(f);
  if (i == null) return void (yield 400);
  f.goal = { who: i, keep: 2, pace: 1 };
  yield w(r, r.between(700, 1300));
  if (!r.turn(f, 3200) || r.heroes[i]!.state !== 'up') return;
  r.halt(f, r.way(f, i));
  const { damage } = N.tree;
  if (r.far(f, i) < 3) {
    r.pose(f, 'wind');
    r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 3.5, yaw: f.yaw, half: 0.9 }, 'claw', 820, { damage, push: 11, lift: 2, stun: 480, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 2000) });
    yield w(r, 820);
    r.pose(f, 'hit');
    yield w(r, 700);
    return r.pose(f, 'idle');
  }
  r.pose(f, 'wind2');
  yield w(r, 420);
  r.pose(f, 'hit2');
  for (let n = 0; n < 4; n++) {
    const at = r.up();
    if (!at.length) break;
    const p = r.who[n % 2 ? r.pick(at) : r.heroes[i]!.state === 'up' ? i : r.pick(at)]!;
    r.zone(f, { s: 'disc', x: p.x, z: p.z, r: 1.3 }, 'claw', 760, { damage: damage - 3, push: 3, lift: 5, stun: 460, heavy: true });
    yield w(r, 520);
  }
  yield w(r, 350);
  r.expose(f, 2200);
}

/** She counts her plates, one by one, and throws them. At nine she screams: jump. A heavy blow makes her lose the count. */
function* well(r: AbyssRun, f: Foe): Script {
  f.mind.count = 0;
  let i = yield* chase(r, f, 7.5);
  if (i == null) return;
  if (!r.turn(f, 4600)) return void (yield 700);
  f.mind.shot = 6;
  for (let n = 1; n < 9; n++) {
    f.mind.count = n;
    if (r.heroes[i]!.state !== 'up') i = r.prey(f) ?? i;
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind');
    yield w(r, 250);
    r.pose(f, 'hit');
    r.combat.shoot(f.slot, 'bolt', r.who[i]!, r.now, 0.66);
    yield w(r, 200);
  }
  f.mind.count = 9;
  r.pose(f, 'wind2');
  for (const more of [0, 520]) r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 1, speed: 6.4, max: 9 }, 'curse', 850 + more, { damage: N.well.damage, push: 9, lift: 2.6, stun: 460, heavy: true });
  yield w(r, 850);
  r.pose(f, 'hit2');
  yield w(r, 1100);
  // The tenth was never there: she cries.
  f.mind.count = 0;
  r.expose(f, 2600);
}

/** The champion of the field: three times across the room, then the blade; and when nothing else is left he throws his own head. */
function* rider(r: AbyssRun, f: Foe): Script {
  const angry = f.f.hp < f.max / 2, turn = (f.mind.turn = (f.mind.turn ?? -1) + 1) % 3, { damage } = N.rider;
  let i = yield* chase(r, f, turn === 1 ? 3.4 : 8);
  if (i == null) return;
  if (turn === 0) {
    for (let n = 0; n < (angry ? 4 : 3); n++) {
      i = r.prey(f) ?? i;
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind');
      const yaw = f.yaw, long = Math.min(13, r.far(f, i) + 5), ms = n ? 620 : 950;
      r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 2 }, 'slash', ms, { damage, push: 13, lift: 2.8, stun: 520, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 420 });
      yield w(r, ms);
      r.pose(f, 'hit');
      if (yield* rush(r, f, yaw, long, 19)) return r.expose(f, 3000);
      yield w(r, 160);
    }
    return r.expose(f, 1900);
  }
  if (turn === 1) {
    for (let n = 0; n < 2; n++) {
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind2');
      const ms = n ? 560 : 820;
      r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 4.4, yaw: f.yaw, half: 0.95 }, 'slash', ms, { damage, push: 10, lift: 2, stun: 480, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 3000) });
      yield w(r, ms);
      r.pose(f, 'hit2');
      yield w(r, 380);
    }
    r.pose(f, 'idle');
    return yield* circle(r, f, i, 6, w(r, 900));
  }
  r.halt(f, r.way(f, i));
  r.pose(f, 'wind3');
  yield w(r, 600);
  r.pose(f, 'hit3');
  // Where it rolls everything burns blue.
  for (let n = 0; n < (angry ? 7 : 5) && r.up().length; n++) {
    const p = r.who[r.heroes[i]!.state === 'up' ? i : r.pick(r.up())]!;
    r.zone(f, { s: 'disc', x: p.x, z: p.z, r: 1.45 }, 'curse', 720, { damage: damage - 4, push: 7, lift: 2.6, stun: 420, heavy: true });
    yield w(r, 430);
  }
  yield w(r, 500);
  r.expose(f, 2600);
}

// --- The thunder peak

/** Three strokes, and the boards jump: so must you. From near it uses its sticks on you. */
function* drum(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, r.chance(0.35) ? 2.2 : 5.2);
  if (i == null) return;
  if (!r.turn(f, 3200)) return yield* circle(r, f, i, 5, 650);
  const { damage } = N.drum;
  r.halt(f, r.way(f, i));
  if (r.far(f, i) < 2.7) {
    r.pose(f, 'wind2');
    r.zone(f, { s: 'disc', x: f.f.x + Math.sin(f.yaw) * 1.3, z: f.f.z + Math.cos(f.yaw) * 1.3, r: 1.6 }, 'slam', 720, { damage, push: 9, lift: 2.2, stun: 440, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 1900) });
    yield w(r, 720);
    r.pose(f, 'hit2');
    yield w(r, 750);
    return r.pose(f, 'idle');
  }
  for (const ms of [760, 620, 400]) {
    r.pose(f, 'wind');
    r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 0.8, speed: 6.8, max: 7.5 }, 'thunder', ms, { damage, push: 7, lift: 3, stun: 420 });
    yield w(r, ms);
    r.pose(f, 'hit');
    yield w(r, 130);
  }
  yield w(r, 500);
  r.expose(f, 1900);
}

/** The champion of the peak: the bag on his shoulders holds all the winds. He pushes, he lifts, he sweeps the room; then the bag is empty. */
function* fujin(r: AbyssRun, f: Foe): Script {
  const angry = f.f.hp < f.max / 2, i = yield* chase(r, f, 6, angry ? 1.3 : 1), { damage } = N.fujin;
  if (i == null) return;
  const turn = (f.mind.turn = (f.mind.turn ?? -1) + 1) % 3;
  r.halt(f, r.way(f, i));
  if (turn === 0) {
    for (let n = 0; n < (angry ? 3 : 2); n++) {
      f.yaw = r.way(f, r.heroes[i]!.state === 'up' ? i : r.prey(f) ?? i);
      r.pose(f, 'wind');
      const ms = n ? 760 : 1050;
      r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 8.5, yaw: f.yaw, half: 0.46 }, 'wind', ms, { damage: damage - 4, push: 17, lift: 2.4, stun: 460, heavy: true }, { stay: 500 });
      yield w(r, ms);
      r.pose(f, 'hit');
      yield w(r, 720);
    }
    r.pose(f, 'idle');
    return yield* circle(r, f, i, 5.5, w(r, 900));
  }
  if (turn === 1) {
    r.pose(f, 'wind2');
    yield w(r, 500);
    r.pose(f, 'hit2');
    for (let n = 0; n < (angry ? 7 : 5) && r.up().length; n++) {
      const p = r.who[r.pick(r.up())]!, a = r.between(0, 6.28), d = n % 2 ? r.between(1.6, 3) : 0;
      r.zone(f, { s: 'disc', x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, r: 1.35 }, 'wind', 780, { damage: damage - 2, push: 3, lift: 6.5, stun: 520, heavy: true }, { stay: 900 });
      yield w(r, 300);
    }
    yield w(r, 800);
    return r.pose(f, 'idle');
  }
  // Everything that is left in the bag, at once: rings of wind, to jump.
  r.pose(f, 'wind3');
  for (const more of angry ? [0, 480, 960] : [0, 560]) r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 1.2, speed: 7.2, max: 11 }, 'wind', 1000 + more, { damage, push: 13, lift: 3, stun: 480, heavy: true });
  yield w(r, 1000);
  r.pose(f, 'hit3');
  yield w(r, angry ? 1400 : 1000);
  r.expose(f, 3400);
}

/** Rolls straight through, and where it has passed the boards burn. Then it falls on its side. */
function* wheel(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 6);
  if (i == null) return;
  if (!r.turn(f, 2400)) return yield* circle(r, f, i, 5, 600);
  r.halt(f, r.way(f, i));
  r.pose(f, 'wind');
  const yaw = f.yaw, long = Math.min(10, r.far(f, i) + 3.5), from = { x: f.f.x, z: f.f.z };
  r.zone(f, { s: 'line', ...from, yaw, long, wide: 1.6 }, 'fire', 900, { damage: N.wheel.damage, push: 9, lift: 2.6, stun: 460, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 300 });
  yield w(r, 900);
  r.pose(f, 'hit');
  const wall = yield* rush(r, f, yaw, long, 18), far = Math.hypot(f.f.x - from.x, f.f.z - from.z);
  for (let d = 1.4; d < far - 0.8; d += 2) r.zone(f, { s: 'disc', x: from.x + Math.sin(yaw) * d, z: from.z + Math.cos(yaw) * d, r: 0.85 }, 'fire', 120, { damage: 4, push: 1, lift: 0, stun: 80 }, { stay: 2300, every: 750, tied: false });
  r.expose(f, wall ? 2600 : 1500);
}

/** A stone lantern like the others, until somebody comes near. Light blows do nothing to a stone; its light leaves it hollow. */
function* statue(r: AbyssRun, f: Foe): Script {
  for (const end = r.now + 6000; !f.mind.awake && r.now < end; yield 150) {
    const i = r.prey(f);
    if (f.f.hp < f.max || (i != null && r.far(f, i) < 4.6)) f.mind.awake = 1;
  }
  f.mind.awake = 1;
  const i = yield* chase(r, f, r.chance(0.45) ? 6.5 : 2.6);
  if (i == null) return;
  if (!r.turn(f, 3200)) return yield* circle(r, f, i, 4, 700);
  const { damage } = N.statue;
  r.halt(f, r.way(f, i));
  if (r.far(f, i) > 3.4) {
    r.pose(f, 'wind2');
    r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw: f.yaw, long: 9, wide: 1.5 }, 'fire', 1050, { damage: damage - 4, push: 6, lift: 0.8, stun: 360, heavy: true }, { stay: 1100, every: 660 });
    yield w(r, 1050);
    r.pose(f, 'hit2');
    yield 1150;
    return r.expose(f, 2300);
  }
  r.pose(f, 'wind');
  const x = f.f.x + Math.sin(f.yaw) * 1.6, z = f.f.z + Math.cos(f.yaw) * 1.6;
  r.zone(f, { s: 'disc', x, z, r: 2 }, 'stone', 1000, { damage, push: 10, lift: 3, stun: 560, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 2300) });
  r.zone(f, { s: 'wave', x, z, r: 1.6, speed: 6, max: 5.5 }, 'stone', 1050, { damage: damage - 7, push: 6, lift: 3, stun: 380 });
  yield w(r, 1000);
  r.pose(f, 'hit');
  yield w(r, 1000);
  r.pose(f, 'idle');
  yield w(r, r.between(500, 1000));
}

/** Leaps where somebody stands and throws lightning to the four sides; from afar it calls it from the sky. */
function* thunder(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 5.8);
  if (i == null) return;
  if (!r.turn(f, 2200)) return yield* circle(r, f, i, 5, 500);
  r.halt(f, r.way(f, i));
  const { damage } = N.thunder;
  if (r.chance(0.35)) {
    r.pose(f, 'wind2');
    yield w(r, 450);
    r.pose(f, 'hit2');
    for (let n = 0; n < 4 && r.up().length; n++) {
      const p = r.who[n % 2 ? r.pick(r.up()) : r.heroes[i]!.state === 'up' ? i : r.pick(r.up())]!;
      r.zone(f, { s: 'disc', x: p.x + r.between(-0.5, 0.5), z: p.z + r.between(-0.5, 0.5), r: 1.25 }, 'thunder', 700, { damage, push: 4, lift: 2, stun: 440 });
      yield w(r, 360);
    }
    yield w(r, 500);
    r.pose(f, 'idle');
    return yield* circle(r, f, i, 5, w(r, 900));
  }
  r.pose(f, 'wind');
  yield w(r, 420);
  const p = r.who[i]!, to = r.land(p.x, p.z) ? { x: p.x, z: p.z } : { x: f.f.x, z: f.f.z }, from = { x: f.f.x, z: f.f.z }, ms = w(r, 680), start = r.now;
  r.zone(f, { s: 'disc', ...to, r: 1.7 }, 'thunder', 680, { damage, push: 8, lift: 2.6, stun: 460, heavy: true });
  r.pose(f, 'hit');
  f.high = true;
  while (r.now - start < ms) {
    const k = Math.min(1, (r.now - start) / ms);
    Object.assign(f.f, { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k });
    f.y = Math.sin(k * Math.PI) * 2.2;
    yield 40;
  }
  Object.assign(f.f, to);
  f.high = false;
  f.y = 0;
  f.mind.shot = 7;
  const turn = r.between(0, 1.57);
  for (let n = 0; n < 4; n++) r.combat.shoot(f.slot, 'bolt', { x: to.x + Math.sin(turn + n * 1.571) * 4, z: to.z + Math.cos(turn + n * 1.571) * 4 }, r.now, 0.62);
  r.expose(f, 1300);
}

/** Reads a curse, or eats the boards under the feet of the others. Alone and near, it is only a rat. */
function* rat(r: AbyssRun, f: Foe): Script {
  const i = yield* chase(r, f, 6.5);
  if (i == null) return;
  if (r.far(f, i) < 3 && r.chance(0.6)) {
    // It would rather not.
    const a = Math.atan2(f.f.x - r.who[i]!.x, f.f.z - r.who[i]!.z);
    f.goal = { x: f.f.x + Math.sin(a) * 4, z: f.f.z + Math.cos(a) * 4, keep: 0.3, pace: 1.35 };
    yield w(r, 900);
  }
  if (!r.turn(f, 2400)) return yield* circle(r, f, i, 6, 700);
  r.halt(f, r.way(f, i));
  const p = r.who[i]!, slab = r.under(p.x, p.z);
  if (slab !== null && r.chance(0.5)) {
    r.pose(f, 'wind2');
    yield w(r, 500);
    r.pose(f, 'hit2');
    r.crack([slab], w(r, 2100), true);
    yield w(r, 1500);
    return r.expose(f, 1300);
  }
  r.pose(f, 'wind');
  yield w(r, 520);
  r.pose(f, 'hit');
  const turn = r.between(0, 6.28);
  for (let n = 0; n < 3; n++) {
    const a = turn + n * 2.09, d = n ? 1.9 : 0;
    r.zone(f, { s: 'disc', x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, r: 1.25 }, 'curse', 900, { damage: N.rat.damage, push: 2, lift: 0, stun: 260 }, { stay: 1500, every: 800 });
    yield w(r, 200);
  }
  yield w(r, 600);
  r.pose(f, 'idle');
  yield* circle(r, f, i, 6, w(r, r.between(700, 1400)));
}

export const NEXT_BRAINS: Record<NextFoe, (r: AbyssRun, f: Foe) => Script> = { jelly, drowned, shark, shell, bones, weasel, cloth, tree, wheel, statue, thunder, rat, fugu, octopus, well, rider, drum, fujin };
/** Too big to be thrown by a blow. */
export const HEAVY_NEXT: ReadonlySet<string> = new Set<NextFoe>(['shark', 'shell', 'tree', 'statue', 'well', 'drum', 'octopus', 'rider', 'fujin']);

/** What a blow is worth on who has a shell, or is one. Null: as it comes. */
export function nextWeigh(r: AbyssRun, f: Foe, by: number, blow: Blow, damage: number): { damage: number; stopped?: boolean } | null {
  // Remembered for `nextSlain`.
  f.mind.crushed = light(blow) ? 0 : 1;
  const open = f.exposed > r.now;
  if (f.kind === 'shell' && f.mind.shut) {
    if (light(blow)) return { damage: 0, stopped: true };
    f.mind.shut = 0;
    r.expose(f, 2300);
    return { damage };
  }
  if (f.kind === 'shell' && !open && light(blow)) {
    const p = r.who[by]!;
    if (Math.abs(angle(Math.atan2(p.x - f.f.x, p.z - f.f.z) - f.yaw)) < 0.75 && f.pose !== 'hit') return { damage: 0, stopped: true };
  }
  if (f.kind === 'fugu' && f.mind.shut) {
    if (light(blow)) return { damage: 0, stopped: true };
    f.mind.shut = 0;
    r.expose(f, 2600);
    return { damage };
  }
  if (f.kind === 'well' && f.mind.count && !open && !light(blow)) {
    // Was it six, or seven?
    f.mind.count = 0;
    r.expose(f, 2200);
    return { damage };
  }
  if (f.kind === 'statue' && !open && light(blow)) return { damage: damage * 0.35 };
  return null;
}
/** Out of health. True: not dead yet. */
export function nextSlain(r: AbyssRun, f: Foe): boolean {
  if (f.kind !== 'bones' || f.mind.risen || f.mind.crushed) return false;
  // A heap of bones with a few points: scatter it before it gets up.
  f.mind.risen = 1;
  f.f.hp = Math.max(1, Math.round(f.max * 0.25));
  f.knock = { x: 0, z: 0 };
  r.say({ k: 'hp', slot: f.slot, hp: f.f.hp });
  r.daze(f, w(r, 3000), 'down');
  f.mind.heap = 1;
  return true;
}
