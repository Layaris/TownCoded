import { RULES, TAIKO_MS, TaikoCount, beatsOf, packStroke, songOf, type Beat, type Song, type Struck } from '@towncoded/shared';
import { audio, deskOf, warm } from '../audio/mixer';
import { Band } from '../sound';
import { STEP_S } from '../score';

/**
 * A song on the taiko, as the scene draws it and the screen plays it. The music is the clock: what counts is when a note is
 * heard, so the time comes from the speakers (their delay included) and never from the frames.
 */
export interface Drumming {
  week: number;
  song: Song;
  beats: readonly Beat[];
  count: TaikoCount;
  phase: 'wait' | 'load' | 'on' | 'over';
  /** Ms of the song, below zero while the drum counts. */
  t: number;
  strokes: number[];
  /** When each beat was struck, for the lane. */
  at: number[];
}
/** The drum counts four before the music, one every two steps. */
export const LEAD_MS = RULES.taiko.stepMs * 8 + 500;
export const newDrumming = (week: number): Drumming => {
  const beats = beatsOf(week);
  return { week, song: songOf(week), beats, count: new TaikoCount(beats), phase: 'wait', t: -LEAD_MS, strokes: [], at: [] };
};

export type DrumEvent = { k: 'count'; n: number } | { k: 'stroke'; rim: boolean; how: Struck | null; row: number; big: boolean } | { k: 'lost' } | { k: 'end' };
const hears = new Set<(e: DrumEvent) => void>();
export const onDrum = (f: (e: DrumEvent) => void) => (hears.add(f), () => void hears.delete(f));
const tell = (e: DrumEvent) => hears.forEach((f) => f(e));

interface Playing { d: Drumming; a: AudioContext; out: GainNode; band: Band; from: number; timer: ReturnType<typeof setInterval>; base: number | null }
let playing: Playing | null = null;

/** Milliseconds between the page writing a sound and the ear hearing it: large with wireless headphones. */
const delay = (a: AudioContext) => Math.min(0.4, a.outputLatency || a.baseLatency || 0);
/** The song at a moment of the page (`performance.now()` or the time of an event). */
function songAt(ms: number): number {
  const p = playing;
  if (!p) return -LEAD_MS;
  // The clock of the audio moves in small jumps: followed slowly it is as smooth as the one of the page.
  const raw = performance.now() / 1000 - (p.a.currentTime - delay(p.a));
  p.base = p.base == null || Math.abs(raw - p.base) > 0.06 ? raw : p.base + (raw - p.base) * 0.04;
  return (ms / 1000 - p.base - p.from) * 1000;
}

/** Starts the music of the week. False when this device cannot play it. */
export async function startSong(d: Drumming): Promise<boolean> {
  stopSong();
  d.phase = 'load';
  const a = audio();
  if (!a) return (d.phase = 'wait', false);
  await warm('music', true);
  // Left while the instruments were coming.
  if (d.phase !== 'load') return true;
  if (a.state !== 'running') await Promise.race([a.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 1500))]);
  if (a.state !== 'running') return (d.phase = 'wait', false);
  if (d.phase !== 'load') return true;
  const out = a.createGain(), from = a.currentTime + LEAD_MS / 1000, end = from + RULES.taiko.bars * 16 * STEP_S + 0.01;
  out.gain.value = 0.85;
  out.connect(deskOf(a).music);
  const band = new Band(a, out, from);
  const write = () => band.write(Math.min(end, a.currentTime + 0.6), 'run', d.song);
  playing = { d, a, out, band, from, base: null, timer: setInterval(write, 120) };
  write();
  d.phase = 'on';
  d.t = -LEAD_MS;
  return true;
}
export function stopSong() {
  const p = playing;
  if (!p) return;
  playing = null;
  clearInterval(p.timer);
  const now = p.a.currentTime;
  p.out.gain.setTargetAtTime(0, now, 0.08);
  p.band.stop(now + 0.5);
  setTimeout(() => p.out.disconnect(), 700);
}

/** Moves the song on: once a frame. */
export function songOn(d: Drumming) {
  if (d.phase !== 'on' || playing?.d !== d) return;
  const before = d.t;
  d.t = Math.max(before, songAt(performance.now()));
  for (let n = 4; n > 0; n--) {
    const at = -n * 2 * RULES.taiko.stepMs;
    if (before < at && d.t >= at) tell({ k: 'count', n });
  }
  if (d.count.pass(d.t) >= 0) tell({ k: 'lost' });
  if (d.t >= TAIKO_MS) {
    d.phase = 'over';
    stopSong();
    tell({ k: 'end' });
  }
}
/** A stroke of the human, at the time of its event. */
export function strike(d: Drumming, rim: boolean, stamp: number) {
  if (d.phase !== 'on') return;
  const t = Math.round(Math.min(TAIKO_MS, songAt(stamp))), last = d.strokes.at(-1);
  if (t < 0) return tell({ k: 'stroke', rim, how: null, row: 0, big: false });
  if ((last != null && t - Math.floor(last / 2) < RULES.taiko.gapMs) || d.strokes.length >= RULES.taiko.most) return;
  d.strokes.push(packStroke(t, rim));
  const hit = d.count.strike(t, rim);
  if (hit) d.at[hit.beat] = t;
  tell({ k: 'stroke', rim, how: hit?.how ?? null, row: d.count.row, big: !!hit && d.beats[hit.beat]!.big });
}
