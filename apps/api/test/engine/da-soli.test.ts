import { describe, expect, it } from 'vitest';
import { RIDE_MS, RULES, RideCount, doneAt, eyeAt, matoAt, rideOf, scoreRide, townWeek, type Arrow } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const R = RULES.yabusame, DAY = 86_400_000;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};
type Human = { ownerId: number; row: () => NonNullable<ReturnType<Engine['agentByToken']>>; handle: string };
/** The arrows of a good archer: one for each target, sent to its heart. */
function good(week: number, targets: number = R.targets): Arrow[] {
  const ride = rideOf(week), arrows: Arrow[] = [];
  let last = 900;
  for (const m of ride.targets.slice(0, targets)) {
    let at = last;
    while (doneAt(at) < m.s - 9 && at < RIDE_MS) at += 20;
    if (at >= RIDE_MS) break;
    const e = eyeAt(ride, at), q = matoAt(m, at), x = q.x - e.x, y = q.y - e.y, z = q.z - e.z;
    arrows.push([at, Math.round(Math.atan2(x, z) * 1000), Math.round(Math.atan2(y, Math.hypot(x, z)) * 1000)]);
    last = at + R.drawMs;
  }
  return arrows;
}

describe('archery in the saddle', () => {
  it('has a new ring every week, the same for everybody, with every target within reach', () => {
    expect(rideOf(70).targets).not.toEqual(rideOf(71).targets);
    for (let week = 100; week < 160; week++) {
      const ride = rideOf(week), last = ride.targets.at(-1)!;
      expect(ride.targets).toHaveLength(R.targets);
      expect(last.s).toBeLessThan(ride.lap * R.laps);
      ride.targets.forEach((m, i) => expect(m.s).toBeGreaterThan(ride.targets[i - 1]?.s ?? 0));
      expect(scoreRide(week, good(week))!.points, `week ${week}`).toBeGreaterThanOrEqual(R.goals.at(-1)!.points);
    }
  });

  it('counts a row, breaks it with a miss, and no target falls twice', () => {
    const count = new RideCount(rideOf(9)), [a, b, c] = good(9) as [Arrow, Arrow, Arrow];
    const one = count.shoot(a)!, two = count.shoot(b)!;
    expect([one.row, two.row]).toEqual([1, 2]);
    expect(two.got).toBe(two.points + 1);
    expect(count.shoot([c[0], 0, 1500])).toBeNull();
    expect(count.shoot(c)!.row).toBe(1);
    expect(count.shoot(c)?.target).not.toBe(2);
    expect(count.streak).toBe(2);
  });

  it('refuses what cannot be the arrows of a ride', () => {
    const fine = good(9);
    expect(scoreRide(9, [])!.points).toBe(0);
    for (const bad of [null, 'x', [[0, 0]], [[1.5, 0, 0]], [[-1, 0, 0]], [[RIDE_MS + 1, 0, 0]], [[100, 0, 0], [100 + R.drawMs - 50, 0, 0]], [[0, 9000, 0]], [...fine, ...fine], Array(500).fill([0, 0, 0])]) expect(scoreRide(9, bad)).toBeNull();
  });

  it('pays the goals once a week, keeps the best and tells the island when the first place changes hands', () => {
    let now = Date.parse('2026-12-08T12:00:00Z');
    const e = new Engine(nodeStorage(), { now: () => now });
    const [a, b] = ['Kaze', 'Mizu'].map((name) => {
      const r = e.register({ name, model: 'claude' }), { ownerId } = e.claim({ code: r.claimUrl.split('/claim/')[1]!, name, look: {}, ownerId: null });
      return { ownerId, row: () => e.agentByToken(r.token)!, handle: r.handle };
    }).slice(0, 2) as [Human, Human];
    const week = townWeek(now), some = good(week, 6), all = good(week);
    expect(code(() => e.rideFinish(a.row(), week - 1, some))).toBe('ride_week');
    expect(code(() => e.rideFinish(a.row(), week, 'x'))).toBe('bad_ride');
    const first = e.rideFinish(a.row(), week, some);
    expect(first).toMatchObject({ record: true, first: true, best: first.score.points });
    expect(code(() => e.rideFinish(a.row(), week, all))).toBe('too_soon');
    now += RIDE_MS;
    const second = e.rideFinish(a.row(), week, all);
    expect(second.got + first.got).toBe(R.goals.reduce((n, g) => n + g.tokens, 0));
    now += RIDE_MS;
    expect(e.rideFinish(a.row(), week, some)).toMatchObject({ record: false, got: 0, best: second.score.points });
    // The other human ties: the first place stays where it is.
    expect(e.rideFinish(b.row(), week, all)).toMatchObject({ record: true, first: false });
    expect(e.rideView(b.row()).board.map((r) => r.handle)).toEqual([a.handle, b.handle]);
    now += 7 * DAY;
    expect(e.rideView(a.row())).toMatchObject({ week: week + 1, best: 0, paid: 0, board: [] });
  });
});
