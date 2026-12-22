import * as THREE from 'three';
import { Spring, type Soul } from './spiritMotion';
import type { Joints } from './mountedPose';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
/** Length of a leg from hip to knee and from knee to sole, together, as drawn. */
const LEG = 0.54;

/**
 * The weight of a walking spirit, worked out from how it is really moving, whoever steers it: it leans into its bends and
 * against its brakes, gives way on its knees when it lands (more after a long fall), and never jumps from one pose to another.
 */
export class Weight {
  /** Up and down, tiles a second. */
  vy = 0;
  /** Off the ground for how long, in seconds. */
  aloft = 0;
  private at: { x: number; y: number; z: number } | null = null;
  private vx = 0;
  private vz = 0;
  private push = { x: 0, z: 0 };
  private roll = new Spring(130, 15, 0.26);
  private pitch = new Spring(130, 15, 0.2);
  /** Below zero the knees are bent, above the body is stretched. */
  private give = 0;
  private giveV = 0;
  private wasAir = false;
  private mix = 1;
  private from: number[] = [];
  private now: number[] = [];

  /** Where it is now; `air` when nothing holds its feet. Returns how fast it hit the ground, 0 when it did not. */
  step(x: number, y: number, z: number, yaw: number, air: boolean, dt: number): number {
    if (!(dt > 0)) return 0;
    const last = this.at;
    this.at = { x, y, z };
    if (!last || Math.hypot(x - last.x, y - last.y, z - last.z) > 3) {
      Object.assign(this, { vx: 0, vz: 0, vy: 0, wasAir: air, give: 0, giveV: 0 });
      return 0;
    }
    const per = Math.max(dt, 0.004), [ox, oz] = [this.vx, this.vz], fall = this.vy;
    this.vx = damp(ox, (x - last.x) / per, 18, dt);
    this.vz = damp(oz, (z - last.z) / per, 18, dt);
    this.vy = damp(fall, (y - last.y) / per, 30, dt);
    this.push.x = damp(this.push.x, (this.vx - ox) / per, 14, dt);
    this.push.z = damp(this.push.z, (this.vz - oz) / per, 14, dt);
    this.aloft = air ? this.aloft + dt : 0;
    let hit = 0;
    if (air !== this.wasAir) {
      this.mix = 0;
      this.from = this.now;
      if (air) this.giveV += fall >= -1 ? 1.5 : 0;
      else {
        hit = Math.max(0, -fall);
        this.giveV -= clamp(hit * 0.48, 0.5, 5);
      }
      this.wasAir = air;
    }
    for (let left = dt; left > 0; left -= 0.012) {
      const h = Math.min(left, 0.012);
      this.giveV += (-this.give * 190 - this.giveV * 19) * h;
      this.give = clamp(this.give + this.giveV * h, -0.24, 0.1);
    }
    // Along the body and to its left, as it is turned.
    const sin = Math.sin(yaw), cos = Math.cos(yaw), grip = air ? 0.35 : 1;
    const ahead = this.push.x * sin + this.push.z * cos, aside = this.push.x * cos - this.push.z * sin;
    this.roll.to(clamp(-aside * 0.0075, -0.2, 0.2) * grip, dt);
    this.pitch.to(clamp(ahead * 0.0055, -0.16, 0.13) * grip, dt);
    return hit;
  }

  /** In the air: gathered and reaching up on the way up, arms open and feet looking for the ground on the way down. */
  fly({ b, armL, armR, legL, legR }: Joints, t: number) {
    const down = 1 - smoothstep(this.vy, -4.5, 3.5), flutter = Math.sin(t * 15) * 0.07 * smoothstep(-this.vy, 5, 11);
    b.rotation.x = lerp(0.1, -0.05, down);
    armL.rotation.x = lerp(-2.35, -0.75, down) + flutter;
    armR.rotation.x = lerp(-2.1, -0.75, down) - flutter;
    armL.rotation.z = lerp(-0.12, -1.15, down);
    armR.rotation.z = lerp(0.12, 1.15, down);
    legL.rotation.x = lerp(-1.0, -0.42, down);
    legR.rotation.x = lerp(0.42, -0.12, down);
  }

  /** Over the pose of this moment. */
  apply({ b, armL, armR, legL, legR }: Joints, soul: Soul | null, dt: number) {
    // One pose flows into the next when the feet leave the ground or come back to it.
    const joints = [b.rotation, armL.rotation, armR.rotation, legL.rotation, legR.rotation];
    this.mix = Math.min(1, this.mix + dt / 0.13);
    if (this.mix < 1 && this.from.length) {
      const k = this.mix * this.mix * (3 - 2 * this.mix);
      joints.forEach((r, i) => {
        r.x = lerp(this.from[i * 2]!, r.x, k);
        r.z = lerp(this.from[i * 2 + 1]!, r.z, k);
      });
    }
    this.now = joints.flatMap((r) => [r.x, r.z]);
    b.rotation.x += this.pitch.x;
    b.rotation.z += this.roll.x;
    if (this.give > 0) b.scale.y *= 1 + this.give * 0.6;
    const low = Math.max(0, -this.give);
    if (low < 0.002) return;
    const bend = Math.acos(1 - low / LEG), bow = low * 1.2;
    b.position.y -= low;
    b.rotation.x += bow;
    legL.rotation.x -= bend + bow;
    legR.rotation.x -= bend + bow;
    armL.rotation.z -= low * 1.7;
    armR.rotation.z += low * 1.7;
    if (soul) soul.knees = [(soul.knees?.[0] ?? 0) + bend * 2, (soul.knees?.[1] ?? 0) + bend * 2];
  }

  /** Another pose has the body: nothing to flow from. */
  rest() {
    this.now = this.from = [];
    this.mix = 1;
  }
}

/** Positions of the others come a few times a second: this draws the way between them at an even pace, instead of a chase that hurries and slows down. */
export class Heard {
  private known: object | null = null;
  private from = { x: 0, y: 0, z: 0 };
  private since = 0;
  private gap = 0.125;
  /** Tiles a second, as drawn. */
  pace = 0;
  to(at: { x: number; y: number; z: number }, heard: { x: number; y: number; z: number }, now: number, dt: number) {
    if (heard !== this.known) {
      const gap = now - this.since;
      // After a rest nobody knows when it started again.
      this.gap = this.known && gap < 0.32 ? lerp(this.gap, clamp(gap, 0.06, 0.32), 0.3) : this.gap;
      this.known = heard;
      this.since = now;
      this.from = { x: at.x, y: at.y, z: at.z };
    }
    // A little late on purpose: the next one is here before this one is reached.
    const k = clamp((now - this.since) / (this.gap * 1.15), 0, 1), [x, z] = [at.x, at.z];
    const soft = 1 - Math.exp(-dt * 30);
    at.x += (lerp(this.from.x, heard.x, k) - at.x) * soft;
    at.y += (lerp(this.from.y, heard.y, k) - at.y) * soft;
    at.z += (lerp(this.from.z, heard.z, k) - at.z) * soft;
    this.pace = damp(this.pace, Math.hypot(at.x - x, at.z - z) / Math.max(dt, 0.004), 12, dt);
  }
}
