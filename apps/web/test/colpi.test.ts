import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Fight, RULES, runsUp, seeded, type FightEvent, type StrollStep } from '@towncoded/shared';
import { dropTail, follow } from '../src/three/duelMotion';
import { clock } from '../src/three/fights';

/**
 * A blow seen landing must land. One runs after the other and strikes; steps and presses travel with the delay of a real
 * network, the other one is drawn as the page draws it, the server decides. Counted: blows that on the page of who strikes
 * were within reach, and that the server called a miss (`air`); the opposite (`ghost`).
 */
let T = 0;
beforeAll(() => void vi.spyOn(performance, 'now').mockImplementation(() => T));
afterAll(() => void vi.restoreAllMocks());

const FRAME = 1000 / 60, SPEED = RULES.stroll.speed * RULES.fight.pace, GRIP = 14 / 60;

function chase(delay: number, jitter: number, seed: string) {
  const dice = seeded(seed), f = RULES.fight;
  T = 100_000;
  clock.scale = 1;
  dropTail('b');
  const post: { at: number; do: () => void }[] = [], last = new Map<string, number>();
  /** One line never overtakes the one before. */
  const send = (line: string, what: () => void) => {
    const at = Math.max(last.get(line) ?? 0, T + delay + dice() * jitter);
    last.set(line, at);
    post.push({ at, do: what });
  };
  const count = { all: 0, air: 0, ghost: 0 };
  let blow: { lands: number; reach: number; seen: number } | null = null, said = 0;
  const hear = (e: FightEvent) => {
    said++;
    if (!blow || !(e.k === 'hit' ? e.by === 0 : e.k === 'miss' && e.who === 0)) return;
    count.all++;
    if (blow.seen <= blow.reach && e.k === 'miss') count.air++;
    if (blow.seen > blow.reach && e.k === 'hit') count.ghost++;
    blow = null;
  };
  const who = (handle: string) => ({ handle, name: handle, aura: 'none', style: 'fists' }) as unknown as ConstructorParameters<typeof Fight>[3];
  const fight = new Fight(1, 1, 0, who('a'), who('b'), T, (_, e) => e && send('to-a', () => hear(e)));
  fight.arrive(0, T);
  fight.arrive(1, T);
  T = fight.until + 1;
  fight.tick(T);
  const [a, b] = [{ x: 0, z: 7, vx: 0, vz: 0 }, { x: 0, z: 5, vx: 0, vz: 0 }];
  [a, b].forEach((p, i) => Object.assign(fight.who[i]!, { x: p.x, z: p.z, seen: T }));
  let heard = { x: 0, y: 0, z: 5 }, seat = { ...heard }, flee = { x: 0, z: 0 };
  const next = { turn: 0, a: T, b: T + 37, tick: T, press: T + 500 };
  const step = (side: 0 | 1, { x, z }: { x: number; z: number }) =>
    send(`from-${side}`, () => {
      const at = [Math.round(x * 100), Math.round(z * 100), 0, 0] as unknown as StrollStep;
      if (fight.step(side, at, T) && side) send('to-a', () => (heard = { x, y: 0, z }));
    });
  for (const end = T + 50_000; T < end; T += FRAME) {
    for (let i; (i = post.findIndex((p) => p.at <= T)) >= 0; ) post.splice(i, 1)[0]!.do();
    if (T > next.tick) {
      next.tick += 50;
      // Only the distance counts here: nobody is thrown, tired or beaten.
      for (const w of fight.who) Object.assign(w, { hp: 100, shove: null, stunned: 0 });
      fight.until = T + 60_000;
      fight.tick(T);
    }
    if (T > next.turn) {
      next.turn = T + 250 + dice() * 600;
      const way = dice() * Math.PI * 2, out = Math.hypot(b.x, b.z - 5);
      flee = out > 4 ? { x: -b.x / out, z: (5 - b.z) / out } : { x: Math.sin(way), z: Math.cos(way) };
    }
    seat = follow('b', heard as Parameters<typeof follow>[1], seat, 1 / 60);
    const dx = seat.x - a.x, dz = seat.z - a.z, far = Math.hypot(dx, dz) || 1;
    for (const [p, w] of [[a, far > 1.6 ? { x: dx / far, z: dz / far } : { x: 0, z: 0 }], [b, flee]] as const) {
      p.vx += (w.x * SPEED - p.vx) * GRIP;
      p.vz += (w.z * SPEED - p.vz) * GRIP;
      p.x += p.vx / 60;
      p.z += p.vz / 60;
    }
    if (T > next.a) (next.a += f.sendMs), step(0, a);
    if (T > next.b) (next.b += f.sendMs), step(1, b);
    if (blow && !blow.seen && T >= blow.lands) blow.seen = Math.hypot(seat.x - a.x, seat.z - a.z);
    if (T < next.press || blow || far > 3.2) continue;
    next.press = T + 700 + dice() * 500;
    const rush = runsUp(far, 'fast') > 0;
    // The step into the blow, as in WalkRig.
    const dash = rush ? Math.min(30, (far - 1.1) * 15) : far > 1.12 ? Math.min((far - 1.08) * 14, 10) : 0;
    a.vx += (dx / far) * dash;
    a.vz += (dz / far) * dash;
    blow = { lands: T + f.fast.windup + (rush ? f.lunge.windup : 0), reach: f.fast.reach + (rush ? f.lunge.far : 0), seen: 0 };
    send('from-0', () => fight.act(0, 'fast', T));
  }
  return count;
}

test.each([
  [15, 5, 0.01],
  [40, 20, 0.02],
  [80, 40, 0.035],
])('a blow seen landing lands, %i ms away', (delay, jitter, most) => {
  const sum = { all: 0, air: 0, ghost: 0 };
  for (let s = 0; s < 12; s++) for (const [k, n] of Object.entries(chase(delay, jitter, `chase-${s}`))) sum[k as keyof typeof sum] += n;
  expect(sum.all).toBeGreaterThan(400);
  expect(sum.air / sum.all).toBeLessThan(most);
  expect(sum.ghost / sum.all).toBeLessThan(0.02);
});
