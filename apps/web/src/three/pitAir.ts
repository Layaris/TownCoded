import * as THREE from 'three';
import type { AbyssBoss } from '@towncoded/shared';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ball, lump, model, pipe, rod, turned, type Bit, type V3 } from './isleShapes';
import type { Mood } from './pitLook';
import { noiseTexture } from './townLight';

/**
 * What lies around and below the boards of the pagoda: the sea of mist or of water, the glow of the lanterns, and what the lord
 * of the bottom has brought into its room. Looks only: nobody walks here, so nothing of this is solid.
 */

/** `mist`: clouds that turn slowly over the dark. `pond`: still water with ripples. `sea`: black waves with foam. */
export type Below = 'mist' | 'pond' | 'sea';

const TAU = Math.PI * 2;
/** Eight sides like the walls, or a wide circle where there are none; rings close enough for waves to bend. */
export function belowShape(hx: number, hz: number, walls: boolean, rows: number): THREE.BufferGeometry {
  const n = walls ? 8 : 40, per = walls ? 6 : 1, cols = n * per, at: number[] = [], index: number[] = [];
  const k = walls ? 1 / Math.cos(Math.PI / 8) : 1;
  const corner = (i: number) => { const a = (walls ? Math.PI / 8 : 0) + (i / n) * TAU; return [Math.sin(a) * hx * k, Math.cos(a) * hz * k] as const; };
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const i = Math.floor(c / per), t = (c % per) / per, [ax, az] = corner(i), [bx, bz] = corner(i + 1), far = r / rows;
    at.push((ax + (bx - ax) * t) * far, 0, (az + (bz - az) * t) * far);
    if (r < rows && c < cols) {
      const o = r * (cols + 1) + c;
      index.push(o, o + cols + 1, o + 1, o + 1, o + cols + 1, o + cols + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

export function belowMaterial(kind: Below, mood: Mood, reach: number, walls: boolean, shore: number, lite = false) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, defines: kind === 'mist' ? { LAYERS: lite ? 2 : 3 } : { WATER: 1, ...(kind === 'sea' ? { SEA: 1 } : {}) },
    uniforms: {
      uTime: { value: 0 }, uNoise: { value: noiseTexture() }, uReach: { value: reach }, uWalls: { value: walls ? 1 : 0 }, uShore: { value: shore },
      uDeep: { value: new THREE.Color(mood.low).multiplyScalar(0.35) }, uHaze: { value: new THREE.Color(mood.haze) }, uLamp: { value: mood.lamps[0]![1] ? new THREE.Color(mood.lamps[0]![0]) : new THREE.Color(mood.motes).multiplyScalar(0.25) }, uMoon: { value: mood.moon },
      // The hall of the twins is warm on one side and cold on the other, the mist too.
      uCold: { value: new THREE.Color(mood.lamps[2]![0]) }, uTwo: { value: mood.walls === 2 ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec3 vSpot;
      void main() {
        vec3 p = position;
        #ifdef SEA
          p.y += .22 * sin(p.x * .62 + uTime * 1.1) + .16 * sin(p.z * .85 - uTime * .9 + p.x * .3);
        #endif
        vec4 w = modelMatrix * vec4(p, 1.); vSpot = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uReach, uWalls, uShore, uMoon, uTwo; uniform vec3 uDeep, uHaze, uLamp, uCold; uniform sampler2D uNoise; varying vec3 vSpot;
      vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
      void main() {
        vec3 way = normalize(vSpot - cameraPosition); float far = length(vSpot.xz), t = uTime;
        vec2 slant = way.xz / max(.18, -way.y); vec3 c; float a;
        #ifdef WATER
          // Two sheets of ripples cross; what they mirror is the paper of the walls and its lanterns.
          vec2 q = vSpot.xz;
          float n1 = texture2D(uNoise, q * .060 + t * .012).g, n2 = texture2D(uNoise, q * .083 - t * vec2(.010, .014)).g, n3 = texture2D(uNoise, q * .024 + t * .006).r;
          vec3 n = normalize(vec3((n1 - .5) * .55 + (n3 - .5) * .25, 1., (n2 - .5) * .55));
          vec3 r = reflect(way, n); float up = clamp(r.y * 2.2, 0., 1.), edge = pow(1. - max(0., dot(-way, n)), 3.);
          float ang = atan(r.x, r.z) / 6.2831853;
          vec3 mirror = mix(uLamp * .75, uHaze * .5, smoothstep(.1, .85, up));
          mirror += uLamp * 1.5 * pow(.5 + .5 * cos(ang * 62.8318), 14.) * smoothstep(.42, .2, abs(r.y - .42));
          float cau = 1. - abs(texture2D(uNoise, q * .15 + slant * .1 + t * .02).g - texture2D(uNoise, q * .13 - slant * .1 - t * .017).g) * 9.;
          c = uDeep + uHaze * (.26 + .3 * n3) + uLamp * .16 * smoothstep(.4, 1., cau);
          c = mix(c, mirror, clamp(edge * .95 + .1, 0., .85));
          // Rings that leave the boards, and the foam at their foot.
          float shore = far - uShore, ring = sin(shore * 5. - t * 1.6 + n1 * 5.) * .5 + .5;
          c += uLamp * .22 * smoothstep(.9, 1., ring) * smoothstep(4.5, .3, abs(shore));
          float foam = smoothstep(.55, .0, abs(shore + .25) - .55 * (n1 - .42));
          #ifdef SEA
            float crest = sin(q.x * .62 + t * 1.1) * .22 + sin(q.y * .85 - t * .9 + q.x * .3) * .16;
            foam = max(foam, smoothstep(.12, .34, crest + (n2 - .5) * .34) * smoothstep(.42, .66, texture2D(uNoise, q * .19 + t * .03).b * .5 + n1 * .5));
          #endif
          c = mix(c, vec3(.78, .92, .98) * (.35 + .4 * uLamp + .3 * n2), clamp(foam, 0., 1.) * .5);
          a = .97;
        #else
          // Three layers of cloud, each deeper than the last, that turn around the middle like what drains from a well.
          float cold = uTwo * smoothstep(-7., 7., vSpot.x); vec3 lamp = mix(uLamp, uCold, cold), haze = mix(uHaze, uCold * .30, cold);
          vec3 sum = uDeep; float cover = 0.;
          for (int i = 0; i < LAYERS; i++) {
            float f = float(LAYERS - 1 - i); vec2 p = turned(vSpot.xz + slant * f * 1.7, t * (.012 + .006 * f) + 5. / (far * .12 + 1.6) + f);
            float bend = texture2D(uNoise, p * .013 + f * .3).r;
            float n = texture2D(uNoise, p * .030 + bend * .35 + t * .003).r * .82 + texture2D(uNoise, p * .052 - bend * .2 - t * .005).g * .18;
            float thick = smoothstep(.34 + .03 * f, .74, n);
            float light = clamp((n - texture2D(uNoise, (p + vec2(.9, -1.2)) * .030 + bend * .35 + t * .003).r * .82 - .09) * 2.6 + .55, 0., 1.5);
            vec3 tint = mix(haze * .34, haze * .92 + lamp * .07, light) * (1. - .28 * f);
            sum = mix(sum, tint, thick * .86); cover = max(cover, thick);
          }
          // The light of the room falls on what is near the boards; veins of cold light run deep.
          sum += lamp * .13 * exp(-pow(max(0., far - uShore) * .30, 2.)) * (.35 + cover) * uWalls;
          float vein = 1. - abs(texture2D(uNoise, turned(vSpot.xz + slant * 5., t * .02) * .021).r - .5) * 26.;
          sum += (haze + lamp * .3) * smoothstep(.0, 1., vein) * (1. - cover) * .22;
          c = sum; a = mix(.93, .99, cover);
        #endif
        a *= uWalls > .5 ? 1. : smoothstep(uReach, uReach * .45, far);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The halo of every lantern of a room, one draw call. */
export function halosOf(at: readonly (readonly [x: number, y: number, z: number, size: number])[], color: string) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, y, z]) => [x, y, z]), 3));
  shape.setAttribute('size', new THREE.Float32BufferAttribute(at.map((o) => o[3]), 1));
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uTall: { value: 800 }, uTint: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      attribute float size; uniform float uTime, uTall; varying float vA;
      void main() {
        vec4 m = modelViewMatrix * vec4(position, 1.); float far = -m.z;
        // A little nearer than the paper, so that the lantern does not cut its own light.
        m.xyz *= 1. - min(.5, .5 / max(.6, far)); gl_Position = projectionMatrix * m;
        vA = (.86 + .09 * sin(uTime * 6.3 + position.x * 9.) + .05 * sin(uTime * 15. + position.z * 7.)) * smoothstep(4.5, 8., far) * (1. - smoothstep(26., 70., far));
        gl_PointSize = min(size * uTall * 1.5 / max(.5, far), 420.);
      }`,
    fragmentShader: 'uniform vec3 uTint; varying float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - r), 2.4) * .85 + exp(-r * r * 26.) * .35; gl_FragColor = vec4(uTint * a * vA, a * vA); }',
  });
  return { shape, material };
}

/** Who watches from the dark beyond the boards: pairs of eyes that open, look and close, each at its own pace. */
export function watchersOf(n: number) {
  const { shape, material } = halosOf(Array.from({ length: n }, (_, i) => { const a = i * 2.39996, d = 17 + ((i * 0.618) % 1) * 12; return [Math.sin(a) * d, 0.4 + ((i * 0.381) % 1) * 4, Math.cos(a) * d, 0.85 + ((i * 0.27) % 1) * 0.6] as const; }), '#ffc24a');
  material.uniforms.uDark = { value: 1 };
  material.vertexShader = /* glsl */ `
    attribute float size; uniform float uTime, uTall; varying float vOpen, vCold;
    void main() {
      float id = position.x * 3.7 + position.z; vec3 p = position + vec3(sin(uTime * .17 + id), .3 * sin(uTime * .4 + id), cos(uTime * .13 + id)) * .8;
      vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; vCold = step(.6, fract(id * 1.31));
      float t = sin(uTime * (.22 + .1 * fract(id)) + id * 2.); vOpen = smoothstep(.0, .25, t) * (1. - .95 * smoothstep(.985, 1., sin(uTime * 1.3 + id)));
      gl_PointSize = size * uTall * 1.18 / max(1., -m.z);
    }`;
  material.fragmentShader = /* glsl */ `
    uniform vec3 uTint; uniform float uDark; varying float vOpen, vCold;
    void main() {
      vec2 p = (gl_PointCoord - .5) * 2.; p.x = abs(p.x) - .42; p.y += p.x * .35;
      float lid = max(.02, vOpen), eye = length(p * vec2(3.2, 6.2 / lid)), glow = exp(-dot(p, p) * 9.) * .22 * vOpen;
      float a = smoothstep(1., .72, eye) * step(.05, vOpen) * (1. - .92 * smoothstep(1., .5, length(p * vec2(17., 5.))));
      vec3 c = mix(uTint, vec3(.45, .8, 1.), vCold); gl_FragColor = vec4(c * (a * 1.1 + glow) * uDark, (a + glow) * uDark);
    }`;
  return { shape, material };
}

// ---------------------------------------------------------------------------
// What each lord keeps in its room

export interface Keepsake { shape: () => THREE.BufferGeometry; at: readonly (readonly [x: number, y: number, z: number, size: number, yaw: number])[]; bobs?: boolean }
const spread = (n: number, near: number, far: number, y: number, small: number, big: number, seed = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = seed + i * 2.39996, k = ((i * 0.618 + seed) % 1), d = near + (far - near) * ((i * 0.381 + seed * 0.7) % 1);
    return [Math.sin(a) * d, y, Math.cos(a) * d, small + (big - small) * k, a * 3] as const;
  });

/** Round leaves with their cut, one flower open. */
const lotus = () => {
  const bits: Bit[] = [];
  const leaf = (x: number, z: number, r: number, turn: number, y: number, c: string) => {
    bits.push({ g: turned([[0, 0.03], [r * 0.4, 0], [r * 0.86, 0.02], [r, 0.09]], 26, true, turn, TAU - 0.42), c, low: '#1c5a3c', at: [x, y, z] });
    for (let i = 0; i < 7; i++) { const a = turn + 0.25 + i * 0.84; bits.push({ g: pipe([[0, 0.045, 0], [Math.sin(a) * r * 0.5, 0.022, Math.cos(a) * r * 0.5], [Math.sin(a) * r * 0.9, 0.05, Math.cos(a) * r * 0.9]], 0.011, 4, 6), c: '#a8dc8a', at: [x, y, z] }); }
  };
  leaf(0, 0, 0.72, 0.4, 0, '#4fa564'); leaf(0.98, 0.42, 0.5, 2.2, 0.02, '#3f9058'); leaf(-0.62, 0.86, 0.42, 4.1, 0.01, '#63b56c');
  const petal = (long: number, wide: number) => { const g = new THREE.SphereGeometry(1, 9, 8).scale(wide, long / 2, wide * 0.28); g.translate(0, long / 2, 0); return g; };
  for (const [n, tilt, long, c] of [[8, 1.12, 0.36, '#ff9ec4'], [8, 0.72, 0.35, '#ffc0d8'], [5, 0.34, 0.29, '#ffe6f0']] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + tilt;
    const g = petal(long, 0.10).rotateX(tilt).rotateY(a);
    bits.push({ g, c, low: '#ff6aa6', glow: 0.32, at: [0.12, 0.1, -0.08] });
  }
  bits.push({ g: ball(0.075, 12, 8), c: '#ffe27a', glow: 0.7, at: [0.12, 0.22, -0.08] });
  return model(bits);
};
/** A cluster of reeds. */
const reeds = () => {
  const bits: Bit[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = 0.08 + 0.05 * i, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 1.5 + ((i * 7) % 5) * 0.24, lean = 0.16 + d * 0.5;
    bits.push({ g: pipe([[x, -0.8, z], [x * 1.2, h * 0.5, z * 1.2], [x + Math.sin(a) * lean, h, z + Math.cos(a) * lean]], 0.022, 5, 8), c: '#8ec46a', low: '#1f4a38' });
    if (i % 2) bits.push({ g: new THREE.CapsuleGeometry(0.052, 0.24, 4, 9), c: '#a86a3c', low: '#6a3c22', at: [x + Math.sin(a) * lean, h + 0.1, z + Math.cos(a) * lean] });
  }
  return model(bits);
};
/** A piece of the old wall that floats, with its moss and its bricks. */
const ruin = () => {
  const bits: Bit[] = [{ g: lump(0.62, 'ruin-foot', 0.3, 2), c: '#a99a84', low: '#4a4038', at: [0, -0.42, 0], size: [1.25, 0.9, 0.9] }];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 3 - (r > 2 ? 1 : 0); i++) {
    const x = (i - 1) * 0.5 + (r % 2) * 0.17 - 0.06, w = 0.46;
    bits.push({ g: new THREE.BoxGeometry(w, 0.25, 0.46), c: ['#cabda4', '#b8a88c', '#d6cbb4'][(r + i * 2) % 3]!, low: '#8a7a64', at: [x, r * 0.27, ((i * 3 + r) % 3) * 0.03], turn: [0, ((i + r) % 3 - 1) * 0.05, ((i * 2 + r) % 3 - 1) * 0.03] });
  }
  for (let i = 0; i < 9; i++) bits.push({ g: ball(0.14 + (i % 3) * 0.04, 9, 7), c: i % 2 ? '#8fbf52' : '#6a9c3e', low: '#3f6a2c', at: [-0.6 + i * 0.15, (i % 4 === 0 ? 0.72 : i > 6 ? 0.68 : 0.95) - 0.02, 0.05 + (i % 2) * 0.12], size: [1.1, 0.5, 1] });
  for (let i = 0; i < 4; i++) { const x = -0.55 + i * 0.36; bits.push({ g: pipe([[x, 0.9, 0.24], [x + 0.03, 0.5, 0.3], [x - 0.04, 0.1 - i * 0.08, 0.28]], 0.018, 5, 8), c: '#7cb04a', low: '#3f6a2c' }); }
  return model(bits);
};
/** A web across a corner of the walls, with what hangs from it. */
const web = () => {
  const bits: Bit[] = [], arms = 11, at = (i: number, r: number): V3 => { const a = (i / arms) * TAU, k = 1 + 0.12 * Math.sin(i * 2.7); return [Math.sin(a) * r * k, Math.cos(a) * r * k, 0.25 * r * r * 0.12]; };
  for (let i = 0; i < arms; i++) bits.push({ g: pipe([[0, 0, 0], at(i, 1.3), at(i, 2.5)], 0.015, 4, 5), c: '#f6e8ff', glow: 0.45 });
  for (let k = 1; k <= 7; k++) for (let i = 0; i < arms; i++) {
    const r = k * 0.32, p = at(i, r), q = at(i + 1, r), m: V3 = [(p[0] + q[0]) * 0.45, (p[1] + q[1]) * 0.45, (p[2] + q[2]) / 2];
    if ((i * 5 + k * 3) % 13) bits.push({ g: pipe([p, m, q], 0.010, 3, 4), c: '#ffe0ec', glow: 0.4 });
  }
  for (const [x, y, s] of [[0.7, -0.9, 1], [-0.9, 0.4, 0.75]] as const) {
    bits.push({ g: new THREE.CapsuleGeometry(0.17 * s, 0.42 * s, 6, 14), c: '#fff4f0', low: '#c89aa8', at: [x, y, 0.16], turn: [0, 0, 0.2] });
    for (let i = 0; i < 5; i++) bits.push({ g: new THREE.TorusGeometry(0.175 * s, 0.012, 4, 16).rotateX(Math.PI / 2 + 0.3), c: '#ffffff', glow: 0.2, at: [x, y + (i - 2) * 0.12 * s, 0.16], turn: [0, 0, 0.2] });
  }
  return model(bits);
};
/** A bough of red maple in the wind of the mountain. */
const maple = () => {
  const bits: Bit[] = [{ g: pipe([[0, -2.4, 0], [0.12, -0.6, 0], [-0.1, 0.9, 0.06], [0.2, 2.2, 0]], 0.13, 8, 14), c: '#6a4a3c', low: '#33242a' }];
  for (const [x, y, z] of [[0.9, 1.7, 0.2], [-0.95, 1.25, 0.1], [0.55, 2.5, -0.2]] as const) bits.push({ g: pipe([[0, y - 0.8, 0], [x * 0.5, y - 0.2, z * 0.5], [x, y, z]], 0.05, 6, 8), c: '#6a4a3c' });
  // Both faces of a real maple leaf, seven long fingers around the stalk: there are hundreds.
  const edge = [new THREE.Vector2(-0.008, -0.15), new THREE.Vector2(-0.008, -0.045)];
  [-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25].forEach((a, i, all) => {
    const long = [0.085, 0.135, 0.165, 0.185, 0.165, 0.135, 0.085][i]!, to = (t: number, r: number) => new THREE.Vector2(Math.sin(t) * r, Math.cos(t) * r);
    edge.push(to(a - 0.17, long * 0.56), to(a, long), to(a + 0.17, long * 0.56));
    if (i < all.length - 1) edge.push(to(a + 0.375, 0.048));
  });
  edge.push(new THREE.Vector2(0.008, -0.045), new THREE.Vector2(0.008, -0.15));
  const face = new THREE.ShapeGeometry(new THREE.Shape(edge)), leaf = mergeGeometries([face, face.clone().rotateY(Math.PI)])!;
  const crowns = [[0.95, 1.8, 0.2, 0.72], [-0.95, 1.4, 0.1, 0.66], [0.45, 2.7, -0.15, 0.82], [-0.25, 2.2, 0.35, 0.66]] as const;
  crowns.forEach(([x, y, z, r], k) => {
    for (let i = 0; i < 58; i++) {
      const v = 1 - ((i + 0.5) / 58) * 2, f = Math.sqrt(1 - v * v), a = i * 2.39996, d = r * (0.82 + ((i * 7) % 5) * 0.07);
      bits.push({ g: leaf, c: ['#ff5a34', '#ff8a3a', '#e23a2e', '#ffb04a'][(i + k) % 4]!, glow: 0.1, at: [x + Math.sin(a) * f * d * 1.15, y + v * d * 0.7, z + Math.cos(a) * f * d], turn: [i * 1.3, a, i * 0.7], size: 1.1 });
    }
  });
  return model(bits);
};
/** What is left of a boat, with its lamp still lit. */
const wreck = () => {
  const bits: Bit[] = [];
  for (let i = 0; i < 6; i++) { const z = -0.95 + i * 0.36, w = 0.62 * Math.sin(0.55 + i * 0.36), k = i === 2 ? 0.55 : 1; for (const s of [-1, 1]) bits.push({ g: pipe([[0, -0.36, z], [s * w * 0.75, -0.2, z], [s * w, 0.34 * k, z]], 0.034, 5, 7), c: '#8a6a54', low: '#33303c' }); }
  for (const s of [-1, 1]) for (let r = 0; r < 3; r++) bits.push({ g: pipe([[s * 0.12, -0.16 + r * 0.2, -1.35], [s * (0.44 + r * 0.09), -0.22 + r * 0.2, -0.4], [s * (0.4 + r * 0.09), -0.2 + r * 0.2, r === 2 ? 0.3 : 0.95]], 0.05, 6, 9), c: '#9a7458', low: '#4a3c40' });
  bits.push({ g: rod(0.035, 0.06, 2.2, 8), c: '#8a6a54', at: [0, 0.8, -0.25], turn: [0.16, 0, 0.12] }, { g: pipe([[-0.62, 1.42, -0.1], [0, 1.5, -0.12], [0.56, 1.55, -0.08]], 0.028, 5, 6), c: '#8a6a54' });
  const sail = new THREE.PlaneGeometry(1.05, 0.95, 6, 5), p = sail.attributes.position!;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.16 * Math.cos(x * 2.6) * (0.5 - y)); if (y < -0.4) p.setY(i, y + 0.26 * Math.abs(Math.sin(x * 9))); }
  sail.computeVertexNormals();
  bits.push({ g: sail, c: '#c8d6e6', low: '#5a6e8c', at: [-0.03, 1.0, -0.04] }, { g: sail.clone().rotateY(Math.PI), c: '#a8b8cc', low: '#4a5c7a', at: [-0.03, 1.0, -0.05], size: [-1, 1, -1] });
  bits.push({ g: ball(0.13, 14, 10), c: '#ffd890', glow: 1, at: [0.05, 0.42, -1.32], size: [1, 1.2, 1] }, { g: rod(0.07, 0.07, 0.03, 10), c: '#2b2430', at: [0.05, 0.6, -1.32] });
  return model(bits);
};
/** Candles that burn cold on a bowl, for the cat of the ghosts. */
const candles = () => {
  const bits: Bit[] = [{ g: turned([[0, -0.16], [0.24, -0.12], [0.44, 0.04], [0.4, 0.06], [0, 0]], 22), c: '#5a3a78', low: '#241438' }, { g: new THREE.TorusGeometry(0.43, 0.022, 6, 26).rotateX(Math.PI / 2), c: '#ffcf6a', glow: 0.15, at: [0, 0.055, 0] }];
  for (const [x, z, h] of [[0, 0, 0.62], [0.2, 0.08, 0.36], [-0.17, 0.13, 0.44], [0.04, -0.2, 0.28]] as const) {
    bits.push({ g: turned([[0, 0], [0.085, 0], [0.075, h - 0.03], [0.06, h], [0, h - 0.02]], 12, false), c: '#fff0e2', low: '#d890c0', at: [x, 0, z] });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + h * 9; bits.push({ g: new THREE.CapsuleGeometry(0.014, 0.09 + 0.05 * i, 3, 6), c: '#fff6ec', at: [x + Math.sin(a) * 0.078, h - 0.1 - i * 0.02, z + Math.cos(a) * 0.078] }); }
    bits.push({ g: turned([[0, 0], [0.045, 0.05], [0.03, 0.13], [0, 0.24]], 10), c: '#d8f2ff', low: '#5a7cff', glow: 1, at: [x, h + 0.01, z] });
  }
  return model(bits);
};

/** Lacquered beams from pillar to pillar, with paper streamers and small bells between them. */
export function beamsOf(posts: readonly { x: number; z: number; h: number }[], links: readonly (readonly [number, number])[]) {
  const bits: Bit[] = [];
  for (const [i, j] of links) {
    const a = posts[i]!, b = posts[j]!, dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), at = (t: number, y: number, out = 0): V3 => [a.x + dx * t - (dz / long) * out, y, a.z + dz * t + (dx / long) * out];
    bits.push({ g: new THREE.BoxGeometry(long + 1.5, 0.3, 0.24), c: '#8e2b2a', low: '#5a1a20', at: at(0.5, 5.05), turn: [0, yaw, 0] }, { g: new THREE.BoxGeometry(long + 1.7, 0.09, 0.36), c: '#3a3560', at: at(0.5, 5.25), turn: [0, yaw, 0] });
    bits.push({ g: new THREE.BoxGeometry(long - 0.8, 0.16, 0.14), c: '#7a2426', at: at(0.5, 4.32), turn: [0, yaw, 0] });
    for (const t of [-0.75 / long, 1 + 0.75 / long]) bits.push({ g: new THREE.BoxGeometry(0.12, 0.33, 0.28), c: '#e8b04a', glow: 0.12, at: at(t, 5.05), turn: [0, yaw, 0] });
    for (const t of [0.25, 0.5, 0.75]) bits.push({ g: new THREE.BoxGeometry(0.16, 0.6, 0.16), c: '#a8563c', at: at(t, 4.68), turn: [0, yaw, 0] }, { g: new THREE.BoxGeometry(0.2, 0.11, 0.27), c: '#e8b04a', glow: 0.12, at: at(t, 5.05), turn: [0, yaw, 0] });
    // A rope that hangs in three arcs.
    for (let k = 0; k < 3; k++) {
      const p = (t: number) => at(0.08 + ((k + t) / 3) * 0.84, 4.22 - 0.34 * 4 * t * (1 - t), 0.1);
      bits.push({ g: pipe([p(0), p(0.25), p(0.5), p(0.75), p(1)], 0.045, 6, 12), c: '#e2c98c', low: '#b89a5c' });
      for (const t of [0.3, 0.7]) for (let f = 0; f < 3; f++) { const [x, y, z] = p(t); bits.push({ g: new THREE.BoxGeometry(0.15, 0.17, 0.012), c: '#fff8ea', glow: 0.1, at: [x + (f % 2 ? 0.05 : 0) * (dx / long), y - 0.14 - f * 0.15, z + (f % 2 ? 0.05 : 0) * (dz / long)], turn: [0, yaw, f % 2 ? 0.12 : -0.12] }); }
      const [x, y, z] = p(0.5);
      bits.push({ g: turned([[0, 0.02], [0.09, 0], [0.11, 0], [0.085, 0.06], [0.05, 0.15], [0, 0.16]], 10, false), c: '#f2c45e', glow: 0.15, at: [x, y - 0.22, z] });
    }
  }
  return model(bits);
}

const towards = (list: readonly (readonly [number, number, number, number, number])[]) => list.map(([x, y, z, k]) => [x, y, z, k, Math.atan2(-x, -z)] as const);
export const ROOM_OF: Record<AbyssBoss, { below: Below; level: number; things: readonly Keepsake[]; halo?: number }> = {
  kappa: { below: 'pond', level: -1.15, things: [{ shape: lotus, at: spread(13, 12.2, 15.2, -1.12, 0.75, 1.25, 0.4), bobs: true }, { shape: reeds, at: spread(12, 14.2, 15.8, -1.1, 0.9, 1.35, 1.9) }] },
  nurikabe: { below: 'mist', level: -3.1, things: [{ shape: ruin, at: spread(12, 12.7, 15, -0.5, 0.75, 1.3, 0.9), bobs: true }] },
  bakeneko: { below: 'mist', level: -3.1, halo: 1, things: [{ shape: candles, at: spread(16, 12.2, 15, 0.5, 0.8, 1.2, 0.3), bobs: true }] },
  jorogumo: { below: 'mist', level: -3.1, things: [{ shape: web, at: towards(spread(8, 15.2, 15.2, 2.1, 0.8, 1.15, 0.6)) }] },
  tengu: { below: 'mist', level: -3.1, things: [{ shape: maple, at: spread(9, 14.1, 15.3, -0.9, 0.8, 1.15, 0.7) }] },
  umibozu: { below: 'sea', level: -1.35, things: [{ shape: wreck, at: spread(6, 13, 14.6, -1.2, 0.95, 1.25, 1.2), bobs: true }] },
};
