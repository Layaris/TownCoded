import { PHRASES, type SeasonTheme } from '@towncoded/shared';

/**
 * What the music of the island plays: pure numbers, no sound. The season gives the scale and the melody, the hour of the
 * sky says how many notes and how bright, and who walks, runs or flies adds a layer on top (see sound.ts).
 */
export type Pace = 'still' | 'walk' | 'run' | 'fly';
export type Hour = 'dawn' | 'day' | 'dusk' | 'night';
export interface Mood {
  season: SeasonTheme;
  /** Hour of the sky of who listens, 0 to 24. */
  hour: number;
}
export interface Note {
  /** Step of the bar, 0 to 15. */
  at: number;
  freq: number;
  gain: number;
  pan: number;
}

export const STEPS = 16;
/** Seconds of a step: a bar is the 4.6 seconds the island has always breathed with. */
export const STEP_S = 0.29;
/** Semitones over D. Never the notes that would clash with the drone (D and A). */
export const SCALES: Record<SeasonTheme, readonly number[]> = {
  sakura: [0, 2, 5, 7, 9],
  matsuri: [0, 2, 4, 7, 9],
  momiji: [0, 1, 5, 7, 8],
  yuki: [0, 3, 5, 7, 10],
};
/** Long notes of the flute heard in flight, over the phrases above. */
const FLUTE: readonly (readonly [number, number, number][])[] = [
  [[0, 5, 7], [8, 7, 6]],
  [[2, 8, 9]],
  [[0, 7, 5], [6, 6, 8]],
  [[1, 5, 10]],
];

export function hourOf(hour: number): Hour {
  if (hour >= 5 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17.5) return 'day';
  return hour >= 17.5 && hour < 21.5 ? 'dusk' : 'night';
}
const D4 = 293.665;
/** The note of a degree of the scale; degrees past the last go up an octave. */
export const pitch = (season: SeasonTheme, degree: number, octave = 0) => {
  const scale = SCALES[season], turns = Math.floor(degree / scale.length);
  return D4 * 2 ** ((scale[degree - turns * scale.length]! + 12 * (turns + octave)) / 12);
};

/** How the four bars of the theme are played: as written, with notes in between, from the second half, an octave below, or with room to breathe. */
export type Way = 'plain' | 'graced' | 'turned' | 'low' | 'sparse';
const WAYS: readonly (readonly Way[])[] = [
  ['plain', 'graced', 'turned', 'plain'],
  ['plain', 'low', 'graced', 'sparse'],
  ['turned', 'graced', 'plain', 'low'],
  ['sparse', 'plain', 'turned', 'graced'],
];
/** Four verses, five minutes, before the island hears the same page again. */
export const wayOf = (bar: number): Way => WAYS[Math.floor(bar / VERSE) % WAYS.length]![Math.floor((bar % VERSE) / 4)]!;

/** The melody of one bar. The taiko is written on the `plain` one. */
export function melody(bar: number, { season, hour }: Mood, way: Way = 'plain'): Note[] {
  const phrase = PHRASES[season][(way === 'turned' ? bar + 2 : bar) % 4]!, time = hourOf(hour);
  const out: Note[] = [];
  const octave = way === 'low' || (time === 'dusk' && season !== 'yuki') ? -1 : 0;
  phrase.forEach(([at, degree], i) => {
    // At night only the notes that count are left, and every other bar rests its tail.
    if (time === 'night' && i % 2) return;
    if (way === 'sparse' && i % 2) return;
    const [next, to] = phrase[i + 1] ?? [at, degree];
    // Where the theme waits, a soft note walks towards the next one.
    if (way === 'graced' && time !== 'night' && next - at >= 3) out.push({ at: next - 1, freq: pitch(season, to + (to > degree ? -1 : 1), octave), gain: 0.045, pan: 0.1 });
    const pan = i % 2 ? 0.24 : -0.24;
    out.push({ at, freq: pitch(season, degree, octave), gain: (i ? 0.075 : 0.1) * (time === 'night' ? 0.8 : 1), pan });
    // A drop an octave above, as an echo from the other side.
    if (i === 2 || (way === 'sparse' && !i)) out.push({ at: at + 1, freq: pitch(season, degree, 1), gain: 0.018, pan: -0.4 });
  });
  // The first light goes up the scale, softly; the evening answers from below.
  if (time === 'dawn') for (let i = 0; i < 5; i++) out.push({ at: 11 + i, freq: pitch(season, i + (bar % 2), 1), gain: 0.012 + i * 0.003, pan: -0.5 + i * 0.25 });
  if (time === 'dusk') for (const at of [0, 8]) out.push({ at, freq: pitch(season, at ? 3 : 0, -2), gain: 0.09, pan: 0 });
  return out;
}

export type Drum = 'big' | 'small' | 'wood' | 'shake';
/** The drums under the steps: a hint of them on a walk, all of them in a race, a duel or a game. */
export function drums(bar: number, pace: Pace): { at: number; hit: Drum; gain: number }[] {
  if (pace === 'still' || pace === 'fly') return [];
  const out: { at: number; hit: Drum; gain: number }[] = [];
  if (pace === 'walk') {
    for (const at of [2, 6, 10, 14]) out.push({ at, hit: 'shake', gain: at % 4 ? 0.5 : 0.8 });
    for (const at of bar % 2 ? [0, 7] : [0, 8]) out.push({ at, hit: 'big', gain: 0.45 });
    return out;
  }
  for (const at of [0, 3, 6, 8, 11, 14]) out.push({ at, hit: 'big', gain: at % 8 ? 0.7 : 1 });
  for (const at of [2, 5, 10, 13]) out.push({ at, hit: 'small', gain: 0.6 });
  for (let at = 0; at < STEPS; at++) out.push({ at, hit: 'shake', gain: at % 2 ? 0.45 : 0.7 });
  // The last bar of four rolls into the next one.
  if (bar % 4 === 3) for (const at of [12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5]) out.push({ at, hit: 'wood', gain: 0.25 + (at - 12) * 0.14 });
  else out.push({ at: 4, hit: 'wood', gain: 0.5 }, { at: 12, hit: 'wood', gain: 0.6 });
  return out;
}

/** Bars of a whole verse: the theme, the theme with the strings under it, and a breath in which the flute answers. */
export const VERSE = 16;
/** The flute that answers from far away in the calm of the island: short, in the bars the strings leave open. */
export function answer(bar: number, { season, hour }: Mood): { at: number; steps: number; freq: number }[] {
  const at = bar % VERSE;
  if (hourOf(hour) === 'night' ? at !== 14 : at !== 10 && at !== 14 && at !== 15) return [];
  const turn = at === 10 ? [[4, 5, 5], [10, 4, 6]] : at === 14 ? [[2, 7, 4], [6, 6, 3], [9, 5, 7]] : [[1, 4, 4], [5, 3, 9]];
  return turn.map(([step, degree, steps]) => ({ at: step!, steps: steps!, freq: pitch(season, degree!) }));
}
/** How much the strings are there, from 0 to 1: they come in with the second half of the verse and go with the last breath. */
export const strings = (bar: number): number => [0, 0, 0.3, 0.3, 0.5, 0.5, 0.7, 0.7, 1, 1, 0.8, 1, 1, 1, 0.6, 0.3][bar % VERSE]!;

export const flute = (bar: number, season: SeasonTheme): { at: number; steps: number; freq: number }[] =>
  FLUTE[bar % 4]!.map(([at, degree, steps]) => ({ at, steps, freq: pitch(season, degree) }));
