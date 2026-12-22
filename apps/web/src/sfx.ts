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

/** A small toggle button for the effects (not the music). */
export function sfxLabel(on: boolean): string {
  return on ? '🔔' : '🔕';
}
