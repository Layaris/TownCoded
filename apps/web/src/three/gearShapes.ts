import * as THREE from 'three';
import { paintParts } from './painted';

/**
 * What a spirit wears to walk on the island: winged shoes, feathers, the fan of the tengu, the paper umbrella, the flying cloud.
 * Drawn in code, each one a single mesh with the shared paint. Sizes in tiles.
 */
export type Part = Parameters<typeof paintParts>[0][number];
export type V3 = [number, number, number];
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;
const c1 = new THREE.Color();

/** A surface of rows and columns: `at(u, v)` gives the place, `color(u, v)` its colour. */
export function sheet(steps: number | readonly number[], cols: number, at: (u: number, v: number, row: number) => V3, color?: (u: number, v: number) => THREE.Color, flip = false) {
  const position: number[] = [], paint: number[] = [], index: number[] = [];
  const us = typeof steps === 'number' ? Array.from({ length: steps + 1 }, (_, i) => i / steps) : steps, rows = us.length - 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    position.push(...at(us[i]!, j / cols, i));
    if (color) paint.push(...color(us[i]!, j / cols).toArray());
    if (i === rows || j === cols) continue;
    const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
    index.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Closed all around: the two sides of the seam share their normals, so it does not show.
  const n = g.attributes.normal!, p = g.attributes.position!, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const s = i * (cols + 1), e = s + cols;
    if (a.fromBufferAttribute(p, s).distanceTo(b.fromBufferAttribute(p, e)) > 1e-5) continue;
    a.fromBufferAttribute(n, s).add(b.fromBufferAttribute(n, e)).normalize();
    for (const k of [s, e]) n.setXYZ(k, a.x, a.y, a.z);
  }
  return g;
}

/** A cord through the points, with a width that can change along it. */
export function cord(points: V3[], width: number | ((t: number) => number), n = 16, sides = 7, closed = false, color?: (t: number, a: number) => THREE.Color) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  const { normals, binormals } = curve.computeFrenetFrames(n, closed);
  const p = new THREE.Vector3();
  // An open cord ends in a small round tip.
  const steps = Array.from({ length: n + 1 }, (_, i) => i / n);
  return sheet(closed ? steps : [0, ...steps, 1], sides, (u, v, row) => {
    const i = Math.round(u * n), a = v * TAU, w = !closed && (row === 0 || row === n + 2) ? 0 : typeof width === 'number' ? width : width(u);
    curve.getPointAt(Math.min(u, 1), p);
    const x = Math.cos(a) * w, y = Math.sin(a) * w;
    return [p.x + normals[i]!.x * x + binormals[i]!.x * y, p.y + normals[i]!.y * x + binormals[i]!.y * y, p.z + normals[i]!.z * x + binormals[i]!.z * y];
  }, color, true);
}

/** Two strands twisted together in a ring: straw rope. */
export function rope(points: V3[], width: number, twists: number, n: number, sides: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), true);
  const { normals, binormals } = curve.computeFrenetFrames(n, true);
  return [0, 1].map((k) => {
    const line: V3[] = [];
    for (let i = 0; i < n; i++) {
      const p = curve.getPointAt(i / n), a = (i / n) * twists * TAU + k * Math.PI;
      p.addScaledVector(normals[i]!, Math.cos(a) * width * 0.5).addScaledVector(binormals[i]!, Math.sin(a) * width * 0.5);
      line.push([p.x, p.y, p.z]);
    }
    return cord(line, width * 0.62, n, sides, true);
  });
}

export const ball = (at: V3, r: number, squash: V3 = [1, 1, 1], detail = 12) => new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7)).scale(...squash).translate(...at);

/** A real feather: a curved vane with barbs that part here and there, thicker by its shaft. `ink` gives the colour along (0 quill, 1 tip). */
export function feather(long: number, wide: number, bend: number, ink: (t: number, across: number) => THREE.Color, seed = 0, rows = 30, cols = 6) {
  const parted = rows > 20 ? 1 : 0;
  const width = (t: number, left: boolean) => wide * (left ? 0.62 : 1) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.62) * 0.985 + 0.012)), 0.62);
  // Where the barbs part, the edge goes in.
  const split = (t: number, left: boolean) => 1 - parted * (0.30 * Math.max(0, 1 - Math.abs(t - (left ? 0.44 : 0.66) - Math.sin(seed * 3.1) * 0.08) / 0.05) + 0.16 * Math.max(0, 1 - Math.abs(t - (left ? 0.72 : 0.36) + Math.cos(seed) * 0.05) / 0.04));
  const place = (t: number, k: number, face: number): V3 => {
    const w = k * width(t, k < 0) * split(t, k < 0);
    // The barbs run up and outwards, the whole thing bows.
    const y = t * long + Math.abs(k) * wide * 0.36 * (1 - t);
    const cup = -Math.abs(w) * Math.abs(w) * 1.5 / Math.max(wide, 0.01) * 0.3;
    return [w + bend * t * t * long, y, cup + 0.07 * long * Math.sin(t * Math.PI) + face * 0.007 * (1 - Math.abs(k)) * (1 - t * 0.6) + 0.0035 * Math.sin((t * 34 - Math.abs(k) * 3) * 2) * Math.abs(k)];
  };
  return [1, -1].map((face) => sheet(rows, cols, (u, v) => place(u, v * 2 - 1, face), (u, v) => ink(u, v * 2 - 1), face > 0));
}
export const quill = (long: number, bend: number, from = -0.16, thick = 0.0105): THREE.BufferGeometry =>
  cord([0, 0.25, 0.5, 0.75, 1].map((k): V3 => {
    const t = from + (0.96 - from) * k, s = Math.max(t, 0);
    return [bend * s * s * long, t * long, 0.07 * long * Math.sin(Math.max(0, t) * Math.PI) + 0.004];
  }), (t) => thick * (1 - t * 0.75), 14, 6);

export const blend = (stops: [number, string][]) => {
  const list = stops.map(([t, c]) => [t, new THREE.Color(c)] as const);
  return (t: number, out = new THREE.Color()) => {
    let i = 1;
    while (i < list.length - 1 && t > list[i]![0]) i++;
    const [a, from] = list[i - 1]!, [b, to] = list[i]!;
    return out.copy(from).lerp(to, smoothstep(t, a, b));
  };
};
const stripes = (t: number, k: number) => 0.93 + 0.07 * Math.sin((t * 40 - Math.abs(k) * 4) * 2);

// --- shoes --------------------------------------------------------------------------------------------------------------
/** The outline of a sole: narrower at the heel, `a` around. */
const outline = (a: number, k = 1, y = 0): V3 => {
  const s = Math.sin(a), c = Math.cos(a);
  return [Math.sign(s) * Math.pow(Math.abs(s), 0.85) * (0.142 + 0.012 * c) * k, y, 0.03 + Math.sign(c) * Math.pow(Math.abs(c), 0.9) * 0.232 * k];
};
/** Slab with soft edges, from y0 to y1. */
function slab(y0: number, y1: number, k = 1, grain = false) {
  const h = y1 - y0, r = Math.min(0.012, h * 0.35);
  const rows: [number, number][] = [[0, y0], [0.94, y0], [0.99, y0 + r], [1, y0 + h * 0.5], [0.99, y1 - r], [0.94, y1], [0.6, y1], [0.3, y1], [0, y1]];
  return sheet(rows.length - 1, 40, (u, v) => {
    const [f, y] = rows[Math.round(u * (rows.length - 1))]!;
    return outline(v * TAU, k * f, y);
  }, grain ? (_, v) => c1.setScalar(0.9 + 0.1 * Math.sin(Math.sin(v * TAU) * 46)) : undefined, true);
}
/** Four feathers opening like a small wing behind the ankle. */
function wing(side: number, ink: (t: number, k: number) => THREE.Color, glow: string, shine: number, long: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const l = long * (1 - i * 0.14);
    for (const g of feather(l, 0.060 - i * 0.004, 0.24, ink, i, 12, 4)) {
      // Standing on the quill, laid back, then opened like a fan.
      g.rotateY(-Math.PI / 2).rotateX(-0.42 - i * 0.34).rotateY(side * (-0.72 - i * 0.05)).translate(side * (0.150 + i * 0.004), 0.120 - i * 0.012, 0.0 - i * 0.014);
      parts.push({ geometry: g, color: '#ffffff', roughness: 0.6, glow, shine });
    }
  }
  return parts;
}
function waraji(side: number) {
  const parts: Part[] = [];
  const straw = (geometry: THREE.BufferGeometry, color = '#dcbf82') => parts.push({ geometry, color, roughness: 0.92 });
  // A sole of rope: turns of straw from the edge to the middle, over a darker mat.
  straw(slab(0.002, 0.036, 0.97), '#a98650');
  for (const [k, y, w] of [[1, 0.024, 0.026], [0.82, 0.034, 0.021], [0.66, 0.035, 0.021], [0.50, 0.035, 0.021], [0.34, 0.035, 0.021], [0.18, 0.035, 0.021], [0.05, 0.035, 0.020]] as const)
    for (const [i, g] of rope(Array.from({ length: 14 }, (_, i) => outline((i / 14) * TAU, k, y)), w, Math.round((k === 1 ? 18 : 22) * k) + 3, Math.round((k === 1 ? 66 : 48) * k) + 12, k === 1 ? 4 : 3).entries()) straw(g, i ? '#e6cb90' : '#cfae6c');
  // Teal cords: over the foot, around the ankle, with a knot in front.
  const teal = (geometry: THREE.BufferGeometry, color = '#36a593') => parts.push({ geometry, color, roughness: 0.6 });
  for (const s of [-1, 1]) {
    teal(cord([[0, 0.05, 0.215], [s * 0.06, 0.135, 0.17], [s * 0.135, 0.13, 0.08], [s * 0.150, 0.045, 0.0]], 0.019, 16, 8));
    teal(cord([[s * 0.147, 0.045, 0.09], [s * 0.120, 0.150, 0.10], [0, 0.178, 0.115]], 0.0145, 12, 7), '#2b8c7e');
    teal(cord([[s * 0.148, 0.045, -0.08], [s * 0.152, 0.115, -0.05], [s * 0.146, 0.175, 0.03]], 0.0145, 10, 7), '#2b8c7e');
    teal(cord([[0, 0.182, 0.125], [s * 0.040, 0.215, 0.140], [s * 0.066, 0.185, 0.145], [s * 0.030, 0.172, 0.138], [0, 0.182, 0.128]], 0.0105, 14, 6), '#55c4b0');
    teal(cord([[0, 0.180, 0.13], [s * 0.026, 0.150, 0.160], [s * 0.040, 0.105, 0.180]], (t) => 0.0105 + t * 0.004, 8, 6), '#55c4b0');
  }
  teal(ball([0, 0.182, 0.134], 0.018), '#7fe0cc');
  const ink = blend([[0, '#ffffff'], [0.55, '#f4fffb'], [1, '#8fdccb']]);
  parts.push(...wing(side, (t, k) => ink(t).multiplyScalar(stripes(t, k)), '#bff5e8', 0.16, 0.38));
  return paintParts(parts);
}
/** The top of a geta: one board, its grain running from heel to toe, bent around a knot. */
function board(y: number) {
  const dark = new THREE.Color('#5d2c1b'), light = new THREE.Color('#a8603c');
  const at = (u: number, v: number): [number, number] => {
    const c = Math.max(-1, Math.min(1, u * 2 - 1)), k = 0.93, s = Math.sqrt(1 - Math.pow(Math.abs(c), 2 / 0.9));
    return [(v * 2 - 1) * Math.pow(Math.max(0, s), 0.85) * (0.142 + 0.012 * c) * k, 0.03 + c * 0.232 * k];
  };
  return sheet(30, 34, (u, v) => { const [x, z] = at(u, v); return [x, y, z]; }, (u, v) => {
    const [x, z] = at(u, v), knot = Math.exp(-((x + 0.03) ** 2 * 900 + (z + 0.06) ** 2 * 260));
    const line = Math.sin(x * 210 + Math.sin(z * 13) * 1.6 + knot * 7) * 0.5 + 0.5;
    return c1.copy(dark).lerp(light, Math.min(1, 0.22 + 0.62 * line * line + 0.10 * Math.sin(x * 61 + z * 7))).multiplyScalar(1 - 0.45 * knot);
  }, false);
}
function geta(side: number) {
  const parts: Part[] = [];
  // Lacquered wood on two teeth, a line of gold around the board.
  parts.push({ geometry: slab(0.062, 0.104, 0.98, true), color: '#7a4632', roughness: 0.38 });
  parts.push({ geometry: cord(Array.from({ length: 20 }, (_, i) => outline((i / 20) * TAU, 0.985, 0.084)), 0.0062, 60, 5, true), color: '#f2c24e', roughness: 0.3, metalness: 0.45 });
  parts.push({ geometry: board(0.1045), color: '#ffffff', roughness: 0.3 });
  // A bolt of thunder inlaid in gold where the heel rests, and a second thread of gold inside the edge.
  parts.push({ geometry: cord(Array.from({ length: 20 }, (_, i) => outline((i / 20) * TAU, 0.86, 0.1045)), 0.0022, 60, 4, true), color: '#f2c24e', roughness: 0.28, metalness: 0.6 });
  const zig = new THREE.Shape([[0.012, 0.062], [-0.030, -0.006], [-0.004, -0.004], [-0.016, -0.060], [0.030, 0.012], [0.006, 0.010], [0.034, 0.062]].map(([x, y]) => new THREE.Vector2(x! * side, y!)));
  parts.push({ geometry: new THREE.ExtrudeGeometry(zig, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 }).rotateX(-Math.PI / 2).translate(0, 0.1045, -0.085), color: '#ffd35e', roughness: 0.26, metalness: 0.6 });
  for (const z of [-0.075, 0.125]) {
    const tooth = new THREE.BoxGeometry(0.235, 0.07, 0.05, 1, 3, 1), p = tooth.attributes.position!;
    // Wider where it touches the ground.
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1.05 - (p.getY(i) + 0.035) * 1.3));
    tooth.computeVertexNormals();
    parts.push({ geometry: tooth.translate(0, 0.034, z), color: '#54301f', roughness: 0.6 });
  }
  const gold = (geometry: THREE.BufferGeometry, color = '#ffc93f') => parts.push({ geometry, color, roughness: 0.42, metalness: 0.2, glow: color, shine: 0.14 });
  for (const s of [-1, 1]) {
    gold(cord([[0, 0.10, 0.205], [s * 0.062, 0.182, 0.165], [s * 0.132, 0.178, 0.085], [s * 0.142, 0.10, 0.005]], (t) => 0.023 - 0.004 * Math.abs(t - 0.5), 18, 8));
    // Stitches along the strap.
    for (let i = 1; i < 9; i++) {
      const p = new THREE.CatmullRomCurve3([[0, 0.10, 0.205], [s * 0.062, 0.182, 0.165], [s * 0.132, 0.178, 0.085], [s * 0.142, 0.10, 0.005]].map((q) => new THREE.Vector3(...(q as V3)))).getPointAt(i / 9.5);
      parts.push({ geometry: ball([p.x + s * 0.004, p.y + 0.0195, p.z + 0.006], 0.0046, [1, 0.7, 1], 6), color: '#fff6d2', roughness: 0.5 });
    }
  }
  parts.push({ geometry: ball([0, 0.112, 0.206], 0.020), color: '#c8372f', roughness: 0.4 });
  const ink = blend([[0, '#fff3b8'], [0.5, '#ffd34f'], [1, '#f08a1e']]);
  parts.push(...wing(side, (t, k) => ink(t).multiplyScalar(stripes(t, k)), '#ffb52e', 0.26, 0.39));
  return paintParts(parts);
}

// --- feathers -----------------------------------------------------------------------------------------------------------
function charm(ink: (t: number, k: number) => THREE.Color, small: (t: number, k: number) => THREE.Color, tie: string) {
  const parts: Part[] = [];
  for (const g of feather(0.68, 0.098, 0.10, ink, 1)) parts.push({ geometry: g, color: '#ffffff', roughness: 0.55 });
  parts.push({ geometry: quill(0.68, 0.10), color: '#efe2c2', roughness: 0.45 });
  for (const g of feather(0.40, 0.066, -0.14, small, 4)) parts.push({ geometry: g.rotateZ(0.34).translate(-0.006, 0.0, 0.034), color: '#ffffff', roughness: 0.55 });
  parts.push({ geometry: quill(0.40, -0.14, -0.2, 0.008).rotateZ(0.34).translate(-0.006, 0.0, 0.034), color: '#efe2c2', roughness: 0.45 });
  // Down where the feathers begin.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    parts.push({ geometry: new THREE.ConeGeometry(0.018, 0.085, 5).translate(0, 0.035, 0).rotateZ(Math.sin(a) * 0.75).rotateX(Math.cos(a) * 0.5).translate(0, 0.0, 0.006), color: '#fffaf0', roughness: 0.9 });
  }
  // A cord wound three times, a gold pearl, a tassel.
  for (let i = 0; i < 3; i++) parts.push({ geometry: new THREE.TorusGeometry(0.021, 0.0085, 6, 14).rotateX(Math.PI / 2).translate(0, -0.012 - i * 0.015, 0.006), color: tie, roughness: 0.6 });
  parts.push({ geometry: ball([0, -0.078, 0.006], 0.036), color: '#f4bf42', roughness: 0.24, metalness: 0.45, glow: '#e9a72c', shine: 0.12 });
  parts.push({ geometry: new THREE.TorusGeometry(0.036, 0.0052, 6, 18).rotateX(Math.PI / 2).translate(0, -0.078, 0.006), color: '#b97d1c', roughness: 0.35, metalness: 0.4 });
  parts.push({ geometry: ball([0, -0.122, 0.006], 0.017), color: tie, roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    parts.push({ geometry: cord([[0, -0.125, 0.006], [Math.cos(a) * 0.013, -0.165, 0.006 + Math.sin(a) * 0.013], [Math.cos(a) * 0.020, -0.225 - 0.008 * (i % 2), 0.006 + Math.sin(a) * 0.020]], 0.0072, 6, 5), color: tie, roughness: 0.7 });
  }
  return paintParts(parts);
}
const crane = () => {
  const ink = blend([[0, '#fffdf6'], [0.6, '#f7f4ec'], [0.74, '#3b4458'], [1, '#161b28']]), small = blend([[0, '#fffdf6'], [1, '#e2e6ee']]);
  return charm((t, k) => ink(t + Math.abs(k) * 0.05).multiplyScalar(stripes(t, k)), (t, k) => small(t).multiplyScalar(stripes(t, k)), '#c23b34');
};
const tengu = () => {
  const ink = blend([[0, '#ff7a4a'], [0.35, '#dc2f2c'], [0.68, '#a31622'], [0.8, '#2b1620'], [1, '#160d14']]), small = blend([[0, '#ff9a55'], [0.7, '#d8332c'], [1, '#7c1220']]);
  return charm((t, k) => ink(t + Math.abs(k) * 0.05).multiplyScalar(stripes(t, k)), (t, k) => small(t).multiplyScalar(stripes(t, k)), '#e9b949');
};

// --- the fan of the tengu --------------------------------------------------------------------------------------------------
function fan() {
  const parts: Part[] = [];
  const green = blend([[0, '#1f5c3d'], [0.45, '#2f8a55'], [0.85, '#69b85f'], [1, '#c5dc7a']]);
  for (let i = -4; i <= 4; i++) {
    const long = 0.66 - Math.abs(i) * 0.042, wide = 0.090 - Math.abs(i) * 0.005, turn = -i * 0.33;
    // One lobe: folded along its rib, its border cut in teeth, its tip bending back.
    const lobe = (face: number) => sheet(27, 4, (u, v): V3 => {
      const k = v * 2 - 1, body = Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.8) * 0.97 + 0.03)), 0.7);
      const teeth = u > 0.35 ? 1 - 0.13 * ((u * 9 + 1e-6) % 1) : 1;
      return [k * wide * Math.max(body, 0.22 * (1 - u)) * teeth, 0.03 + u * long, Math.abs(k) * 0.022 * body - 0.10 * u * u * long + face * 0.004 * (1 - Math.abs(k)) + (i % 2 ? 0.016 : 0)];
    }, (u, v) => green(clamp(u * 0.85 + Math.abs(v * 2 - 1) * 0.12, 0, 1)).multiplyScalar(0.92 + 0.08 * Math.cos((u * 16 - Math.abs(v * 2 - 1) * 2.4) * TAU * 0.5)), face > 0);
    for (const face of [1, -1]) parts.push({ geometry: lobe(face).rotateZ(turn), color: '#ffffff', roughness: 0.5 });
    parts.push({ geometry: cord([0, 0.33, 0.66, 0.97].map((u): V3 => [0, 0.03 + u * long, -0.10 * u * u * long + 0.008 + (i % 2 ? 0.016 : 0)]), (t) => 0.0088 * (1 - t * 0.8), 10, 5).rotateZ(turn), color: '#a9d08a', roughness: 0.55 });
  }
  // Where the lobes meet: a gold plate with the crest of three commas, on both sides.
  for (const s of [-1, 1]) {
    parts.push({ geometry: new THREE.CylinderGeometry(0.066, 0.072, 0.018, 26).rotateX(Math.PI / 2).translate(0, 0.025, s * 0.026 + 0.004), color: '#f0b73c', roughness: 0.28, metalness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      parts.push({ geometry: cord([0, 0.33, 0.66, 1].map((k): V3 => [Math.cos(a + k * 1.5) * lerp(0.022, 0.044, k), 0.025 + Math.sin(a + k * 1.5) * lerp(0.022, 0.044, k), s * 0.036 + 0.004]), (t) => 0.0125 * (1 - t * 0.85), 9, 6), color: '#8e2a26', roughness: 0.45 });
    }
  }
  // Handle of pale wood, bound with red cord, gold at the end, a tassel.
  parts.push({ geometry: cord([[0, 0.0, 0], [0, -0.18, 0.004], [0, -0.40, 0]], (t) => 0.024 - 0.005 * Math.sin(t * Math.PI), 12, 10), color: '#e8cf9c', roughness: 0.5 });
  for (let i = 0; i < 9; i++) parts.push({ geometry: new THREE.TorusGeometry(0.0235, 0.0078, 6, 14).rotateX(Math.PI / 2 + (i % 2 ? 0.16 : -0.16)).translate(0, -0.105 - i * 0.0155, 0.003), color: i % 2 ? '#c8372f' : '#a52a2a', roughness: 0.65 });
  parts.push({ geometry: ball([0, -0.405, 0], 0.033, [1, 0.85, 1]), color: '#f0b73c', roughness: 0.28, metalness: 0.5 });
  parts.push({ geometry: ball([0.0, -0.446, 0.0], 0.019), color: '#c8372f', roughness: 0.6 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    parts.push({ geometry: cord([[0, -0.45, 0], [Math.cos(a) * 0.014, -0.5, Math.sin(a) * 0.014], [Math.cos(a) * 0.021, -0.575 - 0.008 * (i % 2), Math.sin(a) * 0.021]], 0.0078, 6, 5), color: i % 2 ? '#d8433a' : '#b52f2b', roughness: 0.7 });
  }
  return paintParts(parts);
}

// --- the paper umbrella -----------------------------------------------------------------------------------------------------
const RIBS = 16;
const PAPER = blend([[0, '#8e1f22'], [0.12, '#c73530'], [0.55, '#d8463a'], [1, '#cf3b33']]);
/** Rows of the paper: two close together where the colour changes, so that the borders are sharp. */
const RINGS = [0, 0.03, 0.08, 0.16, 0.25, 0.35, 0.45, 0.53, 0.565, 0.572, 0.584, 0.59, 0.602, 0.66, 0.73, 0.79, 0.802, 0.86, 0.92, 0.955, 0.962, 1];
/** Colour of the paper at `r` from the tip: a cream moon ring, a thin line of gold by the border. */
function paper(r: number, lit = 1) {
  const band = smoothstep(r, 0.590, 0.602) * (1 - smoothstep(r, 0.790, 0.802));
  PAPER(r, c1);
  c1.lerp(gold, Math.max(smoothstep(r, 0.565, 0.572) * (1 - smoothstep(r, 0.584, 0.590)), smoothstep(r, 0.955, 0.962)));
  c1.lerp(cream, band);
  return c1.multiplyScalar(lit);
}
const cream = new THREE.Color('#fbeccb'), gold = new THREE.Color('#e6b04a');
const bamboo = (from: V3, to: V3, w: number) => cord([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], w, 26, 9, false, (t) => c1.set('#a5703c').multiplyScalar(0.94 + 0.10 * Math.sin(t * 9) - 0.34 * Math.max(0, 1 - Math.abs(((t * 6) % 1) - 0.5) / 0.05)));
function open() {
  const parts: Part[] = [];
  const TOP = 0.19, DROP = 0.36, R = 1.0;
  const high = (r: number) => TOP - DROP * (0.86 * r + 0.14 * r * r);
  // Between two ribs the paper sinks, and its border is a shallow arch.
  const dip = (a: number) => { const k = Math.abs(((a * RIBS) / TAU) % 1 - 0.5) * 2; return 1 - k * k; };
  for (const inside of [false, true]) {
    const geometry = sheet(RINGS, RIBS * 6, (u, v) => {
      const a = v * TAU, r = u * R * (1 - 0.035 * dip(a) * u);
      return [Math.sin(a) * r, high(u) - 0.030 * dip(a) * u - (inside ? 0.006 : 0), Math.cos(a) * r];
    }, (u, v) => paper(u, (inside ? 1.02 : 1) * (0.93 + 0.07 * (1 - dip(v * TAU)))), inside);
    parts.push({ geometry, color: '#ffffff', roughness: inside ? 0.85 : 0.5, glow: inside ? '#7c2a1c' : '#000000', shine: inside ? 0.35 : 0 });
  }
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * TAU, s = Math.sin(a), c = Math.cos(a);
    parts.push({ geometry: cord([0.03, 0.35, 0.7, 1.012].map((r): V3 => [s * r, high(r) - 0.014, c * r]), 0.0085, 8, 5), color: '#b98a52', roughness: 0.6 });
    // Struts from the ring that slides on the pole.
    parts.push({ geometry: cord([[s * 0.036, -0.285, c * 0.036], [s * 0.27, -0.165, c * 0.27], [s * 0.50, high(0.5) - 0.018, c * 0.50]], 0.0068, 5, 5), color: '#d2a76c', roughness: 0.6 });
    parts.push({ geometry: ball([s * 1.012, high(1.012) - 0.012, c * 1.012], 0.0135, [1, 1, 1], 7), color: '#7a2320', roughness: 0.4 });
  }
  // Threads in two colours cross the struts, as inside the old umbrellas.
  for (const [r, y, color] of [[0.17, -0.218, '#e8b84a'], [0.21, -0.198, '#3f9c8c'], [0.25, -0.178, '#e8b84a']] as const)
    parts.push({ geometry: cord(Array.from({ length: RIBS * 2 }, (_, i) => { const a = (i / RIBS / 2) * TAU, k = i % 2 ? 0.93 : 1.04; return [Math.sin(a) * r * k, y + (i % 2 ? 0.008 : 0), Math.cos(a) * r * k] as V3; }), 0.0045, RIBS * 4, 4, true), color, roughness: 0.7 });
  parts.push({ geometry: new THREE.CylinderGeometry(0.040, 0.044, 0.07, 14).translate(0, -0.285, 0), color: '#5a3426', roughness: 0.4 });
  parts.push({ geometry: new THREE.CylinderGeometry(0.036, 0.040, 0.06, 14).translate(0, 0.13, 0), color: '#5a3426', roughness: 0.4 });
  parts.push(...cap(TOP));
  parts.push({ geometry: bamboo([0, TOP, 0], [0, -1.27, 0], 0.0205), color: '#ffffff', roughness: 0.45 }, ...grip(-1.27));
  return paintParts(parts);
}
/** The oiled paper hood on the tip, tied with a cord. */
function cap(y: number): Part[] {
  const hood = sheet([0, 0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.86, 0.87, 1], 32, (u, v, row) => {
    const a = v * TAU, r = row === 0 ? 0 : [0.016, 0.026, 0.034, 0.036, 0.034, 0.046, 0.064, 0.083, 0.100][Math.round(u * 8)]! * (1 + 0.10 * u * Math.cos(a * 8));
    return [Math.sin(a) * r, y + [0.145, 0.135, 0.11, 0.075, 0.052, 0.036, 0.022, 0.004, -0.016][Math.round(u * 8)]!, Math.cos(a) * r];
  }, (u) => c1.set(u > 0.85 ? '#e6b04a' : '#3a2220'));
  return [{ geometry: hood, color: '#ffffff', roughness: 0.38 }, { geometry: new THREE.TorusGeometry(0.036, 0.0088, 6, 18).rotateX(Math.PI / 2).translate(0, y + 0.052, 0), color: '#e8b84a', roughness: 0.4, metalness: 0.3 }];
}
function grip(y: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 12; i++) parts.push({ geometry: new THREE.TorusGeometry(0.0235, 0.0080, 5, 12).rotateX(Math.PI / 2 + (i % 2 ? 0.14 : -0.14)).translate(0, y + 0.03 + i * 0.0155, 0), color: i % 2 ? '#2b1c1a' : '#402824', roughness: 0.6 });
  parts.push({ geometry: ball([0, y + 0.004, 0], 0.030, [1, 0.8, 1]), color: '#e8b84a', roughness: 0.3, metalness: 0.45 });
  return parts;
}
/** Furled: the paper folded in between the ribs, a cord around it. */
function closed() {
  const parts: Part[] = [];
  const TOP = 0.475, LONG = 0.95;
  const geometry = sheet(RINGS, RIBS * 4, (u, v) => {
    const a = v * TAU + u * 0.10, fold = Math.abs(((v * RIBS) % 1) - 0.5) * 2;
    // Slim at the tip, fuller by the border, gathered where the cord holds it.
    const r = (0.022 + 0.072 * Math.pow(u, 0.7)) * (0.70 + 0.42 * fold) * (1 - 0.16 * Math.exp(-(((u - 0.72) / 0.05) ** 2)));
    return [Math.sin(a) * r, TOP - u * LONG - 0.012 * (1 - fold) * u, Math.cos(a) * r];
  }, (u, v) => paper(u, 0.62 + 0.44 * Math.abs(((v * RIBS) % 1) - 0.5) * 2));
  parts.push({ geometry, color: '#ffffff', roughness: 0.5 });
  parts.push({ geometry: sheet(1, RIBS * 2, (u, v) => { const r = 0.088 * (1 - u); return [Math.sin(v * TAU) * r, TOP - LONG + 0.004, Math.cos(v * TAU) * r]; }), color: '#7a2320', roughness: 0.8 });
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * TAU + 0.10;
    parts.push({ geometry: ball([Math.sin(a) * 0.100, TOP - LONG + 0.004, Math.cos(a) * 0.100], 0.0125, [1, 1.3, 1], 7), color: '#c99a5e', roughness: 0.5 });
  }
  for (const y of [-0.200, -0.222]) parts.push({ geometry: new THREE.TorusGeometry(0.088, 0.0105, 6, 26).rotateX(Math.PI / 2 + (y < -0.21 ? 0.06 : -0.04)).translate(0, y, 0), color: '#e8b84a', roughness: 0.55 });
  for (const s of [-1, 1]) parts.push({ geometry: cord([[0, -0.21, 0.098], [s * 0.030, -0.180, 0.112], [s * 0.052, -0.205, 0.112], [s * 0.024, -0.222, 0.108], [0, -0.21, 0.100]], 0.0082, 12, 5), color: '#f0c662', roughness: 0.55 }, { geometry: cord([[0, -0.21, 0.10], [s * 0.018, -0.26, 0.112], [s * 0.026, -0.315, 0.112]], (t) => 0.0082 + 0.004 * t, 7, 5), color: '#f0c662', roughness: 0.55 });
  parts.push(...cap(TOP - 0.02).map((p) => ({ ...p, geometry: p.geometry.translate(0, 0, 0) })));
  parts.push({ geometry: bamboo([0, TOP - LONG + 0.02, 0], [0, -0.78, 0], 0.0205), color: '#ffffff', roughness: 0.45 }, ...grip(-0.78));
  return paintParts(parts);
}

// --- the flying cloud -------------------------------------------------------------------------------------------------------
/** Billows: place and size. They melt into each other; behind, they thin out into a tail. */
const BILLOWS: readonly (readonly [number, number, number, number])[] = [
  [0, -0.06, 0.02, 0.42], [0, -0.04, -0.30, 0.34],
  // Around the edge, big and small ones in turn.
  [0.04, -0.03, 0.44, 0.27], [-0.26, 0.0, 0.42, 0.19], [0.33, 0.0, 0.40, 0.20], [-0.47, -0.03, 0.22, 0.24], [0.52, -0.03, 0.18, 0.23], [-0.61, 0.0, -0.06, 0.19], [0.62, 0.0, -0.09, 0.19],
  [-0.46, -0.02, -0.32, 0.24], [0.45, -0.02, -0.35, 0.24], [-0.27, 0.0, -0.56, 0.20], [0.27, 0.0, -0.58, 0.19],
  // Under the feet and in the belly.
  [-0.20, 0.05, 0.12, 0.27], [0.22, 0.05, 0.05, 0.27], [-0.02, 0.06, -0.24, 0.25], [-0.20, -0.17, 0.12, 0.22], [0.22, -0.18, -0.08, 0.22], [0.0, -0.17, -0.40, 0.19],
  // The tail, rising in a curl.
  [0, 0.0, -0.70, 0.21], [0.09, 0.0, -0.86, 0.165], [-0.01, 0.03, -1.00, 0.135], [-0.07, 0.07, -1.12, 0.105], [-0.07, 0.12, -1.23, 0.082], [-0.02, 0.17, -1.32, 0.062], [0.05, 0.21, -1.37, 0.046], [0.11, 0.24, -1.38, 0.034],
];
const FLAT = 0.74, SHARP = 42;
function billow(x: number, y: number, z: number) {
  // Smooth minimum of all the balls, squashed: a spirit stands on it.
  let sum = 0;
  for (const [a, b, c, r] of BILLOWS) {
    const d = Math.sqrt((x - a) ** 2 + ((y - b) / FLAT) ** 2 + (z - c) ** 2) - r;
    if (d < 0.6) sum += Math.exp(-d * SHARP);
  }
  return sum ? -Math.log(sum) / SHARP : 0.6;
}
function cloud() {
  // Surface nets: one point in each cell the skin goes through.
  const h = 0.0365, lo: V3 = [-0.88, -0.46, -1.50], n = [48, 23, 62] as const;
  const at = (i: number, j: number, k: number) => (i * (n[1] + 1) + j) * (n[2] + 1) + k;
  const f = new Float32Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1));
  for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) f[at(i, j, k)] = billow(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const cell = new Int32Array(f.length).fill(-1), points: number[] = [], index: number[] = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    let x = 0, y = 0, z = 0, hits = 0;
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, p = [0, 0, 0], q = [0, 0, 0], u = (axis + 1) % 3, v = (axis + 2) % 3;
      p[u] = q[u] = e & 1;
      p[v] = q[v] = (e >> 1) & 1;
      q[axis] = 1;
      const a = f[at(i + p[0]!, j + p[1]!, k + p[2]!)]!, b = f[at(i + q[0]!, j + q[1]!, k + q[2]!)]!;
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      x += lerp(p[0]!, q[0]!, t);
      y += lerp(p[1]!, q[1]!, t);
      z += lerp(p[2]!, q[2]!, t);
      hits++;
    }
    if (!hits) continue;
    cell[at(i, j, k)] = points.length / 3;
    points.push(lo[0] + (i + x / hits) * h, lo[1] + (j + y / hits) * h, lo[2] + (k + z / hits) * h);
  }
  const step = [at(1, 0, 0), at(0, 1, 0), 1];
  for (let i = 1; i < n[0]; i++) for (let j = 1; j < n[1]; j++) for (let k = 1; k < n[2]; k++) for (let axis = 0; axis < 3; axis++) {
    const c = at(i, j, k), a = f[c]! < 0, b = f[c + step[axis]!]! < 0;
    if (a === b) continue;
    const u = step[(axis + 1) % 3]!, v = step[(axis + 2) % 3]!;
    const [p, q, r, s] = [cell[c]!, cell[c - u]!, cell[c - u - v]!, cell[c - v]!];
    index.push(...(a ? [p, q, r, p, r, s] : [p, r, q, p, s, r]));
  }
  const normal: number[] = [], paint: number[] = [];
  const e = 0.006, d = new THREE.Vector3(), white = new THREE.Color('#fffdf4'), honey = new THREE.Color('#ffb84a'), rose = new THREE.Color('#ee6f5e');
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i]!, points[i + 1]!, points[i + 2]!];
    d.set(billow(x + e, y, z) - billow(x - e, y, z), billow(x, y + e, z) - billow(x, y - e, z), billow(x, y, z + e) - billow(x, y, z - e)).normalize();
    normal.push(d.x, d.y, d.z);
    // Folds between two billows and the belly are warm, as if lit from inside; the tops are white.
    const fold = clamp((0.128 - billow(x + d.x * 0.14, y + d.y * 0.14, z + d.z * 0.14)) / 0.075, 0, 1);
    c1.copy(white).lerp(honey, clamp(fold * 0.95 + smoothstep(-d.y, -0.35, 0.5) * 0.85 + smoothstep(-z, 0.6, 1.4) * 0.6, 0, 1)).lerp(rose, smoothstep(-d.y, 0.1, 0.95) * 0.7);
    paint.push(c1.r, c1.g, c1.b);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  skin.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  skin.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  skin.setIndex(index);
  const parts: Part[] = [{ geometry: skin, color: '#ffffff', roughness: 0.95, glow: '#ffcf8a', shine: 0.10 }];
  // Curls of gold, as on painted screens: each lies on the skin of the cloud.
  const curl = (center: V3, look: V3, r: number, turns: number, hand: number, start: number) => {
    const land = new THREE.Vector3(...center), out = new THREE.Vector3(...look).normalize();
    // Flat on the billow it lands on.
    land.addScaledVector(out, 0.6);
    for (let k = 0; k < 40; k++) land.addScaledVector(out, -billow(land.x, land.y, land.z) * 0.8);
    const { x, y, z } = land;
    out.set(billow(x + e, y, z) - billow(x - e, y, z), billow(x, y + e, z) - billow(x, y - e, z), billow(x, y, z + e) - billow(x, y, z - e)).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(out).normalize(), up = out.clone().cross(side);
    const line: V3[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, a = start + hand * t * turns * TAU, w = r * (1 - t * 0.86);
      const p = land.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(up, Math.sin(a) * w * 0.86).addScaledVector(out, 0.1);
      for (let k = 0; k < 40; k++) p.addScaledVector(out, -(billow(p.x, p.y, p.z) - 0.003) * 0.7);
      line.push([p.x, p.y, p.z]);
    }
    parts.push({ geometry: cord(line, (t) => 0.0135 * Math.pow(Math.sin(Math.PI * clamp(t * 0.94 + 0.03, 0, 1)), 0.4), 44, 6), color: '#f5b63c', roughness: 0.4, metalness: 0.15, glow: '#ffb02e', shine: 0.28 });
  };
  curl([0, 0, 0], [0.05, 0.05, 1], 0.15, 1.55, 1, 3.4);
  for (const k of [-1, 1]) {
    curl([0.30 * k, 0, 0.20], [0.62 * k, 0.12, 0.75], 0.095, 1.4, k, k > 0 ? 3.1 : 0);
    curl([0.30 * k, 0, -0.06], [k, 0.15, 0], 0.105, 1.45, -k, k > 0 ? 0 : 3.2);
    curl([0.22 * k, 0, -0.34], [k, 0.15, -0.05], 0.12, 1.45, k, k > 0 ? 3.1 : 0);
    curl([0.10 * k, 0, -0.58], [k, 0.2, -0.05], 0.095, 1.45, -k, k > 0 ? 0 : 3.2);
  }
  return paintParts(parts);
}

const makers = {
  'waraji_wind:-1': () => waraji(-1), 'waraji_wind:1': () => waraji(1), 'geta_thunder:-1': () => geta(-1), 'geta_thunder:1': () => geta(1),
  charm_crane: crane, charm_tengu: tengu, fan, open, closed, cloud,
};
export type GearShape = keyof typeof makers;
const made = new Map<string, THREE.BufferGeometry>();
/** Drawn once, the first time somebody wears it, and shared by all. Never dispose it. */
export function gearShape(name: string): THREE.BufferGeometry | null {
  let g = made.get(name);
  if (!g && name in makers) made.set(name, g = makers[name as GearShape]());
  return g ?? null;
}
