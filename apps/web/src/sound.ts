import { audio, deskOf, pick, takesOf, warm } from './audio/mixer';
import type { Clip } from './audio/packs';
import { STEPS, STEP_S, answer, drums, flute, hourOf, melody, pitch, strings, wayOf, type Drum, type Mood, type Pace } from './score';

/**
 * The music of the island, played live: score.ts writes the notes, recorded instruments (the pack `music`) play them, so
 * it can follow season, hour and pace. Off by default, and then nothing is downloaded. The layers: koto over strings, a
 * flute that answers, drums while the spirit runs, flute and wind while it flies.
 */
type Ctx = BaseAudioContext;
const mood: Mood = { season: 'sakura', hour: 12 };
let pace: Pace = 'still';
/** When the pace last asked for its layer: a stop of a moment does not cut the music. */
let asked = 0;

/** Season and hour of the sky of who listens. */
export const setMood = (next: Mood) => void Object.assign(mood, next);
/** Told at every frame of a walk. */
export function setPace(next: Pace, atOnce = false): void {
  const now = performance.now();
  if (next === pace) asked = now;
  // Faster at once, slower only after a while.
  else if (atOnce || RANK[next] >= RANK[pace] || now - asked > 1600) [pace, asked] = [next, now];
}
const RANK: Record<Pace, number> = { still: 0, walk: 1, run: 2, fly: 2 };

/** Recorded notes, and the pitch each was played at: a melody takes the nearest and stretches it a little. */
type Voice = readonly (readonly [Clip, number])[];
const KOTO: Voice = [['music/koto.d3', 146.83], ['music/koto.a3', 220], ['music/koto.d4', 293.665], ['music/koto.a4', 440], ['music/koto.d5', 587.33], ['music/koto.a5', 880]];
const GLASS: Voice = [['music/glass.d4', 293.665], ['music/glass.a4', 440], ['music/glass.d5', 587.33], ['music/glass.a5', 880]];
const FLUTE: Voice = [['music/flute.d4', 293.665], ['music/flute.g4', 392], ['music/flute.a4', 440], ['music/flute.d5', 587.33], ['music/flute.a5', 880]];
const nearest = (voice: Voice, freq: number) => voice.reduce((best, v) => (Math.abs(Math.log(v[1] / freq)) < Math.abs(Math.log(best[1] / freq)) ? v : best));

interface Touch {
  gain: number;
  pan?: number;
  rate?: number;
  /** Highest note let through: softer hands are darker too. */
  bright?: number;
  rise?: number;
  dur?: number;
}
/** One recording at its moment. Nothing while the instruments are still on their way. */
function sound(a: Ctx, out: AudioNode, clip: Clip, when: number, { gain, pan = 0, rate = 1, bright, rise = 0, dur }: Touch) {
  const set = takesOf(clip);
  if (!set.length || gain <= 0) return;
  const src = a.createBufferSource(), g = a.createGain(), side = a.createStereoPanner();
  src.buffer = set[pick(clip, set.length)]!;
  src.playbackRate.value = rate;
  side.pan.value = pan;
  if (rise) {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + rise);
  } else g.gain.setValueAtTime(gain, when);
  if (dur) g.gain.setTargetAtTime(0, when + dur * 0.82, dur * 0.09);
  if (bright) {
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = bright;
    f.Q.value = 0.4;
    src.connect(f).connect(g);
  } else src.connect(g);
  g.connect(side).connect(out);
  src.start(when);
  if (dur) src.stop(when + dur * 1.35);
  src.onended = () => side.disconnect();
}
function note(a: Ctx, out: AudioNode, voice: Voice, freq: number, when: number, how: Touch) {
  const [clip, at] = nearest(voice, freq);
  sound(a, out, clip, when, { ...how, rate: freq / at });
}
const HIT: Record<Drum, readonly [Clip, number, number]> = { big: ['music/big', 0.8, 0], small: ['music/small', 0.62, 0.3], wood: ['music/wood', 0.55, -0.3], shake: ['music/shake', 0.7, 0.15] };

/** The players: they write the bars ahead of time on their layers, and the layers rise and fall by themselves. */
export class Band {
  private sung = '';
  private readonly rhythm: GainNode;
  private readonly air: GainNode;
  private readonly tint: BiquadFilterNode;
  private wind: AudioBufferSourceNode | null = null;
  private step = 0;
  private next: number;
  /** What is being played: season and hour change between two themes, never in the middle of one. */
  private page: Mood | null = null;
  /** The drums have just come in, or have just gone: the next beat says it. */
  private turn: 'in' | 'out' | null = null;
  private before: Pace = 'still';

  /** `from`: when the first step sounds, for who must play along. `free`: the theme may be varied, nobody is following it. */
  constructor(private readonly a: Ctx, private readonly out: AudioNode, from = a.currentTime + 0.04, private readonly free = false) {
    this.next = from;
    this.rhythm = a.createGain();
    this.air = a.createGain();
    this.tint = a.createBiquadFilter();
    this.rhythm.gain.value = this.air.gain.value = 0;
    this.rhythm.connect(out);
    this.air.connect(out);
    this.tint.type = 'lowpass';
    this.tint.frequency.value = 1400;
    this.tint.connect(out);
  }
  /** The wind of the flights: always there, heard only up in the air. */
  private blow() {
    const [bed] = takesOf('music/wind.loop');
    if (this.wind || !bed) return;
    this.wind = this.a.createBufferSource();
    this.wind.buffer = bed;
    this.wind.loop = true;
    [this.wind.loopStart, this.wind.loopEnd] = [0.1, 8.1];
    const g = this.a.createGain();
    g.gain.value = 0.5;
    this.wind.connect(g).connect(this.air);
    this.wind.start();
  }

  /** Writes the steps that start before `until`. */
  write(until: number, pace: Pace, wanted: Mood) {
    const { a } = this, now = a.currentTime;
    // The page slept: go on from here, without playing all at once what was missed.
    if (this.next < now) {
      const lost = Math.ceil((now + 0.05 - this.next) / STEP_S);
      this.step += lost;
      this.next += lost * STEP_S;
    }
    this.blow();
    if (this.free && (pace === 'run') !== (this.before === 'run')) this.turn = pace === 'run' ? 'in' : 'out';
    this.before = pace;
    let mood = (this.page ??= { ...wanted });
    let time = hourOf(mood.hour);
    if (this.sung !== pace + time) {
      this.sung = pace + time;
      const drumming = pace === 'walk' ? 0.5 : pace === 'run' ? (this.free ? 0.8 : 1) : 0;
      this.rhythm.gain.setTargetAtTime(drumming, now, drumming ? 0.25 : 1.1);
      this.air.gain.setTargetAtTime(pace === 'fly' ? 1 : 0, now, pace === 'fly' ? 0.5 : 0.9);
      this.tint.frequency.setTargetAtTime(time === 'day' ? 2600 : time === 'night' ? 900 : 1600, now, 3);
    }
    while (this.next < until) {
      const bar = Math.floor(this.step / STEPS), at = this.step % STEPS, when = this.next;
      if (this.step % (STEPS * 4) === 0) time = hourOf((mood = this.page = { ...wanted }).hour);
      const bells = mood.season === 'yuki' || time === 'night';
      const bright = time === 'day' ? 7500 : time === 'dawn' ? 9000 : time === 'dusk' ? 3800 : 5000;
      const here = (n: { at: number }) => Math.floor(n.at) === at;
      const by = (n: { at: number }) => when + (n.at - at) * STEP_S;
      // A hand is never on the beat to the thousandth.
      const human = () => Math.random() * 0.012;
      // Nor twice as strong as before.
      const hand = () => 0.88 + Math.random() * 0.24;
      for (const n of melody(bar, mood, this.free ? wayOf(bar) : 'plain')) if (here(n)) {
        note(a, this.out, bells ? GLASS : KOTO, n.freq, by(n) + human(), { gain: n.gain * 7.5 * hand(), pan: n.pan, bright });
        // In winter and at night the string is still there, under the glass.
        if (bells && n.gain > 0.05) note(a, this.out, KOTO, n.freq / 2, by(n) + human(), { gain: n.gain * 3, pan: -n.pan, bright: 2200 });
      }
      if (!at) {
        const k = pace === 'run' ? 1 : pace === 'fly' ? 0.9 : strings(bar);
        sound(a, this.tint, 'music/pad.low', when, { gain: 0.3 + k * 0.35, rise: 1.1, pan: -0.15 });
        if (k > 0.45) sound(a, this.tint, 'music/pad.high', when + 0.1, { gain: k * 0.5, rise: 1.4, pan: 0.2 });
        if (pace === 'run' && bar % 4 === 0 && this.turn !== 'in') sound(a, this.rhythm, 'music/boom', when, { gain: 0.75 });
      }
      // A great beat opens the race, a last one closes it: the drums never just stop.
      if (this.turn && at % 4 === 0) {
        if (this.turn === 'in') sound(a, this.rhythm, 'music/boom', when, { gain: 0.8 });
        else sound(a, this.out, 'music/big', when, { gain: 0.42, bright: 1800 });
        this.turn = null;
      }
      for (const n of drums(bar, pace)) if (here(n)) {
        const [clip, loud, pan] = HIT[n.hit];
        sound(a, this.rhythm, clip, by(n) + (n.hit === 'shake' ? human() : 0), { gain: n.gain * loud, pan, rate: 0.98 + Math.random() * 0.04 });
      }
      // The bass runs with the drums.
      if (pace === 'run' && [0, 3, 6, 8, 11, 14].includes(at)) note(a, this.rhythm, KOTO, pitch(mood.season, at === 11 ? 3 : at === 14 ? 4 : 0, -1), when, { gain: 0.75, bright: 2400 });
      if (pace === 'fly') for (const n of flute(bar, mood.season)) if (here(n)) note(a, this.air, FLUTE, n.freq, by(n), { gain: 0.62, rise: 0.05, dur: n.steps * STEP_S, pan: 0.1 });
      if (pace === 'still' || pace === 'walk') for (const n of answer(bar, mood)) if (here(n)) note(a, this.out, FLUTE, n.freq, by(n), { gain: 0.3, rise: 0.09, dur: n.steps * STEP_S, pan: 0.3, bright: 3600 });
      this.step += 1;
      this.next += STEP_S;
    }
  }
  stop(at: number) {
    this.wind?.stop(at);
  }
}

let master: GainNode | null = null;
let band: Band | null = null;
let timer: ReturnType<typeof setInterval> | undefined;

/** Background tabs wake up once a second: they write further ahead. */
const tick = () => {
  // Nobody walks any more, or the island is covered by something else.
  if (performance.now() - asked > 3000) pace = 'still';
  const a = audio();
  if (a) band?.write(a.currentTime + (document.hidden ? 2.4 : 0.45), pace, mood);
};

export function startAmbient(): void {
  if (master) return;
  const a = audio();
  if (!a) return;
  const mine = (master = a.createGain());
  mine.connect(deskOf(a).music);
  mine.gain.value = 0;
  void warm('music', true).then(() => {
    // Turned off again while the instruments were coming.
    if (master !== mine) return;
    mine.gain.setValueAtTime(0, a.currentTime);
    mine.gain.linearRampToValueAtTime(0.8, a.currentTime + 1.2);
    band = new Band(a, mine, undefined, true);
    tick();
    timer = setInterval(tick, 150);
  });
}

export function stopAmbient(): void {
  clearInterval(timer);
  if (!master) return;
  const going = master, now = going.context.currentTime;
  going.gain.cancelScheduledValues(now);
  going.gain.setTargetAtTime(0, now, 0.16);
  band?.stop(now + 0.9);
  band = null;
  master = null;
  setTimeout(() => going.disconnect(), 1000);
}

export function soundPref(): boolean {
  try {
    return localStorage.getItem('tc_sound') === '1';
  } catch {
    return false;
  }
}

export function setSoundPref(on: boolean): void {
  try {
    localStorage.setItem('tc_sound', on ? '1' : '0');
  } catch {
    // storage unavailable
  }
}
