import * as THREE from 'three';
import { STUDIO } from './townLight';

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
  /** The change of a full energy (changed.ts): colour of the light in the hair and how far it is, and the time. */
  blaze: { value: THREE.Vector4 };
  /** Seconds, and how much the hair rises (none under a hat). */
  time: { value: THREE.Vector2 };
}
export const faceState = (iris: string, brow: string, skin: string): FaceState => ({
  iris: { value: new THREE.Color(iris) },
  brow: { value: new THREE.Color(brow) },
  skin: { value: new THREE.Color(skin) },
  gaze: { value: new THREE.Vector2() },
  lids: { value: new THREE.Vector3() },
  mood: { value: new THREE.Vector4(0.35, 0, 0, 0) },
  flush: { value: new THREE.Vector3(1, 1, 1) },
  blaze: { value: new THREE.Vector4(1, 1, 1, 0) },
  time: { value: new THREE.Vector2(0, 1) },
});

const VERTEX_HEAD = /* glsl */ `
attribute vec4 paint; attribute vec4 mark; attribute vec4 flow;
varying vec4 vPaint; varying vec4 vMark; varying vec4 vFlow; varying vec3 vRest; varying vec3 vStrand; varying float vFront;
uniform vec4 uBlaze; uniform vec2 uTime;
`;
/** Hair that stands up, the more the further it is from the head, and trembles like a flame. */
const RISE = /* glsl */ `
if (uBlaze.w > .001 && mark.x > .5 && mark.x < 1.5 && position.y > 1.6) {
  vec3 c_ = position - vec3(0.0, 1.80, -.04);
  float far_ = smoothstep(.40, .66, length(c_));
  transformed += uBlaze.w * uTime.y * far_ * (vec3(0.0, .30, 0.0) + normalize(c_) * vec3(.05, .16, .05) + vec3(sin(uTime.x * 17.0 + position.y * 9.0), .5 + .5 * sin(uTime.x * 23.0 + position.x * 14.0), cos(uTime.x * 15.0 + position.y * 8.0)) * .022);
}
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vPaint; varying vec4 vMark; varying vec4 vFlow; varying vec3 vRest; varying vec3 vStrand; varying float vFront;
uniform vec3 uIris; uniform vec3 uBrow; uniform vec3 uSkin; uniform vec2 uGaze; uniform vec3 uLids; uniform vec4 uMood; uniform vec3 uFlush; uniform vec4 uBlaze; uniform vec2 uTime;
float wet; // how much of this point is eye
vec2 dome; // where on the ball of the eye: it is painted on a flat cheek, but shines like a ball

// From where the face is seen: right and up, whatever way the head is turned.
vec3 right_, upward_;
vec3 aside(vec2 q) {
  vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition), V = normalize(vViewPosition);
  vec2 a = dFdx(q), b = dFdy(q);
  float det = a.x * b.y - b.x * a.y;
  right_ = upward_ = vec3(0.0);
  if (abs(det) < 1e-12) return vec3(0.0, 0.0, 1.0);
  right_ = normalize((px * b.y - py * a.y) / det); upward_ = normalize((py * a.x - px * b.x) / det);
  return vec3(dot(right_, V), dot(upward_, V), 0.0);
}
float cover(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hairNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = i.x + i.y * 57.0;
  return mix(mix(hash1(a), hash1(a + 1.0), f.x), mix(hash1(a + 57.0), hash1(a + 58.0), f.x), f.y);
}
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }

/* --- the face: x to its left, y up, in the measures of the head (EYE, NOSE, MOUTH of scripts/spirits/head.py). --- */
const vec2 EYE = vec2(.174, 1.692);
const float BIG = 1.25;
const float IN = .080, OUT = .088;   // from the middle of the eye to its two corners
// The line between the corners: the outer one is a little higher.
float corners(float u) { return mix(-.019, .013, u); }
float hump(float u, float turn, float e) { u = pow(clamp(u, 0.0, 1.0), turn); return pow(max(4.0 * u * (1.0 - u), 0.0), e); }
float upperLid(float u, float fine_) { return corners(u) + mix(.058, .075, fine_) * hump(u, .84, .60); }
float lowerLid(float u, float fine_) { return corners(u) - mix(.045, .052, fine_) * hump(u, 1.22, .74); }
// A stroke from a to b that bends by k and gets thinner: distance to its edge.
float stroke(vec2 p, vec2 a, vec2 b, float k, float ra, float rb) {
  vec2 d = b - a; float l = length(d); d /= l;
  vec2 q = p - a; float t = clamp(dot(q, d) / l, 0.0, 1.0);
  return length(q - d * t * l - vec2(-d.y, d.x) * k * 4.0 * t * (1.0 - t)) - mix(ra, rb, t);
}

vec3 face(vec3 skin, vec2 q, float w, vec3 toEye) {
  float side = sign(q.x), fine_ = uFlush.z;
  vec3 c = skin;
  vec2 m = vec2(abs(q.x), q.y);
  // Blood under the skin: high on the cheeks, on the tip of the nose, a breath on the chin.
  vec3 warm = mix(skin * vec3(1.02, .60, .55), vec3(.96, .42, .39), .22);
  vec2 b = (m - vec2(.238, 1.600)) / vec2(.088, .044);
  c = mix(c, warm, clamp(exp(-pow(dot(b, b), 1.1)) * mix(.26, .40, fine_) * uFlush.x, 0.0, .8));
  vec2 n = (q - vec2(0.0, 1.578)) / vec2(.030, .022);
  c = mix(c, warm, .26 * exp(-dot(n, n)));
  n = (q - vec2(0.0, 1.402)) / vec2(.060, .030);
  c = mix(c, warm, .10 * exp(-dot(n, n)));
  // Light along the bridge and on the tip, shade under it, two nostrils hardly seen.
  n = (q - vec2(0.0, 1.592)) / vec2(.0085, .0085);
  c += .085 * exp(-dot(n, n)) * skin;
  n = (q - vec2(0.0, 1.650)) / vec2(.007, .050);
  c += .035 * exp(-dot(n, n)) * skin;
  vec3 low_ = skin * vec3(.62, .38, .35);
  n = (q - vec2(0.0, 1.5545)) / vec2(.022, .0075);
  c = mix(c, low_, .34 * exp(-dot(n, n)));
  n = (m - vec2(.0125, 1.5625)) / vec2(.0062, .0036);
  c = mix(c, low_ * .62, .55 * exp(-dot(n, n)));
  // Under the fringe the forehead is in the shade.
  c *= mix(vec3(1.0), vec3(.90, .77, .76), smoothstep(1.87, 2.00, q.y) * uFlush.y);

  // Mouth: two soft lips and the line between them; open, a rounded D with teeth and tongue.
  float open = uMood.y, half_ = mix(.050, .045, fine_) + .020 * open + .009 * max(uMood.x, 0.0), mx = q.x / half_;
  float bend = uMood.x * (.019 + .004 * open);
  float bow = .0016 * (1.0 - 1.5 * exp(-mx * mx * 6.0)) * (1.0 - open);
  float top = 1.4865 + bend * (mx * mx - .42) * (1.0 - .5 * open) + bow;
  vec3 ink = mix(skin * vec3(.36, .14, .12), vec3(.16, .050, .045), .5);
  if (abs(mx) < 1.6) {
    float x_ = clamp(mx, -1.0, 1.0), gone = sqrt(max(1.0 - x_ * x_, 0.0)), low = top - open * .068 * gone;
    vec3 rose = mix(skin * vec3(.90, .50, .46), vec3(.80, .27, .27), mix(.10, .30, fine_));
    float upper = q.y - top, lower = low - q.y;
    float lipUp = .0118 * pow(gone, 1.1) * (1.0 - .22 * exp(-mx * mx * 22.0)), lipLow = .0150 * pow(gone, 1.2);
    float lips = max(cover(max(upper - lipUp, -upper), .0022 + w), cover(max(lower - lipLow, -lower), .0030 + w) * .86) * step(abs(mx), 1.0);
    c = mix(c, rose, lips * mix(.46, .68, fine_));
    n = (q - vec2(-.006, low - .0070)) / vec2(.0130, .0026);
    c += exp(-dot(n, n)) * mix(.050, .085, fine_);
    float inside = cover(max(q.y - top, low - q.y), w) * step(abs(mx), 1.0) * step(.02, open);
    vec3 mouth = mix(vec3(.30, .035, .045), vec3(.86, .30, .31), cover(length((q - vec2(0.0, top - open * .070)) / vec2(.036, .032)) - 1.0, w / .036 + .10));
    mouth = mix(mouth, vec3(.98, .95, .92), cover(top - .0120 - q.y, w) * step(.4, open) * cover(abs(mx) - .80, .06));
    mouth *= mix(.55, 1.0, smoothstep(.0, .012, top - q.y));
    c = mix(c, mouth, inside);
    float px = clamp(q.x, -half_, half_);
    float line = length(vec2(q.x - px, q.y - top)) - mix(.0034, .0026, smoothstep(.5, 1.0, abs(mx)));
    float bottom = abs(q.y - low) - .0022;
    c = mix(c, ink, max(cover(line, w + .0006), cover(bottom, w + .0006) * step(.05, open) * step(abs(mx), .99)) * .86);
    n = (vec2(abs(q.x), q.y) - vec2(half_ + .002, top)) / vec2(.0075, .0065);
    c = mix(c, low_, .42 * exp(-dot(n, n)));
    n = (q - vec2(0.0, low - .0235)) / vec2(.026, .0065);
    c = mix(c, low_, .24 * exp(-dot(n, n)));
  }

  // Brows: single hairs laid along an arch, thin where they end.
  vec2 e = vec2(m.x, q.y - uMood.z * .020);
  float bu = clamp((e.x - .078) / .190, 0.0, 1.0), tilt = uMood.w * .032;
  float arch = 1.8180 + mix(.000, .010, fine_) + mix(.016, .024, fine_) * sin(min(bu * 1.30, 1.0) * 1.5708) - .032 * smoothstep(.55, 1.0, bu) * bu + tilt * (1.0 - 1.6 * bu);
  float thick_ = mix(.0122, .0082, fine_) * smoothstep(-.20, .20, bu) * (1.0 - .86 * smoothstep(.35, 1.0, bu)) + .0012;
  float lean_ = (e.y - arch) / thick_;
  // Combed towards the temple, and up where they begin; seen only from close.
  float close_ = 1.0 - smoothstep(.0012, .0035, w);
  float hairs = mix(.5, hairNoise(vec2((e.x - (e.y - arch) * mix(1.6, 3.4, bu)) * 230.0, 4.0 + lean_ * .35)), close_);
  float brow = cover((abs(lean_) - .84 - (hairs - .5) * .34) * thick_, w + .0018) * smoothstep(.074, .108, e.x + (hairs - .5) * .012) * (1.0 - smoothstep(.258, .270, e.x));
  c = mix(c, uBrow * mix(.80, 1.20, hairs), brow * .88);

  // Eyes. u = from the inner corner to the outer one.
  vec2 p = (m - EYE) / BIG;
  float u = (p.x + IN) / (IN + OUT), in_ = step(0.0, u) * step(u, 1.0);
  float shut = side > 0.0 ? uLids.y : uLids.x, joy = uLids.z;
  float up = upperLid(u, fine_), dn = lowerLid(u, fine_);
  // Closed, the lid comes down on the lower one; laughing, both meet in an arch.
  float rest = mix(dn + .010 * hump(u, 1.0, 1.0), corners(u) - .012 + .046 * hump(u, 1.0, .85), joy);
  float lid = mix(up, rest, shut), floor_ = mix(dn, rest - .004, smoothstep(.55, 1.0, shut));
  float eye = cover(max(p.y - lid, floor_ - p.y), w) * in_ * (1.0 - smoothstep(.93, 1.0, shut));
  // The hollow of the eye: soft warm shade towards the nose and over the lid.
  n = (p - vec2(-.050, .055)) / vec2(.060, .045);
  c = mix(c, low_ * 1.25, .20 * exp(-dot(n, n)));
  n = (p - vec2(.010, .012)) / vec2(.112, .092);
  c = mix(c, c * vec3(.93, .74, .71), exp(-pow(dot(n, n), 1.6)) * mix(.55, .75, fine_));
  // The fold above the lid.
  float over = p.y - upperLid(mix(.5, u, .94), fine_);
  float fold = cover(abs(over - mix(.015, .021, fine_) - .006 * u) - .0014, w + .0016) * smoothstep(.06, .32, u) * (1.0 - smoothstep(.84, 1.04, u)) * (1.0 - shut);
  c = mix(c, skin * vec3(.50, .27, .25), fold * .60);
  float veil = cover(max(p.y - up, dn - p.y), w) * in_;
  c = mix(c, skin * vec3(.96, .80, .77), veil * (1.0 - eye) * smoothstep(0.0, .2, shut));

  if (eye > 0.0) {
    float deepIn = min(lid - p.y, .06);
    vec3 white = mix(vec3(.62, .62, .72), vec3(.96, .95, .95), smoothstep(-.004, .040, deepIn));
    white = mix(white, vec3(.90, .62, .58), .40 * (1.0 - smoothstep(.0, .13, u)) + .16 * smoothstep(.90, 1.0, u));
    vec2 at = vec2(-.003, mix(.003, .007, fine_)) + vec2(uGaze.x * side * .017, uGaze.y * .011) - vec2(toEye.x * side, toEye.y) * .007;
    vec2 size = mix(vec2(.0510, .0560), vec2(.0580, .0660), fine_);
    vec2 i = (p - at) / size;
    float r = length(i), iw = w / .055, a = atan(i.x, -i.y); // the turn begins above, in the dark
    vec3 deep = uIris * uIris * .32 + uIris * .10, lit = uIris * 1.45 + vec3(.034, .025, .018);
    // Dark above, full of light below, with the threads of a real iris.
    vec3 iris = mix(deep, uIris * .92 + vec3(.010, .006, .004), smoothstep(.65, -.20, i.y));
    iris = mix(iris, lit, smoothstep(.15, -.85, i.y) * .80);
    float thread = hairNoise(vec2(a * 9.0 + 40.0, r * 1.6)) * .6 + hairNoise(vec2(a * 21.0 + 90.0, r * 2.6)) * .4;
    iris *= 1.0 + (thread - .5) * .95 * smoothstep(.30, .55, r) * (1.0 - smoothstep(.004, .012, w));
    vec2 g = (i - vec2(.10, -.52)) / vec2(.56, .32);
    iris += (uIris * .80 + vec3(.040, .032, .026)) * exp(-dot(g, g) * 1.5);
    iris = mix(iris, deep * .40, smoothstep(.76 - iw, .97, r) * .94);
    iris = mix(iris, deep * .14 + .003, cover(length((i - vec2(0.0, .03)) / vec2(.37, .41)) - 1.0, iw * 2.2 + .12));
    vec3 ball = mix(white, iris, cover(r - 1.0, iw + .035));
    // The lid and its lashes throw their shade.
    ball *= mix(vec3(.40, .36, .42), vec3(1.0), smoothstep(.002, mix(.022, .028, fine_), deepIn));
    // Both eyes reflect the same window: a large light, a small one across.
    vec2 h = vec2(p.x * side, p.y) - vec2(at.x * side, at.y);
    float big = cover(length((h - vec2(-.0150, .0250)) / vec2(.0150, .0172)) - 1.0, w / .016 + .06);
    float small = cover(length((h - vec2(.0190, -.0290)) / vec2(.0075, .0080)) - 1.0, w / .008 + .14);
    ball = mix(ball, vec3(1.55), big);
    ball = mix(ball, vec3(1.1), small * .75);
    // The wet edge of the lower lid.
    ball = mix(ball, mix(skin, vec3(1.0, .80, .76), .45), .75 * (1.0 - smoothstep(.0012, .0050, p.y - floor_)));
    c = mix(c, ball, eye);
    wet = eye;
    dome = vec2(p.x * side, p.y) * eye;
  }
  // Lashes: a line that grows towards the temple and ends in a point.
  vec3 lashInk = mix(vec3(.030, .018, .022), uBrow * .22, .45);
  float grow_ = mix(mix(.0035, .0050, fine_), mix(.0085, .0135, fine_), smoothstep(.05, .80, u)) * mix(1.0, .55, shut) * (1.0 - mix(.72, .45, fine_) * smoothstep(.90, 1.01, u));
  float slope = (mix(upperLid(u + .012, fine_), rest, shut) - mix(upperLid(u - .012, fine_), rest, shut)) / (.024 * (IN + OUT)) * (1.0 - shut);
  float edge = (p.y - lid) / sqrt(1.0 + min(slope * slope, 9.0));
  float lash = cover(max(edge - grow_, -edge - .0022), w + .0004) * smoothstep(-.012, .05, u) * (1.0 - smoothstep(1.0, 1.02, u));
  float tip = mix(corners(1.0), corners(1.0) - .012 * joy, shut), turn_ = shut * (1.0 - joy);
  vec2 end_ = vec2(OUT + mix(.012, .024, fine_), tip + mix(mix(.008, .020, fine_), -.004, turn_) - .016 * shut * joy);
  lash = max(lash, cover(stroke(p, vec2(OUT - .016, mix(upperLid(.905, fine_) + mix(.003, .006, fine_), tip + .003, shut)), end_, .003, mix(.0050, .0064, fine_) * (1.0 - .35 * shut), .0007), w + .0004));
  if (fine_ > .5) {
    for (int k = 0; k < 3; k++) {
      float f = float(k), v = .56 + .15 * f, y0 = mix(upperLid(v, 1.0), corners(v) - mix(.036, -.026, joy), shut);
      vec2 root = vec2(-IN + v * (IN + OUT), y0 + .006);
      lash = max(lash, cover(stroke(p, root, root + mix(vec2(.010 + .005 * f, .0215 - .001 * f), vec2(.012 + .003 * f, -.0100), turn_), -.0026, .0062, .0005), w + .0004) * (1.0 - .35 * turn_));
    }
  }
  c = mix(c, lashInk, lash);
  // Below, a thin line that fades towards the nose.
  float under = cover(abs(p.y - floor_ + .0008) - .0013, w + .0009) * smoothstep(.22, .75, u) * step(u, 1.0) * (1.0 - smoothstep(.4, .8, shut));
  c = mix(c, mix(lashInk, skin * vec3(.40, .18, .17), .45), under * .78);
  wet *= 1.0 - lash;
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
wet = 0.0; dome = vec2(0.0);
if (kind < .5) {
  base_ = pattern(base_, vFlow.xy, floor(vFlow.z + .5), max(vFlow.w, .01), w);
  // The thread: a fine weave seen only from very close.
  vec2 t = vRest.xy * 900.0;
  base_ *= 1.0 + .045 * sin(t.x) * sin(t.y) * (1.0 - smoothstep(.0006, .0022, length(fwidth(vRest.xy))));
  base_ *= mix(vec3(.46, .42, .50), vec3(1.0), shade);
} else if (kind < 1.5) {
  // Full locks, like carved ones: vMark.w goes from the root (0) to the end (1), vMark.z from side to side.
  float v = vMark.w, side_ = abs(vMark.z * 2.0 - 1.0), n = vFlow.w + 64.0;
  float seen_ = 1.0 - smoothstep(.25, .9, fwidth(n));
  base_ = base_ + .004;
  base_ *= mix(.74, 1.0, smoothstep(.0, .45, v)) * mix(1.0, .74, smoothstep(.62, 1.0, side_));
  base_ = mix(base_, base_ * vec3(1.18, 1.09, 1.02) + vec3(.010, .006, .005), smoothstep(.55, 1.0, v) * .8);
  // A few soft furrows along the lock, and from close the single hairs in them.
  float fine2_ = 1.0 - smoothstep(.10, .34, fwidth(n));
  base_ *= 1.0 + (hairNoise(vec2(n * .9, v * .7)) - .5) * .22 * seen_ + (hairNoise(vec2(n * 3.7, v * 1.3 + 7.0)) - .5) * .30 * fine2_;
  base_ *= mix(vec3(.40, .37, .44), vec3(1.0), shade);
} else if (kind < 3.5) {
  if (kind > 2.5 && vRest.z > .05 && vFront > .12) base_ = face(base_, vRest.xy, max(length(fwidth(vRest.xy)) * .5, .0004), aside(vRest.xy));
  base_ *= mix(vec3(.80, .58, .56), vec3(1.0), shade);
} else base_ *= mix(vec3(.4), vec3(1.0), shade);
diffuseColor.rgb *= base_;
`;

const ROUGH = /* glsl */ `
roughnessFactor = kind < .5 ? .86 : kind < 1.5 ? .60 : kind < 3.5 ? mix(.50, .10, wet) : kind < 4.5 ? .28 : vPaint.a;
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
    float pale_ = smoothstep(.05, .45, dot(base_, vec3(.3, .59, .11)));
    totalEmissiveRadiance += base_ * mix(vec3(.86, .80, .80), vec3(1.0, .70, .60), pale_) * (mix(.22, .40, pale_) + .24 * rim * sky) * (1.0 - wet) * shade;
    // The down on the cheeks catches the sky at the edge of the face.
    totalEmissiveRadiance += (base_ * .35 + vec3(.030, .032, .040)) * pow(1.0 - facing_, 2.2) * sky * (1.0 - wet) * shade * .55;
    totalEmissiveRadiance += base_ * wet * .30;
    // Changed: the eyes are lit.
    totalEmissiveRadiance += uBlaze.rgb * wet * uBlaze.w * .55;
  } else if (kind > .5 && kind < 1.5 && (vRest.y > 1.62 || vRest.z < .08 || abs(vRest.x) > .33)) {
    // (Not the beard.)
    // Light climbs in the hair, white at the tips.
    float high_ = smoothstep(1.7, 2.45, vRest.y), run_ = .75 + .25 * sin(vRest.y * 16.0 - uTime.x * 14.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, uBlaze.rgb * (.55 + .45 * shade), uBlaze.w * .8);
    totalEmissiveRadiance += mix(uBlaze.rgb, vec3(1.0), high_ * .45) * uBlaze.w * run_ * (.42 + .4 * high_ + .5 * rim);
  }
}
`;

/** Soft furrows along the locks. */
const STRANDS = /* glsl */ `
if (wet > .01) normal = normalize(normal + (right_ * dome.x + upward_ * dome.y) * 6.5);
if (kind > .5 && kind < 1.5) {
  float n = vFlow.w + 64.0;
  vec3 across = normalize(cross(normalize(vStrand), normal) + 1e-5);
  float grows = sign(dot(across, -dFdx(vViewPosition) * dFdx(n) - dFdy(vViewPosition) * dFdy(n)) + 1e-9);
  float furrow = hairNoise(vec2(n * .9 + .4, vMark.w * .7)) - hairNoise(vec2(n * .9 - .4, vMark.w * .7));
  float thin = hairNoise(vec2(n * 3.7 + .4, vMark.w * 1.3 + 7.0)) - hairNoise(vec2(n * 3.7 - .4, vMark.w * 1.3 + 7.0));
  normal = normalize(normal - across * grows * (furrow * .30 * (1.0 - smoothstep(.25, .9, fwidth(n))) + thin * .20 * (1.0 - smoothstep(.10, .34, fwidth(n)))));
}
`;

/** The shine of hair is a clean ribbon of light across the locks, as if they were lacquered. */
const HAIR = /* glsl */ `
if (kind > .5 && kind < 1.5) {
  vec3 V = normalize(vViewPosition), T = normalize(vStrand);
  float n = vFlow.w + 64.0;
  vec3 up_ = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vec3 tint = diffuseColor.rgb;
  vec3 light_ = clamp(reflectedLight.indirectDiffuse / max(tint, vec3(.02)), vec3(0.0), vec3(1.2));
  vec3 H = normalize(normalize(up_ * .95 + V * .70) + V);
  float slip = (hairNoise(vec2(n * .8, 3.0)) - .5) * .14 + (hairNoise(vec2(n * 3.7, 5.0)) - .5) * .16 * (1.0 - smoothstep(.10, .34, fwidth(n)));
  float a = dot(normalize(T + geometryNormal * slip), H), s = sqrt(max(1.0 - a * a, 0.0));
  // It dies away on the sides of a lock: on a tight curl a whole ring of light would look like a flat patch.
  float round_ = smoothstep(.10, .92, dot(geometryNormal, H));
  float ribbon = smoothstep(.94, .995, s) * round_, glowing = pow(s, 9.0) * mix(.45, 1.0, round_);
  reflectedLight.directSpecular += ((tint * .75 + .085) * ribbon + (tint * .60 + .012) * glowing * .55) * shade * (light_ * .75 + .15);
  float rim = pow(1.0 - clamp(dot(geometryNormal, V), 0.0, 1.0), 3.0);
  reflectedLight.directSpecular += (tint * .8 + .05) * rim * .40 * shade * light_;
}
`;

/** Gold and lacquer mirror the place around, silk has a soft light that runs along its folds. */
const GLOSS = /* glsl */ `
if (kind > 3.5) {
  if (metalnessFactor > .05 || material.roughness < .62) reflectedLight.indirectSpecular += studioGloss(normal, normalize(vViewPosition), material.specularColorBlended, material.roughness, metalnessFactor) * shade;
} else if (kind < .5) {
  vec3 V = normalize(vViewPosition), up_ = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  // Kimono, night robe, haori and fox robe are silk; the rest is cotton.
  float id_ = floor(vFlow.z + .5), silk = id_ == 1.0 || id_ == 2.0 || id_ == 5.0 || id_ == 6.0 ? 1.0 : .35;
  vec3 light_ = clamp(reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.02)), vec3(0.0), vec3(1.2));
  float along = dot(normal, normalize(normalize(up_ * .9 + V * .6) + V));
  reflectedLight.indirectSpecular += (diffuseColor.rgb * .9 + .05) * light_ * shade * silk * (.34 * smoothstep(.72, .99, along));
}
`;

export function spiritMaterial(face: FaceState, side: THREE.Side = THREE.FrontSide) {
  const material = new THREE.MeshStandardMaterial({ side, roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uIris: face.iris, uBrow: face.brow, uSkin: face.skin, uGaze: face.gaze, uLids: face.lids, uMood: face.mood, uFlush: face.flush, uBlaze: face.blaze, uTime: face.time });
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader
      .replace('#include <begin_vertex>', 'vPaint = paint; vMark = mark; vFlow = flow; vRest = position; vFront = normal.z;\n#include <begin_vertex>\n' + RISE)
      .replace('#include <defaultnormal_vertex>', `
        vStrand = flow.xyz;
        #ifdef USE_SKINNING
          vStrand = (skinMatrix * vec4(vStrand, 0.0)).xyz;
        #endif
        vStrand = normalMatrix * vStrand;
        #include <defaultnormal_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAGMENT_HEAD}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${STUDIO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = kind > 3.5 && kind < 4.5 ? .62 : kind > .5 && kind < 1.5 ? 0.0 : vMark.w;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${STRANDS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW}`)
      // The hair throws only a light shade on the face: hard edges there would draw wrinkles.
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\([^;]*\)) : 1\.0;/g, '? (kind > 1.5 && kind < 3.5 ? mix(1.0, $1, .4) : $1) : 1.0;'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR}\n${GLOSS}`);
  };
  material.customProgramCacheKey = () => 'spirit';
  return material;
}
