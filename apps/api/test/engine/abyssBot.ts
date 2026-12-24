import {
  detour, AbyssRun, GRAVITY, HEROES, JUMP, abyssLand, inShape, startOfFloor, type AbyssEvent, type FightClass, type Pal, type ZoneShape,
} from '@towncoded/shared';

/** Players made of numbers, to measure the pagoda: they see a danger after `react` ms, miss some, and strike when they can. */
export interface Skill {
  react: number;
  /** Share of the dangers never noticed. */
  miss: number;
  /** Raises a perfect guard this often instead of moving away. */
  parry: number;
}
export const SKILLS: Record<'new' | 'good' | 'great', Skill> = { new: { react: 520, miss: 0.35, parry: 0.03 }, good: { react: 300, miss: 0.13, parry: 0.2 }, great: { react: 230, miss: 0.05, parry: 0.42 } };

export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
interface Seen { id: number; shape: ZoneShape; at: number; end: number; from: number; way: 'flee' | 'parry' | 'jump' | 'blind'; by: number }
interface Bot { x: number; z: number; y: number; vy: number; yaw: number; vx: number; vz: number; hurt: number; slide: number; rest: number; chain: number; guard: number; lit: number; zones: Seen[]; gust: { x: number; z: number; until: number } | null; stay: number; shots: { id: number; x: number; z: number; dx: number; dz: number; speed: number; at: number; way: 'guard' | 'slide' | 'blind' }[] }

export interface Tale { won: boolean; floor: number; ms: number; hp: number[]; causes: Record<string, number>; bossMs: number; events: AbyssEvent[]; stuck?: unknown }

interface More { deep?: boolean; pal?: Pal; /** Other monsters in that floor, and the end when it is won. */ script?: (r: AbyssRun) => Generator<number, void, void> }
export function descend(...all: Parameters<typeof descending>): Tale {
  const steps = descending(...all);
  for (;;) {
    const o = steps.next();
    if (o.done) return o.value;
  }
}
/** The same, fifty milliseconds at a time: what the players of numbers do can be looked at (apps/web/foes-play.html). */
export function* descending(week: number, party: number, skill: Skill, seed: number, hard = false, from = 0, keep = false, cls?: FightClass, more: More = {}): Generator<{ run: AbyssRun; now: number; said: AbyssEvent[] }, Tale> {
  const random = dice(seed), events: AbyssEvent[] = [];
  let now = 1_000_000, inbox: AbyssEvent[] = [];
  const hp: number[] = [], causes: Record<string, number> = {};
  let bossMs = 0;
  const run = new AbyssRun(week, hard, Array.from({ length: party }, (_, i) => ({ handle: `b${i}`, name: `B${i}`, aura: null, style: 'fists' as const, cls, pal: more.pal })), now, {
    say: (e) => void inbox.push(e), changed: () => undefined, over: () => undefined, random, ...(more.script ? { script: more.script } : {}),
    cleared: (n) => void hp.push(Math.round(run.heroes.reduce((s, h) => s + (h.state === 'up' ? h.f.hp : 0), 0) / party)),
  });
  const kinds = new Map<number, string>();
  const bots: Bot[] = run.heroes.map(() => ({ x: 0, z: 0, y: 0, vy: 0, yaw: 0, vx: 0, vz: 0, hurt: 0, slide: 0, rest: 0, chain: 0, guard: 0, lit: 0, zones: [], gust: null, stay: 0, shots: [] }));
  run.begin(now);
  if (from) {
    // Straight to one floor, for the tests of that floor.
    (run as unknown as { enter(n: number): void }).enter(from);
  }
  let floor = -1;
  const DT = 0.05;
  for (const end = now + (more.script ? 8 : 45) * 60_000; now < end && !(more.script && run.floor === from && run.phase === 'pick') && (run.phase !== 'over' || (more.deep && run.end?.won)); now += 50) {
    if (run.phase === 'over') run.heroes.forEach((_, i) => run.word(i, 'deep', now));
    if (more.pal && run.phase === 'play' && random() < 0.01) run.word(Math.floor(random() * party), 'pal', now);
    if (run.floor !== floor) {
      floor = run.floor;
      bots.forEach((b, i) => Object.assign(b, startOfFloor(run.map, i), { y: 0, vy: 0, vx: 0, vz: 0, hurt: 0, slide: 0, zones: [], gust: null }));
    }
    run.tick(now);
    if (run.map.kind === 'boss' && run.phase === 'play') bossMs += 50;
    const land = abyssLand(run.map, run.gone);
    for (const e of inbox) {
      if (keep) events.push(e);
      if (e.k === 'foe') kinds.set(e.slot, e.kind);
      if (e.k === 'danger' && e.by >= HEROES)
        for (const b of bots) {
          const low = e.shape.s === 'wave' || e.shape.s === 'sweep';
          const way = random() < skill.miss ? 'blind' : low ? 'jump' : random() < skill.parry && !e.stay ? 'parry' : 'flee';
          b.zones.push({ id: e.id, shape: e.shape, at: now + e.ms, end: now + e.ms + e.stay, from: now + skill.react, way, by: e.by });
        }
      if (e.k === 'shot' && e.who >= HEROES) for (const b of bots) b.shots.push({ ...e, at: now, way: random() < skill.miss * 1.5 ? 'blind' : random() < 0.35 + skill.parry ? 'guard' : 'slide' });
      if (e.k === 'gone' || e.k === 'shot') for (const b of bots) b.shots = b.shots.filter((o) => o.id !== e.id || (e.k === 'shot' && e.who >= HEROES));
      if (e.k === 'safe') for (const b of bots) b.zones = b.zones.filter((z) => z.id !== e.id);
      if (e.k === 'hit' && e.who < HEROES) {
        const b = bots[e.who]!;
        if (e.how === 'hit' || e.how === 'block') Object.assign(b, { vx: e.push[0], vz: e.push[1], vy: e.push[2] || b.vy, hurt: e.stun / 1000 });
        if (e.damage) causes[`${run.floor + 1} ${kinds.get(e.by)}`] = (causes[`${run.floor + 1} ${kinds.get(e.by)}`] ?? 0) + e.damage;
      }
      if (e.k === 'warp' && e.who < HEROES) Object.assign(bots[e.who]!, { x: e.x, z: e.z, y: 0, vy: 0, vx: 0, vz: 0, hurt: 0 });
      if (e.k === 'gust') for (const b of bots) b.gust = { x: e.dx * e.force, z: e.dz * e.force, until: now + e.ms };
      if (e.k === 'out') causes[`${run.floor + 1} ${e.how === 'fall' ? 'void' : 'ko'}`] = (causes[`${run.floor + 1} ${e.how === 'fall' ? 'void' : 'ko'}`] ?? 0) + 1;
      if (e.k === 'charm') causes[`${run.floor + 1} charm`] = 1;
    }
    const said = inbox;
    inbox = [];
    if (run.phase === 'pick') run.offer.forEach((o, k) => o !== 'glass' && run.heroes.forEach((h, i) => !h.picked && run.word(i, `pick${k}` as 'pick0', now)));
    bots.forEach((b, i) => {
      const h = run.heroes[i]!;
      if (h.state !== 'up') return Object.assign(b, { x: h.f.x, z: h.f.z, y: 0, vx: 0, vz: 0, vy: 0, hurt: 0 });
      b.zones = b.zones.filter((z) => now < z.end + 120);
      b.hurt = Math.max(0, b.hurt - DT);
      b.slide = Math.max(0, b.slide - DT);
      b.rest = Math.max(0, b.rest - DT);
      let wx = 0, wz = 0, jump = false;
      const foes = run.standing().filter((f) => !f.veiled);
      const far = (o: { x: number; z: number }) => Math.hypot(o.x - b.x, o.z - b.z);
      if (run.phase === 'play' && b.hurt <= 0) {
        // Dangers first.
        const press = (m: Parameters<typeof run.press>[1]) => run.press(i, m, now);
        const danger = b.zones.filter((z) => now >= z.from && z.way !== 'blind' && inShape(z.shape, b.x, b.z, Math.max(0, now - z.at), 0.9));
        const flee = danger.find((z) => z.way === 'flee');
        const parry = b.zones.find((z) => z.way === 'parry' && now >= z.from && z.at - now < 150 && z.at - now > -20 && inShape(z.shape, b.x, b.z, 0));
        b.shots = b.shots.filter((o) => now - o.at < 2500);
        const ball = b.shots.find((o) => {
          const k = ((now - o.at) / 1000) * o.speed, d = Math.hypot(b.x - o.x, b.z - o.z) - k;
          return o.way !== 'blind' && d > -0.2 && d < o.speed * 0.16 + 0.8;
        });
        if (ball && !b.guard && !parry) {
          if (ball.way === 'guard') (b.guard = now + 300), press('guard');
          else if (b.rest <= 0 && b.y === 0) (b.slide = 0.55), (b.rest = 3), press('dodge');
          b.shots = b.shots.filter((o) => o !== ball);
        }
        const low = b.zones.find((z) => z.way === 'jump' && now >= z.at - 260 && inShape(z.shape, b.x, b.z, now - z.at + 260, 0.9));
        if (b.guard && now > b.guard) (b.guard = 0), press('drop');
        if (parry && !b.guard) (b.guard = now + 320), press('guard');
        else if (low && b.y === 0) jump = true;
        const cx = b.x, cz = b.z;
        if (flee) {
          // The nearest place outside every known danger, on firm ground.
          let best = 99;
          for (let a = 0; a < 6.28; a += 0.39)
            for (const d of [0.8, 1.6, 2.6, 3.8]) {
              const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
              if (d >= best || !land(x, z) || !land(x + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5)) continue;
              if (b.zones.some((q) => q.way === 'flee' && now >= q.from && inShape(q.shape, x, z, 0, 0.7))) continue;
              best = d;
              [wx, wz] = [Math.sin(a), Math.cos(a)];
            }
          if (wx || wz) {
            if (flee.at - now < (best / 6.4) * 1000 && b.rest <= 0 && b.y === 0) {
              (b.slide = 0.55), (b.rest = 3), press('dodge');
              b.yaw = Math.atan2(wx, wz);
            }
          }
        } else {
          const plan = run.map, lamp = run.lamp, goal = plan.goal;
          const down = run.heroes.findIndex((o) => o.state === 'down');
          const target = foes.filter((f) => f.kind !== 'double' || f.real || random() < 0.02).sort((p, q) => far(p.f) + (p.exposed > now ? -4 : 0) - far(q.f) - (q.exposed > now ? -4 : 0))[0];
          const go = (o: { x: number; z: number }, stop: number) => {
            const d = far(o);
            if (!goal) o = detour(land, b, o, plan.ways);
            b.yaw = Math.atan2(o.x - b.x, o.z - b.z);
            const k = far(o) || 1;
            if (d > stop) [wx, wz] = [(o.x - b.x) / k, (o.z - b.z) / k];
          };
          const strike = (f: (typeof foes)[number]) => {
            const d = far(f.f);
            // The two abilities of the class, now and then, with the energy to spare.
            if (cls && d < 3 && h.f.ki >= 45 && now > b.chain && random() < 0.03) press(random() < 0.5 ? 'skill' : 'art');
            const shooting = f.high || f.kind === 'wisp' || f.kind === 'crow' || (f.kind === 'umibozu' && d > 3);
            if (shooting && h.f.ki >= 12 && d < 11) {
              if (now > b.chain) (b.chain = now + 380), press('bolt');
              return d < 4 && f.kind === 'wisp' ? go({ x: 2 * b.x - f.f.x, z: 2 * b.z - f.f.z }, 0) : undefined;
            }
            if (f.high) return;
            // Behind the armour and the wall.
            const shut = f.kind === 'shell' && f.mind.shut === 1;
            const hard = shut || (f.kind === 'armour' && f.stun < now) || (f.kind === 'nurikabe' && f.exposed < now);
            if (hard && (f.kind === 'armour' || shut)) {
              if (d < 2.6) {
                if (!b.stay) (b.stay = now + 520), press('charge');
                else if (now > b.stay) (b.stay = 0), press('strike');
              } else go(f.f, 2.3);
              return;
            }
            const spot = hard ? { x: f.f.x - Math.sin(f.yaw) * 1.7, z: f.f.z - Math.cos(f.yaw) * 1.7 } : f.f;
            go(spot, hard ? 0.4 : 1.7 + f.r * 0.3);
            const risky = b.zones.some((z) => z.by === f.slot && now >= z.from && now < z.at) && skill.react < 400;
            if (d < 2.1 + (hard ? 0.4 : 0) && now > b.chain && !risky) (b.chain = now + 330), press(h.f.ki >= 100 ? 'special' : 'fast');
          };
          // Cracks under the feet: keep going.
          if (down >= 0 && foes.every((f) => far(f.f) > 2.4)) go(run.heroes[down]!.f, 1);
          else if (goal) {
            const next = plan.slabs.filter((s) => s.r && s.z < b.z - 1.4).sort((p, q) => q.z - p.z)[0] ?? goal;
            const guard = foes.find((f) => !f.high && far(f.f) < 6.4 && land(b.x, b.z) && plan.slabs.some((s) => s.r && Math.hypot(s.x - b.x, s.z - b.z) < s.r));
            if (guard) strike(guard);
            else {
              // Along the boards: the next one that is still there.
              const boards = plan.slabs.filter((s) => s.thin && !run.gone.has(s.id) && s.z < b.z - 0.25 && Math.hypot(s.x - b.x, s.z - b.z) < 3.2).sort((p, q) => far(p) - far(q))[0];
              go(boards ?? next, 0.2);
            }
          } else if (plan.fires && lamp && run.fires.size < 4 && (i === 0 || party === 1)) {
            const close = foes.find((f) => far(f.f) < 3.4);
            if (lamp.by === i) {
              const fire = plan.fires.map(([x, z], k) => ({ x, z, k })).filter((o) => !run.fires.has(o.k)).sort((p, q) => far(p) - far(q))[0]!;
              if (close && party === 1) run.word(i, 'lamp', now);
              else {
                // Through the middle: the arms do not touch.
                go(fire, 1.3);
              }
            } else if (close) strike(close);
            else {
              go(lamp, 1);
              if (far(lamp) < 1.6) run.word(i, 'lamp', now);
            }
          } else if (target) {
            if (plan.fires && lamp && party > 1 && far(target.f) > 5) go(lamp, 2);
            else strike(target);
            const t = run.thread;
            if (t && t.a === i && t.b == null) {
              // Round the weaver until the thread touches her.
              const o = t.boss.f, a = Math.atan2(o.x - t.x, o.z - t.z);
              go({ x: o.x + Math.sin(a) * 2.4, z: o.z + Math.cos(a) * 2.4 }, 0.3);
            }
          } else if (h.f.ki < 60 && !b.lit) (b.lit = now), press('aura');
          if (b.lit && (target || h.f.ki >= 100)) (b.lit = 0), press('relax');
        }
      }
      // The body.
      const pace = b.slide > 0 ? 5.6 * (1 + 1.4 * (b.slide / 0.55)) : 5.6 * 1.1;
      if (b.hurt > 0) (b.vx *= Math.exp(-1.6 * DT)), (b.vz *= Math.exp(-1.6 * DT));
      else {
        const grip = Math.min(1, DT * 14);
        b.vx += (wx * pace - b.vx) * grip;
        b.vz += (wz * pace - b.vz) * grip;
      }
      const g = b.gust && now < b.gust.until ? b.gust : null;
      let x = b.x + (b.vx + (g?.x ?? 0)) * DT, z = b.z + (b.vz + (g?.z ?? 0)) * DT;
      // Nobody walks into the void by themselves.
      if (b.hurt <= 0 && b.y === 0 && !land(x, z) && land(b.x, b.z)) {
        if (land(x, b.z)) z = b.z;
        else if (land(b.x, z)) x = b.x;
        else if (!g || random() < 0.8) [x, z] = [b.x, b.z];
      }
      for (const s of run.map.posts) {
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < s.r + 0.34 && d > 0.01) (x = s.x + ((x - s.x) / d) * (s.r + 0.34)), (z = s.z + ((z - s.z) / d) * (s.r + 0.34));
      }
      [b.x, b.z] = [x, z];
      if (jump) b.vy = JUMP;
      if (b.vy || b.y || !land(x, z)) {
        b.vy -= GRAVITY * DT;
        b.y += b.vy * DT;
        if (b.y <= 0 && b.y > -0.7 && land(x, z)) b.y = b.vy = 0;
      }
      if ((now / 50) % 2 === 0) run.step(i, [Math.round(b.x * 100), Math.round(b.z * 100), Math.round(b.y * 100), Math.round(b.yaw * 100)], now);
    });
    yield { run, now, said };
  }
  for (const e of inbox) if (e.k === 'out') causes[`${run.floor + 1} ${e.how === 'fall' ? 'void' : 'ko'}`] = 1;
  return { won: run.end?.won ?? false, floor: run.end?.floor ?? run.floor, ms: run.played, hp, causes, bossMs, events, ...(run.end ? {} : { stuck: { floor: run.floor, foes: run.standing().map((f) => [f.kind, Math.round(f.f.x), Math.round(f.f.z), Math.round(f.f.hp), f.pose, f.high]), heroes: run.heroes.map((h) => [h.state, Math.round(h.f.x), Math.round(h.f.z), h.f.hp, Math.round(h.f.ki)]), lamp: run.lamp, fires: [...run.fires] } }) };
}
