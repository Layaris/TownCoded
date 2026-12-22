import { useEffect, useState } from 'react';

/**
 * Sound effects made in the browser with WebAudio (no files, nothing downloaded), separate from the ambient music.
 * On by default; browsers only let them play after the visitor has touched the page.
 */
export type Sfx = 'cast' | 'bite' | 'catch' | 'rare' | 'escape' | 'plant' | 'harvest' | 'levelup' | 'mission' | 'firework' | 'lantern';

const KEY = 'tc_sfx';
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

export function sfxOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

function setSfx(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* not remembered */
  }
  window.dispatchEvent(new Event('tc:sfx'));
}

/** [on, toggle], kept in sync across every button that shows it. */
export function useSfx(): [boolean, () => void] {
  const [on, setOn] = useState(sfxOn);
  useEffect(() => {
    const sync = () => setOn(sfxOn());
    window.addEventListener('tc:sfx', sync);
    return () => window.removeEventListener('tc:sfx', sync);
  }, []);
  return [
    on,
    () => {
      setSfx(!on);
      if (!on) play('mission');
    },
  ];
}

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(a: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'triangle', slideTo?: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function noise(a: AudioContext, at: number, dur: number, gain: number, from: number, to: number) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
  src.stop(at + dur + 0.05);
}

// Notes of a soft Japanese-flavoured scale.
const N = { d4: 293.66, g4: 392, a4: 440, d5: 587.33, g5: 783.99, a5: 880, d6: 1174.66 };

export function play(name: Sfx): void {
  if (!sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  switch (name) {
    case 'cast':
      noise(a, t, 0.35, 0.25, 600, 3000);
      tone(a, 520, t + 0.38, 0.12, 0.12, 'sine', 260);
      break;
    case 'bite':
      tone(a, N.g5, t, 0.13, 0.15, 'sine', N.a5);
      tone(a, N.d6, t + 0.09, 0.17, 0.11);
      break;
    case 'catch':
      noise(a, t, 0.25, 0.3, 2500, 500);
      [N.d5, N.g5, N.a5].forEach((f, i) => tone(a, f, t + 0.15 + i * 0.09, 0.35, 0.14));
      break;
    case 'rare':
      noise(a, t, 0.3, 0.3, 2500, 500);
      [N.d5, N.g5, N.a5, N.d6, N.a5, N.d6].forEach((f, i) => tone(a, f, t + 0.15 + i * 0.08, 0.5, 0.13));
      break;
    case 'escape':
      tone(a, 440, t, 0.18, 0.14, 'triangle');
      tone(a, 330, t + 0.16, 0.3, 0.14, 'triangle');
      noise(a, t, 0.2, 0.12, 1500, 400);
      break;
    case 'plant':
      tone(a, 140, t, 0.18, 0.3, 'sine', 70);
      noise(a, t, 0.15, 0.15, 800, 300);
      break;
    case 'harvest':
      tone(a, 600, t, 0.06, 0.2, 'sine', 900);
      [N.g4, N.d5, N.g5].forEach((f, i) => tone(a, f, t + 0.08 + i * 0.08, 0.3, 0.12));
      break;
    case 'levelup':
      [N.d4, N.g4, N.a4, N.d5, N.g5, N.d6].forEach((f, i) => tone(a, f, t + i * 0.07, 0.4, 0.12));
      break;
    case 'mission':
      tone(a, N.a5, t, 0.6, 0.12, 'sine');
      tone(a, N.d6, t + 0.12, 0.8, 0.1, 'sine');
      break;
    case 'firework':
      tone(a, 90, t, 0.25, 0.25, 'sine', 40);
      noise(a, t + 0.02, 0.6, 0.18, 4000, 800);
      break;
    case 'lantern':
      noise(a, t, 0.8, 0.08, 300, 950);
      tone(a, N.d5, t + 0.19, 0.85, 0.075, 'sine');
      tone(a, N.a5, t + 0.36, 1.2, 0.055, 'sine');
      break;
  }
}

/**
 * Feet of a walking spirit: soft grass or a wooden sandal on stone. Every step is a little different, and `near`
 * (0 to 1) makes the spirits far away quieter.
 */
export function footfall(kind: 'step' | 'jump' | 'land' | 'slide' | 'flap', stone: boolean, near = 1): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const vary = 0.88 + Math.random() * 0.24;
  if (kind === 'jump') {
    noise(a, t, 0.16, 0.1 * near, 500, 1700);
    tone(a, 250 * vary, t, 0.17, 0.08 * near, 'sine', 520);
  } else if (kind === 'land') {
    tone(a, (stone ? 190 : 120) * vary, t, 0.13, 0.2 * near, 'sine', stone ? 95 : 55);
    noise(a, t, 0.14, 0.15 * near, stone ? 1900 : 900, 260);
  } else if (kind === 'flap') {
    noise(a, t, 0.26, 0.16 * near, 700, 2600);
    noise(a, t + 0.09, 0.22, 0.09 * near, 1900, 500);
  } else if (kind === 'slide') {
    noise(a, t, 0.42, 0.17 * near, stone ? 2600 : 1500, 320);
    tone(a, 190 * vary, t, 0.3, 0.05 * near, 'sine', 80);
  } else if (stone) {
    tone(a, 410 * vary, t, 0.05, 0.05 * near, 'triangle', 260);
    noise(a, t, 0.045, 0.08 * near, 2300 * vary, 1200);
  } else {
    noise(a, t, 0.085, 0.09 * near, 1150 * vary, 420);
    tone(a, 105 * vary, t, 0.06, 0.05 * near, 'sine', 62);
  }
}

/** The sounds of a duel, made on the spot like all the others. */
export function fightSound(kind: 'swing' | 'kick' | 'hit' | 'smash' | 'block' | 'parry' | 'break' | 'charge' | 'strike' | 'special' | 'fall' | 'ko' | 'gong', near = 1): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.92 + Math.random() * 0.16;
  switch (kind) {
    case 'swing':
      return noise(a, t, 0.13, 0.16 * near, 900 * v, 3200);
    case 'kick':
      noise(a, t, 0.24, 0.2 * near, 600, 2600 * v);
      return tone(a, 210 * v, t, 0.2, 0.06 * near, 'sine', 420);
    case 'hit':
      tone(a, 170 * v, t, 0.11, 0.26 * near, 'triangle', 70);
      return noise(a, t, 0.08, 0.26 * near, 2400 * v, 700);
    case 'smash':
      tone(a, 120 * v, t, 0.34, 0.34 * near, 'sine', 38);
      noise(a, t, 0.3, 0.32 * near, 2600, 180);
      return tone(a, 880 * v, t, 0.08, 0.07 * near, 'square', 220);
    case 'block':
      tone(a, 640 * v, t, 0.12, 0.13 * near, 'triangle', 480);
      return noise(a, t, 0.07, 0.16 * near, 1500, 900);
    case 'parry':
      tone(a, 1568, t, 0.5, 0.16 * near, 'sine');
      tone(a, 2349, t + 0.03, 0.6, 0.1 * near, 'sine');
      return noise(a, t, 0.12, 0.2 * near, 5200, 2600);
    case 'break':
      noise(a, t, 0.4, 0.3 * near, 3800, 420);
      return tone(a, 300, t, 0.3, 0.16 * near, 'sawtooth', 70);
    case 'charge':
      return tone(a, 130, t, 0.95, 0.09 * near, 'triangle', 520);
    case 'strike':
      noise(a, t, 0.34, 0.3 * near, 400, 2400);
      return tone(a, 90, t + 0.1, 0.36, 0.26 * near, 'sine', 42);
    case 'special':
      tone(a, 98, t, 0.72, 0.15 * near, 'sawtooth', 392);
      tone(a, 587, t, 0.62, 0.08 * near, 'sine', 1175);
      noise(a, t + 0.1, 0.6, 0.16 * near, 300, 4200);
      tone(a, 74, t + 0.7, 0.95, 0.4 * near, 'sine', 30);
      return noise(a, t + 0.7, 0.8, 0.36 * near, 3000, 120);
    case 'fall':
      tone(a, 880, t, 1.25, 0.12 * near, 'sine', 110);
      tone(a, 60, t + 0.12, 1, 0.34 * near, 'sine', 28);
      return noise(a, t + 0.12, 1, 0.26 * near, 2200, 160);
    case 'ko':
    case 'gong':
      tone(a, 147, t, 1.9, 0.2 * near, 'sine', 139);
      tone(a, 221, t, 1.4, 0.09 * near, 'triangle', 208);
      return noise(a, t, 0.18, 0.12 * near, 1800, 400);
  }
}

/** The sounds of the games on foot. */
export function isleSound(kind: 'toss' | 'splat' | 'tag' | 'found' | 'wrong' | 'veil' | 'spook' | 'hint' | 'move', near = 1): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.92 + Math.random() * 0.16;
  switch (kind) {
    case 'toss':
      return noise(a, t, 0.2, 0.15 * near, 700 * v, 2600);
    case 'splat':
      tone(a, 190 * v, t, 0.12, 0.2 * near, 'sine', 80);
      return noise(a, t, 0.22, 0.24 * near, 1800 * v, 500);
    case 'tag':
      tone(a, 740, t, 0.1, 0.16 * near, 'triangle', 988);
      return tone(a, 1175, t + 0.09, 0.3, 0.14 * near, 'triangle');
    case 'found':
      [N.g5, N.a5, N.d6].forEach((f, i) => tone(a, f, t + i * 0.07, 0.35, 0.13 * near));
      return noise(a, t, 0.18, 0.12 * near, 1200, 3400);
    case 'wrong':
      tone(a, 220, t, 0.22, 0.14 * near, 'triangle', 165);
      return tone(a, 165, t + 0.2, 0.34, 0.14 * near, 'triangle', 110);
    case 'veil':
      noise(a, t, 0.6, 0.12 * near, 900, 5200);
      return [N.d6, N.a5 * 2, N.d6 * 2].forEach((f, i) => tone(a, f, t + i * 0.06, 0.5, 0.07 * near, 'sine'));
    case 'spook':
      tone(a, 392, t, 1.1, 0.11 * near, 'sine', 587);
      return tone(a, 396, t + 0.7, 1.3, 0.1 * near, 'sine', 262);
    case 'hint':
      return tone(a, N.d6 * 1.5, t, 0.25, 0.05 * near, 'sine');
    case 'move':
      tone(a, 70, t, 0.8, 0.2 * near, 'sine', 48);
      return noise(a, t, 0.8, 0.12 * near, 300, 900);
  }
}

/** A small toggle button for the effects (not the music). */
export function sfxLabel(on: boolean): string {
  return on ? '🔔' : '🔕';
}
