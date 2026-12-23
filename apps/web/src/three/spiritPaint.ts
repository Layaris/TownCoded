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

/* --- the face: x to its left, y up, in the measures of the head. Few clean shapes, that read from far away. --- */
const vec2 EYE = vec2(.198, 1.668);
// The open eye at x (positive towards the temple): tall and round, a little flatter below.
float arc_(float x, float wide, float p, float e) { float k = clamp(abs(x) / wide, 0.0, 1.0); return pow(1.0 - pow(k, p), e); }
float upperLid(float x) { return .112 * arc_(x - .003, x < .003 ? .092 : .095, 2.3, .62) + x * .10; }
float lowerLid(float x) { return -.104 * arc_(x - .002, x < .002 ? .088 : .092, 2.6, .60) + x * .06; }
// A stroke from a to b that bends by k and gets thinner: distance to its edge.
float stroke(vec2 p, vec2 a, vec2 b, float k, float ra, float rb) {
  vec2 d = b - a; float l = length(d); d /= l;
  vec2 q = p - a; float t = clamp(dot(q, d) / l, 0.0, 1.0);
  return length(q - d * t * l - vec2(-d.y, d.x) * k * 4.0 * t * (1.0 - t)) - mix(ra, rb, t);
}

vec3 face(vec3 skin, vec2 q, float w, vec3 toEye) {
  float side = sign(q.x);
  vec3 c = skin;
  vec2 m = vec2(abs(q.x), q.y);
  // Cheeks, and a touch of warmth on the nose.
  vec2 b = (m - vec2(.315, 1.558)) / vec2(.088, .052);
  float rose = exp(-pow(dot(b, b), 1.25) * 1.1) * uFlush.x;
  vec3 warm = mix(skin * vec3(1.02, .56, .52), vec3(.98, .42, .40), .28);
  c = mix(c, warm, clamp(rose * .50, 0.0, .8));
  vec2 n = (q - vec2(0.0, 1.574)) / vec2(.030, .021);
  c = mix(c, warm, .34 * exp(-dot(n, n)));
  n = (q - vec2(-.006, 1.590)) / vec2(.010, .007);
  c += .10 * exp(-dot(n, n)) * skin;
  // Under the fringe the forehead is in the shade.
  c *= mix(vec3(1.0), vec3(.90, .77, .76), smoothstep(1.86, 2.00, q.y) * uFlush.y);

  // Mouth: a small line that smiles; open, it is a rounded D with the tongue in it.
  float open = uMood.y, half_ = .046 + .022 * open + .010 * max(uMood.x, 0.0), mx = q.x / half_;
  float bend = uMood.x * (.019 + .006 * open);
  float top = 1.4885 + bend * (mx * mx - .5) * (1.0 - .55 * open);
  vec3 ink = mix(skin * vec3(.34, .13, .11), vec3(.13, .045, .040), .6);
  if (abs(mx) < 1.6) {
    float x_ = clamp(mx, -1.0, 1.0), low = top - open * .074 * sqrt(max(1.0 - x_ * x_, 0.0));
    float inside = cover(max(q.y - top, low - q.y), w) * step(abs(mx), 1.0) * step(.02, open);
    vec3 mouth = mix(vec3(.36, .045, .055), vec3(.93, .36, .36), cover(length((q - vec2(0.0, top - open * .076)) / vec2(.036, .036)) - 1.0, w / .036 + .06));
    mouth = mix(mouth, vec3(1.0, .97, .94), cover(top - .0125 - q.y, w) * step(.4, open) * cover(abs(mx) - .80, .06));
    c = mix(c, mouth, inside);
    float px = clamp(q.x, -half_, half_);
    float line = length(vec2(q.x - px, q.y - (top))) - mix(.0058, .0036, smoothstep(.5, 1.0, abs(mx)));
    float bottom = abs(q.y - low) - .0036;
    c = mix(c, ink, max(cover(line, w), cover(bottom, w) * step(.05, open) * step(abs(mx), .99)) * .92);
    // A lip below, only a breath of shade.
    n = (q - vec2(0.0, top - open * .074 - .021)) / vec2(.026, .006);
    c = mix(c, warm * .95, .30 * exp(-dot(n, n)));
  }

  // Brows: one stroke each.
  vec2 e = vec2(m.x - .205, q.y - 1.858 - uMood.z * .026);
  float tilt = uMood.w * .040, fine_ = uFlush.z;
  float brow = stroke(e, vec2(-.066, -.006 + tilt), vec2(.074, -.004 - tilt * .7), mix(.013, .017, fine_), mix(.0145, .0090, fine_), mix(.0070, .0045, fine_));
  c = mix(c, uBrow, cover(brow, w + .0012) * .94);

  // Eyes.
  vec2 p = (m - EYE) / 1.07;
  float shut = side > 0.0 ? uLids.y : uLids.x, joy = uLids.z;
  float up = upperLid(p.x), dn = lowerLid(p.x);
  float rest = mix(-.046 + 3.4 * p.x * p.x, .034 - 6.2 * p.x * p.x, joy);
  float lid = mix(up, rest, shut), floor_ = mix(dn, rest - .004, smoothstep(.55, 1.0, shut));
  float eye = cover(max(p.y - lid, floor_ - p.y), w) * step(-.089, p.x) * step(p.x, .098) * (1.0 - smoothstep(.93, 1.0, shut));
  // A soft warm shade around the eye sits it in the face.
  float socket = exp(-pow(length((p - vec2(.004, .012)) / vec2(.122, .150)), 4.0) * 1.2);
  c = mix(c, c * vec3(.97, .84, .82), socket * .55);
  // The fold above the lid.
  float fold = cover(abs(p.y - upperLid(p.x * .92) - .034) - .0022, w + .0012) * smoothstep(-.050, .0, p.x) * (1.0 - smoothstep(.060, .090, p.x)) * (1.0 - shut);
  c = mix(c, skin * vec3(.62, .36, .34), fold * .55);
  float veil = cover(max(p.y - up, dn - p.y), w) * step(abs(p.x), .095);
  c = mix(c, skin * vec3(.97, .86, .84), veil * (1.0 - eye) * smoothstep(0.0, .2, shut));

  if (eye > 0.0) {
    vec3 white = mix(vec3(.80, .82, .90), vec3(1.0, .99, .98), smoothstep(.0, .060, lid - p.y));
    vec2 at = vec2(-.004, .002) + vec2(uGaze.x * side * .017, uGaze.y * .013) - vec2(toEye.x * side, toEye.y) * .006;
    vec2 i = (p - at) / vec2(.0735, .0985);
    float r = length(i), iw = w / .080;
    vec3 deep = uIris * uIris * .30 + uIris * .10, lit = uIris * 1.55 + vec3(.030, .022, .016);
    // Dark above, full of light below.
    vec3 iris = mix(deep, uIris * .95 + vec3(.010, .006, .004), smoothstep(.55, -.15, i.y));
    iris = mix(iris, lit, smoothstep(.10, -.85, i.y) * .85);
    vec2 g = (i - vec2(0.0, -.50)) / vec2(.58, .34);
    iris += (uIris * .85 + vec3(.040, .032, .026)) * exp(-dot(g, g) * 1.6);
    iris = mix(iris, deep * .45, smoothstep(.80 - iw, .94, r) * .92);
    iris = mix(iris, deep * .16 + .004, cover(length((i - vec2(0.0, .04)) / vec2(.40, .45)) - 1.0, iw * 2.2 + .10));
    iris *= mix(1.0, .55, smoothstep(.060, .008, lid - p.y));
    vec3 ball = mix(white, iris, cover(r - 1.0, iw + .02));
    // Both eyes reflect the same window: a large light, a small one across.
    vec2 h = vec2(p.x * side, p.y) - vec2(at.x * side, at.y);
    float big = cover(length((h - vec2(-.024, .043)) / vec2(.0235, .0290)) - 1.0, w / .024 + .03);
    float small = cover(length((h - vec2(.027, -.046)) / vec2(.0115, .0135)) - 1.0, w / .012 + .05);
    ball = mix(ball, vec3(1.7), big);
    ball = mix(ball, vec3(1.25), small * .85);
    c = mix(c, ball, eye);
    wet = eye;
  }
  // Lashes: one bold line, thicker towards the temple, that ends in a point.
  vec3 lashInk = mix(vec3(.028, .018, .024), uBrow * .22, .45);
  float lk = clamp((p.x + .089) / .187, 0.0, 1.0);
  float thick = mix(.0070, .0215, smoothstep(.0, .72, lk)) * (1.0 - .45 * smoothstep(.88, 1.0, lk)) * mix(1.0, .62, shut);
  // Measured across the line, which turns down at both ends of the eye; there it fades out.
  float hill = mix((upperLid(p.x + .002) - upperLid(p.x - .002)) / .004, 0.0, shut);
  float edge = (p.y - lid) / sqrt(1.0 + hill * hill);
  thick *= mix(smoothstep(p.x < 0.0 ? .012 : .014, p.x < 0.0 ? .085 : .058, p.y), 1.0, shut);
  float lash = cover(max(edge - thick, -edge - min(.0045, thick)), w) * step(-.098, p.x) * step(p.x, .106) * smoothstep(.0012, .0030, thick);
  float tipY = mix(mix(upperLid(.092), -.046 + 3.4 * .0085, shut), .034 - 6.2 * .0085, shut * joy);
  float turn_ = shut * (1.0 - joy);
  float wing = stroke(p, vec2(.080, mix(upperLid(.080) + .010, tipY, shut)), vec2(mix(.118, .128, fine_), tipY + mix(mix(.020, .034, fine_), -.004, turn_) - .030 * shut * joy), .006, .0105 * (1.0 - .35 * shut), .0010);
  lash = max(lash, cover(wing, w));
  if (fine_ > .5) {
    float y1 = mix(upperLid(.052), mix(-.046 + 3.4 * .0027, .034 - 6.2 * .0027, joy), shut);
    lash = max(lash, cover(stroke(p, vec2(.056, y1 + .012), vec2(.098, y1 + mix(.058, .006, turn_)), -.004, .0070, .0008), w) * (1.0 - .9 * turn_));
  }
  c = mix(c, lashInk, lash);
  // Below, a thin line only on the outside.
  float under = cover(abs(p.y - floor_ + .001) - .0026, w + .0006) * smoothstep(.0, .055, p.x) * (1.0 - smoothstep(.086, .096, p.x)) * (1.0 - smoothstep(.4, .8, shut));
  c = mix(c, mix(lashInk, skin * vec3(.40, .18, .17), .5), under * .85);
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
wet = 0.0;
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
  // A few soft furrows along the lock.
  base_ *= 1.0 + (hairNoise(vec2(n * .9, v * .7)) - .5) * .20 * seen_;
  base_ *= mix(vec3(.40, .37, .44), vec3(1.0), shade);
} else if (kind < 3.5) {
  if (kind > 2.5 && vRest.z > .05 && vFront > .12) base_ = face(base_, vRest.xy, max(length(fwidth(vRest.xy)) * .5, .0004), aside(vRest.xy));
  base_ *= mix(vec3(.80, .58, .56), vec3(1.0), shade);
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
    totalEmissiveRadiance += base_ * vec3(1.0, .70, .60) * (.42 + .24 * rim * sky) * (1.0 - wet) * shade;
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
if (kind > .5 && kind < 1.5) {
  float n = vFlow.w + 64.0;
  vec3 across = normalize(cross(normalize(vStrand), normal) + 1e-5);
  float grows = sign(dot(across, -dFdx(vViewPosition) * dFdx(n) - dFdy(vViewPosition) * dFdy(n)) + 1e-9);
  float furrow = hairNoise(vec2(n * .9 + .4, vMark.w * .7)) - hairNoise(vec2(n * .9 - .4, vMark.w * .7));
  normal = normalize(normal - across * grows * furrow * .30 * (1.0 - smoothstep(.25, .9, fwidth(n))));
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
  float slip = (hairNoise(vec2(n * .8, 3.0)) - .5) * .10;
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
