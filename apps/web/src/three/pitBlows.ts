import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type FoeKind, type ZoneLook, type ZoneShape } from '@towncoded/shared';
import { crackTexture } from './SpecialFx';
import { stoneMaterial } from './fightShapes';
import { lump } from './isleShapes';
import { noiseTexture } from './townLight';

/**
 * What a blow of the pagoda leaves on the boards and what stands up from them. The warning before it is the same for all (a red
 * border that fills, read at a glance); this is what comes after: burning boards, foam, lightning that runs, smoke of a curse,
 * broken wood. One flat mesh and one bunch of squares for each blow, no light and no texture of their own.
 */

/** Seconds a mark stays on the boards when the harm is already over. */
export const SCAR = 1.7;
const LOOKS: Record<ZoneLook, number> = { fire: 0, web: 1, water: 2, thunder: 3, curse: 4, stone: 5, slam: 5, claw: 6, slash: 7, wind: 8 };

const VERTEX = 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAGMENT = /* glsl */ `
  uniform vec3 uEdge, uTint; uniform vec4 uSize; uniform float uKind, uFill, uAfter, uStay, uTime, uLook, uSeed; uniform sampler2D uNoise, uCrack; varying vec2 vAt;
  // How far inside the border, in tiles; and how far along it fills (0 to 1).
  vec2 field(vec2 p) {
    float far = length(p);
    if (uKind < .5) return vec2(uSize.x - far, far / uSize.x);
    if (uKind < 1.5) {
      float a = abs(atan(p.x, p.y)), side = far * sin(clamp(uSize.y - a, -1.57, 1.57));
      return vec2(min(uSize.x - far, side), far / uSize.x);
    }
    if (uKind < 2.5) return vec2(min(min(p.y, uSize.x - p.y), uSize.y * .5 - abs(p.x)), p.y / uSize.x);
    float r = uSize.x + uSize.y * uAfter;
    return vec2(uAfter > 0. ? .42 - abs(far - r) : uSize.x + .6 - far, far / (uSize.x + .6));
  }
  float vein(float n, float w) { return smoothstep(w, 0., abs(n - .5)); }
  vec4 over(vec4 low, vec3 c, float a) { a = clamp(a, 0., 1.); float all = a + low.a * (1. - a); return vec4(mix(low.rgb, c, all > 0. ? a / all : 0.), all); }
  void main() {
    vec2 f = field(vAt); float w = fwidth(f.x) + .004;
    float in1 = smoothstep(-w, w, f.x); if (in1 < .01) discard;
    float line = smoothstep(.085 + w, .085 - w, f.x), glow = exp(-f.x * 4.5);
    vec2 q = vAt + uSeed * vec2(3.1, 5.7);
    float n = texture2D(uNoise, q * .13 + uTime * .05).g, m = texture2D(uNoise, q * .22 - vec2(0., uTime * .11)).r;
    vec3 c = uEdge; float a = 0.;
    if (uAfter <= 0.) {
      float full = smoothstep(uFill + .015, uFill - .015, f.y), front = smoothstep(.07, .0, abs(f.y - uFill)) * step(uFill, .995);
      a = .16 + .30 * full * (.75 + .5 * n) + .75 * front + .30 * glow * (.7 + .3 * sin(uTime * 13.));
      c = mix(uEdge, uTint, .55 * full * n) + .5 * front;
      // The last moment is white: now.
      float now = smoothstep(.86, 1., uFill); c = mix(c, vec3(1., .93, .8), now * .55); a += now * .22;
      a = max(a, line);
    } else if (uKind > 2.5) {
      // A ring that runs away: only its crest is seen, and the torn boards behind it.
      float gone = uStay > 0. ? smoothstep(1., .82, uAfter / uStay) : 1. - smoothstep(0., .34, uAfter), torn = smoothstep(.30, .62, n * .6 + m * .4 + f.x * .5);
      a = gone * smoothstep(0., .3, f.x) * (.35 + .65 * torn); c = mix(uTint, vec3(1., .97, .9), smoothstep(.18, .4, f.x) * torn);
    } else {
      // It breathes out from who made it, and arrives at the end a moment later.
      float late = uKind > .5 ? f.y * .22 : f.y * .05, t = max(0., uAfter - late), come = step(late, uAfter);
      float live = uStay > 0. ? 1. - smoothstep(uStay - .2, uStay + .25, uAfter) : 1. - smoothstep(.10, .5, t), scar = 1. - smoothstep(uStay + .45, uStay + ${SCAR.toFixed(2)}, uAfter), flash = exp(-t * 11.);
      float still = texture2D(uNoise, q * .31).g, fine = texture2D(uNoise, q * .71).g, body = smoothstep(.0, .30, f.x - (still - .3) * .34);
      vec4 o = vec4(0.);
      if (uLook < .5) {
        // Boards that burn: black, and the fire that runs inside them.
        float hot = texture2D(uNoise, q * .27 + vec2(uTime * .06, -uTime * .04)).g, run = vein(hot * .62 + still * .38, .085), bed = smoothstep(.50, .78, m * .7 + still * .5);
        o = over(o, vec3(.016, .006, .004), body * scar * (.62 + .3 * fine));
        o = over(o, mix(vec3(.80, .10, .01), vec3(1., .42, .06), bed), body * live * bed * .62);
        o = over(o, mix(vec3(1., .34, .04), vec3(1., .86, .42), live * (.6 + .4 * sin(uTime * 7. + still * 20.))), body * run * max(live, scar * .4) * .95);
      } else if (uLook < 1.5) {
        // A web: rays and rings, not quite even.
        float ang = atan(vAt.x, vAt.y) / 6.2831853 * 11., far = length(vAt), ray = smoothstep(.10, .02, abs(fract(ang) - .5) * far * .57), rings = smoothstep(.10, .02, abs(fract(far * 2.1 + .16 * cos((fract(ang) - .5) * 6.28)) - .5) * .48);
        o = vec4(.93, .9, 1., live * (max(ray, rings) * .85 + .12));
      } else if (uLook < 2.5) {
        // A sheet of water: darker below, with the net of light and the foam that breaks at the edge.
        vec2 s = q * .55; float one = texture2D(uNoise, s * .42 + vec2(uTime * .09, uTime * .05)).r, two = texture2D(uNoise, s * .42 - vec2(uTime * .07, -uTime * .06) + .37).r;
        float net = vein(one * .5 + two * .5, .055), foam = smoothstep(.34, .0, f.x - (still - .35) * .4) + smoothstep(.60, .74, one * .55 + fine * .5) * .8;
        o = over(o, mix(vec3(.03, .20, .42), uTint, .25 + .45 * one), body * max(live * .72, scar * .28));
        o = over(o, vec3(.74, .95, 1.), body * live * net * .75);
        o = over(o, vec3(.95, .99, 1.), in1 * live * clamp(foam, 0., 1.) * smoothstep(.0, .06, f.x) * .85);
      } else if (uLook < 3.5) {
        // Lightning that runs along the ground and jumps elsewhere many times a second.
        float beat = floor(uTime * 17.), hop = fract(sin(beat * 12.99) * 43758.5); vec2 s = q * .34 + vec2(hop, hop * 2.3);
        float bolt = texture2D(uNoise, s).r * .62 + texture2D(uNoise, s * 2.7).g * .38, thin = vein(bolt, .016), wide = vein(bolt, .085);
        o = over(o, vec3(.012, .010, .03), body * scar * (.34 + .3 * still));
        o = over(o, uTint, body * live * (wide * .55 + .10));
        o = over(o, vec3(1., .99, .88), body * live * thin);
      } else if (uLook < 4.5) {
        // Smoke that turns around itself.
        vec2 p = uKind < .5 ? vAt : vAt - vec2(0., uSize.x * .5); float far = length(p) + .001, turn = far * .9 - uTime * 1.5; vec2 s = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
        float smoke = texture2D(uNoise, s * .16 + uSeed).r * .6 + texture2D(uNoise, s * .33 - uTime * .04).g * .5, wisp = vein(smoke, .07);
        o = over(o, vec3(.022, .004, .05), body * max(live * .80, scar * .5) * smoothstep(.25, .55, smoke + .12));
        o = over(o, mix(uTint * .75, vec3(.95, .55, 1.), wisp), body * live * (smoothstep(.45, .75, smoke) * .62 + wisp * .55));
      } else if (uLook < 5.5) {
        // Broken boards, hot for an instant.
        vec2 uv = uKind > 1.5 ? vec2(vAt.x / (uSize.y * 1.15) + .5, fract(vAt.y / (uSize.y * 1.15))) : (uKind > .5 ? (vAt - vec2(0., uSize.x * .12)) : vAt) / (uSize.x * 2.05) + .5;
        float crack = texture2D(uCrack, clamp(uv, 0., 1.)).a, heat = exp(-t * 4.2);
        o = over(o, vec3(.30, .20, .14), body * scar * smoothstep(.45, .75, still * .6 + fine * .45) * .5);
        o = over(o, mix(vec3(.008, .004, .003), mix(uTint, vec3(1., .8, .45), .5), heat), in1 * crack * max(scar * .95, heat));
        o = over(o, vec3(1., .88, .66), body * live * smoothstep(.45, .7, m + .1) * .26);
      } else if (uLook < 7.5) {
        // Where the claws, or the blade, went through.
        float cut = 0., heat = exp(-t * 5.);
        if (uKind > 1.5) for (int i = -1; i < 2; i++) { float k = float(i), y = f.y, x = vAt.x / uSize.y - k * .27 - .06 * sin(y * 3.14); float thick = (.055 - .012 * abs(k)) * pow(max(0., sin(clamp(y * 1.05 - .02 - abs(k) * .05, 0., 1.) * 3.1416)), .6) * (.75 + .5 * fine); cut = max(cut, smoothstep(thick + .012, thick - .004, abs(x)) * step(.001, thick)); }
        else if (uKind < .5 && uLook < 6.5) {
          // A bite: two rows of teeth.
          vec2 b = vAt / uSize.x; b.x *= .92; float far = length(b), an = atan(b.x, b.y), tooth = abs(fract(an * 2.546) - .5) * 2., row = smoothstep(.22, .42, abs(b.y));
          cut = smoothstep(.02, -.02, abs(far - .60) - .20 * (1. - tooth) * (.7 + .5 * fine)) * row;
        }
        else { float far = length(vAt) / uSize.x, ang = uKind > .5 ? clamp(f.x * 2.2, 0., 1.) : 1.; for (int i = 0; i < 3; i++) { float k = .52 + .2 * float(i) + .03 * sin(atan(vAt.x, vAt.y) * 3. + float(i) * 2.); cut = max(cut, smoothstep(.030 * ang, .008, abs(far - k)) * ang); } }
        o = over(o, uTint, body * live * .20 * (.5 + m));
        o = over(o, mix(vec3(.010, .004, .004), vec3(1., .93, .84), heat), cut * max(scar * .92, heat));
      } else {
        // Air that runs along the boards.
        vec2 s = uKind < .5 ? vec2(atan(vAt.x, vAt.y) * .8 + length(vAt) * .5, length(vAt) * .10 - uTime * .7) : vec2(vAt.x * .55, vAt.y * .05 - uTime * .9);
        float air = smoothstep(.50, .78, texture2D(uNoise, s).g * .75 + texture2D(uNoise, s * vec2(2.1, 1.)).r * .35);
        o = over(o, mix(uTint, vec3(1.), air * .6), body * live * (air * .75 + .08));
      }
      if (uLook > .5 && uLook < 1.5) flash *= .5;
      // While it still hurts the border is there, thin.
      if (uStay > 0.) o = over(o, mix(uEdge, uTint, .35), line * live * .7);
      o = over(o, mix(uTint, vec3(1., .97, .9), .75), flash * .78 * body);
      c = o.rgb; a = o.a * come;
    }
    gl_FragColor = vec4(c, clamp(a, 0., .94) * in1);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The paint of a danger on the boards; `uFill`, `uAfter` and `uTime` are moved by who draws it. */
export const groundOf = (s: ZoneShape, look: ZoneLook, edge: string, tint: string, stay: number, seed: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, vertexShader: VERTEX, fragmentShader: FRAGMENT,
  uniforms: {
    uEdge: { value: new THREE.Color(edge) }, uTint: { value: new THREE.Color(tint) }, uNoise: { value: noiseTexture() }, uCrack: { value: crackTexture() }, uTime: { value: 0 }, uFill: { value: 0 }, uAfter: { value: 0 }, uLook: { value: LOOKS[look] }, uSeed: { value: (seed * 0.37) % 1 },
    uStay: { value: stay }, uKind: { value: { disc: 0, cone: 1, line: 2, wave: 3, sweep: 2 }[s.s] },
    uSize: { value: s.s === 'disc' ? new THREE.Vector4(s.r) : s.s === 'cone' ? new THREE.Vector4(s.r, s.half) : s.s === 'line' ? new THREE.Vector4(s.long, s.wide) : s.s === 'wave' ? new THREE.Vector4(s.r, s.speed) : new THREE.Vector4(s.r, s.wide) },
  },
});

const RISE_VERTEX = /* glsl */ `
  attribute float seed, far; uniform float uTime, uAge, uMode; varying vec2 vUvw; varying float vSeed, vAge;
  void main() {
    vUvw = uv; vSeed = seed; vAge = uAge - far * .26;
    vec4 m = modelViewMatrix * (instanceMatrix * vec4(0., 0., 0., 1.)); float k = length(instanceMatrix[0].xyz);
    // Spray and dust open up as they rise; flames and lightning are born as tall as they are.
    float grow = uMode > 4.5 ? .55 + 1.1 * (1. - exp(-max(0., vAge) * 5.)) : uMode > 1.5 && uMode < 2.5 ? .35 + .9 * (1. - exp(-max(0., vAge) * 9.)) : 1.;
    m.xy += position.xy * k * vec2(uMode > 2.5 && uMode < 3.5 ? 1.5 : 1., uMode > 2.5 && uMode < 3.5 ? 3.4 : 1.) * grow;
    gl_Position = projectionMatrix * m;
  }`;
const RISE_FRAGMENT = /* glsl */ `
  uniform float uTime, uA, uMode, uStay; uniform vec3 uTint; uniform sampler2D uNoise; varying vec2 vUvw; varying float vSeed, vAge;
  void main() {
    if (vAge < 0.) discard;
    vec2 p = vec2((vUvw.x - .5) * 2., vUvw.y); vec3 c = vec3(0.); float a = 0., k = 0.;
    if (uMode < 1.5 || (uMode > 3.5 && uMode < 4.5)) {
      // A flame: a wide foot, tongues that tear off at the top.
      float up = uTime * (uMode > 3.5 ? .5 : .85);
      float n = texture2D(uNoise, vec2(p.x * .20 + vSeed, p.y * .28 - up)).g - .5, big = texture2D(uNoise, vec2(p.x * .09 + vSeed * 2.7, p.y * .13 - up * .55)).r - .5;
      float x = p.x + (n * .9 + big * 1.3) * (p.y + .08), w = .66 * sqrt(max(0., p.y * 1.7 + .05)) * pow(max(0., 1. - p.y), .8), d = abs(x) / max(w, .02) + max(0., (.5 - texture2D(uNoise, vec2(p.x * .33 - vSeed, p.y * .5 - up * 1.25)).g)) * 2.6 * p.y;
      a = smoothstep(1., .45, d) * smoothstep(0., .07, p.y); float heart = d + p.y * .62;
      if (uMode > 3.5) { c = mix(vec3(.16, .02, .34), uTint, smoothstep(1., .4, heart)); c = mix(c, vec3(1., .80, 1.), smoothstep(.42, .1, heart)); k = .55; }
      else { c = mix(vec3(.95, .13, .01), vec3(1., .50, .06), smoothstep(1.1, .55, heart)); c = mix(c, vec3(1., .82, .32), smoothstep(.66, .30, heart)); c = mix(c, vec3(1., .97, .80), smoothstep(.34, .06, heart)); if (uMode > .5) c = c.bgr * vec3(.8, .75, 1.1); k = .30; }
      c *= 1.12;
    } else if (uMode < 2.5) {
      // Spray: a jet that opens, ragged, and falls back.
      float n = texture2D(uNoise, vec2(p.x * .35 + vSeed, p.y * .45 - uTime * .35)).g, high = min(1., vAge * 5.) * (1. - smoothstep(.25, .75, vAge) * .6);
      float w = (.18 + .62 * p.y) * (.7 + .5 * n), d = abs(p.x) / w; a = smoothstep(1., .55, d) * smoothstep(high, high * .55, p.y + (n - .5) * .5) * smoothstep(.0, .08, p.y); a *= smoothstep(.28, .55, n + .30 * (1. - p.y)) * (1. - smoothstep(.30, .80, vAge));
      c = mix(uTint, vec3(.95, .99, 1.), smoothstep(.35, .62, n + .2 * p.y)); k = .95;
    } else if (uMode < 3.5) {
      // A bolt from above, another one every few moments.
      float beat = floor(uTime * 15. + vSeed * 9.), hop = fract(sin(beat * 7.13 + vSeed * 91.) * 4375.8); float x = p.x + ((texture2D(uNoise, vec2(hop, p.y * .55 + hop)).r - .5) * 1.5 + (texture2D(uNoise, vec2(hop * 3., p.y * 1.9)).g - .5) * .55) * smoothstep(0., .12, p.y);
      float d = abs(x); a = (smoothstep(.055, .018, d) + .42 * smoothstep(.34, .0, d)) * step(.42, fract(hop * 17.3)) * smoothstep(1., .75, p.y);
      c = mix(uTint, vec3(1., 1., .94), smoothstep(.10, .02, d)) * 1.3; k = .25;
    } else {
      // Dust, or air that carries it.
      vec2 o = vec2(p.x, p.y * 1.5 - .75); float n = texture2D(uNoise, o * .22 + vec2(vSeed, vSeed * 3. - uTime * .06)).r * .7 + texture2D(uNoise, o * .5 + vSeed).g * .4;
      a = smoothstep(.95, .35, length(o) * 1.05 + (.55 - n) * 2.1) * (1. - smoothstep(.04, .80, vAge + .25 * (1. - n))) * (uMode > 5.5 ? .28 : .62); c = uTint * (.50 + .62 * smoothstep(-.5, .6, o.y * .7 + (n - .5) * 1.7)); k = 1.;
    }
    a *= uA; if (a < .004) discard;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Light adds up, dust and foam cover: k says how much of each.
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * k);
  }`;
type Rising = 'fire' | 'cold' | 'water' | 'thunder' | 'curse' | 'dust' | 'air';
const MODES: Record<Rising, number> = { fire: 0, cold: 1, water: 2, thunder: 3, curse: 4, dust: 5, air: 6 };
/** Who stands up from the boards for every look, and how many times larger than a flame. */
export const RISES: Partial<Record<ZoneLook, readonly [kind: Rising, size: number, tint: string, seconds: number]>> = {
  fire: ['fire', 1, '#ffffff', 0], water: ['water', 1.25, '#7ccbff', 0.8], thunder: ['thunder', 1, '#ffd84a', 0.35], curse: ['curse', 0.95, '#a24dff', 0.45],
  stone: ['dust', 1.15, '#c9ab8c', 0.85], slam: ['dust', 1.1, '#c9a684', 0.85], wind: ['air', 1.2, '#c9fff0', 0.6],
};

export const risingMaterial = (kind: Rising, tint = '#ffffff') => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uAge: { value: 9 }, uStay: { value: 0 }, uMode: { value: MODES[kind] }, uTint: { value: new THREE.Color(tint) }, uNoise: { value: noiseTexture() } }, vertexShader: RISE_VERTEX, fragmentShader: RISE_FRAGMENT,
});

/** Where they stand: x, z, height, and how far along the blow (0 to 1). */
export type Spot = readonly [x: number, z: number, y?: number, far?: number];
export function spotsOf(s: ZoneShape): Spot[] {
  const out: Spot[] = [];
  if (s.s === 'disc') for (let i = 0, n = s.r < 1 ? 4 : Math.min(18, Math.round(4 + s.r * 4.4)); i < n; i++) { const a = i * 2.4 + 0.5, d = s.r * 0.86 * Math.sqrt((i + 0.4) / n); out.push([Math.sin(a) * d, Math.cos(a) * d, 0, (d / s.r) * 0.2]); }
  else if (s.s === 'cone') for (let i = 0, n = Math.min(30, Math.round(6 + s.r * s.half * 4)); i < n; i++) { const k = Math.sqrt((i + 0.8) / (n + 0.5)), a = (((i * 0.618) % 1) * 2 - 1) * s.half * 0.86; out.push([Math.sin(a) * k * s.r, Math.cos(a) * k * s.r, 0, k]); }
  else if (s.s === 'line') for (let i = 0, n = Math.min(24, Math.ceil(s.long * 2)); i < n; i++) out.push([(((i * 0.618) % 1) - 0.5) * s.wide * 0.82, ((i + 0.5) / n) * s.long, 0, (i + 0.5) / n]);
  return out;
}
let square: THREE.BufferGeometry | undefined;
/** The squares themselves, all of one blow in a single drawing. */
export function risingMesh(at: readonly Spot[], size: number, material: THREE.ShaderMaterial): THREE.InstancedMesh {
  const plain = (square ??= new THREE.PlaneGeometry(1, 1.5).translate(0, 0.72, 0)), g = new THREE.BufferGeometry();
  g.setIndex(plain.index);
  for (const key of ['position', 'uv']) g.setAttribute(key, plain.getAttribute(key));
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from(at, (_, i) => (i * 0.37) % 1), 1));
  g.setAttribute('far', new THREE.InstancedBufferAttribute(Float32Array.from(at, (p) => p[3] ?? 0), 1));
  const mesh = new THREE.InstancedMesh(g, material, at.length), o = new THREE.Object3D();
  at.forEach(([x, z, y = 0], i) => {
    o.position.set(x, y, z);
    o.scale.setScalar(size * (0.72 + ((i * 7) % 5) * 0.14));
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** A boulder: a ball cut by many planes, as stone breaks. */
export const boulderShape = once(() => {
  const g = new THREE.IcosahedronGeometry(1.25, 7), p = g.attributes.position!, v = new THREE.Vector3();
  const cuts = Array.from({ length: 26 }, (_, i) => { const y = 1 - ((i + 0.5) / 26) * 2, a = i * 2.39996 + Math.sin(i * 7.1) * 0.35, r = Math.sqrt(1 - y * y); return [new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.84 + 0.17 * Math.abs(Math.sin(i * 12.9898) * 43.7 % 1)] as const; });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, far] of cuts) { const over = v.dot(n) - far; if (over > 0) v.addScaledVector(n, -over); }
    p.setXYZ(i, v.x, v.y * 0.92, v.z);
  }
  g.computeVertexNormals();
  return g;
});
export const boulderMaterial = once(() => stoneMaterial('#a08d7e', '#ff8a3a', 0.12));
/** What the giant of bones lets fall instead of stones. */
export const skullShape = once(() => {
  const bone = new THREE.Color('#e9dfc6'), dark = new THREE.Color('#1d1216');
  const part = (g: THREE.BufferGeometry, c: THREE.Color, low = 1) => {
    const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position!, n = p.count, col = new Float32Array(n * 3);
    o.deleteAttribute('uv');
    for (let i = 0; i < n; i++) { const k = low + (1 - low) * Math.min(1, Math.max(0, p.getY(i) + 0.7)); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
    o.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return o;
  };
  const socket = (x: number) => part(new THREE.SphereGeometry(0.27, 14, 10).scale(1, 1.05, 0.5).translate(x, 0.02, 0.8), dark);
  return mergeGeometries([
    part(lump(0.92, 'pit-skull', 0.07, 5).scale(0.94, 0.9, 1.04).translate(0, 0.2, 0), bone, 0.6),
    part(new THREE.CapsuleGeometry(0.4, 0.34, 6, 16).rotateZ(Math.PI / 2).scale(0.98, 0.8, 0.9).translate(0, -0.5, 0.5), bone, 0.6),
    socket(-0.36), socket(0.36), part(new THREE.ConeGeometry(0.11, 0.24, 3).translate(0, -0.2, 0.93), dark),
    ...[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].map((x) => part(new THREE.BoxGeometry(0.1, 0.24, 0.1).translate(x, -0.66, 0.84 - x * x * 0.9), new THREE.Color('#f8f1dc'))),
  ])!;
});
export const skullMaterial = once(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, emissive: '#2b6f86', emissiveIntensity: 0.12 }));
/**
 * The arm that goes round along the boards, for who has a real one: the octopus throws one of its eight, the giant of bones
 * sweeps with its own. It lies along +z, long `r`; `way` is where it goes (+1 towards +x), so it bends the other way.
 */
export function sweepArm(kind: FoeKind | undefined, r: number, wide: number, way: 1 | -1): THREE.BufferGeometry | null {
  return kind === 'octopus' ? tentacle(r, wide, way) : kind === 'gasha' ? boneArm(r, wide, way) : null;
}
export const sweepMaterial = once(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }));
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function painted(g: THREE.BufferGeometry, at: (x: number, y: number, z: number, out: THREE.Color) => void): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position!, col = new Float32Array(p.count * 3), c = new THREE.Color();
  o.deleteAttribute('uv');
  for (let i = 0; i < p.count; i++) { at(p.getX(i), p.getY(i), p.getZ(i), c); c.toArray(col, i * 3); }
  o.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return o;
}

function tentacle(r: number, wide: number, way: number): THREE.BufferGeometry {
  const N = 90, M = 18, big = wide * 0.44;
  // The middle line: a slow bend behind, then the tip rolled up.
  const line: { x: number; z: number; a: number; w: number }[] = [];
  let x = 0, z = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = -way * (0.3 * Math.sin((t - 0.3) * 3.6) + 5.2 * step(0.84, 1.05, t));
    line.push({ x, z, a, w: big * (0.96 * (1 - t) ** 0.72 + 0.1) });
    x += (Math.sin(a) * r * 1.06) / N;
    z += (Math.cos(a) * r * 1.06) / N;
  }
  const skin = new THREE.BufferGeometry(), pos: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color();
  const red = new THREE.Color('#d8362a'), wine = new THREE.Color('#7a1026'), gold = new THREE.Color('#ff9a4a'), rose = new THREE.Color('#ffc9b4');
  line.forEach((l, i) => {
    for (let j = 0; j <= M; j++) {
      const b = (j / M) * Math.PI * 2, side = Math.cos(b), up = Math.sin(b);
      // `side` 1 is the way it goes: there and below are the suckers.
      pos.push(l.x + Math.cos(l.a) * side * way * l.w, l.w * 0.94 + up * l.w * 0.94, l.z - Math.sin(l.a) * side * way * l.w);
      const m = Math.sin(i * 0.61 + j * 1.05) * Math.sin(i * 0.23 - j * 0.35 * 2 + 1.7) + 0.5 * Math.sin(i * 1.37 + Math.sin(j * 0.7) * 2.2);
      c.copy(red).lerp(wine, step(0.1, 0.75, m) * 0.75).lerp(gold, step(-0.2, -0.8, m) * 0.5);
      col.push(...c.lerp(rose, step(0.45, 0.85, side * 0.86 - up * 0.5)).multiplyScalar(0.72 + 0.28 * step(-1, 0.4, up)).toArray());
      if (i < N && j < M) { const q = i * (M + 1) + j; index.push(...(way > 0 ? [q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2] : [q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1])); }
    }
  });
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  skin.setIndex(index);
  skin.computeVertexNormals();
  const parts = [skin.toNonIndexed()], cream = new THREE.Color('#fff1dc'), dark = new THREE.Color('#a83a50'), out = new THREE.Vector3(), front = new THREE.Vector3(0, 0, 1), turn = new THREE.Quaternion();
  let from = 3;
  while (from < N - 3) {
    const l = line[Math.round(from)]!, size = l.w * 0.4;
    for (const tilt of [0.36, -0.42]) {
      out.set(Math.cos(l.a) * way * Math.cos(tilt), Math.sin(tilt), -Math.sin(l.a) * way * Math.cos(tilt));
      turn.setFromUnitVectors(front, out);
      const place = (g: THREE.BufferGeometry, tint: THREE.Color) => parts.push(painted(g.scale(size, size, size).applyQuaternion(turn).translate(l.x + out.x * l.w * 0.98, l.w * 0.94 + out.y * l.w * 0.94, l.z + out.z * l.w * 0.98), (_x, _y, _z, o) => o.copy(tint)));
      place(new THREE.TorusGeometry(0.72, 0.28, 6, 12), cream);
      place(new THREE.CircleGeometry(0.62, 10).translate(0, 0, 0.04), dark);
    }
    from += Math.max(1.4, (size * 2.15 * N) / (r * 1.06));
  }
  return mergeGeometries(parts)!;
}

function boneArm(r: number, wide: number, way: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], k = wide * 0.3, bone = new THREE.Color('#e9dfc6'), old = new THREE.Color('#8d7a5c'), up = new THREE.Vector3(0, 1, 0);
  const tint = (x: number, y: number, z: number, o: THREE.Color) => o.copy(old).lerp(bone, step(-0.1, k * 1.7, y) * (0.82 + 0.18 * Math.sin(z * 5 + x * 9)));
  // A bone from here to there: thin in the middle, a double head at each end.
  const long = (a: THREE.Vector3, b: THREE.Vector3, w: number) => {
    const d = b.clone().sub(a), n = d.length(), g = new THREE.CylinderGeometry(w, w, n, 12, 14), p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) { const e = Math.abs(p.getY(i)) / (n / 2), s = 0.62 + 0.5 * e ** 6 + 0.1 * e; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); }
    g.computeVertexNormals();
    const turn = new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), side = new THREE.Vector3(1, 0, 0).applyQuaternion(turn).multiplyScalar(w * 0.5);
    parts.push(painted(g.applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), tint));
    for (const [e, s] of [[a, 1], [a, -1], [b, 1], [b, -1]] as const) parts.push(painted(new THREE.SphereGeometry(w * 0.82, 12, 9).translate(e.x + side.x * s, e.y, e.z + side.z * s), tint));
  };
  const at = (x: number, y: number, z: number) => new THREE.Vector3(-way * x * r, y * k, z * r);
  long(at(0, 2.2, 0.02), at(-0.02, 1.5, 0.4), k);
  long(at(-0.035, 1.5, 0.43), at(0.02, 1.1, 0.75), k * 0.66);
  long(at(0.005, 1.15, 0.43), at(0.06, 1.0, 0.745), k * 0.58);
  for (let i = 0; i < 6; i++) parts.push(painted(new THREE.SphereGeometry(k * 0.42, 10, 8).translate(-way * r * (0.012 + 0.024 * (i % 3)), k * 0.85, r * (0.772 + 0.022 * Math.floor(i / 3))), tint));
  for (let i = 0; i < 5; i++) {
    const lean = (i - 1.6) * 0.17, thumb = i === 0;
    let p = new THREE.Vector3(-way * r * (0.005 + i * 0.016), k * 0.75, r * 0.8);
    for (let j = 0; j < (thumb ? 3 : 4); j++) {
      const n = r * (thumb ? 0.045 : [0.075, 0.055, 0.042, 0.03][j]!), a = lean + (thumb ? -0.5 : 0) + j * 0.16, q = new THREE.Vector3(p.x - way * Math.sin(a) * n, Math.max(k * 0.18, p.y + (j === 0 ? 0.35 : -0.42) * k), p.z + Math.cos(a) * n);
      long(p, q, k * (0.34 - j * 0.05));
      p = q;
    }
  }
  return mergeGeometries(parts)!;
}
function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}
