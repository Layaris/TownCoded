import * as THREE from 'three';
import type { FaceState } from './spiritPaint';
import type { BoneName } from './spiritParts';

/**
 * What the body of a spirit does by itself: weight in the steps, knees and elbows, a head that arrives a little later, hair and
 * sleeves that follow, eyes that look around and blink. The big moves (arms, legs, the whole body) come from Character.tsx.
 */
export interface Soul {
  /** Asked by the walk this frame; null = this joint finds its own place from where the limb is. */
  knees: [number, number] | null;
  elbows: [number, number] | null;
  hips: { yaw: number; roll: number; x: number };
  chest: { yaw: number; pitch: number; roll: number };
  /** The face of a duel, over any other. */
  mood: 'fierce' | 'hurt' | 'cheer' | null;
  /** Limbs that must stay as they are told: a duel, a line in the water. */
  stiff: boolean;
  /** Fists, 0 to 1. */
  fists: number;
  moving: boolean;
  speed: number;
  /** Where the head would like to look, from where the body looks. Null: around, as it likes. */
  look: { yaw: number; pitch: number } | null;
  still: boolean;
  /** How far the change of a full energy is, 0 to 1. */
  blaze: number;
}
export const soul = (): Soul => ({ knees: null, elbows: null, hips: { yaw: 0, roll: 0, x: 0 }, chest: { yaw: 0, pitch: 0, roll: 0 }, mood: null, stiff: false, fists: 0, moving: false, speed: 0, look: null, still: false, blaze: 0 });

type Bones = Record<BoneName, THREE.Bone>;
const { clamp, smoothstep, damp, lerp } = THREE.MathUtils;

/** A weight on a spring: it lags behind, passes, and settles. */
export class Spring {
  x = 0;
  v = 0;
  constructor(private readonly stiff: number, private readonly drag: number, private readonly max = 1) {}
  to(goal: number, dt: number) {
    // Small steps: a slow phone must not make the hair explode.
    const n = Math.ceil(dt / 0.016), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((goal - this.x) * this.stiff - this.v * this.drag) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.x) > this.max) {
      this.x = Math.sign(this.x) * this.max;
      this.v *= 0.3;
    }
    return this.x;
  }
}

/** One step with its weight. `s` is the angle of the stride: left leg forward when its sine is negative. */
export function gait(o: Soul, s: number, speed: number) {
  const run = smoothstep(speed, 2.6, 5.4);
  const a = Math.sin(s), c = Math.cos(s);
  // The knee folds while the leg comes forward, and gives a little when the weight lands on it.
  const fold = (phase: number) => {
    const swing = Math.max(0, -Math.cos(phase)), land = Math.max(0, Math.sin(-phase - 0.5));
    return 0.10 + swing ** 1.3 * lerp(0.92, 1.75, run) + land ** 4 * lerp(0.16, 0.30, run);
  };
  o.knees = [fold(s), fold(s + Math.PI)];
  o.elbows = [lerp(0.38, 1.5, run) + a * lerp(0.16, 0.25, run), lerp(0.38, 1.5, run) - a * lerp(0.16, 0.25, run)];
  o.hips.yaw = a * lerp(0.13, 0.17, run);
  o.hips.roll = c * lerp(0.050, 0.035, run);
  o.hips.x = -c * lerp(0.020, 0.010, run);
  o.chest.yaw = -a * lerp(0.24, 0.36, run);
  o.chest.roll = -c * lerp(0.055, 0.045, run);
  o.chest.pitch = 0.02 + run * 0.10;
  return {
    /** Height of the body: lowest just after a foot lands. */
    bob: lerp(0.030, 0.075, run) * (0.5 - 0.5 * Math.cos(2 * s + lerp(0, 0.5, run))) - lerp(0.030, 0.050, run),
    leg: lerp(0.50, 0.92, run),
    arm: lerp(0.42, 0.85, run),
    lean: lerp(0.045, 0.17, run),
    run,
  };
}

const here = new THREE.Vector3(), before = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3();

export class SpiritMind {
  private t = 0;
  private last = new THREE.Vector3(NaN, 0, 0);
  private vel = new THREE.Vector3();
  private yaw = 0;
  private spin = 0;
  private headYaw = new Spring(95, 13, 1.1);
  private headPitch = new Spring(110, 13, 0.7);
  private headRoll = new Spring(80, 11, 0.4);
  private swayX = new Spring(70, 6.5, 0.75);
  private swayZ = new Spring(70, 6.5, 0.75);
  private tipX = new Spring(48, 5, 0.9);
  private tipZ = new Spring(48, 5, 0.9);
  private cuffX = new Spring(120, 9, 0.8);
  private cuffZ = new Spring(120, 9, 0.6);
  private glance = { yaw: 0, pitch: 0, next: 0, eyeX: 0, eyeY: 0 };
  private blinkAt = 1.4;
  private dart = { x: 0, y: 0, next: 0 };
  private rand: () => number;

  constructor(private readonly bones: Bones, private readonly face: FaceState, seed: number) {
    let s = Math.floor(seed * 1e6) + 7;
    this.rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    this.t = this.rand() * 3;
    this.blinkAt = this.t + 0.8 + this.rand() * 3;
  }

  /** `root` is the group of the whole body; `eye` where it is looked at from, when somebody is close. */
  step(root: THREE.Object3D, o: Soul, mood: string | null, dt: number, eye: THREE.Vector3 | null) {
    const { bones: b, face } = this;
    this.t += dt;
    const t = this.t;
    // How the body really moves, whoever moves it.
    here.setFromMatrixPosition(root.matrixWorld);
    side.setFromMatrixColumn(root.matrixWorld, 0).normalize();
    up.setFromMatrixColumn(root.matrixWorld, 1).normalize();
    ahead.setFromMatrixColumn(root.matrixWorld, 2).normalize();
    const yaw = Math.atan2(ahead.x, ahead.z);
    if (Number.isNaN(this.last.x) || here.distanceTo(this.last) > 3) this.last.copy(here);
    before.copy(here).sub(this.last).divideScalar(Math.max(dt, 0.004));
    this.last.copy(here);
    this.vel.lerp(before, 1 - Math.exp(-dt * 14));
    let turned = yaw - this.yaw;
    turned -= Math.round(turned / (Math.PI * 2)) * Math.PI * 2;
    this.yaw = yaw;
    this.spin = damp(this.spin, clamp(turned / Math.max(dt, 0.004), -9, 9), 12, dt);
    // On a preview the ground stands still: the speed asked is as good.
    const forward = Math.max(this.vel.dot(ahead), o.moving ? o.speed * 0.9 : 0), aside = this.vel.dot(side), rising = this.vel.y;
    const pitch = Math.asin(clamp(-ahead.y, -1, 1)), roll = Math.asin(clamp(side.y, -1, 1));

    // Hips, chest: they breathe when nothing else moves them.
    const breath = o.still ? 0 : Math.sin(t * 1.9);
    const calm = o.moving ? 0.25 : 1;
    b.hips.rotation.set(0, o.hips.yaw, o.hips.roll);
    b.hips.position.x = o.hips.x;
    b.chest.rotation.set(o.chest.pitch + breath * 0.014 * calm, o.chest.yaw - o.hips.yaw * 0.4, o.chest.roll + (o.moving ? 0 : Math.sin(t * 0.7) * 0.012));
    b.chest.scale.set(1 + breath * 0.007 * calm, 1 + breath * 0.004 * calm, 1 + breath * 0.012 * calm);

    // Knees and elbows.
    const legs = [b.leftLeg, b.rightLeg], shins = [b.shinL, b.shinR], arms = [b.leftArm, b.rightArm], fores = [b.foreL, b.foreR];
    for (let i = 0; i < 2; i++) {
      const lift = -legs[i]!.rotation.x, raise = -arms[i]!.rotation.x;
      const knee = o.stiff ? 0 : o.knees ? o.knees[i]! : clamp(lift * 0.92, 0, 1.45) + clamp(-lift * 0.5, 0, 0.4);
      const elbow = o.stiff ? 0 : o.elbows ? o.elbows[i]! : 0.16 + 0.55 * smoothstep(raise, 0.2, 1.0) * (1 - smoothstep(raise, 1.7, 2.5)) + (o.moving ? 0 : 0.02 * breath);
      const quick = 1 - Math.exp(-dt * (o.knees ? 40 : 16));
      shins[i]!.rotation.x += (knee - shins[i]!.rotation.x) * quick;
      fores[i]!.rotation.x += (-elbow - fores[i]!.rotation.x) * quick;
      // The feet stay flat when the thigh leans out.
    }

    // The head: it looks somewhere, and arrives after the body.
    const g = this.glance;
    const sleeping = mood === 'sleep', bowing = mood === 'bow';
    if (o.look) {
      g.yaw = o.look.yaw;
      g.pitch = o.look.pitch;
    } else if (t > g.next) {
      const watch = eye && this.rand() < 0.62;
      if (watch) {
        before.copy(eye).sub(here);
        const a = Math.atan2(before.dot(side), before.dot(ahead));
        const far = Math.hypot(before.x, before.z);
        g.yaw = Math.abs(a) < 1.5 ? clamp(a, -0.95, 0.95) : (this.rand() - 0.5) * 1.2;
        g.pitch = Math.abs(a) < 1.5 ? clamp(-Math.atan2(before.y - 1.25, far), -0.45, 0.35) : 0;
      } else {
        g.yaw = (this.rand() - 0.5) * (o.moving ? 0.5 : 1.5);
        g.pitch = (this.rand() - 0.55) * 0.35;
      }
      g.next = t + (watch ? 2.4 : 1.1) + this.rand() * 2.6;
    }
    const rest = sleeping || bowing || o.still;
    const wantYaw = rest ? 0 : g.yaw * 0.62 + clamp(this.spin * 0.10, -0.4, 0.4), wantPitch = rest ? (bowing ? 0.12 : 0) : g.pitch * 0.7;
    const hy = o.still ? 0 : this.headYaw.to(wantYaw - b.chest.rotation.y - b.hips.rotation.y, dt);
    const hp = o.still ? 0 : this.headPitch.to(wantPitch - b.chest.rotation.x - clamp(pitch, -0.3, 0.42) * 0.72 + clamp(rising * 0.035, -0.16, 0.16), dt);
    const hr = o.still ? 0 : this.headRoll.to(-(o.chest.roll + o.hips.roll) * 0.7 - wantYaw * 0.07 + (mood === 'think' ? 0.14 : 0), dt);
    b.head.rotation.set(hp, hy, hr, 'YXZ');

    // Hair and sleeves: pulled by the wind of the run, by gravity and by their own weight.
    if (!o.still) {
      const wind = clamp(forward * 0.075, -0.3, 0.55);
      const flutter = Math.sin(t * 9.5) * 0.035 * Math.min(1, forward / 4) + Math.sin(t * 1.3) * 0.014;
      const up = o.blaze;
      const hx = this.swayX.to(up * (0.95 + Math.sin(t * 13) * 0.05) + wind + clamp(-pitch, -0.7, 0.7) * 0.8 - hp * 0.5 - clamp(rising * 0.07, -0.4, 0.4) + flutter, dt);
      const hz = this.swayZ.to(clamp(-aside * 0.06, -0.3, 0.3) - roll * 0.8 - hr * 0.8 + Math.sin(t * 1.1 + 1) * 0.012, dt);
      const twist = clamp(-this.spin * 0.07, -0.45, 0.45) - hy * 0.18;
      const tx = this.tipX.to(hx * 0.9 + flutter * 1.5, dt), tz = this.tipZ.to(hz * 0.9 + twist * 0.4, dt);
      // The back never goes through the shoulders.
      b.back1.rotation.set(Math.max(hx * 0.75, -0.05), twist, hz * 0.8);
      b.back2.rotation.set(Math.max(tx * 0.8, -0.06), twist * 0.5, tz);
      b.tailL.rotation.set(hx * 0.95, 0, hz - up * 1.1 + clamp(-rising * 0.05, -0.1, 0.5) * -1 - twist * 0.3);
      b.tailR.rotation.set(hx * 0.95, 0, hz + up * 1.1 + clamp(-rising * 0.05, -0.1, 0.5) - twist * 0.3);
      b.sideL.rotation.set(hx * 0.55, 0, Math.min(0.02, hz * 0.6));
      b.sideR.rotation.set(hx * 0.55, 0, Math.max(-0.02, hz * 0.6));
      const cx = this.cuffX.to(clamp(forward * 0.05, -0.2, 0.4) + (b.leftArm.rotation.x - b.rightArm.rotation.x) * 0.10, dt);
      const cz = this.cuffZ.to(clamp(-aside * 0.05 - this.spin * 0.03, -0.3, 0.3) - rising * 0.03, dt);
      b.cuffL.rotation.set(-cx * 0.4 + 0.12 * -fores[0]!.rotation.x, 0, -Math.abs(cz) * 0.5);
      b.cuffR.rotation.set(cx * 0.4 + 0.12 * -fores[1]!.rotation.x, 0, Math.abs(cz) * 0.5);
    }

    this.look(mood, o, dt, hy);
    face.flush.value.x = damp(face.flush.value.x, mood === 'heart' || mood === 'dance' ? 1.5 : mood === 'sweat' ? 1.25 : 1, 6, dt);
  }

  /** Eyes, lids, brows and mouth. */
  private look(feeling: string | null, o: Soul, dt: number, headYaw: number) {
    const { face, glance: g, dart: d } = this;
    const t = this.t, mood = o.mood ?? feeling, hurt = mood === 'hurt', fierce = mood === 'fierce';
    const joy = mood === 'heart' || mood === 'cheer' || mood === 'dance';
    // Small quick jumps of the eyes: what makes them alive.
    if (t > d.next) {
      d.x = (this.rand() - 0.5) * 0.34;
      d.y = (this.rand() - 0.5) * 0.22;
      d.next = t + 0.5 + this.rand() * 1.9;
    }
    const gx = o.still ? 0 : clamp((g.yaw - headYaw) * 1.5 + d.x, -1, 1), gy = o.still ? 0 : clamp(-g.pitch * 0.9 + d.y + (mood === 'think' ? 0.7 : 0), -1, 1);
    const jump = 1 - Math.exp(-dt * 26);
    face.gaze.value.x += (gx - face.gaze.value.x) * jump;
    face.gaze.value.y += (gy - face.gaze.value.y) * jump;
    if (t > this.blinkAt + 0.24) this.blinkAt = t + (this.rand() < 0.16 ? 0.10 : 1.6 + this.rand() * 3.8);
    const k = (t - this.blinkAt) / 0.2;
    // Quick down, slower up.
    const blink = o.still || k < 0 || k > 1 ? 0 : k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65;
    const shut = mood === 'sleep' || mood === 'bow' || joy ? 1 : 0;
    const lids = face.lids.value;
    const to = (now: number, goal: number, speed: number) => (o.still ? goal : damp(now, goal, speed, dt));
    lids.z = to(lids.z, joy ? 1 : 0, 16);
    this.rest = to(this.rest, shut || (hurt ? 0.72 : fierce ? 0.16 : mood === 'sweat' ? 0.18 : mood === 'think' ? 0.14 : 0), 16);
    lids.x = lids.y = Math.max(this.rest, blink);
    const m = face.mood.value;
    m.x = to(m.x, joy ? 1.15 : hurt ? -1 : fierce ? -0.25 : mood === 'sweat' ? -0.55 : mood === 'think' ? -0.1 : mood === 'wave' ? 0.9 : mood === 'sleep' ? 0.1 : 0.55, 10);
    m.y = to(m.y, mood === 'cheer' ? 1 : hurt ? 0.45 : fierce ? 0.22 : mood === 'dance' || mood === 'wave' ? 0.7 : mood === 'heart' ? 0.35 : mood === 'sleep' ? 0.16 : 0, 10);
    m.z = to(m.z, fierce ? -0.55 : joy || mood === 'wave' ? 0.7 : mood === 'think' ? 0.4 : mood === 'sleep' ? -0.3 : 0, 10);
    m.w = to(m.w, fierce ? -0.95 : hurt ? 1 : mood === 'sweat' ? 0.9 : mood === 'think' ? 0.3 : 0.05, 10);
  }
  private rest = 0;
}
