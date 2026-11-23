/**
 * Ambient music made in the browser with WebAudio: soft pentatonic plucks over
 * a gentle pad. No audio files, nothing downloaded. Off by default.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let pad: OscillatorNode[] = [];

// Japanese "in" scale flavour (D, Eb, G, A, Bb) across two octaves.
const SCALE = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 783.99];

function pluck(freq: number, when: number, gain = 0.12) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  o.type = 'triangle';
  o.frequency.value = freq;
  f.type = 'lowpass';
  f.frequency.value = 2200;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(gain, when + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 2.2);
  o.connect(f).connect(g).connect(master);
  o.start(when);
  o.stop(when + 2.4);
}

function schedule() {
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < notes; i++) pluck(SCALE[Math.floor(Math.random() * SCALE.length)]!, now + i * 0.28, 0.08 + Math.random() * 0.06);
  timer = setTimeout(schedule, 1400 + Math.random() * 2600);
}

export function startAmbient(): void {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  const padGain = ctx.createGain();
  padGain.gain.value = 0.025;
  padGain.connect(master);
  pad = [146.83, 220.0].map((f) => {
    const o = ctx!.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.connect(padGain);
    o.start();
    return o;
  });
  schedule();
}

export function stopAmbient(): void {
  clearTimeout(timer);
  pad.forEach((o) => o.stop());
  pad = [];
  void ctx?.close();
  ctx = null;
  master = null;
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
