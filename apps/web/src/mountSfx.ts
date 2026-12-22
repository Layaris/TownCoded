import type { MountKind } from '@towncoded/shared';
import { noise, stageFor, tone } from './sfx';

/**
 * The voices of the mounts, one for each animal, made on the spot like every other sound. `call` when somebody gets on,
 * `act` when it does what only it can do, `wing` for each beat of a flyer.
 */
export type MountSay = 'call' | 'act' | 'wing';

interface Throat {
  dur: number;
  /** Pitch at the start, at the loudest moment and at the end. */
  pitch: [number, number, number];
  /** Where the loudest moment is, from 0 to 1. */
  peak?: number;
  /** The mouth: what it lets through. */
  mouth: number[];
  /** Growl: times a second the voice breaks, and how much. */
  rough?: number;
  deep?: number;
  breath?: number;
  gain: number;
}

let hiss: AudioBuffer | null = null;
let bent: Float32Array<ArrayBuffer> | null = null;

/** A voice: two rough strings and some breath, through a mouth. */
function throat(a: BaseAudioContext, at: number, { dur, pitch, peak = 0.3, mouth, rough = 0, deep = 0.6, breath = 0.3, gain }: Throat) {
  if (!hiss || hiss.sampleRate !== a.sampleRate) {
    hiss = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (!bent) {
    bent = new Float32Array(257);
    for (let i = 0; i < 257; i++) bent[i] = Math.tanh(((i - 128) / 128) * 3);
  }
  const top = at + dur * peak, end = at + dur;
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(gain, top);
  out.gain.setValueAtTime(gain, top + dur * 0.12);
  out.gain.exponentialRampToValueAtTime(0.0001, end);
  out.connect(a.destination);
  const lips = mouth.map((f, i) => {
    const b = a.createBiquadFilter();
    b.type = 'bandpass';
    b.Q.value = 2.2;
    // It opens, then it closes.
    b.frequency.setValueAtTime(f * 0.7, at);
    b.frequency.linearRampToValueAtTime(f, top);
    b.frequency.linearRampToValueAtTime(f * 0.6, end);
    const g = a.createGain();
    g.gain.value = 1.5 / (i + 1);
    b.connect(g).connect(out);
    return b;
  });
  const chest = a.createBiquadFilter();
  chest.type = 'lowpass';
  chest.frequency.value = mouth[0]!;
  chest.connect(out);
  const body = a.createGain();
  const shape = a.createWaveShaper();
  shape.curve = bent;
  body.connect(shape);
  for (const l of [...lips, chest]) shape.connect(l);
  for (const [times, level] of [[1, 0.5], [0.503, 0.42], [1.012, 0.3]] as const) {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(pitch[0] * times, at);
    o.frequency.exponentialRampToValueAtTime(pitch[1] * times, top);
    o.frequency.exponentialRampToValueAtTime(pitch[2] * times, end);
    const g = a.createGain();
    g.gain.value = level;
    o.connect(g).connect(body);
    o.start(at);
    o.stop(end + 0.05);
  }
  const air = a.createBufferSource();
  air.buffer = hiss;
  air.loop = true;
  const wind = a.createGain();
  wind.gain.value = breath;
  air.connect(wind);
  for (const l of lips) wind.connect(l);
  air.start(at, Math.random() * 0.5);
  air.stop(end + 0.05);
  if (rough) {
    const beat = a.createOscillator();
    beat.type = 'sawtooth';
    beat.frequency.setValueAtTime(rough * 1.25, at);
    beat.frequency.linearRampToValueAtTime(rough * 0.7, end);
    const g = a.createGain();
    g.gain.value = deep * 0.5;
    body.gain.value = 1 - deep * 0.5;
    beat.connect(g).connect(body.gain);
    beat.start(at);
    beat.stop(end + 0.05);
  }
}

/** One voice on any stage: the page, or a recording for a test. `young` is a cub: higher and shorter. */
export function mountVoice(a: BaseAudioContext, kind: MountKind, say: MountSay, t: number, near = 1, young = false): void {
  const v = (0.95 + Math.random() * 0.1) * (young ? 1.75 : 1);
  const d = young ? 0.55 : 1;
  const call = say === 'call';
  const high = (p: [number, number, number]) => p.map((f) => f * v) as [number, number, number];
  const open = (m: number[]) => m.map((f) => f * (young ? 1.45 : 1));
  if (say === 'wing') {
    // A dragon beats the air, a koi only brushes it.
    if (kind === 'koi_sky') return noise(a, t, 0.5, 0.05 * near, 500, 1500);
    noise(a, t, 0.42, 0.22 * near, 260, 900);
    return tone(a, 74, t, 0.3, 0.12 * near, 'sine', 42);
  }
  switch (kind) {
    case 'fox_celestial': {
      // Two clear yelps, and bells behind them: it is a spirit, after all.
      const n = call ? 2 : 1;
      for (let i = 0; i < n; i++) throat(a, t + i * 0.2, { dur: 0.17 * (i ? 1.5 : 1), pitch: high([520, 940 + i * 120, 430]), peak: 0.25, mouth: open([1250, 2700]), breath: 0.22, gain: 0.24 * near });
      const at = t + (call ? 0.34 : 0.1);
      for (const [i, f] of [1174.66, 1567.98, 2349.32].entries()) tone(a, f, at + i * 0.07, 0.7, 0.028 * near, 'sine');
      return;
    }
    case 'tiger_royal':
      // From the chest up, wide open, and down again.
      throat(a, t, { dur: (call ? 1.25 : 0.62) * d, pitch: high(call ? [82, 168, 74] : [120, 190, 96]), peak: 0.32, mouth: open([480, 1150, 2300]), rough: 31 * v, deep: 0.75, breath: 0.6, gain: 0.34 * near });
      if (call) throat(a, t + 1.12 * d, { dur: 0.42 * d, pitch: high([88, 96, 60]), peak: 0.2, mouth: open([330, 800]), rough: 26 * v, deep: 0.9, breath: 0.5, gain: 0.16 * near });
      return;
    case 'lion_snow': {
      // The longest one: a roar that rolls away over the snow, then the short ones, lower and lower.
      throat(a, t, { dur: (call ? 1.7 : 0.7) * d, pitch: high(call ? [66, 132, 58] : [90, 128, 70]), peak: 0.38, mouth: open([360, 760, 1900]), rough: 23 * v, deep: 0.7, breath: 0.45, gain: 0.38 * near });
      if (call) for (let i = 0; i < 3; i++) throat(a, t + (1.5 + i * 0.38) * d, { dur: 0.34 * d, pitch: high([84 - i * 8, 98 - i * 9, 56 - i * 4]), peak: 0.3, mouth: open([300, 640]), rough: 21 * v, deep: 0.8, breath: 0.4, gain: (0.2 - i * 0.05) * near });
      // Its breath freezes.
      noise(a, t + 0.35 * d, call ? 1.6 : 0.6, 0.035 * near, 5200, 8200);
      return;
    }
    case 'dragon_sky':
      // Thunder below, a cry above.
      throat(a, t, { dur: (call ? 2 : 1) * d, pitch: high([46, 78, 34]), peak: 0.35, mouth: open([210, 560, 1300]), rough: 17 * v, deep: 0.6, breath: 0.75, gain: 0.42 * near });
      throat(a, t + 0.18 * d, { dur: (call ? 1.35 : 0.7) * d, pitch: high([260, 610, 190]), peak: 0.3, mouth: open([900, 2100, 3600]), rough: 43 * v, deep: 0.5, breath: 0.3, gain: 0.13 * near });
      tone(a, 52, t, (call ? 1.6 : 0.8) * d, 0.2 * near, 'sine', 30);
      return;
    case 'koi_sky': {
      // It does not shout: drops of water, and a song like that of the whales.
      const n = call ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const f = (380 + Math.random() * 520) * v;
        tone(a, f, t + i * 0.085, 0.09, 0.13 * near, 'sine', f * 2.1);
      }
      const at = t + n * 0.06;
      tone(a, 392 * v, at, call ? 1.3 : 0.6, 0.16 * near, 'sine', 587 * v);
      if (call) tone(a, 587 * v, at + 0.75, 1.3, 0.13 * near, 'sine', 330 * v);
      tone(a, 788 * v, at + 0.05, call ? 1.1 : 0.5, 0.05 * near, 'sine', 1178 * v);
    }
  }
}

export function mountSound(kind: MountKind, say: MountSay, near = 1, young = false): void {
  const a = stageFor(near);
  if (a) mountVoice(a, kind, say, a.currentTime + 0.01, near, young);
}
