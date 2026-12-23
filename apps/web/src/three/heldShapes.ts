import * as THREE from 'three';
import { GRIP, PALM } from './handShapes';
import { ball, blend, cord, rope, sheet, type Part, type V3 } from './gearShapes';
import type { Worn } from './masterShapes';
import { abyssBlade } from './pitMasks';
import { fan } from './Weapons';
import { blossom, gold, mix, moved, pad, paint, place, tassel } from './wornShapes';

/** What a spirit holds in the right hand, drawn in code around the palm: x outwards, y up, z ahead. Melted in the spirit like the hats. */
const TAU = Math.PI * 2, PI = Math.PI;
/** Glass: almost nothing in the middle, bright and coloured where it turns away, with two windows of light on it. */
function see(opacity: number, edge: string, glow: number) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity, roughness: 0.06, metalness: 0, emissive: edge, emissiveIntensity: glow, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 eye = normalize(vViewPosition);
      float turned = pow(1. - abs(dot(normal, eye)), 2.6);
      vec3 seen = reflect(-eye, normal);
      vec2 pane = abs(seen.xy - vec2(-.52, .58)) - vec2(.17, .20);
      float light = (1. - smoothstep(-.03, .03, max(pane.x, pane.y))) * step(.015, abs(seen.x + .52)) * step(0., seen.z);
      light = max(light * .85, .5 * (1. - smoothstep(.0, .14, distance(seen.xy, vec2(.62, -.55)))) * step(0., seen.z));
      outgoingLight += turned * mix(vec3(1.), diffuseColor.rgb, .45) * .75 + light;
      diffuseColor.a = clamp(diffuseColor.a + turned * .80 + light, 0., 1.);
      #include <opaque_fragment>`);
  };
  return material;
}
let clear: THREE.MeshStandardMaterial | undefined, sky: THREE.MeshStandardMaterial | undefined;
/** The bag of the goldfish and the ball of the spirits: made once, only if somebody holds them. */
const bagGlass = () => (clear ??= see(0.13, '#5fd0ff', 0.04)), orbGlass = () => (sky ??= see(0.07, '#4fb4ff', 0.10));
const MILK = new THREE.Color('#8fc8ff');
const lacquer = (g: THREE.BufferGeometry) => paint(g, '#241a22', 0.22, '#2a2030', 0.2);
const turned = (points: readonly (readonly [number, number])[], sides = 24) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides);

/** A fan for the summer: cherry paper on bamboo, flowers in bloom, a tassel. */
function paperFan(): Part[] {
  const flowers = [[-0.25, 0.40, 0.085], [-0.02, 0.47, 0.105], [0.23, 0.39, 0.075], [0.10, 0.31, 0.055], [-0.13, 0.29, 0.050]] as const;
  const parts = [...fan(false, true), ...[1, -1].flatMap((f) => flowers.flatMap(([x, z, r], i) => moved(blossom(r, i % 2, 3), [x, f * 0.022, z], [-f * PI / 2, 0, i], 1)))];
  return moved(parts, [0.015, -0.01, 0.06], [-PI / 2 + 0.50, 0, 0], 0.92).map((p) => ({ ...p, geometry: p.geometry.rotateZ(-0.80).rotateY(0.10) }));
}
/** A small paper lantern that hangs from a lacquered stick. */
function lantern(): Part[] {
  const parts: Part[] = [], T = 0.31, y0 = -0.50, z = 0.20;
  parts.push(lacquer(cord([[0, 0.02, -0.14], [0, 0.012, 0], [0, 0.03, 0.13], [0, 0.015, z]], 0.0165, 22, 10)), gold(ball([0, 0.02, -0.145], 0.023, [1, 1, 1], 12)), gold(ball([0, 0.015, z], 0.022, [1, 1, 1], 12)));
  for (const q of [-0.10, 0.10]) parts.push(gold(new THREE.TorusGeometry(0.0175, 0.005, 6, 18).translate(0, 0.018, q)));
  parts.push(paint(cord([[0, 0, z], [0, -0.06, z], [0, y0 + T + 0.055, z]], 0.0065, 8, 5), '#d2232f', 0.6), gold(new THREE.TorusGeometry(0.030, 0.006, 6, 20).translate(0, y0 + T + 0.045, z)));
  const wave = (u: number) => Math.abs(Math.sin(u * PI * 9)), r = (u: number) => 0.088 + 0.082 * Math.pow(Math.sin(PI * (0.04 + 0.92 * u)), 0.6) + 0.006 * wave(u);
  parts.push(paint(sheet(54, 40, (u, k) => [Math.sin(k * TAU) * r(u), y0 + u * T, z + Math.cos(k * TAU) * r(u)], (u) => mix('#ff7a24', '#ffe49c', Math.sin(PI * u)).multiplyScalar(0.80 + 0.20 * wave(u)), true), '#ffffff', 0.7, '#ff9d3a', 0.62));
  for (const [y, q] of [[y0 - 0.022, 1], [y0 + T - 0.004, 1]] as const) parts.push(lacquer(turned([[0, 0], [0.094 * q, 0], [0.104 * q, 0.006], [0.104 * q, 0.022], [0.094 * q, 0.028], [0, 0.028]], 32).translate(0, y, z)), gold(new THREE.TorusGeometry(0.104, 0.0045, 6, 34).rotateX(PI / 2).translate(0, y + 0.014, z)));
  // A cherry flower painted on each side, and the tassel.
  for (const a of [0, PI / 2, PI, -PI / 2]) for (let i = 0; i < 5; i++) {
    const b = (i / 5) * TAU, x = Math.sin(b) * 0.036, y = Math.cos(b) * 0.036;
    parts.push(paint(place(pad((q) => [Math.sin(q) * 0.018, Math.cos(q) * 0.027], 0.003, undefined, 2, 12).rotateZ(-b), [Math.sin(a) * 0.176 + Math.cos(a) * x, y0 + T / 2 + y, z + Math.cos(a) * 0.176 - Math.sin(a) * x], [0, a, 0]), '#d2232f', 0.6, '#d2232f', 0.25));
  }
  parts.push(...tassel([0, y0 - 0.040, z], 0.12, '#d2232f', '#ff7a5a'));
  return parts;
}
/** The scroll of code: open between two rollers, with lines that shine like on a screen. */
function scroll(): Part[] {
  const parts: Part[] = [], W = 0.36, H = 0.40;
  const bend = (v: number) => 0.050 * Math.cos((v - 0.5) * PI);
  for (const f of [1, -1]) parts.push(paint(sheet(16, 12, (u, k) => [(k - 0.5) * W, (u - 0.5) * H, -bend(u) + f * 0.002], (u, k) => mix('#fff6de', '#e3c48c', 0.9 * Math.pow(Math.abs(k * 2 - 1), 6) + 0.12 * Math.sin(u * 23) * Math.sin(k * 17)), f > 0), '#ffffff', 0.85, '#8a7040', 0.10));
  for (const s of [-1, 1]) {
    parts.push(paint(sheet(8, 12, (u, k) => [s * (W / 2 - 0.012 + (k - 0.5) * 0.030), (u - 0.5) * H, -bend(u) + 0.0045], (_, k) => mix('#2c6e8f', '#e8bd55', Math.abs(k * 2 - 1) > 0.6 ? 1 : 0), true), '#ffffff', 0.5));
    const y = (s * H) / 2, roll = (rr: number, l: number, color: string) => paint(new THREE.CylinderGeometry(rr, rr, l, 22).rotateZ(PI / 2).translate(0, y, 0.004), color, 0.35);
    parts.push(roll(0.017, W + 0.13, '#7a2f22'));
    // The rolled part shows its back: blue brocade with diamonds of gold, closed by two gold rings.
    parts.push(paint(sheet([0, ...Array.from({ length: 49 }, (_, i) => i / 48), 1], 24, (u, k, row) => { const b = k * TAU, q = row === 0 || row === 50 ? 0.012 : 0.0325; return [(u - 0.5) * (W + 0.01), y + Math.sin(b) * q, 0.004 + Math.cos(b) * q]; }, (u, k) => {
      const d = Math.abs(((u * 12) % 1) - 0.5) + Math.abs(((k * 6 + (Math.floor(u * 12) % 2) * 0.5) % 1) - 0.5);
      return mix('#1f5a80', '#efc765', d < 0.16 || Math.abs(d - 0.42) < 0.07 ? 0.92 : 0.06);
    }, false), '#ffffff', 0.42));
    for (const q of [-1, 1]) parts.push(gold(new THREE.TorusGeometry(0.0335, 0.0042, 7, 26).rotateY(PI / 2).translate(q * (W / 2 + 0.003), y, 0.004)));
    for (const q of [-1, 1]) parts.push(gold(turned([[0.0165, -0.03], [0.018, -0.012], [0.0235, -0.006], [0.0275, 0.002], [0.0290, 0.010], [0.0275, 0.018], [0.0225, 0.026], [0.0120, 0.032], [0, 0.034]], 26).rotateZ(-q * PI / 2).translate(q * (W / 2 + 0.070), y, 0.004)), paint(new THREE.TorusGeometry(0.033, 0.005, 6, 22).rotateY(PI / 2).translate(q * (W / 2 - 0.02), y, 0.004), '#2c6e8f', 0.5));
  }
  // Lines of code: indents, words of different colours.
  const words = ['#1597c9', '#e0467f', '#2a9d5c', '#7a54d8', '#e07a1e'];
  const lines = [[0, 3, 5], [1, 4, 2, 3], [2, 2, 5], [2, 6], [1, 3, 3], [0, 2], [0, 4, 3, 2], [1, 5, 2], [0, 1]];
  lines.forEach(([indent, ...parts2], i) => {
    let x = -0.125 + indent! * 0.026;
    const v = 1 - (i + 1.2) / 11.4;
    parts2.forEach((l, j) => {
      const w = l! * 0.0165;
      parts.push(paint(sheet(1, 2, (u, k) => [x + k * w, (v - 0.5) * H + (u - 0.5) * 0.0145, -bend(v) + 0.007], undefined, true), words[(i * 2 + j) % 5]!, 0.4, words[(i * 2 + j) % 5]!, 0.55));
      x += w + 0.013;
    });
  });
  // Flakes of gold leaf in the paper, and the red seal of whoever wrote it.
  for (let i = 0; i < 16; i++) { const x = (((i * 0.618) % 1) - 0.5) * W * 0.84, q = ((i * 0.377 + 0.1) % 1) * 0.86 + 0.07; parts.push(gold(new THREE.CircleGeometry(0.0022 + 0.0018 * (i % 3), 5).rotateZ(i).translate(x, (q - 0.5) * H, -bend(q) + 0.0052))); }
  const seal = (g: THREE.BufferGeometry, color: string) => paint(g.translate(0.112, (0.115 - 0.5) * H, -bend(0.115) + 0.0066), color, 0.55, color, 0.15);
  parts.push(seal(new THREE.PlaneGeometry(0.040, 0.040), '#cf2a2a'));
  for (const [x, q, w, h] of [[0, 0.011, 0.026, 0.0040], [0, -0.001, 0.018, 0.0038], [0, -0.012, 0.026, 0.0040], [0, 0, 0.0040, 0.026]] as const) parts.push(seal(new THREE.PlaneGeometry(w, h).translate(x, q, 0.0012), '#ffeedd'));
  parts.push(...tassel([-(W / 2 + 0.07), -H / 2 - 0.045, 0.004], 0.11, '#2c6e8f', '#5fb4d8'));
  return moved(parts, [0.05, 0.11, 0.215], [-0.50, 0.18, -0.10], 0.98);
}
/** The wooden sword of who studies: one piece of red oak, oiled, with its grain; a guard of leather and a wrapped grip. */
function woodenSword(): Part[] {
  const parts: Part[] = [], line: V3[] = [[0, -0.20, 0.0], [0, 0, 0.004], [0, 0.30, 0.0], [0, 0.62, -0.035], [0, 0.90, -0.105]];
  const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p))), p = new THREE.Vector3(), t = new THREE.Vector3();
  const oak = blend([[0, '#8a4a22'], [0.5, '#b26a34'], [1, '#c98548']]);
  parts.push(paint(sheet([0, 0.004, ...Array.from({ length: 44 }, (_, i) => 0.01 + (i / 43) * 0.965), 0.988, 1], 18, (u, k, row) => {
    curve.getPointAt(Math.min(1, u), p); curve.getTangentAt(Math.min(1, u), t);
    // An egg-shaped blade: a back that is round and a side that is thin; the tip is cut at a slant.
    const b = k * TAU, end = row === 0 || row === 47 ? 0 : row === 1 ? 0.8 : u > 0.94 ? Math.sqrt(Math.max(0, 1 - ((u - 0.94) / 0.062) ** 2)) : 1, slim = u < 0.31 ? 0.62 : 1, wide = (0.040 - 0.010 * u) * end * slim, thick = (0.026 - 0.007 * u) * end * slim;
    const c = Math.cos(b), q = c * wide * (c > 0 ? 1.12 : 0.9) + (u > 0.94 ? (1 - end) * -0.016 : 0);
    return [Math.sin(b) * thick * (1 - 0.35 * Math.max(0, c)), p.y - t.z * q, p.z + t.y * q];
  }, (u, k) => oak(0.5 + 0.5 * Math.sin(k * TAU * 2 + Math.sin(u * 9) * 1.6 + u * 21)).multiplyScalar(0.92 + 0.12 * Math.sin(u * 70 + Math.cos(k * TAU) * 4)), true), '#ffffff', 0.28, '#6a3414', 0.10));
  // Guard and grip.
  parts.push(paint(turned([[0.02, 0.135], [0.078, 0.135], [0.088, 0.141], [0.088, 0.151], [0.078, 0.157], [0.02, 0.157]], 36), '#3a221c', 0.4), gold(new THREE.TorusGeometry(0.088, 0.0045, 6, 36).rotateX(PI / 2).translate(0, 0.146, 0)));
  parts.push(paint(sheet(2, 16, (u, k) => [Math.sin(k * TAU) * 0.022, -0.165 + u * 0.295, Math.cos(k * TAU) * 0.029], undefined, true), '#f1e7d2', 0.8));
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
    const y = -0.160 + i * 0.0285;
    parts.push(paint(cord([0, 0.25, 0.5, 0.75, 1].map((q): V3 => { const a = s * q * PI + (i % 2 ? 0 : PI); return [Math.sin(a) * 0.023, y + q * 0.0285, Math.cos(a) * 0.030]; }), 0.0068, 8, 5), '#1f4a5c', 0.65));
  }
  parts.push(...tassel([0.0, -0.235, 0], 0.13, '#c9262f', '#ff7a5a'));
  return moved(parts, [0, 0, 0.015], [0.62, 0.0, -0.36], 1.02);
}
/** A little sky inside a ball of glass, that floats over the palm on a cradle of gold. */
function spiritOrb(): Worn[] {
  const at: V3 = [0.04, 0.17, 0.25], R = 0.17, parts: Worn[] = [];
  const light = (g: THREE.BufferGeometry, color: string, shine = 0.8): Part => paint(g, color, 0.3, color, shine);
  // The night at the bottom of the ball: only its far side is seen, deep blue above and violet below, with a milky way.
  parts.push({ lining: true, ...paint(sheet(20, 36, (u, k) => { const q = u * PI, b = k * TAU, r = R * 0.965; return [at[0] + Math.sin(q) * Math.cos(b) * r, at[1] + Math.cos(q) * r, at[2] + Math.sin(q) * Math.sin(b) * r]; }, (u, k) => {
    const milk = Math.exp(-((u - 0.5 - 0.20 * Math.sin(k * TAU + 0.8)) ** 2) * 60) * (0.55 + 0.45 * Math.sin(k * 37) * Math.sin(k * 23 + u * 9));
    return mix('#1a2a78', '#5a2c9c', u).lerp(MILK, Math.max(0, milk) * 0.62);
  }, false), '#ffffff', 0.7, '#2a3aa0', 0.35) });
  // A soul with two tails that turn around it.
  parts.push(light(ball(at, 0.048, [1, 1, 1], 20), '#f2ffff', 1));
  for (let i = 0; i < 3; i++) {
    const line = Array.from({ length: 12 }, (_, k): V3 => { const u = k / 11, a = (i / 3) * TAU + u * 3.6, r = 0.030 + 0.085 * u; return [at[0] + Math.cos(a) * r, at[1] + 0.060 * Math.sin(u * 3.4 + i * 2.1), at[2] + Math.sin(a) * r]; });
    parts.push(light(cord(line, (u) => 0.026 * (1 - u) + 0.002, 34, 9), ['#7fe9ff', '#6fb8ff', '#b79bff'][i]!, 0.75));
  }
  for (let i = 0; i < 14; i++) { const b = Math.acos(1 - (2 * (i + 0.5)) / 14), a = i * 2.4, r = 0.120; parts.push(light(ball([at[0] + Math.sin(b) * Math.cos(a) * r, at[1] + Math.cos(b) * r, at[2] + Math.sin(b) * Math.sin(a) * r], i % 3 ? 0.0055 : 0.009, [1, 1, 1], 6), '#ffffff', 1)); }
  parts.push({ geometry: sheet(18, 28, (u, k) => { const a = u * PI, b = k * TAU; return [at[0] + Math.sin(a) * Math.cos(b) * R, at[1] + Math.cos(a) * R, at[2] + Math.sin(a) * Math.sin(b) * R]; }, (u) => mix('#a8f2ff', '#3a86ff', u), true), color: '#ffffff', glass: orbGlass() });
  // The cradle, a ring that turns around the ball.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a);
    parts.push(gold(cord([[at[0] + c * 0.030, at[1] - R - 0.035, at[2] + s * 0.030], [at[0] + c * 0.115, at[1] - R - 0.008, at[2] + s * 0.115], [at[0] + c * 0.165, at[1] - 0.075, at[2] + s * 0.165], [at[0] + c * 0.150, at[1] - 0.030, at[2] + s * 0.150]], (t) => 0.0125 * (1.1 - t), 14, 7)));
  }
  parts.push(gold(ball([at[0], at[1] - R - 0.040, at[2]], 0.042, [1.2, 0.5, 1.2], 16)), gold(ball([at[0], at[1] - R - 0.062, at[2]], 0.020, [1, 1, 1], 10)));
  parts.push(...[new THREE.TorusGeometry(R + 0.055, 0.0065, 8, 64)].map((g) => gold(g.rotateX(PI / 2 - 0.35).rotateZ(0.22).translate(...at), '#ffe08a')));
  for (let i = 0; i < 3; i++) { const v = new THREE.Vector3(Math.cos(i * 2.1) * (R + 0.055), 0, Math.sin(i * 2.1) * (R + 0.055)).applyEuler(new THREE.Euler(-0.35, 0, 0)).applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.22); parts.push(light(ball([at[0] + v.x, at[1] + v.y, at[2] + v.z], 0.019, [1, 1, 1], 12), '#8ff0ff', 0.9)); }
  return parts;
}
/** A goldfish seen from the side, looking to +x: scales, long veils of fins. */
function goldfish(size: number, body: string, belly: string, veil: string): Part[] {
  const parts: Part[] = [];
  parts.push(paint(sheet([0, ...Array.from({ length: 19 }, (_, i) => i / 18), 1], 16, (u, k, row) => { const b = k * TAU, w = (row % 20 ? 0.36 : 0) * Math.pow(Math.sin(PI * Math.min(1, 0.06 + u * 0.88)), 0.85) * (1 - 0.35 * u); return [0.55 - u * 0.98, Math.cos(b) * w * 1.05 - 0.02, Math.sin(b) * w * 0.72]; }, (u, k) => mix(body, belly, 0.5 - 0.6 * Math.cos(k * TAU)).multiplyScalar(0.90 + 0.12 * Math.sin(u * 40) * Math.sin(k * TAU * 5))), '#ffffff', 0.22, body, 0.22));
  const fin = (pts: (u: number, k: number) => V3) => { for (const f of [true, false]) parts.push(paint(sheet(10, 10, pts, (u, k) => mix(body, veil, 0.2 + u * 0.9).multiplyScalar(0.90 + 0.10 * Math.cos(k * 40)), f), '#ffffff', 0.4, veil, 0.22)); };
  for (const s of [-1, 1]) {
    fin((u, k) => [-0.40 - u * 0.75, (s * (0.06 + k * 0.62) * u) - 0.05 * u + 0.05 * Math.sin(k * 9) * u, 0.10 * Math.sin(u * 3 + k * 5) * u]);
    fin((u, k) => [0.12 - u * 0.34 - k * 0.20, -0.20 - u * 0.36 * (1 - k * 0.5), s * (0.18 + u * 0.22)]);
    parts.push(paint(ball([0.36, 0.07, s * 0.215], 0.070, [1, 1, 0.6], 12), '#fff8e8', 0.15), paint(ball([0.375, 0.07, s * 0.250], 0.042, [1, 1, 0.5], 10), '#17100e', 0.08));
  }
  fin((u, k) => [0.18 - k * 0.55 - u * 0.16, 0.24 + u * 0.36 * Math.sin(PI * (0.25 + k * 0.65)) - k * 0.07, 0.03 * Math.sin(k * 8) * u]);
  return moved(parts, [0, 0, 0], [0, 0, 0], size);
}
/** Won at the festival: a bag of water tied with a red cord, two goldfish, a water plant, bubbles. */
function fishBag(): Worn[] {
  const parts: Worn[] = [], z = 0.05, neck = -0.17, low = -0.52;
  const wide = (u: number) => 0.168 * Math.pow(Math.sin(PI * Math.min(1, Math.pow(u, 0.62) * 0.90 + 0.015)), 0.62) * (1 - 0.16 * u) + 0.012;
  const skin = (u: number, k: number, out = 0): V3 => { const a = k * TAU, r = wide(u) + 0.006 * Math.sin(a * 6) * Math.max(0, u - 0.55) * 2 + out; return [Math.sin(a) * r, low + (neck - low) * u, z + Math.cos(a) * r]; };
  parts.push({ geometry: sheet(24, 36, (u, k) => skin(u, k), (u) => mix('#58c4e6', '#eefcff', u > 0.66 ? 1 : 0.1 + u * 0.3)), color: '#ffffff', glass: bagGlass() });
  // The surface of the water, creases of the plastic that catch the light.
  parts.push(paint(new THREE.TorusGeometry(wide(0.66) - 0.004, 0.0035, 5, 36).rotateX(PI / 2).translate(0, low + (neck - low) * 0.66, z), '#e8fbff', 0.2, '#bff0ff', 0.5));
  for (const [k, a, b] of [[0.86, 0.72, 0.97], [0.34, 0.72, 0.96], [0.60, 0.72, 0.96]] as const) parts.push(paint(cord([0, 0.33, 0.66, 1].map((t) => skin(a + (b - a) * t, k, 0.003)), (t) => 0.0040 * Math.sin(PI * (0.1 + 0.8 * t)), 10, 5), '#ffffff', 0.2, '#ffffff', 0.55));
  // The neck gathered by the cord, the frill over it, the loop on the fingers.
  for (const f of [true, false]) parts.push(paint(sheet(5, 40, (u, k) => { const a = k * TAU, r = 0.018 + u * (0.052 + 0.018 * Math.sin(a * 7)); return [Math.sin(a) * r, neck + 0.004 + u * 0.075, z + Math.cos(a) * r]; }, (u, k) => mix('#ffffff', '#bfe9f5', 0.5 + 0.5 * Math.sin(k * TAU * 7)), f), '#ffffff', 0.2, '#bfe9f5', 0.18));
  for (const g of rope(Array.from({ length: 12 }, (_, i): V3 => [Math.sin((i / 12) * TAU) * 0.020, neck + 0.002, z + Math.cos((i / 12) * TAU) * 0.020]), 0.015, 8, 40, 5)) parts.push(paint(g, '#d8263a', 0.6));
  for (const s of [-1, 1]) parts.push(paint(cord([[s * 0.012, neck, z + 0.02], [s * 0.050, -0.07, z], [s * 0.040, 0.012, z - 0.03], [0, 0.030, z - 0.05]], 0.0075, 18, 6), '#d8263a', 0.6), paint(cord([[0, neck, z + 0.022], [s * 0.050, neck + 0.020, z + 0.050], [s * 0.062, neck - 0.018, z + 0.050], [0, neck - 0.004, z + 0.028]], 0.0062, 14, 5), '#e8404a', 0.6));
  parts.push(...moved(goldfish(0.150, '#f2380c', '#ffb35c', '#ff7a3a'), [0.012, -0.375, z + 0.035], [0.05, -0.30, 0.10]), ...moved(goldfish(0.085, '#2a2230', '#6a5a70', '#8a7a98'), [-0.030, -0.440, z - 0.045], [0, 2.5, -0.08]));
  for (let i = 0; i < 4; i++) parts.push(paint(cord([[-0.055 + i * 0.022, low + 0.012, z - 0.03], [-0.075 + i * 0.026, low + 0.07, z - 0.04 + 0.01 * i], [-0.060 + i * 0.020, low + 0.12 + 0.02 * (i % 2), z - 0.03]], (t) => 0.0075 * (1.1 - t), 8, 5), i % 2 ? '#4fae5a' : '#7fd06a', 0.5));
  for (const [x, y, q, r] of [[0.075, -0.34, 0.06, 0.009], [0.085, -0.315, 0.05, 0.006], [0.070, -0.298, 0.055, 0.0075], [-0.06, -0.32, 0.02, 0.006]] as const) parts.push(paint(ball([x, y, z + q], r, [1, 1, 1], 8), '#ffffff', 0.1, '#d8f8ff', 0.6));
  return parts;
}

/** Which way the handle of each thing goes through the closed hand; what is not here lies on the open one. */
const HANDLES: Record<string, V3> = { fan: [0, -0.3, 1], lantern: [0, 0, 1], scroll: [0, 0, 1], bokken: [0, 0.8, 0.6], abyss_blade: [0, 0.8, 0.6], goldfish_bag: [0, 0, 1] };
export function gripOf(id: string | null | undefined): THREE.Quaternion | null {
  const way = HANDLES[id ?? ''];
  return way ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...way).normalize()) : null;
}

/** Everything the right hand can hold, in the space of the body. */
export function heldParts(id: string | null | undefined): Worn[] | null {
  const make = { fan: paperFan, lantern, scroll, bokken: woodenSword, abyss_blade: () => moved(abyssBlade(), [0, 0, 0.015], [0.62, 0, -0.36], 0.92), spirit_orb: spiritOrb, goldfish_bag: fishBag }[id ?? ''] as (() => Worn[]) | undefined;
  const at = HANDLES[id ?? ''] ? GRIP : PALM.toArray();
  return make ? make().map((p) => ({ ...p, bone: 'foreR' as const, geometry: p.geometry.translate(...at) })) : null;
}
