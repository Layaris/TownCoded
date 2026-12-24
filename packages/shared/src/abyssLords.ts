import { type NextLord } from './abyss.js';
import { ahead, inside, near, roomR, type Move } from './abyssBoss.js';
import { rush } from './abyssFoes.js';
import { type AbyssRun, type Foe } from './abyssRun.js';

/**
 * The lords of the dungeons to come, with the same three phases as the masters of the pagoda (abyssBoss.ts leads them). Each has its own
 * weak moment: the crab on its back, the skeleton with its chin on the boards, the serpent that has drunk too much.
 */

const w = (r: AbyssRun, ms: number) => ms / r.pace;
/** Somebody still on their feet, `i` if it can be. */
const alive = (r: AbyssRun, i: number) => (r.heroes[i]!.state === 'up' ? i : r.up().length ? r.pick(r.up()) : i);

// --- Heikegani: the claw is what kills, and a perfect guard under it turns the whole crab over.

const heike: Record<string, Move> = {
  *snip(r, f, i) {
    yield* near(r, f, i, 3.5, 2800, 1.1);
    for (let n = 0; n < 2; n++) {
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind');
      const ms = n ? 640 : 900;
      r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 4.6, yaw: f.yaw, half: 0.72 }, 'claw', ms, { damage: n ? 16 : 20, push: 10, lift: 2.4, stun: 520, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 4200) });
      yield w(r, ms);
      r.pose(f, 'hit');
      yield w(r, 330);
    }
    yield w(r, 900);
    r.pose(f, 'idle');
  },
  *side(r, f, i) {
    // Crabs run sideways: from one edge to the other, three times.
    for (let n = 0; n < 3; n++) {
      i = alive(r, i);
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind2');
      const yaw = f.yaw, long = 13, ms = n ? 720 : 1000;
      r.zone(f, { s: 'line', x: f.f.x, z: f.f.z, yaw, long, wide: 3 }, 'slam', ms, { damage: 19, push: 14, lift: 3, stun: 560, heavy: true, dir: { x: Math.sin(yaw), z: Math.cos(yaw) } }, { stay: 520 });
      yield w(r, ms);
      r.pose(f, 'hit2');
      yield* rush(r, f, yaw, long, 17);
      yield w(r, 220);
    }
    r.expose(f, 2300);
  },
  *foam(r, f, i) {
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind3');
    yield w(r, 600);
    r.pose(f, 'hit3');
    f.mind.shot = 8;
    for (let n = 0; n < 4; n++) {
      const to = r.way(f, alive(r, i));
      for (const off of n % 2 ? [-0.5, 0, 0.5] : [-0.26, 0.26]) r.combat.shoot(f.slot, 'bolt', { x: f.f.x + Math.sin(to + off) * 5, z: f.f.z + Math.cos(to + off) * 5 }, r.now, 0.55);
      yield w(r, 520);
    }
    r.pose(f, 'idle');
    yield w(r, 900);
  },
  *fleet(r, f) {
    // The drowned of its fleet, and the sea they came from.
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 700);
    r.pose(f, 'hit3');
    for (let n = r.standing().filter((o) => o.kind === 'drowned').length; n < 1 + r.party; n++) {
      const a = r.between(0, 6.28), at = inside(r, Math.sin(a) * 6, Math.cos(a) * 6);
      r.spawn('drowned', at.x, at.z);
      yield 200;
    }
    for (let n = 0; n < 2; n++) {
      r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 1.5, speed: 6.6, max: 14 }, 'water', 600, { damage: 13, push: 10, lift: 2.6, stun: 420, heavy: true });
      yield w(r, 1200);
    }
    r.pose(f, 'idle');
    yield w(r, 800);
  },
  *swords(r, f) {
    // Blades of the dead soldiers, from above.
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 450);
    r.pose(f, 'hit3');
    for (let n = 0; n < 8 && r.up().length; n++) {
      const p = r.who[r.pick(r.up())]!, a = r.between(0, 6.28), d = n % 2 ? r.between(1.2, 3) : 0, at = inside(r, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d);
      r.zone(f, { s: 'disc', ...at, r: 1.35 }, 'slash', 820, { damage: 14, push: 4, lift: 2, stun: 420, heavy: true });
      yield w(r, 300);
    }
    yield w(r, 700);
    r.pose(f, 'idle');
    yield w(r, 700);
  },
};

// --- Gashadokuro: hands as big as a room. When the fire has gone out his head rests on the boards.

const gasha: Record<string, Move> = {
  *palm(r, f, i) {
    for (let n = 0; n < 3; n++) {
      i = alive(r, i);
      r.halt(f, r.way(f, i));
      r.pose(f, 'wind');
      const far = Math.min(6.5, Math.max(2.4, r.far(f, i))), at = inside(r, f.f.x + Math.sin(f.yaw) * far, f.f.z + Math.cos(f.yaw) * far, 0.3), ms = n ? 760 : 1050;
      r.zone(f, { s: 'disc', ...at, r: 2.5 }, 'slam', ms, { damage: 21, push: 9, lift: 3, stun: 580, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 3000) });
      yield w(r, ms);
      r.pose(f, 'hit');
      yield w(r, 380);
    }
    yield w(r, 900);
    r.pose(f, 'idle');
  },
  *fire(r, f, i) {
    // Cold blue fire, wide; behind him, or on his side, there is none.
    r.halt(f, r.way(f, i));
    r.pose(f, 'wind2');
    r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 9.5, yaw: f.yaw, half: 0.62 }, 'curse', 1250, { damage: 13, push: 7, lift: 0.6, stun: 340, heavy: true }, { stay: 1500, every: 660 });
    yield w(r, 1250);
    r.pose(f, 'hit2');
    yield 1550;
    r.expose(f, 3600);
  },
  *sweep(r, f) {
    // An arm along the boards, all the way round: jump.
    r.halt(f);
    r.pose(f, 'wind');
    const spin = r.pick([-1, 1]) * 2.3;
    r.zone(f, { s: 'sweep', x: f.f.x, z: f.f.z, r: 8.5, yaw: f.yaw - Math.sign(spin) * 1.6, spin: spin * r.pace, wide: 1.4 }, 'slam', 1050, { damage: 17, push: 13, lift: 2.8, stun: 520, heavy: true }, { stay: w(r, 2600) });
    yield w(r, 1050);
    r.pose(f, 'hit');
    yield w(r, 2600);
    r.pose(f, 'idle');
    yield w(r, 1100);
  },
  *dead(r, f) {
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 700);
    r.pose(f, 'hit3');
    for (let n = r.standing().filter((o) => o.kind === 'bones').length; n < 1 + r.party; n++) {
      const a = r.between(0, 6.28), at = inside(r, f.f.x + Math.sin(a) * 4, f.f.z + Math.cos(a) * 4);
      r.spawn('bones', at.x, at.z);
      yield 220;
    }
    r.pose(f, 'idle');
    yield w(r, 900);
  },
  *skulls(r, f) {
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 450);
    r.pose(f, 'hit3');
    for (let n = 0; n < 4; n++) {
      for (const i of r.up()) r.zone(f, { s: 'disc', x: r.who[i]!.x, z: r.who[i]!.z, r: 1.7 }, 'stone', 880, { damage: 15, push: 6, lift: 3.4, stun: 460, heavy: true });
      yield w(r, 620);
    }
    yield w(r, 500);
    r.pose(f, 'idle');
    yield w(r, 900);
  },
};

// --- Yamata no Orochi: eight mouths. As in the story, what beats it is the sake: after the great breath it drinks, and it falls asleep.

const BREATHS = ['fire', 'water', 'thunder', 'wind'] as const;
const orochi: Record<string, Move> = {
  *bite(r, f, i) {
    yield* near(r, f, i, 5, 1800, 1.2);
    r.halt(f, r.way(f, i));
    for (let round = 0; round < 2; round++) {
      r.pose(f, 'wind');
      for (let n = 0; n < 4 && r.up().length; n++) {
        // Four heads: the first for you, the others where you would go.
        const p = r.who[alive(r, i)]!, a = r.between(0, 6.28), d = n ? 2 : 0, at = inside(r, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 0.4);
        r.zone(f, { s: 'disc', ...at, r: 1.5 }, 'claw', 780, { damage: 17, push: 8, lift: 2.2, stun: 460, heavy: true }, { then: (_, how) => how === 'parry' && r.expose(f, 2600) });
        yield w(r, 170);
      }
      yield w(r, 330);
      r.pose(f, 'hit');
      yield w(r, 520);
      f.yaw = r.way(f, alive(r, i));
    }
    r.pose(f, 'idle');
    yield w(r, 1000);
  },
  *breath(r, f, i) {
    // Slices of the room, one mouth yes and one no; then the others.
    r.halt(f, r.way(f, i));
    const yaw = f.yaw;
    for (let round = 0; round < 2; round++) {
      r.pose(f, 'wind2');
      for (let n = 0; n < 4; n++) r.zone(f, { s: 'cone', x: f.f.x, z: f.f.z, r: 10.5, yaw: yaw + (n - 1.5 + round * 0.5) * 0.76, half: 0.19 }, BREATHS[n]!, round ? 1000 : 1200, { damage: 16, push: 8, lift: 1.4, stun: 440, heavy: true }, { stay: 750 });
      yield w(r, round ? 1000 : 1200);
      r.pose(f, 'hit2');
      yield w(r, 800);
    }
    // Eight barrels were waiting for it.
    r.expose(f, 3600);
  },
  *coils(r, f) {
    // The whole body turns: low waves, to jump.
    r.halt(f);
    for (let n = 0; n < 3; n++) {
      r.pose(f, 'wind3');
      r.zone(f, { s: 'wave', x: f.f.x, z: f.f.z, r: 2, speed: 7.2, max: roomR(r) + 4 }, 'stone', 760, { damage: 15, push: 11, lift: 3, stun: 480, heavy: true });
      yield w(r, 760);
      r.pose(f, 'hit3');
      yield w(r, 420);
    }
    r.pose(f, 'idle');
    yield w(r, 1000);
  },
  *storm(r, f) {
    r.halt(f);
    r.pose(f, 'wind3');
    yield w(r, 600);
    r.pose(f, 'hit3');
    for (let n = 0; n < 12 && r.up().length; n++) {
      const a = r.between(0, 6.28), d = Math.sqrt(r.random01()) * (roomR(r) - 1), p = n % 3 ? null : r.who[r.pick(r.up())];
      r.zone(f, { s: 'disc', x: p?.x ?? Math.sin(a) * d, z: p?.z ?? Math.cos(a) * d, r: 1.6 }, 'thunder', 850, { damage: 14, push: 5, lift: 2.4, stun: 460, heavy: true });
      yield w(r, 210);
    }
    yield w(r, 700);
    r.pose(f, 'idle');
    yield w(r, 900);
  },
  *flood(r, f) {
    // The eight rivers it stands for.
    r.halt(f);
    r.pose(f, 'wind3');
    r.wet = r.now + 9000;
    r.say({ k: 'wet', ms: 9000 });
    yield w(r, 700);
    r.pose(f, 'hit3');
    const turn = r.between(0, 6.28);
    for (let n = 0; n < 6; n++) {
      const a = turn + n * 1.05, at = ahead({ ...f, yaw: a }, 2);
      r.zone(f, { s: 'line', ...at, yaw: a, long: 10, wide: 2 }, 'water', 900, { damage: 13, push: 12, lift: 1.4, stun: 400, heavy: true, dir: { x: Math.sin(a), z: Math.cos(a) } }, { stay: 400 });
      yield w(r, 330);
    }
    yield w(r, 700);
    r.pose(f, 'idle');
    yield w(r, 800);
  },
};

export const LORD_MOVES: Record<NextLord, { of: Record<string, Move>; at: string[][]; rest: number }> = {
  heike: { of: heike, at: [['snip', 'snip', 'side'], ['foam', 'fleet'], ['swords', 'side']], rest: 700 },
  gasha: { of: gasha, at: [['palm', 'palm', 'fire'], ['sweep', 'dead'], ['skulls', 'fire']], rest: 700 },
  orochi: { of: orochi, at: [['bite', 'bite', 'breath'], ['coils', 'storm'], ['flood', 'breath']], rest: 650 },
};
/** Where the lord of a dungeon to come waits, for the tests and the development page. */
export function lordArrives(r: AbyssRun, kind: NextLord): Foe {
  const [x, z] = r.map.doors[0]!;
  return r.spawn(kind, x, z)!;
}
