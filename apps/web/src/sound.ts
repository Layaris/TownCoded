import { STEPS, STEP_S, drums, flute, hourOf, melody, pitch, type Drum, type Mood, type Note, type Pace } from './score';

/**
 * Ambient music made in the browser with WebAudio: no audio files, nothing downloaded. Off by default. What it plays is
 * in score.ts; here are the instruments and the layers: the melody over a drone, drums while the spirit runs, a flute
 * and wind while it flies.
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

let noise: AudioBuffer | null = null;
function hiss(a: Ctx): AudioBufferSourceNode {
  if (!noise || noise.sampleRate !== a.sampleRate) {
    noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = a.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  return s;
}
function fade(a: Ctx, at: number, gain: number, rise: number, dur: number): GainNode {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + rise);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  return g;
}

/** A string that is plucked, or a small bell in winter and at night. */
function pluck(a: Ctx, out: AudioNode, { freq, gain, pan }: Note, when: number, bell: boolean, bright: number) {
  const f = a.createBiquadFilter(), side = a.createStereoPanner();
  side.pan.value = pan;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(bright, when);
  f.frequency.exponentialRampToValueAtTime(bright * 0.28, when + 0.75);
  f.connect(side).connect(out);
  const ring = bell ? 3.4 : 2.2;
  for (const [k, share] of bell ? [[1, 1], [2.76, 0.22], [5.4, 0.07]] as const : [[1, 1]] as const) {
    const o = a.createOscillator();
    o.type = bell ? 'sine' : 'triangle';
    o.frequency.value = freq * k;
    o.connect(fade(a, when, gain * share, 0.01, ring / Math.sqrt(k))).connect(bell ? side : f);
    o.start(when);
    o.stop(when + ring + 0.1);
  }
}

function drum(a: Ctx, out: AudioNode, hit: Drum, gain: number, when: number) {
  if (hit === 'shake' || hit === 'wood') {
    const s = hiss(a), f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = hit === 'wood' ? 1500 : 6800;
    f.Q.value = hit === 'wood' ? 9 : 1.2;
    s.connect(f).connect(fade(a, when, gain * (hit === 'wood' ? 0.32 : 0.028), 0.004, hit === 'wood' ? 0.09 : 0.07)).connect(out);
    s.start(when, (when * 7) % 1.5);
    s.stop(when + 0.12);
    return;
  }
  const o = a.createOscillator(), low = hit === 'big';
  o.type = 'sine';
  o.frequency.setValueAtTime(low ? 128 : 235, when);
  o.frequency.exponentialRampToValueAtTime(low ? 54 : 150, when + (low ? 0.16 : 0.07));
  o.connect(fade(a, when, gain * (low ? 0.3 : 0.09), 0.004, low ? 0.5 : 0.2)).connect(out);
  o.start(when);
  o.stop(when + 0.6);
}

/** A bamboo flute: a breath, then the note, that starts to waver as it goes on. */
function blow(a: Ctx, out: AudioNode, freq: number, when: number, dur: number) {
  const o = a.createOscillator(), over = a.createOscillator(), waver = a.createOscillator(), depth = a.createGain(), g = a.createGain(), soft = a.createGain();
  o.type = over.type = 'sine';
  o.frequency.setValueAtTime(freq * 0.965, when);
  o.frequency.exponentialRampToValueAtTime(freq, when + 0.14);
  over.frequency.value = freq * 2;
  waver.frequency.value = 4.8;
  depth.gain.setValueAtTime(0, when);
  depth.gain.linearRampToValueAtTime(freq * 0.011, when + dur * 0.7);
  waver.connect(depth);
  depth.connect(o.frequency);
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(0.052, when + 0.16);
  g.gain.setValueAtTime(0.052, when + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, when + dur);
  soft.gain.value = 0.12;
  o.connect(g);
  over.connect(soft).connect(g);
  const breath = hiss(a), f = a.createBiquadFilter(), puff = fade(a, when, 0.035, 0.05, 0.4);
  f.type = 'bandpass';
  f.frequency.value = freq * 2;
  f.Q.value = 2.5;
  breath.connect(f).connect(puff).connect(out);
  g.connect(out);
  for (const n of [o, over, waver]) {
    n.start(when);
    n.stop(when + dur + 0.05);
  }
  breath.start(when, freq % 1);
  breath.stop(when + 0.45);
}

/** The players: they write the bars ahead of time on their layers, and the layers rise and fall by themselves. */
export class Band {
  private sung = '';
  private readonly rhythm: GainNode;
  private readonly air: GainNode;
  private readonly tint: BiquadFilterNode;
  private readonly always: AudioScheduledSourceNode[] = [];
  private step = 0;
  private next: number;

  constructor(private readonly a: Ctx, private readonly out: AudioNode) {
    this.next = a.currentTime + 0.04;
    this.rhythm = a.createGain();
    this.air = a.createGain();
    this.tint = a.createBiquadFilter();
    this.rhythm.gain.value = this.air.gain.value = 0;
    this.rhythm.connect(out);
    this.air.connect(out);
    this.tint.type = 'lowpass';
    this.tint.frequency.value = 600;
    this.tint.connect(out);
    for (const [freq, gain] of [[146.83, 0.016], [220, 0.016], [293.66, 0.005]] as const) this.hold(freq, gain, this.tint);
    // Up in the air: the drone opens an octave above, and the wind passes.
    for (const [freq, gain] of [[440.6, 0.012], [587, 0.009], [588.6, 0.009]] as const) this.hold(freq, gain, this.air);
    const wind = hiss(a), f = a.createBiquadFilter(), g = a.createGain(), sway = a.createOscillator(), by = a.createGain();
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 0.9;
    g.gain.value = 0.045;
    sway.frequency.value = 0.13;
    by.gain.value = 320;
    sway.connect(by).connect(f.frequency);
    wind.connect(f).connect(g).connect(this.air);
    wind.start();
    sway.start();
    this.always.push(wind, sway);
  }
  private hold(freq: number, gain: number, to: AudioNode) {
    const o = this.a.createOscillator(), g = this.a.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g).connect(to);
    o.start();
    this.always.push(o);
  }

  /** Writes the steps that start before `until`. */
  write(until: number, pace: Pace, mood: Mood) {
    const { a } = this, now = a.currentTime;
    // The page slept: go on from here, without playing all at once what was missed.
    if (this.next < now) {
      const lost = Math.ceil((now + 0.05 - this.next) / STEP_S);
      this.step += lost;
      this.next += lost * STEP_S;
    }
    const time = hourOf(mood.hour);
    if (this.sung !== pace + time) {
      this.sung = pace + time;
      const drumming = pace === 'walk' ? 0.55 : pace === 'run' ? 1 : 0;
      this.rhythm.gain.setTargetAtTime(drumming, now, drumming ? 0.25 : 0.7);
      this.air.gain.setTargetAtTime(pace === 'fly' ? 1 : 0, now, pace === 'fly' ? 0.5 : 0.9);
      this.tint.frequency.setTargetAtTime(time === 'day' ? 900 : time === 'night' ? 260 : 500, now, 3);
    }
    const bell = mood.season === 'yuki' || time === 'night';
    const bright = time === 'day' ? 2700 : time === 'dawn' ? 3000 : time === 'dusk' ? 1500 : 1800;
    while (this.next < until) {
      const bar = Math.floor(this.step / STEPS), at = this.step % STEPS, when = this.next;
      const here = (n: { at: number }) => Math.floor(n.at) === at;
      const by = (n: { at: number }) => when + (n.at - at) * STEP_S;
      for (const n of melody(bar, mood)) if (here(n)) pluck(a, this.out, n, by(n), bell, bright);
      for (const n of drums(bar, pace)) if (here(n)) drum(a, this.rhythm, n.hit, n.gain, by(n));
      // The bass runs with the drums.
      if (pace === 'run' && [0, 3, 6, 8, 11, 14].includes(at)) pluck(a, this.rhythm, { at, freq: pitch(mood.season, at === 11 ? 3 : at === 14 ? 4 : 0, -2), gain: 0.11, pan: 0 }, when, false, 900);
      if (pace === 'fly') for (const n of flute(bar, mood.season)) if (here(n)) blow(a, this.air, n.freq, by(n), n.steps * STEP_S);
      this.step += 1;
      this.next += STEP_S;
    }
  }
  stop(at: number) {
    this.always.forEach((o) => o.stop(at));
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let band: Band | null = null;
let timer: ReturnType<typeof setInterval> | undefined;

/** Background tabs wake up once a second: they write further ahead. */
const tick = () => {
  // Nobody walks any more, or the island is covered by something else.
  if (performance.now() - asked > 3000) pace = 'still';
  band?.write(ctx!.currentTime + (document.hidden ? 2.4 : 0.45), pace, mood);
};

export function startAmbient(): void {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.3);
  master.connect(ctx.destination);
  band = new Band(ctx, master);
  tick();
  timer = setInterval(tick, 150);
}

export function stopAmbient(): void {
  clearInterval(timer);
  if (!ctx || !master) return;
  const closing = ctx;
  const now = closing.currentTime;
  const end = now + 0.16;
  master.gain.cancelAndHoldAtTime(now);
  master.gain.linearRampToValueAtTime(0, end);
  band?.stop(end);
  band = null;
  ctx = null;
  master = null;
  setTimeout(() => void closing.close(), 200);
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
