import * as THREE from 'three';
import { type AbyssBoss, type FloorPlan, type Slab } from '@towncoded/shared';
import { isleMaterial } from './isleShapes';
import { noiseTexture } from './townLight';

/**
 * How the six rooms of the pagoda look: colours of each floor, the boards one stands on (one mesh for the whole floor, moved
 * piece by piece in the shader), and the sky under the island.
 */

export interface Mood {
  /** Far away, high and low, and the haze over it. */
  top: string;
  low: string;
  haze: string;
  fog: readonly [near: number, far: number];
  sky: string;
  earth: string;
  ambient: number;
  key: string;
  sun: number;
  /** Four lamps around: colour, power. */
  lamps: readonly (readonly [color: string, power: number])[];
  wood: string;
  rim: string;
  /** What floats in the air. */
  motes: string;
  moon: number;
  walls: number;
}
const BOSS: Record<AbyssBoss, readonly [haze: string, lamp: string, wood: string, motes: string, rim: string]> = {
  kappa: ['#0f4a4c', '#6fe3c8', '#6d6f58', '#9ff5d8', '#1d6256'],
  nurikabe: ['#4a3a2c', '#ffc98a', '#8a765c', '#ffdfa8', '#5b4030'],
  bakeneko: ['#3a1c5e', '#ff9ad8', '#7a4a5e', '#c8a0ff', '#4b2a86'],
  jorogumo: ['#47142c', '#ff7d86', '#6e4048', '#ffd0d8', '#561c52'],
  tengu: ['#2b3f6e', '#a8c8ff', '#7a5648', '#ffb46a', '#94302a'],
  umibozu: ['#0c2b5a', '#7ab8ff', '#4f5f78', '#a8dcff', '#1c4580'],
};
export function moodOf(kind: FloorPlan['kind'], boss: AbyssBoss): Mood {
  const base: Mood = { top: '#0e0a22', low: '#2a1438', haze: '#4b2350', fog: [24, 74], sky: '#9a94d8', earth: '#3a2a44', ambient: 0.85, key: '#ffe9d2', sun: 1.25, lamps: [['#ffa552', 17], ['#ffa552', 17], ['#ffa552', 17], ['#ffa552', 17]], wood: '#6e4a3a', rim: '#7e2526', motes: '#ffc878', moon: 0, walls: 0 };
  switch (kind) {
    case 'lanterns': return { ...base, walls: 1 };
    case 'bridges': return { ...base, top: '#070b24', low: '#1f3d6b', haze: '#3f6796', fog: [30, 100], sky: '#a9c4ff', earth: '#33406a', ambient: 1.1, key: '#cfe0ff', sun: 2, lamps: [['#8fc4ff', 16], ['#ffc27a', 22], ['#ffc27a', 22], ['#8fc4ff', 16]], wood: '#8c6a52', rim: '#44548e', motes: '#cfe6ff', moon: 1 };
    case 'twins': return { ...base, top: '#160916', low: '#3a1220', haze: '#5a2030', sky: '#c0a0b8', lamps: [['#ff5a44', 46], ['#ff5a44', 40], ['#5a8cff', 46], ['#5a8cff', 40]], wood: '#8d5a40', rim: '#2b2430', motes: '#ff9a7a', walls: 2 };
    case 'dark': return { ...base, top: '#030308', low: '#07060f', haze: '#0c0a1a', fog: [9, 34], sky: '#5a62a0', earth: '#18141f', ambient: 0.2, key: '#8090d0', sun: 0.16, lamps: [['#ff9a4a', 0], ['#ff9a4a', 0], ['#ff9a4a', 0], ['#ff9a4a', 0]], wood: '#7c5a48', rim: '#4a3a7a', motes: '#5f6cc0', moon: 0 };
    case 'parade': return { ...base, top: '#0a0822', low: '#2b2a6a', haze: '#5a4aa8', fog: [20, 80], sky: '#b4a8ff', earth: '#3a3060', ambient: 1, key: '#d8d0ff', sun: 1.4, lamps: [['#8f8bff', 34], ['#8f8bff', 34], ['#7adfff', 30], ['#7adfff', 30]], wood: '#80543f', rim: '#a5302c', motes: '#9fd8ff', moon: 2 };
    case 'boss': {
      const [haze, lamp, wood, motes, rim] = BOSS[boss];
      return { ...base, top: '#08060f', low: haze, haze, fog: [22, 70], sky: '#c8c0e8', ambient: 0.95, sun: 1.9, key: '#ffeedd', lamps: [[lamp, 42], ['#ffb163', 26], [lamp, 42], ['#ffb163', 26]], wood, rim, motes, walls: 3 };
    }
  }
}

// ---------------------------------------------------------------------------
// The boards

const HIGH = 0.55, GAP = 0.022, RIM = 0.17;
/** Where each slab is in the picture that moves them. */
export const ROOM_FOR = 96;

export function boardsOf(plan: FloorPlan, mood: Mood): THREE.BufferGeometry {
  const at: number[] = [], normal: number[] = [], color: number[] = [], wood: number[] = [], slab: number[] = [], heart: number[] = [], brim: number[] = [];
  const rim = new THREE.Color(mood.rim), gold = new THREE.Color('#d9a045'), dark = new THREE.Color(mood.rim).multiplyScalar(0.42), plank = new THREE.Color(mood.wood);
  plan.slabs.forEach((s, id) => {
    const o = middle(s);
    /**
     * Four corners, seen from the side of `n`. `edge` is what the lacquer is carved by: 1 and how far from the outer edge on the top border,
     * 2 and where along the side (one unit each panel), 3 the same under it.
     */
    const quad = (p: readonly (readonly number[])[], n: readonly number[], tint: THREE.Color, isWood: number, edge: readonly [kind: number, ...at: number[]] = [0, 0, 0, 0, 0]) => {
      const [a, b, c, d] = p as [number[], number[], number[], number[]], u = [0, 1, 2].map((i) => c[i]! - a[i]!), v = [0, 1, 2].map((i) => d[i]! - b[i]!);
      const turn = (u[1]! * v[2]! - u[2]! * v[1]!) * n[0]! + (u[2]! * v[0]! - u[0]! * v[2]!) * n[1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * n[2]! < 0;
      for (const i of turn ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        // Pieces that lie one over the other never fight for the same height.
        at.push(p[i]![0]!, p[i]![1]! - (id % 6) * 0.004, p[i]![2]!);
        normal.push(...n);
        color.push(tint.r, tint.g, tint.b);
        wood.push(isWood);
        slab.push((id + 0.5) / ROOM_FOR);
        heart.push(o.x, o.z);
        brim.push(edge[0], edge[i + 1]!);
      }
    };
    const { spot, us, vs, wall } = shape(s);
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const border = us[i]!.e || us[i + 1]!.e || vs[j]!.e || vs[j + 1]!.e;
      const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => { const [x, z] = spot(us[a!]!.t, vs[b!]!.t); return [x, 0, z]; });
      quad(p, [0, 1, 0], border ? rim : plank, border ? 0 : 1, border ? [1, ...[[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => (us[a!]!.e || vs[b!]!.e ? 0 : 1))] as [number, ...number[]] : undefined);
    }
    for (const line of wall) {
      let far = 0;
      const way = line.map(([x, z], i) => (far += i ? Math.hypot(x - line[i - 1]![0], z - line[i - 1]![1]) : 0)), panels = Math.max(1, Math.round(far / 0.92)) / (far || 1);
      for (let i = 0; i + 1 < line.length; i++) {
        const [ax, az] = line[i]!, [bx, bz] = line[i + 1]!, u = way[i]! * panels, v = way[i + 1]! * panels;
        let nx = bz - az, nz = ax - bx;
        const long = Math.hypot(nx, nz) || 1;
        nx /= long; nz /= long;
        if (nx * ((ax + bx) / 2 - o.x) + nz * ((az + bz) / 2 - o.z) < 0) [nx, nz] = [-nx, -nz];
        quad([[ax, 0, az], [bx, 0, bz], [bx, -0.07, bz], [ax, -0.07, az]], [nx, 0, nz], gold, 0);
        quad([[ax, -0.07, az], [bx, -0.07, bz], [bx, -HIGH, bz], [ax, -HIGH, az]], [nx, 0, nz], rim, 0, [2, u, v, v, u]);
        quad([[ax, -HIGH, az], [bx, -HIGH, bz], [o.x * 0.12 + bx * 0.88, -HIGH - 0.45, o.z * 0.12 + bz * 0.88], [o.x * 0.12 + ax * 0.88, -HIGH - 0.45, o.z * 0.12 + az * 0.88]], [nx * 0.9, -0.43, nz * 0.9], dark, 0, [3, u, v, v, u]);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('wood', new THREE.Float32BufferAttribute(wood, 1));
  g.setAttribute('slab', new THREE.Float32BufferAttribute(slab, 1));
  g.setAttribute('heart', new THREE.Float32BufferAttribute(heart, 2));
  g.setAttribute('brim', new THREE.Float32BufferAttribute(brim, 2));
  return g;
}
export function middle(s: Slab): { x: number; z: number } {
  if (s.a0 === undefined) return { x: s.x, z: s.z };
  const a = (s.a0 + s.a1!) / 2, r = (s.r0! + s.r!) / 2;
  return { x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r };
}
interface Cut { t: number; e?: 1 }
/** A slab as two directions: where a point is, where the borders are, the lines of its sides. */
function shape(s: Slab): { spot: (u: number, v: number) => [number, number]; us: Cut[]; vs: Cut[]; wall: [number, number][][] } {
  const cuts = (n: number, edge: number, first = true, last = true): Cut[] => {
    const inner = Array.from({ length: n + 1 }, (_, i): Cut => ({ t: (first ? edge : 0) + (i / n) * (1 - (first ? edge : 0) - (last ? edge : 0)) }));
    return [...(first ? [{ t: 0, e: 1 } as Cut] : []), ...inner, ...(last ? [{ t: 1, e: 1 } as Cut] : [])];
  };
  const run = (n: number, f: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  if (s.w) {
    const w = s.w - GAP * 2, d = s.d! - GAP * 2, c = Math.cos(s.turn ?? 0), n = Math.sin(s.turn ?? 0);
    const spot = (u: number, v: number): [number, number] => { const x = (u - 0.5) * w, z = (v - 0.5) * d; return [s.x + x * c + z * n, s.z - x * n + z * c]; };
    const thin = s.d! < 1.5 ? 0 : RIM / d;
    return { spot, us: cuts(2, RIM / w), vs: cuts(2, thin || 0.001, !!thin, !!thin), wall: [run(1, (t) => spot(t, 0)), run(1, (t) => spot(1, t)), run(1, (t) => spot(1 - t, 1)), run(1, (t) => spot(0, 1 - t))] };
  }
  const round = s.a0 === undefined, r0 = (s.r0 ?? 0) + (s.r0 ? GAP : 0), r = s.r! - GAP, a0 = s.a0 ?? 0, a1 = s.a1 ?? Math.PI * 2;
  const spot = (u: number, v: number): [number, number] => {
    const far = r0 + (r - r0) * v, side = round ? 0 : (GAP / Math.max(1, far)), a = a0 + side + (a1 - a0 - side * 2) * u;
    return [s.x + Math.sin(a) * far, s.z + Math.cos(a) * far];
  };
  const n = round ? 72 : 10;
  const wall = [run(n, (t) => spot(t, 1))] as [number, number][][];
  if (!round) {
    wall.push(run(n, (t) => spot(t, 0)), run(1, (t) => spot(0, t)), run(1, (t) => spot(1, t)));
  }
  return { spot, us: round ? run(n, (t) => [t, 0]).map(([t]) => ({ t })) : cuts(n - 2, RIM / (((a1 - a0) * (r0 + r)) / 2)), vs: cuts(3, RIM / (r - r0), !round, true), wall };
}

/** State of the boards: one texel each: how far down, how much it trembles, how hot it glows, how much it leans. */
export interface Shine {
  /** Which seal is painted in the middle: 0 none, 1 the three commas, then one for each lord (`SEALS`). */
  seal: number;
  /** Half size of the room whose walls the lacquer mirrors (0: there is only the night), their light, the pillars that shade the boards. */
  wall: readonly [number, number];
  tone: string;
  other: string;
  posts: readonly { x: number; z: number; r: number }[];
}
export const SEALS: readonly AbyssBoss[] = ['kappa', 'nurikabe', 'bakeneko', 'jorogumo', 'tengu', 'umibozu'];
export function boardsMaterial(state: THREE.DataTexture, { seal, wall, tone, other, posts }: Shine) {
  const uniforms = { uState: { value: state }, uTime: { value: 0 }, uWet: { value: 0 }, uNoise: { value: noiseTexture() }, uRim: { value: 0.12 }, uSeal: { value: seal }, uWall: { value: new THREE.Vector2(...wall) }, uTone: { value: new THREE.Color(tone) }, uOther: { value: new THREE.Color(other) },
    uPosts: { value: Array.from({ length: 6 }, (_, i) => new THREE.Vector3(posts[i]?.x ?? 1e3, posts[i]?.z ?? 1e3, posts[i]?.r ?? 0.1)) } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  m.defines = { ...m.defines, POSTS: Math.min(6, posts.length) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float wood, slab; attribute vec2 heart, brim; uniform sampler2D uState; uniform float uTime;
      varying float vWood, vHot; varying vec2 vFloor, vBrim; varying float vDeep;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 st = texture2D(uState, vec2(slab, .5));
      vWood = wood; vBrim = brim; vHot = st.z; vFloor = position.xz; vDeep = position.y;
      vec2 off = position.xz - heart;
      transformed.y -= st.x;
      transformed.y += dot(off, vec2(sin(slab * 311.), cos(slab * 311.))) * st.w;
      transformed.xz = mix(transformed.xz, heart, min(.6, st.x * .03));
      transformed += st.y * .035 * vec3(sin(uTime * 61. + slab * 90.), sin(uTime * 73. + slab * 50.), cos(uTime * 57. + slab * 70.));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uNoise; uniform float uWet, uTime, uRim, uSeal; uniform vec2 uWall; uniform vec3 uTone, uOther, uPosts[6]; varying float vWood, vHot, vDeep; varying vec2 vFloor, vBrim;
      /* Lacquer and gold leaf on the edge of the boards. 'gilt' is how much gold is there. */
      float gilt = 0.;
      vec3 carvedEdge(vec3 lacquer) {
        const vec3 gold = vec3(.86, .56, .17); vec3 c = lacquer; float kind = floor(vBrim.x + .5), at = vBrim.y, thin = fwidth(at) + .002;
        if (kind < 1.5) {
          // On top: a thread of gold set in the lacquer, and the light that runs along the outer edge.
          gilt = (1. - smoothstep(.028, .028 + thin * 1.2, abs(at - .56))) * .5 * (.55 + .45 * smoothstep(.35, .6, texture2D(uNoise, vFloor * .5).g));
          c *= .86 + .5 * exp(-at * 9.) + .1 * smoothstep(.8, 1., at);
        } else {
          float x = fract(at), join = min(x, 1. - x) * .92, w = fwidth(at) * .92 + .003;
          if (kind < 2.5) {
            float y = (-.07 - vDeep) / .48, tall = y * .48, deep = min(tall, .48 - tall);
            // Panels sunk in their frame, waves painted in them, and a plate of brass over every joint.
            float inside = smoothstep(.055, .055 + w, deep) * smoothstep(.125, .125 + w, join);
            float line = (1. - smoothstep(.007, .007 + w, abs(deep - .055))) * step(.12, join) + (1. - smoothstep(.007, .007 + w, abs(join - .125))) * step(.05, deep);
            vec2 q = vec2(x * 7., tall * 13.); float row = floor(q.y); q.x += .5 * mod(row, 2.);
            float scale = length(vec2(fract(q.x) - .5, fract(q.y) * .55)), rings = abs(fract(scale * 5.) - .5);
            float wave = smoothstep(.30, .42, rings) * step(scale, .52) * (1. - smoothstep(.012, .03, w));
            c *= mix(1.12, .62 + .16 * smoothstep(.055, .16, deep), inside);
            c = mix(c, c * 1.9 + gold * .05, wave * inside * .5);
            float plate = 1. - smoothstep(.075, .075 + w, join + .03 * cos(tall * 26.)), nail = 1. - smoothstep(.022, .022 + w, length(vec2(join, abs(tall - .24) - .13)));
            gilt = max(line * .8, plate * (.72 + .28 * smoothstep(.075, .0, join)) * (1. - nail * .55));
            c *= 1. - .35 * smoothstep(.36, .48, tall);
          } else {
            // Below: the ends of the beams that hold it, going into the dark.
            float down = clamp((-.55 - vDeep) / .45, 0., 1.), beam = abs(fract(at * 3.) - .5), b = fwidth(at * 3.) + .01;
            c = mix(c * .35, c * 1.5 + vec3(.05, .025, .01), 1. - smoothstep(.24, .24 + b, beam)) * (1. - .75 * down);
            gilt = (1. - smoothstep(.20, .20 + b, beam)) * step(down, .10) * .55;
          }
        }
        float old = texture2D(uNoise, vFloor * .9 + vDeep * 1.7).g;
        return mix(c, gold * (.62 + .7 * old), gilt);
      }
      float boardHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float inked(float d) { float w = fwidth(d) + .004; return 1. - smoothstep(-w, w, d); }
      /* The seal painted in the middle of a room: three commas that chase each other, petals, two thin rings. */
      float around(float a, float n) { return (fract(a / 6.2831853 * n) - .5) * 6.2831853 / n; }
      float sealOf(vec2 p) {
        float r = length(p), a = atan(p.x, p.y), ink = 0.;
        if (uSeal > 1.5) {
          // Each lord has its own, inside the same two rings.
          float edge = max(inked(abs(r - 3.05) - .06), inked(abs(r - 3.25) - .025));
          if (uSeal < 2.5) { // the ripples of a pond and a lotus
            float b = around(a, 8.), c = around(a + .3927, 8.);
            float leaf1 = abs(b) - .30 * sin(clamp((r - .35) / 1.65, 0., 1.) * 3.1416), leaf2 = abs(c) - .22 * sin(clamp((r - .9) / 1.75, 0., 1.) * 3.1416);
            ink = max(inked(abs(leaf1 * r) - .035) * step(.35, r) * step(r, 2.), inked(abs(leaf2 * r) - .03) * step(.9, r) * step(r, 2.65) * step(0., leaf1));
            ink = max(ink, inked(r - .24));
          } else if (uSeal < 3.5) { // a wall
            vec2 q = vec2(p.x * .9 + .5 * mod(floor(p.y * 1.7), 2.), p.y * 1.7), f = abs(fract(q) - .5);
            ink = (1. - max(smoothstep(.42, .43, f.x), smoothstep(.38, .40, f.y))) * inked(r - 2.6);
          } else if (uSeal < 4.5) { // the eye of a cat in a ring of flames
            float eye = length(p - vec2(0., -1.35 * sign(p.y))) - 2.05, slit = length(p * vec2(5.2, 1.)) - .62;
            ink = max(inked(abs(eye) - .05) * step(abs(p.x), 1.56), inked(abs(length(p) - .66) - .04)); ink = max(ink, inked(slit));
            float b = around(a + .25 * (r - 1.8), 12.);
            ink = max(ink, inked((abs(b + .12 * sin(r * 5.)) - .15 * clamp((2.8 - r) / .9, 0., 1.)) * r) * step(1.95, r) * step(r, 2.8));
          } else if (uSeal < 5.5) { // a web
            float b = around(a, 12.), ray = inked(abs(b) * r - .025), sag = r * (1. + .10 * cos(b * 12.));
            ink = max(ray * step(r, 3.05), inked(abs(fract(sag * 2.05) - .5) * .49 - .018) * step(.2, r) * step(r, 2.9));
          } else if (uSeal < 6.5) { // a fan of feathers
            float b = around(a, 9.), k9 = clamp((r - .55) / 2.2, 0., 1.), w = .30 * sqrt(sin(k9 * 3.1416 * .86 + .25));
            ink = inked((abs(b) - w) * r + .05) * step(.55, r) * step(r, 2.72); ink *= 1. - inked(abs(b) * r - .022); ink *= 1. - .8 * inked(abs(fract((r - abs(b) * 1.6) * 3.2) - .5) - .07);
            ink = max(ink, inked(abs(r - .36) - .06));
          } else { // waves over waves
            vec2 q = p * vec2(1.15, 2.3); float row = floor(q.y); q.x += .5 * mod(row, 2.); float arc = length(vec2(fract(q.x) - .5, fract(q.y) * .5));
            ink = inked(abs(fract(arc * 5.5) - .5) / 5.5 - .032) * step(arc, .5) * inked(r - 2.75);
          }
          return max(ink, edge);
        }
        float turn = mod(a + 6.2831853, 2.0943951) - 1.0471976; vec2 q = vec2(sin(turn), cos(turn)) * r;
        float comma = length(q - vec2(-.12, .92)) - .50, tail = max(abs(r - 1.36 + .10 * (turn + 1.05)) - .20 * smoothstep(-1.1, .8, -turn), -turn - 1.05);
        ink = max(inked(comma), inked(tail) * step(r, 1.7));
        float petal = abs(fract(a / 6.2831853 * 20.) - .5) * 2.;
        ink = max(ink, inked(abs(r - 2.42) - .30 * sqrt(max(0., 1. - petal * petal * 1.25))) * step(petal, .86));
        return max(ink, max(inked(abs(r - 1.92) - .035), inked(abs(r - 2.92) - .05)));
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float seam = 0., leaf = 0.; vec2 bevel = vec2(0.);
      if (vWood > .5) {
        // Long boards laid side by side, each with its tone; the grain runs along them.
        vec2 q = vFloor / vec2(.46, 3.7); float row = floor(q.x); q.y += boardHash(vec2(row, 3.)) * 7.;
        vec2 cell = vec2(row, floor(q.y)), in1 = fract(q);
        float w = fwidth(q.x) * .7 + .006, h = fwidth(q.y) * .7 + .001;
        seam = max(1. - smoothstep(w, w * 2.2, min(in1.x, 1. - in1.x)), 1. - smoothstep(h, h * 2.5, min(in1.y, 1. - in1.y)));
        float grain = texture2D(uNoise, vec2(vFloor.x * 1.3 + boardHash(cell), vFloor.y * .11)).g, fine = texture2D(uNoise, vec2(vFloor.x * 4.1, vFloor.y * .32)).b;
        diffuseColor.rgb *= .78 + .38 * boardHash(cell + 9.) + .34 * (grain - .5) + .2 * (fine - .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .94, .8), boardHash(cell + 21.));
        // Boards are a little round at their edges; two nails hold each end; many feet have dulled the middle.
        bevel = vec2(smoothstep(.10, .0, in1.x) - smoothstep(.90, 1., in1.x), (smoothstep(.014, .0, in1.y) - smoothstep(.986, 1., in1.y)) * .8);
        vec2 nail = vec2(abs(abs(in1.x - .5) - .27) * .46, min(in1.y, 1. - in1.y) * 3.7 - .12);
        float head = 1. - smoothstep(.018, .018 + fwidth(vFloor.x) * 1.4 + .004, length(nail));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .04, .045), head * .8);
        float worn = texture2D(uNoise, vFloor * .07 + .3).r;
        diffuseColor.rgb *= .86 + .30 * worn;
        if (uSeal > .5) {
          leaf = sealOf(vFloor / 1.16) * smoothstep(.30, .52, texture2D(uNoise, vFloor * .31).r * .55 + fine * .35 + .12) * (1. - seam);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .50, .16), leaf * .52);
        }
        diffuseColor.rgb *= 1. - .5 * seam;
      } else {
        if (vBrim.x > .5) diffuseColor.rgb = carvedEdge(diffuseColor.rgb);
        diffuseColor.rgb *= .9 + .22 * texture2D(uNoise, vFloor * .4 + vDeep).g;
      }
      // The foot of a pillar keeps the light away from the boards around it.
      for (int i = 0; i < POSTS; i++) { float d = length(vFloor - uPosts[i].xy) - uPosts[i].z; diffuseColor.rgb *= 1. - .62 * exp(-max(0., d) * 3.4) * step(-.02, vDeep); }
      float puddle = uWet * smoothstep(.38, .62, texture2D(uNoise, vFloor * .055).r);
      diffuseColor.rgb *= 1. - .35 * puddle;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor + .2 * seam - .12 * vWood - .18 * (leaf + gilt), .08, puddle * .9);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal - (viewMatrix * vec4(bevel.x, 0., bevel.y, 0.)).xyz * .34 * vWood);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // About to fall: light comes through the cracks.
      if (vHot > .001) {
        float a = texture2D(uNoise, vFloor * .16).g, b = texture2D(uNoise, vFloor * .16 + .37).g;
        float line = 1. - smoothstep(0., .05 + .06 * vHot, abs(a - b));
        totalEmissiveRadiance += vHot * (vec3(1., .33, .06) * line * 2.4 + vec3(.55, .09, .02) * (.35 + .3 * sin(uTime * 16.)));
      }
      // Old lacquer: the lit walls and the row of lanterns lie in it upside down, broken from board to board.
      if (vDeep > -.05) {
        vec3 to = vec3(vFloor.x, 0., vFloor.y) - cameraPosition; float reach = length(to); to /= reach;
        vec2 rough = vec2(texture2D(uNoise, vec2(vFloor.x * 2.3, vFloor.y * .21)).b - .5, texture2D(uNoise, vFloor * .5).g - .5);
        vec2 tilt = vWood * (vec2(boardHash(vec2(floor(vFloor.x / .46), 5.)) - .5, 0.) * .07 + rough * vec2(.10, .05)) + uWet * rough * .1;
        vec3 way = reflect(to, normalize(vec3(tilt.x + bevel.x * .12, 1., tilt.y)));
        float edge = .05 + .95 * pow(1. - max(0., -to.y), 2.6); vec3 seen;
        if (uWall.x > 0.) {
          vec2 p = vFloor / uWall, d = way.xz / uWall; float a = dot(d, d), b = dot(p, d), c = dot(p, p) - 1.;
          float go = (-b + sqrt(max(0., b * b - a * c))) / max(a, 1e-4), y = go * way.y; vec2 hit = p + d * go; float ang = atan(hit.x, hit.y);
          vec3 tone = mix(uTone, uOther, smoothstep(-.35, .35, hit.x));
          seen = tone * (.15 + .55 * smoothstep(.1, 1., y) * smoothstep(7.5, 3., y)) * (.72 + .28 * smoothstep(-.6, .2, cos(ang * 32.)));
          seen += mix(tone, vec3(1., .86, .62), .55) * 1.5 * pow(.5 + .5 * cos(ang * 12.), 24.) * exp(-pow((y - 6.2) * .42, 2.));
        } else seen = uTone * (.10 + .5 * pow(1. - way.y, 3.)) + mix(uTone, vec3(1.), .4) * 1.2 * pow(max(0., dot(way, normalize(vec3(-.42, .40, -1.)))), 60.);
        totalEmissiveRadiance += seen * edge * mix(.42, .55, vWood) * (1. - .75 * seam) * (1. + .8 * puddle) * smoothstep(.0, .25, 1. - vHot);
      }
      totalEmissiveRadiance += (vColor.rgb * step(-.09, vDeep) + vec3(.86, .5, .13) * gilt * step(1.5, vBrim.x)) * uRim * (1. - vWood);`);
  };
  return Object.assign(m, { own: uniforms });
}

// ---------------------------------------------------------------------------
// All around

const SKY_VERTEX = 'varying vec3 vWay; void main() { vWay = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }';
/** The night under the island: haze that turns, stars that are lanterns, and the moon where there is one. */
export function nightMaterial(mood: Mood) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color(mood.top) }, uLow: { value: new THREE.Color(mood.low) }, uHaze: { value: new THREE.Color(mood.haze) }, uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uMoon: { value: mood.moon } },
    vertexShader: SKY_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uLow, uHaze; uniform sampler2D uNoise; uniform float uTime, uMoon; varying vec3 vWay;
      void main() {
        vec3 d = normalize(vWay); float a = atan(d.x, d.z) / 6.2831853, h = d.y;
        vec3 c = mix(uHaze, uLow, smoothstep(-.02, .22, abs(h + .05))); c = mix(c, uTop, smoothstep(.05, .75, h)); c = mix(c, uTop * .55, smoothstep(-.1, -.8, h));
        float n = texture2D(uNoise, vec2(a * 2. + uTime * .004, h * .9 - uTime * .002)).r * .6 + texture2D(uNoise, vec2(a * 5. - uTime * .006, h * 2.3)).g * .4;
        c += uHaze * smoothstep(.45, .85, n) * .75 * (1. - smoothstep(.1, .8, abs(h)));
        vec2 g = vec2(a * 90., h * 34.), id = floor(g), q = fract(g) - .5;
        float seed = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5);
        c += mix(vec3(.7, .8, 1.), vec3(1., .72, .38), step(.5, fract(seed * 57.))) * smoothstep(.12, .0, length(q * vec2(1., 1.4))) * step(.93, seed) * (.5 + .5 * sin(uTime * 1.4 + seed * 90.)) * smoothstep(.02, .3, abs(h)) * step(.01, uMoon + .02);
        if (uMoon > .5) {
          vec3 m = normalize(vec3(-.42, .40, -1.)); float r = acos(clamp(dot(d, m), -1., 1.));
          vec3 pale = uMoon > 1.5 ? vec3(1., .66, .72) : vec3(.86, .93, 1.);
          float spots = texture2D(uNoise, d.xy * 1.7).r;
          c = mix(c, pale * (1.05 - .28 * smoothstep(.45, .62, spots)), smoothstep(.150, .144, r)); c += pale * .42 * exp(-r * 6.) * step(.146, r);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Walls of paper around a room, seen only from the inside: someone walks behind them. */
export function wallMaterial(mood: Mood, tone: string, other: string, scene = 0) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { uTone: { value: new THREE.Color(tone) }, uOther: { value: new THREE.Color(other) }, uHaze: { value: new THREE.Color(mood.haze) }, uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uAngry: { value: 0 }, uScene: { value: scene }, uLac: { value: scene ? new THREE.Color(mood.rim).multiplyScalar(0.7) : new THREE.Color(0.2, 0.08, 0.07) } },
    vertexShader: 'varying vec2 vAt; varying vec3 vSpot; void main() { vAt = uv; vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uTone, uOther, uHaze, uLac; uniform sampler2D uNoise; uniform float uTime, uAngry, uScene; varying vec2 vAt; varying vec3 vSpot;
      // A piece of wood this far from its middle: how much of it, and the light along its edge.
      vec2 rod(float d, float w, float f) { d = abs(d); float on = 1. - smoothstep(w - f * .3, w + f * .9, d); return vec2(on, on * smoothstep(w * .35, w * .85, d)); }
      // Hemp leaves: triangles, and from the middle of each a slat to every corner.
      float hemp(vec2 p, float s, float f) {
        float v = p.y / s * 1.1547, u = p.x / s - v * .5; vec2 k = fract(vec2(u, v)); vec3 b = k.x + k.y < 1. ? vec3(k, 1. - k.x - k.y) : vec3(1. - k, k.x + k.y - 1.);
        float lo = min(b.x, min(b.y, b.z)), hi = max(b.x, max(b.y, b.z)), mid = 1. - lo - hi, w = .013;
        return max(1. - smoothstep(w, w + f, lo * .866 * s), 1. - smoothstep(w * .8, w * .8 + f, (mid - lo) * .5 * s));
      }
      void main() {
        // Eight walls, each of four panels; feet of wood below, a painted band above.
        float side = floor(vAt.x * 8.), x = fract(vAt.x * 8.), y = vSpot.y;
        vec3 tone = mix(uTone, uOther, step(4., mod(side + 2., 8.)));
        float glow = .5 + .5 * texture2D(uNoise, vec2(vAt.x * 3., uTime * .03)).r;
        vec3 paper = tone * (.34 + .42 * glow) * (.50 + .30 * smoothstep(6.4, 1., y));
        // A lamp stands behind the middle of each panel.
        vec2 lamp = vec2((fract(x * 4.) - .5) * 3.25, (y - 1.7) * .62); paper += tone * tone * .62 * exp(-dot(lamp, lamp) * 1.1) * (.8 + .4 * glow);
        paper *= .9 + .2 * texture2D(uNoise, vec2(vAt.x * 40., y * .5)).g;
        // Mountains in washed ink, one behind the other, and a pale disc over them.
        float land = vAt.x * 26.;
        for (int i = 0; i < 3; i++) {
          float f = float(i), top = 3.7 - f * .75 + 1.9 * (texture2D(uNoise, vec2(land * (.021 + f * .012) + f * .31, .13 + f * .2)).r - .5) * 2. + .28 * (texture2D(uNoise, vec2(land * .16, f * .3)).g - .5);
          float under = smoothstep(top + .03, top - .03, y);
          paper *= 1. - under * (.24 + .06 * f) * smoothstep(top - 1.9, top, y);
        }
        vec2 disc = vec2((fract(side * .5 + x * .5) - .25) * 26., y - 3.9);
        paper *= 1. + .30 * smoothstep(.76, .70, length(disc));
        // What the lord of the room had painted on its paper, in ink.
        float ink = 0.; vec2 at = vec2(vAt.x * 104., y);
        if (uScene > 1.5 && uScene < 2.5) { // reeds and rain on a pond
          for (int i = 0; i < 2; i++) { float f = float(i), k = at.x * (.9 + f * .5) + f * 3.3, id = floor(k), h = fract(sin(id * 91.7 + f * 7.) * 43758.5), tall = 1.6 + 2.6 * h; float x0 = fract(k) - .5 + (h - .5) * .5 - .10 * (y / tall) * (y / tall) * (h > .5 ? 1. : -1.); ink = max(ink, smoothstep(.045, .02, abs(x0) * (1. + y / tall * .4)) * step(y, tall)); ink = max(ink, smoothstep(.02, -.02, length((vec2(x0, y - tall)) * vec2(1.9, .62)) - .17) * step(.4, h)); }
        } else if (uScene > 4.5 && uScene < 5.5) { // webs in the corners of each wall
          for (int i = 0; i < 2; i++) { vec2 q = vec2(i == 0 ? x * 13. : (1. - x) * 13., 5.2 - y); float r = length(q), b = atan(q.x, q.y) * 6.; ink = max(ink, max(smoothstep(.05, .02, abs(fract(b) - .5) * r * .167 * step(.1, r)), smoothstep(.09, .04, abs(fract(r * 1.6 + .14 * cos((fract(b) - .5) * 6.28)) - .5) * .62)) * smoothstep(5.2, 4., r) * .9); }
        } else if (uScene > 5.5 && uScene < 6.5) { // cedars on a mountain
          float k = at.x * .42, id = floor(k), h = fract(sin(id * 57.3) * 43758.5), top = 2.4 + 2.2 * h, d = top - y; ink = smoothstep(.03, -.03, abs(fract(k) - .5 + (h - .5) * .3) - .34 * clamp(d / top, 0., 1.) * (.55 + .45 * fract(d * 1.7))) * step(0., d) * .8;
        } else if (uScene > 6.5) { // the great wave
          float k = at.x * .24, w = 2.3 + 1.1 * sin(k * 1.9) + .5 * sin(k * 4.3 + 1.); float d = w - y; ink = smoothstep(-.03, .03, d) * (.45 + .55 * smoothstep(.12, .2, abs(fract(d * 1.5) - .5))); ink *= 1. - .9 * smoothstep(.22, .1, abs(d - .12) - .10 * texture2D(uNoise, at * .11).b);
        } else if (uScene > 3.5 && uScene < 4.5) { // ghost flames, and eyes that open
          float k = at.x * .55, id = floor(k), h = fract(sin(id * 33.1) * 43758.5); vec2 q = vec2(fract(k) - .5, y - 1.2 - 2.2 * h - .12 * sin(uTime + id)); q.x += .08 * sin(q.y * 5. - uTime * 2. + id); float fl = abs(q.x) - .17 * sqrt(max(0., 1. - abs(q.y * 1.5 + .2))) * smoothstep(.9, -.4, q.y); ink = 0.; paper += vec3(.35, .55, 1.) * smoothstep(.02, -.05, fl) * .8 * step(abs(q.y), .8);
          vec2 e = vec2(fract(k * .5 + .25) - .5, y - 4.1); float open = smoothstep(.55, .8, sin(uTime * .5 + floor(k * .5 + .25) * 2.1)); float eye = length(e * vec2(3.2, 3.4 / max(.05, open))) - .5; paper += vec3(1., .85, .3) * smoothstep(.06, -.06, eye) * step(.05, open) * (1. - smoothstep(.10, .06, abs(e.x) * 1.8 + abs(e.y) * .12));
        } else if (uScene > 2.5 && uScene < 3.5) { // bricks where the plaster has gone
          float gone = smoothstep(.50, .54, texture2D(uNoise, at * vec2(.028, .06)).r + .1 * texture2D(uNoise, at * .2).g); vec2 q = vec2(at.x * 1.1 + .5 * mod(floor(y * 2.4), 2.), y * 2.4); vec2 f = abs(fract(q) - .5); ink = gone * (.30 + .55 * max(smoothstep(.42, .46, f.x), smoothstep(.36, .42, f.y)));
        }
        paper *= 1. - .62 * ink;
        // A shape goes by behind the paper: horned, tall, never twice alike.
        for (int i = 0; i < 3; i++) {
          float f = float(i), c = fract(uTime * (.010 + f * .004) * (i == 1 ? -1. : 1.) + f * .37);
          vec2 q = vec2((fract(vAt.x - c + .5) - .5) * 105., y - .4);
          float tall = 2.6 + f * .8, sway = .12 * sin(uTime * 2. + f * 2. + q.y);
          float body = smoothstep(.12, -.12, abs(q.x + sway) - (.85 - .22 * q.y / tall) * step(q.y, tall));
          float head = smoothstep(.10, -.10, length((q - vec2(-sway, tall + .35)) * vec2(1., 1.05)) - .62);
          float horn = smoothstep(.08, -.08, abs(abs(q.x + sway) - .42 - (q.y - tall - .8) * .22) - .14 * (1. - (q.y - tall - .7) / .9)) * step(tall + .7, q.y) * step(q.y, tall + 1.6);
          paper *= 1. - .72 * max(body, max(head, horn));
        }
        // Joinery: strong posts, hemp leaves of thin slats below and above, and few slats in the middle, where the painting is.
        vec2 q = vec2(fract(x * 4.) * 3.25, y); float px = fwidth(y) + fwidth(vAt.x) * 104.;
        float leaf = hemp(q - vec2(1.625, .52), .62, px) * max(step(q.y, 1.44), step(4.42, q.y));
        vec2 slat = max(rod(q.x - 1.625, .035, px), max(rod(abs(q.x - 1.625) - .82, .022, px), max(rod(q.y - 2.44, .022, px), rod(q.y - 3.42, .022, px)))) * step(1.44, q.y) * step(q.y, 4.42);
        vec2 post = max(rod(min(q.x, 3.25 - q.x), .13, px), max(rod(q.y - 1.47, .06, px), rod(q.y - 4.40, .06, px)));
        if (min(x, 1. - x) < .016) post = rod(min(x, 1. - x) * 13., .20, px);
        float vein = .82 + .36 * texture2D(uNoise, vec2(vAt.x * 90., y * .35)).g;
        // The slats stand in front of the paper: a thin shade at their feet, light on the side of the lamp.
        paper *= 1. - .30 * max(rod(q.x - 1.66, .06, .10).x, rod(q.y - 1.38, .08, .16).x) * step(.42, y);
        vec3 wood = vec3(.150, .062, .050) * vein + tone * .030;
        vec3 c = mix(paper, wood * 1.1 + paper * .10, leaf * .9);
        c = mix(c, wood * (.85 + .7 * slat.y) + tone * .035 * slat.y, slat.x);
        c = mix(c, (wood + uLac * .12) * (.8 + .8 * post.y) + tone * .04 * post.y, post.x);
        float skirt = 1. - smoothstep(-.1, .0, y - .4), band = smoothstep(5.05, 5.1, y);
        c = mix(c, uLac * (.8 + .4 * texture2D(uNoise, vec2(vAt.x * 60., y * .2)).g), max(skirt, band));
        // Waves in gold on the lacquer of the foot and of the band.
        vec2 sea = vec2(vAt.x * 240., (y + .9) * 3.6); float wave = floor(sea.y); sea.x += mod(wave, 2.) * .5;
        float arc = length(vec2(fract(sea.x) - .5, fract(sea.y) * .55)), rings = abs(fract(arc * 6.) - .5), soft = fwidth(arc * 6.);
        c = mix(c, vec3(.62, .36, .12) * (.5 + .5 * glow), (1. - smoothstep(.10, .10 + soft * 1.2 + .04, rings)) * step(arc, .52) * .38 * max(skirt * smoothstep(-1.6, -.4, y), band * .6) * smoothstep(1.2, .5, soft));
        c = mix(c, vec3(.85, .56, .2) * (.6 + .5 * glow), max(smoothstep(.05, .03, abs(y - .42)), smoothstep(.05, .03, abs(y - 5.05))) * .9);
        c *= 1. + uAngry * .5 * sin(uTime * 9.) * vec3(1., .1, .1);
        // It melts into the dark below and above.
        float a = smoothstep(-5., -.6, y) * smoothstep(9., 6.2, y);
        c = mix(uHaze * .35, c, smoothstep(-2., .4, y));
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** Eight sides around a rectangle or a circle of this half size. */
export function wallsShape(hx: number, hz: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 15, 8, 1, true, Math.PI / 8);
  g.scale(hx / Math.cos(Math.PI / 8), 1, hz / Math.cos(Math.PI / 8)).translate(0, 2.2, 0);
  return g;
}

/** Sparks, petals, embers: thrown once, moved by the shader alone. */
const MOST = 900;
export class Sparks {
  readonly shape = new THREE.BufferGeometry();
  readonly material: THREE.ShaderMaterial;
  private readonly a = { from: new Float32Array(MOST * 3), go: new Float32Array(MOST * 3), tint: new Float32Array(MOST * 3), life: new Float32Array(MOST * 4) };
  private next = 0;
  private readonly tint = new THREE.Color();
  constructor() {
    this.a.life.fill(-100);
    this.shape.setAttribute('position', new THREE.BufferAttribute(this.a.from, 3));
    this.shape.setAttribute('go', new THREE.BufferAttribute(this.a.go, 3));
    this.shape.setAttribute('tint', new THREE.BufferAttribute(this.a.tint, 3));
    this.shape.setAttribute('life', new THREE.BufferAttribute(this.a.life, 4));
    this.shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uTall: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute vec3 go, tint; attribute vec4 life; uniform float uTime, uTall; varying vec3 vTint; varying float vK;
        void main() {
          float t = uTime - life.x; vK = t / life.y; vTint = tint;
          vec3 p = position + go * (1. - exp(-t * 2.2)) / 2.2; p.y -= life.w * t * t * .5; if (life.w > 0.) p.y = max(p.y, min(position.y, .05));
          vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
          gl_PointSize = vK < 0. || vK > 1. ? 0. : life.z * uTall * (1. - vK * .6) / -m.z;
        }`,
      fragmentShader: 'varying vec3 vTint; varying float vK; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .0, r); a = a * a * (1. - vK); gl_FragColor = vec4((vTint + .5 * smoothstep(.5, 0., r)) * a * 1.6, a); }',
    });
  }
  /** `wide`: speed to the sides, `up`: upwards, `fall`: weight (0 floats). */
  throw(n: number, x: number, y: number, z: number, { color = '#ffb45a', wide = 3, up = 3, life = 0.7, size = 0.16, fall = 8, spread = 0.2, along }: { color?: string; wide?: number; up?: number; life?: number; size?: number; fall?: number; spread?: number; along?: readonly [number, number] } = {}) {
    const { from, go, tint, life: l } = this.a, c = this.tint.set(color), now = this.material.uniforms.uTime!.value as number;
    for (let i = 0; i < n; i++) {
      const k = this.next = (this.next + 1) % MOST, a = Math.random() * Math.PI * 2, v = wide * (0.35 + Math.random() * 0.9), d = Math.sqrt(Math.random()) * spread;
      from.set([x + Math.sin(a) * d, y + (Math.random() - 0.5) * spread * 0.4, z + Math.cos(a) * d], k * 3);
      go.set([Math.sin(a) * v + (along?.[0] ?? 0), up * (0.3 + Math.random()), Math.cos(a) * v + (along?.[1] ?? 0)], k * 3);
      const w = 0.75 + Math.random() * 0.4;
      tint.set([c.r * w, c.g * w, c.b * w], k * 3);
      l.set([now, life * (0.6 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), fall], k * 4);
    }
    for (const key of ['position', 'go', 'tint', 'life']) this.shape.attributes[key]!.needsUpdate = true;
  }
}

/** What always floats in the air of a room. */
export function motesOf(mood: Mood, n: number) {
  const g = new THREE.BufferGeometry(), at = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    at.set([(Math.random() - 0.5) * 44, Math.random() * 14, (Math.random() - 0.5) * 44], i * 3);
    seed[i] = Math.random();
  }
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uTall: { value: 800 }, uTint: { value: new THREE.Color(mood.motes) }, uNear: { value: new THREE.Vector3() }, uGust: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */ `
      attribute float seed; uniform float uTime, uTall; uniform vec3 uNear; uniform vec2 uGust; varying float vA;
      void main() {
        vec3 p = position; float t = uTime * (.25 + seed * .3);
        p += vec3(sin(t + seed * 40.) * 1.3 , uTime * (.22 + seed * .4), cos(t * .8 + seed * 70.) * 1.3); p.xz += uGust;
        p.xz = mod(p.xz - uNear.xz + 22., 44.) - 22. + uNear.xz; p.y = mod(p.y, 14.) - 4.;
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
        vA = (.45 + .55 * sin(uTime * 2. + seed * 60.)) * smoothstep(1.5, 4., -m.z) * smoothstep(-4., -2., p.y) * smoothstep(10., 7., p.y);
        gl_PointSize = (.05 + .07 * seed) * uTall / -m.z;
      }`,
    fragmentShader: 'uniform vec3 uTint; varying float vA; void main() { float a = smoothstep(1., 0., length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(uTint * a * a * vA * 1.4, a * vA); }',
  });
  return { shape: g, material: m };
}

/** What stands in a room: the material of the games, that melts below into the dark and opens where it would hide who is played. */
export const veil = { uHero: { value: new THREE.Vector4(0, 0, 0, 1) } };
const propPaints: (THREE.MeshStandardMaterial | undefined)[] = [];
/** `many`: for an InstancedMesh (see `thinMaterial`). */
export function propMaterial(many = false): THREE.MeshStandardMaterial {
  const known = propPaints[+many];
  if (known) return known;
  const props = (propPaints[+many] = isleMaterial().clone());
  const own = isleMaterial().onBeforeCompile;
  props.onBeforeCompile = (s, r) => {
    own.call(props, s, r);
    s.uniforms.uHero = veil.uHero;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vFar;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 stands = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        stands = instanceMatrix * stands;
      #endif
      vHigh = (modelMatrix * stands).y; vFar = -mvPosition.z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uHero; varying float vHigh, vFar;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 off = (gl_FragCoord.xy - uHero.xy) / uHero.w;
      float hides = smoothstep(.30, .17, length(off * vec2(1., .8))) * smoothstep(.4, 1.6, uHero.z - vFar) + smoothstep(5.4, 3.2, vFar) + smoothstep(1.4, 3.2, uHero.z - vFar) * smoothstep(2.3, 3., vHigh);
      if (hides > .02 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < hides * .96) discard;
      diffuseColor.rgb *= smoothstep(-13., -.6, vHigh) * .9 + .1;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(-13., -.6, vHigh);');
  };
  props.customProgramCacheKey = () => 'pit-props';
  return props;
}
