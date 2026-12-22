import * as THREE from 'three';

/**
 * The paint of the spirits. One material draws skin, hair, cloth, gold and the whole face: eyes, brows and mouth are not
 * models but drawn here, sharp at any distance, so they can look around, blink and smile.
 *
 * Vertices: `paint` = colour + roughness · `mark` = kind, shade in the folds, light of its own, metal · `flow` = for hair the
 * direction of the lock and the place across it, for cloth the place on the cloth (tiles), its pattern and size.
 */
export const KIND = { cloth: 0, hair: 1, skin: 2, face: 3, gold: 4, plain: 5 } as const;

export interface FaceState {
  /** Colour of the iris, and of the brows. */
  iris: { value: THREE.Color };
  brow: { value: THREE.Color };
  skin: { value: THREE.Color };
  /** Where the eyes look, -1 to 1. */
  gaze: { value: THREE.Vector2 };
  /** How closed each eye is (its right, its left), and how much a closed eye laughs. */
  lids: { value: THREE.Vector3 };
  /** Smile (-1 to 1), open mouth (0 to 1), brows up (-1 to 1), brows worried (-1 angry, 1 worried). */
  mood: { value: THREE.Vector4 };
  /** Redness of the cheeks, shade of the hair on the forehead, how long the lashes are. */
  flush: { value: THREE.Vector3 };
}
export const faceState = (iris: string, brow: string, skin: string): FaceState => ({
  iris: { value: new THREE.Color(iris) },
  brow: { value: new THREE.Color(brow) },
  skin: { value: new THREE.Color(skin) },
  gaze: { value: new THREE.Vector2() },
  lids: { value: new THREE.Vector3() },
  mood: { value: new THREE.Vector4(0.35, 0, 0, 0) },
  flush: { value: new THREE.Vector3(1, 1, 1) },
});

const VERTEX_HEAD = /* glsl */ `
attribute vec4 paint; attribute vec4 mark; attribute vec4 flow;
varying vec4 vPaint; varying vec4 vMark; varying vec4 vFlow; varying vec3 vRest; varying vec3 vStrand; varying float vFront;
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vPaint; varying vec4 vMark; varying vec4 vFlow; varying vec3 vRest; varying vec3 vStrand; varying float vFront;
uniform vec3 uIris; uniform vec3 uBrow; uniform vec3 uSkin; uniform vec2 uGaze; uniform vec3 uLids; uniform vec4 uMood; uniform vec3 uFlush;
float wet; // how much of this point is eye

// From where the face is seen: right and up, whatever way the head is turned.
vec3 aside(vec2 q) {
  vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition), V = normalize(vViewPosition);
  vec2 a = dFdx(q), b = dFdy(q);
  float det = a.x * b.y - b.x * a.y;
  if (abs(det) < 1e-12) return vec3(0.0, 0.0, 1.0);
  vec3 X = (px * b.y - py * a.y) / det, Y = (py * a.x - px * b.x) / det;
  return vec3(dot(normalize(X), V), dot(normalize(Y), V), 0.0);
}
float cover(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hairNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = i.x + i.y * 57.0;
  return mix(mix(hash1(a), hash1(a + 1.0), f.x), mix(hash1(a + 57.0), hash1(a + 58.0), f.x), f.y);
}
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }

/* --- the face: x to its left, y up, in the measures of the head --- */
const vec2 EYE = vec2(.196, 1.668);
// Half height of the open eye at x: a tall almond, rounder above, its outer corner a little lifted.
float upperLid(float x) { float k = clamp(abs(x - .004) / .100, 0.0, 1.0); return .110 * pow(1.0 - pow(k, 2.5), .62) + x * .10; }
float lowerLid(float x) { float k = clamp(abs(x - .002) / .094, 0.0, 1.0); return -.104 * pow(1.0 - pow(k, 2.9), .55) + x * .10; }

vec3 face(vec3 skin, vec2 q, float w, vec3 toEye) {
  float side = sign(q.x);
  vec3 c = skin;
  // Cheeks: warm, with the grain of a brush.
  vec2 b = (vec2(abs(q.x), q.y) - vec2(.318, 1.556)) / vec2(.112, .062);
  float rose = exp(-dot(b, b) * 1.25) * uFlush.x;
  c = mix(c, c * vec3(1.16, .60, .58) + vec3(.045, 0.0, .006), rose * .62);
  // Under the fringe the forehead is in the shade.
  c *= mix(vec3(1.0), vec3(.86, .74, .74), smoothstep(1.80, 1.98, q.y) * uFlush.y);

  // Nose: a breath of colour below its tip.
  vec2 n = (q - vec2(0.0, 1.566)) / vec2(.020, .0075);
  c = mix(c, c * vec3(.86, .60, .56), .55 * exp(-dot(n, n) * 1.4));

  // Mouth: a soft line that bends, and opens.
  float open = uMood.y, half_ = .064 + .012 * open + .008 * max(uMood.x, 0.0);
  float mx = q.x / half_;
  float bend = uMood.x * .027;
  float top = 1.4825 + bend * (mx * mx - .42) - .0035 * exp(-mx * mx * 26.0) * (1.0 - open);
  float ends = sqrt(max(1.0 - mx * mx, 0.0));
  float low = top - open * .056 * ends;
  if (abs(mx) < 1.35) {
    float inside = cover(max(q.y - top, low - q.y), w) * step(abs(mx), 1.0) * step(.02, open);
    vec3 mouth = mix(vec3(.30, .045, .055), vec3(.86, .30, .31), cover(length((q - vec2(0.0, low + .004)) / vec2(.034, .022)) - 1.0, .22));
    mouth = mix(mouth, vec3(.98, .95, .92), cover(-(q.y - top + .0095), w) * step(.45, open));
    c = mix(c, mouth, inside);
    float thick = .0060 * (1.0 - .72 * smoothstep(.55, 1.05, abs(mx)));
    float line = cover(abs(q.y - top) - thick, w) * cover(abs(mx) - 1.0, w / half_);
    c = mix(c, skin * vec3(.52, .19, .19) + vec3(.03, 0.0, .005), line * .92);
    // The lower lip catches a little light, over a little shade.
    vec2 lip = (q - vec2(0.0, low - .018)) / vec2(.026, .0075);
    c = mix(c, c * vec3(1.10, .93, .92), .5 * exp(-dot(lip, lip)) * (1.0 - open));
  }

  // Brows: a stroke that swells towards the nose.
  vec2 e = vec2(abs(q.x) - .218, q.y - 1.853 - uMood.z * .024);
  float tilt = -.16 + uMood.w * .42;
  e.y += e.x * tilt + e.x * e.x * 3.4 - .004;
  float bk = clamp((e.x + .076) / .158, 0.0, 1.0);
  float bw = mix(.0165, .0115, uFlush.z) * smoothstep(-.02, .20, bk) * (1.0 - smoothstep(.30, 1.0, bk) * .86);
  float brow = cover(abs(e.y) - bw, w) * step(-.079, e.x) * step(e.x, .083);
  c = mix(c, uBrow, brow * .93);

  // Eyes.
  vec2 p = vec2(abs(q.x), q.y) - EYE;
  float shut = side > 0.0 ? uLids.y : uLids.x;
  float joy = uLids.z;
  float inX = smoothstep(-.101, -.088, p.x) * step(p.x, .094);
  float up = upperLid(p.x), dn = lowerLid(p.x);
  // Closed: the lid rests low like a smile upside down, or arches when it laughs.
  float rest = mix(-.052 + p.x * .06 + 2.6 * p.x * p.x, .030 - 5.2 * p.x * p.x, joy);
  float lid = mix(up, rest, shut);
  float floor_ = mix(dn, rest - .004, smoothstep(.55, 1.0, shut) * 1.0);
  float eye = cover(max(p.y - lid, floor_ - p.y), w) * step(abs(p.x - .002), .098) * (1.0 - smoothstep(.93, 1.0, shut));
  // A soft shade all around sets the eye into the face; the fold of the lid above.
  float hollow = exp(-pow(length(p / vec2(.128, .142)), 4.0) * 1.1);
  c = mix(c, c * vec3(.93, .78, .76), hollow * .55);
  float fold = cover(abs(p.y - lid - .031 - p.x * .05) - .0026, w) * smoothstep(-.085, -.02, p.x) * (1.0 - smoothstep(.055, .10, p.x)) * (1.0 - shut * .8);
  c = mix(c, skin * vec3(.66, .38, .35), fold * .55);
  // The skin of the lid that comes down.
  float veil = cover(max(p.y - up, dn - p.y), w) * step(abs(p.x - .002), .098);
  c = mix(c, skin * vec3(.97, .84, .81), veil * (1.0 - eye) * smoothstep(0.0, .2, shut));

  if (eye > 0.0) {
    // The white is never white: blue in the shade of the lashes, warm at the corners.
    vec3 white = mix(vec3(.99, .975, .965), vec3(.60, .60, .76), smoothstep(.070, .0, lid - p.y));
    white = mix(white, vec3(.93, .74, .72), smoothstep(.066, .10, abs(p.x)) * .5);
    // The iris lies behind the cornea: seen from the side it moves a little.
    vec2 at = vec2(-.006, .004) + vec2(uGaze.x * side * .022, uGaze.y * .018) - vec2(toEye.x * side, toEye.y) * .010;
    vec2 i = (p - at) / vec2(.0860, .1140);
    float r = length(i), a = atan(i.y, i.x);
    float iw = w / .080;
    float ray = .5 + .5 * sin(a * 23.0 + sin(a * 7.0) * 2.2);
    ray = mix(ray, .5 + .5 * sin(a * 41.0 + 1.7), .4);
    vec3 deep = uIris * uIris * .30 + uIris * .05;
    vec3 lit = uIris * 1.18 + vec3(.10, .095, .09);
    float low_ = smoothstep(.55, -.95, i.y);
    vec3 iris = mix(deep, mix(uIris * .88, lit, low_), smoothstep(.28, .86, r) * .30 + low_ * .74);
    iris *= .84 + .30 * ray * smoothstep(.25, .75, r);
    // A crescent of light gathers opposite the window.
    vec2 g = i - vec2(0.0, .22);
    iris += (uIris * .85 + .16) * smoothstep(.62, .98, length(g)) * smoothstep(-.10, -.62, i.y) * (1.0 - smoothstep(.80, .92, r)) * 1.05;
    iris = mix(iris, deep * .42, smoothstep(.78, .97, r) * .88);
    float pupil = cover(length(i / vec2(.40, .43) - vec2(0.0, .06)) - 1.0, iw * 2.6 + .05);
    iris = mix(iris, deep * .10 + vec3(.006, .004, .010), pupil);
    // The lashes darken the upper half.
    iris *= mix(1.0, .36, smoothstep(.074, .006, lid - p.y));
    vec3 ball = mix(white, iris, cover(r - 1.0, iw));
    // Lights: both eyes reflect the same window, on the same side.
    vec2 h = vec2(p.x * side, p.y) - vec2(at.x * side, at.y);
    float big = cover(length((h - vec2(-.026, .036)) / vec2(.0225, .0275)) - 1.0, w / .024);
    float small = cover(length((h - vec2(.029, -.040)) / vec2(.0105, .0120)) - 1.0, w / .011);
    float soft = cover(length((h - vec2(.022, .034)) / vec2(.0085, .0095)) - 1.0, w / .009 + .1);
    ball = mix(ball, vec3(1.9), big * .97);
    ball = mix(ball, vec3(1.15), small * .80);
    ball = mix(ball, vec3(1.0), soft * .42);
    c = mix(c, ball, eye);
    wet = eye;
  }
  // Lashes: thick over the pupil, a wing at the outer corner, two small ones that leave it.
  vec3 ink = mix(vec3(.050, .026, .034), uBrow * .16, .45);
  float lk = clamp((p.x + .100) / .205, 0.0, 1.0);
  float thick = mix(.0050, .0175, smoothstep(0.0, .52, lk)) * (1.0 - .45 * smoothstep(.86, 1.0, lk)) * mix(1.0, .72, shut);
  float edge = p.y - lid;
  float lash = cover(max(edge - thick, -edge - .0045), w) * inX;
  // The wing: from the outer corner outwards and up.
  vec2 v = p - vec2(.086, mix(upperLid(.086), rest, shut) + .004);
  float wing = cover(max(abs(v.y - v.x * mix(.62, -.10, shut * (1.0 - joy)) - .002) - .0105 * (1.0 - clamp(v.x / .046, 0.0, 1.0)), max(-v.x - .012, v.x - mix(.016, .046, uFlush.z))), w);
  vec2 v2 = p - vec2(.072, mix(upperLid(.072), rest, shut) + .010);
  float wing2 = cover(max(abs(v2.y - v2.x * mix(1.05, .25, shut)) - .0070 * (1.0 - clamp(v2.x / .034, 0.0, 1.0)), max(-v2.x - .004, v2.x - .034)), w) * (1.0 - joy * shut) * smoothstep(.4, .9, uFlush.z);
  c = mix(c, ink, max(lash, max(wing, wing2)));
  // The lower rim, only towards the outside.
  float under = cover(abs(p.y - floor_ + .001) - .0030, w) * smoothstep(-.02, .05, p.x) * (1.0 - smoothstep(.070, .092, p.x)) * (1.0 - smoothstep(.4, .8, shut));
  c = mix(c, skin * vec3(.40, .17, .17), under * .75);
  wet *= 1.0 - max(lash, wing);
  return c;
}

/* --- patterns of the cloth; u around, v down, in tiles --- */
float petals(vec2 p, float r, float turn, float w) {
  float a = atan(p.x, p.y) + turn, l = length(p);
  float k = abs(cos(a * 2.5));
  float notch = .90 - .16 * smoothstep(.90, 1.0, k);
  return cover(l - r * (.34 + .66 * pow(k, .55)) * notch, w);
}
vec3 pattern(vec3 c, vec2 uv, float id, float size, float w) {
  float seen = 1.0 - smoothstep(.010, .035, w);
  if (id < .5 || seen <= 0.0) return c;
  if (id < 3.5) {
    float cell = (id < 1.5 ? .150 : id < 2.5 ? .115 : .145) * size;
    vec2 g = uv / cell;
    g.x += mod(floor(g.y), 2.0) * .5;
    vec2 k = floor(g), h = hash2(k + id * 7.0);
    vec2 p = (fract(g) - .5 - (h - .5) * .34) * cell;
    float turn = h.x * 6.28;
    if (id < 1.5) {
      float r = .034 + .022 * h.y;
      float f = petals(p, r, turn, w);
      vec3 petal = mix(vec3(1.0, .93, .90), vec3(1.0, .74, .78), smoothstep(r, r * .1, length(p)));
      c = mix(c, petal, f * .95 * seen);
      c = mix(c, vec3(.95, .66, .28), cover(length(p) - r * .20, w) * seen);
      // One petal on its own, carried by the wind.
      vec2 s = (fract(g + vec2(.5, .47)) - .5) * cell;
      s = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * s;
      c = mix(c, vec3(1.0, .86, .86), cover(length(s / vec2(.0062, .011)) - 1.0, w / .008) * .8 * seen * step(.45, h.x));
    } else if (id < 2.5) {
      float r = .010 + .024 * h.y * h.y;
      vec2 s = abs(p);
      float star = cover(pow(s.x / r, .55) + pow(s.y / r, .55) - 1.0, w / r * .8 + .02);
      c = mix(c, vec3(1.0, .86, .50), star * seen);
      vec2 d = (fract(g + .5) - .5) * cell;
      c = mix(c, vec3(.86, .80, 1.0), cover(length(d) - .0032, w) * .8 * seen);
    } else {
      float r = .036 + .012 * h.y, l = length(p), a = atan(p.x, p.y) + turn;
      float bell = cover(l - r * (.86 + .14 * abs(cos(a * 2.5))), w);
      c = mix(c, vec3(.95, .97, 1.0), bell * seen);
      c = mix(c, mix(vec3(.42, .60, .93), vec3(.93, .50, .66), step(.55, h.x)), bell * smoothstep(r * .30, r * .80, l) * .92 * seen);
      c = mix(c, vec3(1.0), bell * cover(abs(fract(a * 5.0 / 6.2832 + .5) - .5) * l - .0022, w) * .8 * seen);
      c = mix(c, vec3(.98, .84, .46), cover(l - r * .13, w) * seen);
      vec2 s = (fract(g + vec2(.52, .5)) - .5) * cell;
      c = mix(c, vec3(.60, .76, .88), cover(length(s / vec2(.016, .007)) - 1.0, w / .01) * .7 * seen);
    }
    return c;
  }
  if (id < 4.5) {
    // Blue sea waves, only along the hem.
    float cell = .070 * size;
    vec2 g = uv / cell;
    float d = 1e3;
    float band = smoothstep(-.70, -.665, uv.y);
    for (int row = 1; row >= 0; row--) {
      float y = floor(g.y * 2.0) + float(row);
      vec2 o = vec2(floor(g.x - mod(y, 2.0) * .5) + .5 + mod(y, 2.0) * .5, y * .5);
      vec2 p = (g - o) * cell;
      float l = length(p) / (cell * .5);
      if (l < 1.0) { d = min(abs(l - .93), min(abs(l - .62), abs(l - .31))); break; }
    }
    return mix(c, vec3(1.0, .93, .82), cover(d - .070, w / (cell * .5)) * band * .9 * seen);
  }
  if (id < 5.5) {
    // Hemp leaves, tone on tone: seen only from close.
    float cell = .090 * size;
    vec2 g = uv / cell;
    g = vec2(g.x, g.y * 1.1547);
    g.x += mod(floor(g.y), 2.0) * .5;
    vec2 p = fract(g) - .5;
    p.y /= 1.1547;
    float a = mod(atan(p.x, p.y), 1.0472) - .5236, l = length(p);
    float line = min(abs(sin(a)) * l, abs(cos(a) * l - .5 * .88));
    return mix(c, c * 1.32 + .035, cover(line - .012, w / cell) * .55 * (1.0 - smoothstep(.004, .012, w)));
  }
  if (id < 6.5) {
    // Fox fires: a drop with a flame inside.
    float cell = .135 * size;
    vec2 g = uv / cell;
    g.x += mod(floor(g.y), 2.0) * .5;
    vec2 h = hash2(floor(g) + 3.0);
    vec2 p = (fract(g) - .5 - (h - .5) * .25) * cell;
    p.y = .014 - p.y;
    float r = .020 + .007 * h.y;
    float t = clamp((p.y + r) / (r * 3.2), 0.0, 1.0);
    p.x += sin(t * 5.0 + h.x * 6.0) * .006 * t;
    float wide = r * sqrt(max(1.0 - pow(abs(t * 2.0 - 1.0), 2.0), 0.0)) * (1.0 - t * .75) * 1.25;
    float drop = cover(abs(p.x) - wide, w) * step(0.001, t) * step(t, .99);
    c = mix(c, vec3(.86, .22, .16), drop * seen);
    float core = cover(abs(p.x) - wide * .52, w) * step(0.10, t) * step(t, .62);
    return mix(c, vec3(1.0, .78, .36), core * seen);
  }
  // Pressed stripes.
  return c * (1.0 + .05 * sin(uv.x * 210.0) * (1.0 - smoothstep(.003, .010, w)));
}
`;

const COLOR = /* glsl */ `
float kind = floor(vMark.x + .5);
float shade = vMark.y;
vec3 base_ = vPaint.rgb;
float w = max(length(fwidth(kind > 2.5 && kind < 3.5 ? vRest.xy : vFlow.xy)) * .62, 1e-5);
wet = 0.0;
if (kind < .5) {
  base_ = pattern(base_, vFlow.xy, floor(vFlow.z + .5), max(vFlow.w, .01), w);
  // The thread: a fine weave seen only from very close.
  vec2 t = vRest.xy * 900.0;
  base_ *= 1.0 + .045 * sin(t.x) * sin(t.y) * (1.0 - smoothstep(.0006, .0022, length(fwidth(vRest.xy))));
  base_ *= mix(vec3(.46, .42, .50), vec3(1.0), shade);
} else if (kind < 1.5) {
  // Hair by hair. n counts them across the lock, vMark.w goes from the root (0) to the end (1), vMark.z from side to side.
  float n = vFlow.w + 64.0, v = vMark.w, one = floor(n), px = fwidth(n);
  float fine = 1.0 - smoothstep(.30, .75, px);
  float side_ = abs(vMark.z * 2.0 - 1.0);
  // Each ends where it likes, those at the sides sooner; near its end it gets thin and lets see what is behind.
  float ends_ = 1.02 - .34 * hash1(one + 3.0) * hash1(one + 3.0) - .16 * side_ * side_ * hash1(one + 7.0);
  float thin = mix(.62, .16, smoothstep(ends_ - .42, ends_, v)) - .10 * side_ * smoothstep(.1, .5, v);
  float alone = abs(fract(n) - .5);
  float there = clamp((thin - alone) / max(px, .02) + .5, 0.0, 1.0) * step(v, ends_) * step(hash1(one + 11.0) * .16 * step(.001, v), v);
  diffuseColor.a = mix(1.0, there, fine * max(smoothstep(.30, .55, v), step(v, .16)));
  if (diffuseColor.a < .12) discard;
  // Tones: broad bands, single hairs, a few lighter ones.
  float broad = hairNoise(vec2(n * .22, v * 1.3)) - .5, near_ = hash1(one) - .5;
  float tone_ = 1.0 + broad * .34 + near_ * .22 * fine + step(.90, hash1(one + 21.0)) * .22 * fine;
  // Dark where it is born, between the hairs, and a little lighter and warmer where the sun has been.
  tone_ *= mix(.52, 1.0, smoothstep(.0, .34, v)) * mix(1.0, .80, smoothstep(.22, .5, alone) * fine);
  base_ *= tone_;
  base_ = mix(base_, base_ * vec3(1.16, 1.06, .96) + vec3(.012, .007, .003), smoothstep(.45, 1.0, v) * .8);
  base_ *= mix(vec3(.30, .27, .33), vec3(1.0), pow(shade, 1.15));
} else if (kind < 3.5) {
  if (kind > 2.5 && vRest.z > .05 && vFront > .12) base_ = face(base_, vRest.xy, max(length(fwidth(vRest.xy)) * .5, .0004), aside(vRest.xy));
  base_ *= mix(vec3(.66, .43, .42), vec3(1.0), shade);
} else base_ *= mix(vec3(.4), vec3(1.0), shade);
diffuseColor.rgb *= base_;
`;

const ROUGH = /* glsl */ `
roughnessFactor = kind < .5 ? .86 : kind < 1.5 ? .60 : kind < 3.5 ? mix(.58, .10, wet) : kind < 4.5 ? .28 : vPaint.a;
`;

const GLOW = /* glsl */ `
{
  vec3 V = normalize(vViewPosition);
  float facing_ = clamp(dot(normal, V), 0.0, 1.0);
  float rim = pow(1.0 - facing_, 3.0);
  vec3 up_ = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  float sky = .45 + .55 * clamp(dot(normal, up_) * .5 + .5, 0.0, 1.0);
  if (kind > 1.5 || kind < .5) totalEmissiveRadiance += base_ * vMark.z;
  if (kind < .5) totalEmissiveRadiance += (base_ * .55 + .05) * rim * .32 * shade;
  else if (kind > 1.5 && kind < 3.5) {
    // Light goes a little way into the skin: it never turns grey in the shade.
    totalEmissiveRadiance += uSkin * vec3(1.0, .66, .54) * (.150 + .22 * rim * sky) * (1.0 - wet) * shade;
    totalEmissiveRadiance += base_ * wet * .30;
  }
}
`;

/** Every hair is a small cylinder, and so is every handful of them: the light sees both. */
const STRANDS = /* glsl */ `
if (kind > .5 && kind < 1.5) {
  float n = vFlow.w + 64.0, fine = 1.0 - smoothstep(.30, .75, fwidth(n));
  vec3 across = normalize(cross(normalize(vStrand), normal) + 1e-5);
  // Which way "across" grows on this lock.
  float grows = sign(dot(across, -dFdx(vViewPosition) * dFdx(n) - dFdy(vViewPosition) * dFdy(n)) + 1e-9);
  float handful = hairNoise(vec2(n * .28 + .35, vMark.w * 1.6)) - hairNoise(vec2(n * .28 - .35, vMark.w * 1.6));
  normal = normalize(normal + across * grows * ((fract(n) - .5) * .85 * fine - handful * .55));
}
`;

/** The shine of hair follows the locks: two bands, one nearly white, one of its own colour. */
const HAIR = /* glsl */ `
if (kind > .5 && kind < 1.5) {
  vec3 V = normalize(vViewPosition);
  vec3 T = normalize(vStrand);
  float n = vFlow.w + 64.0, fine = 1.0 - smoothstep(.30, .75, fwidth(n));
  float slip = (hairNoise(vec2(n * .30, vMark.w * 2.0)) - .5) * .26 + (hash1(floor(n) + 5.0) - .5) * .15 * fine;
  float spark = mix(.8, .35 + 1.0 * hash1(floor(n) + 13.0), fine);
  vec3 up_ = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  // The sun of the scene, and always a window above whoever looks.
  vec3 L1 = normalize(up_ * .85 + V * .75);
  vec3 L2 = L1;
  #if NUM_DIR_LIGHTS > 0
    L2 = directionalLights[0].direction;
  #endif
  float lit = clamp(dot(geometryNormal, L2) * .8 + .35, 0.0, 1.0);
  vec3 tint = diffuseColor.rgb;
  vec3 light_ = reflectedLight.indirectDiffuse / max(tint * .3183, vec3(.02)) * .3183;
  light_ = clamp(light_, vec3(0.0), vec3(1.2));
  for (int k = 0; k < 2; k++) {
    vec3 H = normalize((k == 0 ? L1 : L2) + V);
    float a = dot(normalize(T + geometryNormal * (slip - .06)), H);
    float b = dot(normalize(T + geometryNormal * (slip + .16)), H);
    float s1 = pow(sqrt(max(1.0 - a * a, 0.0)), 70.0), s2 = pow(sqrt(max(1.0 - b * b, 0.0)), 20.0);
    float on = k == 0 ? 1.0 : lit;
    reflectedLight.directSpecular += ((tint * .55 + .13) * s1 * .90 * spark + (tint * 1.25 + .012) * s2 * .46) * on * shade * shade * (light_ * .75 + .12);
  }
  float rim = pow(1.0 - clamp(dot(geometryNormal, V), 0.0, 1.0), 3.5);
  reflectedLight.directSpecular += (tint * .8 + .05) * rim * .38 * shade * light_;
}
`;

export function spiritMaterial(face: FaceState, side: THREE.Side = THREE.FrontSide) {
  const material = new THREE.MeshStandardMaterial({ side, roughness: 1, metalness: 0, alphaToCoverage: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uIris: face.iris, uBrow: face.brow, uSkin: face.skin, uGaze: face.gaze, uLids: face.lids, uMood: face.mood, uFlush: face.flush });
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader
      .replace('#include <begin_vertex>', 'vPaint = paint; vMark = mark; vFlow = flow; vRest = position; vFront = normal.z;\n#include <begin_vertex>')
      .replace('#include <defaultnormal_vertex>', `
        vStrand = flow.xyz;
        #ifdef USE_SKINNING
          vStrand = (skinMatrix * vec4(vStrand, 0.0)).xyz;
        #endif
        vStrand = normalMatrix * vStrand;
        #include <defaultnormal_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = kind > 3.5 && kind < 4.5 ? .35 : kind > .5 && kind < 1.5 ? 0.0 : vMark.w;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${STRANDS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW}`)
      // The hair throws only a light shade on the face: hard edges there would draw wrinkles.
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\([^;]*\)) : 1\.0;/g, '? (kind > 1.5 && kind < 3.5 ? mix(1.0, $1, .4) : $1) : 1.0;'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR}`);
  };
  material.customProgramCacheKey = () => 'spirit';
  return material;
}
