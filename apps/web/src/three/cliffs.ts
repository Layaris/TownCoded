import * as THREE from 'three';
import { seeded } from './voxel';

type Tint = readonly [number, number, number];
const rgb = (hex: string): Tint => new THREE.Color(hex).toArray() as unknown as Tint;
const mix = (a: Tint, b: Tint, t: number): Tint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const { smoothstep, lerp } = THREE.MathUtils;

/** How wide the rock is at each depth, both as shares of the whole. */
const PROFILE = [[0, .985], [.07, .975], [.16, .985], [.26, .955], [.36, .90], [.46, .815], [.56, .70], [.66, .565], [.76, .42], [.86, .27], [.94, .14], [1, .02]] as const;
const EARTH = ['#9a7350', '#87613f', '#ab8259'].map(rgb), ROCK = ['#a39d96', '#8f929b', '#b0a596', '#868d9b', '#9c9389'].map(rgb);
const DEEP = rgb('#5a688c'), MOSS = rgb('#7fa050'), STRAW = rgb('#a5974f'), SNOW = rgb('#dfe8ee'), CRACK = rgb('#4d463f');

export interface Edge { x: number; z: number }

/** The edge of a piece of land, rounded: `coast` has one point each few degrees, the land passes through all of them. */
export function roundCoast(coast: readonly { a: number; d: number }[], fine: number): Edge[] {
  const n = coast.length, at = (i: number) => coast[(i + n) % n]!.d;
  return Array.from({ length: n * fine }, (_, i) => {
    const k = Math.floor(i / fine), t = (i % fine) / fine, [p, q, r, s] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    const d = q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
    const a = Math.PI * 2 * (k + t) / n;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d };
  });
}

/**
 * A boulder: a ball cut by a few planes, with the edges between them worn round. Half a unit wide each way.
 * `fine`: into how many the faces of the ball are split; the normals are those of the true shape, so few triangles look like many.
 */
export function boulder(random: () => number, planes: number, fine: number): THREE.BufferGeometry {
  // Six sides of a box, a little askew, and corners knocked off here and there.
  const cuts = Array.from({ length: planes }, (_, i) => {
    const n = i < 6 ? new THREE.Vector3().setComponent(i >> 1, i % 2 ? 1 : -1) : new THREE.Vector3(...[0, 0, 0].map(() => (random() < .5 ? -1 : 1) * (.35 + random() * .65)) as [number, number, number]);
    n.x += (random() - .5) * .5; n.y += (random() - .5) * .42; n.z += (random() - .5) * .5;
    return n.normalize().divideScalar(i < 6 ? .41 + random() * .08 : .43 + random() * .09);
  });
  const ball = new THREE.IcosahedronGeometry(1, fine), p = ball.getAttribute('position'), q = ball.getAttribute('normal'), v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    m.set(0, 0, 0);
    let sum = 0;
    for (const n of cuts) {
      const k = Math.max(0, v.dot(n)), pull = k ** 21;
      sum += pull * k;
      m.addScaledVector(n, pull);
    }
    v.multiplyScalar(sum ** (-1 / 22));
    m.normalize();
    p.setXYZ(i, v.x, v.y, v.z);
    q.setXYZ(i, m.x, m.y, m.z);
  }
  ball.deleteAttribute('uv');
  return ball;
}

/** Smooth chance that goes around without a seam. */
function waves(random: () => number, counts: readonly number[]) {
  const list = counts.map((k) => ({ k, turn: random() * 7, fall: (random() - .5) * 5, weight: 1 / counts.length }));
  return (turn: number, t: number) => list.reduce((s, w) => s + Math.sin(turn * w.k + w.turn + t * w.fall) * w.weight, 0);
}

/**
 * The rock under a piece of land: boulders packed one on the other around a dark core, brown with earth under the lawn, mossy
 * where rain falls, bluer and thinner below, with crags that hang at the bottom. `edge`: the rim of the lawn, going around.
 * `block`: size of a boulder. `cover`: what grows on the stones, moss or the dry grass of autumn, or the snow that lies on them.
 * Attributes: position, normal, color.
 */
export function cliffs(edge: readonly Edge[], depth: number, seed: string, block: number, fine = true, cover: 'moss' | 'straw' | 'snow' = 'moss'): THREE.BufferGeometry {
  const random = seeded(seed), n = edge.length, snowy = cover === 'snow', coat = snowy ? SNOW : cover === 'straw' ? STRAW : MOSS;
  const wide = Math.max(...edge.map((e) => Math.hypot(e.x, e.z)));
  const ribs = waves(random, [3, 5, 8, 13]);
  const width = (t: number) => {
    const k = Math.max(1, PROFILE.findIndex(([x]) => x >= t)), [t0, f0] = PROFILE[k - 1]!, [t1, f1] = PROFILE[k]!;
    return lerp(f0, f1, (t - t0) / (t1 - t0));
  };
  /** The skin of the rock at a turn and a depth. */
  const skin = (turn: number, t: number, out = 0) => {
    const k = (turn / (Math.PI * 2)) * n, i = Math.floor(k), e = edge[((i % n) + n) % n]!, f = edge[(((i + 1) % n) + n) % n]!, x = lerp(e.x, f.x, k - i), z = lerp(e.z, f.z, k - i);
    const far = Math.hypot(x, z), d = Math.max(0, far * width(t) + ribs(turn, t * 3) * wide * .05 * smoothstep(t, .1, .5) + out), lean = depth * .15 * t * t;
    return new THREE.Vector3(x / far * d + lean, -depth * t, z / far * d + lean * .12);
  };
  const at: number[] = [], normal: number[] = [], color: number[] = [];
  // The core: only its darkness is seen, between one boulder and the next.
  const rows = [0, .12, .3, .5, .7, .88, 1], cols = Math.min(n, 72);
  const core = rows.map((t) => Array.from({ length: cols }, (_, i) => skin((i / cols) * Math.PI * 2, t, -block * .16)));
  // Its top stays under the lawn: at the same height the two flicker, a dotted line across the snow.
  for (const v of core[0]!) v.y = -block * .05;
  for (let r = 1; r < rows.length; r++) for (let i = 0; i < cols; i++) {
    const j = (i + 1) % cols, a = core[r - 1]![i]!, b = core[r - 1]![j]!, c = core[r]![j]!, d = core[r]![i]!;
    for (const [p, q, s] of [[a, b, c], [a, c, d]] as const) {
      const face = q.clone().sub(p).cross(s.clone().sub(p)).normalize();
      for (const v of [p, q, s]) { at.push(v.x, v.y, v.z); normal.push(face.x, face.y, face.z); color.push(...mix(mix(CRACK, EARTH[1]!, .22), CRACK, Math.min(1, rows[r]! * 3))); }
    }
  }
  const shapes = Array.from({ length: 9 }, () => boulder(random, 11, fine ? 2 : 1)), chips = Array.from({ length: 5 }, () => boulder(random, 9, 1)), crags = Array.from({ length: 4 }, () => boulder(random, 9, 1));
  const pose = new THREE.Matrix4(), turnTo = new THREE.Matrix3(), v = new THREE.Vector3(), m = new THREE.Vector3(), spin = new THREE.Quaternion(), tilt = new THREE.Euler();
  /** `slim`: how much it thins out towards the bottom. */
  const lay = (shape: THREE.BufferGeometry, place: THREE.Vector3, size: THREE.Vector3, yaw: number, tip: number, roll: number, t: number, slim: number, whole = true) => {
    pose.compose(place, spin.setFromEuler(tilt.set(tip, yaw, roll, 'YXZ')), size);
    turnTo.getNormalMatrix(pose);
    const p = shape.getAttribute('position'), q = shape.getAttribute('normal');
    const earth = 1 - smoothstep(t + (random() - .5) * .05, .05, .15), light = .92 + random() * .38;
    let tone = mix(ROCK[Math.floor(random() * ROCK.length)]!, EARTH[Math.floor(random() * 3)]!, earth * .9);
    tone = mix([tone[0] * light, tone[1] * light, tone[2] * light], DEEP, smoothstep(t, .18, 1) * .70);
    const green = (1 - smoothstep(t, .22, .55)) * (snowy ? .7 + random() * .3 : .35 + random() * .65);
    for (let i = 0; i < p.count; i++) {
      // The back of a stone is inside the island.
      if (!whole && i % 3 === 0 && Math.max(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) < -.16) { i += 2; continue; }
      v.fromBufferAttribute(p, i);
      const low = .5 - v.y, thin = 1 - slim * low * low * 1.02;
      v.x *= thin; v.z *= thin;
      const high = v.y + .5, front = v.z + .5;
      v.applyMatrix4(pose);
      m.fromBufferAttribute(q, i).applyMatrix3(turnTo).normalize();
      at.push(v.x, Math.min(v.y, -block * .17), v.z);
      normal.push(m.x, m.y, m.z);
      // Dark where it goes in among the others, light where it looks up.
      const open = (.42 + .58 * smoothstep(front, .30, .78)) * (.70 + .30 * high) * (.90 + .28 * m.y);
      color.push(...mix([tone[0] * open, tone[1] * open, tone[2] * open * 1.02], coat, green * smoothstep(m.y, .38, .8) * .85));
    }
  };
  // Rows of boulders, each stone out of line with the others; the lower ones are smaller and lean outwards.
  let t = .055;
  while (t < .95) {
    const share = width(t), size = block * (1 - .30 * t), many = Math.max(4, Math.round((Math.PI * 2 * wide * share) / (size * (t < .1 ? .70 : .80)))), shift = random();
    for (let i = 0; i < many; i++) {
      const turn = ((i + shift + (random() - .5) * .5) / many) * Math.PI * 2, deep = Math.min(.97, Math.max(.03, t + (random() - .5) * size / depth * .55)), k = size * (.74 + random() * .52);
      const place = skin(turn, deep, -k * (.10 + random() * .20 + .32 * (1 - smoothstep(deep, .10, .28))));
      lay(shapes[Math.floor(random() * shapes.length)]!, place, new THREE.Vector3(k * (1.02 + random() * .4), k * (.82 + random() * .42), k * .95), Math.PI / 2 - turn, .12 + deep * .75 + (random() - .5) * .3, (random() - .5) * .42, deep, .12, false);
      // Smaller stones in the seams.
      if (fine && random() < .55) lay(chips[Math.floor(random() * chips.length)]!, skin(turn + Math.PI / many, Math.min(.96, deep + size / depth * .3), -k * (.02 + .34 * (1 - smoothstep(deep, .06, .24)))), new THREE.Vector3(k * .42, k * .34, k * .42), random() * 6, random(), random(), deep, .1);
    }
    t += size * .70 / depth;
  }
  // Crags that hang.
  for (let k = 0, count = fine ? 34 : 9; k < count; k++) {
    const deep = .50 + random() * .46, turn = random() * Math.PI * 2, long = depth * (.14 + random() ** 2 * .30), thick = long * (.40 + random() * .22), place = skin(turn, deep, -thick * .4);
    place.y -= long * .22;
    lay(crags[k % crags.length]!, place, new THREE.Vector3(thick, long, thick), random() * 6, (random() - .5) * .16, (random() - .5) * .16, deep, .72);
  }
  for (const g of [...shapes, ...chips, ...crags]) g.dispose();
  const rock = new THREE.BufferGeometry();
  for (const [name, list] of [['position', at], ['normal', normal], ['color', color]] as const) rock.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  return rock;
}

/**
 * The green top and its rim: flat to the edge, then it folds over and hangs in tongues of different lengths.
 * `uv` is where the point is on the picture of the lawn, as wide as `span`; attributes: position, normal, color, uv.
 */
export function turf(edge: readonly Edge[], lip: number, seed: string, green: string, span: number): THREE.BufferGeometry {
  const random = seeded(seed), n = edge.length, light = rgb(green), dark = mix(mix(light, rgb('#3c6b34'), .62), [0, 0, 0], .12);
  const tongues = waves(random, [Math.round(n / 9), Math.round(n / 5.3), Math.round(n / 3.4)]), slow = waves(random, [3, 7, 12]);
  const at: number[] = [0, 0, 0], normal: number[] = [0, 1, 0], color: number[] = [...light], uv: number[] = [.5, .5], index: number[] = [];
  // Share of the way to the edge (or how far past it), height, how upright, shade.
  const rings: ((i: number) => [number, number, number, number])[] = [.3, .6, .85].map((f) => () => [f, 0, 1, 0]);
  const hang = Array.from({ length: n }, (_, i) => {
    const turn = (i / n) * Math.PI * 2, k = tongues(turn, 0) * 1.5 + .5;
    return lip * (1.1 + 2.3 * Math.max(0, k) + .8 * slow(turn, 0) + random() * .5);
  });
  const reach = (i: number, out: number) => { const e = edge[i]!, d = Math.hypot(e.x, e.z); return (d + out) / d; };
  rings.push((i) => [reach(i, -lip * .9), 0, 1, 0], (i) => [reach(i, lip * .1), -lip * .10, .92, .04], (i) => [reach(i, lip * .72), -lip * .52, .55, .22],
    (i) => [reach(i, lip * .84), -lip * .7 - hang[i]! * .45, .16, .55], (i) => [reach(i, lip * .42), -lip * .7 - hang[i]!, .02, 1]);
  rings.forEach((ring, r) => {
    for (let i = 0; i < n; i++) {
      const [f, y, up, shade] = ring(i), e = edge[i]!, d = Math.hypot(e.x, e.z), side = Math.sqrt(1 - up * up), x = e.x * f, z = e.z * f;
      at.push(x, y, z);
      normal.push(e.x / d * side, up, e.z / d * side);
      color.push(...mix(light, dark, shade));
      uv.push(.5 + x / span, .5 - z / span);
      const j = (i + 1) % n, b = 1 + r * n;
      if (!r) index.push(0, b + j, b + i);
      else index.push(b - n + i, b - n + j, b + j, b - n + i, b + j, b + i);
    }
  });
  // Blades hang from the fold, each of its own length: the rim is ragged, not cut with scissors.
  const fold = 1 + (rings.length - 2) * n, end = fold + n, blades = 3, side = [0, 0, 0], tip = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < blades; k++) {
    const j = (i + 1) % n, from = at.length / 3, fall = .72 + random() * .75, drift = (random() - .5) * .9;
    for (const [w, down] of [[k / blades - .06, 0], [(k + 1) / blades + .06, 0], [(k + .5 + drift) / blades, fall]] as const) {
      for (let a = 0; a < 3; a++) {
        side[a] = lerp(at[(fold + i) * 3 + a]!, at[(fold + j) * 3 + a]!, w);
        tip[a] = lerp(at[(end + i) * 3 + a]!, at[(end + j) * 3 + a]!, w);
      }
      const x = lerp(side[0]!, tip[0]!, down * .55), z = lerp(side[2]!, tip[2]!, down * .55), y = lerp(side[1]!, tip[1]!, down), out = Math.hypot(x, z), push = 1 + lip * .05 / out;
      at.push(x * push, y, z * push);
      normal.push(x / out * .97, .24 - down * .14, z / out * .97);
      color.push(...mix(light, dark, down ? .88 : .38 + random() * .22));
      uv.push(.5 + x / span, .5 - z / span);
    }
    index.push(from, from + 1, from + 2);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['color', color, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}
