import { noise, stageFor, tone } from './sfx';

/**
 * The voice of the energy in a duel: the aura that swells while it is held, the shots, the blasts. All made here with
 * oscillators and noise, nothing recorded and nothing taken from anywhere else.
 */

/** Shortest hold and fullest sound: the pitch climbs for this long, about as much as filling the energy takes. */
const CLIMB = 2.7;
let hiss: AudioBuffer | null = null;
function windOf(a: BaseAudioContext) {
  if (hiss?.sampleRate === a.sampleRate) return hiss;
  hiss = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hiss;
}

export interface AuraVoice {
  /** The energy is full: a bright chord over the hum. */
  full(): void;
  stop(): void;
}
/** Starts the sound of an aura being gathered. It goes on until `stop`. */
export function auraVoice(near = 1): AuraVoice | null {
  const a = stageFor(near);
  if (!a) return null;
  const t = a.currentTime + 0.005;
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, t);
  // It goes on for seconds: well under the blows, which are short.
  out.gain.exponentialRampToValueAtTime(near * 0.38, t + 0.09);
  out.connect(a.destination);
  const running: AudioScheduledSourceNode[] = [];
  const run = <T extends AudioScheduledSourceNode>(n: T) => {
    n.start(t);
    running.push(n);
    return n;
  };
  /** A gain that beats `rate` times a second around `level`. */
  const beating = (level: number, depth: number, rate: number, faster: number) => {
    const g = a.createGain(), lfo = a.createOscillator(), deep = a.createGain();
    g.gain.setValueAtTime(level, t);
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(rate, t);
    lfo.frequency.linearRampToValueAtTime(faster, t + CLIMB);
    deep.gain.setValueAtTime(level * depth, t);
    run(lfo).connect(deep).connect(g.gain);
    g.connect(out);
    return g;
  };
  const wind = (kind: BiquadFilterType, from: number, to: number, q: number, into: AudioNode) => {
    const src = a.createBufferSource(), f = a.createBiquadFilter();
    src.buffer = windOf(a);
    src.loop = true;
    f.type = kind;
    f.Q.setValueAtTime(q, t);
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + CLIMB);
    run(src).connect(f).connect(into);
  };
  // Fire roaring in waves, its sparks above, and the hum of the body below.
  wind('bandpass', 420, 1250, 0.7, beating(0.5, 0.62, 10.5, 15));
  wind('bandpass', 620, 2700, 7, beating(0.5, 0.35, 10.5, 15));
  wind('highpass', 3600, 5200, 0.4, beating(0.055, 0.8, 21, 30));
  const low = a.createBiquadFilter();
  low.type = 'lowpass';
  low.Q.setValueAtTime(3.5, t);
  low.frequency.setValueAtTime(320, t);
  low.frequency.exponentialRampToValueAtTime(1900, t + CLIMB);
  low.connect(beating(0.085, 0.5, 10.5, 15));
  for (const [type, from, to] of [['sawtooth', 74, 148], ['sawtooth', 75.1, 149.6], ['square', 111, 222.4]] as const) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + CLIMB);
    run(o).connect(low);
  }
  const sub = a.createOscillator(), deep = a.createGain();
  sub.frequency.setValueAtTime(43, t);
  sub.frequency.linearRampToValueAtTime(58, t + CLIMB);
  deep.gain.setValueAtTime(0.2, t);
  run(sub).connect(deep).connect(out);
  // It lights up: a gust that opens upwards.
  noise(a, t, 0.5, 0.34 * near, 260, 3900);
  noise(a, t + 0.05, 0.75, 0.2 * near, 1800, 500);
  tone(a, 62, t, 0.55, 0.24 * near, 'sine', 210);
  let over = false;
  return {
    full() {
      if (over) return;
      const n = a.currentTime + 0.005;
      noise(a, n, 0.4, 0.22 * near, 900, 6500);
      for (const [i, f] of [523, 784, 1175, 1568].entries()) tone(a, f, n + i * 0.045, 0.75 - i * 0.08, 0.085 * near, 'triangle');
    },
    stop() {
      if (over) return;
      over = true;
      const n = Math.max(t + 0.1, a.currentTime);
      out.gain.setTargetAtTime(0, n, 0.07);
      for (const r of running) r.stop(n + 0.5);
      noise(a, n, 0.26, 0.1 * near, 1500, 380);
    },
  };
}

export type EnergyNote = 'bolt' | 'gather' | 'blast' | 'burst' | 'boom' | 'clash' | 'back' | 'rush' | 'empty';
/** Everything else the energy does. */
export function energySound(kind: EnergyNote, near = 1): void {
  const a = stageFor(near);
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.94 + Math.random() * 0.12;
  switch (kind) {
    case 'bolt':
      tone(a, 1240 * v, t, 0.17, 0.15 * near, 'sawtooth', 210);
      tone(a, 620 * v, t, 0.2, 0.16 * near, 'sine', 130);
      return noise(a, t, 0.2, 0.24 * near, 3400, 700);
    case 'gather':
      tone(a, 96, t, 1.15, 0.16 * near, 'triangle', 390);
      tone(a, 192.8, t, 1.15, 0.07 * near, 'sawtooth', 786);
      for (let i = 0; i < 9; i++) tone(a, 660 * 1.09 ** i, t + 0.1 + i * 0.1 * (1 - i * 0.03), 0.09, 0.05 * near, 'sine', 880 * 1.09 ** i);
      return noise(a, t, 1.1, 0.14 * near, 300, 2900);
    case 'blast':
      // Leaves the hands with the kick of a cannon, then roars away.
      tone(a, 190, t + 0.16, 0.6, 0.42 * near, 'sine', 34);
      tone(a, 940 * v, t + 0.16, 0.5, 0.11 * near, 'sawtooth', 105);
      noise(a, t + 0.15, 0.24, 0.46 * near, 4600, 900);
      return noise(a, t + 0.22, 1.05, 0.34 * near, 1500, 260);
    case 'burst':
      tone(a, 250 * v, t, 0.17, 0.24 * near, 'triangle', 62);
      noise(a, t, 0.22, 0.3 * near, 3000, 420);
      return tone(a, 1480 * v, t, 0.07, 0.07 * near, 'square', 500);
    case 'boom':
      tone(a, 98, t, 0.95, 0.44 * near, 'sine', 25);
      tone(a, 176, t, 0.3, 0.2 * near, 'triangle', 48);
      noise(a, t, 0.16, 0.38 * near, 5200, 1100);
      noise(a, t + 0.03, 0.95, 0.34 * near, 1300, 95);
      return noise(a, t + 0.3, 0.9, 0.12 * near, 700, 160);
    case 'clash':
      tone(a, 2093, t, 0.35, 0.11 * near, 'sine', 1480);
      tone(a, 330, t, 0.3, 0.2 * near, 'sawtooth', 60);
      return noise(a, t, 0.42, 0.36 * near, 5600, 500);
    case 'back':
      tone(a, 1318, t, 0.4, 0.14 * near, 'sine', 1976);
      tone(a, 420, t + 0.02, 0.26, 0.14 * near, 'sawtooth', 1300);
      return noise(a, t, 0.3, 0.3 * near, 900, 5200);
    case 'rush':
      noise(a, t, 0.2, 0.26 * near, 420, 3600);
      return tone(a, 130, t, 0.18, 0.12 * near, 'sine', 340);
    case 'empty':
      tone(a, 210, t, 0.1, 0.08 * near, 'triangle', 150);
      return noise(a, t, 0.09, 0.06 * near, 900, 400);
  }
}
