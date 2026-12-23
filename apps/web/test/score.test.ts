import { describe, expect, it } from 'vitest';
import { RULES, SEASON_THEMES } from '@towncoded/shared';
import { SCALES, STEPS, STEP_S, drums, flute, hourOf, melody, pitch, wayOf, VERSE } from '../src/score';

const semitones = (freq: number) => ((Math.round(12 * Math.log2(freq / 293.665)) % 12) + 12) % 12;

describe('music of the island', () => {
  it('stays in the scale of the season at every hour, inside the bar', () => {
    for (const season of SEASON_THEMES) for (const hour of [2, 6, 12, 19]) for (const way of ['plain', 'graced', 'turned', 'low', 'sparse'] as const) for (let bar = 0; bar < 4; bar++) {
      const notes = melody(bar, { season, hour }, way);
      expect(notes.length).toBeGreaterThan(0);
      for (const n of notes) {
        expect(SCALES[season]).toContain(semitones(n.freq));
        expect(n.at).toBeGreaterThanOrEqual(0);
        expect(n.at).toBeLessThan(STEPS);
        expect(n.gain).toBeLessThan(0.13);
      }
      for (const n of flute(bar, season)) {
        expect(SCALES[season]).toContain(semitones(n.freq));
        expect(n.at + n.steps).toBeLessThanOrEqual(STEPS);
      }
    }
  });
  it('has the pace on which the beats of the taiko are written', () => {
    expect(STEP_S * 1000).toBeCloseTo(RULES.taiko.stepMs);
  });
  it('changes with the season and the hour', () => {
    const song = (season: (typeof SEASON_THEMES)[number], hour: number) => JSON.stringify([0, 1, 2, 3].map((bar) => melody(bar, { season, hour })));
    expect(new Set(SEASON_THEMES.map((s) => song(s, 12))).size).toBe(4);
    expect(new Set([2, 6, 12, 19].map((h) => song('matsuri', h))).size).toBe(4);
    expect(melody(0, { season: 'matsuri', hour: 2 }).length).toBeLessThan(melody(0, { season: 'matsuri', hour: 12 }).length);
    expect([4.9, 5, 9, 17.5, 21.5].map(hourOf)).toEqual(['night', 'dawn', 'day', 'dusk', 'night']);
    expect(pitch('yuki', 5)).toBeCloseTo(pitch('yuki', 0) * 2);
  });
  it('goes on for four verses before it says the same page again, and always opens with the theme', () => {
    const page = (verse: number) => JSON.stringify([...Array(VERSE).keys()].map((i) => melody(verse * VERSE + i, { season: 'sakura', hour: 12 }, wayOf(verse * VERSE + i))));
    expect(new Set([0, 1, 2, 3].map(page)).size).toBe(4);
    expect(page(4)).toBe(page(0));
    expect(wayOf(0)).toBe('plain');
  });
  it('has drums only on foot, more of them in a race', () => {
    expect(drums(0, 'still')).toEqual([]);
    expect(drums(0, 'fly')).toEqual([]);
    expect(drums(0, 'run').length).toBeGreaterThan(drums(0, 'walk').length * 2);
    for (let bar = 0; bar < 4; bar++) for (const d of drums(bar, 'run')) expect(d.at).toBeLessThan(STEPS);
  });
});
