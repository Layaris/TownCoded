import { describe, expect, it } from 'vitest';
import { RULES, TAIKO_MS, TaikoCount, beatsOf, packStroke, scoreTaiko, seeded, songOf, townWeek } from '@towncoded/shared';
import { Engine, GameError } from '../../src/engine/engine.js';
import { nodeStorage } from '../node-storage.js';

const T = RULES.taiko, DAY = 86_400_000;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    return e instanceof GameError ? e.code : String(e);
  }
};
/** Hands that are late or early by up to `off` ms, and wrong one time in `slip`. */
function player(week: number, off: number, slip = 0) {
  const r = seeded(`hands-${week}`), out: number[] = [];
  let last = -T.gapMs;
  for (const b of beatsOf(week)) {
    const t = Math.max(last + T.gapMs, Math.round(b.t + (r() * 2 - 1) * off));
    if (slip && r() < slip) continue;
    out.push(packStroke(t, b.rim));
    last = t;
  }
  return out;
}

describe('the taiko in time with the music', () => {
  it('has a new song every week, that hands can play and that grows as it goes', () => {
    expect(new Set([0, 1, 2, 3].map((w) => songOf(w).season)).size).toBe(4);
    for (let week = 100; week < 160; week++) {
      const beats = beatsOf(week), half = beats.filter((b) => b.t < (T.bars / 2) * 16 * T.stepMs).length;
      expect(beats).toEqual(beatsOf(week));
      expect(beats.length, `week ${week}`).toBeGreaterThan(70);
      expect(beats.length, `week ${week}`).toBeLessThan(170);
      expect(half * 2).toBeLessThan(beats.length + 6);
      expect(beats.at(-1)!.t).toBeLessThan(TAIKO_MS);
      expect(beats.some((b) => b.rim) && beats.some((b) => !b.rim)).toBe(true);
      beats.forEach((b, i) => i && expect(b.t - beats[i - 1]!.t).toBeGreaterThanOrEqual(T.stepMs / 2 - 1));
    }
  });

  it('gives everything to perfect hands, a goal to fair ones and nothing worth having to who beats at random', () => {
    const mean = (f: (week: number) => number) => Array.from({ length: 40 }, (_, i) => f(200 + i)).reduce((a, b) => a + b, 0) / 40;
    for (let week = 200; week < 240; week++) expect(scoreTaiko(week, player(week, 0))).toMatchObject({ points: 1000, missed: 0 });
    const good = mean((w) => scoreTaiko(w, player(w, 80, 0.05))!.points), fair = mean((w) => scoreTaiko(w, player(w, 110, 0.25))!.points);
    const mash = mean((w) => scoreTaiko(w, Array.from({ length: 600 }, (_, i) => packStroke(i * 120, i % 2 === 1)))!.points);
    console.log({ good, fair, mash });
    expect(good).toBeGreaterThan(T.goals[1]!.points);
    expect(fair).toBeGreaterThan(T.goals[0]!.points);
    expect(mash).toBeLessThan(T.goals[0]!.points);
  });

  it('judges the nearest beat, once, and breaks the row on the wrong side of the drum', () => {
    const count = new TaikoCount([{ t: 1000, rim: false, big: false }, { t: 1145, rim: true, big: false }, { t: 2000, rim: false, big: true }, { t: 3000, rim: false, big: false }]);
    expect(count.strike(500, false)).toBeNull();
    expect(count.strike(1010, false)).toEqual({ beat: 0, how: 'perfect' });
    expect(count.strike(1050, false)).toEqual({ beat: 1, how: 'wrong' });
    expect(count.row).toBe(0);
    expect(count.strike(1900, true)).toEqual({ beat: 2, how: 'good' });
    expect(count.pass(3500)).toBe(3);
    expect(count.score).toMatchObject({ perfect: 1, good: 1, missed: 2, streak: 1, notes: 4 });
  });

  it('refuses what cannot be the strokes of a song', () => {
    expect(scoreTaiko(9, [])!.points).toBe(0);
    for (const bad of [null, 'x', [1.5], [-2], ['3'], [packStroke(TAIKO_MS + 1, false)], [packStroke(500, true), packStroke(500, false)], [packStroke(900, true), packStroke(500, false)], Array(T.most + 1).fill(0)]) expect(scoreTaiko(9, bad)).toBeNull();
  });

  it('pays the goals once a week and keeps the best', () => {
    let now = Date.parse('2026-12-08T12:00:00Z');
    const e = new Engine(nodeStorage(), { now: () => now }), r = e.register({ name: 'Kaze', model: 'claude' });
    e.claim({ code: r.claimUrl.split('/claim/')[1]!, name: 'Kaze', look: {}, ownerId: null });
    const row = () => e.agentByToken(r.token)!, week = townWeek(now);
    expect(code(() => e.taikoFinish(row(), week + 1, []))).toBe('taiko_week');
    expect(code(() => e.taikoFinish(row(), week, [0.5]))).toBe('bad_taiko');
    const first = e.taikoFinish(row(), week, player(week, 0));
    expect(first).toMatchObject({ record: true, first: true, goals: 3, best: 1000, got: T.goals.reduce((n, g) => n + g.tokens, 0) });
    expect(code(() => e.taikoFinish(row(), week, []))).toBe('too_soon');
    now += TAIKO_MS;
    expect(e.taikoFinish(row(), week, player(week, 110))).toMatchObject({ record: false, got: 0, best: 1000 });
    // The archery has its own board and its own goals.
    expect(e.rideView(row())).toMatchObject({ best: 0, paid: 0 });
    now += 7 * DAY;
    expect(e.taikoView(row())).toMatchObject({ week: week + 1, best: 0, paid: 0, board: [] });
  });
});
