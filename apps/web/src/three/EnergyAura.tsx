import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { auraMotes, auraSheet, auraSolid, auraStreams, spiritAura, type AuraDesign } from './SpiritAuraDesigns';
import { onStage } from './onStage';
import { paintMaterial } from './painted';

/**
 * An aura is at most three draws: a sheet behind the body that always faces the camera, a handful of motes, and for some
 * something solid or a stream of water. Colours are premultiplied: they cover a sunny meadow and still glow at night.
 */
export const NOISE = `
  float h1(vec2 p){ p = fract(p*vec2(.1031, .1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*97.3); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x), mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x), f.y); }`;

/** Half width and height of the sheet, in tiles. */
const WIDE = 1.35, HIGH = 2.75;
const veilVertex = `
  varying vec2 p;
  void main() {
    vec3 c = modelMatrix[3].xyz;
    float s = length(modelMatrix[1].xyz);
    vec3 far = c - cameraPosition;
    vec3 right = normalize(cross(far, vec3(0., 1., 0.)));
    vec3 up = normalize(mix(vec3(0., 1., 0.), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), .5));
    p = vec2(position.x * ${WIDE.toFixed(2)}, position.y * ${HIGH.toFixed(2)});
    vec3 at = c + (right * p.x + up * p.y) * s;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
    // Drawn where the body is, but behind it: the face and the clothes are never covered. Not at the feet, where the ground is.
    vec4 back = projectionMatrix * viewMatrix * vec4(at + normalize(far) * .55 * s * smoothstep(0., .5, p.y), 1.);
    gl_Position.z = back.z / back.w * gl_Position.w;
  }`;
const veilFragment = (kind: number) => `
  #define VEIL ${kind}
  uniform float t, seed; uniform vec3 shadow, silk, light;
  varying vec2 p;
  ${NOISE}
  /* How far from the outline of the spirit: head, shoulders, legs. */
  float body(vec2 q) {
    float head = length((q - vec2(0., 1.33)) / vec2(1.04, 1.)) - .43;
    vec2 b = q - vec2(0., clamp(q.y, .30, .84));
    float trunk = length(b) - .40;
    float k = clamp(.5 + .5*(trunk-head)/.18, 0., 1.);
    return mix(trunk, head, k) - .18*k*(1.-k);
  }
  /* Fire that climbs along the outline: long tongues, thin at the tip, drawn out upwards. Positive inside. */
  float fire(vec2 q, float side, float tall, float speed, float fine) {
    float up = smoothstep(.0, 1.75, q.y);
    float sway = (n2(vec2(q.y*2.1 - t*speed*.8, seed*9.)) - .5) * .26 * up;
    vec2 w = vec2(q.x + sway, q.y);
    float d = min(body(w), body(w - vec2(0., .30*up)) + .02);
    float ext = mix(side, tall, up*up);
    float a = w.x*(1. + .30*max(q.y-.9, 0.));
    float n = n2(vec2(a*fine + seed*17., q.y*.95 - t*speed))*.62 + n2(vec2(a*fine*2.1 - seed*5., q.y*1.9 - t*speed*1.8))*.30 + n2(vec2(a*fine*4.3, q.y*3.6 - t*speed*2.7))*.14;
    // It closes to a point above the head: never a wall of fire between one spirit and the next.
    return (smoothstep(.22, .92, n)*1.12 + .10 - d/ext)*ext - .62*smoothstep(1.62, 2.55, q.y + .75*abs(q.x)) - .5*smoothstep(.55, 1.05, abs(q.x));
  }
  /* What moves inside the fire: threads that twist upwards, bright where two currents meet. */
  float threads(vec2 q, float scale, float speed, float f) {
    if (f < .01) return 0.;
    vec2 w = vec2(q.x*scale + 1.3*n2(vec2(q.y*2.2 - t*speed, seed*3.)), q.y*scale*.38 - t*speed);
    float a = abs(n2(w)*2. - 1.), b = abs(n2(w*2.1 + 7.3)*2. - 1.);
    return pow(1.-a, 7.)*.75 + pow(1.-b, 6.)*.35;
  }
  void main() {
    vec4 c = vec4(0.);
    float d = body(p);
    float feet = smoothstep(.0, .26, p.y);
  #if VEIL == 1
    // Gold: calm light around the outline, and long beams that turn slowly behind the wheel.
    vec2 q = p - vec2(0., 1.30);
    float r = length(q), a = atan(q.x, q.y);
    float beam = pow(.5+.5*cos(a*9. + t*.25), 5.)*.8 + pow(.5+.5*cos(a*14. - t*.37 + 1.), 7.)*.6;
    float b = beam * smoothstep(1.32, .55, r) * smoothstep(-1.15, -.2, q.y);
    float rim = exp(-max(d, 0.)*11.) * feet;
    float glow = exp(-max(d, 0.)*4.2) * feet;
    float k = clamp(b*.34 + glow*.42 + rim*.45, 0., 1.);
    vec3 col = mix(silk, light, clamp(rim*.9 + b*.35, 0., 1.));
    c = vec4(col*k, k*.62);
  #elif VEIL == 2
    // Crimson: tall sharp flames, three skins like in a drawing.
    float f = fire(p, .21, .66, 1.5, 5.6);
    float edge = fwidth(f)*1.2 + .004;
    float o = smoothstep(0., edge, f);
    float m = smoothstep(.035, .040+edge, f);
    float i = smoothstep(.095, .11+edge, f) * smoothstep(2.1, 1.5, p.y);
    float w = smoothstep(.17, .19+edge, f) * smoothstep(1.9, 1.2, p.y);
    // The skins melt into one another where the fire boils, and threads of light run up through them.
    float boil = n2(vec2(p.x*7. + seed*3., p.y*3.2 - t*2.6))*.6 + n2(vec2(p.x*15., p.y*6.5 - t*4.4))*.4;
    float run = threads(p, 6.5, 1.9, f) * smoothstep(.02, .10, f) * smoothstep(2.25, 1.2, p.y);
    vec3 col = mix(shadow*1.25, silk*(.84+.42*boil), m);
    col = mix(col, vec3(1., .40, .10)*(.82+.40*boil), max(i, smoothstep(.07, .16, f + (boil-.5)*.12)*.55));
    col = mix(col, light*vec3(1., .92, .80), max(w*.80, smoothstep(.14, .26, f + (boil-.5)*.18)*smoothstep(1.9, 1.1, p.y))*.9);
    col = mix(col, vec3(1., .95, .78), clamp(run, 0., 1.)*.75);
    col = mix(col, shadow*1.1, (1.-boil)*(1.-w)*m*.28);
    float k = o * (.66 + .26*m) * feet;
    float haze = exp(-max(-f, 0.)*9.)*.16*feet*(1.-o);
    c = vec4(col*k + silk*haze, k + haze*.4);
  #elif VEIL == 3
    // Azure: calm fire of water, smooth tongues with a white crest and a second line inside, like a wave in a print.
    float f = fire(p, .16, .52, .75, 3.4);
    float e = fwidth(f)*1.2 + .004;
    float o = smoothstep(0., e, f);
    float crest = o * (1.-smoothstep(.016, .026+e, f));
    float second = smoothstep(.055, .055+e, f) * (1.-smoothstep(.066, .072+e, f));
    float third = smoothstep(.105, .105+e, f) * (1.-smoothstep(.112, .118+e, f));
    vec3 col = mix(silk, shadow, smoothstep(.02, .26, f)*.85);
    // Light that dances inside, as on the bottom of a clear sea, and foam where the crest breaks.
    float net = threads(p + vec2(0., .1*sin(t*.7 + p.x*3.)), 5.2, .75, f) * smoothstep(.03, .12, f);
    col = mix(col, mix(silk, light, .7), clamp(net, 0., 1.)*.75);
    float foam = smoothstep(.62, .80, n2(vec2(p.x*24., p.y*17. - t*2.1))) * o * (1.-smoothstep(.03, .10, f));
    col = mix(col, light, clamp(crest + foam*.7 + second*.60 + third*.35, 0., 1.));
    float k = o * (.62 + .34*crest + .14*second) * feet;
    float haze = exp(-max(-f, 0.)*10.)*.16*feet*(1.-o);
    c = vec4(col*k + silk*haze, k + haze*.4);
  #elif VEIL == 4
    // Thunder: a thin violet light on the outline, and bolts that strike from the drums to the ground.
    float glow = exp(-max(d, 0.)*8.) * feet;
    float rim = exp(-max(d, 0.)*26.) * feet;
    vec3 col = mix(shadow, silk, .6)*glow*.55 + silk*rim*.55;
    float k = glow*.34 + rim*.25;
    for (int n = 0; n < 4; n++) {
      float fn = float(n);
      float beat = t*(1.15+.13*fn) + fn*.37 + seed*3.;
      float now = floor(beat), age = fract(beat);
      float side = mod(fn, 2.)*2. - 1.;
      float at = side*(.60 + .30*h1(vec2(now, fn*3.1+1.)));
      float y = p.y*4.4;
      float jag = (n2(vec2(y, now*7.3+fn*11.))-.5)*.52 + (n2(vec2(y*3.1, now*3.7+fn*5.))-.5)*.20;
      float x = p.x - at*(1.-.18*p.y) - jag*.72;
      float w = .010 + .010*(1.-age);
      float on = step(age, .40)*(1.-age*1.7) * step(.12, abs(fract(age*9.)-.5));
      float line = smoothstep(w+.012, w*.4, abs(x)) * smoothstep(.02, .10, p.y) * smoothstep(1.95, 1.75, p.y);
      float air = exp(-abs(x)*15.) * smoothstep(.02, .2, p.y) * smoothstep(1.95, 1.6, p.y);
      col += (light*line*1.15 + silk*air*.50)*on;
      k += (line + air*.25)*on;
    }
    c = vec4(col, clamp(k, 0., 1.));
  #elif VEIL == 5
    // Sovereign: black fire, only its edge burns magenta.
    float f = fire(p, .20, .62, 1.05, 4.6);
    float e = fwidth(f)*1.2 + .004;
    float o = smoothstep(0., e, f);
    float hot = o * (1.-smoothstep(.012, .022+e, f));
    float warm = o * (1.-smoothstep(.02, .10, f));
    // Smoke that rolls in the dark, deep violet where it is thin.
    float smoke = n2(vec2(p.x*3.2 + seed*5. + .7*n2(p*2.4 - vec2(0., t*.5)), p.y*2.1 - t*.62))*.62 + n2(vec2(p.x*7.5, p.y*4.8 - t*1.25))*.38;
    vec3 col = mix(shadow*.55, vec3(.27, .05, .42), smoothstep(.40, .80, smoke)*.95);
    col = mix(col, silk*.55, warm);
    col = mix(col, silk, clamp(threads(p, 4.6, .95, f)*smoothstep(.03, .14, f), 0., 1.)*.60);
    float vein = smoothstep(.030, .0, abs(n2(vec2(p.x*4.+seed, p.y*3. - t*.9))-.5)) * smoothstep(.10, .2, f);
    col = mix(col, silk, vein*.75);
    col = mix(col, light, hot);
    float k = o * (.88 + .10*hot) * feet;
    float haze = exp(-max(-f, 0.)*11.)*.20*feet*(1.-o);
    c = vec4(col*k + silk*haze, k + haze*.25);
  #elif VEIL == 6
    // Abyss: a fire one can see the night through, with its stars, and a double edge of blue light.
    float f = fire(p, .19, .60, .85, 4.0);
    float e = fwidth(f)*1.2 + .004;
    float o = smoothstep(0., e, f);
    float edge = o * (1.-smoothstep(.012, .022+e, f));
    float inner = smoothstep(.060, .060+e, f) * (1.-smoothstep(.068, .074+e, f));
    float mist = n2(p*vec2(2.6, 1.9) + vec2(seed*4., -t*.30))*.65 + n2(p*5.1 + vec2(-t*.22, seed*7.))*.35;
    vec3 col = mix(shadow, vec3(.30, .16, .62), smoothstep(.42, .82, mist)*.75);
    col = mix(col, vec3(.10, .46, .78), clamp(threads(p, 3.6, .55, f)*smoothstep(.04, .16, f), 0., 1.)*.55);
    col = mix(col, silk, (1.-smoothstep(.0, .11, f))*.8);
    vec2 cell = p*vec2(13., 11.) + vec2(0., -t*.55); vec2 id = floor(cell); vec2 in_ = fract(cell)-.5;
    float own = h1(id + 3.7);
    vec2 off = (vec2(h1(id+1.3), h1(id+8.1))-.5)*.55;
    float star = step(.62, own)*smoothstep(.15, .02, length(in_-off))*(.45+.55*sin(t*(2.+own*3.)+own*40.))*smoothstep(.03, .10, f);
    col = mix(col, light, clamp(edge + inner*.55 + star, 0., 1.));
    float k = o * (.80 + .18*edge + .2*star) * feet;
    float haze = exp(-max(-f, 0.)*10.)*.20*feet*(1.-o);
    c = vec4(col*k + silk*haze, k + haze*.35);
  #endif
    // Nothing is ever cut by the border of the sheet.
    float cut = smoothstep(${WIDE.toFixed(2)}, ${(WIDE - 0.18).toFixed(2)}, abs(p.x)) * smoothstep(${HIGH.toFixed(2)}, ${(HIGH - 0.3).toFixed(2)}, p.y);
    c *= cut;
    if (c.a + c.r + c.g + c.b < .008) discard;
    gl_FragColor = vec4(c.rgb/max(c.a, .001), c.a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= c.a;
  }`;

const moteVertex = (kind: number) => `
  #define MOTE ${kind}
  uniform float t, size, seed0;
  attribute vec4 seed;
  varying vec2 v; varying float life, pool; varying vec4 own; varying vec3 lit;
  mat3 turn(vec3 a) {
    vec3 s = sin(a), c = cos(a);
    return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y);
  }
  void main() {
    v = position.xy; own = seed; life = 1.; pool = 0.; lit = vec3(1.);
    if (seed.x < 0.) {
      // The pool of light on the ground: soft, no edge.
      pool = 1.;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x*.82, .032, -position.y*.82, 1.);
      return;
    }
    float s = length(modelMatrix[1].xyz), a = seed.x * 6.2832, big = size;
    vec3 q; vec3 local = position;
  #if MOTE == 3
    // Petals go around in a loose spiral, up on one side and down on the other.
    float go = t*(.42 + .16*seed.y) + a*3.;
    float r = .64 + .24*seed.z + .05*sin(t*.9 + a*5.);
    float y = fract(seed.w + t*.045*(.6+seed.y));
    q = vec3(cos(go)*r, .10 + 1.75*y + .07*sin(t*1.7 + a*4.), sin(go)*r);
    life = smoothstep(0., .08, y)*smoothstep(1., .9, y);
    big *= (.72 + .5*seed.y) * life;
    local = turn(vec3(t*(1.1+seed.y) + a*7., a*3. + t*.7, t*(.8+seed.z) + a)) * position;
    vec3 n = normalize(turn(vec3(t*(1.1+seed.y) + a*7., a*3. + t*.7, t*(.8+seed.z) + a)) * vec3(-position.x*.8, -position.y*.5, 1.));
    lit = vec3(.80 + .24*abs(n.y) + .10*n.x);
  #elif MOTE == 4
    // Fireflies wander, stop, and light up when they like.
    float w = t*.33;
    q = vec3(cos(a*3. + w*(.5+seed.y))*(.62+.28*seed.z), .22 + 1.62*seed.w + .13*sin(w*3.1 + a*6.), sin(a*3. + w*(.5+seed.y))*(.62+.28*seed.z));
    q += .07*vec3(sin(t*1.3+a*9.), sin(t*1.7+a*4.), cos(t*1.1+a*7.));
    float beat = sin(t*(1.1+seed.y*.9) + a*11.);
    life = .12 + .88*smoothstep(-.75, -.1, beat);
    big *= .62 + .5*seed.z;
  #elif MOTE == 5
    // Fox fires keep their place in an arc behind the shoulders, like tails.
    float k = seed.x*7./6.*2. - 1.;
    float b = k*1.95;
    q = vec3(sin(b)*.80, 1.05 + cos(b)*.84 + .045*sin(t*1.6 + a*3.), -.34 + .06*sin(t*1.1 + a*2.));
    big *= 1. - .20*abs(k);
  #elif MOTE == 2
    // Drops go up along the streams.
    float y = fract(seed.y + t*(.16+.12*seed.z));
    float go = a*2. + y*2.4;
    q = vec3(cos(go), 0., sin(go))*(.62+.22*seed.w); q.y = .12 + 1.9*y;
    life = smoothstep(0., .12, y)*smoothstep(1., .75, y);
    big *= (.5 + .8*seed.z)*life;
  #else
    // Embers and sparks rise and go out.
    float y = fract(seed.y + t*(.20+.22*seed.z));
    float go = a*3. + sin(t*.8+a)*.4;
    q = vec3(cos(go), 0., sin(go))*(.50+.30*seed.w); q.y = .10 + 2.15*y;
    q.x += .08*sin(t*2.3 + a*5.);
    life = smoothstep(0., .1, y)*(1.-y);
    big *= (.5+.8*seed.w)*(.35+.65*life);
  #endif
    vec4 e = modelViewMatrix * vec4(q, 1.);
    vec4 mid = modelViewMatrix * vec4(0., q.y, 0., 1.);
    // In front of the body a mote goes out: whoever wears it must be seen. The fox fires never cross it.
  #if MOTE != 5
    float near = smoothstep(.05, .45, (e.z-mid.z)/s) * smoothstep(.62, .38, abs(e.x-mid.x)/s);
    life *= 1. - near*(q.y > .7 ? .96 : .7);
  #endif
  #if MOTE == 3
    e.xyz += mat3(modelViewMatrix) * local * big;
    big = 1.;
    if (life < .06) e = vec4(0., 0., 1e4, 1.);
  #else
    e.xyz += local * big * s;
  #endif
    gl_Position = projectionMatrix * e;
  }`;
const moteFragment = (kind: number) => `
  #define MOTE ${kind}
  uniform float t, breath; uniform vec3 shadow, silk, light;
  varying vec2 v; varying float life, pool; varying vec4 own; varying vec3 lit;
  ${NOISE}
  void main() {
    vec4 c;
    float r = length(v);
    if (pool > .5) {
      float k = pow(max(0., 1.-r), 1.7)*(.34 + .10*breath);
      c = vec4(silk*k, k*.55);
    } else {
  #if MOTE == 0
      // A spark with four points.
      vec2 q = abs(v);
      float star = max(0., 1. - pow(q.x, .52) - pow(q.y, .52));
      float k = clamp(star*4., 0., 1.);
      float g = pow(max(0., 1.-r), 2.5)*.5;
      c = vec4(mix(silk, light, k)*(k+g), k + g*.3) * min(1., life*2.);
  #elif MOTE == 1
      float k = smoothstep(.62, .40, r), g = pow(max(0., 1.-r), 2.)*.45;
      c = vec4(mix(silk, light, smoothstep(.45, .1, r))*(k+g), k+g*.3) * min(1., life*2.2);
  #elif MOTE == 2
      // A drop: dark rim, a light on it.
      float k = smoothstep(.80, .70, r);
      vec3 col = mix(silk, shadow, smoothstep(.35, .78, r)*.8);
      col = mix(col, light, smoothstep(.30, .12, length(v-vec2(-.24, .28))) + .6*smoothstep(.12, .0, abs(length(v-vec2(.05,-.05))-.52))*step(v.y, -.1));
      c = vec4(col*k, k) * min(1., life*1.6);
  #elif MOTE == 3
      // A petal: white at the tip, pink at the root, a fold down the middle.
      float y = v.y*.5+.5;
      vec3 col = mix(shadow, mix(silk, light, smoothstep(.30, .95, y)), smoothstep(-.05, .42, y));
      col *= 1. - .10*smoothstep(.09, .0, abs(v.x))*(1.-y*.6);
      col *= 1. - .05*smoothstep(.4, 1., sin(abs(v.x)*26. + y*3.));
      c = vec4(col*lit, 1.) * smoothstep(.05, .35, life);
  #elif MOTE == 4
      float core = smoothstep(.20, .10, r), k = pow(max(0., 1.-r), 2.6);
      vec3 col = mix(silk, light, smoothstep(.36, .06, r)*smoothstep(.2, .9, life));
      // The insect itself: a small dark body above its light.
      float bug = smoothstep(.095, .070, length((v-vec2(0., .17))*vec2(1.5, 1.)));
      c = vec4(col*(k*.85+core)*life, (k*.45+core)*life);
      c = mix(c, vec4(.10, .12, .05, 1.)*.9, bug*.85*smoothstep(.03, .12, life));
  #else
      // A flame of the foxes: a drop with two ears at the top, white inside, and two closed eyes.
      float id = own.x*17.;
      vec2 q = v; q.y += .18;
      q.x += .10*sin(q.y*3.4 - t*3.6 + id)*smoothstep(-.4, 1., q.y);
      float drop = length(q/vec2(1., 1.)) - .46;
      float tip = max(abs(q.x)*1.25 + (q.y-.98)*.62, -q.y);
      float ears = min(max(abs(q.x-.27)*1.7 + (q.y-.70)*.72, -(q.y-.1)), max(abs(q.x+.27)*1.7 + (q.y-.70)*.72, -(q.y-.1)));
      float d = min(min(drop, tip), ears);
      d += (n2(vec2(v.x*4. + id, v.y*2.6 - t*2.6))-.5)*.16*smoothstep(-.2, .9, v.y);
      float o = smoothstep(.02, -.02, d);
      float i = smoothstep(-.10, -.17, d), j = smoothstep(-.21, -.30, d);
      vec3 col = mix(shadow, silk, smoothstep(.0, -.08, d));
      col = mix(col, mix(silk, light, .72), i);
      col = mix(col, light, j);
      vec2 e = vec2(abs(q.x)-.155, q.y+.02);
      float eye = smoothstep(.034, .016, abs(e.y + e.x*e.x*7. - .03))*step(abs(e.x), .085);
      col = mix(col, shadow*.8, eye);
      float g = exp(-max(d, 0.)*6.)*.42*(1.-o)*smoothstep(1., .75, max(abs(v.x), abs(v.y)));
      c = vec4(col*o*.96 + silk*g, o*.96 + g*.35) * life;
  #endif
    }
    if (c.a + c.r + c.g + c.b < .008) discard;
    gl_FragColor = vec4(c.rgb/max(c.a, .001), c.a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= c.a;
  }`;

const waterVertex = `
  uniform float t; varying vec2 w; varying vec3 n, e; varying float near;
  void main() {
    w = uv;
    vec3 q = position;
    q.y += .035*sin(uv.x*11. - t*2.2);
    q.xz *= 1. + .03*sin(uv.x*8. - t*1.7);
    vec4 at = modelViewMatrix * vec4(q, 1.);
    vec4 mid = modelViewMatrix * vec4(0., q.y, 0., 1.);
    float s = length(modelMatrix[1].xyz);
    near = smoothstep(.0, .30, (at.z-mid.z)/s) * smoothstep(.60, .42, abs(at.x-mid.x)/s);
    n = normalize(normalMatrix*normal); e = normalize(-at.xyz);
    gl_Position = projectionMatrix * at;
  }`;
const waterFragment = `
  uniform float t; uniform vec3 shadow, silk, light; varying vec2 w; varying vec3 n, e; varying float near;
  ${NOISE}
  void main() {
    float along = fract(w.x/3.)*3.;
    float id = floor(w.x/3.); along = w.x - id*3.;
    float face = abs(dot(normalize(n), normalize(e)));
    float flow = n2(vec2(along*13. - t*2.4, w.y*6. + id*4.));
    float band = smoothstep(.52, .60, flow) - smoothstep(.66, .74, flow);
    float foam = smoothstep(.60, .80, n2(vec2(along*24. - t*2.0, w.y*9.)) + smoothstep(.72, 1., along)*.5 - .12);
    vec3 col = mix(shadow, silk, .30 + .55*face);
    col = mix(col, light, clamp(band*.65 + foam*.9 + pow(1.-face, 2.5)*.75, 0., 1.));
    float ends = smoothstep(0., .14, along)*smoothstep(1., .90, along);
    float k = (.62 + .30*foam + .2*band)*ends*(1.-near*.94);
    if (k < .02) discard;
    gl_FragColor = vec4(col, k);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= k;
  }`;

function useLights(id: string, { palette, veil, motes, water }: AuraDesign, seed: number) {
  const made = useMemo(() => {
    const make = (vertexShader: string, fragmentShader: string, more: Record<string, THREE.IUniform> = {}) => new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, seed: { value: seed }, shadow: { value: new THREE.Color(palette.shadow) }, silk: { value: new THREE.Color(palette.silk) }, light: { value: new THREE.Color(palette.light) }, ...more },
      vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    });
    return {
      veil: veil ? make(veilVertex, veilFragment(veil)) : null,
      motes: make(moteVertex(motes.kind), moteFragment(motes.kind), { size: { value: motes.size }, breath: { value: 0 } }),
      water: water ? make(waterVertex, waterFragment) : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => () => void Object.values(made).forEach((m) => m?.dispose()), [made]);
  return made;
}

function AuraModel({ id, aura, still, over }: { id: string; aura: AuraDesign; still: boolean; over?: AuraDesign }) {
  const root = useRef<THREE.Group>(null);
  const carried = useRef<THREE.Mesh>(null);
  const seed = useMemo(() => Math.random(), []);
  const m = useLights(id, aura, seed);
  const solid = over?.solid ? null : auraSolid(id);
  useFrame((state) => {
    if (root.current && !onStage(state, root.current, 2.4)) return;
    const t = still ? 2.4 : state.clock.elapsedTime + seed * 40;
    for (const material of [m.veil, m.motes, m.water]) if (material) material.uniforms.t!.value = t;
    m.motes.uniforms.breath!.value = Math.sin(t * 1.6);
    if (carried.current) carried.current.position.y = Math.sin(t * 1.3) * 0.022;
  });
  return (
    <group name={id} ref={root}>
      {m.veil && !over?.veil && <mesh name="aura-veil" geometry={auraSheet()} material={m.veil} renderOrder={1} frustumCulled={false} dispose={null} raycast={() => null} />}
      {solid && <mesh name="aura-solid" ref={carried} geometry={solid} material={paintMaterial()} dispose={null} raycast={() => null} />}
      {m.water && !over?.veil && <mesh name="aura-water" geometry={auraStreams()} material={m.water} renderOrder={2} dispose={null} raycast={() => null} />}
      <mesh name="aura-motes" geometry={auraMotes(id)} material={m.motes} renderOrder={3} dispose={null} raycast={() => null} />
    </group>
  );
}

/** `over`: the aura it is combined with. Two sheets or two wheels would hide each other: the first one keeps its place, what the second has of its own joins it. */
export function EnergyAura({ id, still, over }: { id: string; still: boolean; over?: string | null }) {
  const aura = spiritAura(id);
  return aura ? <AuraModel key={id} id={id} aura={aura} still={still} over={spiritAura(over)} /> : null;
}
