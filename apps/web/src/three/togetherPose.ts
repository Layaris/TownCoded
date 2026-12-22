import type { Rig } from './fightPose';
import { through } from './stylePose';
import type { Held } from './together';

/** Height of the hips of a standing spirit, and of the seat of a bench, in tiles. */
const HIP = 0.59;
const BENCH = 0.5;
/** How far above the feet of who carries the rider's own feet would be. */
export const SHOULDERS = 0.82;

/** The body while it does something with others: joints set over what walking has done. Arms: 0 hangs, -1.6 ahead, -3 up; z opens the right one when positive. */
export function togetherPose({ b, armL, armR, legL, legR }: Rig, held: Held, t: number, wave: number): void {
  // Everything flows in during the first moments.
  const k = Math.min(1, t / 0.22);
  const inn = k * k * (3 - 2 * k);
  const down = (hip: number) => b.position.set(0, (hip - HIP) * inn, 0);
  const sway = Math.sin(wave * 1.6);
  b.rotation.set(0, 0, 0);
  switch (held.pose) {
    case 'wave': {
      const up = through(t, [0, 0], [0.2, 1], [2, 1], [2.4, 0]);
      armR.rotation.set(-2.7 * up, 0, (0.62 + Math.sin(t * 11) * 0.36) * up);
      b.rotation.z = 0.08 * up;
      b.rotation.y = -0.12 * up;
      return;
    }
    case 'bow': {
      const low = through(t, [0, 0], [0.5, 1], [1.2, 1], [1.9, 0]);
      b.rotation.x = 0.82 * low;
      b.position.z = -0.1 * low;
      legL.rotation.x = legR.rotation.x = -0.82 * low;
      armL.rotation.set(-0.35 * low, 0, 0);
      armR.rotation.set(-0.35 * low, 0, 0);
      return;
    }
    case 'dance': {
      // Bon odori: two claps to one side, two to the other, a small turn.
      const beat = t * 2.1;
      const bar = Math.floor(beat / 4) % 2 ? -1 : 1;
      const hop = Math.abs(Math.sin(beat * Math.PI));
      const phase = beat % 4;
      const open = phase < 2 ? 1 : Math.abs(Math.cos(phase * Math.PI));
      b.rotation.y = bar * (0.5 * Math.sin((beat * Math.PI) / 2)) * inn;
      b.rotation.z = Math.sin(beat * Math.PI) * 0.09 * inn;
      b.position.set(Math.sin((beat * Math.PI) / 2) * 0.12 * inn, hop * 0.09 * inn, 0);
      armR.rotation.set((bar > 0 ? -2.7 : -1.35) * inn, 0, (0.2 + open * 0.5) * inn);
      armL.rotation.set((bar > 0 ? -1.35 : -2.7) * inn, 0, -(0.2 + open * 0.5) * inn);
      legL.rotation.x = Math.sin(beat * Math.PI) * 0.32 * inn;
      legR.rotation.x = -legL.rotation.x;
      return;
    }
    case 'five': {
      const up = inn * through(t, [0, 1], [7.6, 1], [8, 0]);
      armR.rotation.set((-2.45 + Math.sin(wave * 5) * 0.07) * up, 0, 0.42 * up);
      b.rotation.x = -0.05 * up;
      b.position.y = Math.abs(Math.sin(wave * 2.5)) * 0.03;
      return;
    }
    case 'clap': {
      const hit = through(t, [0, 0], [0.16, -0.35], [0.3, 1], [0.6, 1], [0.95, 0]);
      armR.rotation.set(-2.2 * Math.max(0, hit) + 0.4 * Math.min(0, hit), 0, 0.3 * Math.max(0, hit));
      b.position.set(0, 0.26 * Math.max(0, Math.sin(Math.min(1, t / 0.6) * Math.PI)), 0.2 * Math.max(0, hit));
      b.rotation.x = 0.14 * Math.max(0, hit);
      b.rotation.y = 0.3 * Math.max(0, hit);
      return;
    }
    case 'drum': {
      const hit = through(t, [0, -2.5], [0.09, -0.85], [0.2, -1.15], [0.42, -1.6]);
      const other = -1.9;
      const right = held.n % 2 === 0;
      armR.rotation.set(right ? hit : other, 0, 0.12);
      armL.rotation.set(right ? other : hit, 0, -0.12);
      b.rotation.x = through(t, [0, -0.08], [0.09, 0.2], [0.42, 0.06]);
      b.rotation.y = (right ? 1 : -1) * through(t, [0, -0.2], [0.09, 0.22], [0.42, 0]);
      legL.rotation.x = -0.28;
      legR.rotation.x = 0.28;
      b.position.y = -0.05;
      return;
    }
    case 'ring': {
      const up = through(t, [0, 0], [0.18, 1], [0.7, 1], [1, 0]);
      armR.rotation.set((-2.7 + Math.sin(t * 16) * 0.16) * up, 0, 0.1 * up);
      return;
    }
    case 'feed': {
      const out = through(t, [0, 0], [0.18, -0.7], [0.4, 1], [0.7, 0.8], [0.9, 0]);
      armR.rotation.set(-1.25 * Math.abs(out), 0, 0.5 * out);
      b.rotation.y = -0.45 * out;
      b.rotation.x = 0.16 * Math.abs(out);
      return;
    }
    case 'play': {
      armR.rotation.set((-1.35 + Math.sin(wave * 17) * 0.1) * inn, 0, 0.12);
      armL.rotation.set((-1.35 + Math.cos(wave * 13) * 0.08) * inn, 0, -0.12);
      b.rotation.x = 0.1 * inn;
      b.rotation.z = Math.sin(wave * 3.1) * 0.05 * inn;
      return;
    }
    case 'cast': {
      // Back over the shoulder, then the whole body follows the line.
      const swing = through(t, [0, -1.2], [0.3, -3.05], [0.42, -3.05], [0.58, -0.95], [0.95, -1.12]);
      armR.rotation.set(swing, 0, -0.12);
      armL.rotation.set(through(t, [0, -0.4], [0.35, -2.5], [0.6, -0.9], [0.95, -1]), 0, 0.3);
      b.rotation.x = through(t, [0, 0], [0.35, -0.22], [0.58, 0.24], [0.95, 0.04]);
      b.rotation.y = through(t, [0, 0], [0.35, -0.35], [0.6, 0.12], [0.95, 0]);
      legL.rotation.x = -0.3;
      legR.rotation.x = 0.26;
      return;
    }
    case 'rod': {
      armR.rotation.set(-1.12 + 0.03 * sway, 0, -0.12);
      armL.rotation.set(-1 + 0.03 * sway, 0, 0.3);
      b.rotation.x = 0.04 + 0.015 * sway;
      legL.rotation.x = -0.3;
      legR.rotation.x = 0.26;
      return;
    }
    case 'pull': {
      const back = through(t, [0, 0], [0.12, 1], [0.28, 0.85], [0.5, 0]);
      armR.rotation.set(-1.12 - 0.95 * back, 0, -0.12);
      armL.rotation.set(-1 - 0.95 * back, 0, 0.3);
      b.rotation.x = 0.04 - 0.42 * back;
      b.position.set(0, -0.06 * back, -0.12 * back);
      legL.rotation.x = -0.3 - 0.35 * back;
      legR.rotation.x = 0.26 + 0.1 * back;
      return;
    }
    case 'show': {
      // The catch lands in two hands held high.
      const up = through(t, [0, 0.3], [0.45, 0.6], [0.72, 1], [3.2, 1], [3.6, 0]);
      const joy = t > 0.75 && t < 2 ? Math.abs(Math.sin((t - 0.75) * 7.5)) : 0;
      armR.rotation.set(-2.85 * up, 0, -0.16 * up);
      armL.rotation.set(-2.85 * up, 0, 0.16 * up);
      b.position.set(0, joy * 0.16, 0);
      b.rotation.z = Math.sin(wave * 3) * 0.04;
      legL.rotation.x = -0.3 * joy;
      legR.rotation.x = 0.3 * joy;
      return;
    }
    case 'dig': {
      // Twice into the ground, and the earth over the shoulder.
      const k2 = (t % 0.7) / 0.7;
      const low = through(k2, [0, 0], [0.4, 1], [0.6, 1], [0.85, -0.25], [1, 0]);
      const on = through(t, [0, 0], [0.12, 1], [1.3, 1], [1.45, 0]);
      b.rotation.x = (0.3 + 0.38 * low) * on;
      b.rotation.y = Math.min(0, low) * 1.6 * on;
      b.position.set(0, (-0.06 - 0.05 * low) * on, 0);
      armR.rotation.set((-1.25 + 0.25 * low) * on, 0, -0.18 * on);
      armL.rotation.set((-0.9 + 0.3 * low) * on, 0, 0.3 * on);
      legL.rotation.x = -0.55 * on;
      legR.rotation.x = 0.1 * on;
      return;
    }
    case 'ground': {
      // Cross-legged on the grass: the knees go out, the hands rest on them.
      down(0.2);
      b.rotation.x = 0.03 * sway;
      legL.rotation.set(-1.42 * inn, 0.75 * inn, 0);
      legR.rotation.set(-1.42 * inn, -0.75 * inn, 0);
      armL.rotation.set(-0.62 * inn, 0, -0.18 * inn);
      armR.rotation.set(-0.62 * inn, 0, 0.18 * inn);
      return;
    }
    case 'seat': {
      down(BENCH + 0.1);
      b.rotation.x = -0.05 + 0.02 * sway;
      legL.rotation.set((-1.38 + Math.sin(wave * 2.3) * 0.09) * inn, 0.06, 0);
      legR.rotation.set((-1.38 - Math.sin(wave * 2.3) * 0.09) * inn, -0.06, 0);
      armL.rotation.set(-0.7 * inn, 0, 0.08 * inn);
      armR.rotation.set(-0.7 * inn, 0, -0.08 * inn);
      return;
    }
    case 'edge': {
      // Over the void: the legs dangle one after the other, the hands behind.
      down(0.16);
      b.rotation.x = -0.1 + 0.03 * sway;
      legL.rotation.set((-0.78 + Math.sin(wave * 2.6) * 0.3) * inn, 0.1, 0);
      legR.rotation.set((-0.78 - Math.sin(wave * 2.6) * 0.3) * inn, -0.1, 0);
      armL.rotation.set(0.62 * inn, 0, -0.32 * inn);
      armR.rotation.set(0.62 * inn, 0, 0.32 * inn);
      return;
    }
    case 'soak': {
      down(0.08);
      b.position.y += 0.025 * sway;
      b.rotation.x = -0.16;
      legL.rotation.set(-1.4 * inn, 0.12, 0);
      legR.rotation.set(-1.4 * inn, -0.12, 0);
      armL.rotation.set(-0.35 * inn, 0, -1.15 * inn);
      armR.rotation.set(-0.35 * inn, 0, 1.15 * inn);
    }
  }
}

/** On somebody's shoulders: legs down over their chest, one hand on their head and one in the air when it goes fast. */
export function ridePose({ b, armL, armR, legL, legR }: Rig, wave: number, fast: boolean): void {
  b.rotation.set(fast ? 0.12 : 0, 0, Math.sin(wave * (fast ? 7 : 1.8)) * 0.04);
  // A little behind the big head of whoever carries.
  b.position.set(0, fast ? Math.abs(Math.sin(wave * 9)) * 0.05 : 0, -0.08);
  legL.rotation.set(-1.1, 0, -0.3);
  legR.rotation.set(-1.1, 0, 0.3);
  armL.rotation.set(-1.05, 0, 0.1);
  armR.rotation.set(fast ? -2.8 + Math.sin(wave * 9) * 0.2 : -1.05, 0, fast ? 0.35 : -0.1);
}
/** Whoever carries holds the ankles. */
export function carryPose({ armL, armR }: Rig): void {
  armL.rotation.set(-1.75, 0, 0.28);
  armR.rotation.set(-1.75, 0, -0.28);
}
