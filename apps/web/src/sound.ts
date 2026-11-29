/**
 * Ambient music made in the browser with WebAudio: soft pentatonic plucks over
 * a gentle pad. No audio files, nothing downloaded. Off by default.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let pad: OscillatorNode[] = [];

// Short phrases in D, with space for the notes to ring.
const PHRASES = [
  [293.66, 440, 392, 293.66],
  [392, 466.16, 440, 392],
  [440, 587.33, 466.16, 440],
  [466.16, 392, 311.13, 293.66],
];
const BEATS = [0, 0.46, 1.12, 1.88];
let phraseIndex = 0;

function pluck(freq: number, when: number, gain: number, pan: number) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  const stereo = ctx.createStereoPanner();
  stereo.pan.value = pan;
  o.type = 'triangle';
  o.frequency.value = freq;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(2400, when);
  f.frequency.exponentialRampToValueAtTime(650, when + 0.75);
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(gain, when + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 2.2);
  o.connect(f).connect(g).connect(stereo).connect(master);
  o.start(when);
  o.stop(when + 2.4);
}

function schedule() {
  if (!ctx) return;
  const phrase = PHRASES[phraseIndex]!;
  phraseIndex = (phraseIndex + 1) % PHRASES.length;
  const now = ctx.currentTime + 0.04;
  phrase.forEach((note, i) => {
    pluck(note, now + BEATS[i]!, i === 0 ? 0.1 : 0.075, i % 2 === 0 ? -0.24 : 0.24);
    if (i === 2) pluck(note * 2, now + BEATS[i]! + 0.24, 0.018, -0.4);
  });
  timer = setTimeout(schedule, 4700);
}

export function startAmbient(): void {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.3);
  master.connect(ctx.destination);
  const padGain = ctx.createGain();
  padGain.gain.value = 0.016;
  padGain.connect(master);
  pad = [146.83, 220.0].map((f) => {
    const o = ctx!.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.connect(padGain);
    o.start();
    return o;
  });
  phraseIndex = 0;
  schedule();
}

export function stopAmbient(): void {
  clearTimeout(timer);
  if (!ctx || !master) return;
  const closing = ctx;
  const now = closing.currentTime;
  const end = now + 0.16;
  master.gain.cancelAndHoldAtTime(now);
  master.gain.linearRampToValueAtTime(0, end);
  pad.forEach((o) => o.stop(end));
  pad = [];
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
