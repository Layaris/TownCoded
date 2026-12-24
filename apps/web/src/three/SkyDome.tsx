import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SkyLight } from './skyLight';
import { noiseTexture } from './townLight';
import { seeded } from './voxel';

const vertexShader = `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 at = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.);
    gl_Position = at.xyww;
  }
`;
const fragmentShader = `
  uniform vec3 zenith, high, horizon, low, glow, moonAt, sunAt;
  uniform float lean, moon, glowPower, cover, drift, dark, dusk, north, moonSize; uniform sampler2D grain;
  uniform vec3 bolt, shotAt, shotFrom; uniform float shot;
  varying vec3 direction;
  float jag(float y) { return texture2D(grain, vec2(y * .55, bolt.y)).r * .42 + texture2D(grain, vec2(y * 1.15, bolt.y + .3)).g * .085 + texture2D(grain, vec2(y * 5.1, bolt.y + .6)).b * .025; }
  void main() {
    vec3 d = normalize(direction);
    // Looking down on the island the whole view is under the horizon: the sky leans with the eye.
    float up = asin(clamp(d.y, -1., 1.)) + lean;
    // How far from the top of the sky: what is drawn on its ceiling has no knot there.
    float fromTop = acos(clamp(d.y, -1., 1.));
    vec3 color = mix(low, horizon, smoothstep(-.42, -.04, up));
    color = mix(color, high, smoothstep(-.03, .34, up));
    color = mix(color, zenith, smoothstep(.22, 1.05, up));
    if (cover > .01) {
      // A ceiling of clouds, closer together towards the edge of the sky; it moves slowly.
      vec2 q = normalize(d.xz + 1e-4) * min(1., fromTop * .8) / (max(up, 0.) * 1.15 + .30);
      float heavy = texture2D(grain, q * .13 + vec2(drift, drift * .4)).r * .62 + texture2D(grain, q * .36 - vec2(drift * .7, 0.)).r * .26 + texture2D(grain, q * .8).g * .12;
      float veil = cover * smoothstep(-.02, .22, up);
      color *= 1. + veil * mix(-.34, .46, smoothstep(.34, .64, heavy));
    }
    if (bolt.z > .01) {
      // A bolt comes down crooked, with a branch that leaves it halfway, and the clouds around it light up.
      float side = atan(d.x, d.z) - bolt.x; side -= 6.28318 * floor(side / 6.28318 + .5);
      side *= max(.2, cos(clamp(up, 0., 1.5)));
      float way = jag(up) - .24, off = abs(side - way);
      float fork = abs(side - way - (.62 - up) * .55 * (bolt.y > .5 ? 1. : -1.) - (texture2D(grain, vec2(up * 2.3, bolt.y + .8)).g - .5) * .10);
      float tall = smoothstep(-.06, .02, up) * (1. - smoothstep(.75, 1.05, up));
      float branch = smoothstep(.24, .30, up) * (1. - smoothstep(.60, .62, up));
      float thread = exp(-off * 420.) * 1.6 + exp(-off * 60.) * .34 + (exp(-fork * 620.) + exp(-fork * 90.) * .18) * branch * .8;
      color += bolt.z * (tall * thread * vec3(.86, .90, 1.) + vec3(.30, .34, .48) * exp(-off * 3.2) * smoothstep(-.1, .5, up) * .75);
    }
    float near = max(0., dot(d, sunAt));
    color += glow * glowPower * (.34 * pow(near, 5.) + .5 * pow(near, 40.));
    // The light of a low sun runs along the edge of the sky, and its disc is seen.
    color += glow * dusk * .20 * exp(-abs(up - .06) * 5.) * near * near;
    float sun = distance(d, sunAt);
    color += dusk * glow * .34 * exp(-sun * 8.);
    // By day it is too bright to have a colour: white, with a soft rim and a wide halo. Going down it turns to gold and its edge is seen.
    float gold = smoothstep(.12, .62, dusk), shining = glowPower > .01 ? 1. - min(1., cover * 1.6) : 0.;
    color += shining * (1. - dark) * (1. - gold) * vec3(1., .95, .84) * (.62 * exp(-max(0., sun - .03) * 26.) + .16 * exp(-sun * 6.));
    color = mix(color, mix(vec3(1., 1., .97), max(color, mix(vec3(1., .74, .40), vec3(1., .93, .70), smoothstep(.045, .0, sun))), gold), shining * (1. - dark) * (1. - smoothstep(mix(.026, .037, gold), .041, sun)));
    float clear = 1. - min(1., cover * 2.2);
    if (clear * (1. - dark) > .01) {
      // Veils of ice very high up, combed by the wind: long along one way, torn across it.
      vec2 q = mat2(.88, .47, -.47, .88) * (normalize(d.xz + 1e-4) * fromTop * 1.15 / (clamp(up, 0., 1.6) + .50));
      q += (texture2D(grain, q * .11 + 3.1).rg - .5) * vec2(.08, .12);
      // Hairs dragged by the wind: noise pulled long, finer and finer, each layer bent a little by the one before.
      float soft = texture2D(grain, vec2(q.x * .19 + drift, q.y * .62)).r;
      vec2 comb = q + vec2(0., (soft - .5) * .10);
      float hair = soft * .34 + texture2D(grain, vec2(comb.x * .16 + drift + .37, comb.y * 1.25 + .2)).g * .30;
      comb.y += (hair - .32) * .045;
      hair += texture2D(grain, vec2(comb.x * .27 + drift + .71, comb.y * 2.4)).b * .23 + texture2D(grain, vec2(comb.x * .62 + drift, comb.y * 4.4 + .5)).g * .12;
      float patches = smoothstep(.44, .70, texture2D(grain, q * .17 + vec2(drift * .5, .7)).r * .68 + texture2D(grain, q * .52 + drift).r * .32);
      float ice = patches * smoothstep(.40, .74, hair + (patches - .5) * .14) * smoothstep(.16, .58, up) * clear * (1. - dark) * 1.5;
      color = mix(color, mix(vec3(1.), glow, .30 + .45 * dusk) * mix(1., .96, dusk), ice * .36);
    }
    if (clear > .01 && up > -.03 && up < .36) {
      // Far away, great clouds of fair weather stand on the edge of the sky: flat at the foot, heads lit by the sun.
      vec2 round = normalize(d.xz + 1e-4);
      float mass = texture2D(grain, round * .40 + vec2(.31 + drift * .25, .62)).r, heads = texture2D(grain, round * .92 + vec2(drift * .4, .17)).r;
      // Higher up is further from the middle of the picture: the curls are as tall as they are wide.
      vec2 puff = round * (1. + up);
      float curls = texture2D(grain, puff * 1.15 + drift * .3).g * .50 + texture2D(grain, puff * 2.3 + .4).g * .32 + texture2D(grain, puff * 4.4).g * .18;
      float under = texture2D(grain, puff * 1.15 + drift * .3 - round * .035).g * .60 + texture2D(grain, puff * 2.3 + .4 - round * .035).g * .40;
      float top = .25 * smoothstep(.40, .72, mass) + .16 * (heads - .5);
      float body = smoothstep(-.004, .030, top - up + (curls - .5) * .16) * smoothstep(-.012, .045, up + (curls - .5) * .03) * smoothstep(.02, .07, top);
      float lit = smoothstep(.10, 1., up / max(.05, top) * .55 + (curls - under) * 2. + .28 + .3 * near);
      vec3 pale = mix(mix(vec3(1.), glow, .22 + .5 * dusk), high * 2.1, dark), deep = mix(mix(mix(high, horizon, .7 - .45 * dusk), vec3(1.), .10 * (1. - dusk)), high * 1.15, dark);
      color = mix(color, mix(deep, pale, lit), body * clear * mix(.80, .42, dark) * smoothstep(-.01, .10, up));
    }
    if (clear * dark > .01) {
      // The river of heaven: a pale band across the night, with dark clouds of dust in the middle.
      vec3 pole = normalize(vec3(.52, .60, -.61));
      float off = dot(d, pole);
      vec3 along = normalize(cross(pole, vec3(0., 0., 1.)));
      // Around the sky as around a ring, so it has no seam.
      vec2 ringed = normalize(vec2(dot(d, along), dot(d, cross(pole, along))) + 1e-4);
      vec2 q = ringed * .36 * exp(off);
      float dust = texture2D(grain, q * 1.1 + .2).r * .42 + texture2D(grain, q * 3.1).r * .27 + texture2D(grain, q * 6.7 + .4).g * .19 + texture2D(grain, q * 14. + .1).g * .12;
      float bed = exp(-off * off * 38.), river = bed * (.22 + 1.25 * smoothstep(.36, .68, dust));
      // Clouds of dust run along the middle and fork.
      float lane = off + (texture2D(grain, q * 2.3 + .6).r - .5) * .26;
      river *= 1. - .72 * exp(-lane * lane * 330.) * smoothstep(.30, .56, texture2D(grain, q * 1.7 + .8).g);
      vec3 cloudy = mix(mix(vec3(.05, .09, .26), vec3(.20, .20, .42), smoothstep(.34, .54, dust)), vec3(.46, .36, .40), smoothstep(.54, .74, dust));
      color += dark * clear * river * cloudy * .60;
      // Its smallest stars, too many to be counted.
      vec3 cell = d * 190.; vec3 home = floor(cell);
      float luck = fract(sin(dot(home, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      vec3 spot = fract(cell) - .5 - (vec3(fract(luck * 71.), fract(luck * 353.), fract(luck * 911.)) - .5) * .5;
      float grainy = step(1. - .022 - .16 * river, luck) * smoothstep(.20, .04, length(spot));
      color += dark * clear * grainy * mix(vec3(.62, .72, 1.), vec3(1., .88, .74), fract(luck * 517.)) * (.25 + .55 * fract(luck * 131.));
    }
    if (north > .01) {
      // Northern lights of winter: two curtains, sharp at the foot and combed upwards. Around a circle, so there is no seam.
      vec2 round = normalize(d.xz + 1e-4);
      for (float k = 0.; k < 2.; k++) {
        float fold = texture2D(grain, round * (.17 + k * .06) + vec2(drift * 1.1, k * .37)).r;
        float foot = .20 + k * .17 + (fold - .5) * .75 + (texture2D(grain, round * (.41 + k * .1) + vec2(k * .7, drift * 1.6)).g - .5) * .20, over = up - foot;
        float rays = texture2D(grain, round * (.62 + k * .2) + vec2(fold * .5 + drift * 3., k * .6)).g * .6 + texture2D(grain, round * 1.9 + fold * .8).b * .4;
        float lit = smoothstep(-.015, .05, over) * exp(-max(0., over) * (5.2 - 2.4 * rays)) * smoothstep(.30, .68, rays) * smoothstep(.40, .60, texture2D(grain, round * .11 + vec2(k * .43 + .1, drift * .8)).r + .06);
        color += north * lit * mix(vec3(.10, .62, .42), vec3(.34, .22, .66), smoothstep(.04, .42, over)) * (.52 - .16 * k);
      }
    }
    if (shot > .01) {
      // A falling star: a head and the thread it leaves.
      vec3 run = shotAt - shotFrom; float along = clamp(dot(d - shotFrom, run) / dot(run, run), 0., 1.);
      float off = distance(d, shotFrom + run * along);
      color += shot * vec3(.80, .88, 1.) * (exp(-off * 900.) * along * along + exp(-distance(d, shotAt) * 300.) * .9);
    }
    if (moon > .01) {
      float away = distance(d, moonAt) / moonSize;
      float disc = 1. - smoothstep(.0372, .0390, away);
      // The face it always shows: grey seas with torn shores, bright craters with their rays, a rim a little darker.
      vec3 east = normalize(cross(vec3(0., 1., 0.), moonAt)); vec3 tall = cross(moonAt, east);
      vec2 q = vec2(dot(d, east), dot(d, tall)) / (.038 * moonSize), bent = q * (1. + .22 * dot(q, q));
      vec3 broad = texture2D(grain, bent * .085 + .31).rgb, fine = texture2D(grain, bent * .27 + .7).rgb;
      float seas = smoothstep(.43, .55, broad.r * .64 + fine.r * .36 + .10 * dot(q, vec2(-.5, .45)));
      float pits = (texture2D(grain, bent * .62).g - .5) * .30 + (fine.b - .5) * .10;
      float tycho = distance(q, vec2(.10, -.62)), rays = exp(-tycho * 9.) * .5 + smoothstep(.55, .75, texture2D(grain, vec2(atan(q.x - .10, q.y + .62) * .55, .3)).g) * exp(-tycho * 1.8) * .16;
      vec3 face = mix(vec3(.98, .945, .85), vec3(.56, .59, .69), seas * .80) * (1. + pits) + rays * .22;
      face *= mix(.70, 1.02, sqrt(max(0., 1. - dot(q, q) * .94)));
      color += moon * vec3(.50, .58, .88) * (.42 * exp(-away * 13.) + .20 * exp(-away * 4.));
      color = mix(color, face, disc * moon);
    }
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
    // A little grain hides the steps of a wide gradient.
    gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 220.;
  }
`;

const COLORS = ['zenith', 'high', 'horizon', 'low'] as const;
const looking = new THREE.Vector3();
/** The bolt of the storm: where it is, which one, how bright. `Atmosphere` strikes, the sky draws it. */
export const skyBolt = new THREE.Vector3();
/** Strikes in front of who is looking, a little to one side. */
export function strike(camera: THREE.Camera) {
  camera.getWorldDirection(looking);
  skyBolt.set(Math.atan2(looking.x, looking.z) + (Math.random() - .5) * .9, Math.random(), 1);
}
const NEXT_STAR = 11;

/** The whole sky in one mesh: gradient, glow of the sun, moon. `night`: 0 day, 1 night. */
export function SkyDome({ light, night, still, moonless = false, winter = false, moonTurn = MOON_TURN, moonSize = 1 }: {
  light: SkyLight; night: number; still: boolean; moonless?: boolean; winter?: boolean; /** Where the moon stands and how large, on a stage that looks elsewhere. */ moonTurn?: number; moonSize?: number;
}) {
  const star = useRef({ wait: 4, life: 0, turn: 0, up: 0, way: 1 });
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      zenith: { value: light.zenith.clone() }, high: { value: light.high.clone() }, horizon: { value: light.horizon.clone() }, low: { value: light.low.clone() },
      glow: { value: light.key.clone() }, glowPower: { value: 0 }, sunAt: { value: new THREE.Vector3(0, 1, 0) },
      moonAt: { value: new THREE.Vector3(0, 1, 0) }, moon: { value: 0 }, moonSize: { value: moonSize }, cover: { value: light.cover }, drift: { value: 0 }, dark: { value: night }, dusk: { value: 0 }, grain: { value: noiseTexture() }, lean: { value: 0 },
      north: { value: 0 }, bolt: { value: skyBolt }, shot: { value: 0 }, shotAt: { value: new THREE.Vector3(0, 1, 0) }, shotFrom: { value: new THREE.Vector3(0, 1, .1) },
    },
    // The first frame starts from the right colours; later ones are blended below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera }, dt) => {
    const u = material.uniforms;
    const blend = still ? 1 : 1 - Math.exp(-3 * dt);
    for (const name of COLORS) (u[name]!.value as THREE.Color).lerp(light[name], blend);
    (u.glow!.value as THREE.Color).lerp(light.key, blend);
    u.cover!.value += (light.cover - u.cover!.value) * blend;
    if (!still) u.drift!.value = (u.drift!.value + Math.min(dt, .1) * .0022) % 10;
    camera.getWorldDirection(looking);
    const down = Math.max(0, -Math.asin(THREE.MathUtils.clamp(looking.y, -1, 1)));
    u.lean!.value = down * .92;
    const low = 1 - THREE.MathUtils.smoothstep(light.keyAt.y / light.keyAt.length(), .2, .8);
    u.dark!.value = moonless ? 0 : THREE.MathUtils.smoothstep(night, .55, .95);
    u.dusk!.value = low * (1 - night) * (1 - light.cover);
    u.glowPower!.value = (1 - night) * (1 - light.cover) * (.22 + .5 * low);
    const starry = u.dark!.value * (1 - Math.min(1, light.cover * 2.2));
    u.north!.value = winter ? starry : 0;
    const s = star.current;
    if (still || starry < .5) u.shot!.value = 0;
    else if (s.life > 0) {
      s.life -= Math.min(dt, .1) / .95;
      const gone = 1 - Math.max(0, s.life);
      fall(u.shotAt!.value as THREE.Vector3, s, gone, down);
      fall(u.shotFrom!.value as THREE.Vector3, s, Math.max(-.02, gone - .42 * Math.sin(Math.PI * Math.min(1, gone + .12))), down);
      u.shot!.value = Math.max(0, Math.sin(Math.PI * gone)) * .9;
    } else {
      u.shot!.value = 0;
      s.wait -= dt;
      if (s.wait <= 0) Object.assign(s, { wait: NEXT_STAR * (.6 + Math.random()), life: 1, turn: Math.atan2(looking.x, looking.z) + (Math.random() - .5) * .8, up: .42 + Math.random() * .3, way: Math.random() < .5 ? -1 : 1 });
    }
    // From above, sun and moon come down with the view so they still show over the island.
    place(u.sunAt!.value as THREE.Vector3, Math.atan2(light.keyAt.x, light.keyAt.z), Math.asin(light.keyAt.y / light.keyAt.length()), down, camera);
    place(u.moonAt!.value as THREE.Vector3, moonTurn, .42, down, camera);
    u.moon!.value = moonless ? 0 : THREE.MathUtils.smoothstep(night, .72, .95) * (1 - Math.min(1, light.cover * 1.5));
  });
  return <mesh name="Cielo" renderOrder={-100} frustumCulled={false} raycast={() => {}} material={material}>
    <sphereGeometry args={[1, 32, 20]} />
  </mesh>;
}

/** Where a falling star is, `k` from 0 to 1 of its way. */
function fall(out: THREE.Vector3, s: { turn: number; up: number; way: number }, k: number, down: number) {
  const turn = s.turn + s.way * (k - .5) * .42, up = s.up - k * .20 - down * .92;
  out.set(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
}

/** Behind the island and a little to the right, as the island is first seen. */
const MOON_TURN = Math.atan2(28, 43) + Math.PI - .26;
function place(out: THREE.Vector3, turn: number, height: number, down: number, camera: THREE.Camera) {
  const lens = camera as THREE.PerspectiveCamera;
  const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(lens.fov ?? 38) / 2) / (lens.zoom || 1));
  const up = Math.min(height, Math.max(-1.2, -down + half * .72 + (1 - THREE.MathUtils.smoothstep(down, 0, .3)) * 1.2));
  out.set(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
}

// ---------------------------------------------------------------------------
// Clouds with a body: four of them sculpted once in a picture, light from two sides, placed as one instanced mesh.

const W = 288, H = 168, FINE = W / 192;
/** Twice the mean of the neighbours, along and across. */
function blurred(from: Float32Array, reach: number): Float32Array {
  let a = from;
  for (const [step, many, lines, jump] of [[1, W, H, W], [W, H, W, 1], [1, W, H, W], [W, H, W, 1]] as const) {
    const b = new Float32Array(a.length);
    for (let line = 0; line < lines; line++) for (let i = 0; i < many; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += a[line * jump + Math.min(many - 1, Math.max(0, i + k)) * step]!;
      b[line * jump + i * step] = sum / (reach * 2 + 1);
    }
    a = b;
  }
  return a;
}
/**
 * Red: lit from the left. Green: lit from the right. Blue: how thick. Alpha: how far inside the cloud we are, a slope so gentle that
 * no step shows when one point of the picture covers forty pixels of a night sky: the shader finds the edge and tears it into wisps.
 */
function cloudAtlas(): THREE.DataTexture {
  const data = new Uint8Array(W * 2 * H * 2 * 4);
  for (let variant = 0; variant < 4; variant++) {
    const random = seeded(`cloud-${variant}`);
    const grid = Float32Array.from({ length: 64 * 64 }, random);
    const value = (x: number, y: number) => {
      const i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j;
      const u = s * s * (3 - 2 * s), v = t * t * (3 - 2 * t);
      const at = (a: number, b: number) => grid[(b & 63) * 64 + (a & 63)]!;
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    const rough = (x: number, y: number) => value(x, y) * .55 + value(x * 2.1 + 9, y * 2.1) * .28 + value(x * 4.3, y * 4.3 + 5) * .17 - .5;
    const puffs = Array.from({ length: 15 }, (_, i) => {
      const k = (i + .5) / 15 * 2 - 1;
      const tall = Math.max(.12, 1 - k * k * 1.05) * (.62 + random() * .5);
      const r = (.15 + random() * .11) * (.62 + .5 * (1 - Math.abs(k)));
      return { x: k * .76 + (random() - .5) * .1, y: -.3 + tall * .50 * random() + (i % 3 === 0 ? tall * .22 : 0), r };
    });
    // Little heads grow on the back of the big ones, as on a cloud of summer.
    for (let i = 0; i < 46; i++) {
      const on = puffs[Math.floor(random() * 15)]!, turn = Math.PI * (.02 + .96 * random()), r = on.r * (.26 + random() * .28);
      puffs.push({ x: on.x + Math.cos(turn) * on.r * .86, y: on.y + Math.sin(turn) * on.r * .80, r });
    }
    const height = new Float32Array(W * H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const x = (px / W * 2 - 1) * (W / H) * .72, y = (py / H * 2 - 1) * .86 + .08;
      const wx = x + rough(px / FINE * .075, py / FINE * .075) * .12, wy = y + rough(px / FINE * .075 + 31, py / FINE * .075 + 17) * .10;
      let h = 0;
      for (const p of puffs) {
        const d = ((wx - p.x) ** 2 + ((wy - p.y) * (wy < p.y ? 1.5 : 1)) ** 2) / (p.r * p.r);
        if (d < 1) { const lobe = Math.sqrt(1 - d) * p.r * 2.1; h = Math.max(h, lobe) + Math.min(h, lobe) * .16; }
      }
      height[py * W + px] = h;
    }
    const near = blurred(height, 4), far = blurred(height, 13), soft = near.map((v, i) => v * .42 + far[i]! * .58), round = blurred(height, 3);
    const at = (x: number, y: number) => round[THREE.MathUtils.clamp(y, 0, H - 1) * W + THREE.MathUtils.clamp(x, 0, W - 1)]!;
    const ox = (variant % 2) * W, oy = (variant >> 1) * H;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const h = at(px, py);
      const nx = (at(px - 2, py) - at(px + 2, py)) * 11 * FINE, ny = (at(px, py - 2) - at(px, py + 2)) * 11 * FINE;
      const n = 1 / Math.hypot(nx, ny, 1);
      const base = THREE.MathUtils.smoothstep(py / H, .06, .62);
      const lit = (side: number) => THREE.MathUtils.clamp(.30 + .62 * ((side * nx * .52 + ny * .70 + .48) * n) * (.55 + .45 * base) + .16 * base, 0, 1);
      const k = ((oy + py) * W * 2 + ox + px) * 4;
      const border = Math.min(1, px / 14 / FINE, (W - 1 - px) / 14 / FINE, py / 12 / FINE, (H - 1 - py) / 12 / FINE);
      data[k] = 255 * lit(-1);
      data[k + 1] = 255 * lit(1);
      data[k + 2] = 255 * Math.min(1, h * 2.2);
      data[k + 3] = 255 * Math.min(1, soft[py * W + px]! * (1.5 + 1.3 * base)) * border;
    }
  }
  const atlas = new THREE.DataTexture(data, W * 2, H * 2);
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}
let atlas: THREE.DataTexture | undefined;

const cloudVertex = `
  attribute vec4 place;   // where it is, and how wide
  attribute vec4 manner;  // which of the four, mirrored, how it drifts, how solid
  uniform float clock;
  varying vec2 at; varying vec3 vCloud; varying float vMirror, vSolid, vDeep;
  void main() {
    vec2 cell = vec2(mod(manner.x, 2.), floor(manner.x / 2.));
    vec2 face = uv;
    if (manner.y < 0.) face.x = 1. - face.x;
    at = (cell + face) * .5;
    vMirror = manner.y;
    float phase = clock * manner.z + place.x + place.z;
    vec3 center = place.xyz + vec3(sin(phase) * 4.6, sin(phase * .5) * .35, cos(phase) * 1.4);
    vec4 view = viewMatrix * modelMatrix * vec4(center, 1.);
    view.xy += position.xy * vec2(place.w, place.w * .58);
    vCloud = center;
    vDeep = -view.z;
    // A cloud never covers the eye: it fades when the camera goes near.
    vSolid = manner.w * smoothstep(place.w * .3, place.w * .85, -view.z);
    gl_Position = projectionMatrix * view;
  }
`;
const cloudFragment = `
  uniform sampler2D shapes, grain; uniform vec3 lit, shade, haze, sun; uniform float side, back, clock;
  varying vec2 at; varying vec3 vCloud; varying float vMirror, vSolid, vDeep;
  void main() {
    // Between two points of the picture the value turns gently, without the corners of plain blending.
    vec2 size = vec2(${W * 2}., ${H * 2}.), p = at * size + .5, i = floor(p), f = p - i;
    vec4 form = mix(texture2D(shapes, at), texture2D(shapes, (i + f * f * (3. - 2. * f) - .5) / size), .5);
    vec2 q = at * vec2(3.4, 2.) + vCloud.xz * .013;
    float wisp = texture2D(grain, q * .8 + clock * .0011).r * .5 + texture2D(grain, q * 1.9 - clock * .0017).g * .32 + texture2D(grain, q * 5.3).g * .18;
    // The heads stay full, the border comes apart in threads: finer and finer the thinner it gets.
    float thread = texture2D(grain, q * 4.1 + wisp * .35).r * .6 + texture2D(grain, q * 11.7).g * .4;
    float body = smoothstep(.10, .66, form.a + ((wisp - .5) * .74 + (thread - .5) * .52) * (1. - form.a) * smoothstep(0., .14, form.a));
    if (body < .004) discard;
    float across = side * vMirror;
    float light = mix(form.r, form.g, across * .5 + .5);
    vec3 color = mix(shade, lit, smoothstep(.12, .86, light + (wisp - .5) * .22));
    // Against the light the thin edges glow.
    color += sun * back * (1. - form.b) * .55;
    color = mix(color, haze, 1. - exp(-vDeep * .0042));
    gl_FragColor = vec4(color, body * vSolid);
    #include <colorspace_fragment>
  }
`;

/** Banks close under the island, then a sea of clouds further out and lower. */
function banks(seed: string, spread: number, many: number) {
  const random = seeded(`${seed}-clouds`);
  const list: { place: [number, number, number, number]; manner: [number, number, number, number]; near: number }[] = [];
  for (let i = 0; i < many; i++) {
    const ring = i / many;
    const near = ring < .4;
    const turn = i * 2.39996 + random() * .5;
    const away = near ? 22 + random() * 15 : 52 + random() * 90;
    const wide = near ? 13 + random() * 11 : 30 + random() * 34;
    const y = near ? -5 - random() * 13 : ring < .8 ? -26 - random() * 16 : -9 + random() * 21;
    const size = near ? 1 : Math.max(1, spread * .8);
    list.push({
      place: [Math.cos(turn) * away * (near ? spread : Math.max(1, spread * .8)), y * size, Math.sin(turn) * away * (near ? spread : Math.max(1, spread * .8)), wide * size],
      manner: [Math.floor(random() * 4), random() < .5 ? -1 : 1, .035 + random() * .05, near ? .86 : .92], near: away,
    });
  }
  return list;
}

const eye = new THREE.Vector3(), right = new THREE.Vector3();
export function CloudBanks({ seed, light, night, spread = 1, lite = false, still = false }: {
  seed: string; light: SkyLight; night: number; spread?: number; lite?: boolean; still?: boolean;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const model = useMemo(() => {
    atlas ??= cloudAtlas();
    const list = banks(seed, spread, lite ? 20 : 38);
    const plane = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(plane.index);
    geometry.setAttribute('position', plane.attributes.position!);
    geometry.setAttribute('uv', plane.attributes.uv!);
    const place = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
    const manner = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
    geometry.setAttribute('place', place);
    geometry.setAttribute('manner', manner);
    geometry.instanceCount = list.length;
    const material = new THREE.ShaderMaterial({
      vertexShader: cloudVertex, fragmentShader: cloudFragment, transparent: true, depthWrite: false,
      uniforms: {
        shapes: { value: atlas }, grain: { value: noiseTexture() }, clock: { value: 0 }, side: { value: 0 }, back: { value: 0 },
        lit: { value: light.cloud.clone() }, shade: { value: light.cloudShade.clone() }, haze: { value: light.horizon.clone() }, sun: { value: light.key.clone() },
      },
    });
    return { list, geometry, material, place, manner, sorted: Infinity };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, spread, lite]);
  useEffect(() => () => { model.geometry.dispose(); model.material.dispose(); }, [model]);
  useFrame(({ camera }, dt) => {
    const u = model.material.uniforms;
    if (!still) u.clock!.value += Math.min(dt, .1);
    const blend = still ? 1 : 1 - Math.exp(-3 * dt);
    (u.lit!.value as THREE.Color).lerp(light.cloud, blend);
    (u.shade!.value as THREE.Color).lerp(light.cloudShade, blend);
    (u.haze!.value as THREE.Color).lerp(light.low, blend);
    (u.sun!.value as THREE.Color).lerp(light.key, blend);
    // Which side of the clouds is lit depends on where the light is from here.
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    camera.getWorldDirection(eye);
    const reach = light.keyAt.length();
    u.side!.value = THREE.MathUtils.clamp(light.keyAt.dot(right) / reach * 1.4, -1, 1);
    u.back!.value = Math.max(0, light.keyAt.dot(eye) / reach + .25) * (1 - light.cover) * (night > .9 ? .16 : .6);
    // Far ones first, now and then: the order only changes when the camera goes around.
    model.sorted += dt;
    if (model.sorted < .7) return;
    model.sorted = 0;
    const { x, z } = camera.position;
    model.list.sort((a, b) => Math.hypot(b.place[0] - x, b.place[1] - camera.position.y, b.place[2] - z) - Math.hypot(a.place[0] - x, a.place[1] - camera.position.y, a.place[2] - z));
    model.list.forEach((cloud, i) => {
      model.place.setXYZW(i, ...cloud.place);
      model.manner.setXYZW(i, ...cloud.manner);
    });
    model.place.needsUpdate = model.manner.needsUpdate = true;
  });
  return <mesh ref={mesh} name="Nuvole in movimento" geometry={model.geometry} material={model.material} renderOrder={-50} frustumCulled={false} raycast={() => {}} dispose={null} />;
}
