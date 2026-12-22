import * as THREE from 'three';

/**
 * How the mounts move. Nothing here is a recorded animation: paws are placed on the ground at the pace the mount is really
 * going, and the body, the tails and the mane follow. The skeletons come from scripts/mounts (see its README for the names).
 */
export interface Ride {
  /** Tiles a second over the ground. */
  speed: number;
  /** Radians a second, positive to the left (the direction yaw grows). */
  turn: number;
  /** Height above the ground and how fast it changes. */
  y: number;
  vy: number;
  /** In the open air, or kept up by its own magic (dragon, koi, a cloud under the paws). */
  air: boolean;
  /** 1 lying down in the stable, eyes closed. */
  rest: number;
  yaw: number;
  calm?: boolean;
  /** Its voice: 1 when it starts, 0 when it is over. */
  roar: number;
}

export const stillRide = (): Ride => ({ speed: 0, turn: 0, y: 0, vy: 0, air: false, rest: 0, yaw: 0, roar: 0 });

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;

/** One leg is upper, lower, foot, paw: it bends in the plane the animal walks in, always on its own side. */
interface Leg {
  bones: [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone];
  front: boolean;
  side: number;
  /** Lengths and rest angles in the walking plane. */
  long: [number, number];
  rest: [number, number];
  bend: number;
  foot: THREE.Vector2;
  /** Where the paw stands at rest, from the root. */
  home: THREE.Vector3;
  /** From its start (a hip or a shoulder) the leg goes this far down. */
  tall: number;
}

interface Chain {
  bones: THREE.Bone[];
  side: number;
  mane: boolean;
  yaw: Float32Array;
  yawV: Float32Array;
  pitch: Float32Array;
  pitchV: Float32Array;
}

/** Walk, trot, gallop: when each paw lands in the stride, how long it stays down, how high it goes, how long the stride is. */
interface Gait { at: [number, number, number, number]; duty: number; lift: number; stride: number; bob: number; flex: number }
const WALK: Gait = { at: [0.25, 0.75, 0, 0.5], duty: 0.64, lift: 0.13, stride: 1.25, bob: 0.018, flex: 0.02 };
const TROT: Gait = { at: [0.5, 1, 0, 0.5], duty: 0.44, lift: 0.2, stride: 2.0, bob: 0.05, flex: 0.035 };
const GALLOP: Gait = { at: [0.46, 0.6, 0, 0.12], duty: 0.3, lift: 0.38, stride: 3.7, bob: 0.13, flex: 0.27 };

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const q = new THREE.Quaternion();
const r = new THREE.Quaternion();
const m = new THREE.Matrix4();
const euler = new THREE.Euler();
const plane = (y: number, z: number) => Math.atan2(z, y);
const wrap = (a: number) => a - Math.round(a / TAU) * TAU;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class MountRig {
  readonly bones = new Map<string, THREE.Bone>();
  readonly root: THREE.Bone;
  /** Where the rider sits, from the root of the mount, kept up to date by `step`. */
  readonly seat = new THREE.Vector3();
  readonly lean = new THREE.Quaternion();
  private readonly at = new Map<THREE.Bone, THREE.Vector3>();
  private readonly legs: Leg[] = [];
  /** Legs of a flyer: they only hang and paddle. */
  private readonly paddles: { bones: THREE.Bone[]; front: boolean; side: number }[] = [];
  private readonly chains: Chain[] = [];
  private readonly body: THREE.Bone[] = [];
  private readonly saddle: THREE.Bone;
  private readonly saddleAt = new THREE.Vector3();
  private readonly seatRest: THREE.Vector3;
  private phase = Math.random();
  private time = Math.random() * 40;
  private speed = 0;
  private turn = 0;
  private air = 0;
  private climb = 0;
  private squash = 0;
  private squashV = 0;
  private rest = 0;
  private wasAir = false;
  private fall = 0;
  private gaze = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, next: 2 };
  private twitch = { side: 0, at: 9, next: 3 };
  private blink = 3;
  /** Steps that touch the ground since the last look, for the sound and the prints: x, z from the root. */
  readonly steps: { x: number; z: number; front: boolean; side: number }[] = [];
  /** The road behind a flyer: place, height and heading, newest first. */
  private readonly trail: { x: number; y: number; z: number; yaw: number; pitch: number }[] = [];
  private readonly here = { x: 0, y: 0, z: 0 };
  private readonly spans: number[] = [];
  /** How much a long body bends: 1 a dragon, less a fish. */
  private supple = 1;

  constructor(model: THREE.Object3D, seat: [number, number, number]) {
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone);
    });
    const bone = (n: string) => this.bones.get(n);
    this.root = bone('root') ?? bone('b0')!;
    const place = (b: THREE.Object3D | null): THREE.Vector3 => {
      const p = new THREE.Vector3();
      for (let o = b; o && o !== model; o = o.parent) p.add(o.position);
      return p;
    };
    for (const b of this.bones.values()) this.at.set(b, b.position.clone());
    this.seatRest = new THREE.Vector3(...seat);
    for (let i = 0; bone(`b${i}`); i++) {
      const b = bone(`b${i}`)!;
      b.rotation.order = 'YXZ';
      this.body.push(b);
      if (i) this.spans.push(b.position.length());
    }
    this.supple = this.body.length > 10 ? 1 : 0.42;
    // The saddle is tied to the nearest piece of the back.
    const backs = this.body.length ? this.body : ['hips', 'spine', 'chest'].map((n) => bone(n)!).filter(Boolean);
    this.saddle = backs.filter((b) => place(b).z >= this.seatRest.z - 0.001).at(this.body.length ? -1 : 0) ?? backs[0]!;
    if (!this.body.length) this.saddle = bone('spine') ?? this.saddle;
    this.saddleAt.copy(this.seatRest).sub(place(this.saddle));
    for (const [prefix, front] of [['f', true], ['h', false]] as const)
      for (const side of [1, -1]) {
        const s = side > 0 ? 'L' : 'R';
        const bones = ['a', 'b', 'c', 'd'].map((k) => bone(`${prefix}${k}${s}`));
        if (this.body.length) {
          const there = bones.filter((b): b is THREE.Bone => !!b);
          if (there.length) this.paddles.push({ bones: there, front, side });
          continue;
        }
        if (bones.some((b) => !b)) continue;
        const [, lower, foot, paw] = bones as Leg['bones'];
        const a = plane(lower.position.y, lower.position.z), c = plane(foot.position.y, foot.position.z);
        const top = place(bones[0]!), home = place(paw);
        const reach = plane(lower.position.y + foot.position.y, lower.position.z + foot.position.z);
        this.legs.push({
          bones: bones as Leg['bones'], front, side,
          long: [Math.hypot(lower.position.y, lower.position.z), Math.hypot(foot.position.y, foot.position.z)],
          rest: [a, c], bend: Math.sign(wrap(a - reach)) || 1, foot: new THREE.Vector2(paw.position.y, paw.position.z), home, tall: top.y - home.y,
        });
      }
    for (const [prefix, mane] of [['tailM', false], ['tailL', false], ['tailR', false], ['maneM', true], ['maneL', true], ['maneR', true], ['beard', true], ['whiskL', true], ['whiskR', true], ['finL', true], ['finR', true]] as const) {
      const bones: THREE.Bone[] = [];
      for (let i = 0; bone(`${prefix}${i}`); i++) bones.push(bone(`${prefix}${i}`)!);
      if (!bones.length) continue;
      const n = bones.length;
      this.chains.push({ bones, mane, side: prefix.endsWith('L') ? 1 : prefix.endsWith('R') ? -1 : 0, yaw: new Float32Array(n), yawV: new Float32Array(n), pitch: new Float32Array(n), pitchV: new Float32Array(n) });
    }
  }

  /** Everything back to the pose it was sculpted in. */
  private reset() {
    for (const [b, p] of this.at) {
      b.position.copy(p);
      b.quaternion.identity();
    }
  }

  step(dt: number, ride: Ride) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.steps.length = 0;
    this.speed += (ride.speed - this.speed) * ease(10, dt);
    this.turn += (clamp(ride.turn, -5, 5) - this.turn) * ease(7, dt);
    this.air += ((ride.air ? 1 : 0) - this.air) * ease(ride.air ? 16 : 22, dt);
    this.climb += (clamp(ride.vy, -9, 9) - this.climb) * ease(12, dt);
    this.rest += (ride.rest - this.rest) * ease(2.2, dt);
    if (ride.air) this.fall = ride.vy;
    // Touching the ground: the legs give way as much as the fall was long, then push back.
    if (this.wasAir && !ride.air) this.squashV -= clamp(-this.fall * 0.42, 0.4, 3.4);
    this.wasAir = ride.air;
    for (let left = dt; left > 0; left -= 0.012) {
      const h = Math.min(left, 0.012);
      this.squashV += (-this.squash * 210 - this.squashV * 17) * h;
      this.squash += this.squashV * h;
    }
    this.reset();
    if (this.body.length) this.swim(dt, ride);
    else this.walk(dt, ride);
    this.face(dt, ride);
    this.sway(dt, ride);
    this.root.parent!.updateWorldMatrix(true, false);
    this.root.updateMatrixWorld(true);
    // The seat, as the mount's own group sees it.
    m.copy(this.root.parent!.matrixWorld).invert().multiply(this.saddle.matrixWorld);
    this.seat.copy(this.saddleAt).applyMatrix4(m);
    this.lean.setFromRotationMatrix(m);
  }

  private get(name: string) {
    return this.bones.get(name);
  }

  private walk(dt: number, ride: Ride) {
    const s = this.speed;
    const going = smoothstep(s, 0.15, 1.1) * (1 - this.air);
    const trot = smoothstep(s, 2.3, 3.6), run = smoothstep(s, 5.0, 7.0);
    const mix = (k: 'duty' | 'lift' | 'stride' | 'bob' | 'flex') => lerp(lerp(WALK[k], TROT[k], trot), GALLOP[k], run);
    const tall = this.legs.reduce((a, l) => a + l.tall, 0) / (this.legs.length || 1);
    const size = tall / 0.93;
    // A slower walk is made of shorter steps.
    const stride = mix('stride') * size * clamp(0.5 + s / 2.6, 0.5, 1);
    const duty = mix('duty');
    const before = this.phase;
    this.phase += (Math.max(s, ride.air ? 2 : 0) / stride) * dt;
    const p = this.phase;
    const beat = p * TAU;
    const bob = mix('bob') * going * size, flex = mix('flex') * going;
    const root = this.root, hips = this.get('hips'), spine = this.get('spine'), chest = this.get('chest');
    const breath = Math.sin(this.time * 1.7) * (1 - going);
    const calm = 1 - going;
    // Standing: the weight goes from one side to the other, slowly.
    const shift = Math.sin(this.time * 0.43) * 0.028 * calm * (1 - this.rest) * (1 - this.air);
    const lying = this.rest * (1 - this.air);
    const down = tall * 0.6 * lying;
    const wave = lerp(Math.cos(beat * 2), -Math.cos(beat + 0.55), run);
    root.position.x += shift;
    root.position.y += wave * bob + this.squash * 0.55 - down + breath * 0.006;
    const hurry = smoothstep(s, 1, 7);
    const lean = -clamp(this.turn * s * 0.0135, -0.24, 0.24) * (1 - this.air * 0.4);
    root.rotation.z = lean;
    // Up on the jump, nose down on the way back.
    const pitch = clamp(-this.climb * 0.055, -0.42, 0.34) * this.air;
    root.rotation.x = pitch + Math.sin(beat + 0.3) * 0.085 * run * going - this.squash * 0.25;
    const bend = clamp(this.turn * 0.075, -0.3, 0.3) * (1 - lying);
    const gather = Math.sin(beat - 0.4) * flex + this.air * clamp(this.climb * 0.02, -0.08, 0.12);
    if (hips) hips.rotation.set(gather + breath * 0.004, -bend * 0.6, 0);
    if (spine) spine.rotation.set(-gather * 0.7, bend * 0.7, Math.sin(beat) * 0.035 * going * (1 - run));
    if (chest) chest.rotation.set(-gather * 0.75 - breath * 0.012 + lying * 0.05, bend * 0.7, 0);

    root.updateMatrix();
    for (const l of this.legs) {
      const n = (l.front ? 0 : 2) + (l.side > 0 ? 0 : 1);
      const [a, b] = [WALK.at[n]!, TROT.at[n]!];
      const start = lerp(a + wrapTurn(b - a) * trot, a + wrapTurn(GALLOP.at[n]! - a), run);
      const u = frac(p + start);
      if (going > 0.6 && !ride.air && frac(before + start) > u && this.phase !== before) this.steps.push({ x: l.home.x, z: l.home.z + (stride * duty) / 2, front: l.front, side: l.side });
      const half = (stride * duty) / 2;
      let z: number, y = 0, foot: number, curl = 0;
      if (u < duty) {
        const k = u / duty;
        z = half * (1 - 2 * k);
        // The heel comes up before the paw leaves.
        foot = lerp(-0.1, 0.12, k) + smoothstep(k, 0.62, 1) * 0.55;
        curl = smoothstep(k, 0.7, 1) * 0.3;
        y = smoothstep(k, 0.8, 1) * 0.03;
      } else {
        const k = (u - duty) / (1 - duty);
        const t = k * k * (3 - 2 * k);
        // In a gallop the paws go further than where they will land, forward and back.
        const wide = half * (1 + 0.42 * run);
        z = lerp(-half, half, t) + Math.sin(k * Math.PI) * 0.06 + (wide - half) * (Math.sin(smoothstep(k, 0.45, 1) * Math.PI) - Math.sin(smoothstep(k, 0, 0.5) * Math.PI));
        y = Math.sin(Math.min(1, k * 1.08) * Math.PI) * mix('lift') * (l.front ? 1.05 : 0.85) + (1 - k) * 0.03;
        foot = Math.sin(Math.min(1, k * 1.25) * Math.PI) * (l.front ? 1.25 : 0.9) + lerp(0.67, -0.1, t);
        curl = Math.sin(k * Math.PI) * (l.front ? 0.7 : 0.45);
      }
      z = z * going * size;
      y = y * going * size;
      foot *= going;
      curl *= going;
      if (this.air > 0.01) {
        // Leaving the ground the front paws fold and the hind ones stretch; coming down they reach for it.
        const up = smoothstep(this.climb, -3.5, 3.5);
        const drift = Math.sin(this.time * 5 + n * 1.9) * 0.02;
        const az = l.front ? lerp(0.32, 0.24, up) : lerp(0.02, -0.55, up);
        const ay = l.front ? lerp(0.08, 0.42, up) : lerp(0.2, 0.12, up);
        z = lerp(z, (az + drift + l.side * 0.05) * size, this.air);
        y = lerp(y, ay * size, this.air);
        foot = lerp(foot, l.front ? lerp(-0.1, 1.25, up) : lerp(0.3, 1.0, up), this.air);
        curl = lerp(curl, l.front ? 0.5 * up : 0.25, this.air);
      }
      if (lying > 0.001) {
        z = lerp(z, (l.front ? 0.34 : 0.3) * size, lying);
        y = lerp(y, 0, lying);
        foot = lerp(foot, l.front ? -1.15 : -1.25, lying);
      }
      // A paw on the ground stays there while the body leans over it.
      const planted = 1 - this.air;
      v.set(l.home.x + (l.side * 0.05 * hurry - lean * 0.1) * -1 * run * going, l.home.y + y + this.squash * 0 * planted, l.home.z + z);
      if (this.air > 0.01) v.y += (root.position.y - this.at.get(root)!.y) * this.air;
      this.reach(l, v, foot, curl);
    }
  }

  /** Bends one leg so that its paw is at `to` (from the parent of the root), the foot turned by `foot` and the paw by `curl`. */
  private reach(l: Leg, to: THREE.Vector3, foot: number, curl: number) {
    const [upper, lower, ankle, paw] = l.bones;
    m.identity();
    let tilt = 0;
    const line: THREE.Object3D[] = [];
    for (let o: THREE.Object3D | null = upper.parent; o && o !== this.root.parent; o = o.parent) line.unshift(o);
    for (const o of line) {
      o.updateMatrix();
      m.multiply(o.matrix);
      tilt += (o as THREE.Bone).rotation.x;
    }
    // The ankle, given where the paw is and how the foot is turned.
    const c = Math.cos(foot), s = Math.sin(foot);
    w.set(to.x, to.y - (l.foot.x * c - l.foot.y * s), to.z - (l.foot.x * s + l.foot.y * c)).applyMatrix4(m.invert()).sub(upper.position);
    const [a, b] = l.long;
    // Sideways the whole leg leans from its start.
    const sideRest = lower.position.x + ankle.position.x;
    const aside = clamp(Math.atan2(w.x - sideRest, Math.max(0.2, -w.y)), -0.5, 0.5);
    upper.rotation.set(0, 0, 0);
    const down = -Math.hypot(w.y, w.x - sideRest);
    const far = clamp(Math.hypot(down, w.z), Math.abs(a - b) + 0.02, (a + b) * 0.998);
    const line2 = plane(w.y > 0 ? -down : down, w.z);
    const open = Math.acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1));
    const first = line2 + l.bend * open;
    const elbowY = Math.cos(first) * a, elbowZ = Math.sin(first) * a;
    const second = plane(Math.cos(line2) * far - elbowY, Math.sin(line2) * far - elbowZ);
    const r1 = wrap(first - l.rest[0]), r2 = wrap(second - l.rest[1] - r1);
    upper.rotation.set(r1, 0, aside, 'ZXY');
    lower.rotation.x = r2;
    const turned = tilt + r1 + r2;
    ankle.rotation.x = wrap(foot - turned);
    paw.rotation.x = curl - foot;
    paw.rotation.z = -aside;
  }

  /** Flyers with a long body: each piece goes where the one before it has been, and a wave runs down to the tail. */
  private swim(dt: number, ride: Ride) {
    const total = this.spans.reduce((a, b) => a + b, 0);
    const pitch = clamp(Math.atan2(this.climb, Math.max(3, this.speed)), -0.75, 0.75);
    // The road is drawn by the pace and the heading, so it is the same on the island and on the spot in the shop.
    const here = this.here;
    here.x += Math.sin(ride.yaw) * this.speed * dt;
    here.z += Math.cos(ride.yaw) * this.speed * dt;
    here.y += this.climb * dt;
    const last = this.trail[0];
    if (!last || Math.hypot(here.x - last.x, here.y - last.y, here.z - last.z) > 0.05) {
      this.trail.unshift({ x: here.x, y: here.y, z: here.z, yaw: ride.yaw, pitch });
      if (this.trail.length > 160) this.trail.length = 160;
    }
    const going = smoothstep(this.speed, 0.3, 4);
    this.phase += dt * lerp(0.3, 0.95, going) * (1 - this.rest * 0.7);
    // Standing still, the bends of the road melt into a slow curl.
    const melt = ease(lerp(0.9, 0, going), dt);
    for (const t of this.trail) {
      t.yaw += wrap(ride.yaw - t.yaw) * melt;
      t.pitch += (0 - t.pitch) * melt;
    }
    const n = this.body.length;
    const saddle = this.body.indexOf(this.saddle);
    const lying = this.rest;
    let behind = -this.spans.slice(0, Math.max(0, saddle)).reduce((a, b) => a + b, 0);
    const before = r.identity();
    const amp = lerp(0.44, 0.38, going) * this.supple, amp2 = lerp(0.2, 0.3, going) * this.supple;
    let seen = 0, road = 0;
    for (let i = 0; i < n; i++) {
      const b = this.body[i]!;
      const s = Math.max(0, behind);
      while (seen < this.trail.length - 1 && road < s) {
        const a = this.trail[seen]!, c = this.trail[seen + 1]!;
        road += Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z);
        seen++;
      }
      const t = this.trail[Math.min(seen, this.trail.length - 1)];
      const k = i / Math.max(1, n - 1);
      const grow = 0.35 + k * 1.15;
      const flow = this.phase * TAU - k * TAU * 1.3;
      const ahead = behind < 0 ? clamp(this.turn * 0.09, -0.35, 0.35) * (-behind / total) * 4 : 0;
      let yaw = (t ? clamp(wrap(t.yaw - ride.yaw), -1.5, 1.5) : 0) + ahead + Math.sin(flow) * amp * grow * (1 - lying * 0.8);
      let tip = -(t ? t.pitch : pitch) * lerp(1, 0.9, k) + Math.cos(flow * 1 + 0.8) * amp2 * grow * (1 - lying);
      // The neck rises in front of the saddle.
      const neck = behind < 0 ? clamp(-behind / 0.5, 0, 1) * 0.55 * this.supple : 0;
      tip -= neck * (1 - lying);
      yaw += lying * k * 2.4;
      tip *= 1 - lying;
      euler.set(tip, yaw, clamp(-this.turn * 0.12, -0.45, 0.45) * going * (1 - k), 'YXZ');
      q.setFromEuler(euler);
      b.quaternion.copy(before).invert().multiply(q);
      before.copy(q);
      behind += this.spans[i] ?? 0;
    }
    // The saddle stays where the rider is: the rest moves around it.
    const root = this.root;
    root.updateMatrix();
    m.identity();
    const line: THREE.Object3D[] = [];
    for (let o: THREE.Object3D | null = this.saddle; o && o !== this.root.parent; o = o.parent) line.unshift(o);
    for (const o of line) {
      o.updateMatrix();
      m.multiply(o.matrix);
    }
    v.copy(this.saddleAt).applyMatrix4(m);
    root.position.x += this.seatRest.x - v.x;
    root.position.y += this.seatRest.y - v.y + Math.sin(this.phase * TAU) * 0.05 * (1 - lying) + this.squash * 0.3 - lying * this.seatRest.y * 0.35;
    root.position.z += this.seatRest.z - v.z;
    // Legs that do not walk: tucked against the belly, stretched back by the wind.
    for (const l of this.paddles) {
      const paddle = Math.sin(this.phase * TAU * 1.0 + (l.side > 0 ? 0 : 1.6) + (l.front ? 0 : 2.2));
      const back = lerp(0.12, 0.75, going) * (1 - lying) + paddle * lerp(0.2, 0.12, going);
      l.bones[0]!.rotation.set(back * (l.front ? 0.8 : 1), 0, l.side * 0.12);
      l.bones[1]!.rotation.x = (l.front ? -0.25 : 0.3) * going - paddle * 0.14;
      if (l.bones[2]) l.bones[2].rotation.x = 0.35 * going + paddle * 0.12;
      if (l.bones[3]) l.bones[3].rotation.x = 0.4 * going + 0.1;
    }
    for (const [name, k] of [['pecL', 1], ['pecR', -1]] as const) {
      const fin = this.get(name);
      if (fin) fin.rotation.set(0.1 * going, k * (0.15 + going * 0.35), k * (Math.sin(this.phase * TAU * 1.5) * 0.3 - 0.1));
    }
  }

  private face(dt: number, ride: Ride) {
    const t = this.time;
    const g = this.gaze;
    const going = smoothstep(this.speed, 0.4, 3);
    if (t > g.next) {
      // Standing, it looks around; now and then it looks back at who is riding.
      const wide = 1 - going * 0.93;
      g.toYaw = (Math.random() * 2 - 1) * 0.75 * wide * (Math.random() < 0.3 ? 0.2 : 1);
      g.toPitch = (Math.random() * 0.4 - 0.22) * wide;
      g.next = t + 1.6 + Math.random() * 3.4;
    }
    g.yaw += (g.toYaw - g.yaw) * ease(3.4, dt);
    g.pitch += (g.toPitch - g.pitch) * ease(3, dt);
    const awake = 1 - this.rest;
    const yaw = g.yaw * awake + clamp(this.turn * 0.16, -0.55, 0.55);
    const run = smoothstep(this.speed, 5, 7) * (1 - this.air);
    const nod = Math.sin(this.phase * TAU + 0.9) * 0.1 * run + Math.sin(this.phase * TAU * 2) * 0.03 * going * (1 - run);
    const stretch = smoothstep(this.speed, 2, 8) * 0.34;
    const tilt = this.root.rotation.x + (this.get('chest')?.rotation.x ?? 0) + (this.get('hips')?.rotation.x ?? 0) + (this.get('spine')?.rotation.x ?? 0);
    const neck1 = this.get('neck1'), neck2 = this.get('neck2'), head = this.get('head');
    const low = this.rest * 0.42;
    // The mouth opens at once and closes slowly, the head goes up.
    const cry = Math.min(1, (1 - ride.roar) * 7) * smoothstep(ride.roar, 0, 0.5);
    // The eyes stay on the horizon while the body goes up and down.
    if (neck1) neck1.rotation.set(-tilt * 0.35 + stretch + nod * 0.5 + low * 0.9 + g.pitch * 0.25 * awake, yaw * 0.3, 0);
    if (neck2) neck2.rotation.set(-tilt * 0.3 + stretch * 0.5 + nod * 0.3 + low - cry * 0.2 + g.pitch * 0.25 * awake, yaw * 0.32, 0);
    if (head) head.rotation.set((this.body.length ? 0.5 * this.supple * awake : -tilt * 0.3) - stretch * 1.25 - nod * 0.7 - low * 1.2 - cry * 0.22 + g.pitch * 0.5 * awake, yaw * (this.body.length ? 0.8 : 0.38), -yaw * 0.1 + Math.sin(t * 0.37) * 0.04 * (1 - going));
    const jaw = this.get('jaw');
    // Panting on the run.
    if (jaw) jaw.rotation.x = (going * (0.1 + Math.sin(t * 9) * 0.03) + this.air * 0.08) * awake + cry * 0.5;

    const tw = this.twitch;
    if (t > tw.next) {
      tw.side = Math.random() < 0.5 ? 1 : -1;
      tw.at = t;
      tw.next = t + 1.5 + Math.random() * 4;
    }
    for (const side of [1, -1]) {
      const s = side > 0 ? 'L' : 'R';
      const ear = this.get(`ear${s}`), tip = this.get(`ear_tip${s}`);
      const k = tw.side === side ? Math.max(0, 1 - (t - tw.at) / 0.32) : 0;
      const flick = Math.sin((1 - k) * Math.PI * 3) * k * 0.4;
      // Folded back by the wind when it runs.
      const back = -smoothstep(this.speed, 3, 8) * 0.42 - this.rest * 0.2 + clamp(this.climb * 0.03, -0.2, 0.2);
      if (ear) ear.rotation.set(back * 1.0 + Math.sin(this.phase * TAU + 1) * 0.05 * going, side * (flick * 0.8 + 0.08 * Math.sin(t * 0.7 + side)), -side * flick * 0.5);
      if (tip) tip.rotation.set(back * 0.7 + Math.sin(this.phase * TAU + 0.2) * 0.07 * going, 0, -side * flick * 0.4);
    }
    if (t > this.blink + 0.24) this.blink = t + 1.8 + Math.random() * 4;
    const k = t > this.blink ? Math.sin(((t - this.blink) / 0.24) * Math.PI) : 0;
    const shut = Math.max(k, this.rest * 0.96, going * 0.05);
    for (const s of ['L', 'R']) {
      const lid = this.get(`lid${s}`);
      if (lid) lid.rotation.x = shut * LID;
      const e = this.get(`eye${s}`);
      if (e) e.rotation.set(-g.toPitch * 0.12, clamp((g.toYaw - g.yaw) * 0.35, -0.2, 0.2) * awake, 0);
    }
  }

  /** Tails and manes hang from springs: they come after everything else. */
  private sway(dt: number, ride: Ride) {
    const t = this.time;
    const going = smoothstep(this.speed, 0.5, 6);
    const calm = ride.calm ? 0.3 : 1;
    for (const c of this.chains) {
      const n = c.bones.length;
      for (let i = 0; i < n; i++) {
        const lag = i * 0.62 + c.side * 0.9;
        const k = (i + 1) / n;
        const slow = Math.sin(t * 1.35 - lag) * (c.mane ? 0.05 : 0.17) * (0.5 + k) * calm;
        const fast = Math.sin(this.phase * TAU - lag * 1.2) * (c.mane ? 0.09 : 0.13) * (0.5 + k);
        let yaw = lerp(slow, fast * 0.7, going) - this.turn * (c.mane ? 0.05 : 0.085);
        // On the run a tail streams straight behind; it goes up when the body falls, down when it jumps.
        let pitch = lerp(Math.sin(t * 0.9 - lag) * (c.mane ? 0.03 : 0.07) * calm, Math.sin(this.phase * TAU * (c.mane ? 1 : 1) - lag) * (c.mane ? 0.1 : 0.11), going) + clamp(this.climb * 0.035, -0.2, 0.22) * (c.mane ? 0.8 : 1);
        if (!c.mane && !this.body.length) {
          pitch += (i > 1 ? -0.34 : i === 0 ? -0.12 : -0.2) * going * (i > 0 ? 1 : 0.6);
          yaw += this.rest * (c.side || 0.5) * 0.28;
          pitch += this.rest * (i === 0 ? -0.55 : 0.02);
        } else if (c.mane) pitch += going * 0.12 * k;
        const stiff = 90 - i * 9, damp = 9;
        for (let left = dt; left > 0; left -= 0.016) {
          const h = Math.min(left, 0.016);
          c.yawV[i]! += ((yaw - c.yaw[i]!) * stiff - c.yawV[i]! * damp) * h;
          c.yaw[i]! += c.yawV[i]! * h;
          c.pitchV[i]! += ((pitch - c.pitch[i]!) * stiff - c.pitchV[i]! * damp) * h;
          c.pitch[i]! += c.pitchV[i]! * h;
        }
        c.bones[i]!.rotation.set(c.pitch[i]!, c.yaw[i]!, 0);
      }
    }
  }
}

/** How far a lid turns to close. */
const LID = 1.25;
const frac = (n: number) => n - Math.floor(n);
/** The short way from one moment of the stride to another. */
const wrapTurn = (d: number) => d - Math.round(d);
