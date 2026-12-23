import { RULES, type SeasonTheme } from './rules.js';
import { seeded } from './ground.js';
import type { SoloDone } from './yabusame.js';

/**
 * The taiko in time with the music: a song a week, two kinds of stroke, points for the right one at the right moment. The page
 * sends only its strokes, here the same numbers count them on both sides.
 */
const R = RULES.taiko;

/** Four phrases for each season: [step, degree of the scale] with 5 for the octave above. The music of the island (score.ts of the page) plays them. */
export const PHRASES: Record<SeasonTheme, readonly (readonly (readonly [number, number])[])[]> = {
  sakura: [
    [[0, 0], [2, 2], [4, 3], [7, 4], [10, 3]],
    [[0, 5], [3, 4], [5, 3], [8, 2], [11, 3]],
    [[0, 2], [2, 3], [4, 4], [6, 5], [10, 6]],
    [[0, 4], [3, 3], [6, 1], [9, 0]],
  ],
  matsuri: [
    [[0, 0], [2, 1], [3, 2], [6, 3], [8, 4], [11, 3]],
    [[0, 5], [2, 4], [4, 3], [6, 4], [8, 2], [12, 1]],
    [[0, 3], [1, 4], [3, 5], [6, 6], [8, 5], [11, 4]],
    [[0, 4], [2, 3], [4, 2], [7, 1], [10, 0]],
  ],
  momiji: [
    [[0, 0], [2, 3], [4, 2], [7, 0]],
    [[0, 2], [2, 4], [4, 3], [7, 2]],
    [[0, 3], [2, 5], [4, 4], [7, 3]],
    [[0, 4], [2, 2], [4, 1], [7, 0]],
  ],
  yuki: [
    [[0, 0], [5, 3], [9, 4]],
    [[0, 5], [6, 4], [10, 2]],
    [[0, 3], [4, 4], [10, 6]],
    [[0, 2], [6, 1], [11, 0]],
  ],
};
/** What the island plays this week: one of its four melodies, at one hour of the day. */
export interface Song { season: SeasonTheme; hour: number }
const SONGS: readonly SeasonTheme[] = ['matsuri', 'sakura', 'momiji', 'yuki'];
export const songOf = (week: number): Song => ({ season: SONGS[week % 4]!, hour: [12, 7, 19][week % 3]! });

/** `t` in ms from the first note of the music. `rim`: on the edge of the drum, otherwise in the middle. `big`: either hand, worth double. */
export interface Beat { t: number; rim: boolean; big: boolean }
/** From the first note to a little after the last stroke. */
export const TAIKO_MS = R.bars * 16 * R.stepMs + 1200;

/** The strokes of a week: they follow the melody, and the drums of the music join in as the song goes on. */
export function beatsOf(week: number): Beat[] {
  const random = seeded(`taiko-${week}`), phrases = PHRASES[songOf(week).season], out: Beat[] = [];
  // The first bar is only to listen.
  for (let bar = 1; bar < R.bars; bar++) {
    const level = Math.floor((bar / R.bars) * 4), steps = new Map<number, boolean>();
    const [low, high] = [random() < 0.5, random() < 0.5];
    for (const [at, degree] of phrases[bar % 4]!) steps.set(at, at % 4 ? (degree >= 3 ? !low : low && degree > 0) : false);
    for (const at of [0, 4, 8, 12]) if (!steps.has(at) && random() < 0.35 + level * 0.15) steps.set(at, at === 12 && high);
    if (level > 0) for (const at of [3, 6, 11, 14]) if (!steps.has(at) && random() < level * 0.17) steps.set(at, false);
    if (level > 1) for (const at of [2, 5, 10, 13]) if (!steps.has(at) && random() < level * 0.13) steps.set(at, true);
    // The roll that carries the music into the next four bars.
    if (bar % 4 === 3) {
      for (const at of [...steps.keys()]) if (at >= 12) steps.delete(at);
      const roll = level > 2 ? [12, 12.5, 13, 14, 14.5, 15] : level > 1 ? [12, 13, 13.5, 14, 15] : [12, 13, 14];
      roll.forEach((at, i) => steps.set(at, i % 2 === 1));
    }
    for (const [at, rim] of [...steps].sort((a, b) => a[0] - b[0])) {
      const big = at === 0 && bar % 4 === 0;
      out.push({ t: Math.round((bar * 16 + at) * R.stepMs), rim: rim && !big, big });
    }
  }
  out.push({ t: R.bars * 16 * R.stepMs, rim: false, big: true });
  return out;
}

export type Struck = 'perfect' | 'good' | 'wrong';
export interface TaikoScore { points: number; perfect: number; good: number; missed: number; streak: number; notes: number }

/** Counts one song, stroke after stroke. */
export class TaikoCount {
  /** How each beat went; undefined = still to come. */
  readonly how: (Struck | 'missed' | undefined)[] = [];
  row = 0;
  streak = 0;
  private got = 0;
  /** Before this one everything has been judged. */
  private first = 0;
  private readonly worth: number;
  constructor(readonly beats: readonly Beat[]) {
    this.worth = beats.reduce((n, b) => n + (b.big ? 2 : 1), 0);
  }
  /** The beats that nobody has struck in time. Returns the last one lost, if any. */
  pass(t: number): number {
    let lost = -1;
    while (this.first < this.beats.length && (this.how[this.first] || this.beats[this.first]!.t < t - R.goodMs)) {
      if (!this.how[this.first]) {
        this.how[this.first] = 'missed';
        this.row = 0;
        lost = this.first;
      }
      this.first++;
    }
    return lost;
  }
  /** A stroke: the nearest beat within reach takes it, right or wrong. Null in the empty air. */
  strike(t: number, rim: boolean): { beat: number; how: Struck } | null {
    this.pass(t);
    let beat = -1;
    for (let i = this.first; i < this.beats.length && this.beats[i]!.t <= t + R.goodMs; i++)
      if (!this.how[i] && (beat < 0 || Math.abs(this.beats[i]!.t - t) < Math.abs(this.beats[beat]!.t - t))) beat = i;
    if (beat < 0) return null;
    const b = this.beats[beat]!, how: Struck = !b.big && b.rim !== rim ? 'wrong' : Math.abs(b.t - t) <= R.perfectMs ? 'perfect' : 'good';
    this.how[beat] = how;
    this.row = how === 'wrong' ? 0 : this.row + 1;
    this.streak = Math.max(this.streak, this.row);
    if (how !== 'wrong') this.got += (b.big ? 2 : 1) * (how === 'perfect' ? 1 : R.good);
    return { beat, how };
  }
  get score(): TaikoScore {
    const n = (k: string) => this.how.filter((h) => h === k).length, notes = this.beats.length;
    return {
      points: Math.round((1000 - R.rowShare) * (this.got / this.worth) + R.rowShare * (this.streak / notes)),
      perfect: n('perfect'), good: n('good'), missed: notes - n('perfect') - n('good'), streak: this.streak, notes,
    };
  }
}

/** A stroke as it travels: ms of the song, twice, plus one on the rim. */
export const packStroke = (t: number, rim: boolean) => Math.round(t) * 2 + (rim ? 1 : 0);
/** Counts again the strokes sent by a page; null when they cannot be those of a song. */
export function scoreTaiko(week: number, strokes: unknown): TaikoScore | null {
  if (!Array.isArray(strokes) || strokes.length > R.most) return null;
  const count = new TaikoCount(beatsOf(week));
  let last = -Infinity;
  for (const s of strokes as unknown[]) {
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0) return null;
    const t = Math.floor(s / 2);
    if (t > TAIKO_MS || t - last < R.gapMs) return null;
    last = t;
    count.strike(t, s % 2 === 1);
  }
  count.pass(Infinity);
  return count.score;
}
export const taikoGoals = (points: number): number => R.goals.filter((g) => points >= g.points).length;
export interface TaikoResult extends SoloDone {
  score: TaikoScore;
}
