import { useEffect, useState } from 'react';
import { type FightStyle } from '@towncoded/shared';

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

/** Where a sound made elsewhere plays: null when sounds are off, or too far to be heard. */
export const stageFor = (near = 1) => (near < 0.05 || !sfxOn() ? null : audio());

export function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function tone(a: BaseAudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'triangle', slideTo?: number) {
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

export function noise(a: BaseAudioContext, at: number, dur: number, gain: number, from: number, to: number) {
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
export function fightSound(kind: 'swing' | 'kick' | 'hit' | 'smash' | 'block' | 'parry' | 'break' | 'charge' | 'strike' | 'fall' | 'ko' | 'gong', near = 1, arm: FightStyle = 'fists'): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.92 + Math.random() * 0.16;
  if (arm !== 'fists' && weaponSound(a, arm, kind, t, v, near)) return;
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

/** A struck bell: a few tones that are not quite in tune with each other, dying at different speeds. */
function bell(a: AudioContext, freq: number, at: number, dur: number, gain: number) {
  tone(a, freq, at, dur, gain, 'sine');
  tone(a, freq * 2.76, at, dur * 0.55, gain * 0.42, 'sine');
  tone(a, freq * 5.4, at, dur * 0.24, gain * 0.2, 'sine');
}
/** A plucked string. */
const pluck = (a: AudioContext, freq: number, at: number, gain: number) => {
  tone(a, freq, at, 0.75, gain, 'triangle');
  tone(a, freq * 2, at, 0.2, gain * 0.35, 'sawtooth');
};
/** Beads knocking on each other. */
const rattle = (a: AudioContext, at: number, n: number, gap: number, gain: number) => {
  for (let i = 0; i < n; i++) tone(a, 1500 + Math.random() * 1300, at + i * gap * (0.8 + Math.random() * 0.4), 0.035, gain, 'triangle', 900);
};

/** What a weapon says instead of a bare hand. False: nothing of its own, the usual sound will do. */
function weaponSound(a: AudioContext, arm: Exclude<FightStyle, 'fists'>, kind: string, t: number, v: number, near: number): boolean {
  if (arm === 'bokken') {
    if (kind === 'swing') noise(a, t, 0.16, 0.24 * near, 420 * v, 1500);
    else if (kind === 'kick') {
      noise(a, t, 0.13, 0.22 * near, 420, 1500 * v);
      noise(a, t + 0.12, 0.2, 0.26 * near, 500, 2100 * v);
    } else if (kind === 'hit' || kind === 'smash') {
      // Hard wood: a dry knock, with a thud under the heavy ones.
      const big = kind === 'smash';
      tone(a, 760 * v, t, 0.07, 0.3 * near, 'triangle', 520);
      tone(a, 1310 * v, t, 0.045, 0.16 * near, 'square', 900);
      noise(a, t, 0.05, 0.3 * near, 3400, 1200);
      if (big) {
        tone(a, 115 * v, t, 0.36, 0.38 * near, 'sine', 36);
        tone(a, 540 * v, t + 0.06, 0.1, 0.16 * near, 'triangle', 380);
      }
    } else if (kind === 'strike') {
      noise(a, t, 0.13, 0.12 * near, 300, 700);
      noise(a, t + 0.09, 0.32, 0.38 * near, 2600, 320);
      tone(a, 85, t + 0.12, 0.4, 0.28 * near, 'sine', 36);
    } else return false;
    return true;
  }
  if (arm === 'fan') {
    if (kind === 'swing' || kind === 'kick') {
      // Silk paper flapping open, then its breath.
      const n = kind === 'kick' ? 7 : 3;
      for (let i = 0; i < n; i++) noise(a, t + i * 0.034, 0.03, 0.17 * near, 3600 * v, 5200);
      noise(a, t + 0.05, kind === 'kick' ? 0.42 : 0.2, 0.13 * near, 900, 2800 * v);
    } else if (kind === 'hit' || kind === 'smash') {
      noise(a, t, 0.045, 0.42 * near, 4600 * v, 2200);
      tone(a, 420 * v, t, 0.06, 0.16 * near, 'triangle', 230);
      if (kind === 'smash') {
        noise(a, t + 0.03, 0.55, 0.26 * near, 700, 3000);
        tone(a, 130 * v, t, 0.3, 0.28 * near, 'sine', 44);
      }
    } else if (kind === 'strike') {
      for (let i = 0; i < 4; i++) noise(a, t + i * 0.028, 0.026, 0.2 * near, 4000, 5600);
      noise(a, t + 0.06, 0.8, 0.34 * near, 260, 1700);
      noise(a, t + 0.22, 0.7, 0.2 * near, 900, 3600);
    } else return false;
    return true;
  }
  if (arm === 'spear') {
    if (kind === 'swing') noise(a, t, 0.1, 0.24 * near, 2200 * v, 6200);
    else if (kind === 'kick') {
      noise(a, t, 0.36, 0.26 * near, 380, 1900 * v);
      tone(a, 150 * v, t, 0.3, 0.08 * near, 'triangle', 330);
    } else if (kind === 'hit' || kind === 'smash') {
      // Steel.
      tone(a, 2380 * v, t, 0.32, 0.12 * near, 'sine');
      tone(a, 3710 * v, t, 0.2, 0.07 * near, 'sine');
      noise(a, t, 0.06, 0.3 * near, 5200, 1800);
      tone(a, 190 * v, t, 0.1, 0.22 * near, 'triangle', 80);
      if (kind === 'smash') tone(a, 105 * v, t, 0.36, 0.36 * near, 'sine', 36);
    } else if (kind === 'strike') {
      tone(a, 1400, t, 0.5, 0.08 * near, 'sine', 2900);
      noise(a, t + 0.06, 0.24, 0.4 * near, 900, 7000);
      tone(a, 92, t + 0.11, 0.34, 0.26 * near, 'sine', 40);
    } else return false;
    return true;
  }
  if (kind === 'swing') {
    rattle(a, t, 5, 0.022, 0.1 * near);
    noise(a, t, 0.14, 0.11 * near, 800 * v, 2400);
  } else if (kind === 'kick') {
    rattle(a, t, 12, 0.026, 0.1 * near);
    noise(a, t, 0.3, 0.15 * near, 600, 2300);
  } else if (kind === 'hit' || kind === 'smash') {
    rattle(a, t, kind === 'smash' ? 7 : 3, 0.018, 0.16 * near);
    bell(a, kind === 'smash' ? 392 : 784 * v, t, kind === 'smash' ? 1.3 : 0.45, 0.14 * near);
    tone(a, 150 * v, t, 0.14, 0.24 * near, 'triangle', 60);
  } else if (kind === 'strike') {
    bell(a, 294, t + 0.08, 1.8, 0.22 * near);
    rattle(a, t, 8, 0.03, 0.1 * near);
    noise(a, t + 0.08, 0.5, 0.18 * near, 500, 2600);
  } else return false;
  return true;
}

export type SpecialVoice = 'ofuda' | 'petals' | 'fireflies' | 'foxfire' | 'sun' | 'thunder' | 'rift' | 'dragon' | 'will';
/** The special move, a voice for every aura: it gathers for 0.7 s, then it lands. */
export function specialSound(voice: SpecialVoice, near = 1): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005, hit = t + 0.7;
  const g = near;
  /** The blow under all of them, more or less heavy. */
  const boom = (k: number, dur = 0.95) => {
    tone(a, 78, hit, dur, 0.4 * k * g, 'sine', 30);
    noise(a, hit, dur * 0.75, 0.3 * k * g, 2600, 120);
  };
  switch (voice) {
    case 'ofuda':
      // Paper seals taking off, then two wooden clappers.
      for (let i = 0; i < 11; i++) noise(a, t + i * 0.055, 0.045, (0.08 + i * 0.012) * g, 3000 + i * 220, 5600);
      tone(a, 1180, hit - 0.12, 0.09, 0.2 * g, 'triangle', 980);
      tone(a, 1180, hit, 0.14, 0.26 * g, 'triangle', 940);
      return boom(0.9);
    case 'petals':
      // A koto running up, wind through the branches.
      [293.7, 330, 440, 493.9, 587.3, 660, 880].forEach((f, i) => pluck(a, f, t + i * 0.085, 0.12 * g));
      noise(a, t, 1.7, 0.13 * g, 500, 2400);
      [1174.7, 880, 660].forEach((f, i) => pluck(a, f, hit + 0.04 + i * 0.13, 0.1 * g));
      return boom(0.55, 0.7);
    case 'fireflies':
      for (let i = 0; i < 26; i++) tone(a, [1175, 1319, 1568, 1760, 2093, 2637][i % 6]! * (i % 4 ? 1 : 1.5), t + i * 0.032 + Math.random() * 0.03, 0.16, 0.055 * g, 'sine');
      for (let i = 0; i < 14; i++) tone(a, 2637 - i * 105, hit + i * 0.045, 0.22, 0.06 * g, 'sine');
      tone(a, 392, t, 0.75, 0.07 * g, 'triangle', 1175);
      return boom(0.5, 0.7);
    case 'foxfire':
      // A fox crying far away, nine flames catching one after the other.
      tone(a, 620, t, 0.42, 0.11 * g, 'sine', 1240);
      tone(a, 1240, t + 0.4, 0.34, 0.1 * g, 'sine', 700);
      for (let i = 0; i < 9; i++) noise(a, t + 0.06 + i * 0.068, 0.12, 0.14 * g, 480 + i * 60, 1500 + i * 120);
      noise(a, hit, 1.1, 0.3 * g, 900, 260);
      tone(a, 233, hit, 0.9, 0.12 * g, 'triangle', 116);
      return boom(0.65);
    case 'sun':
      [196, 294, 392, 587].forEach((f, i) => tone(a, f, t + i * 0.12, 1.5 - i * 0.12, 0.085 * g, 'triangle', f * 1.004));
      noise(a, t + 0.15, 0.55, 0.1 * g, 2000, 7000);
      bell(a, 196, hit, 2.2, 0.26 * g);
      bell(a, 294, hit + 0.03, 1.8, 0.14 * g);
      return boom(0.8);
    case 'thunder':
      for (let i = 0; i < 12; i++) noise(a, t + i * 0.055 + Math.random() * 0.03, 0.02, 0.26 * g, 6000, 2600);
      tone(a, 60, t, 0.7, 0.12 * g, 'sawtooth', 118);
      noise(a, hit, 0.09, 0.6 * g, 7000, 2400);
      noise(a, hit + 0.05, 0.25, 0.44 * g, 3000, 500);
      noise(a, hit + 0.2, 1.7, 0.34 * g, 420, 90);
      return tone(a, 62, hit, 1.6, 0.4 * g, 'sine', 26);
    case 'rift':
      // Something tearing: metal dragged down, then the cut.
      tone(a, 1900, t, 0.62, 0.06 * g, 'sawtooth', 240);
      tone(a, 1430, t + 0.04, 0.58, 0.05 * g, 'square', 180);
      noise(a, hit - 0.05, 0.13, 0.5 * g, 1200, 8000);
      noise(a, hit + 0.1, 0.7, 0.24 * g, 3600, 240);
      tone(a, 233, hit, 0.6, 0.13 * g, 'sawtooth', 58);
      return boom(1);
    case 'dragon':
      // The sea drawing back, a long low roar, the wave.
      noise(a, t, 0.7, 0.2 * g, 1800, 260);
      tone(a, 74, t + 0.1, 1.5, 0.15 * g, 'sawtooth', 132);
      tone(a, 79, t + 0.1, 1.5, 0.12 * g, 'sawtooth', 121);
      noise(a, hit, 1.5, 0.42 * g, 340, 1900);
      for (let i = 0; i < 7; i++) tone(a, 500 + Math.random() * 700, hit + 0.35 + i * 0.1, 0.09, 0.05 * g, 'sine', 1500);
      return boom(0.8, 1.2);
    case 'will':
      // A weight coming down: the air is sucked in, then everything sinks.
      [110, 116.5, 164.8].forEach((f) => tone(a, f, t, 1.9, 0.075 * g, 'sawtooth', f / 2));
      noise(a, t, 0.68, 0.24 * g, 160, 3200);
      tone(a, 1480, hit, 1.1, 0.05 * g, 'sine', 1397);
      tone(a, 98, hit, 1.8, 0.5 * g, 'sine', 22);
      return noise(a, hit, 1.2, 0.36 * g, 900, 70);
  }
}

/** The sounds of the games on foot. */
export function isleSound(kind: 'toss' | 'splat' | 'tag' | 'found' | 'wrong' | 'veil' | 'spook' | 'hint' | 'move' | 'fuse' | 'lit' | 'boom', near = 1): void {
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
    case 'lit':
      noise(a, t, 0.5, 0.1 * near, 2800, 5200);
      return tone(a, 988, t + 0.05, 0.16, 0.1 * near, 'triangle', 1319);
    case 'fuse':
      noise(a, t, 0.06, 0.09 * near, 4200 * v, 6000);
      return tone(a, 1320 * v, t, 0.05, 0.08 * near, 'square', 1250);
    case 'boom':
      tone(a, 120, t, 0.55, 0.34 * near, 'sine', 38);
      noise(a, t, 0.4, 0.3 * near, 1400, 180);
      // The rocket goes up, then the flower opens and crackles.
      tone(a, 620, t + 0.12, 0.5, 0.07 * near, 'sine', 1900);
      tone(a, 90, t + 0.62, 0.7, 0.26 * near, 'sine', 42);
      noise(a, t + 0.62, 0.9, 0.2 * near, 2600, 500);
      return Array.from({ length: 9 }, (_, i) => noise(a, t + 0.85 + i * 0.09 + Math.random() * 0.05, 0.05, 0.07 * near, 3800, 5600)).forEach(() => undefined);
    case 'move':
      tone(a, 70, t, 0.8, 0.2 * near, 'sine', 48);
      return noise(a, t, 0.8, 0.12 * near, 300, 900);
  }
}

/** Over the island: mushrooms, winds, steps that give way, lanterns that light up and the bell on top. */
export function skySound(kind: 'boing' | 'wind' | 'crack' | 'lantern' | 'fall' | 'bell' | 'roof' | 'start' | 'hook' | 'fling' | 'ring' | 'goal' | 'put' | 'take', near = 1): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.94 + Math.random() * 0.12;
  switch (kind) {
    case 'boing':
      tone(a, 150 * v, t, 0.34, 0.2 * near, 'sine', 620);
      tone(a, 300 * v, t + 0.03, 0.26, 0.07 * near, 'triangle', 980);
      return noise(a, t, 0.12, 0.08 * near, 500, 1600);
    case 'wind':
      noise(a, t, 1.5, 0.2 * near, 380, 1900);
      noise(a, t + 0.7, 2.2, 0.13 * near, 1500, 520);
      return [N.d5, N.g5, N.a5].forEach((f, i) => tone(a, f, t + 0.15 + i * 0.13, 0.7, 0.05 * near, 'sine'));
    case 'crack':
      noise(a, t, 0.07, 0.2 * near, 2600 * v, 900);
      noise(a, t + 0.11, 0.05, 0.14 * near, 3100 * v, 1200);
      return tone(a, 150 * v, t, 0.1, 0.09 * near, 'triangle', 90);
    case 'lantern':
      noise(a, t, 0.22, 0.09 * near, 900, 3000);
      return [N.g5, N.d6].forEach((f, i) => tone(a, f, t + 0.05 + i * 0.09, 0.6, 0.12 * near));
    case 'fall':
      tone(a, 520, t, 0.42, 0.1 * near, 'sine', 170);
      return noise(a, t + 0.3, 0.3, 0.08 * near, 1800, 500);
    case 'roof':
      tone(a, 230 * v, t, 0.14, 0.16 * near, 'sine', 120);
      return noise(a, t, 0.16, 0.13 * near, 2200, 700);
    case 'hook':
      // The claw whistles off, the rope runs out, the iron bites.
      noise(a, t, 0.16, 0.16 * near, 900 * v, 3600);
      tone(a, 1900 * v, t + 0.13, 0.09, 0.1 * near, 'triangle', 1200);
      tone(a, 2850 * v, t + 0.13, 0.16, 0.05 * near, 'sine');
      return noise(a, t + 0.14, 0.34, 0.07 * near, 500, 2200);
    case 'ring':
      noise(a, t, 0.18, 0.08 * near, 1200, 4200);
      return [N.d5, N.a5, N.d6].forEach((f, i) => tone(a, f, t + i * 0.055, 0.42, 0.11 * near));
    case 'goal':
      noise(a, t, 0.5, 0.1 * near, 900, 5200);
      return [N.d5, N.g5, N.a5, N.d6].forEach((f, i) => tone(a, f, t + i * 0.09, i === 3 ? 1.4 : 0.5, 0.13 * near, 'triangle'));
    case 'put':
      tone(a, 330 * v, t, 0.1, 0.12 * near, 'triangle', 220);
      return tone(a, 660 * v, t + 0.05, 0.16, 0.07 * near, 'sine');
    case 'take':
      return tone(a, 420 * v, t, 0.16, 0.1 * near, 'triangle', 160);
    case 'fling':
      tone(a, 260 * v, t, 0.26, 0.11 * near, 'sine', 560);
      return noise(a, t, 0.42, 0.17 * near, 2400, 600);
    case 'start':
      return [N.d5, N.a5].forEach((f, i) => tone(a, f, t + i * 0.1, 0.35, 0.1 * near));
    case 'bell':
      // A big bronze bell: a low note, its uneven partials, and a slow beat between two close ones.
      noise(a, t, 0.05, 0.12 * near, 700, 300);
      return ([[1, 0.26, 4.2], [1.006, 0.13, 4.2], [2.02, 0.13, 3], [2.74, 0.08, 2.2], [3.76, 0.05, 1.5], [5.4, 0.025, 0.9]] as const).forEach(([k, g, d]) => tone(a, 196 * k, t, d, g * near, 'sine'));
  }
}

/** Company on foot: the decorations played, a high five, a friend who arrives. */
export function togetherSound(kind: 'taiko' | 'chime' | 'feed' | 'splash' | 'coin' | 'miss' | 'clap' | 'friend' | 'throw' | 'sit', near = 1, n = 0): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.94 + Math.random() * 0.12;
  switch (kind) {
    case 'taiko':
      // The skin, the belly of the drum, the stick. One hand is a little higher than the other.
      tone(a, (n % 2 ? 104 : 92) * v, t, 0.62, 0.5 * near, 'sine', n % 2 ? 58 : 48);
      tone(a, 186 * v, t, 0.16, 0.2 * near, 'triangle', 96);
      return noise(a, t, 0.06, 0.3 * near, 1700, 500);
    case 'chime':
      // A glass bell that swings: two or three light strokes from a falling scale.
      return [1760, 2349, 1976, 2637].slice(0, 2 + (n % 3)).forEach((f, i) => bell(a, f * v, t + i * (0.13 + Math.random() * 0.09), 1.7 - i * 0.25, 0.085 * near));
    case 'feed':
      return [0, 0.05, 0.09, 0.15].forEach((d) => tone(a, 900 + Math.random() * 500, t + 0.34 + d, 0.05, 0.05 * near, 'sine', 500));
    case 'splash':
      noise(a, t, 0.24, 0.17 * near, 1500 * v, 480);
      return tone(a, 420 * v, t + 0.03, 0.16, 0.07 * near, 'sine', 900);
    case 'coin':
      tone(a, 988 * (1 + (n % 5) * 0.06), t, 0.07, 0.07 * near, 'square');
      return tone(a, 1319 * (1 + (n % 5) * 0.06), t + 0.06, 0.13, 0.06 * near, 'square');
    case 'miss':
      return tone(a, 220, t, 0.26, 0.09 * near, 'square', 98);
    case 'clap':
      noise(a, t, 0.05, 0.42 * near, 2400, 1100);
      noise(a, t + 0.012, 0.09, 0.26 * near, 1200, 700);
      return [N.d6, N.a5 * 2].forEach((f, i) => tone(a, f, t + 0.05 + i * 0.07, 0.4, 0.08 * near, 'sine'));
    case 'friend':
      return [N.d5, N.a5, N.d6].forEach((f, i) => tone(a, f, t + i * 0.11, 0.5, 0.1 * near, 'sine'));
    case 'throw':
      noise(a, t, 0.3, 0.2 * near, 500, 2600);
      return tone(a, 240, t, 0.34, 0.12 * near, 'triangle', 720);
    case 'sit':
      return noise(a, t, 0.16, 0.08 * near, 700, 260);
  }
}

/** Live fishing and digging. `n`: how rare the catch is, or which tug this is. */
export function shoreSound(kind: 'cast' | 'plop' | 'bite' | 'tug' | 'ok' | 'slip' | 'catch' | 'lost' | 'dig' | 'chest', near = 1, n = 0): void {
  if (near < 0.05 || !sfxOn()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const v = 0.95 + Math.random() * 0.1;
  switch (kind) {
    case 'cast':
      noise(a, t, 0.24, 0.16 * near, 900, 4200);
      return tone(a, 900, t, 0.4, 0.03 * near, 'triangle', 2100);
    case 'plop':
      tone(a, 300 * v, t, 0.13, 0.16 * near, 'sine', 760);
      return noise(a, t + 0.02, 0.18, 0.1 * near, 1600, 500);
    case 'bite':
      // Two knocks of water and a small bell: look at the float.
      [0, 0.12].forEach((d) => tone(a, 340, t + d, 0.09, 0.16 * near, 'sine', 820));
      return [N.a5, N.d6].forEach((f, i) => bell(a, f, t + 0.06 + i * 0.09, 0.5, 0.1 * near));
    case 'tug':
      noise(a, t, 0.32, 0.18 * near, 1300, 420);
      tone(a, 130 + n * 14, t, 0.34, 0.12 * near, 'sawtooth', 210 + n * 22);
      return tone(a, N.d6, t + 0.02, 0.12, 0.09 * near, 'square');
    case 'ok':
      noise(a, t, 0.1, 0.12 * near, 2600, 900);
      return [0, 0.045, 0.09].forEach((d, i) => tone(a, 620 + i * 130, t + d, 0.07, 0.07 * near, 'triangle'));
    case 'slip':
      return tone(a, 260, t, 0.24, 0.1 * near, 'triangle', 120);
    case 'catch': {
      noise(a, t, 0.4, 0.2 * near, 1800, 500);
      const run = [N.d5, N.g5, N.a5, N.d6, N.g5 * 2, N.a5 * 2].slice(0, 3 + n);
      run.forEach((f, i) => tone(a, f, t + 0.35 + i * 0.1, 0.42, 0.11 * near, 'triangle'));
      if (n > 1) [N.d5, N.a5, N.d6].forEach((f) => bell(a, f, t + 0.4 + run.length * 0.1, 1.9, 0.09 * near));
      return;
    }
    case 'lost':
      noise(a, t, 0.22, 0.12 * near, 1400, 400);
      return [N.a4, N.g4, N.d4].forEach((f, i) => tone(a, f, t + 0.1 + i * 0.13, 0.26, 0.08 * near, 'triangle'));
    case 'dig':
      noise(a, t, 0.17, 0.26 * near, 2100 * v, 340);
      return noise(a, t + 0.3, 0.14, 0.1 * near, 900, 300);
    case 'chest':
      tone(a, 190, t, 0.32, 0.07 * near, 'sawtooth', 330);
      [N.g5, N.a5, N.d6, N.g5 * 2, N.a5 * 2].forEach((f, i) => tone(a, f, t + 0.32 + i * 0.075, 0.4, 0.1 * near, 'sine'));
      return [0, 0.08, 0.17, 0.24, 0.35].forEach((d) => tone(a, 2400 + Math.random() * 1300, t + 0.45 + d, 0.09, 0.04 * near, 'square'));
  }
}

/** A small toggle button for the effects (not the music). */
export function sfxLabel(on: boolean): string {
  return on ? '🔔' : '🔕';
}
