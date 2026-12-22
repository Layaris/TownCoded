import { audio, sfxOn } from './sfx';

/**
 * The voice of each pet, made in the browser like every other sound. A throat is a buzzing string sung through two
 * narrow filters (the shape of the mouth): moving them over time is what turns a buzz into a meow or a bark.
 */
type Ctx = BaseAudioContext;
/** Values along a sound: moment from 0 to 1, and frequency. */
type Curve = readonly (readonly [number, number])[];

const follow = (p: AudioParam, at: number, dur: number, curve: Curve, k = 1) => {
  p.setValueAtTime(curve[0]![1] * k, at);
  for (const [t, f] of curve.slice(1)) p.exponentialRampToValueAtTime(f * k, at + dur * t);
};
interface Throat {
  pitch: Curve;
  /** The first resonance of the mouth; the second is `wide` times higher. */
  mouth: Curve;
  wide?: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  /** Trembling: times a second, and how deep from 0 to 1. */
  shake?: readonly [number, number];
  /** Share of breath in the voice. */
  air?: number;
  soft?: number;
}
function sing(a: Ctx, out: AudioNode, at: number, { pitch, mouth, wide = 2.3, dur, gain, type = 'sawtooth', shake, air = 0, soft = 0.18 }: Throat) {
  const env = a.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(gain, at + dur * soft);
  env.gain.setValueAtTime(gain, at + dur * 0.6);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  env.connect(out);
  const throat = [1, wide].map((k, i) => {
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = i ? 7 : 4;
    follow(f.frequency, at, dur, mouth, k);
    const g = a.createGain();
    g.gain.value = i ? 0.9 : 2;
    f.connect(g).connect(env);
    return f;
  });
  const o = a.createOscillator();
  o.type = type;
  follow(o.frequency, at, dur, pitch);
  const voice = a.createGain();
  voice.gain.value = 1 - air;
  if (shake) {
    const lfo = a.createOscillator(), deep = a.createGain();
    lfo.frequency.value = shake[0];
    deep.gain.value = shake[1] * 0.5;
    voice.gain.value = (1 - air) * (1 - shake[1] * 0.5);
    lfo.connect(deep).connect(voice.gain);
    lfo.start(at);
    lfo.stop(at + dur + 0.05);
  }
  o.connect(voice);
  throat.forEach((f) => voice.connect(f));
  o.start(at);
  o.stop(at + dur + 0.05);
  if (air) hiss(a, throat, at, dur, air * 0.9);
}
let breath: { at: number; buffer: AudioBuffer } | null = null;
function hiss(a: Ctx, to: AudioNode[], at: number, dur: number, gain: number) {
  if (breath?.at !== a.sampleRate) {
    const buffer = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    breath = { at: a.sampleRate, buffer };
  }
  const n = a.createBufferSource(), g = a.createGain();
  n.buffer = breath.buffer;
  n.loop = true;
  g.gain.value = gain;
  n.connect(g);
  to.forEach((x) => g.connect(x));
  n.start(at);
  n.stop(at + dur + 0.05);
}
/** A pure whistle, a bell, a drum: one sine that slides. */
function whistle(a: Ctx, out: AudioNode, at: number, dur: number, gain: number, pitch: Curve, soft = 0.1, type: OscillatorType = 'sine') {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  follow(o.frequency, at, dur, pitch);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + dur * soft);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.05);
}

type Voice = (a: Ctx, out: AudioNode, t: number) => void;
const meow: Voice = (a, out, t) => sing(a, out, t, { dur: 0.62, gain: 0.34, pitch: [[0, 430], [0.25, 690], [0.55, 640], [1, 400]], mouth: [[0, 480], [0.22, 1150], [0.5, 1250], [1, 520]], soft: 0.25, air: 0.06 });
const bark: Voice = (a, out, t) => [0, 0.21].forEach((d, i) => sing(a, out, t + d, { dur: 0.15, gain: 0.55, pitch: [[0, 330], [0.3, 560 - i * 40], [1, 230]], mouth: [[0, 620], [0.35, 1150], [1, 560]], wide: 1.9, soft: 0.08, air: 0.22 }));
/** A fox says "kon". */
const kon = (high: number, air: number): Voice => (a, out, t) => [0, 0.27].forEach((d, i) => sing(a, out, t + d, { dur: 0.19, gain: 0.46, pitch: [[0, 520 * high], [0.2, 860 * high], [0.6, 760 * high], [1, 560 * high]], mouth: [[0, 950], [0.4, 640], [1, 380]], wide: 2.7, soft: 0.06 + i * 0.05, air }));
/** A tanuki drums on its belly, then chuckles. */
const pon = (bells: boolean): Voice => (a, out, t) => {
  [0, 0.2, 0.32].forEach((d, i) => {
    whistle(a, out, t + d, 0.24, 0.5, [[0, i ? 235 : 190], [0.35, i ? 150 : 118], [1, 88]], 0.02);
    whistle(a, out, t + d, 0.05, 0.14, [[0, 620], [1, 240]], 0.05, 'triangle');
    if (bells) whistle(a, out, t + d + 0.02, 0.8, 0.06, [[0, 1760 + i * 330], [1, 1755 + i * 330]], 0.01);
  });
  [0.56, 0.68].forEach((d) => sing(a, out, t + d, { dur: 0.1, gain: 0.3, pitch: [[0, 300], [0.4, 390], [1, 260]], mouth: [[0, 520], [0.5, 820], [1, 480]], air: 0.12 }));
};
const roar: Voice = (a, out, t) => {
  sing(a, out, t, { dur: 0.72, gain: 0.5, pitch: [[0, 150], [0.3, 255], [0.6, 215], [1, 95]], mouth: [[0, 380], [0.35, 880], [1, 330]], wide: 2.1, shake: [31, 0.7], air: 0.2 });
  // A puff of fire at the end.
  sing(a, out, t + 0.62, { dur: 0.42, gain: 0.3, pitch: [[0, 60], [1, 50]], mouth: [[0, 900], [0.3, 1900], [1, 500]], air: 0.95, soft: 0.1 });
};
const crane: Voice = (a, out, t) => [0, 0.36].forEach((d, i) => sing(a, out, t + d, { dur: 0.32, gain: 0.36, pitch: [[0, 560], [0.3, 760 + i * 40], [1, 640]], mouth: [[0, 900], [0.5, 1350], [1, 1050]], wide: 1.8, shake: [27, 0.9], soft: 0.12 }));
/** The first song of spring: a long note that grows, then "hokekyo". */
const uguisu: Voice = (a, out, t) => {
  whistle(a, out, t, 0.78, 0.13, [[0, 1480], [0.9, 1500], [1, 1490]], 0.85);
  whistle(a, out, t + 0.82, 0.11, 0.2, [[0, 1900], [1, 2900]], 0.2);
  whistle(a, out, t + 0.94, 0.13, 0.22, [[0, 3300], [0.5, 3650], [1, 2500]], 0.15);
  whistle(a, out, t + 1.08, 0.3, 0.19, [[0, 2250], [0.25, 2950], [1, 2050]], 0.12);
};
const twitter: Voice = (a, out, t) => [0, 0.11, 0.2, 0.33, 0.41].forEach((d, i) => sing(a, out, t + d, { dur: 0.085, gain: 0.34, type: 'triangle', pitch: [[0, 780 + (i % 2) * 120], [0.5, 1240 + (i % 3) * 90], [1, 900]], mouth: [[0, 900], [0.5, 1500], [1, 1000]], wide: 1.7, air: 0.1 }));
/** Rabbits hardly speak: small nose sounds, and a foot on the ground. */
const rabbit = (last: Voice): Voice => (a, out, t) => {
  [0, 0.13].forEach((d) => sing(a, out, t + d, { dur: 0.09, gain: 0.32, type: 'triangle', pitch: [[0, 640], [0.4, 900], [1, 700]], mouth: [[0, 700], [0.5, 1050], [1, 760]], air: 0.25 }));
  last(a, out, t + 0.3);
};
const petals: Voice = (a, out, t) => [2093, 2637, 3136].forEach((f, i) => whistle(a, out, t + i * 0.06, 0.4, 0.05, [[0, f], [1, f]], 0.02));
/** On the moon it pounds rice for the mochi. */
const mochi: Voice = (a, out, t) => [0, 0.19].forEach((d) => {
  whistle(a, out, t + d, 0.15, 0.4, [[0, 170], [1, 70]], 0.03);
  whistle(a, out, t + d, 0.9, 0.05, [[0, 1318], [1, 1316]], 0.01);
});

const VOICES: Record<string, Voice> = {
  neko: meow, shiba: bark, kitsune: kon(1, 0.05), ltd_snow_fox: kon(1.28, 0.25), tanuki: pon(false), ltd_silver_tanuki: pon(true), baby_dragon: roar,
  ltd_lucky_crane: crane, ltd_uguisu: uguisu, red_panda: twitter, ltd_sakura_rabbit: rabbit(petals), moon_rabbit: rabbit(mochi),
};
export const hasVoice = (id: string) => id in VOICES;
/** For the sounds that must be rendered elsewhere than in the speakers. */
export const petVoiceOn = (a: Ctx, out: AudioNode, id: string, at: number) => VOICES[id]?.(a, out, at);

let last = 0;
/** What this pet says. `near`: from 0 far away to 1. `young`: small ones have a higher voice. Never two in the same moment. */
export function petVoice(id: string, near = 1, young = false): void {
  const voice = VOICES[id];
  if (!voice || near < 0.06 || !sfxOn() || performance.now() - last < 250) return;
  const a = audio();
  if (!a) return;
  last = performance.now();
  const out = a.createGain();
  out.gain.value = 0.5 * near * near * (young ? 0.8 : 1);
  out.connect(a.destination);
  voice(a, out, a.currentTime + 0.01);
  setTimeout(() => out.disconnect(), 3000);
}
/** Seconds until a pet that nobody touches speaks again. */
export const nextCall = () => 14 + Math.random() * 26;
