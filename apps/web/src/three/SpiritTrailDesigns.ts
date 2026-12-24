import * as THREE from 'three';
import { paintParts } from './painted';

/** What follows a spirit while it walks: maple leaves, sparks, a stroke of ink, a river of stars, a small dragon. */
type Part = Parameters<typeof paintParts>[0][number];
type V3 = [number, number, number];
const TAU = Math.PI * 2;
const { lerp, smoothstep } = THREE.MathUtils;

/** A leaf of Japanese maple: seven pointed lobes with small teeth, curled at the tips, every vein in relief. */
function leaf() {
  const parts: Part[] = [];
  const lobes = [[0, 1], [0.72, 0.88], [-0.72, 0.88], [1.42, 0.64], [-1.42, 0.64], [2.16, 0.36], [-2.16, 0.36]] as const;
  const curl = (x: number, z: number): V3 => {
    const r = Math.hypot(x, z);
    return [x, 0.55 * r * r * 6 * 0.16 - 0.012 * Math.sin(r * 40) - 0.02, z];
  };
  for (const [turn, k] of lobes) {
    const long = 0.158 * k, wide = 0.036 * (0.7 + 0.3 * k), n = 9;
    const at: number[] = [], paint: number[] = [], index: number[] = [];
    const root = new THREE.Color('#ffb340'), body = new THREE.Color('#ef5a2a'), tip = new THREE.Color('#b3142a'), c = new THREE.Color();
    for (let i = 0; i <= n; i++) for (let j = 0; j <= 4; j++) {
      const t = i / n, u = j / 2 - 1;
      // Teeth along the edge.
      const w = wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + t * 0.90)), 0.75) * (1 + (Math.abs(u) > 0.9 && i % 2 ? 0.34 : 0));
      const x = u * w, y = t * long - Math.abs(u) * w * 0.35, s = Math.sin(turn), q = Math.cos(turn);
      const p = curl(x * q + y * s, y * q - x * s);
      at.push(p[0], p[1] + Math.abs(u) * 0.006, p[2]);
      c.copy(root).lerp(body, smoothstep(t, 0, 0.45)).lerp(tip, smoothstep(t, 0.5, 1) * 0.8);
      if (j === 2) c.multiplyScalar(1.12);
      paint.push(...c.toArray());
      if (i < n && j < 4) {
        const a = i * 5 + j;
        index.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push({ geometry: g, color: '#ffffff', roughness: 0.6, glow: '#7a1c08', shine: 0.35 });
    const vein = [0.02, 0.5, 0.95].map((t) => new THREE.Vector3(...curl(Math.sin(turn) * long * t, Math.cos(turn) * long * t)).add(new THREE.Vector3(0, 0.004, 0)));
    parts.push({ geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vein), 5, 0.0026, 4), color: '#ffcf7a', roughness: 0.6 });
  }
  parts.push({ geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.012, 0], [0.006, 0.0, -0.05], [-0.012, 0.03, -0.11]].map((p) => new THREE.Vector3(...p))), 6, 0.0042, 5), color: '#c23a22', roughness: 0.6 });
  return paintParts(parts);
}

/** A spark like those of a fine firework: a star of four long points and four short, cut like a jewel. */
function spark() {
  const at: number[] = [], paint: number[] = [];
  const light = new THREE.Color('#fff3b8'), gold = new THREE.Color('#ffb414'), deep = new THREE.Color('#f47a08');
  const n = 16;
  const rim = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * TAU, r = i % 4 === 0 ? (i % 8 === 0 ? 0.145 : 0.105) : i % 4 === 2 ? 0.062 : 0.034;
    return [Math.sin(a) * r, Math.cos(a) * r, 0];
  });
  for (const face of [1, -1]) for (let i = 0; i < n; i++) {
    const a = rim[i]!, b = rim[(i + 1) % n]!, mid: V3 = [0, 0, face * 0.030];
    at.push(...(face > 0 ? [...mid, ...b, ...a] : [...mid, ...a, ...b]));
    paint.push(...light.toArray(), ...(i % 2 ? gold : deep).toArray(), ...(i % 2 ? deep : gold).toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  g.computeVertexNormals();
  return paintParts([{ geometry: g, color: '#ffffff', roughness: 0.3, glow: '#ffb02e', shine: 0.75 }]);
}

export const trailCounts = { trail_leaves: 15, trail_sparkles: 18 } as const;
export type TrailId = keyof typeof trailCounts;
/** Trails painted on a ribbon that waves behind the spirit. */
export const ribbonTrails = { trail_ink: 1, trail_stardust: 2 } as const;

const made = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => made.get(key) ?? made.set(key, make()).get(key)!;
export const trailMotif = (id: TrailId) => once(id, id === 'trail_leaves' ? leaf : spark);
/** x is the side from -1 to 1, y how far along from 0 to 1. The shader does the rest. */
export const trailRibbon = () => once('ribbon', () => {
  const g = new THREE.PlaneGeometry(2, 1, 4, 34).translate(0, 0.5, 0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, -1.2), 1.8);
  return g;
});

// --- the dragon -----------------------------------------------------------------------------------------------------------
const LONG = 1.62;
/** Half width of the body along it, from the neck to the tail. */
const girth = (t: number) => 0.088 * Math.pow(1 - t, 0.62) * (0.82 + 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.7 + 0.12))) + 0.006;

/** Built straight along -z: the shader bends the whole figure. Scales in rows, belly plates, a mane of flames down the back. */
function dragonBody(long = LONG) {
  const more = long / LONG;
  const parts: Part[] = [];
  const at: number[] = [], paint: number[] = [], index: number[] = [];
  const rows = Math.round(84 * more), cols = 18;
  const back = new THREE.Color('#1c6fc4'), side = new THREE.Color('#35b6e6'), belly = new THREE.Color('#fff3cf'), c = new THREE.Color();
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const t = i / rows, a = (j / cols) * TAU, r = girth(t);
    const up = Math.cos(a), out = Math.sin(a);
    // Scales: small bumps laid like tiles; below, wide plates.
    const under = smoothstep(-up, 0.25, 0.6);
    const tile = Math.abs(Math.sin(t * 118 * more + (j % 2 ? Math.PI / 2 : 0)));
    const plate = Math.abs(Math.sin(t * 62 * more));
    const k = 1 + (1 - under) * 0.085 * tile + under * 0.06 * plate;
    at.push(out * r * k * 0.94, up * r * k, -0.10 - long * t);
    c.copy(side).lerp(back, smoothstep(up, 0.0, 0.8)).lerp(belly, under);
    c.multiplyScalar(0.76 + 0.30 * (under > 0.5 ? plate : tile));
    paint.push(...c.toArray());
    if (i < rows && j < cols) {
      const q = i * (cols + 1) + j;
      index.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  parts.push({ geometry: g, color: '#ffffff' });
  // The mane: locks of white flame that lean back.
  const locks = Math.round(26 * more);
  for (let i = 0; i < locks; i++) {
    const t = 0.01 + i / (locks + 1), r = girth(t), h = 0.135 * Math.pow(1 - t, 0.5) * (i % 2 ? 0.8 : 1) + 0.012;
    parts.push({ geometry: flame(h, h * 0.19, 1.15).translate(0, r * 0.82, -0.10 - long * t), color: i % 2 ? '#e9fbff' : '#a9ecff' });
  }
  // Four legs with claws, tucked under while it flies, and a flame at each elbow.
  for (const [t, s] of [[0.16, 1], [0.18, -1], [0.55, 1], [0.57, -1]] as const) {
    const r = girth(t), z = -0.10 - long * t;
    const joint = (p: V3[], w: number, w2: number) => tube(p, (k) => lerp(w, w2, k), 9, 7);
    parts.push({ geometry: joint([[s * r * 0.6, -r * 0.2, z], [s * (r + 0.055), -r * 0.7, z - 0.045], [s * (r + 0.060), -r - 0.045, z + 0.01], [s * (r + 0.055), -r - 0.060, z + 0.05]], 0.036, 0.017), color: '#2f9bd8' });
    for (let k = -1; k <= 1; k++) parts.push({ geometry: tube([[s * (r + 0.055), -r - 0.060, z + 0.045], [s * (r + 0.055) + k * 0.022, -r - 0.058, z + 0.075], [s * (r + 0.055) + k * 0.030, -r - 0.082, z + 0.094]], (q) => 0.0105 * (1 - q * 0.92), 6, 5), color: '#ffe9b0' });
    parts.push({ geometry: flame(0.085, 0.026, 0.7).rotateX(-0.6).rotateZ(-s * 0.9).translate(s * (r + 0.05), -r * 0.6, z - 0.05), color: '#d2f6ff' });
  }
  // The tail opens like a fire.
  for (const [turn, h] of [[0, 0.24], [0.5, 0.19], [-0.5, 0.19], [0.95, 0.13], [-0.95, 0.13]] as const)
    parts.push({ geometry: flame(h, h * 0.22, 0.25).rotateX(-Math.PI / 2).rotateY(turn).translate(0, 0, -0.10 - long * 0.985), color: turn ? '#a9ecff' : '#f0fdff' });
  return merged(parts);
}
/** A tongue of fire standing on the origin, leaning towards -z. */
function flame(h: number, w: number, lean: number) {
  return tube([[0, 0, 0], [0, h * 0.42, -h * lean * 0.18], [0, h * 0.75, -h * lean * 0.55], [0, h * 0.92, -h * lean * 1.05]], (t) => w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)), 0.9) + 0.0004, 7, 6);
}
function tube(points: V3[], width: (t: number) => number, n: number, sides: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const { normals, binormals } = curve.computeFrenetFrames(n, false);
  const at: number[] = [], index: number[] = [], p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) for (let j = 0; j <= sides; j++) {
    const a = (j / sides) * TAU, w = width(i / n);
    curve.getPointAt(i / n, p).addScaledVector(normals[i]!, Math.cos(a) * w).addScaledVector(binormals[i]!, Math.sin(a) * w);
    at.push(p.x, p.y, p.z);
    if (i < n && j < sides) {
      const q = i * (sides + 1) + j;
      index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Head looking along +z: brow, long snout, open mouth with teeth, antlers, whiskers, beard, ears, a mane that opens behind. */
function dragonHead() {
  const parts: Part[] = [];
  const ball = (at: V3, r: V3, color: string, more: Partial<Part> = {}, turn: V3 = [0, 0, 0]) =>
    parts.push({ geometry: new THREE.SphereGeometry(1, 18, 13).scale(...r).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at), color, ...more });
  ball([0, 0.028, -0.030], [0.104, 0.094, 0.125], '#2c96dc');
  ball([0, 0.020, 0.110], [0.070, 0.050, 0.120], '#36b0ea', {}, [0.10, 0, 0]);
  ball([0, 0.024, 0.208], [0.056, 0.042, 0.046], '#4cc4f2');
  ball([0, -0.062, 0.080], [0.054, 0.024, 0.118], '#fff0c8', {}, [0.30, 0, 0]);
  ball([0, -0.032, 0.080], [0.046, 0.018, 0.112], '#c2324c', {}, [0.20, 0, 0]);
  parts.push({ geometry: tube([[0, -0.034, 0.06], [0, -0.040, 0.15], [0, -0.024, 0.215], [0, -0.034, 0.245]], (t) => 0.014 * (1 - t * 0.8), 8, 6).scale(1.4, 1, 1), color: '#ff7a92' });
  for (const s of [-1, 1]) {
    ball([s * 0.026, 0.050, 0.238], [0.017, 0.013, 0.015], '#7fdcfa');
    ball([s * 0.027, 0.049, 0.250], [0.007, 0.006, 0.006], '#0f3f78');
    // Eyes under a heavy brow of gold.
    ball([s * 0.062, 0.072, 0.062], [0.029, 0.027, 0.030], '#0f4f8c');
    ball([s * 0.068, 0.073, 0.068], [0.027, 0.023, 0.026], '#ffb52a', { glow: '#ffdf80', shine: 0.4 });
    ball([s * 0.080, 0.073, 0.080], [0.017, 0.019, 0.017], '#ffe36b');
    ball([s * 0.0905, 0.073, 0.089], [0.0065, 0.0165, 0.0085], '#20101c', {}, [0, s * 0.8, 0]);
    ball([s * 0.093, 0.083, 0.092], [0.004, 0.004, 0.004], '#ffffff', { glow: '#ffffff', shine: 0.8 });
    // Cheek and jaw: plates that end in points.
    for (let i = 0; i < 3; i++) parts.push({ geometry: flame(0.10 - i * 0.018, 0.026 - i * 0.004, 0.35).rotateX(-1.35).rotateY(-s * 0.55).translate(s * (0.080 - i * 0.012), 0.012 - i * 0.030, 0.020 + i * 0.016), color: i % 2 ? '#5fd0f4' : '#1f7fce' });
    parts.push({ geometry: tube([[s * 0.026, 0.092, 0.108], [s * 0.066, 0.112, 0.070], [s * 0.104, 0.122, 0.006], [s * 0.128, 0.150, -0.050]], (t) => 0.018 * (1 - t * 0.85), 10, 7), color: '#ffd25e' });
    for (let i = 0; i < 4; i++) parts.push({ geometry: new THREE.ConeGeometry(0.007, i ? 0.024 : 0.040, 6).rotateX(Math.PI).translate(s * (0.034 + i * 0.006), -0.012 - (i ? 0 : 0.008), 0.215 - i * 0.032), color: '#ffffff' });
    // Antlers with two points.
    const horn = (p: V3[], w: number) => parts.push({ geometry: tube(p, (t) => w * (1 - t * 0.82), 10, 7), color: '#f6cf7c' });
    horn([[s * 0.044, 0.100, -0.036], [s * 0.074, 0.180, -0.090], [s * 0.082, 0.255, -0.180], [s * 0.120, 0.325, -0.240]], 0.019);
    horn([[s * 0.078, 0.210, -0.120], [s * 0.120, 0.255, -0.110], [s * 0.150, 0.305, -0.120]], 0.012);
    // Long whiskers that wave back.
    parts.push({ geometry: tube([[s * 0.046, 0.020, 0.220], [s * 0.120, 0.050, 0.225], [s * 0.190, 0.020, 0.120], [s * 0.230, 0.070, -0.020], [s * 0.290, 0.050, -0.140]], (t) => 0.0085 * (1 - t * 0.88), 20, 6), color: '#ffe08a' });
    parts.push({ geometry: new THREE.ConeGeometry(0.026, 0.105, 8).scale(1, 1, 0.45).rotateZ(-s * 1.15).rotateY(s * 0.6).translate(s * 0.134, 0.062, -0.060), color: '#2587cf' });
    // The mane behind the cheeks.
    for (let i = 0; i < 6; i++) parts.push({ geometry: flame(0.215 - i * 0.012, 0.034, 0.5).rotateX(-1.15).rotateY(-s * (0.35 + i * 0.10)).rotateZ(-s * i * 0.42).translate(s * 0.052, 0.050 - i * 0.022, -0.075), color: i % 2 ? '#a9ecff' : '#f0fdff' });
  }
  for (let i = -1; i <= 1; i++) parts.push({ geometry: flame(0.150 - Math.abs(i) * 0.03, 0.022, 0.8).rotateX(2.6).translate(i * 0.022, -0.070, 0.130), color: i ? '#c4f3ff' : '#ffffff' });
  parts.push({ geometry: flame(0.18, 0.036, 0.9).rotateX(-0.5).translate(0, 0.105, -0.050), color: '#f0fdff' });
  return merged(parts);
}
/** Plain vertex colours: the dragon has a shader of its own, or the material of the leaves. */
function merged(parts: Part[]) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [], tint = new THREE.Color();
  for (const { geometry: g, color: hex } of parts) {
    const first = position.length / 3, p = g.attributes.position!, own = g.attributes.color;
    tint.set(hex);
    for (let i = 0; i < p.count; i++) color.push(tint.r * (own?.getX(i) ?? 1), tint.g * (own?.getY(i) ?? 1), tint.b * (own?.getZ(i) ?? 1));
    position.push(...(p.array as Float32Array));
    normal.push(...(g.attributes.normal!.array as Float32Array));
    for (const k of g.index!.array) index.push(k + first);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export const trailDragon = () => ({ head: once('dragon-head', dragonHead), body: once('dragon-body', () => dragonBody()) });
/** The great one of the duels: same head, a body twice as long, and the skin of water that runs around it. How long it is, before it is made big. */
export const GREAT = 3.3;
export const greatDragon = () => ({
  head: trailDragon().head, body: once('dragon-great', () => dragonBody(GREAT)),
  water: once('dragon-water', () => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 90, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2), at = g.attributes.position!;
    for (let i = 0; i < at.count; i++) {
      const t = -at.getZ(i), r = girth(t) * 1.55 + 0.012;
      at.setXYZ(i, at.getX(i) * r, at.getY(i) * r, -0.10 - GREAT * t);
    }
    return g;
  }),
});
