import * as THREE from 'three';
import { ball, blend, cord, sheet, type Part, type V3 } from './gearShapes';
import { blossom, bump, gold, mask, mix, moved, pad, paint, place, tassel } from './wornShapes';

/** What the Upside-down Pagoda gives: a mask for each of its six lords, and the blade of the seals. */
const TAU = Math.PI * 2, PI = Math.PI;
const { clamp, smoothstep } = THREE.MathUtils;
const other = new THREE.Color();
const both = (make: (s: number) => Part[]) => [-1, 1].flatMap(make);
type On = (x: number, y: number, out?: number) => V3;
/** An eye that burns: a dark socket, the light inside, a pupil. */
const eye = (on: On, x: number, y: number, r: number, light: string, pupil: V3 | null, squash = 0.75, shine = 0.9): Part[] => {
  const e = on(x, y, -r * 0.25);
  return [
    paint(ball(e, r * 1.32, [1.12, squash * 1.12, 0.42], 18), '#150d18', 0.3),
    paint(ball([e[0], e[1], e[2] + r * 0.2], r, [1, squash, 0.5], 18), light, 0.12, light, shine),
    ...(pupil ? [paint(ball([e[0] + pupil[0] * r, e[1] + pupil[1] * r, e[2] + r * 0.56], r * 0.5, [pupil[2], 1.15 * squash, 0.4], 12), '#120a10', 0.1)] : []),
  ];
};
const fang = (on: On, x: number, y: number, long: number, w = 0.022, lean = 0): Part =>
  paint(cord([on(x, y, 0), [x + lean, y - long * 0.55, on(x, y)[2] + 0.030], [x + lean * 1.7, y - long, on(x, y)[2] + 0.014]], (t) => w * Math.pow(1 - t, 0.7) + 0.001, 8, 8), '#fff6e0', 0.2);
/** A cold flame that stands on a mask. */
const flame = (at: V3, long: number, lean: number, low: string, high: string): Part => {
  const ink = blend([[0, low], [0.55, high], [1, '#ffffff']]);
  return paint(cord([at, [at[0] + lean * 0.3, at[1] + long * 0.45, at[2]], [at[0] + lean, at[1] + long, at[2] - 0.02]], (t) => long * 0.24 * Math.sin(PI * Math.pow(1 - t, 1.5) * 0.92 + 0.12) * (1 - t * 0.6), 14, 10, false, (t) => ink(t)), '#ffffff', 0.5, high, 0.75);
};

/** The Kappa: a green face with a beak, the plate full of water, the fringe of wet hair. */
const kappa = () => mask({
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a); return [s * (0.44 - 0.05 * Math.max(0, -c)), c * (c > 0 ? 0.38 : 0.47)]; },
  high: (x, y) => 0.055 * bump(y - 0.155, 0.05) * smoothstep(Math.abs(x), 0.03, 0.1) * (1 - smoothstep(Math.abs(x), 0.26, 0.36)) + 0.05 * bump(Math.hypot(Math.abs(x) - 0.27, y + 0.13), 0.10),
  ink: (x, y) => {
    const spot = Math.max(...[[0.33, 0.02], [0.30, -0.10], [0.36, -0.06], [0.25, 0.20], [0.12, 0.25]].map(([a, b], i) => bump(Math.hypot(Math.abs(x) - a!, y - b!), 0.022 + 0.006 * (i % 3))));
    return mix('#6fc07a', '#2f7f56', clamp(0.55 * smoothstep(Math.abs(x), 0.15, 0.44) + spot, 0, 1)).lerp(other.set('#cfe8a0'), 0.6 * bump(Math.hypot(x, y + 0.05), 0.2));
  },
  more: (on) => {
    const lip = (up: number) => sheet(14, 24, (u, k) => {
      const b = k * PI - PI / 2, w = 0.215 * Math.sqrt(1 - u * u * 0.96), z = on(0, -0.2)[2] - 0.06;
      return [Math.sin(b) * w * (1 - 0.15 * u), -0.215 + up * (0.075 * Math.cos(b) * (1 - u) + 0.012) - 0.07 * u * u, z + 0.06 + 0.25 * u * Math.cos(b) ** 0.3 * (up > 0 ? 1 : 0.82)];
    }, (u) => mix('#e8a42e', '#ffe08a', 1 - u), up < 0);
    const parts: Part[] = [...both((s) => eye(on, s * 0.165, 0.065, 0.066, '#ffe25a', [-s * 0.12, 0, 0.45], 0.95, 0.55))];
    parts.push(paint(lip(1), '#ffffff', 0.25), paint(lip(-1), '#ffffff', 0.25), ...both((s) => [paint(ball([s * 0.05, -0.165, on(0, -0.17)[2] + 0.075], 0.013, [1, 0.7, 1], 8), '#5a3410', 0.4)]));
    // The hair in wet locks, all around the plate.
    for (let i = 0; i < 17; i++) {
      const a = (i / 16 - 0.5) * 2.5, x = Math.sin(a) * 0.40, y = 0.24 + Math.cos(a) * 0.13, l = 0.13 + 0.05 * Math.abs(Math.sin(i * 2.3)), z = 0.14 + 0.16 * Math.cos(a);
      parts.push(paint(cord([[x * 0.72, y + 0.05, z - 0.02], [x, y, z + 0.03], [x * 1.1, y - l * 0.6, z + 0.045 - Math.abs(x) * 0.12], [x * 1.12, y - l, z - Math.abs(x) * 0.14]], (t) => 0.036 * (1 - t * 0.85), 10, 7), i % 2 ? '#12392c' : '#1c5340', 0.35));
    }
    const plate = (g: THREE.BufferGeometry) => place(g, [0, 0.375, 0.09], [0.42, 0, 0]);
    parts.push(paint(plate(new THREE.CylinderGeometry(0.235, 0.17, 0.055, 34)), '#f2ead0', 0.35), paint(plate(new THREE.TorusGeometry(0.232, 0.020, 8, 40).rotateX(PI / 2).translate(0, 0.028, 0)), '#fff8e2', 0.3));
    parts.push(paint(plate(sheet(8, 34, (u, k) => [Math.sin(k * TAU) * 0.218 * u, 0.034 + 0.006 * Math.cos(u * 11) * (1 - u), Math.cos(k * TAU) * 0.218 * u], (u) => mix('#c9f4ff', '#2f9fd0', u))), '#ffffff', 0.05, '#3ab8e8', 0.35));
    return parts;
  },
});

/** The Tengu: red lacquer, a nose that never ends, white brows, gold in the eyes. */
const tengu = () => mask({
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a); return [s * (0.41 + 0.035 * Math.max(0, -c) * Math.abs(s)), c * (c > 0 ? 0.44 : 0.48)]; },
  high: (x, y) => {
    const s = Math.abs(x);
    return 0.075 * bump(y - 0.155 - (s - 0.05) * 0.42, 0.045) * smoothstep(s, 0.03, 0.08) * (1 - smoothstep(s, 0.27, 0.36)) + 0.065 * bump(Math.hypot(s - 0.235, y + 0.085), 0.09) + 0.03 * bump(y - 0.30, 0.03) * (1 - smoothstep(s, 0.12, 0.25)) + 0.03 * bump(Math.hypot(x, y + 0.40), 0.08);
  },
  ink: (x, y) => mix('#d3161f', '#6d0a16', clamp(0.75 * smoothstep(Math.hypot(x, y), 0.26, 0.48) + 0.5 * bump(Math.abs(x) - 0.13 - Math.abs(y + 0.18) * 0.3, 0.016) * smoothstep(-y, 0.05, 0.12), 0, 1)).lerp(other.set('#ff6a4a'), 0.5 * bump(Math.hypot(Math.abs(x) - 0.235, y + 0.075), 0.07)),
  more: (on) => {
    const root = on(0, -0.04), parts: Part[] = [...both((s) => eye(on, s * 0.155, 0.07, 0.060, '#ffd24a', [-s * 0.1, -0.05, 0.75], 0.72, 0.55))];
    const skin = blend([[0, '#c8141e'], [0.7, '#e8302c'], [1, '#ff7a58']]);
    parts.push(paint(cord([[0, root[1] + 0.05, root[2] - 0.05], [0, root[1] - 0.005, root[2] + 0.10], [0, root[1] + 0.02, root[2] + 0.30], [0, root[1] + 0.075, root[2] + 0.50]], (t) => 0.072 - 0.022 * t + 0.016 * bump(t - 0.06, 0.12), 26, 18, false, (t) => skin(t)), '#ffffff', 0.18, '#8a1010', 0.12), ...both((s) => [paint(ball([s * 0.066, root[1] - 0.025, root[2] + 0.03], 0.036, [1, 0.85, 1], 12), '#c8141e', 0.2)]));
    // Brows and beard: locks of white silk.
    parts.push(...both((s) => Array.from({ length: 9 }, (_, i): Part => {
      const x = 0.07 + i * 0.030, p = on(s * x, 0.165 + (x - 0.05) * 0.42, 0.012), l = 0.10 + 0.055 * (i / 8);
      return paint(cord([p, [p[0] + s * l * 0.5, p[1] + l * 0.62, p[2] + 0.035], [p[0] + s * l * 1.1, p[1] + l * 0.85, p[2]]], (t) => 0.021 * (1 - t * 0.9), 8, 7), i % 2 ? '#ffffff' : '#e2dfe8', 0.6);
    })));
    parts.push(...both((s) => Array.from({ length: 7 }, (_, i): Part => {
      const p = on(s * (0.025 + i * 0.022), -0.205, 0.010), l = 0.16 + i * 0.016;
      return paint(cord([p, [p[0] + s * l * 0.7, p[1] - 0.03 - i * 0.004, p[2] + 0.035], [p[0] + s * l * 1.35, p[1] - 0.10 + i * 0.012, p[2] - 0.045]], (t) => 0.019 * (1 - t * 0.88), 10, 7), i % 2 ? '#ffffff' : '#dedbe6', 0.6);
    })));
    for (let i = 0; i < 11; i++) { const x = (i / 10 - 0.5) * 0.26, p = on(x, -0.40, 0.004), l = 0.24 - Math.abs(x) * 0.7; parts.push(paint(cord([p, [p[0] * 1.15, p[1] - l * 0.5, p[2] + 0.055], [p[0] * 0.5, p[1] - l, p[2] + 0.02]], (t) => 0.026 * (1 - t * 0.9), 9, 7), i % 2 ? '#ffffff' : '#dedbe6', 0.6)); }
    parts.push(paint(pad((a) => [Math.sin(a) * 0.115, Math.cos(a) * 0.036 - 0.03 * Math.abs(Math.sin(a))], 0.02).translate(0, -0.275, on(0, -0.275)[2]), '#2a060c', 0.4), ...both((s) => [fang(on, s * 0.075, -0.27, 0.06, 0.017)]));
    // The small cap of the hermits of the mountain.
    const cap = (g: THREE.BufferGeometry) => place(g, [0, 0.44, 0.13], [-0.25, 0, 0]);
    parts.push(paint(cap(new THREE.CylinderGeometry(0.062, 0.115, 0.13, 6)), '#17131f', 0.25), paint(cap(new THREE.CylinderGeometry(0.020, 0.062, 0.035, 6).translate(0, 0.082, 0)), '#2a2334', 0.25), gold(cap(new THREE.CylinderGeometry(0.119, 0.121, 0.020, 6).translate(0, -0.060, 0))));
    return parts.concat(both((s) => [...tassel([s * 0.40, 0.02, 0.05], 0.13, '#e8732a', '#ffc27a')]));
  },
});

/** The Bakeneko: a cat that laughs with too many teeth, and ghost flames for brows. */
const bakeneko = () => mask({
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a), chin = Math.max(0, -c); return [s * 0.45 * (1 - 0.30 * chin * chin), c * (c > 0 ? 0.37 : 0.42)]; },
  high: (x, y) => 0.13 * bump(Math.hypot(x * 0.9, y + 0.13), 0.13) + 0.04 * bump(Math.hypot(Math.abs(x) - 0.095, y + 0.16), 0.07) + 0.05 * bump(y - 0.14 - Math.abs(x) * 0.5, 0.05) * smoothstep(Math.abs(x), 0.05, 0.12),
  ink: (x, y) => {
    const s = Math.abs(x), stripe = clamp(Math.sin(y * 46 - s * 34) * 2.2, 0, 1) * smoothstep(s, 0.24, 0.32) + bump(s - 0.05 * Math.round(s / 0.05), 0.011) * smoothstep(y, 0.14, 0.18) * (1 - smoothstep(s, 0.09, 0.12));
    return mix('#6a4a94', '#2c1c4a', clamp(stripe * 0.9 + 0.35 * smoothstep(Math.hypot(x, y), 0.25, 0.46), 0, 1)).lerp(other.set('#efe4f8'), clamp(1.5 * bump(Math.hypot(x * 0.8, y + 0.20), 0.13) - 0.25, 0, 1));
  },
  more: (on) => {
    const parts: Part[] = [...both((s) => eye(on, s * 0.185, 0.055, 0.078, '#b8ff4a', [0, 0, 0.26], 0.82, 0.8))];
    parts.push(paint(ball(on(0, -0.095, 0.012), 0.034, [1.3, 0.8, 0.8], 14), '#ff7aa0', 0.25));
    // The grin.
    const grin = (k: number, drop: number): V3 => { const x = (k - 0.5) * 0.52; return on(x, -0.255 + 1.15 * x * x - drop * (1 - (x / 0.26) ** 2), 0.004); };
    parts.push(paint(sheet(5, 26, (u, k) => grin(k, u * 0.085), undefined, false), '#4a0c24', 0.35), paint(cord(Array.from({ length: 11 }, (_, i) => grin(i / 10, 0)), 0.0105, 30, 7), '#1d1030', 0.3), paint(cord(Array.from({ length: 11 }, (_, i) => grin(i / 10, 0.085)), 0.0105, 30, 7), '#1d1030', 0.3));
    for (let i = 1; i < 12; i++) { const k = i / 12, p = grin(k, 0), q = grin(k, 0.085), big = i === 3 || i === 9, l = big ? 0.085 : 0.038; parts.push(paint(cord([p, [p[0], p[1] - l * 0.6, p[2] + 0.014], [p[0], p[1] - l, p[2] + 0.010]], (t) => (big ? 0.019 : 0.014) * (1 - t) + 0.001, 6, 7), '#fff8e8', 0.2), paint(cord([[q[0] + 0.018, q[1], q[2]], [q[0] + 0.018, q[1] + 0.030, q[2] + 0.010]], (t) => 0.013 * (1 - t) + 0.001, 5, 7), '#fff8e8', 0.2)); }
    parts.push(...both((s) => [0, 1, 2].map((i): Part => { const p = on(s * 0.13, -0.125 - i * 0.030, 0.01); return paint(cord([p, [p[0] + s * 0.20, p[1] + 0.045 - i * 0.030, p[2] + 0.06], [p[0] + s * 0.40, p[1] + 0.03 - i * 0.055, p[2] - 0.03]], (t) => 0.0065 * (1.1 - t), 12, 5), '#ffffff', 0.4); })));
    // Ears: a dark shell, rose inside, one of them torn; a gold ring.
    parts.push(...both((s) => {
      const shell = (w: number, h: number, d: number, face: number) => sheet(16, 14, (u, k) => { const b = k * 2 - 1, t = Math.pow(1 - Math.pow(u, 1.35), 0.95), cut = s > 0 && u > 0.45 && u < 0.70 && b > 0.2 ? 0.55 : 1; return [b * w * t * cut + s * 0.05 * u * u, h * u, d * (1 - b * b) * t - 0.03 * u]; }, undefined, face > 0);
      const put = (g: THREE.BufferGeometry) => place(g, [s * 0.275, 0.235, 0.09], [-0.1, s * 0.2, s * -0.30]);
      return [paint(put(shell(0.145, 0.36, -0.09, -1)), '#3a2560', 0.4), paint(put(shell(0.145, 0.36, 0.02, 1)), '#4d3478', 0.4), paint(put(shell(0.095, 0.27, 0.03, 1).translate(0, 0.02, 0.014)), '#ff8fb8', 0.45, '#ff5a9a', 0.2)];
    }), gold(new THREE.TorusGeometry(0.036, 0.0085, 8, 22).translate(0.415, 0.36, 0.12)));
    parts.push(...both((s) => [flame(on(s * 0.10, 0.185, 0.005), 0.13, s * 0.04, '#2a6cff', '#7ad8ff'), flame(on(s * 0.17, 0.215, 0.0), 0.17, s * 0.07, '#2a6cff', '#7ad8ff'), flame(on(s * 0.245, 0.215, 0.0), 0.12, s * 0.08, '#2a6cff', '#7ad8ff')]));
    return parts;
  },
});

/** The Nurikabe: a piece of old wall with two sleepy eyes, moss and roof tiles on its brow. */
const nurikabe = () => mask({
  // A square with soft corners.
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a), k = 1 / Math.pow(Math.abs(s) ** 7 + Math.abs(c) ** 7, 1 / 7); return [s * k * 0.40, c * k * 0.43]; },
  high: (x, y) => 0.018 * Math.sin(x * 23 + Math.sin(y * 17)) * Math.sin(y * 19 + 1) + 0.05 * bump(y - 0.115, 0.035) * (1 - smoothstep(Math.abs(x), 0.27, 0.33)) + 0.07 * bump(Math.hypot(x * 0.8, y + 0.045), 0.055),
  ink: (x, y) => {
    const crack = Math.max(bump(x - 0.17 - 0.05 * Math.sin(y * 24), 0.009) * smoothstep(-y, 0.0, 0.1), bump(y - 0.24 - 0.04 * Math.sin(x * 26), 0.008) * smoothstep(x, -0.35, -0.1) * (1 - smoothstep(x, 0.05, 0.2)), bump(x + 0.27 - 0.03 * Math.sin(y * 31), 0.008) * smoothstep(-y, 0.12, 0.2));
    const bare = smoothstep(bump(Math.hypot(x - 0.28, y + 0.30), 0.12) + 0.12 * Math.sin(x * 40) * Math.sin(y * 37), 0.42, 0.5), moss = smoothstep(bump(Math.hypot(x + 0.34, y + 0.38), 0.17) + 0.2 * Math.sin(x * 52) * Math.sin(y * 47), 0.4, 0.62);
    const brick = Math.max(bump((((y + 1) * 12) % 1) - 0.5, 0.12), bump((((x + 1 + (Math.floor((y + 1) * 12) % 2) * 0.05) * 10) % 1) - 0.5, 0.10));
    return mix('#d9d5c8', '#a9a598', 0.5 + 0.5 * Math.sin(x * 9 + y * 13) * Math.sin(y * 21)).lerp(other.set(brick > 0.5 ? '#6b5444' : '#b0734e'), bare).lerp(other.set('#5d8a3c'), moss).lerp(other.set('#3c3834'), clamp(crack * 1.4 - 0.2, 0, 1));
  },
  more: (on) => [
    ...both((s) => [...eye(on, s * 0.165, 0.035, 0.055, '#fff2c8', [0.05, -0.12, 0.7], 0.8, 0.35), paint(ball(on(s * 0.165, 0.070, 0.008), 0.078, [1.1, 0.42, 0.5], 14), '#bdb8aa', 0.8)]),
    paint(cord([on(-0.15, -0.235, 0.004), on(-0.07, -0.205, 0.006), on(0, -0.215, 0.006), on(0.08, -0.200, 0.006), on(0.15, -0.245, 0.004)], (t) => 0.020 * Math.sin(PI * (0.12 + 0.76 * t)), 18, 8), '#3a342e', 0.8),
    // A little roof.
    ...[0, 1].flatMap((r) => Array.from({ length: 6 - r }, (_, i): Part => { const x = (i - (5 - r) / 2) * 0.155; return paint(new THREE.CylinderGeometry(0.080, 0.080, 0.25, 16).rotateX(PI / 2).rotateX(0.55).translate(x, 0.43 + r * 0.055, 0.20 - r * 0.10), (i + r) % 2 ? '#3d4a63' : '#4a5a78', 0.45); })),
    ...Array.from({ length: 6 }, (_, i): Part => gold(new THREE.TorusGeometry(0.030, 0.009, 6, 16).translate((i - 2.5) * 0.155, 0.385, 0.315), '#d8b060')),
    paint(cord([[-0.43, 0.49, 0.06], [0, 0.545, 0.06], [0.43, 0.49, 0.06]], 0.045, 16, 10), '#2f3a50', 0.45),
    ...Array.from({ length: 9 }, (_, i): Part => { const p = on(-0.36 + (i % 4) * 0.045, -0.36 + Math.floor(i / 4) * 0.06, 0.004); return paint(ball(p, 0.022 + 0.008 * (i % 3), [1, 0.8, 0.7], 8), i % 2 ? '#7fae4a' : '#54812f', 0.95); }),
    // A sprout that did not ask for permission.
    paint(cord([[0.30, 0.50, 0.10], [0.315, 0.58, 0.11], [0.30, 0.655, 0.12]], (t) => 0.009 * (1.2 - t), 8, 6), '#5d9a3a', 0.6),
    ...both((s) => [paint(place(pad((a) => [Math.sin(a) * 0.024 * (0.6 + 0.4 * Math.cos(a)), Math.cos(a) * 0.050], 0.008, undefined, 3, 14), [0.305 + s * 0.045, 0.675, 0.12], [0.1, 0, s * -1.0]), '#8fd05a', 0.5, '#5d9a3a', 0.15)]),
  ],
});

/** The Jorogumo: the white face of a lady, six more eyes, legs of a spider out of her hair. */
const jorogumo = () => mask({
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a), chin = Math.max(0, -c); return [s * 0.37 * (1 - 0.22 * chin * chin), c * (c > 0 ? 0.42 : 0.47)]; },
  high: (x, y) => 0.075 * bump(x, 0.040) * smoothstep(y, -0.14, -0.09) * (1 - smoothstep(y, 0.0, 0.18)) + 0.02 * bump(Math.hypot(Math.abs(x) - 0.17, y + 0.12), 0.10) + 0.025 * bump(Math.hypot(x, y + 0.255), 0.06),
  ink: (x, y) => {
    const s = Math.abs(x);
    return mix('#fffafa', '#e9d6e2', smoothstep(Math.hypot(x, y), 0.25, 0.46)).lerp(other.set('#ff8fb0'), 0.45 * bump(Math.hypot(s - 0.20, y + 0.105), 0.075)).lerp(other.set('#e0406e'), 0.85 * bump(Math.hypot((s - 0.215) * 0.75, y - 0.070 - (s - 0.15) * 0.4), 0.040))
      .lerp(other.set('#5a4a6a'), clamp(1.3 * bump(Math.hypot((s - 0.115) * 0.7, y - 0.235), 0.030) - 0.1, 0, 0.8));
  },
  more: (on) => {
    const parts: Part[] = [];
    parts.push(...both((s) => [
      paint(cord([[0.075, 0.020], [0.13, 0.055], [0.20, 0.060], [0.275, 0.085]].map(([x, y]) => on(s * x!, y!, 0.005)), (t) => 0.014 * Math.sin(PI * (0.15 + 0.78 * t)) + 0.002, 16, 8), '#1c1020', 0.2),
      paint(cord([[0.085, 0.020], [0.145, 0.030], [0.225, 0.045]].map(([x, y]) => on(s * x!, y!, 0.004)), (t) => 0.018 * Math.sin(PI * (0.1 + 0.8 * t)), 12, 8), '#ff2a4a', 0.12, '#ff1a3a', 0.8), paint(ball(on(s * 0.15, 0.030, 0.018), 0.012, [0.6, 1.3, 0.6], 8), '#1c1020', 0.1),
      // The other eyes, small as beads.
      ...[[0.070, 0.330, 0.021], [0.150, 0.315, 0.017], [0.215, 0.270, 0.013]].flatMap(([x, y, r]): Part[] => [paint(ball(on(s * x!, y!, 0.004), r! * 1.35, [1, 1, 0.5], 12), '#2a0c1c', 0.3), paint(ball(on(s * x!, y!, 0.012), r!, [1, 1, 0.7], 12), '#ff2a4a', 0.08, '#ff1a3a', 0.8)]),
    ]));
    parts.push(paint(pad((a) => { const s = Math.sin(a), c = Math.cos(a); return [s * 0.062, c > 0 ? c * (0.024 - 0.012 * bump(s, 0.3)) : c * 0.032]; }, 0.018).translate(0, -0.255, on(0, -0.255)[2] - 0.002), '#d8123c', 0.15, '#d8123c', 0.12), ...both((s) => [fang(on, s * 0.030, -0.262, 0.05, 0.010)]));
    // Hair parted in the middle, down the sides.
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      parts.push(...both((s) => [paint(cord([[s * 0.012, 0.445 - t * 0.03, 0.17 - t * 0.04], [s * (0.20 + 0.05 * t), 0.40 - t * 0.06 + 0.04, 0.17 - t * 0.09], [s * (0.36 + 0.05 * t), 0.13, 0.12 - t * 0.11], [s * (0.375 + 0.05 * t), -0.22, 0.09 - t * 0.10], [s * (0.33 + 0.07 * t), -0.50 - 0.05 * (i % 3), 0.07 - t * 0.08]], (u) => 0.036 * (1 - u * 0.72), 22, 7), i % 3 === 1 ? '#3a2438' : '#1c121f', 0.22, '#5a2a4a', 0.10)]));
    }
    // Four legs on each side, black and gold.
    const ink = (t: number) => mix('#1a1018', '#f2b32a', clamp(Math.sin(t * 24) * 3, 0, 1));
    parts.push(...both((s) => [0, 1, 2, 3].map((i): Part => {
      const a = 0.35 + i * 0.52, x = Math.sin(a), y = Math.cos(a);
      return paint(cord([[s * x * 0.30, 0.10 + y * 0.30, 0.02], [s * (x * 0.55 + 0.06), 0.16 + y * 0.52, 0.12], [s * (x * 0.72 + 0.05), 0.02 + y * 0.56, 0.10], [s * (x * 0.86 + 0.02), -0.16 + y * 0.50, 0.16]], (t) => 0.025 * (1 - t * 0.85) * (1 + 0.35 * bump(t - 0.36, 0.05)), 26, 8, false, ink), '#ffffff', 0.3, '#6a3a08', 0.12);
    })));
    return parts.concat(moved(blossom(0.115, 0), [0.29, 0.36, 0.16], [-0.3, 0.5, 0.2]), moved(blossom(0.075, 1), [0.375, 0.255, 0.12], [0, 0.7, 0]), both((s) => tassel([s * 0.385, -0.02, 0.11], 0.12, '#d8123c', '#ff8aa0')));
  },
});

/** The Umibozu: the head of the sea at night, two moons for eyes, foam around its neck. */
const umibozu = () => mask({
  edge: (a) => { const s = Math.sin(a), c = Math.cos(a); return [s * (0.42 + 0.03 * Math.max(0, -c)), c * (c > 0 ? 0.52 : 0.36)]; },
  high: (x, y) => 0.05 * bump(y - 0.115 - Math.abs(x) * 0.12, 0.05) * (1 - smoothstep(Math.abs(x), 0.3, 0.4)) + 0.012 * Math.sin(y * 34 + Math.sin(x * 12) * 2) * smoothstep(-y, 0.05, 0.3),
  ink: (x, y) => {
    const star = Math.max(...[[0.05, 0.36], [-0.13, 0.30], [0.19, 0.27], [-0.25, 0.20], [0.29, 0.13], [-0.03, 0.22], [0.11, 0.44]].map(([a, b], i) => bump(Math.hypot(x - a!, y - b!), 0.009 + 0.004 * (i % 2))));
    return mix('#0c1a3c', '#1f5c8c', smoothstep(-y, 0.0, 0.34) * 0.9 + 0.12 * Math.sin(y * 34 + Math.sin(x * 12) * 2)).lerp(other.set('#c8f0ff'), clamp(star * 1.6 - 0.2, 0, 1));
  },
  more: (on) => [
    ...both((s) => eye(on, s * 0.165, 0.035, 0.088, '#f4fbff', null, 1, 0.95)),
    // The wave that wraps it: curls of foam.
    ...Array.from({ length: 13 }, (_, i): Part[] => {
      const k = i / 12, a = (k - 0.5) * 3.5, x = Math.sin(a) * 0.45, y = -0.24 - 0.13 * Math.cos(a), z = 0.12 + 0.20 * Math.cos(a), q = i % 2;
      return [
        paint(cord([[x - 0.06, y - 0.10, z - 0.03], [x, y - 0.02, z + 0.03], [x + 0.045, y + 0.055 + q * 0.03, z + 0.05], [x + 0.095, y + 0.045 + q * 0.03, z + 0.045], [x + 0.080, y + 0.005 + q * 0.03, z + 0.05]], (t) => 0.050 * (1 - t * 0.72), 16, 9, false, (t) => mix('#1a6ea8', '#dff6ff', Math.pow(t, 0.8))), '#ffffff', 0.15, '#4ab8e8', 0.18),
        paint(ball([x + 0.03, y + 0.02, z + 0.06], 0.026 - 0.006 * q, [1, 1, 0.8], 9), '#ffffff', 0.4, '#bfeaff', 0.25), paint(ball([x - 0.02, y - 0.03, z + 0.055], 0.018, [1, 1, 0.8], 8), '#f2fbff', 0.4, '#bfeaff', 0.25),
      ];
    }).flat(),
    ...[[-0.40, 0.10, 0.032], [0.42, 0.18, 0.024], [0.36, 0.32, 0.017], [-0.34, 0.30, 0.019]].map(([x, y, r]): Part => paint(ball([x!, y!, 0.17], r!, [0.8, 1.2, 0.8], 10), '#a8e6ff', 0.05, '#4ab8e8', 0.5)),
    // A lamp of the deep on its brow.
    paint(cord([on(0, 0.40, -0.01), [0, 0.60, 0.22], [0.015, 0.66, 0.36], [0.02, 0.585, 0.43]], (t) => 0.017 * (1.15 - t * 0.7), 18, 8), '#16305c', 0.3), paint(ball([0.02, 0.55, 0.435], 0.042, [1, 1.1, 1], 14), '#bff8ff', 0.05, '#5ae8ff', 0.95),
  ],
});

export const PIT_MASKS: Readonly<Record<string, { make: () => Part[]; cord: string; side: number }>> = {
  abyss_mask_kappa: { make: kappa, cord: '#2f8f5a', side: 1 }, abyss_mask_tengu: { make: tengu, cord: '#e8732a', side: 1 }, abyss_mask_bakeneko: { make: bakeneko, cord: '#7a4ac8', side: 1 },
  abyss_mask_nurikabe: { make: nurikabe, cord: '#7a705c', side: 1 }, abyss_mask_jorogumo: { make: jorogumo, cord: '#d8123c', side: 1 }, abyss_mask_umibozu: { make: umibozu, cord: '#2a78b8', side: 1 },
};

/** The blade of the abyss: night steel with a sky of light down its middle, a whirl for a guard, a flame that never went out. */
export function abyssBlade(): Part[] {
  const line = new THREE.CatmullRomCurve3([[0, 0.16, 0], [0, 0.50, 0.010], [0, 0.86, -0.030], [0, 1.16, -0.115]].map((p) => new THREE.Vector3(...(p as V3)))), p = new THREE.Vector3(), t = new THREE.Vector3();
  const wave = (u: number) => 0.30 + 0.16 * Math.sin(u * 36) * Math.sin(u * 11 + 1);
  const face = (s: number) => sheet(60, 12, (u, k) => {
    line.getPointAt(u, p); line.getTangentAt(u, t);
    // From the back (k 0) to the edge (k 1), ridged in the middle; the tip runs to a point.
    const tip = u > 0.90 ? Math.sqrt(Math.max(0, 1 - ((u - 0.90) / 0.10) ** 2)) : 1, w = (0.050 - 0.010 * u) * tip, q = -w + k * w * 2 - (1 - tip) * 0.028;
    return [s * 0.0145 * tip * (k < 0.36 ? 0.75 + k * 0.7 : 1 - (k - 0.36) / 0.64), p.y - t.z * q, p.z + t.y * q];
  }, (u, k) => k > 1 - wave(u) ? mix('#7ea8ff', '#ffffff', (k - 1 + wave(u)) * 3) : mix('#141232', '#5a3fc8', 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(u * 17 + k * 6)), 3)), s > 0);
  const parts: Part[] = [paint(face(1), '#ffffff', 0.12, '#4a5cff', 0.42), paint(face(-1), '#ffffff', 0.12, '#4a5cff', 0.42)];
  // Stars set in the steel, wisps that rise from the back.
  for (let i = 0; i < 7; i++) { line.getPointAt(0.10 + i * 0.125, p); parts.push(...both((s) => [paint(ball([s * 0.0135, p.y, p.z - 0.012 + 0.010 * (i % 2)], 0.0075 - 0.0005 * i, [0.5, 1.4, 1], 7), '#e8f2ff', 0.1, '#bcd4ff', 1)])); }
  const fire = blend([[0, '#3a2ad0'], [0.5, '#5a9cff'], [1, '#e8fbff']]);
  for (let i = 0; i < 6; i++) { const u = 0.14 + i * 0.145, l = 0.10 + 0.05 * ((i * 5) % 3) / 2; line.getPointAt(u, p); const z = p.z - 0.045; parts.push(paint(cord([[0, p.y - 0.03, z + 0.012], [0.006, p.y + l * 0.35, z - 0.040], [-0.006, p.y + l, z - 0.034 - 0.02 * (i % 2)]], (q) => 0.017 * Math.sin(PI * Math.pow(1 - q, 1.4) * 0.9 + 0.2) * (1 - q * 0.5), 10, 7, false, (q) => fire(q)), '#ffffff', 0.4, '#5a8cff', 0.85)); }
  // The guard: a whirl of five waves in gold, on lacquer.
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, at = (r: number, d: number): V3 => [Math.sin(a + d) * r, 0.143, Math.cos(a + d) * r]; parts.push(gold(cord([at(0.030, 0), at(0.072, 0.35), at(0.105, 0.95), at(0.085, 1.45), at(0.070, 1.25)], (q) => 0.0135 * (1 - q * 0.55), 18, 8))); }
  parts.push(paint(new THREE.CylinderGeometry(0.074, 0.074, 0.016, 34).translate(0, 0.143, 0), '#1b1430', 0.2, '#3a2a8a', 0.3), gold(new THREE.CylinderGeometry(0.030, 0.034, 0.035, 20).translate(0, 0.168, 0)));
  // Grip wound with violet silk over pearl skin, a head of gold, a long tassel.
  parts.push(paint(new THREE.CylinderGeometry(0.0265, 0.0265, 0.36, 18).translate(0, -0.045, 0), '#e8e2f4', 0.6));
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) parts.push(paint(cord([0, 0.25, 0.5, 0.75, 1].map((q): V3 => { const a = s * q * PI + (i % 2 ? PI / 2 : -PI / 2); return [Math.cos(a) * 0.0285, -0.215 + (i + q) * 0.0375, Math.sin(a) * 0.0285]; }), 0.0078, 8, 6), '#4a2f9a', 0.55, '#4a2f9a', 0.12));
  parts.push(gold(new THREE.CylinderGeometry(0.032, 0.028, 0.030, 18).translate(0, -0.232, 0)), paint(ball([0, -0.252, 0], 0.020, [1, 0.7, 1], 12), '#7ad0ff', 0.05, '#4a9cff', 0.8));
  parts.push(paint(cord([[0, -0.235, 0.028], [0.02, -0.29, 0.055], [0.01, -0.35, 0.05]], 0.006, 10, 6), '#6a4ae0', 0.5), ...tassel([0.01, -0.36, 0.05], 0.15, '#6a4ae0', '#b8a4ff'));
  return parts;
}
