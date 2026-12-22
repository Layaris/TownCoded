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
float wet, gloss; // how much of this point is eye, and lip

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
const vec2 EYE = vec2(.186, 1.662);
// Half height of the open eye at x: an almond, fuller above, its outer corner lifted and its inner one drawn towards the nose.
float upperLid(float x) { float k = clamp(abs(x - .006) / (x < .006 ? .110 : .098), 0.0, 1.0); return .085 * pow(1.0 - pow(k, 2.3), .70) + x * .15; }
float lowerLid(float x) { float k = clamp(abs(x - .010) / (x < .010 ? .112 : .092), 0.0, 1.0); return -.079 * pow(1.0 - pow(k, 2.5), .72) + x * .15; }
float mouthTop(float mx, float open) { return 1.4825 + uMood.x * .027 * (mx * mx - .42) - .0030 * exp(-mx * mx * 26.0) * (1.0 - open); }

// Lips and lids stand out of the skin: how high it is at q.
float relief(vec2 q) {
  float open = uMood.y, mx = q.x / (.066 + .012 * open + .008 * max(uMood.x, 0.0)), h = 0.0;
  if (abs(mx) < 1.3) {
    float top = mouthTop(mx, open), ends = sqrt(max(1.0 - mx * mx, 0.0)), low = top - open * .056 * ends;
    float a = (q.y - top - .006) / .0085, b = (q.y - low + .0095) / .0105;
    h += (.0026 * exp(-a * a) + .0044 * exp(-b * b)) * ends * ends - .0030 * exp(-pow((q.y - top) / .004, 2.0)) * ends;
    vec2 f = (q - vec2(0.0, 1.512)) / vec2(.0075, .014);
    h -= .0010 * exp(-dot(f, f));
  }
  vec2 p = vec2(abs(q.x), q.y) - EYE;
  if (abs(p.x) < .13) {
    float side_ = smoothstep(-.115, -.05, p.x) * (1.0 - smoothstep(.07, .125, p.x));
    float shut = q.x > 0.0 ? uLids.y : uLids.x;
    float up = (p.y - upperLid(p.x) - .034 * (1.0 - .3 * shut)) / .0070, bag = (p.y - lowerLid(p.x) + .014) / .011;
    h += side_ * (1.0 - .8 * shut) * (.0030 * smoothstep(-1.3, 1.3, up) + .0007 * exp(-bag * bag));
  }
  return h;
}

vec3 face(vec3 skin, vec2 q, float w, vec3 toEye) {
  float side = sign(q.x);
  vec3 c = skin;
  // Skin is never one colour: a slow mottle, and pores from very close.
  c *= 1.0 + (hairNoise(q * 26.0 + 40.0) - .5) * .045 + (hairNoise(q * 420.0 + 90.0) - .5) * .050 * (1.0 - smoothstep(.0008, .0022, w));
  // Blood under the cheeks, across the nose, on the chin.
  vec2 b = (vec2(abs(q.x), q.y) - vec2(.292, 1.560)) / vec2(.108, .060);
  float rose = exp(-dot(b, b) * 1.15) * uFlush.x;
  c = mix(c, c * vec3(1.14, .62, .58) + vec3(.040, 0.0, .006), rose * .42);
  vec2 n = (q - vec2(0.0, 1.592)) / vec2(.040, .026);
  c = mix(c, c * vec3(1.05, .80, .76), .50 * exp(-dot(n, n)));
  n = (q - vec2(0.0, 1.405)) / vec2(.060, .030);
  c = mix(c, c * vec3(1.04, .86, .83), .40 * exp(-dot(n, n)));
  // Under the fringe the forehead is in the shade.
  c *= mix(vec3(1.0), vec3(.86, .72, .70), smoothstep(1.80, 1.98, q.y) * uFlush.y);
  // Nostrils, and the shade under the tip.
  n = (vec2(abs(q.x), q.y) - vec2(.0125, 1.5775)) / vec2(.0072, .0038);
  c = mix(c, skin * vec3(.40, .17, .15), .80 * exp(-dot(n, n) * 1.3));
  n = (q - vec2(0.0, 1.571)) / vec2(.026, .007);
  c = mix(c, c * vec3(.86, .66, .62), .50 * exp(-dot(n, n)));

  // Mouth: two lips that meet in a line, which bends and opens.
  float open = uMood.y, half_ = .066 + .012 * open + .008 * max(uMood.x, 0.0);
  float mx = q.x / half_;
  float ends = sqrt(max(1.0 - mx * mx, 0.0));
  float top = mouthTop(mx, open);
  float low = top - open * .056 * ends;
  if (abs(mx) < 1.35) {
    float bow = .0125 * pow(ends, 1.35) * (1.0 - .26 * exp(-mx * mx * 60.0) + .10 * exp(-pow((abs(mx) - .24) / .14, 2.0)));
    float full_ = .0185 * pow(ends, 1.25);
    float lipUp = cover(q.y - top - bow, w + .0012) * step(top, q.y), lipLow = cover(low - full_ - q.y, w + .0022) * step(q.y, low);
    vec3 rouge = mix(skin * vec3(.86, .47, .44) + vec3(.030, 0.0, .008), skin * vec3(.86, .34, .34) + vec3(.050, 0.0, .012), smoothstep(.4, .9, uFlush.z));
    // Fine creases run down the lips.
    rouge *= 1.0 + (hairNoise(vec2(q.x * 380.0 + 200.0, q.y * 60.0)) - .5) * .16 * (1.0 - smoothstep(.0008, .0022, w));
    c = mix(c, rouge * .84, lipUp * .80);
    c = mix(c, rouge, lipLow * .78);
    gloss = max(lipLow, lipUp * .6);
    float inside = cover(max(q.y - top, low - q.y), w) * step(abs(mx), 1.0) * step(.02, open);
    vec3 mouth = mix(vec3(.22, .030, .038), vec3(.78, .27, .28), cover(length((q - vec2(0.0, low + .004)) / vec2(.034, .022)) - 1.0, .30));
    float teeth = cover(-(q.y - top + .0095 + .0012 * abs(sin(q.x * 210.0))), w) * step(.35, open);
    mouth = mix(mouth, vec3(.93, .90, .86) * mix(.55, 1.0, smoothstep(.0, .008, top - q.y)) * mix(1.0, .7, mx * mx), teeth);
    c = mix(c, mouth, inside);
    float thick = .0032 * (1.0 - .60 * smoothstep(.50, 1.05, abs(mx)));
    float line = cover(abs(q.y - top) - thick, w + .0010) * cover(abs(mx) - 1.0, w / half_ + .05);
    c = mix(c, skin * vec3(.34, .11, .11) + vec3(.02, 0.0, .003), line * .88);
    // The corners sink a little.
    vec2 k = (vec2(abs(q.x), q.y) - vec2(half_ * 1.02, mouthTop(1.0, open))) / vec2(.010, .008);
    c = mix(c, c * vec3(.80, .60, .57), .6 * exp(-dot(k, k)));
  }

  // Brows, hair by hair: they rise near the nose and lie down towards the temple.
  vec2 e = vec2(abs(q.x) - .205, q.y - 1.822 - uMood.z * .024);
  float tilt = -.14 + uMood.w * .42;
  e.y += e.x * tilt + e.x * e.x * 3.0 - .004;
  float bk = clamp((e.x + .088) / .180, 0.0, 1.0);
  float bw = mix(.0225, .0165, uFlush.z) * mix(.62, 1.0, smoothstep(0.0, .30, bk)) * (1.0 - smoothstep(.40, 1.0, bk) * .78);
  if (abs(e.y) < .030 && e.x > -.10 && e.x < .105) {
    float lean = mix(1.15, .20, smoothstep(0.0, .45, bk)), far_ = 1.0 - smoothstep(.0010, .0026, w);
    float body = cover(abs(e.y) - bw * .72, w + .0050) * smoothstep(0.0, .12, bk) * (1.0 - smoothstep(.93, 1.0, bk));
    float hairs = 0.0;
    for (int k = 0; k < 2; k++) {
      float u = (e.x * (k == 0 ? 1.0 : .92) - e.y / max(lean, .25) * .55 + float(k) * .0021) / .0046 + 90.0, id = floor(u), r = hash1(id + float(k) * 40.0);
      float reach = bw * (.75 + .55 * r), at = (e.y + (r - .5) * bw * .5) / reach;
      float there = smoothstep(-.02, .10, bk + (r - .5) * .12) * (1.0 - smoothstep(.90, 1.0, bk + (r - .5) * .10));
      hairs = max(hairs, cover((abs(fract(u) - .5) - .36 * (1.0 - clamp(at, 0.0, 1.0))) * .0046, w) * cover(abs(at) - 1.0, .12) * there);
    }
    c = mix(c, mix(uBrow, skin * .5, .25), body * mix(.86, .66, far_));
    c = mix(c, uBrow * .72, hairs * .85 * far_);
  }

  // Eyes.
  vec2 p = vec2(abs(q.x), q.y) - EYE;
  float shut = side > 0.0 ? uLids.y : uLids.x;
  float joy = uLids.z;
  float inX = smoothstep(-.106, -.080, p.x) * step(p.x, .101);
  float up = upperLid(p.x), dn = lowerLid(p.x);
  // Closed: the lid rests low like a smile upside down, or arches when it laughs.
  float rest = mix(-.042 + p.x * .09 + 2.2 * p.x * p.x, .026 - 4.4 * p.x * p.x, joy);
  float lid = mix(up, rest, shut);
  float floor_ = mix(dn, rest - .004, smoothstep(.55, 1.0, shut));
  float eye = cover(max(p.y - lid, floor_ - p.y), w) * step(-.102, p.x) * step(p.x, .102) * (1.0 - smoothstep(.93, 1.0, shut));
  // The socket: darker and redder towards the nose and under the brow; a warm shade on the lid.
  float hollow = exp(-pow(length((p - vec2(0.0, .010)) / vec2(.128, .110)), 4.0) * 1.1);
  c = mix(c, c * vec3(.92, .75, .72), hollow * .55);
  float shadow_ = smoothstep(.050, .0, p.y - lid) * step(lid, p.y) * smoothstep(-.10, .05, p.x) * (1.0 - smoothstep(.10, .15, p.x));
  c = mix(c, c * mix(vec3(.88, .70, .66), vec3(.80, .52, .52), smoothstep(.4, .9, uFlush.z)), shadow_ * .75);
  vec2 inner = (p - vec2(-.118, .0)) / vec2(.030, .050);
  c = mix(c, c * vec3(.90, .76, .74), .45 * exp(-dot(inner, inner)));
  float foldAt = p.y - up - .027 - p.x * .05;
  float fold = exp(-pow(foldAt / .0036, 2.0)) * smoothstep(-.090, -.02, p.x) * (1.0 - smoothstep(.060, .115, p.x)) * (1.0 - shut * .8);
  c = mix(c, skin * vec3(.52, .27, .24), fold * .62);
  // The skin of the lid that comes down.
  float veil = cover(max(p.y - up, dn - p.y), w) * step(abs(p.x), .102);
  c = mix(c, c * vec3(.98, .90, .88), veil * (1.0 - eye) * smoothstep(0.0, .2, shut));

  if (eye > 0.0) {
    // The white is never white: round like a ball, blue in the shade of the lashes, pink at the corners.
    vec3 white = vec3(.93, .915, .905) * (1.0 - .30 * smoothstep(.045, .115, length(p * vec2(1.0, 1.15))));
    white = mix(white, white * vec3(.50, .50, .62), smoothstep(.055, .0, lid - p.y));
    white = mix(white, vec3(.86, .60, .57), smoothstep(.066, .104, abs(p.x)) * .55);
    // The small red corner by the nose.
    white = mix(white, vec3(.80, .40, .38), cover(length((p - vec2(-.100, -.012)) / vec2(.017, .012)) - 1.0, .3) * .85);
    // The iris lies behind the cornea: seen from the side it moves a little.
    vec2 at = vec2(-.004, .006) + vec2(uGaze.x * side * .024, uGaze.y * .016) - vec2(toEye.x * side, toEye.y) * .010;
    vec2 i = (p - at) / vec2(.0745, .0815);
    float r = length(i), a = atan(i.y, i.x);
    float iw = w / .075, close_ = 1.0 - smoothstep(.0012, .0030, w);
    // Threads from the pupil to the rim, some long, some short, with a ring where they change.
    float th = a * 9.549 + 40.0;
    float ray = hairNoise(vec2(th * 1.6, r * 2.2)) * .6 + hairNoise(vec2(th * 3.7 + 9.0, r * 3.0 + 5.0)) * .4;
    ray = mix(.5, ray, mix(.55, 1.0, close_));
    vec3 deep = uIris * uIris * .38 + uIris * .07;
    vec3 lit = uIris * 1.15 + vec3(.085, .080, .075);
    float low_ = smoothstep(.70, -.95, i.y);
    vec3 iris = mix(deep, lit, clamp(low_ * .72 + (ray - .5) * .85 * smoothstep(.30, .55, r), 0.0, 1.0));
    iris = mix(iris, mix(iris, lit * vec3(1.12, 1.0, .80), .55), exp(-pow((r - .52 - (ray - .5) * .10) / .09, 2.0)) * .75);
    // A crescent of light gathers opposite the window.
    vec2 g = i - vec2(0.0, .26);
    iris += (uIris * .80 + .10) * smoothstep(.62, 1.0, length(g)) * smoothstep(-.05, -.65, i.y) * (1.0 - smoothstep(.78, .92, r)) * (.6 + .7 * ray);
    // The dark ring at its rim melts into the white.
    iris = mix(iris, deep * .30, smoothstep(.76, .96, r) * .90);
    float pupil = cover(r - .37 - (ray - .5) * .03, iw + .03);
    iris = mix(iris, vec3(.008, .006, .010), pupil);
    // The lashes darken the upper part.
    iris *= mix(1.0, .30, smoothstep(.050, .004, lid - p.y));
    vec3 ball = mix(white, iris, cover(r - 1.0, iw + .035));
    ball *= mix(1.0, .72, smoothstep(.010, .0, p.y - floor_));
    // Lights: both eyes reflect the same window, on the same side.
    vec2 h = vec2(p.x * side, p.y) - vec2(at.x * side, at.y);
    vec2 pane = (h - vec2(-.021, .025)) / vec2(.0150, .0165);
    float big = cover(pow(pow(abs(pane.x), 3.0) + pow(abs(pane.y), 3.0), .3333) - 1.0, w / .016 + .05);
    float small = cover(length((h - vec2(.022, -.026)) / vec2(.0070, .0078)) - 1.0, w / .0075 + .15);
    ball = mix(ball, vec3(1.8), big * .95);
    ball = mix(ball, vec3(1.05), small * .62);
    // The wet edge where the lower lid touches the ball.
    ball = mix(ball, vec3(.97, .84, .81), cover(abs(p.y - floor_ - .0030) - .0014, w) * .55);
    c = mix(c, ball, eye);
    wet = eye;
  }
  // The rim of the lid, then the lashes one by one: longer and longer towards the temple, each bending outwards and up.
  vec3 ink = mix(vec3(.030, .018, .022), uBrow * .16, .40);
  float lk = clamp((p.x + .100) / .200, 0.0, 1.0);
  float thick = mix(.0028, .0105, smoothstep(.05, .60, lk)) * mix(1.0, .75, shut);
  float edge = p.y - lid;
  float lash = cover(max(edge - thick, -edge - .0035), w) * inX;
  float hair_ = 0.0;
  // Far away a soft line is enough.
  if (w > .007) hair_ = .6 * cover(edge - .012 * uFlush.z, w) * step(0.0, edge) * inX;
  else if (p.x > -.10 && p.x < .150 && edge > -.03 && p.y < .150) {
    for (int k = 0; k < 13; k++) {
      float f = float(k) / 12.0, x0 = mix(-.062, .099, pow(f, .85));
      vec2 root_ = vec2(x0, mix(upperLid(min(x0, .0985)), mix(-.042 + x0 * .09 + 2.2 * x0 * x0, .026 - 4.4 * x0 * x0, joy), shut) + thick * .4);
      vec2 dir = normalize(mix(vec2(-.18, 1.0), vec2(1.0, mix(.62, .05, shut * (1.0 - joy))), f * f * .55 + f * .45));
      float far_ = mix(.015, .043, smoothstep(.0, .85, f)) * mix(.42, 1.0, uFlush.z) * (.86 + .28 * hash1(float(k) + 2.0));
      vec2 d = p - root_;
      float t = dot(d, dir) / far_, s = dot(d, vec2(dir.y, -dir.x)) + (.24 * t * t - .10 * t) * far_;
      hair_ = max(hair_, cover(abs(s) - .0031 * (1.0 - clamp(t, 0.0, 1.0)), w) * step(-.1, t) * step(t, 1.0));
    }
  }
  c = mix(c, ink, max(lash, hair_ * .94));
  // The lower lid: a soft line towards the outside, and a few short lashes.
  float outer = smoothstep(-.05, .06, p.x) * (1.0 - smoothstep(.088, .100, p.x)) * (1.0 - smoothstep(.4, .8, shut));
  float under = cover(abs(p.y - floor_ + .0005) - .0017, w + .0008) * outer;
  c = mix(c, skin * vec3(.30, .13, .12), under * .75);
  float d = floor_ - p.y, few = p.x * .97 / .0135 - d * 24.0 + 30.0, fr = hash1(floor(few) + 5.0), fl = (.010 + .008 * fr) * mix(.5, 1.0, uFlush.z);
  c = mix(c, ink, cover((abs(fract(few) - .5) - .17 * (1.0 - clamp(d / fl, 0.0, 1.0))) * .0135, w) * step(0.0, d) * step(d, fl) * outer * .60 * (1.0 - smoothstep(.0016, .0036, w)));
  wet *= 1.0 - max(lash, hair_);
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
wet = 0.0; gloss = 0.0;
if (kind < .5) {
  base_ = pattern(base_, vFlow.xy, floor(vFlow.z + .5), max(vFlow.w, .01), w);
  // The thread: a fine weave seen only from very close.
  vec2 t = vRest.xy * 900.0;
  base_ *= 1.0 + .045 * sin(t.x) * sin(t.y) * (1.0 - smoothstep(.0006, .0022, length(fwidth(vRest.xy))));
  base_ *= mix(vec3(.46, .42, .50), vec3(1.0), shade);
} else if (kind < 1.5) {
  // Hair by hair. n counts them across the lock, vMark.w goes from the root (0) to the end (1), vMark.z from side to side.
  float n = vFlow.w + 64.0, v = vMark.w, one = floor(n), px = fwidth(n);
  float fine = 1.0 - smoothstep(.22, .60, px);
  float side_ = abs(vMark.z * 2.0 - 1.0);
  // Each ends where it likes, those at the sides sooner; near its end it gets thin and lets see what is behind.
  float ends_ = 1.02 - .24 * hash1(one + 3.0) * hash1(one + 3.0) - .16 * side_ * side_ * hash1(one + 7.0);
  float thin = mix(.62, .16, smoothstep(ends_ - .28, ends_, v)) - .10 * side_ * smoothstep(.1, .5, v);
  float alone = abs(fract(n) - .5);
  float there = clamp((thin - alone) / max(px, .02) + .5, 0.0, 1.0) * step(v, ends_) * step(hash1(one + 11.0) * .16 * step(.001, v), v);
  diffuseColor.a = mix(1.0 - smoothstep(.95, 1.0, v), there, fine * max(smoothstep(.58, .78, v), step(v, .14)));
  if (diffuseColor.a < .12) discard;
  // Tones: broad bands, single hairs, a few lighter ones.
  float broad = hairNoise(vec2(n * .22, v * 1.3)) - .5, near_ = hash1(one) - .5;
  float tone_ = 1.0 + broad * .34 + near_ * .22 * fine + step(.90, hash1(one + 21.0)) * .22 * fine;
  // Dark where it is born, between the hairs, and a little lighter and warmer where the sun has been.
  tone_ *= mix(.60, 1.0, smoothstep(.0, .34, v)) * mix(1.0, .80, smoothstep(.22, .5, alone) * fine);
  base_ = (base_ + .006) * tone_;
  base_ = mix(base_, base_ * vec3(1.16, 1.06, .96) + vec3(.012, .007, .003), smoothstep(.45, 1.0, v) * .8);
  base_ *= mix(vec3(.42, .39, .44), vec3(1.0), shade);
} else if (kind < 3.5) {
  if (kind > 2.5 && vRest.z > .05 && vFront > .12) base_ = face(base_, vRest.xy, max(length(fwidth(vRest.xy)) * .5, .0004), aside(vRest.xy));
  base_ *= mix(vec3(.66, .43, .42), vec3(1.0), shade);
} else base_ *= mix(vec3(.4), vec3(1.0), shade);
diffuseColor.rgb *= base_;
`;

const ROUGH = /* glsl */ `
roughnessFactor = kind < .5 ? .86 : kind < 1.5 ? .60 : kind < 3.5 ? mix(mix(.52, .30, gloss), .08, wet) : kind < 4.5 ? .28 : vPaint.a;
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
    totalEmissiveRadiance += base_ * vec3(1.0, .68, .56) * (.185 + .24 * rim * sky) * (1.0 - wet) * shade;
    totalEmissiveRadiance += base_ * wet * .30;
  }
}
`;

/** Every hair is a small cylinder, and so is every handful of them: the light sees both. */
const STRANDS = /* glsl */ `
if (kind > .5 && kind < 1.5) {
  float n = vFlow.w + 64.0, fine = 1.0 - smoothstep(.22, .60, fwidth(n));
  vec3 across = normalize(cross(normalize(vStrand), normal) + 1e-5);
  // Which way "across" grows on this lock.
  float grows = sign(dot(across, -dFdx(vViewPosition) * dFdx(n) - dFdy(vViewPosition) * dFdy(n)) + 1e-9);
  float handful = hairNoise(vec2(n * .28 + .35, vMark.w * 1.6)) - hairNoise(vec2(n * .28 - .35, vMark.w * 1.6));
  normal = normalize(normal + across * grows * ((fract(n) - .5) * .85 * fine - handful * .55));
} else if (kind > 2.5 && kind < 3.5 && vRest.z > .05 && vFront > .2 && fwidth(vRest.y) < .008) {
  // The relief of lips and lids, turned into slopes.
  vec2 q = vRest.xy, dx = dFdx(q), dy = dFdy(q);
  const float d = .0015;
  float h0 = relief(q);
  vec2 g = vec2(relief(q + vec2(d, 0.0)) - h0, relief(q + vec2(0.0, d)) - h0) / d;
  vec3 sx = -dFdx(vViewPosition), sy = -dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dot(g, dx) * r1 + dot(g, dy) * r2) * (1.0 - wet));
}
`;

/** The shine of hair follows the locks: two bands, one nearly white, one of its own colour. */
const HAIR = /* glsl */ `
if (kind > .5 && kind < 1.5) {
  vec3 V = normalize(vViewPosition);
  vec3 T = normalize(vStrand);
  float n = vFlow.w + 64.0, fine = 1.0 - smoothstep(.22, .60, fwidth(n));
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
    reflectedLight.directSpecular += ((tint * .55 + .13) * s1 * 1.15 * spark + (tint * 1.35 + .016) * s2 * .60) * on * shade * (light_ * .75 + .12);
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
