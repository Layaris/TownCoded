import * as THREE from 'three';
import { foldWings } from './creature';
import type { BoneName, PetFrame } from './petRig';

/**
 * How pets and familiars move. Nothing is recorded: paws follow the ground at the speed the animal is really going (read from
 * the scene, so whoever moves it says nothing), and when it stands it finds something to do: it sits, looks around, stretches.
 */

/** What the scene may ask for. Everything is optional: with nothing the animal looks after itself. */
export interface PetAct {
  /** `asleep` lies down, `joy` jumps, `dig` scratches the ground, `sniff` and `drink` keep the nose down. */
  mood?: 'asleep' | 'joy' | 'dig' | 'sniff' | 'drink' | null;
  /** Up on its wings. On the ground birds fold them and walk. */
  air?: boolean;
  /** Something worth looking at: the direction in the world, and how much higher than its nose (-1 down, 1 up). */
  look?: { yaw: number; up: number } | null;
  /** 1 while its AI works: it sits less and wags more. */
  eager?: number;
}

type Idle = 'stand' | 'bow' | 'sit' | 'stretch' | 'shake' | 'sniff' | 'groom' | 'tall' | 'peck' | 'preen' | 'spread';

/** What each animal does while it waits, how often, and how long each thing takes (seconds, from and to). */
const PASTIMES: Record<string, [Idle, number, number, number][]> = {
  paws: [['sit', 5, 5, 11], ['stand', 3, 2, 5], ['stretch', 1, 2.2, 2.6], ['shake', 0.7, 0.8, 0.9], ['sniff', 1.4, 1.6, 2.8], ['groom', 1.4, 2.4, 4]],
  sitter: [['stand', 4, 3, 7], ['groom', 2, 2, 3.4], ['shake', 0.7, 0.8, 0.9], ['sniff', 1, 1.6, 2.6]],
  keeper: [['stand', 5, 3, 8], ['bow', 1.6, 1.6, 2.2], ['groom', 0.5, 2, 3], ['shake', 0.25, 0.8, 0.9]],
  guest: [['stand', 1, 4, 8]],
  hopper: [['stand', 4, 2.5, 6], ['tall', 2, 2, 3.8], ['groom', 1.6, 1.8, 3], ['sniff', 2, 1.4, 2.8]],
  bird: [['stand', 3, 2, 4], ['peck', 3, 1.6, 3.2], ['preen', 1.6, 2, 3.4], ['spread', 0.8, 1.4, 2], ['shake', 0.6, 0.7, 0.8]],
  dragon: [['stand', 4, 2, 5], ['spread', 1, 1.4, 2.2], ['sniff', 1, 1.5, 2.5], ['groom', 1, 2, 3]],
  koi: [['stand', 1, 4, 8]],
  wisp: [['stand', 1, 4, 8]],
};

const TAU = Math.PI * 2;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const frac = (x: number) => x - Math.floor(x);
const wrap = (a: number) => a - Math.round(a / TAU) * TAU;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const arch = (x: number) => (x <= 0 || x >= 1 ? 0 : 4 * x * (1 - x));

/** The posture it is going to: smoothed, so that no change ever jumps. */
const POSE = {
  pitch: 0, roll: 0, yaw: 0, y: 0, squash: 1,
  headPitch: 0, headYaw: 0, headRoll: 0,
  tailPitch: 0, tailYaw: 0, curl: 0,
  front: 0, back: 0, spreadLegs: 0, arms: 0, armUp: 0,
  ears: 0, wings: 0,
  /** How much the hips follow the body: 0 paws on the ground, 1 legs carried. */
  carried: 0,
};
type Pose = typeof POSE;
const FIELDS = Object.keys(POSE) as (keyof Pose)[];

const spot = new THREE.Vector3();
const facing = new THREE.Vector3();
const size = new THREE.Vector3();
const euler = new THREE.Euler();
const turned = new THREE.Quaternion();
const hip = new THREE.Vector3();

export class PetMind {
  /** Tiles a second over the ground, smoothed. */
  speed = 0;
  private readonly pose: Pose = { ...POSE };
  private readonly rest: Record<BoneName, THREE.Vector3>;
  private readonly at = new THREE.Vector3();
  private seen = -1;
  private yaw = 0;
  private spin = 0;
  private stride = 0;
  private go = 0;
  private clock: number;
  private doing: Idle = 'stand';
  private since = 0;
  private until: number;
  private glance = { yaw: 0, pitch: 0, roll: 0, next: 0 };
  private flick = { at: -9, side: 1, next: 2 };
  private wink = { at: -9, next: 1.5 };
  private lids = 0;
  private readonly ears = { L: 0, R: 0 };
  private flap = 0;
  private beat = 1;
  private beatUntil = 0;
  private flight = 0;

  /** `random` decides what it does: two animals side by side never do the same. */
  constructor(private readonly body: PetFrame, private readonly random: () => number = Math.random) {
    const names = Object.keys(body.bones) as BoneName[];
    this.rest = Object.fromEntries(names.map((n) => [n, body.rest(n)])) as Record<BoneName, THREE.Vector3>;
    this.clock = random() * 40;
    this.until = this.clock + 1 + random() * 3;
  }

  /** Read from the scene how fast it is going, then move every bone. `now` and `dt` in seconds. */
  follow(where: THREE.Object3D, now: number, dt: number, act: PetAct | undefined) {
    const m = where.matrixWorld;
    spot.setFromMatrixPosition(m);
    facing.setFromMatrixColumn(m, 2);
    const yaw = Math.atan2(facing.x, facing.z);
    const gone = now - this.seen;
    let speed = 0;
    let spin = 0;
    if (this.seen >= 0 && gone > 0 && gone < 0.4) {
      const dx = spot.x - this.at.x, dz = spot.z - this.at.z;
      speed = Math.hypot(dx, dz) / gone;
      if (dx * facing.x + dz * facing.z < 0) speed = -speed;
      // Carried somewhere else in one go: that was not a walk.
      if (Math.abs(speed) > 14) speed = 0;
      spin = wrap(yaw - this.yaw) / gone;
    }
    this.at.copy(spot);
    this.seen = now;
    this.yaw = yaw;
    this.step(dt, speed, spin, size.setFromMatrixScale(this.body.root.matrixWorld).y, act, yaw);
  }

  /** One moment of life. `scale`: tiles for each unit of the model. */
  step(dt: number, speed: number, spin: number, scale: number, act: PetAct = {}, yaw = 0) {
    dt = Math.min(dt, 0.1);
    this.clock += dt;
    this.speed += (speed - this.speed) * ease(11, dt);
    this.spin += (clamp(spin, -7, 7) - this.spin) * ease(8, dt);
    const { build, leg, height } = this.body.shape;
    const v = Math.abs(this.speed);
    const moving = v > 0.14;
    this.go += ((moving ? 1 : 0) - this.go) * ease(moving ? 14 : 8, dt);
    const aloft = !!act.air && (build === 'bird' || build === 'dragon');
    this.flight += ((aloft ? 1 : 0) - this.flight) * ease(5, dt);
    const mood = act.mood ?? null;
    this.choose(moving || !!mood || aloft, build, act.eager ?? 0);

    const want: Pose = { ...POSE };
    this.glances(want, moving, act, yaw);
    if (mood) this.feel(want, mood);
    else if (!moving && !aloft) this.pastime(want);

    const p = this.pose;
    const quick = mood === 'joy' || this.doing === 'shake' ? 16 : 6.5;
    for (const f of FIELDS) p[f] += (want[f] - p[f]) * ease(f.startsWith('head') ? 8 : quick, dt);

    this.settle();
    this.eyes(dt, mood === 'asleep');
    // Breathing: slow asleep, a little faster when it has just run.
    const breath = Math.sin(this.clock * (mood === 'asleep' ? 1.5 : 2.6)) * (mood === 'asleep' ? 0.022 : 0.012);
    this.body.bones.body.scale.set(1 + breath * 0.6, p.squash + breath, 1 + breath * 0.6);

    if (build === 'koi') this.swim(dt, v);
    else if (build === 'wisp') this.burn(v);
    else {
      if (this.flight > 0.02) this.fly(dt, v);
      const ground = this.go * (1 - this.flight);
      if (build === 'paws') this.trot(dt, v, scale, leg, ground);
      else if (build === 'hopper') this.hop(dt, v, scale, height, ground);
      else if (build === 'bird') this.strut(dt, v, scale, leg, ground);
      else this.waddle(dt, v, scale, height, ground);
      if (mood === 'joy') this.jump(height);
      if (mood === 'dig') this.dig(leg);
      this.hips();
    }
    this.joints(build, dt);
    this.tails(mood, act.eager ?? 0);
  }

  /** Elbows, hocks and the knees of birds: they bend when a leg comes up or folds under, never when it carries. */
  private joints(build: string, dt: number) {
    const more = this.body.more;
    const { bones } = this.body;
    const leg = Math.max(0.01, this.body.shape.leg);
    if (build === 'paws' || build === 'bird') {
      for (const side of ['L', 'R'] as const) {
        const knee = more.get(`back${side}b`);
        if (knee) {
          const b = bones[`back${side}`];
          const up = clamp((b.position.y - this.rest[`back${side}`].y) / leg, 0, 0.5);
          // Lying or sitting, the foot stays flat: what the thigh turned forward the hock gives back.
          const folded = clamp(-b.rotation.x - 0.75, 0, 1);
          knee.rotation.x = build === 'bird' ? up * 3.6 : up * 2.6 + folded * 1.5;
        }
        const elbow = more.get(`front${side}b`);
        if (elbow) {
          const b = bones[`front${side}`];
          const up = clamp((b.position.y - this.rest[`front${side}`].y) / leg, 0, 0.5);
          elbow.rotation.x = up * 3 + (side === 'R' ? this.pose.armUp * -0.9 : 0);
        }
      }
    }
    // Long ears bend by themselves: the tips come after.
    for (const side of ['L', 'R'] as const) {
      const tip = more.get(`ear${side}b`);
      if (!tip) continue;
      const now = bones[`ear${side}`].rotation.x + bones.head.rotation.x * 0.4 + bones.root.position.y / this.body.shape.height;
      this.ears[side] += (now - this.ears[side]) * ease(9, dt);
      tip.rotation.x = clamp((this.ears[side] - now) * 1.6, -0.7, 0.7) + 0.03 * Math.sin(this.clock * 1.3);
    }
  }

  /** Something new to do when the last thing is over. Walking, or being asked for something, ends it. */
  private choose(busy: boolean, build: string, eager: number) {
    if (busy) {
      this.doing = 'stand';
      this.since = this.clock;
      this.until = this.clock + 0.6 + this.random() * 2;
      return;
    }
    if (this.clock < this.until) return;
    const list = PASTIMES[build]!;
    const heavy = (id: Idle, w: number) => (id === this.doing && id !== 'stand' ? 0 : id === 'sit' && eager ? w * 0.6 : w);
    let pick = this.random() * list.reduce((sum, [id, w]) => sum + heavy(id, w), 0);
    const [id, , from, to] = list.find(([name, w]) => (pick -= heavy(name, w)) <= 0) ?? list[0]!;
    this.doing = id;
    this.since = this.clock;
    this.until = this.clock + from + this.random() * (to - from);
  }

  /** Eyes on what matters, or here and there. The body leads into turns with the head. */
  private glances(want: Pose, moving: boolean, act: PetAct, yaw: number) {
    const g = this.glance;
    if (this.clock > g.next) {
      g.next = this.clock + 0.9 + this.random() * 3;
      const calm = this.random() < 0.35;
      g.yaw = calm ? 0 : (this.random() - 0.5) * 1.5;
      g.pitch = calm ? 0 : (this.random() - 0.6) * 0.4;
      g.roll = this.random() < 0.25 ? (this.random() - 0.5) * 0.5 : 0;
    }
    if (moving) {
      want.headYaw = clamp(this.spin * 0.16, -0.5, 0.5);
      want.roll = clamp(-this.spin * this.speed * 0.02, -0.14, 0.14);
      return;
    }
    const to = act.look ? wrap(act.look.yaw - yaw) : 0;
    if (act.look && Math.abs(to) < 2 && frac(this.clock / 9) < 0.72) {
      want.headYaw = clamp(to, -0.95, 0.95);
      want.headPitch = -0.42 * act.look.up;
      want.headRoll = Math.sin(this.clock * 0.7) > 0.72 ? 0.24 : 0;
    } else {
      want.headYaw = g.yaw;
      want.headPitch = g.pitch;
      want.headRoll = g.roll;
    }
  }

  private feel(want: Pose, mood: NonNullable<PetAct['mood']>) {
    const { build, leg } = this.body.shape;
    const t = this.clock;
    if (mood === 'asleep') {
      want.headYaw = want.headRoll = 0;
      want.headPitch = 0.34;
      want.ears = -0.35;
      want.tailYaw = 0.9;
      want.curl = 0.8;
      if (build === 'paws') Object.assign(want, { y: -leg * 0.74, front: -1.42, back: -1.3, carried: 1, roll: 0.05, tailPitch: -0.25 });
      else if (build === 'hopper') Object.assign(want, { squash: 0.84, headPitch: 0.24, arms: -0.3 });
      else if (build === 'bird') Object.assign(want, { y: -leg * 0.55, headYaw: 1.5, headPitch: 0.5, carried: 0 });
      else Object.assign(want, { squash: 0.93, roll: 0.05, arms: -0.2 });
    } else if (mood === 'joy') Object.assign(want, { headPitch: -0.25, headYaw: Math.sin(t * 9) * 0.25, ears: 0.12, wings: 0.6 });
    else if (mood === 'dig') {
      const nod = Math.sin(t * 13) * 0.08;
      Object.assign(want, { headPitch: 0.5 + nod, headYaw: 0, headRoll: 0, tailPitch: 0.3, arms: -0.5 });
      if (build === 'paws') Object.assign(want, { pitch: 0.16, y: -leg * 0.12 });
      else want.pitch = 0.2;
    } else {
      const nod = mood === 'drink' ? Math.sin(t * 7) * 0.09 : Math.sin(t * 15) * 0.05;
      Object.assign(want, { pitch: build === 'paws' ? 0.12 : 0.24, headPitch: 0.62 + nod, headYaw: mood === 'sniff' ? Math.sin(t * 1.9) * 0.35 : 0, headRoll: 0, tailPitch: 0.15, y: build === 'paws' ? -leg * 0.1 : 0 });
    }
  }

  private pastime(want: Pose) {
    const { build, leg } = this.body.shape;
    const t = this.clock - this.since;
    const long = this.until - this.since;
    // In and out of each thing, so that it never stops halfway.
    const e = smoothstep(t, 0, 0.35) * (1 - smoothstep(t, long - 0.3, long));
    switch (this.doing) {
      case 'sit': {
        // Down on its hind legs, front paws straight.
        const { frontL, backL } = this.rest;
        const pitch = -Math.asin(clamp((leg * 0.62) / Math.max(0.01, frontL.z - backL.z), 0, 0.62));
        want.pitch = pitch;
        want.back = -1.25;
        want.carried = 1;
        want.headPitch -= pitch * 0.8;
        want.tailPitch = pitch * 0.55;
        want.tailYaw = 0.35;
        break;
      }
      case 'stretch':
        want.pitch = 0.3 * e;
        want.y = -leg * 0.34 * e;
        want.front = -0.95 * e;
        want.headPitch = -0.45 * e;
        want.headYaw = want.headRoll = 0;
        want.tailPitch = 0.4 * e;
        break;
      case 'shake': {
        const s = Math.sin(this.clock * 34) * (1 - t / long);
        want.roll = s * 0.24;
        want.headRoll = Math.sin(this.clock * 34 - 0.9) * 0.4 * (1 - t / long);
        want.ears = s * 0.5;
        want.headYaw = 0;
        break;
      }
      case 'sniff':
        want.pitch = (build === 'paws' ? 0.12 : 0.18) * e;
        want.headPitch = (0.52 + Math.sin(this.clock * 16) * 0.045) * e;
        want.headYaw = Math.sin(t * 1.7) * 0.5 * e;
        want.headRoll = 0;
        break;
      case 'groom':
        // One paw to the face, again and again; the ones that sit use both.
        want.armUp = e;
        want.headPitch = (0.34 + Math.sin(this.clock * 9) * 0.1) * e;
        want.headYaw = build === 'paws' ? 0.35 * e : 0;
        want.headRoll = Math.sin(this.clock * 4.5) * 0.12 * e;
        break;
      case 'bow':
        // Welcome! A small bow over the counter, and up again with a nod.
        want.pitch = 0.16 * e;
        want.headPitch = 0.42 * e;
        want.headYaw = want.headRoll = 0;
        want.ears = -0.12 * e;
        break;
      case 'tall':
        want.pitch = -0.2 * e;
        want.squash = 1 + 0.07 * e;
        want.arms = -0.5 * e;
        want.ears = 0.18 * e;
        want.headPitch = -0.1 * e;
        break;
      case 'peck': {
        const nod = arch(frac(t * 1.25) * 1.7);
        want.headPitch = lerp(0.45, 1.25, nod) * e;
        want.headYaw = 0.2 * Math.sin(Math.floor(t * 1.25) * 2.4) * e;
        want.headRoll = 0;
        want.pitch = 0.3 * e;
        break;
      }
      case 'preen':
        want.headYaw = (1.35 + Math.sin(this.clock * 11) * 0.09) * e;
        want.headPitch = 0.42 * e;
        want.wings = 0.16 * e;
        break;
      case 'spread':
        want.wings = 0.9 * e;
        want.headPitch = -0.2 * e;
        want.pitch = -0.1 * e;
        break;
      case 'stand':
    }
  }

  /** The posture on the bones, before the gait. */
  private settle() {
    const { bones, shape } = this.body;
    const p = this.pose;
    const { root, body, head, earL, earR, frontL, frontR, backL, backR, wingL, wingR } = bones;
    root.position.copy(this.rest.root);
    root.rotation.set(0, 0, 0);
    body.position.copy(this.rest.body);
    body.position.y += p.y;
    body.rotation.set(p.pitch, p.yaw, p.roll);
    head.position.copy(this.rest.head);
    // The nose keeps its own level while the back leans.
    head.rotation.set(p.headPitch, p.headYaw, p.headRoll, 'YXZ');
    const f = this.flick;
    if (this.clock > f.next) Object.assign(f, { at: this.clock, side: this.random() < 0.5 ? -1 : 1, next: this.clock + 1.4 + this.random() * 5 });
    const twitch = Math.sin(clamp((this.clock - f.at) / 0.24, 0, 1) * TAU) * 0.3;
    earL.rotation.set(p.ears - (f.side < 0 ? Math.abs(twitch) : 0), 0, f.side < 0 ? twitch : 0);
    earR.rotation.set(p.ears - (f.side > 0 ? Math.abs(twitch) : 0), 0, f.side > 0 ? twitch : 0);
    const seated = shape.build !== 'paws';
    for (const [side, front, back] of [[-1, frontL, backL], [1, frontR, backR]] as const) {
      front.position.copy(side < 0 ? this.rest.frontL : this.rest.frontR);
      back.position.copy(side < 0 ? this.rest.backL : this.rest.backR);
      front.rotation.set(seated ? p.arms : p.front, 0, 0);
      back.rotation.set(p.back, 0, 0);
      if (p.armUp > 0.01 && shape.build !== 'bird' && (seated || side > 0)) {
        const rub = Math.sin(this.clock * 9 + (seated ? side * 0.6 : 0)) * 0.22;
        front.rotation.x -= p.armUp * ((seated ? 1.5 : 1.15) + rub);
        if (!seated) front.position.y += p.armUp * shape.leg * 0.12;
        front.rotation.z = seated ? side * p.armUp * -0.35 : 0;
      }
    }
    this.wings(wingL, wingR, p.wings, 0);
  }

  /** They blink, and asleep they close. */
  private eyes(dt: number, asleep: boolean) {
    const w = this.wink;
    if (this.clock > w.next) Object.assign(w, { at: this.clock, next: this.clock + (this.random() < 0.2 ? 0.35 : 1.8 + this.random() * 4.5) });
    this.lids += ((asleep ? 1 : 0) - this.lids) * ease(5, dt);
    const shut = Math.max(this.lids, Math.sin(Math.PI * clamp((this.clock - w.at) / 0.17, 0, 1)));
    this.body.bones.eyes.scale.y = 1 - 0.87 * shut;
  }

  /** Quadrupeds sit and lie with their hips, but keep the paws down for everything smaller. */
  private hips() {
    const { bones, shape } = this.body;
    const c = this.pose.carried;
    turned.setFromEuler(euler.set(this.pose.pitch, this.pose.yaw, this.pose.roll));
    for (const name of ['frontL', 'frontR', 'backL', 'backR'] as const) {
      const bone = bones[name];
      const rest = this.rest[name];
      // Arms hang from the chest of whoever sits upright; feet and paws stay where they are.
      const follow = shape.build !== 'paws' ? (name.startsWith('front') ? 1 : c) : c;
      if (follow < 0.01) {
        if (shape.build === 'paws' && name.startsWith('back')) {
          hip.copy(rest).sub(this.rest.body).applyQuaternion(turned);
          bone.position.y += Math.max(0, hip.y + this.rest.body.y - rest.y) * 0.5;
        }
        continue;
      }
      hip.copy(rest).sub(this.rest.body).applyQuaternion(turned).add(bones.body.position).sub(rest);
      bone.position.addScaledVector(hip, follow);
      if (shape.build !== 'paws') bone.quaternion.premultiply(turned);
    }
  }

  /** Four paws. While a paw is down it goes back exactly as fast as the ground passes. */
  private trot(dt: number, v: number, scale: number, leg: number, go: number) {
    const { bones } = this.body;
    if (go < 0.01) return;
    const swing = clamp(0.3 + v * 0.13, 0.3, 0.72);
    const duty = v > 2.6 ? 0.42 : 0.56;
    const ground = (2 * leg * scale * Math.sin(swing)) / duty;
    this.stride += dt * Math.min(v / ground, 4.4) * Math.sign(this.speed || 1);
    const run = smoothstep(v, 2.4, 3.4);
    const walk = 1 - smoothstep(v, 0.7, 1.3);
    const legs = [
      ['backL', 0, 0, 0], ['frontL', 0.25, 0.5, 0.52], ['backR', 0.5, 0.5, 0.1], ['frontR', 0.75, 1, 0.64],
    ] as const;
    for (const [name, slow, trot, gallop] of legs) {
      const u = frac(this.stride + lerp(lerp(trot, slow, walk), gallop, run));
      const down = u < duty;
      const k = down ? u / duty : (u - duty) / (1 - duty);
      const angle = down ? lerp(-swing, swing, k) : lerp(swing, -swing, k * k * (3 - 2 * k));
      const bone = bones[name];
      bone.rotation.x += angle * go;
      // A straight leg on a slant is shorter: the body does not go up and down for it.
      bone.position.y += go * (down ? -leg * (1 - Math.cos(angle)) * 0.35 : leg * 0.3 * Math.sin(Math.PI * k));
    }
    const wave = this.stride * TAU;
    const { root, body, head } = bones;
    root.position.y += go * run * leg * 0.55 * Math.max(0, Math.sin(wave + 0.9));
    body.position.y += go * leg * 0.05 * Math.sin(wave * 2 - 0.6);
    body.rotation.z += go * 0.045 * Math.sin(wave);
    body.rotation.y += go * 0.05 * Math.sin(wave + 0.6);
    body.rotation.x += go * run * 0.15 * Math.sin(wave - 0.3);
    head.rotation.x += go * (0.05 * Math.sin(wave * 2 + 0.7) - run * 0.12 * Math.sin(wave - 0.3));
    head.rotation.y -= go * 0.05 * Math.sin(wave + 0.6);
    for (const ear of [bones.earL, bones.earR]) ear.rotation.x -= go * (0.1 * Math.min(1, v / 3) + 0.08 * Math.sin(wave * 2));
  }

  /** Rabbits: a push with the feet, a flight, a landing. A hop once begun is always finished. */
  private hop(dt: number, v: number, scale: number, height: number, go: number) {
    const { bones } = this.body;
    const up = 0.6;
    const long = scale * height * (0.55 + v * 0.16);
    const u0 = frac(this.stride);
    const rate = go > 0.3 ? clamp(v / long, 1.5, 3.3) : u0 > 0.02 && u0 < 0.98 ? 2 : 0;
    this.stride += dt * rate;
    const u = frac(this.stride);
    if (rate === 0) {
      this.stride = Math.floor(this.stride + 0.05);
      return;
    }
    const q = u / up;
    const { root, body, head } = bones;
    if (u < up) {
      root.position.y += height * clamp(0.1 + v * 0.05, 0.1, 0.26) * arch(q);
      const lean = lerp(-0.34, 0.3, smoothstep(q, 0.1, 0.95)) * Math.sin(Math.PI * clamp(q * 1.15 + 0.08, 0, 1));
      body.rotation.x += lean;
      head.rotation.x -= lean * 0.65;
      body.scale.y *= 1 + 0.07 * Math.sin(Math.PI * q);
      const kick = lerp(1.05, -0.35, smoothstep(q, 0.15, 0.9));
      for (const n of ['backL', 'backR'] as const) {
        bones[n].rotation.x += kick * Math.sin(Math.PI * clamp(q + 0.12, 0, 1));
        bones[n].position.z -= height * 0.05 * Math.sin(Math.PI * q) * (q < 0.5 ? 1 : 0.2);
      }
      for (const n of ['frontL', 'frontR'] as const) bones[n].rotation.x += lerp(0.5, -0.95, q) * Math.sin(Math.PI * q);
      for (const n of ['earL', 'earR'] as const) bones[n].rotation.x += -0.6 * Math.sin(Math.PI * clamp(q * 0.85, 0, 1)) ;
    } else {
      const k = (u - up) / (1 - up);
      const crouch = Math.sin(Math.PI * k);
      body.scale.y *= 1 - 0.13 * crouch;
      head.rotation.x += 0.1 * crouch;
      for (const n of ['earL', 'earR'] as const) bones[n].rotation.x += 0.26 * crouch * (1 - k);
    }
  }

  /** Tanuki, red pandas and small dragons on the ground: from one foot to the other, arms swinging. */
  private waddle(dt: number, v: number, scale: number, height: number, go: number) {
    if (go < 0.01) return;
    const { bones } = this.body;
    const step = height * 0.17;
    this.stride += dt * Math.min(v / (4 * step * scale), 3.4) * Math.sign(this.speed || 1);
    for (const [side, foot, arm] of [[-1, bones.backL, bones.frontL], [1, bones.backR, bones.frontR]] as const) {
      const u = frac(this.stride + (side < 0 ? 0 : 0.5));
      const down = u < 0.5;
      const k = down ? u * 2 : (u - 0.5) * 2;
      foot.position.z += go * step * (down ? lerp(1, -1, k) : lerp(-1, 1, k * k * (3 - 2 * k)));
      foot.position.y += go * (down ? 0 : height * 0.075 * Math.sin(Math.PI * k));
      foot.rotation.x += go * (down ? (k > 0.7 ? (k - 0.7) * 1.2 : 0) : lerp(0.36, -0.4, k));
      arm.rotation.x += go * (0.15 + 0.5 * Math.sin((this.stride + (side < 0 ? 0.25 : 0.75)) * TAU));
    }
    const wave = this.stride * TAU;
    const { root, body, head } = bones;
    root.position.y += go * height * 0.022 * Math.abs(Math.sin(wave));
    // The weight goes over the foot that is down.
    body.rotation.z += go * 0.12 * Math.sin(wave);
    body.rotation.y += go * 0.13 * Math.cos(wave);
    body.rotation.x += go * 0.05;
    head.rotation.z -= go * 0.07 * Math.sin(wave);
    head.rotation.y -= go * 0.1 * Math.cos(wave);
  }

  /** Birds on foot: two legs, and the head that goes forward in steps. */
  private strut(dt: number, v: number, scale: number, leg: number, go: number) {
    if (go < 0.01) return;
    const { bones, shape } = this.body;
    const swing = 0.52;
    this.stride += dt * Math.min(v / (4 * leg * scale * Math.sin(swing)), 4.2) * Math.sign(this.speed || 1);
    for (const [bone, half] of [[bones.backL, 0], [bones.backR, 0.5]] as const) {
      const u = frac(this.stride + half);
      const down = u < 0.5;
      const k = down ? u * 2 : (u - 0.5) * 2;
      bone.rotation.x += go * (down ? lerp(-swing, swing, k) : lerp(swing, -swing, k * k * (3 - 2 * k)));
      bone.position.y += go * (down ? 0 : leg * 0.24 * Math.sin(Math.PI * k));
    }
    const wave = this.stride * TAU;
    const jerk = frac(this.stride * 2);
    bones.head.position.z += go * shape.height * 0.05 * (jerk < 0.3 ? lerp(-1, 1, jerk / 0.3) : lerp(1, -1, (jerk - 0.3) / 0.7));
    bones.body.rotation.z += go * 0.06 * Math.sin(wave);
    bones.body.position.y += go * leg * 0.05 * Math.abs(Math.sin(wave));
  }

  /** On the wing: a few beats, a glide, legs trailing behind. */
  private fly(dt: number, v: number) {
    const { bones, shape } = this.body;
    const small = shape.leg / shape.height < 0.15;
    const f = this.flight;
    if (this.clock > this.beatUntil) {
      this.beat = this.beat > 0.5 ? 0.12 : 1;
      this.beatUntil = this.clock + (this.beat > 0.5 ? 1.2 + this.random() * 1.8 : 0.5 + this.random() * 0.7);
    }
    this.flap += dt * TAU * (shape.build === 'dragon' ? 2.7 : small ? 5.4 : 2.3) * lerp(0.55, 1, this.beat);
    const power = lerp(0.18, 1, this.beat);
    this.wings(bones.wingL, bones.wingR, lerp(this.pose.wings, 1, f), f * power);
    const { root, body, head } = bones;
    // The body goes up while the wings go down.
    root.position.y += f * power * shape.height * 0.035 * -Math.sin(this.flap - 0.5);
    body.rotation.x += f * clamp(0.06 + v * 0.1, 0, 0.42);
    head.rotation.x -= f * clamp(0.04 + v * 0.08, 0, 0.34);
    body.rotation.z += f * clamp(-this.spin * 0.12, -0.35, 0.35);
    const trail = shape.build === 'dragon' ? 0.55 : 1.15;
    bones.backL.rotation.x += f * (trail + 0.07 * Math.sin(this.clock * 3));
    bones.backR.rotation.x += f * (trail + 0.07 * Math.sin(this.clock * 3 + 1));
    if (shape.build === 'dragon') for (const n of ['frontL', 'frontR'] as const) bones[n].rotation.x += f * (0.35 + 0.1 * Math.sin(this.flap - 1));
  }

  /** `open` from folded to spread, `power` how wide each beat is. */
  private wings(left: THREE.Bone, right: THREE.Bone, open: number, power: number) {
    left.position.copy(this.rest.wingL);
    right.position.copy(this.rest.wingR);
    foldWings(this.body, open, power, this.flap);
  }

  /** Koi: a wave that starts at the nose and grows down to the tail. */
  private swim(dt: number, v: number) {
    const { bones } = this.body;
    this.stride += dt * (0.8 + v * 1.3);
    const w = this.stride * TAU;
    const wide = 1 + Math.min(0.6, v * 0.4);
    bones.body.rotation.y += 0.07 * wide * Math.sin(w - 0.6);
    bones.body.rotation.z += clamp(-this.spin * 0.12, -0.4, 0.4);
    bones.head.rotation.set(0, 0.11 * wide * Math.sin(w), 0);
    bones.tail.rotation.set(0, 0.24 * wide * Math.sin(w - 1.5) - clamp(this.spin * 0.08, -0.4, 0.4), 0);
    bones.tip.rotation.set(0, 0.42 * wide * Math.sin(w - 2.6), 0);
    this.body.more.get('end')?.rotation.set(0, 0.38 * wide * Math.sin(w - 3.4), 0);
    for (const [side, fin] of [[-1, bones.wingL], [1, bones.wingR]] as const) fin.rotation.set(0.12 * Math.sin(w * 0.5 + side), 0, side * (0.12 + 0.3 * Math.sin(w * 0.75)));
  }

  /** A little flame: it sways, stretches and never keeps still. */
  private burn(v: number) {
    const { bones } = this.body;
    const t = this.clock;
    const lick = Math.sin(t * 5.3) * 0.5 + Math.sin(t * 8.9 + 1.3) * 0.3;
    bones.body.scale.set(1 - lick * 0.025, 1 + lick * 0.05, 1 - lick * 0.025);
    bones.body.rotation.z += 0.05 * Math.sin(t * 1.7);
    bones.tail.rotation.set(-Math.min(0.7, v * 0.32) + 0.07 * Math.sin(t * 3.1), 0.15 * Math.sin(t * 1.1), 0.17 * Math.sin(t * 2.7));
    bones.tip.rotation.set(-Math.min(0.6, v * 0.3) + 0.12 * Math.sin(t * 4.3 + 1), 0, 0.3 * Math.sin(t * 3.7 - 0.9));
    this.body.more.get('end')?.rotation.set(0.12 * Math.sin(t * 5.1), 0, 0.34 * Math.sin(t * 4.4 - 1.8));
    for (const [side, tongue] of [[-1, bones.wingL], [1, bones.wingR]] as const) {
      tongue.rotation.set(0.1 * Math.sin(t * 3.9 + side), 0, side * (-0.08 + 0.16 * Math.sin(t * 4.6 + side * 1.4)));
      tongue.scale.y = 1 + 0.12 * Math.sin(t * 6.1 + side * 2);
    }
  }

  private jump(height: number) {
    const { bones, shape } = this.body;
    const u = frac(this.clock / 0.46);
    const q = clamp((u - 0.22) / 0.68, 0, 1);
    const crouch = u < 0.22 ? Math.sin((Math.PI * u) / 0.22) : u > 0.9 ? Math.sin((Math.PI * (u - 0.9)) / 0.1) : 0;
    bones.root.position.y += height * 0.24 * arch(q);
    bones.root.rotation.z += 0.12 * Math.sin(this.clock * 14);
    bones.body.scale.y *= 1 - 0.12 * crouch + 0.06 * arch(q);
    const tuck = arch(q);
    for (const n of ['frontL', 'frontR'] as const) bones[n].rotation.x -= tuck * (shape.build === 'paws' ? 0.7 : 1.5);
    for (const n of ['backL', 'backR'] as const) bones[n].rotation.x += tuck * 0.55;
    if (shape.build === 'bird' || shape.build === 'dragon') this.wings(bones.wingL, bones.wingR, 0.9, 0.7);
  }

  private dig(leg: number) {
    const { bones, shape } = this.body;
    const pair = shape.build === 'bird' ? (['backL', 'backR'] as const) : (['frontL', 'frontR'] as const);
    pair.forEach((n, i) => {
      const u = frac(this.clock * 3.4 + i * 0.5);
      bones[n].rotation.x += u < 0.4 ? lerp(-0.95, 0.65, u / 0.4) : lerp(0.65, -0.95, (u - 0.4) / 0.6);
      bones[n].position.y += u < 0.4 ? 0 : leg * 0.3 * Math.sin((Math.PI * (u - 0.4)) / 0.6);
    });
    bones.body.rotation.z += 0.05 * Math.sin(this.clock * 3.4 * TAU);
  }

  /** The tail says how it feels, and follows a little late. */
  private tails(mood: PetAct['mood'], eager: number) {
    const { build } = this.body.shape;
    if (build === 'koi' || build === 'wisp') return;
    const { tail, tip } = this.body.bones;
    const p = this.pose;
    const t = this.clock;
    const happy = mood === 'joy' || mood === 'dig' ? 1 : mood === 'asleep' ? 0 : eager * 0.6;
    const slow = build === 'bird' ? 0.05 : 0.2;
    const quick = build === 'bird' ? 0.18 : 0.42;
    const wag = (late: number) => lerp(slow * Math.sin(t * 1.5 - late) + slow * 0.4 * Math.sin(t * 0.63 - late), quick * Math.sin(t * 11 - late), happy);
    const alive = mood === 'asleep' ? 0.15 : 1;
    const gait = this.go * 0.14 * Math.sin(this.stride * TAU);
    tail.position.copy(this.rest.tail);
    tail.rotation.set(p.tailPitch + this.go * 0.1, p.tailYaw * 0.5 + alive * wag(0) + gait - clamp(this.spin * 0.07, -0.4, 0.4), 0);
    if (this.body.more) {
      this.body.more.get('end')?.rotation.set(alive * 0.08 * Math.sin(t * 1.9 - 1.1), p.tailYaw * p.curl * 0.6 + alive * wag(1.8) * 1.3 + gait, 0);
      // More tails move each in its own time, like fingers in the water.
      for (let i = 2; i < 10; i++) {
        const first = this.body.more.get(`tail${i}`);
        if (!first) break;
        const own = t + i * 1.7;
        first.rotation.set(tail.rotation.x + 0.09 * Math.sin(own * 1.3), tail.rotation.y + 0.10 * Math.sin(own * 1.1), 0);
        this.body.more.get(`tip${i}`)?.rotation.set(0.10 * Math.sin(own * 1.3 - 0.9), p.tailYaw * (0.5 + p.curl) + alive * wag(0.9 + i * 0.5) * 1.1 + gait, 0);
        this.body.more.get(`end${i}`)?.rotation.set(0.12 * Math.sin(own * 1.3 - 1.8), p.tailYaw * p.curl * 0.5 + alive * wag(1.8 + i * 0.5) * 1.2, 0);
      }
    }
    tip.rotation.set(p.tailPitch * 0.4 + alive * 0.06 * Math.sin(t * 1.9), p.tailYaw * (0.5 + p.curl) + alive * wag(0.9) * 1.25 + gait, 0);
  }
}
