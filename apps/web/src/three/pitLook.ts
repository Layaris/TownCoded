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
const BOSS: Record<AbyssBoss, readonly [haze: string, lamp: string, wood: string, motes: string]> = {
  kappa: ['#0f4a4c', '#6fe3c8', '#6d6f58', '#9ff5d8'],
  nurikabe: ['#4a3a2c', '#ffc98a', '#8a765c', '#ffdfa8'],
  bakeneko: ['#3a1c5e', '#ff9ad8', '#7a4a5e', '#c8a0ff'],
  jorogumo: ['#47142c', '#ff7d86', '#6e4048', '#ffd0d8'],
  tengu: ['#2b3f6e', '#a8c8ff', '#7a5648', '#ffb46a'],
  umibozu: ['#0c2b5a', '#7ab8ff', '#4f5f78', '#a8dcff'],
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
      const [haze, lamp, wood, motes] = BOSS[boss];
      return { ...base, top: '#08060f', low: haze, haze, fog: [22, 70], sky: '#c8c0e8', ambient: 0.95, sun: 1.9, key: '#ffeedd', lamps: [[lamp, 42], ['#ffb163', 26], [lamp, 42], ['#ffb163', 26]], wood, rim: '#8e2b2a', motes, walls: 3 };
    }
  }
}

// ---------------------------------------------------------------------------
// The boards

const HIGH = 0.55, GAP = 0.022, RIM = 0.17;
/** Where each slab is in the picture that moves them. */
export const ROOM_FOR = 96;

export function boardsOf(plan: FloorPlan, mood: Mood): THREE.BufferGeometry {
  const at: number[] = [], normal: number[] = [], color: number[] = [], wood: number[] = [], slab: number[] = [], heart: number[] = [];
  const rim = new THREE.Color(mood.rim), gold = new THREE.Color('#d9a045'), dark = new THREE.Color(mood.rim).multiplyScalar(0.42), plank = new THREE.Color(mood.wood);
  plan.slabs.forEach((s, id) => {
    const o = middle(s);
    /** Four corners, seen from the side of `n`. */
    const quad = (p: readonly (readonly number[])[], n: readonly number[], tint: THREE.Color, isWood: number) => {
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
      }
    };
    const { spot, us, vs, wall } = shape(s);
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const border = us[i]!.e || us[i + 1]!.e || vs[j]!.e || vs[j + 1]!.e;
      const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => { const [x, z] = spot(us[a!]!.t, vs[b!]!.t); return [x, 0, z]; });
      quad(p, [0, 1, 0], border ? rim : plank, border ? 0 : 1);
    }
    for (const line of wall) for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]!, [bx, bz] = line[i + 1]!;
      let nx = bz - az, nz = ax - bx;
      const long = Math.hypot(nx, nz) || 1;
      nx /= long; nz /= long;
      if (nx * ((ax + bx) / 2 - o.x) + nz * ((az + bz) / 2 - o.z) < 0) [nx, nz] = [-nx, -nz];
      quad([[ax, 0, az], [bx, 0, bz], [bx, -0.07, bz], [ax, -0.07, az]], [nx, 0, nz], gold, 0);
      quad([[ax, -0.07, az], [bx, -0.07, bz], [bx, -HIGH, bz], [ax, -HIGH, az]], [nx, 0, nz], rim, 0);
      quad([[ax, -HIGH, az], [bx, -HIGH, bz], [o.x * 0.12 + bx * 0.88, -HIGH - 0.45, o.z * 0.12 + bz * 0.88], [o.x * 0.12 + ax * 0.88, -HIGH - 0.45, o.z * 0.12 + az * 0.88]], [nx * 0.9, -0.43, nz * 0.9], dark, 0);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('wood', new THREE.Float32BufferAttribute(wood, 1));
  g.setAttribute('slab', new THREE.Float32BufferAttribute(slab, 1));
  g.setAttribute('heart', new THREE.Float32BufferAttribute(heart, 2));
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
export function boardsMaterial(state: THREE.DataTexture, seal = 0) {
  const uniforms = { uState: { value: state }, uTime: { value: 0 }, uWet: { value: 0 }, uNoise: { value: noiseTexture() }, uRim: { value: 0.12 }, uSeal: { value: seal } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float wood, slab; attribute vec2 heart; uniform sampler2D uState; uniform float uTime;
      varying float vWood, vHot; varying vec2 vFloor; varying float vDeep;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 st = texture2D(uState, vec2(slab, .5));
      vWood = wood; vHot = st.z; vFloor = position.xz; vDeep = position.y;
      vec2 off = position.xz - heart;
      transformed.y -= st.x;
      transformed.y += dot(off, vec2(sin(slab * 311.), cos(slab * 311.))) * st.w;
      transformed.xz = mix(transformed.xz, heart, min(.6, st.x * .03));
      transformed += st.y * .035 * vec3(sin(uTime * 61. + slab * 90.), sin(uTime * 73. + slab * 50.), cos(uTime * 57. + slab * 70.));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uNoise; uniform float uWet, uTime, uRim, uSeal; varying float vWood, vHot, vDeep; varying vec2 vFloor;
      float boardHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float inked(float d) { float w = fwidth(d) + .004; return 1. - smoothstep(-w, w, d); }
      /* The seal painted in the middle of a room: three commas that chase each other, petals, two thin rings. */
      float sealOf(vec2 p) {
        float r = length(p), a = atan(p.x, p.y), ink = 0.;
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
        vec2 q = vFloor / vec2(.58, 4.3); float row = floor(q.x); q.y += boardHash(vec2(row, 3.)) * 7.;
        vec2 cell = vec2(row, floor(q.y)), in1 = fract(q);
        float w = fwidth(q.x) * .7 + .006, h = fwidth(q.y) * .7 + .001;
        seam = max(1. - smoothstep(w, w * 2.2, min(in1.x, 1. - in1.x)), 1. - smoothstep(h, h * 2.5, min(in1.y, 1. - in1.y)));
        float grain = texture2D(uNoise, vec2(vFloor.x * 1.3 + boardHash(cell), vFloor.y * .11)).g, fine = texture2D(uNoise, vec2(vFloor.x * 4.1, vFloor.y * .32)).b;
        diffuseColor.rgb *= .78 + .38 * boardHash(cell + 9.) + .34 * (grain - .5) + .2 * (fine - .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .94, .8), boardHash(cell + 21.));
        // Boards are a little round at their edges; two nails hold each end; many feet have dulled the middle.
        bevel = vec2(smoothstep(.10, .0, in1.x) - smoothstep(.90, 1., in1.x), (smoothstep(.014, .0, in1.y) - smoothstep(.986, 1., in1.y)) * .8);
        vec2 nail = vec2(abs(abs(in1.x - .5) - .27) * .58, min(in1.y, 1. - in1.y) * 4.3 - .13);
        float head = 1. - smoothstep(.018, .018 + fwidth(vFloor.x) * 1.4 + .004, length(nail));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .04, .045), head * .8);
        float worn = texture2D(uNoise, vFloor * .07 + .3).r;
        diffuseColor.rgb *= .86 + .30 * worn;
        if (uSeal > .5) {
          leaf = sealOf(vFloor / 1.16) * smoothstep(.30, .52, texture2D(uNoise, vFloor * .31).r * .55 + fine * .35 + .12) * (1. - seam);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .50, .16), leaf * .52);
        }
        diffuseColor.rgb *= 1. - .5 * seam;
      } else diffuseColor.rgb *= .9 + .22 * texture2D(uNoise, vFloor * .4 + vDeep).g;
      float puddle = uWet * smoothstep(.38, .62, texture2D(uNoise, vFloor * .055).r);
      diffuseColor.rgb *= 1. - .35 * puddle;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor + .2 * seam - .12 * vWood - .18 * leaf, .08, puddle * .9);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal - (viewMatrix * vec4(bevel.x, 0., bevel.y, 0.)).xyz * .34 * vWood);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // About to fall: light comes through the cracks.
      if (vHot > .001) {
        float a = texture2D(uNoise, vFloor * .16).g, b = texture2D(uNoise, vFloor * .16 + .37).g;
        float line = 1. - smoothstep(0., .05 + .06 * vHot, abs(a - b));
        totalEmissiveRadiance += vHot * (vec3(1., .33, .06) * line * 2.4 + vec3(.55, .09, .02) * (.35 + .3 * sin(uTime * 16.)));
      }
      totalEmissiveRadiance += vColor.rgb * uRim * (1. - vWood) * step(-.09, vDeep);`);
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
export function wallMaterial(mood: Mood, tone: string, other: string) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { uTone: { value: new THREE.Color(tone) }, uOther: { value: new THREE.Color(other) }, uHaze: { value: new THREE.Color(mood.haze) }, uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uAngry: { value: 0 } },
    vertexShader: 'varying vec2 vAt; varying vec3 vSpot; void main() { vAt = uv; vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uTone, uOther, uHaze; uniform sampler2D uNoise; uniform float uTime, uAngry; varying vec2 vAt; varying vec3 vSpot;
      float bar(float x, float w) { float f = fwidth(x); return 1. - smoothstep(w, w + f * 1.5, min(fract(x), 1. - fract(x))); }
      void main() {
        // Eight walls, each of four panels; feet of wood below, a painted band above.
        float side = floor(vAt.x * 8.), x = fract(vAt.x * 8.), y = vSpot.y;
        vec3 tone = mix(uTone, uOther, step(4., mod(side + 2., 8.)));
        float glow = .5 + .5 * texture2D(uNoise, vec2(vAt.x * 3., uTime * .03)).r;
        vec3 paper = tone * (.34 + .42 * glow) * (.62 + .38 * smoothstep(6.4, 1., y));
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
        float grid = max(bar(x * 12., .035), bar(y * 1.35 + .1, .035)), frame = max(bar(x * 4., .028), max(smoothstep(.99, .992, x), smoothstep(.01, .008, x)));
        vec3 c = mix(paper, vec3(.16, .07, .06), max(grid * .85, frame));
        float skirt = 1. - smoothstep(-.1, .0, y - .4), band = smoothstep(5.05, 5.1, y);
        c = mix(c, vec3(.20, .08, .07) * (.8 + .4 * texture2D(uNoise, vec2(vAt.x * 60., y * .2)).g), max(skirt, band));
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
let props: THREE.MeshStandardMaterial | undefined;
export function propMaterial(): THREE.MeshStandardMaterial {
  if (props) return props;
  props = isleMaterial().clone();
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
      float hides = smoothstep(.30, .17, length(off * vec2(1., .8))) * smoothstep(.4, 1.6, uHero.z - vFar) + smoothstep(4.2, 2.6, vFar) + smoothstep(1.4, 3.2, uHero.z - vFar) * smoothstep(2.3, 3., vHigh);
      if (hides > .02 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < hides * .96) discard;
      diffuseColor.rgb *= smoothstep(-13., -.6, vHigh) * .9 + .1;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(-13., -.6, vHigh);');
  };
  props.customProgramCacheKey = () => 'pit-props';
  return props;
}
