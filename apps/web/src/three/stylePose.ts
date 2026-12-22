import { type FightStyle } from '@towncoded/shared';
import type { Act } from './fights';

/**
 * How each fighting style does the moves of a duel. The times are those of RULES.fight for everybody (a quick blow lands
 * after 0.11 s, the third after 0.15, a charged one after 0.13): only the drawing changes.
 *
 * lean forward, twist, roll · up, ahead · arms: swing (0 hangs, -1.6 ahead, -3 up) and spread (left: minus is out, right:
 * plus is out) · legs · what the right and the left hand hold: pitch (0 ahead, -1.6 up, 1.6 down), yaw (plus: to its left), roll.
 */
export interface Pose {
  lean: number; twist: number; roll: number; up: number; ahead: number;
  al: number; ar: number; sl: number; sr: number; ll: number; lr: number;
  pr: number; yr: number; rr: number; pl: number; yl: number; rl: number;
}
type Key = readonly [at: number, value: number];

/** A value that goes through these moments, easing in and out of each. */
export function through(t: number, ...keys: Key[]): number {
  let [from] = keys;
  for (const to of keys) {
    if (t <= to[0]) {
      const k = to[0] === from![0] ? 1 : Math.max(0, (t - from![0]) / (to[0] - from![0]));
      return from![1] + (to[1] - from![1]) * k * k * (3 - 2 * k);
    }
    from = to;
  }
  return from![1];
}
const PI = Math.PI;
type Hands = Pick<Pose, 'al' | 'ar' | 'sl' | 'sr' | 'pr' | 'yr' | 'rr' | 'pl' | 'yl' | 'rl'>;

/** The guard kept between a move and the next. */
export function atRest(style: FightStyle, wave: number): Hands | null {
  const b = Math.sin(wave * 2.6) * 0.04;
  if (style === 'bokken') return { ar: -0.95 + b, al: -1.05 + b, sr: -0.3, sl: 0.42, pr: -0.62 + b, yr: -0.12, rr: 0, pl: 0, yl: 0, rl: 0 };
  if (style === 'fan') return { ar: -1.0 + b, al: -0.55 - b, sr: 0.3, sl: -0.45, pr: -0.75, yr: 0.15, rr: 1.1, pl: 0.35, yl: -0.35, rl: -1.0 };
  if (style === 'spear') return { ar: -0.45 + b, al: -1.15 + b, sr: 0.22, sl: 0.3, pr: -0.2 + b * 0.6, yr: -0.1, rr: 0, pl: 0, yl: 0, rl: 0 };
  if (style === 'beads') return { ar: -1.35 + b, al: -1.45 + b, sr: -0.38, sl: 0.42, pr: 1.25 + b * 2, yr: 0, rr: wave * 0.6, pl: 0, yl: 0, rl: 0 };
  return null;
}

/** The style's own way of doing a move, or null when the bare hands will do (being struck, falling, reeling). */
export function armed(style: FightStyle, act: Act, t: number, wave: number): Partial<Pose> | null {
  if (style === 'fists') return null;
  const at = (...k: Key[]) => through(t, ...k);
  const full = Math.min(1, t / 1.15);
  const tremble = Math.sin(wave * 46) * 0.02 * (0.4 + full);
  const second = act.n % 2 === 1;
  if (act.m === 'win') {
    const k = at([0.55, 0], [0.8, 1], [3.8, 1], [4.2, 0]);
    return { pr: -PI / 2 + 0.25 - 0.25 * k, yr: 0, rr: style === 'fan' ? t * 1.5 : 0, pl: -PI / 2, rl: 0 };
  }
  if (act.m === 'ko' || act.m === 'hurt' || act.m === 'reel') return { pr: -0.4, yr: 0.5, pl: -0.4, yl: -0.5 };

  if (style === 'bokken') {
    if (act.m === 'fast') {
      if (second) {
        // Drawn from the left hip, flat across.
        const k = at([0, 1.9], [0.06, 1.9], [0.15, -1.25], [0.24, -1.5], [0.34, -0.3]);
        return { lean: 0.16, twist: at([0, 0.5], [0.06, 0.65], [0.15, -0.55], [0.34, 0]), ahead: at([0, 0], [0.13, 0.34], [0.34, 0]), ar: -1.5, al: -1.35, sr: at([0, -0.7], [0.06, -0.8], [0.15, 0.75], [0.34, -0.3]), sl: 0.2, pr: -0.06, yr: k, ll: 0.4, lr: -0.5 };
      }
      // From above the shoulder, down.
      return { lean: at([0, 0], [0.05, -0.14], [0.13, 0.42], [0.22, 0.38], [0.34, 0.1]), twist: at([0, 0], [0.05, 0.3], [0.13, -0.3], [0.34, 0]), ahead: at([0, 0], [0.13, 0.36], [0.34, 0]), ar: at([0, -1.4], [0.05, -2.75], [0.13, -0.85], [0.22, -0.8], [0.34, -0.95]), al: at([0, -1.4], [0.05, -2.7], [0.13, -0.95], [0.34, -1.05]), sr: -0.3, sl: 0.36, pr: at([0, -1.2], [0.05, -2.5], [0.13, 0.38], [0.22, 0.42], [0.34, -0.6]), yr: -0.1, ll: -0.45, lr: 0.45 };
    }
    if (act.m === 'third') return { twist: at([0, 0], [0.07, 0.9], [0.3, -PI * 2], [0.56, -PI * 2]), up: at([0, 0], [0.16, 0.45], [0.36, 0.08], [0.5, 0]), lean: 0.12, ar: -1.5, al: -1.4, sr: 0.5, sl: 0.7, pr: at([0, -0.3], [0.3, 0.12], [0.56, -0.5]), yr: at([0, 1], [0.07, 1.3], [0.2, -0.5], [0.56, -0.2]), ll: -0.75, lr: 0.6 };
    if (act.m === 'charge') return { lean: -0.12 + tremble, twist: 0.25 * Math.min(1, t * 6), ar: at([0, -1], [0.2, -2.9]), al: at([0, -1], [0.2, -2.8]), sr: -0.3, sl: 0.34, pr: at([0, -0.6], [0.2, -2.25]) + tremble, yr: 0 };
    if (act.m === 'strike') return { lean: at([0, -0.1], [0.05, -0.28], [0.14, 0.62], [0.36, 0.56], [0.6, 0.1]), twist: 0, ahead: at([0, 0], [0.14, 0.6], [0.36, 0.55], [0.6, 0]), ar: at([0, -2.9], [0.05, -3.05], [0.14, -0.7], [0.36, -0.7], [0.6, -0.95]), al: at([0, -2.8], [0.05, -3], [0.14, -0.8], [0.36, -0.8], [0.6, -1.05]), sr: -0.3, sl: 0.36, pr: at([0, -2.25], [0.05, -2.6], [0.14, 0.55], [0.36, 0.55], [0.6, -0.6]), yr: 0 };
    if (act.m === 'guard') return { ar: -1.75, al: -1.8, sr: 0.12, sl: -0.42, pr: -0.12, yr: -1.42, rr: 0 };
    if (act.m === 'special') return { pr: at([0, -0.6], [0.4, -PI / 2], [0.58, -1.9], [0.7, 0.2], [1.2, -0.6]), yr: 0 };
  }

  if (style === 'fan') {
    if (act.m === 'fast') {
      const k = at([0, 0.9], [0.06, 1.25], [0.15, -0.85], [0.24, -0.8], [0.34, 0]);
      const cut = { swing: at([0, -1.1], [0.06, -1.5], [0.15, -1.6], [0.34, -1]), yaw: at([0, 0.8], [0.06, 1.3], [0.15, -0.8], [0.34, 0.1]), roll: at([0, 0.6], [0.06, 0.2], [0.15, 1.6], [0.34, 1.1]) };
      return second
        ? { lean: 0.14, twist: -0.7 * k, ahead: at([0, 0], [0.14, 0.3], [0.34, 0]), al: cut.swing, sl: -k, pl: 0, yl: -cut.yaw, rl: -cut.roll, ar: -0.6, sr: 0.5, ll: 0.4, lr: -0.4 }
        : { lean: 0.14, twist: 0.7 * k, ahead: at([0, 0], [0.14, 0.3], [0.34, 0]), ar: cut.swing, sr: k, pr: 0, yr: cut.yaw, rr: cut.roll, al: -0.6, sl: -0.5, ll: -0.4, lr: 0.4 };
    }
    // A pirouette with both fans wide open.
    if (act.m === 'third') return { twist: at([0, 0], [0.06, 0.5], [0.36, -PI * 4], [0.56, -PI * 4]), up: at([0, 0], [0.17, 0.6], [0.36, 0.15], [0.52, 0]), lean: 0, ar: -0.15, al: -0.15, sr: 1.5, sl: -1.5, pr: 0, yr: PI / 2, rr: 0.35, pl: 0, yl: -PI / 2, rl: -0.35, ll: 0.2, lr: -1 };
    if (act.m === 'charge') return { lean: 0.06 + tremble, twist: 0, ar: at([0, -1], [0.2, -1.7]), al: at([0, -1], [0.2, -1.7]), sr: -0.62, sl: 0.62, pr: -1.35, yr: 0.5, rr: 0.4 + tremble * 2, pl: -1.35, yl: -0.5, rl: -0.4 - tremble * 2 };
    if (act.m === 'strike') {
      const open = at([0, -0.6], [0.05, 1.45], [0.15, 0.1], [0.34, 0.05], [0.6, 0.3]);
      return { lean: at([0, 0], [0.05, -0.25], [0.15, 0.42], [0.36, 0.36], [0.6, 0]), twist: 0, ahead: at([0, 0], [0.15, 0.4], [0.6, 0]), ar: at([0, -1.7], [0.05, -1.9], [0.15, -1.65], [0.6, -1]), al: at([0, -1.7], [0.05, -1.9], [0.15, -1.65], [0.6, -0.55]), sr: open, sl: -open, pr: at([0, -1.3], [0.15, -0.35], [0.6, -0.7]), yr: open * 0.7, rr: 1.3, pl: at([0, -1.3], [0.15, -0.35], [0.6, 0.35]), yl: -open * 0.7, rl: -1.3 };
    }
    if (act.m === 'guard') return { ar: -1.7, al: -1.62, sr: -0.36, sl: 0.42, pr: -1.35, yr: 0.32, rr: 0.1, pl: -1.35, yl: -0.32, rl: -0.1 };
    if (act.m === 'special') return { pr: at([0, 0], [0.45, -PI / 2], [0.7, 0], [1.2, -0.7]), yr: 0, rr: at([0, 0], [0.55, PI * 3], [0.7, PI * 3 + PI / 2], [1.2, PI * 3 + 1.1]), pl: at([0, 0], [0.45, -PI / 2], [0.7, 0], [1.2, 0.3]), yl: 0, rl: at([0, 0], [0.55, -PI * 3], [0.7, -PI * 3 - PI / 2], [1.2, -PI * 3 - 1]) };
  }

  if (style === 'spear') {
    if (act.m === 'fast') {
      const k = at([0, 0], [0.05, -0.8], [0.12, 1], [0.19, 1], [0.34, 0]);
      const front = Math.max(0, k);
      return { lean: 0.12 + 0.24 * front, twist: (second ? -0.35 : -0.6) * k, ahead: -0.12 * Math.max(0, -k) + 0.5 * front, ar: at([0, -0.45], [0.05, 0.75], [0.12, -1.35], [0.19, -1.35], [0.34, -0.45]), sr: 0.12, al: -1.2 - 0.15 * front, sl: 0.3, pr: (second ? -0.24 : 0.04) * front - 0.06, yr: (second ? 0.35 : 0.6) * k - 0.06, ll: -0.55 * front, lr: 0.6 * front };
    }
    // The pole sweeps all around.
    if (act.m === 'third') return { twist: at([0, 0], [0.07, 0.8], [0.32, -PI * 2], [0.56, -PI * 2]), up: at([0, 0], [0.16, 0.3], [0.36, 0.05], [0.5, 0]), lean: 0.1, ar: -1.45, al: -1.2, sr: 0.45, sl: 0.6, pr: 0.1, yr: at([0, 0.6], [0.07, 0.9], [0.32, 0], [0.56, -0.1]), ll: -0.6, lr: 0.7 };
    if (act.m === 'charge') return { lean: 0.26 + tremble, twist: 0.7 * Math.min(1, t * 6), up: -0.1 * Math.min(1, t * 6), ar: at([0, -0.4], [0.2, 0.95]), sr: 0.4, al: at([0, -1], [0.2, -1.5]), sl: 0.1, pr: -0.05 + tremble, yr: -0.7 * Math.min(1, t * 6), ll: -0.65, lr: 0.65 };
    if (act.m === 'strike') {
      const k = at([0, -0.6], [0.04, -0.9], [0.13, 1], [0.38, 1], [0.6, 0]);
      const front = Math.max(0, k);
      return { lean: 0.2 + 0.4 * front, twist: -0.75 * k, ahead: 0.95 * front, up: -0.08 * front, ar: at([0, 0.95], [0.04, 1.2], [0.13, -1.5], [0.38, -1.48], [0.6, -0.45]), sr: 0.1, al: at([0, -1.5], [0.13, 0.7], [0.38, 0.6], [0.6, -1.1]), sl: -0.35, pr: 0.02 - 0.2 * front, yr: 0.75 * k, ll: 0.75 * front, lr: -0.95 * front };
    }
    // The pole spins in front like a mill.
    if (act.m === 'guard') return { ar: -1.62, al: -1.3, sr: -0.3, sl: 0.4, pr: t * 17, yr: PI / 2, rr: 0 };
    if (act.m === 'special') return { pr: at([0, -0.2], [0.45, -PI / 2 - PI * 4], [0.58, -PI / 2 - PI * 4], [0.7, -PI * 4], [1.2, -PI * 4 - 0.2]), yr: 0 };
  }

  if (style === 'beads') {
    if (act.m === 'fast')
      return second
        ? // The open palm of the other hand, the beads held at the chest.
          { lean: at([0, 0.1], [0.13, 0.34], [0.34, 0.1]), twist: at([0, 0], [0.06, -0.5], [0.13, 0.75], [0.2, 0.7], [0.34, 0]), ahead: at([0, 0], [0.13, 0.34], [0.34, 0]), al: at([0, -0.6], [0.06, 0.7], [0.13, -1.7], [0.2, -1.65], [0.34, -1.4]), sl: 0.1, ar: -1.4, sr: -0.4, pr: 1.2, yr: 0, ll: 0.45, lr: -0.45 }
        : // The loop cracks like a whip.
          { lean: at([0, 0.1], [0.13, 0.3], [0.34, 0.1]), twist: at([0, 0], [0.06, 0.6], [0.13, -0.6], [0.34, 0]), ahead: at([0, 0], [0.13, 0.28], [0.34, 0]), ar: at([0, -1.2], [0.06, -2.7], [0.13, -1.45], [0.2, -1.3], [0.34, -1.3]), sr: 0, pr: at([0, 0.6], [0.06, -2.7], [0.15, -0.1], [0.22, 0.3], [0.34, 1.2]), yr: 0, rr: PI / 2, al: -1.4, sl: 0.45, ll: -0.45, lr: 0.45 };
    if (act.m === 'third') return { twist: at([0, 0], [0.07, 0.7], [0.32, -PI * 2], [0.56, -PI * 2]), up: at([0, 0], [0.16, 0.36], [0.4, 0]), lean: 0.05, ar: -1.5, sr: 1.0, al: -1.45, sl: 0.45, pr: 0, yr: at([0, 0], [0.3, 0.8], [0.56, 0]), rr: 0, ll: -0.4, lr: 0.5 };
    if (act.m === 'charge') return { lean: 0.04 + tremble, twist: 0, up: 0.16 * full, ar: at([0, -1.2], [0.2, -1.75]), al: at([0, -1.2], [0.2, -1.75]), sr: -0.52, sl: 0.52, pr: 1.35 + tremble * 3, yr: 0, ll: -0.1, lr: 0.1 };
    if (act.m === 'strike') return { lean: at([0, 0], [0.05, -0.2], [0.14, 0.45], [0.36, 0.4], [0.6, 0]), twist: 0, ahead: at([0, 0], [0.14, 0.46], [0.36, 0.42], [0.6, 0]), ar: at([0, -1.7], [0.05, -0.6], [0.14, -1.72], [0.36, -1.7], [0.6, -1.35]), al: at([0, -1.7], [0.05, -0.6], [0.14, -1.72], [0.36, -1.7], [0.6, -1.45]), sr: -0.16, sl: 0.16, pr: at([0, 1.3], [0.05, 1.5], [0.16, -0.1], [0.36, 0.1], [0.6, 1.25]), yr: 0, rr: PI / 2, ll: at([0, -0.1], [0.14, -0.7], [0.6, 0]), lr: at([0, 0.1], [0.14, 0.7], [0.6, 0]) };
    if (act.m === 'guard') return { ar: -1.72, al: -1.72, sr: -0.5, sl: 0.5, pr: 1.3, yr: 0, rr: wave * 3 };
    if (act.m === 'special') return { pr: at([0, 1.2], [0.4, 0.2], [0.58, 0], [0.7, 0], [1.2, 1.2]), yr: 0, rr: t * 8 };
  }
  return null;
}
